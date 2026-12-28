"""Targeted C86 seam diagnostics, planning only; never modifies DEM heights."""
import json
from pathlib import Path

import numpy as np
from pyproj import Geod, Transformer

from lunar_model.io import read_table
from lunar_model.raster import read_dem, bilinear, lunar_crs, spherical_elevation
from lunar_model.multiscale_horizon import sample_nested
from scripts.horizon_audit import R


def main():
    root=Path(__file__).resolve().parents[1]
    out=root/'data/processed/horizon_improvement_analysis'
    layers=[read_dem(root/p) for p in ('data/raw/lola/Site04_final_adj_5mpp_surf.tif','data/cache/wide_dem/LDEM_80S_subset_20m_45000extent.tif')]
    site=read_table(root/'data/processed/site04_phase3/sites.csv','sites')[0]
    crs=lunar_crs(layers[0][1]['crs'])
    forward=Transformer.from_crs(crs.geodetic_crs,crs,always_xy=True)
    geod=Geod(a=R,b=R)
    def xy(az,d):
        d=np.asarray(d)
        lon,lat,_=geod.fwd(np.full(d.shape,site['longitude_deg']),np.full(d.shape,site['latitude_deg']),np.full(d.shape,az),d)
        return forward.transform(lon,lat)
    cases=[]
    for az in (71.,71.25,71.5,71.75,72.):
        lo,hi=490.,520.
        for _ in range(50):
            mid=(lo+hi)/2
            x,_=xy(az,np.array([mid]))
            if x[0]>=-8997.5: lo=mid
            else: hi=mid
        boundary=(lo+hi)/2
        distances=np.unique(np.r_[np.arange(490,520.001,2.5),boundary-1e-5,boundary+1e-5])
        x,y=xy(az,distances)
        heights,sources=sample_nested(x,y,layers)
        fine=bilinear(*[layers[0][0],layers[0][1]['transform']],x,y)
        medium=bilinear(*[layers[1][0],layers[1][1]['transform']],x,y)
        elevation=spherical_elevation(R,site['height_m'],2,distances,heights)
        rows=[]
        for i,d in enumerate(distances):
            rows.append(dict(distance_m=float(d),x_m=float(x[i]),source_index=int(sources[i]),
                fine_height_m=float(fine[i]) if np.isfinite(fine[i]) else None,
                medium_height_m=float(medium[i]),selected_height_m=float(heights[i]),
                selected_elevation_deg=float(elevation[i])))
        i=int(np.searchsorted(distances,boundary-1e-5))
        cases.append(dict(azimuth_deg=az,west_interpolation_support_boundary_distance_m=boundary,
            fine_minus_medium_just_inside_m=float(fine[i]-medium[i]),
            selected_elevation_just_inside_deg=float(elevation[i]),
            selected_elevation_just_outside_deg=float(elevation[i+1]),samples=rows))
    (out/'c86_seam_diagnostics.json').write_text(json.dumps(dict(site_id=site['site_id'],notice='Same-input model seam, not measured physical discontinuity; no datum correction applied',cases=cases),indent=2,allow_nan=False),encoding='utf-8')
    for c in cases:
        print(c['azimuth_deg'],c['west_interpolation_support_boundary_distance_m'],c['fine_minus_medium_just_inside_m'],c['selected_elevation_just_inside_deg'],c['selected_elevation_just_outside_deg'])


if __name__=='__main__':
    main()
