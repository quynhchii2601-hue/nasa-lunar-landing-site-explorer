"""Planning-only 2x2 sensitivity experiment; no runtime algorithm changes.

Run from repo root: .venv/Scripts/python.exe -m scripts.horizon_refinement_study
All results are diagnostics, never horizon.csv/visibility/MCDA inputs.
"""
import csv
import json
from pathlib import Path
from time import perf_counter

import numpy as np
from pyproj import Geod, Transformer

from lunar_model.io import read_table
from lunar_model.multiscale_horizon import multiscale_profile, sample_nested
from lunar_model.raster import read_dem, spherical_elevation, lunar_crs
from scripts.horizon_audit import R, RADII, sha, errors, basis, polar_xy


def ray_trace(layers, site, az, factor):
    distances = np.unique(np.r_[np.arange(5*factor,25000.00001,5*factor),
        np.arange(25000+20*factor,30000.00001,20*factor),
        np.arange(30000+80*factor,285000.00001,80*factor),RADII])
    crs=lunar_crs(layers[0][1]['crs'])
    lon,lat,_=Geod(a=R,b=R).fwd(np.full(len(distances),site['longitude_deg']),
        np.full(len(distances),site['latitude_deg']),np.full(len(distances),az),distances)
    x,y=Transformer.from_crs(crs.geodetic_crs,crs,always_xy=True).transform(lon,lat)
    z,s=sample_nested(x,y,layers)
    far=distances>30000
    z[far],sf=sample_nested(x[far],y[far],layers[-1:])
    s[far]=np.where(sf>=0,2,-1)
    el=spherical_elevation(R,site['height_m'],2,distances,z)
    i=int(np.nanargmax(el))
    t=layers[s[i]][1]['transform']
    c,r=(x[i]-t.c)/t.a-.5,(y[i]-t.f)/t.e-.5
    ri,ci=int(np.floor(r)),int(np.floor(c))
    closest=int(np.argmin(abs(distances[i]-np.unique(np.r_[np.arange(5,25000.00001,5),np.arange(25020,30000.00001,20),np.arange(30080,285000.00001,80),RADII]))))
    nominal=np.unique(np.r_[np.arange(5,25000.00001,5),np.arange(25020,30000.00001,20),np.arange(30080,285000.00001,80),RADII])
    return dict(azimuth_deg=float(az),distance_factor=factor,peak_elevation_deg=float(el[i]),
        peak_distance_m=float(distances[i]),peak_height_m=float(z[i]),source_index=int(s[i]),
        source_pixel_m=float(t.a),peak_x_m=float(x[i]),peak_y_m=float(y[i]),
        cell_row=ri,cell_column=ci,cell_u=float(c-ci),cell_v=float(r-ri),
        corners_m=layers[s[i]][0][ri:ri+2,ci:ci+2].tolist(),
        nearest_nominal_distance_m=float(nominal[closest]),
        separation_from_nominal_m=float(abs(nominal[closest]-distances[i])))


def stats(values):
    a=np.asarray(values)
    return dict(**errors(a),signed_min=float(a.min()),signed_max=float(a.max()),
        p95_abs=float(np.percentile(abs(a),95)),count_abs_gt_0_01=int(np.count_nonzero(abs(a)>.01)))


def edge_distances(site):
    """Distance to 80m overview interpolation support, not a science certificate."""
    az=np.radians(np.arange(0,360,.5))
    up,east,north=basis(site['longitude_deg'],site['latitude_deg'])
    tangent=np.sin(az)[:,None]*east+np.cos(az)[:,None]*north
    lo,hi=np.zeros(720),np.full(720,700000.)
    for _ in range(40):
        mid=(lo+hi)/2
        unit=np.cos(mid/R)[:,None]*up+np.sin(mid/R)[:,None]*tangent
        x,y=polar_xy(unit)
        inside=(x>=-303960)&(x<303960)&(y>-303960)&(y<=303960)
        lo=np.where(inside,mid,lo);hi=np.where(inside,hi,mid)
    return lo


def main():
    root=Path(__file__).resolve().parents[1]
    out=root/'data/processed/horizon_improvement_analysis'
    out.mkdir(parents=True,exist_ok=True)
    previous=json.loads((root/'data/processed/horizon_audit/evidence.json').read_text(encoding='utf-8'))
    old_paths=list(previous['protected_artifacts']['sha256'])
    old_paths += [str(p.relative_to(root)) for p in (root/'lunar_model').glob('*.py')]
    old_paths += ['HORIZON_AUDIT.md','docs/SRS.md','docs/FINAL_MODEL_CHECK.md']
    old_paths += [str(p.relative_to(root)) for p in (root/'data/processed/horizon_audit').glob('*') if p.is_file()]
    before={name:sha(root/name) for name in old_paths}
    paths=[root/'data/raw/lola/Site04_final_adj_5mpp_surf.tif',root/'data/cache/wide_dem/LDEM_80S_subset_20m_45000extent.tif',root/'data/cache/wide_dem/LDEM_80S_subset_80m_304000extent.tif']
    before.update({str(p.relative_to(root)):sha(p) for p in paths})
    (out/'protected_before.json').write_text(json.dumps(before,indent=2),encoding='utf-8')
    layers=[read_dem(p) for p in paths]
    source=root/'data/processed/site04_phase3'
    sites=read_table(source/'sites.csv','sites')
    with (source/'horizon_quality.csv').open(encoding='utf-8') as stream:
        archived={(r['site_id'],float(r['azimuth_deg'])):float(r['sampled_horizon_deg']) for r in csv.DictReader(stream)}
    summaries,forensics,rows=[],[],[]
    started=perf_counter()
    for site in sites:
        print('Study nominal',site['site_id'],flush=True)
        _,nominal,_=multiscale_profile(layers,site,radii_m=tuple(RADII),azimuth_step_deg=.25,distance_factor=1)
        print('Study half-distance',site['site_id'],flush=True)
        _,dense,_=multiscale_profile(layers,site,radii_m=tuple(RADII),azimuth_step_deg=.25,distance_factor=.5)
        b=np.array([archived[(site['site_id'],a)] for a in np.arange(0,360,.5)])
        n=np.array([r['sampled_horizon_deg'] for r in nominal])
        f=np.array([r['sampled_horizon_deg'] for r in dense])
        np.testing.assert_allclose(n[::2],b,rtol=0,atol=1e-10)
        interp=(b+np.roll(b,-1))/2
        radial=f[::2]-b
        angular=n[1::2]-interp
        midpoint_radial=f[1::2]-n[1::2]
        combined=f[1::2]-interp
        assert min(radial)>-1e-9 and min(midpoint_radial)>-1e-9
        for i,a in enumerate(np.arange(0,360,.25)):
            rows.append(dict(site_id=site['site_id'],azimuth_deg=a,nominal_distance_horizon_deg=n[i],half_distance_horizon_deg=f[i],old_profile_or_interpolation_deg=b[i//2] if i%2==0 else interp[i//2],strict_status=dense[i]['status']))
        peaks={}
        for mode,change in [('radial_original_az',radial),('angular_midpoint',angular),('joint_midpoint',combined)]:
            selected=np.argsort(abs(change))[-3:][::-1]
            for rank,index in enumerate(selected,1):
                a=float(index*.5+(0 if mode=='radial_original_az' else .25))
                traces=[ray_trace(layers,site,a,fac) for fac in (1,.5)]
                if mode!='radial_original_az':
                    traces += [ray_trace(layers,site,float(index*.5),1),ray_trace(layers,site,float((index*.5+.5)%360),1)]
                case=dict(site_id=site['site_id'],mode=mode,rank=rank,azimuth_deg=a,signed_change_deg=float(change[index]),traces=traces)
                forensics.append(case)
                if rank==1:
                    peaks[mode]=case
        edge=edge_distances(site)
        summary=dict(site_id=site['site_id'],base_match_max_abs_deg=float(abs(n[::2]-b).max()),
            radial_original_az_deg=stats(radial),angular_midpoint_deg=stats(angular),
            radial_midpoint_deg=stats(midpoint_radial),joint_midpoint_deg=stats(combined),
            nominal_coverage_complete=sum(r['coverage_complete'] for r in nominal),dense_coverage_complete=sum(r['coverage_complete'] for r in dense),
            nominal_unknown=sum(r['coverage_status']=='unknown' for r in nominal),dense_unknown=sum(r['coverage_status']=='unknown' for r in dense),
            overview_edge_support_distance_min_m=float(edge.min()),overview_edge_support_distance_max_m=float(edge.max()),
            illustrative_geometry_only_stop_distance_min_m=float(R*np.radians(90-b).min()),
            illustrative_geometry_only_stop_distance_max_m=float(R*np.radians(90-b).max()),
            worst_cases=peaks)
        summaries.append(summary)
        (out/(site['site_id']+'.json')).write_text(json.dumps(summary,indent=2,allow_nan=False),encoding='utf-8')
        print(site['site_id'],'max radial',max(abs(radial)),'max angular',max(abs(angular)),'max joint',max(abs(combined)),flush=True)
    with (out/'direction_comparison.csv').open('w',encoding='utf-8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
    (out/'peak_forensics.json').write_text(json.dumps(forensics,indent=2,allow_nan=False),encoding='utf-8')
    after={name:sha(root/name) for name in before}
    report=dict(scope='Planning diagnostics only; same DEM sampled model, no physical ground truth',
        design=dict(base_azimuth_deg=.5,refined_azimuth_deg=.25,base_distance_m=[5,20,80],refined_distance_m=[2.5,10,40],radii_m=RADII.tolist(),ceiling=None),
        versions=previous['versions'],sites=summaries,total_direction_rows=len(rows),elapsed_seconds=perf_counter()-started,
        preserved_count=len(before),preserved_unchanged=before==after,
        runtime_changed=[name for name in before if name.startswith('lunar_model') and before[name]!=after[name]],
        physical_mae_rmse=None,
        geometry_stop_notice='Only illustrative using sampled local horizon as a mathematical-model lower witness. Not a physical far-field certificate without validated lower surface and uncertainty.')
    (out/'summary.json').write_text(json.dumps(report,indent=2,allow_nan=False),encoding='utf-8')
    assert before==after
    print('FINISHED',len(summaries),'sites',len(rows),'directions; preserved',len(before),flush=True)


if __name__=='__main__':
    main()
