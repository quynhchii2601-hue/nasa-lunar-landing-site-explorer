"""Analytic sampled-day and planning cases; no network and no historical writes."""

import json
import threading
from dataclasses import asdict
from datetime import timedelta
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest
from pyproj import CRS

from lunar_model.config import Constraints, DEMO_CRITERIA
from lunar_model.planning import DayRequest, PlanRequest, PlanningService, daylight_result, evaluate_plan
from lunar_model.planner_server import PlannerServer
from lunar_model.timebase import parse_utc

START = parse_utc('2026-11-21T00:00:00Z')
DEFAULTS = Constraints(100, 100, 10, 8, 0, 0)


@pytest.fixture
def bundle():
    sites = [dict(site_id=name, latitude_deg=-89, longitude_deg=0, height_m=0,
                  slope_deg=slope, aspect_deg=0, tri_value=1, tri_method='Riley', dem_source='fixture')
             for name, slope in [('A', 2), ('B', 3)]]
    horizon = [dict(site_id=s['site_id'], azimuth_deg=a, horizon_elevation_deg=0,
                    observer_height_m=2, coverage_status='complete')
               for s in sites for a in (0, 90, 180, 270)]
    ephemeris = [dict(site_id=s['site_id'], time_utc=START+timedelta(hours=h),
                     sun_az_deg=0, sun_el_deg=20 if (8 <= h < 16 if s['site_id']=='A' else 10 <= h < 15) else -20,
                     earth_az_deg=90, earth_el_deg=20) for s in sites for h in range(24)]
    metadata = dict(data_label='REAL', reference_frame='MOON_ME_DE421', body='Moon',
        reference_radius_m=1737400, longitude_convention='east_positive_-180_180', latitude_type='planetocentric',
        units=dict(angle='deg', length='m', duration='h', time='UTC'), tri_method='Riley',
        raster_metadata=dict(dem=dict(sha256='a'*64, source_url='synthetic-test-only', reference_radius_m=1737400,
            crs_wkt=CRS.from_proj4('+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m').to_wkt())),
        horizons=dict(provenance=[dict(site_id=s['site_id'], target=target) for s in sites for target in (10,399)]),
        time_coverage_utc=['2026-11-21T00:00:00Z', '2026-11-22T00:00:00Z'],
        horizon=dict(method='body_fixed_3d', azimuth_step_deg=90, observer_height_m=2),
        criteria=[asdict(c) for c in DEMO_CRITERIA], result_class='NASA_DERIVED_CONDITIONAL_MODEL',
        assumptions=['synthetic fixture, not lunar ground truth'])
    return sites, horizon, ephemeris, metadata


def day_request(hour=9):
    return DayRequest.parse(dict(analysis_kind='daylight', day_start_utc='2026-11-21T00:00:00Z',
                                 selected_utc=f'2026-11-21T{hour:02}:00:00Z'))


def test_daylight_sampled_hours_windows_and_selected_hour(bundle):
    sites, horizon, ephemeris, meta = bundle
    req = day_request()
    point = [r for r in ephemeris if r['time_utc'] == req.selected]
    result = daylight_result(sites, horizon, ephemeris, meta, req, point)
    a, b = result['sites']
    assert a['sun_hours_estimate'] == 8
    assert b['sun_hours_estimate'] == 5
    assert a['sun_visible_at_selected'] is True and b['sun_visible_at_selected'] is False
    assert result['recommended_site_ids'] == ['A']
    window = a['sun_windows'][0]
    assert window['start_utc'] == START+timedelta(hours=8)
    assert window['end_utc'] == START+timedelta(hours=16)
    assert window['start_transition_bracket_utc'] == [START+timedelta(hours=7), START+timedelta(hours=8)]
    assert result['strict_certified'] is False
    # At night the same day has no suitable site; do not reuse the 09:00 answer.
    req = day_request(2)
    result = daylight_result(sites, horizon, ephemeris, meta, req, [r for r in ephemeris if r['time_utc']==req.selected])
    assert result['recommended_site_ids'] == []


def test_daylight_unknown_is_not_zero_or_darkness(bundle):
    sites, horizon, ephemeris, meta = bundle
    for row in horizon:
        if row['site_id'] == 'A': row.update(coverage_status='unknown', horizon_elevation_deg=None)
    req = day_request()
    result = daylight_result(sites, horizon, ephemeris, meta, req, [r for r in ephemeris if r['time_utc']==req.selected])
    a = result['sites'][0]
    assert a['sun_hours_estimate'] is None and a['unknown_hours'] == 24
    assert a['sun_visible_at_selected'] is None and a['suitable_at_selected'] is None
    assert result['recommended_site_ids'] == []


def test_full_day_sun_is_censored_at_calendar_boundaries(bundle):
    sites, horizon, ephemeris, meta = bundle
    for row in ephemeris: row['sun_el_deg'] = 20
    req = day_request()
    result = daylight_result(sites, horizon, ephemeris, meta, req, [r for r in ephemeris if r['time_utc']==req.selected])
    a = result['sites'][0]
    assert a['sun_hours_estimate'] == 24
    assert len(a['sun_windows']) == 1
    assert a['sun_windows'][0]['start_day_censored'] and a['sun_windows'][0]['end_day_censored']


def test_selected_time_cannot_be_replaced_by_another_same_day_sample(bundle):
    sites, horizon, ephemeris, meta = bundle
    with pytest.raises(ValueError, match='Mẫu kiểm tra'):
        daylight_result(sites, horizon, ephemeris, meta, day_request(),
                        [r for r in ephemeris if r['time_utc'] == START])


def test_new_date_and_off_grid_minute_fetch_exact_ephemeris(bundle, tmp_path, monkeypatch):
    sites, horizon, ephemeris, meta = bundle
    service = object.__new__(PlanningService)
    service.root, service.offline = tmp_path, False
    service.bundles = {'conditional': dict(sites=sites, horizon=horizon, ephemeris=ephemeris,
                                           metadata=meta, hashes={})}
    calls = []
    def fetch(sites, start, stop, step_hours, observer, radius, cache, offline):
        calls.append((start, stop, step_hours, observer, radius, offline))
        times, t = [], start
        while t <= stop:
            times.append(t); t += timedelta(hours=step_hours)
        rows = [dict(site_id=s['site_id'], time_utc=t, sun_az_deg=0, sun_el_deg=20,
                     earth_az_deg=90, earth_el_deg=20) for s in sites for t in times]
        return rows, [dict(site_id=s['site_id'], target=target) for s in sites for target in (10,399)]
    monkeypatch.setattr('lunar_model.planning.fetch_ephemeris', fetch)
    req = DayRequest.parse(dict(day_start_utc='2027-02-01T17:00:00Z', selected_utc='2027-02-02T00:37:00Z'))
    result = service.plan(req)
    assert len(calls) == 2
    assert calls[0][:3] == (req.start, req.start+timedelta(days=1), 1)
    assert calls[1][:3] == (req.selected, req.selected+timedelta(minutes=1), 1/60)
    assert all(call[3:5] == (2, 1737400) for call in calls)
    assert result['selected_utc'] == req.selected
    assert all(s['sun_visible_at_selected'] is True and s['sun_hours_estimate'] == 24 for s in result['sites'])


def test_fixed_time_and_search_windows_do_not_reuse_historical_ranking(bundle):
    sites, horizon, ephemeris, meta = bundle
    req = PlanRequest.parse(dict(start_utc='2026-11-21T07:00:00Z', end_utc='2026-11-21T10:00:00Z',
                                 mission_hours=2), DEFAULTS)
    result = evaluate_plan(sites, horizon, ephemeris, meta, req)
    assert result['requested_count'] == 8
    assert result['ranking'][0]['site_id'] == 'A'
    assert result['ranking'][0]['landing_time_utc'] == START+timedelta(hours=8)
    assert all(r['sun_ratio_pct'] == 100 for r in result['ranking'])
    assert all(r['max_dark_hours'] == 0 for r in result['ranking'])
    # Exact 07:30 grid is missing. Never borrow 07:00 or first same-day sample.
    req = PlanRequest.parse(dict(start_utc='2026-11-21T07:30:00Z', mission_hours=2), DEFAULTS)
    missing = evaluate_plan(sites, horizon, ephemeris, meta, req)
    assert missing['status'] == 'unknown' and missing['blocked_count'] == 2
    assert missing['ranking'] == []


def test_half_open_mission_end_not_counted(bundle):
    sites, horizon, ephemeris, meta = bundle
    req = PlanRequest.parse(dict(start_utc='2026-11-21T08:00:00Z', mission_hours=8), DEFAULTS)
    result = evaluate_plan(sites, horizon, ephemeris, meta, req)
    assert result['ranking'][0]['sun_ratio_pct'] == 100  # 16:00 is dark, but endpoint is excluded


@pytest.mark.parametrize('overrides', [
    {'mission_hours': float('nan')}, {'mission_hours': True}, {'mission_hours': 0},
    {'step_minutes': 17}, {'search_step_minutes': 31},
    {'end_utc': '2026-11-20T00:00:00Z'}, {'end_utc': '2026-12-23T00:00:00Z'},
    {'start_utc': '2026-11-21T00:00:00+07:00'}, {'result_mode': 'certified'},
    {'constraints': {'min_sun_ratio_pct': None}}, {'constraints': {'max_slope_deg': True}},
])
def test_invalid_requests_rejected(overrides):
    with pytest.raises(ValueError):
        PlanRequest.parse(dict(start_utc='2026-11-21T00:00:00Z') | overrides, DEFAULTS)


def test_day_selection_inside_local_day_and_work_limit():
    req = DayRequest.parse(dict(analysis_kind='daylight', day_start_utc='2026-11-20T17:00:00Z',
                                 selected_utc='2026-11-21T16:59:00Z'))
    assert req.selected - req.start == timedelta(hours=23, minutes=59)
    with pytest.raises(ValueError):
        DayRequest.parse(dict(day_start_utc='2026-11-20T17:00:00Z', selected_utc='2026-11-21T17:00:00Z'))
    req = PlanRequest.parse(dict(start_utc='2026-11-01T00:00:00Z', end_utc='2026-12-01T00:00:00Z',
                                 mission_hours=336, step_minutes=15, search_step_minutes=15), DEFAULTS)
    with pytest.raises(ValueError): req.validate_work(8)


def test_http_job_contract_and_failed_job_never_fabricates_result():
    release = threading.Event()
    class Service:
        def config(self): return {'online_enabled': False}
        def parse(self, data): return PlanRequest.parse(data, DEFAULTS)
        def plan(self, request, progress):
            release.wait(5)
            raise ValueError('missing exact ephemeris')
    server = PlannerServer(('127.0.0.1', 0), Service())
    thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
    base = f'http://127.0.0.1:{server.server_port}'
    def post(data):
        return urlopen(Request(base+'/api/planner/jobs', data=json.dumps(data).encode(), headers={'Content-Type':'application/json'}), timeout=5)
    try:
        with post({'start_utc': '2026-11-21T00:00:00Z'}) as response:
            assert response.status == 202
            job_id = json.load(response)['job_id']
        with pytest.raises(HTTPError) as error:
            post({'start_utc': '2026-11-21T00:00:00Z'})
        assert error.value.code == 409
        release.set()
        server.pool.shutdown(wait=True)
        with urlopen(base+'/api/planner/jobs/'+job_id, timeout=5) as response:
            job = json.load(response)
        assert job['status'] == 'failed' and 'result' not in job
        with pytest.raises(HTTPError) as error:
            post({'start_utc': '2026-11-21T00:00:00Z', 'mission_hours': 0})
        assert error.value.code == 422
    finally:
        release.set(); server.shutdown(); server.server_close(); server.pool.shutdown(wait=True); thread.join(5)
