"""Opt-in real-DEM pilot on all candidate sites, with isolated Arb queries.

This intentionally reports a local finite model, not a 285 km/full G2 or
physical certificate. Outputs must be new; historical artifacts are read-only.
"""

import argparse
import csv
import json
import math
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import Window

from lunar_model.io import read_table
from lunar_model.raster import horizon_profile
from .geotiff_adapter import RasterSource, rational
from .worker import HardLimits, run_horizon


def benchmark(root, output, *, radius=100, azimuth_step=45, tolerance='0.02', limits=None, topology=False):
    if not math.isfinite(radius) or not 5 <= radius <= 250:
        raise ValueError('Local pilot radius must be 5..250 m; full-domain G2 remains a separate workload')
    if azimuth_step not in (45, 90): raise ValueError('Pilot supports 45 or 90 degree directions')
    if Fraction(tolerance) <= 0: raise ValueError('Positive enclosure tolerance required')
    root, output = Path(root).resolve(), Path(output).resolve()
    allowed = [root/'exports', root/'data/processed']
    if not any(base in output.parents for base in allowed) or output.exists():
        raise ValueError('Use a NEW output directory under exports/ or data/processed/')
    folder = root/'data/processed/site04_phase3'
    manifest = json.loads((folder/'run_manifest.json').read_text(encoding='utf-8'))
    sites = read_table(folder/'sites.csv', 'sites')
    meta = manifest['raster_metadata']['dem']
    source = RasterSource.verified(root/'data/raw/lola/Site04_final_adj_5mpp_surf.tif',
        dict(sha256=meta['sha256'], source_url=meta['source_url'], reference_frame=manifest['reference_frame'],
             reference_radius_m=manifest['reference_radius_m'], height_unit='m',
             vertical_datum='radial_height_above_1737400m', frame_evidence=manifest['documentation'][0]))
    output.mkdir(parents=True, exist_ok=False)
    all_rows, reports = [], []
    for site in sites:
        site_id = site['site_id']
        print(f'Local finite-model pilot: {site_id}', flush=True)
        with rasterio.open(source.path) as src:
            # Source site IDs preserve the selected pixel row/column.
            r, c = (int(v) for v in site_id.split('_R')[1].split('_C'))
            half = math.ceil(radius/min(src.res)) + 3
            left, top = max(0,c-half), max(0,r-half)
            width, height = min(src.width-left, 2*half+1), min(src.height-top, 2*half+1)
            window = (left,top,width,height)
            t = src.window_transform(Window(*window))
            profile = dict(crs=src.crs, transform=t)
        layer, provenance = source.load(window)
        ground = layer['values'][r-top][c-left]
        if ground is None: raise ValueError(f'Observer ground is masked: {site_id}')
        values = np.array([[np.nan if v is None else float(Fraction(v)) for v in row] for row in layer['values']])
        # Reuse actual V1 sampled horizon code on exactly this window/model.
        same_site = dict(site, height_m=float(Fraction(ground)))
        _, sampled = horizon_profile(values, profile, same_site, search_radius_m=radius,
                                      azimuth_step_deg=azimuth_step, distance_step_m=5)
        sampled = {r['azimuth_deg']:r for r in sampled}
        rows = []
        for az in range(0,360,azimuth_step):
            query = dict(lon=str(rational(site['longitude_deg'])), lat=str(rational(site['latitude_deg'])),
                         az=az, end=str(rational(float(radius))), ground=ground, agl='2',
                         tolerance=tolerance, topology=topology)
            request = dict(layers=[layer], query=query, limits=dict(nodes=100000, cpu_s=30, ram_bytes=512*1024**2))
            result = run_horizon(request, limits=limits)
            # Float conversions here are presentation/statistics only, not proof.
            lower = float(Fraction(result['lower_witness'])) if result.get('lower_witness') is not None else None
            upper = float(Fraction(result['upper'])) if result.get('upper') is not None else None
            v1 = sampled[az]['local_max_elevation_deg']
            rows.append(dict(site_id=site_id, azimuth_deg=az, radius_m=radius,
                             v1_sampled_max_deg=v1, L_display_deg=lower, U_display_deg=upper,
                             width_display_deg=float(Fraction(result['width_deg'])) if result.get('width_deg') else None,
                             v1_minus_upper_deg=v1-upper if v1 is not None and upper is not None else None,
                             **result))
        bounded = [row for row in rows if row['status']=='bounded_finite_model']
        report = dict(site_id=site_id, requested=len(rows), status_counts=dict(Counter(r['status'] for r in rows)),
                      reason_counts=dict(Counter(r['reason'] for r in rows)),
                      unresolved_rate=(len(rows)-len(bounded))/len(rows), provenance=provenance,
                      observer_geometry_scope='stored binary64 lon/lat declared exact; not independently located physical observer',
                      observer_ground_exact=ground, queries=rows)
        (output/f'{site_id}.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        reports.append({k:v for k,v in report.items() if k not in ('queries','provenance')}); all_rows.extend(rows)
    summary = dict(scope='local_real_geotiff_finite_model_pilot', strict_certified=False,
        g2_full_domain_complete=False, far_field_status='unresolved', physical_uncertainty_status='unresolved',
        radius_m=radius, azimuth_step_deg=azimuth_step, tolerance_deg=tolerance,
        source_sha256=source.source_sha256, requested_count=len(all_rows), site_count=len(sites),
        status_counts=dict(Counter(r['status'] for r in all_rows)), sites=reports,
        limitations=['Local native 5m source only; no 20m/80m seam/radius convergence study in this run',
                     'V1 comparison is same-model sampled verification, not independent physical validation'])
    (output/'summary.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
    with (output/'queries.csv').open('w', newline='', encoding='utf-8') as stream:
        fields = ['site_id','azimuth_deg','radius_m','status','reason','L_display_deg','U_display_deg',
                  'width_display_deg','v1_sampled_max_deg','v1_minus_upper_deg']
        writer=csv.DictWriter(stream,fieldnames=fields,extrasaction='ignore'); writer.writeheader(); writer.writerows(all_rows)
    return summary


def main():
    if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--radius', type=float, default=100)
    parser.add_argument('--azimuth-step', type=int, default=45)
    parser.add_argument('--wall-seconds', type=float, default=15)
    parser.add_argument('--topology', action='store_true')
    args=parser.parse_args()
    result=benchmark(Path(__file__).resolve().parents[1], args.output, radius=args.radius,
                     azimuth_step=args.azimuth_step, limits=HardLimits(wall_s=args.wall_seconds), topology=args.topology)
    print(json.dumps({k:v for k,v in result.items() if k!='sites'},indent=2))


if __name__ == '__main__': main()
