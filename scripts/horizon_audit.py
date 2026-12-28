"""Read-only terrain audit. Run: python -m scripts.horizon_audit.

The oracle uses Cartesian great-circle rotation, analytic polar stereographic
projection and a separate pixel interpolation implementation. It never supplies
visibility values to the production pipeline. Outputs go to a new audit folder.
"""
import csv
import hashlib
import json
import platform
from collections import Counter
from pathlib import Path

import numpy as np
import pyproj
import rasterio

from lunar_model.io import read_table
from lunar_model.multiscale_horizon import multiscale_profile
from lunar_model.raster import read_dem, spherical_elevation

R = 1737400.0
RADII = np.array([50000., 100000., 150000., 200000., 250000., 275000., 285000.])


def basis(lon, lat):
    lon, lat = np.radians([lon, lat])
    up = np.array([np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)])
    east = np.array([-np.sin(lon), np.cos(lon), 0.])
    north = np.cross(up, east)
    return up, east, north


def cartesian_ray(lon, lat, az, distances):
    up, east, north = basis(lon, lat)
    a = np.radians(az)
    tangent = east*np.sin(a) + north*np.cos(a)
    theta = np.asarray(distances)/R
    return np.cos(theta)[:, None]*up + np.sin(theta)[:, None]*tangent


def cartesian_elevation(lon, lat, ground, agl, unit_targets, heights):
    up, east, north = basis(lon, lat)
    delta = (R+np.asarray(heights))[:, None]*unit_targets - (R+ground+agl)*up
    return np.degrees(np.arctan2(delta@up, np.hypot(delta@east, delta@north)))


def polar_xy(unit_targets):
    # South polar stereographic, lon_0=0, k_0=1, false origins=0.
    # x=2R ux/(1-uz) rotated into east; y points toward longitude 0.
    return 2*R*unit_targets[:, 1]/(1-unit_targets[:, 2]), 2*R*unit_targets[:, 0]/(1-unit_targets[:, 2])


def interpolate_nested(x, y, layers):
    """Independent interpolation; no production bilinear/sample_nested calls."""
    result = np.full(len(x), np.nan)
    source = np.full(len(x), -1)
    for index, (values, p) in enumerate(layers):
        t = p['transform']
        column, row = (x-t.c)/t.a-.5, (y-t.f)/t.e-.5
        take = (source == -1) & (column >= 0) & (row >= 0) & (column < values.shape[1]-1) & (row < values.shape[0]-1)
        ix = np.flatnonzero(take)
        if not len(ix):
            continue
        c, r = column[ix].astype(int), row[ix].astype(int)
        u, v = column[ix]-c, row[ix]-r
        corners = np.stack([values[r,c], values[r,c+1], values[r+1,c], values[r+1,c+1]])
        weights = np.stack([(1-u)*(1-v), u*(1-v), (1-u)*v, u*v])
        result[ix] = np.sum(corners*weights, axis=0)
        source[ix] = index  # A missing fine pixel stays missing.
    return result, source


def errors(values):
    v = np.asarray(values, dtype=float)
    return dict(n=int(v.size), mae=float(np.mean(np.abs(v))), rmse=float(np.sqrt(np.mean(v*v))), max_abs=float(np.max(np.abs(v))))


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def audit(root):
    out = root/'data/processed/horizon_audit'
    out.mkdir(parents=True, exist_ok=True)
    original = root/'data/processed/site04_phase3'
    protected = [p for folder in ('data/raw', 'data/processed/site04_real', 'data/processed/site04_phase3', 'data/processed/site04_phase3_radius250', 'data/processed/demo', 'data/demo') for p in (root/folder).rglob('*') if p.is_file()]
    before = {str(p.relative_to(root)):sha(p) for p in protected}
    paths = [root/'data/raw/lola/Site04_final_adj_5mpp_surf.tif', root/'data/cache/wide_dem/LDEM_80S_subset_20m_45000extent.tif', root/'data/cache/wide_dem/LDEM_80S_subset_80m_304000extent.tif']
    layers = [read_dem(p) for p in paths]
    metadata = []
    for path, (z,p) in zip(paths,layers):
        with rasterio.open(path) as ds:
            metadata.append(dict(path=str(path.relative_to(root)),sha256=sha(path),shape=list(z.shape),bounds=list(ds.bounds),resolution=list(ds.res),valid_fraction=float(np.isfinite(z).mean()),scales=list(ds.scales),offsets=list(ds.offsets),crs=str(ds.crs)))
    sites = read_table(original/'sites.csv','sites')
    quality = list(csv.DictReader((original/'horizon_quality.csv').open(encoding='utf-8')))
    archived = {(r['site_id'],float(r['azimuth_deg'])):float(r['sampled_horizon_deg']) for r in quality}
    distances = np.unique(np.r_[np.arange(5,25000.001,5),np.arange(25020,30000.001,20),np.arange(30080,285000.001,80),RADII])
    comparisons, recomputed, geometric_errors = [], [], []
    source_counts = Counter()
    for site in sites:
        print('Audit',site['site_id'],flush=True)
        h, d, c = multiscale_profile(layers,site,radii_m=tuple(RADII))
        recomputed.extend(d)
        for prod in d:
            az = prod['azimuth_deg']
            unit = cartesian_ray(site['longitude_deg'],site['latitude_deg'],az,distances)
            x,y = polar_xy(unit)
            heights,sources = interpolate_nested(x,y,layers)
            far = distances>30000
            heights[far],s = interpolate_nested(x[far],y[far],layers[-1:])
            sources[far] = np.where(s>=0,2,-1)
            source_counts.update(map(int,sources))
            elevations = cartesian_elevation(site['longitude_deg'],site['latitude_deg'],site['height_m'],2,unit,heights)
            oracle = float(np.nanmax(elevations))
            geometric_errors.extend((spherical_elevation(R,site['height_m'],2,distances,heights)-elevations)[::100])
            comparisons.append(dict(site_id=site['site_id'],azimuth_deg=az,oracle_deg=oracle,current_deg=prod['sampled_horizon_deg'],archive_deg=archived[(site['site_id'],az)],oracle_valid_samples=int(np.isfinite(heights).sum()),current_valid_samples=prod['valid_samples'],sample_count=len(distances)))
    # Sensitivity experiment, first site only. Remains strict unknown.
    site = sites[0]
    _, dense, _ = multiscale_profile(layers,site,radii_m=tuple(RADII),azimuth_step_deg=.25,distance_factor=.5)
    base = {r['azimuth_deg']:r['sampled_horizon_deg'] for r in recomputed if r['site_id']==site['site_id']}
    radial = [r['sampled_horizon_deg']-base[r['azimuth_deg']] for r in dense if r['azimuth_deg'] in base]
    midpoint = [r['sampled_horizon_deg']-(base[np.floor(r['azimuth_deg']*2)/2]+base[(np.floor(r['azimuth_deg']*2)/2+.5)%360])/2 for r in dense if r['azimuth_deg'] not in base]
    manifest = json.loads((original/'run_manifest.json').read_text(encoding='utf-8'))
    ephemeris = read_table(original/'ephemeris.csv','ephemeris')
    from lunar_model.visibility import compute_visibility
    vis = compute_visibility(ephemeris,read_table(original/'horizon.csv','horizon'),.5)
    from lunar_model.horizons import fetch_ephemeris
    from lunar_model.timebase import parse_utc
    cached, provenance = fetch_ephemeris(sites,*map(parse_utc,manifest['time_coverage_utc']),1,2,R,root/'data/cache/horizons',True)
    after = {name:sha(root/name) for name in before}
    report = dict(versions=dict(python=platform.python_version(),numpy=np.__version__,pyproj=pyproj.__version__,proj=pyproj.proj_version_str,rasterio=rasterio.__version__,gdal=rasterio.__gdal_version__),inputs=metadata,
        scope='Sampled numerical comparisons; no independent physical horizon/visibility ground truth',
        samples_per_ray=len(distances),directions=len(comparisons),source_sample_counts=dict(source_counts),
        current_status_counts=dict(Counter(r['status'] for r in recomputed)),archive_status_counts=dict(Counter(r['status'] for r in quality)),
        coverage_complete_count=sum(r['coverage_complete'] for r in recomputed),
        max_last_two_radius_changes_deg=max(r['max_final_two_changes_deg'] for r in recomputed),
        current_vs_oracle_deg=errors([r['current_deg']-r['oracle_deg'] for r in comparisons]),
        current_vs_archive_deg=errors([r['current_deg']-r['archive_deg'] for r in comparisons]),
        point_elevation_vs_cartesian_deg=errors(geometric_errors),
        sample_coverage_mismatches=sum(r['oracle_valid_samples']!=r['current_valid_samples'] for r in comparisons),
        strict_visibility=dict(rows=len(vis),sun_unknown=sum(r['sun_visible'] is None for r in vis),earth_unknown=sum(r['earth_visible'] is None for r in vis),both_unknown=sum(r['both_visible'] is None for r in vis)),
        offline_horizons=dict(rows=len(cached),responses=len(provenance),all_cache_hits=all(r['from_cache'] for r in provenance),matches_saved_ephemeris=cached==ephemeris,errors=manifest['horizons'].get('errors')),
        blocked_count=manifest['blocked_count'],evaluated_count=manifest['evaluated_count'],
        sensitivity=dict(site_id=site['site_id'],azimuth_step_deg=.25,distance_factor=.5,strict_unknown=sum(r['coverage_status']=='unknown' for r in dense),radial_change_deg=errors(radial),radial_signed_min=float(min(radial)),radial_signed_max=float(max(radial)),midpoint_vs_original_linear_deg=errors(midpoint),midpoint_signed_min=float(min(midpoint)),midpoint_signed_max=float(max(midpoint)),notice='Joint angular/radial refinement, not physical ground truth or an error bound'),
        protected_artifacts=dict(count=len(before),unchanged=before==after,sha256=before))
    with (out/'ray_comparison.csv').open('w',encoding='utf-8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=list(comparisons[0]));writer.writeheader();writer.writerows(comparisons)
    (out/'evidence.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({k:v for k,v in report.items() if k not in ('inputs','protected_artifacts')},indent=2),flush=True)
    assert before==after
    assert report['current_vs_oracle_deg']['max_abs']<1e-7
    assert report['current_vs_archive_deg']['max_abs']<1e-10
    assert report['sample_coverage_mismatches']==0
    assert report['offline_horizons']['matches_saved_ephemeris']


if __name__=='__main__':
    audit(Path(__file__).resolve().parents[1])
