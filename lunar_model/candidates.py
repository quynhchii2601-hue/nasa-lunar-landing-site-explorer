"""Sàng lọc địa hình xác định trên lưới Site04; không lựa chọn ngẫu nhiên."""

from pathlib import Path

import numpy as np
from pyproj import Transformer

from .raster import lunar_crs


def search_candidates(z: np.ndarray,layers: tuple,profile: dict,source: Path,
                      count: int = 8,footprint_radius_m: float = 50,
                      max_slope_deg: float = 10,max_tri_m: float = 8,
                      center_step_m: float = 25,min_separation_m: float = 750,
                      low_tri_quantile: float = 0.25) -> tuple[list[dict],list[dict],dict]:
    """Quét tâm lưới 25 m, kiểm tra tất cả pixel trong đĩa 50 m.

    Giữ slope max ≤10°, TRI max ≤8 m và đầy đủ chín ô nguồn để có gradient.
    Trong tập đó, chỉ giữ mean TRI ở phân vị thấp 25%; xếp mean TRI tăng,
    slope max tăng, row/col tăng; greedy separation 750 m. Không nới tiêu chí
    khi thiếu ứng viên. Mọi ngưỡng/cỡ lưới đều xuất trong báo cáo lựa chọn.
    """
    if (not isinstance(count,int) or count<=0 or not np.isfinite([footprint_radius_m,max_slope_deg,max_tri_m,
            center_step_m,min_separation_m,low_tri_quantile]).all() or footprint_radius_m<=0
            or not 0<=max_slope_deg<=90 or max_tri_m<0 or center_step_m<=0 or min_separation_m<0
            or not 0<low_tri_quantile<=1):
        raise ValueError("Cấu hình tìm ứng viên không hợp lệ")
    slope,aspect,tri = layers
    if any(v.shape!=z.shape for v in layers):
        raise ValueError("Các raster địa hình không cùng shape")
    t = profile["transform"]
    if t.b!=0 or t.d!=0 or t.a<=0 or t.e>=0:
        raise ValueError("Cần lưới north-up")
    crs = lunar_crs(profile["crs"])
    stride = max(1,int(round(center_step_m/min(t.a,-t.e))))
    pad = int(np.ceil(footprint_radius_m/min(t.a,-t.e)))+1
    rr,cc = np.meshgrid(np.arange(pad,z.shape[0]-pad,stride),np.arange(pad,z.shape[1]-pad,stride),indexing="ij")
    rr,cc = rr.ravel(),cc.ravel()
    if not len(rr):
        raise ValueError("DEM quá nhỏ cho footprint")
    valid = np.ones(len(rr),dtype=bool)
    slope_max,tri_max,tri_sum = np.zeros(len(rr)),np.zeros(len(rr)),np.zeros(len(rr))
    offsets = [(dr,dc) for dr in range(-pad,pad+1) for dc in range(-pad,pad+1)
               if (dr*t.e)**2+(dc*t.a)**2<=footprint_radius_m**2]
    for dr,dc in offsets:
        a,b,c = slope[rr+dr,cc+dc],tri[rr+dr,cc+dc],z[rr+dr,cc+dc]
        valid &= np.isfinite(a)&np.isfinite(b)&np.isfinite(c)
        slope_max = np.maximum(slope_max,a)
        tri_max = np.maximum(tri_max,b)
        tri_sum += b
    tri_mean = tri_sum/len(offsets)
    passing = valid&(slope_max<=max_slope_deg)&(tri_max<=max_tri_m)
    cutoff = float(np.quantile(tri_mean[passing],low_tri_quantile)) if passing.any() else None
    eligible = np.flatnonzero(passing&(tri_mean<=cutoff)) if cutoff is not None else np.array([],dtype=int)
    order = np.lexsort((cc[eligible],rr[eligible],slope_max[eligible],tri_mean[eligible]))
    chosen = []
    for index in eligible[order]:
        r,c = int(rr[index]),int(cc[index])
        if all(((r-pr)*t.e)**2+((c-pc)*t.a)**2>=min_separation_m**2 for pr,pc,_ in chosen):
            chosen.append((r,c,int(index)))
        if len(chosen)==count:
            break
    inverse = Transformer.from_crs(crs,crs.geodetic_crs,always_xy=True)
    sites,footprints = [],[]
    for r,c,index in chosen:
        x,y = t.a*(c+0.5)+t.c,t.e*(r+0.5)+t.f
        lon,lat = inverse.transform(x,y)
        site_id = f"SITE04_R{r}_C{c}"
        sites.append(dict(site_id=site_id,latitude_deg=float(lat),longitude_deg=float((lon+180)%360-180),
                          height_m=float(z[r,c]),slope_deg=float(slope_max[index]),
                          aspect_deg=float(aspect[r,c]) if np.isfinite(aspect[r,c]) else None,
                          tri_value=float(tri[r,c]),tri_method="Riley",dem_source=str(source.resolve())))
        footprints.append(dict(site_id=site_id,row=r,column=c,x_m=x,y_m=y,
                               footprint_radius_m=footprint_radius_m,valid_fraction=1.,pixel_count=len(offsets),
                               slope_center_deg=float(slope[r,c]),slope_max_deg=float(slope_max[index]),
                               tri_mean_m=float(tri_mean[index]),tri_max_m=float(tri_max[index]),
                               selection_order=len(sites)))
    report = dict(method="deterministic_grid_then_footprint_then_low_TRI_then_spatial_separation",
                  requested_count=count,selected_count=len(sites),center_step_m=stride*min(t.a,-t.e),
                  total_centers_tested=len(rr),valid_centers=int(valid.sum()),
                  hard_threshold_passing_centers=int(passing.sum()),low_TRI_centers=len(eligible),
                  max_slope_deg=max_slope_deg,max_tri_m=max_tri_m,footprint_radius_m=footprint_radius_m,
                  low_tri_quantile=low_tri_quantile,tri_mean_cutoff_m=cutoff,min_separation_m=min_separation_m,
                  thresholds_relaxed=False,scope="Grid centers tested, not exhaustive search of every possible continuous location",
                  status="enough" if len(sites)>=5 else "insufficient_candidates_no_threshold_relaxation")
    return sites,footprints,report
