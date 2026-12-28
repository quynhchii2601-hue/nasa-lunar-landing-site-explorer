"""Date/hour planning on existing V1 models; never promotes a conditional result."""

import copy
import hashlib
import json
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from math import ceil, isfinite
from pathlib import Path

from .config import Constraints, Criterion
from .horizons import fetch_ephemeris
from .io import read_table
from .metrics import summarize
from .optimization import evaluate_candidates
from .timebase import format_utc, interval_starts, parse_utc
from .validation import validate_bundle, validate_real_provenance
from .visibility import compute_visibility


def number(value, name, low, high):
    if type(value) not in (int, float) or not isfinite(value) or not low <= value <= high:
        raise ValueError(f"{name} phải là số từ {low} đến {high}")
    return value


@dataclass(frozen=True)
class PlanRequest:
    start: datetime
    last_start: datetime
    mission_hours: int
    step_minutes: int
    search_step_minutes: int
    result_mode: str
    constraints: Constraints

    @classmethod
    def parse(cls, data, defaults):
        allowed = {'start_utc', 'end_utc', 'mission_hours', 'step_minutes',
                   'search_step_minutes', 'result_mode', 'constraints'}
        if not isinstance(data, dict) or set(data) - allowed:
            raise ValueError("Yêu cầu phải là object với các trường planner đã công bố")
        if not isinstance(data.get('start_utc'), str) or not isinstance(data.get('end_utc', ''), str):
            raise ValueError('Ngày giờ phải là chuỗi ISO UTC')
        start = parse_utc(data.get('start_utc', ''))
        last = parse_utc(data.get('end_utc', data.get('start_utc', '')))
        if any(t.second or t.microsecond or not 1900 <= t.year <= 2100 for t in (start, last)):
            raise ValueError("Chọn ngày giờ đến phút, trong năm 1900–2100")
        if not start <= last <= start + timedelta(days=31):
            raise ValueError("Khoảng tìm giờ bắt đầu phải tăng và không quá 31 ngày")
        hours = number(data.get('mission_hours', 168), 'mission_hours', 1, 336)
        step = number(data.get('step_minutes', 60), 'step_minutes', 15, 60)
        search = number(data.get('search_step_minutes', 60), 'search_step_minutes', 15, 1440)
        if hours != int(hours) or step not in (15, 30, 60) or search != int(search) or search % step:
            raise ValueError("Thời lượng là số giờ nguyên; bước mẫu 15/30/60 phút; bước tìm là bội của bước mẫu")
        mode = data.get('result_mode', 'conditional')
        if mode not in ('conditional', 'strict'):
            raise ValueError("result_mode phải là conditional hoặc strict")
        raw = data.get('constraints', {})
        if not isinstance(raw, dict) or set(raw) - set(asdict(defaults)):
            raise ValueError("constraints có trường không được hỗ trợ")
        for key, value in raw.items():
            number(value, key, 0, 100 if 'ratio' in key else 90 if 'slope' in key else 10000)
        constraints = Constraints(**(asdict(defaults) | raw))
        return cls(start, last, int(hours), int(step), int(search), mode, constraints)

    def starts(self):
        count = int((self.last_start - self.start).total_seconds() // (self.search_step_minutes * 60)) + 1
        return [self.start + timedelta(minutes=i*self.search_step_minutes) for i in range(count)]

    def validate_work(self, site_count):
        work = len(self.starts()) * site_count * ceil(self.mission_hours * 60 / self.step_minutes)
        if work > 2_000_000:
            raise ValueError("Yêu cầu quá lớn; thu hẹp khoảng ngày, tăng bước tìm hoặc giảm thời lượng")


def serialize(value):
    if isinstance(value, datetime):
        return format_utc(value)
    raise TypeError(type(value).__name__)


@dataclass(frozen=True)
class DayRequest:
    start: datetime
    selected: datetime
    step_minutes: int
    result_mode: str

    @classmethod
    def parse(cls, data):
        if set(data) - {'analysis_kind', 'day_start_utc', 'selected_utc', 'step_minutes', 'result_mode'}:
            raise ValueError('Trường phân tích ánh sáng trong ngày không được hỗ trợ')
        if not isinstance(data.get('day_start_utc'), str) or not isinstance(data.get('selected_utc'), str):
            raise ValueError('Ngày giờ phải là chuỗi ISO UTC')
        start, selected = parse_utc(data.get('day_start_utc', '')), parse_utc(data.get('selected_utc', ''))
        if any(t.second or t.microsecond or not 1900 <= t.year <= 2100 for t in (start, selected)):
            raise ValueError('Chọn ngày giờ đến phút trong năm 1900–2100')
        if not start <= selected < start + timedelta(days=1):
            raise ValueError('Giờ được chọn phải thuộc ngày đang phân tích')
        step = number(data.get('step_minutes', 60), 'step_minutes', 15, 60)
        mode = data.get('result_mode', 'conditional')
        if step not in (15, 30, 60) or mode not in ('conditional', 'strict'):
            raise ValueError('Bước mẫu 15/30/60 phút; mô hình conditional hoặc strict')
        return cls(start, selected, int(step), mode)


def daylight_result(sites, horizon, ephemeris, metadata, request, selected_ephemeris):
    """Per-day sampled sunlight and exact selected-time state, not certified events."""
    validate_real_provenance(metadata, {s['site_id'] for s in sites})
    validate_bundle(sites, horizon, ephemeris, metadata)
    validate_bundle(sites, horizon, selected_ephemeris, metadata)
    if any(row['time_utc'] != request.selected for row in selected_ephemeris):
        raise ValueError('Mẫu kiểm tra phải đúng giờ được chọn, không dùng giờ gần nhất')
    times = interval_starts(request.start, 24, request.step_minutes/60)
    indexed = {(r['site_id'], r['time_utc']): r for r in
               compute_visibility(ephemeris, horizon, metadata['horizon']['azimuth_step_deg'])}
    current_states = {r['site_id']: r for r in
                      compute_visibility(selected_ephemeris, horizon, metadata['horizon']['azimuth_step_deg'])}
    current_angles = {r['site_id']: r for r in selected_ephemeris}
    rows = []
    end = request.start + timedelta(days=1)
    for site in sites:
        samples = [indexed.get((site['site_id'], t), {'time_utc': t, 'sun_visible': None, 'earth_visible': None})
                   for t in times]
        unknown = sum(r['sun_visible'] is None for r in samples)
        sun_hours = None if unknown else sum(request.step_minutes/60 for r in samples if r['sun_visible'])
        windows, active = [], None
        for i, row in enumerate(samples):
            if row['sun_visible'] is True and active is None:
                active = dict(start_utc=times[i], start_day_censored=i == 0,
                              start_transition_bracket_utc=[times[i-1], times[i]]
                              if i > 0 and samples[i-1]['sun_visible'] is False else None)
            if active is not None and (row['sun_visible'] is not True or i == len(times)-1):
                last_true = i-1 if row['sun_visible'] is not True else i
                active.update(end_utc=times[i] if row['sun_visible'] is not True else end,
                              end_day_censored=last_true == len(times)-1,
                              end_transition_bracket_utc=[times[last_true], times[i]]
                              if last_true < len(times)-1 and row['sun_visible'] is False else None)
                windows.append(active); active = None
        state = current_states.get(site['site_id'], {})
        sun, earth = state.get('sun_visible'), state.get('earth_visible')
        terrain_ok = site['slope_deg'] <= 10 and site['tri_value'] <= 8
        feasible = False if not terrain_ok or sun is False or earth is False else None if sun is None or earth is None else True
        rows.append(dict(site_id=site['site_id'], latitude_deg=site['latitude_deg'], longitude_deg=site['longitude_deg'],
                         slope_deg=site['slope_deg'], tri_value=site['tri_value'],
                         sun_visible_at_selected=sun, earth_visible_at_selected=earth,
                         ephemeris_at_selected={k: v for k, v in current_angles.get(site['site_id'], {}).items()
                                                if k not in ('site_id', 'time_utc')},
                         suitable_at_selected=feasible, sun_hours_estimate=sun_hours,
                         unknown_hours=unknown*request.step_minutes/60, sun_windows=windows, samples=samples))
    recommended = sorted((r for r in rows if r['suitable_at_selected'] is True),
                         key=lambda r: (-(r['sun_hours_estimate'] if r['sun_hours_estimate'] is not None else -1),
                                        r['slope_deg'], r['tri_value'], r['site_id']))
    return dict(analysis_kind='daylight', result_class=metadata['result_class'], strict_certified=False,
                day_start_utc=request.start, day_end_utc=end, selected_utc=request.selected,
                step_minutes=request.step_minutes, assumptions=metadata.get('assumptions', []),
                terrain_constraints=dict(max_slope_deg=10, max_tri_value=8), sites=rows,
                recommended_site_ids=[r['site_id'] for r in recommended],
                recommendation_rule='Đạt Sun/Earth LOS tại giờ chọn và ngưỡng địa hình; ưu tiên tổng giờ nắng theo mẫu, rồi độ dốc, TRI, site ID.',
                notice='Khoảng có nắng và tổng giờ là ước tính theo mẫu, không phải giờ mọc/lặn đã được chứng nhận; có thể bỏ lỡ bóng ngắn giữa mẫu.')


def evaluate_plan(sites, horizon, ephemeris, metadata, request):
    """Uses exact timestamps, half-open sampled durations and manifest criteria."""
    request.validate_work(len(sites))
    validate_real_provenance(metadata, {s['site_id'] for s in sites})
    validate_bundle(sites, horizon, ephemeris, metadata)
    visibility = compute_visibility(ephemeris, horizon, metadata['horizon']['azimuth_step_deg'])
    by_site = {s['site_id']: {} for s in sites}
    eph_index = {}
    for row in visibility:
        by_site[row['site_id']][row['time_utc']] = row
    for row in ephemeris:
        eph_index[row['site_id'], row['time_utc']] = row
    candidates, blocked = [], []
    for start in request.starts():
        times = interval_starts(start, request.mission_hours, request.step_minutes/60)
        for site in sites:
            try:
                rows = [by_site[site['site_id']][t] for t in times]
            except KeyError:
                blocked.append(dict(site_id=site['site_id'], landing_time_utc=start,
                                    reason='Thiếu mẫu ephemeris đúng ngày giờ và bước thời gian yêu cầu'))
                continue
            try:
                metric = summarize(rows, site['site_id'], start, request.mission_hours, request.step_minutes/60)
            except ValueError as error:
                blocked.append(dict(site_id=site['site_id'], landing_time_utc=start, reason=str(error)))
                continue
            candidates.append(dict(site_id=site['site_id'], landing_time_utc=start,
                                   mission_hours=request.mission_hours, slope_deg=site['slope_deg'],
                                   tri_value=site['tri_value'], **metric))
    criteria = tuple(Criterion(**c) for c in metadata['criteria'])
    evaluated, ranked = evaluate_candidates(candidates, request.constraints, criteria)
    site_lookup = {s['site_id']: s for s in sites}
    # Keep all feasible rows for CSV export and deterministic ties, not only top-1.
    for row in ranked:
        site = site_lookup[row['site_id']]
        row.update(latitude_deg=site['latitude_deg'], longitude_deg=site['longitude_deg'],
                   end_time_utc=row['landing_time_utc'] + timedelta(hours=request.mission_hours),
                   ephemeris_at_start={k: v for k, v in eph_index[row['site_id'], row['landing_time_utc']].items()
                                       if k not in ('site_id', 'time_utc')})
    return dict(status='ranked' if ranked else 'unknown' if blocked else 'no_feasible',
                result_class=metadata['result_class'], strict_certified=False,
                assumptions=metadata.get('assumptions', []),
                notice='Kết quả mô hình lấy mẫu; không bảo đảm liên tục giữa mẫu, an toàn hạ cánh hoặc liên lạc RF.',
                start_utc=request.start, end_utc=request.last_start,
                mission_hours=request.mission_hours, step_minutes=request.step_minutes,
                search_step_minutes=request.search_step_minutes,
                requested_count=len(request.starts())*len(sites), evaluated_count=len(evaluated),
                feasible_count=len(ranked), blocked_count=len(blocked),
                constraints=asdict(request.constraints), criteria=[asdict(c) for c in criteria],
                ranking=ranked, rejected=[r for r in evaluated if not r['feasible']], blocked=blocked)


class PlanningService:
    """Fixed allowlisted historical inputs; writes only a new Horizons cache."""
    def __init__(self, root: Path, offline=False):
        self.root, self.offline = root, offline
        self.bundles = {}
        for mode, folder in [('strict', root/'data/processed/site04_phase3'),
                             ('conditional', root/'data/processed/site04_phase3/conditional_ceiling_12000m')]:
            manifest_path = folder/'run_manifest.json'
            meta = json.loads(manifest_path.read_text(encoding='utf-8'))
            paths = {name: folder/f'{name}.csv' for name in ('sites', 'horizon', 'ephemeris')}
            bundle = {name: read_table(path, name) for name, path in paths.items()}
            validate_real_provenance(meta, {s['site_id'] for s in bundle['sites']})
            validate_bundle(bundle['sites'], bundle['horizon'], bundle['ephemeris'], meta)
            bundle['metadata'] = meta
            bundle['hashes'] = {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest()
                                for p in [manifest_path, *paths.values()]}
            self.bundles[mode] = bundle
        self.defaults = Constraints(**self.bundles['conditional']['metadata']['constraints'])

    def config(self):
        bundle = self.bundles['conditional']
        return dict(online_enabled=not self.offline, cached_coverage_utc=bundle['metadata']['time_coverage_utc'],
                    cached_step_minutes=bundle['metadata']['step_hours']*60,
                    sites=[{k: s[k] for k in ('site_id', 'latitude_deg', 'longitude_deg')} for s in bundle['sites']],
                    constraints=asdict(self.defaults), max_search_days=31, max_mission_hours=336)

    def parse(self, data):
        if isinstance(data, dict) and data.get('analysis_kind') == 'daylight':
            return DayRequest.parse(data)
        request = PlanRequest.parse(data, self.defaults)
        request.validate_work(len(self.bundles[request.result_mode]['sites']))
        return request

    def plan(self, request, progress=lambda message: None):
        if isinstance(request, DayRequest):
            return self.daylight(request, progress)
        bundle = self.bundles[request.result_mode]
        sites, horizon = bundle['sites'], bundle['horizon']
        metadata = copy.deepcopy(bundle['metadata'])
        start, stop = request.start, request.starts()[-1] + timedelta(hours=request.mission_hours)
        needed = set(interval_starts(start, (stop-start).total_seconds()/3600, request.step_minutes/60))
        available = {(r['site_id'], r['time_utc']): r for r in bundle['ephemeris']}
        missing = any((s['site_id'], t) not in available for s in sites for t in needed)
        all_unknown = all(r['coverage_status'] == 'unknown' for r in horizon)
        if all_unknown:
            # No network request can resolve missing terrain coverage.
            return dict(status='unknown', result_class=metadata['result_class'], strict_certified=False,
                        ranking=[], rejected=[], blocked=[], feasible_count=0, evaluated_count=0,
                        requested_count=len(request.starts())*len(sites),
                        blocked_count=len(request.starts())*len(sites),
                        reason='Horizon strict còn unknown; chưa đủ bằng chứng địa hình để chọn vị trí/giờ strict.',
                        assumptions=metadata.get('assumptions', []), source_hashes=bundle['hashes'])
        if missing:
            progress('Đang lấy Sun/Earth từ JPL Horizons đúng ngày giờ yêu cầu; có thể mất vài phút.')
            ephemeris, provenance = fetch_ephemeris(sites, start, stop, request.step_minutes/60,
                    metadata['horizon']['observer_height_m'], metadata['reference_radius_m'],
                    self.root/'data/cache/planner_horizons', offline=self.offline)
            metadata['horizons'] = {'provenance': provenance}
            metadata['time_coverage_utc'] = [format_utc(start), format_utc(stop)]
            source = 'JPL_HORIZONS_REQUEST_CACHE'
        else:
            ephemeris = [available[s['site_id'], t] for s in sites for t in sorted(needed)]
            source = 'EXISTING_EXACT_TIMESTAMP_ARTIFACT'
        progress('Đang tính khả kiến, thời lượng và so sánh các vị trí × giờ bắt đầu.')
        result = evaluate_plan(sites, horizon, ephemeris, metadata, request)
        result.update(source_hashes=bundle['hashes'], ephemeris_source=source,
                      ephemeris_provenance=metadata['horizons']['provenance'],
                      ephemeris_sha256=hashlib.sha256(json.dumps(ephemeris, default=serialize, sort_keys=True).encode()).hexdigest())
        return result

    def daylight(self, request, progress):
        bundle = self.bundles[request.result_mode]
        sites, horizon = bundle['sites'], bundle['horizon']
        metadata = copy.deepcopy(bundle['metadata'])
        stop = request.start + timedelta(days=1)
        available = {(r['site_id'], r['time_utc']): r for r in bundle['ephemeris']}

        def samples_for(start, end, step):
            needed = interval_starts(start, (end-start).total_seconds()/3600, step/60)
            if all((s['site_id'], t) in available for s in sites for t in needed):
                return [available[s['site_id'], t] for s in sites for t in needed], bundle['metadata']['horizons']['provenance']
            progress('Đang lấy vị trí Sun/Earth từ JPL cho đúng ngày giờ; có thể mất vài phút.')
            rows, provenance = fetch_ephemeris(sites, start, end, step/60,
                metadata['horizon']['observer_height_m'], metadata['reference_radius_m'],
                self.root/'data/cache/planner_horizons', offline=self.offline)
            return [r for r in rows if r['time_utc'] < end], provenance

        ephemeris, provenance = samples_for(request.start, stop, request.step_minutes)
        point = [r for r in ephemeris if r['time_utc'] == request.selected]
        if len(point) != len(sites):
            point, point_provenance = samples_for(request.selected, request.selected+timedelta(minutes=1), 1)
        else:
            point_provenance = provenance
        metadata['time_coverage_utc'] = [format_utc(request.start), format_utc(stop)]
        metadata['horizons'] = {'provenance': provenance}
        progress('Đang tính ánh sáng tại giờ chọn và các khoảng có nắng trong ngày.')
        result = daylight_result(sites, horizon, ephemeris, metadata, request, point)
        result.update(source_hashes=bundle['hashes'], ephemeris_provenance=provenance,
                      selected_ephemeris_provenance=point_provenance,
                      ephemeris_sha256=hashlib.sha256(json.dumps(ephemeris+point, default=serialize, sort_keys=True).encode()).hexdigest())
        return result
