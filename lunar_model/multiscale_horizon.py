"""Chân trời lồng DEM: hội tụ bán kính tách khỏi chứng minh địa hình ngoài vùng."""

import numpy as np
from pyproj import Geod,Transformer

from .raster import lunar_crs,bilinear,spherical_elevation


def classify_direction(maxima: list[float],covered: bool,radii_m: list[float],radius_m: float,
                       ground_height_m: float,observer_height_m: float,tolerance_deg: float,
                       terrain_ceiling_m: float | None = None) -> tuple[bool,str,float | None]:
    """Ổn định hai lần tăng R cuối + không lỗ dữ liệu + bound ngoài vùng.

    Ceiling là giả định tường minh về độ cao địa hình toàn Moon, không là DEM
    và không suy từ cực đại của ROI. Nếu không cung cấp, luôn giữ unknown.
    Với r_ceiling >= r_observer, EL(d) giảm theo d trên (0,pi*R), nên giá trị
    tại R_max là upper bound mọi vật cản xa hơn dưới giả định ceiling đó.
    """
    maxima = np.asarray(maxima,dtype=float)
    radii = np.asarray(radii_m,dtype=float)
    geometry = np.asarray([radius_m,ground_height_m,observer_height_m],dtype=float)
    if (len(maxima)!=len(radii) or len(maxima)<3 or not np.isfinite(tolerance_deg)
            or tolerance_deg<0 or not np.isfinite(geometry).all() or radius_m<=0
            or observer_height_m<0 or ground_height_m<=-radius_m
            or not np.isfinite(radii).all() or np.any(radii<=0)
            or np.any(np.diff(radii)<=0) or radii[-1]>=np.pi*radius_m):
        raise ValueError("Bán kính, hình học hoặc sai số horizon không hợp lệ")
    if not covered or not np.isfinite(maxima).all():
        return False,"missing_terrain",None
    changes = np.diff(maxima)
    if np.any(changes < -1e-8):
        raise ValueError("Horizon cực đại tích lũy không được giảm khi tăng bán kính")
    if np.max(changes[-2:])>tolerance_deg:
        return False,"radius_not_converged",None
    if terrain_ceiling_m is None:
        return False,"converged_but_unbounded_terrain_beyond_DEM",None
    if (not np.isfinite(terrain_ceiling_m) or terrain_ceiling_m<ground_height_m+observer_height_m
            or radius_m+terrain_ceiling_m<=0):
        raise ValueError("Terrain ceiling phải hữu hạn và cao hơn observer")
    bound = float(spherical_elevation(radius_m,ground_height_m,observer_height_m,
                                     np.array([radii_m[-1]]),np.array([terrain_ceiling_m]))[0])
    if bound>=maxima[-1]-tolerance_deg:
        return False,"unseen_terrain_could_raise_horizon",bound
    return True,"converged_with_explicit_terrain_ceiling_assumption",bound


def sample_nested(x: np.ndarray,y: np.ndarray,layers: list[tuple[np.ndarray,dict]]) -> tuple[np.ndarray,np.ndarray]:
    """Ưu tiên raster mịn nhất trong footprint nội suy; NoData bên trong không bị lấp.

    Chỉ chuyển sang raster kế tiếp khi tọa độ nằm ngoài footprint hỗ trợ nội
    suy của raster mịn hơn. Trả source index để kiểm tra seam và mức phân giải.
    """
    output = np.full(x.shape,np.nan)
    sources = np.full(x.shape,-1,dtype=int)
    assigned = np.zeros(x.shape,dtype=bool)
    for index,(z,profile) in enumerate(layers):
        t = profile["transform"]
        if t.b!=0 or t.d!=0:
            raise ValueError("Các DEM phải là lưới north-up cùng tọa độ chiếu")
        cols,rows = (x-t.c)/t.a-0.5,(y-t.f)/t.e-0.5
        inside = (cols>=0)&(rows>=0)&(cols<z.shape[1]-1)&(rows<z.shape[0]-1)&~assigned
        if inside.any():
            output[inside] = bilinear(z,t,x[inside],y[inside])
            sources[inside] = index
            assigned[inside] = True
    return output,sources


def multiscale_profile(layers: list[tuple[np.ndarray,dict]],site: dict,
                       radii_m: tuple = (50_000,100_000,150_000,200_000,250_000),
                       azimuth_step_deg: float = 0.5,observer_height_m: float = 2,
                       tolerance_deg: float = 0.01,terrain_ceiling_m: float | None = None,
                       distance_factor: float = 1) -> tuple[list[dict],list[dict],list[dict]]:
    """Tia 5 m trong 25 km, 20 m đến 30 km, 80 m xa hơn; dùng 3D spherical.

    5 m DEM được ưu tiên nơi có coverage; vùng còn lại dùng 20 m trong 30 km,
    80 m phía ngoài. Không lấy overview trung bình làm bound cực đại tuyệt đối.
    Complete chỉ có nghĩa mô hình lấy mẫu hội tụ dưới ceiling được khai báo.
    """
    radii = np.asarray(radii_m,dtype=float)
    settings = [azimuth_step_deg,observer_height_m,tolerance_deg,distance_factor]
    if (not np.isfinite(settings).all() or not 0<azimuth_step_deg<=180
            or abs(360/azimuth_step_deg-round(360/azimuth_step_deg))>1e-8
            or observer_height_m<0 or tolerance_deg<0 or distance_factor<=0
            or len(radii)<3 or not np.isfinite(radii).all() or np.any(np.diff(radii)<=0)
            or radii[0]<=0):
        raise ValueError("Cấu hình horizon đa độ phân giải không hợp lệ")
    crs = lunar_crs(layers[0][1]["crs"])
    radius = crs.ellipsoid.semi_major_metre
    if radii[-1]>=np.pi*radius:
        raise ValueError("Bán kính khảo sát phải nhỏ hơn nửa chu vi Moon")
    # Numeric projected coordinates are interchangeable only after verifying the operation.
    for _,p in layers:
        other = lunar_crs(p["crs"])
        transform = Transformer.from_crs(crs,other,always_xy=True)
        expected_x,expected_y = np.array([-10000.,10000.,0.,0.]),np.array([0.,0.,10000.,-10000.])
        px,py = transform.transform(expected_x,expected_y)
        if not np.allclose(px,expected_x,atol=1e-5) or not np.allclose(py,expected_y,atol=1e-5):
            raise ValueError("DEM lồng không cùng phép chiếu; cần adapter chuyển hệ được kiểm tra")
    geod = Geod(a=radius,b=radius)
    forward = Transformer.from_crs(crs.geodetic_crs,crs,always_xy=True)
    maximum_radius = float(radii[-1])
    distances = np.unique(np.concatenate([
        np.arange(5*distance_factor,min(25000,maximum_radius)+1e-6,5*distance_factor),
        np.arange(25000+20*distance_factor,min(30000,maximum_radius)+1e-6,20*distance_factor),
        np.arange(30000+80*distance_factor,maximum_radius+1e-6,80*distance_factor),radii]))
    profile_rows,diagnostics,convergence = [],[],[]
    for az in np.arange(0,360,azimuth_step_deg):
        lon,lat,_ = geod.fwd(np.full(distances.shape,site["longitude_deg"]),
                            np.full(distances.shape,site["latitude_deg"]),np.full(distances.shape,az),distances)
        x,y = forward.transform(lon,lat)
        # Outside 30 km do not use the intermediate DEM, keeping far-field resolution explicit.
        heights,sources = sample_nested(x,y,layers)
        beyond = distances>30000
        heights[beyond],sources_far = sample_nested(x[beyond],y[beyond],layers[-1:])
        sources[beyond] = np.where(sources_far>=0,len(layers)-1,-1)
        finite = np.isfinite(heights)
        elevations = spherical_elevation(radius,site["height_m"],observer_height_m,distances,heights)
        maxima = [float(np.max(elevations[(distances<=r)&finite])) if np.any((distances<=r)&finite) else float("nan") for r in radii]
        covered = bool(finite.all())
        complete,reason,bound = classify_direction(maxima,covered,list(radii),radius,site["height_m"],
                                                   observer_height_m,tolerance_deg,terrain_ceiling_m)
        profile_rows.append(dict(site_id=site["site_id"],azimuth_deg=float(az),
                                 horizon_elevation_deg=maxima[-1] if complete else None,
                                 observer_height_m=observer_height_m,coverage_status="complete" if complete else "unknown"))
        for index,(r,h) in enumerate(zip(radii,maxima)):
            convergence.append(dict(site_id=site["site_id"],azimuth_deg=float(az),radius_m=float(r),
                                    sampled_max_elevation_deg=h if np.isfinite(h) else None,
                                    change_from_previous_deg=h-maxima[index-1] if index and np.isfinite([h,maxima[index-1]]).all() else None,
                                    coverage_complete=bool(finite[distances<=r].all())))
        diagnostics.append(dict(site_id=site["site_id"],azimuth_deg=float(az),
                                sampled_horizon_deg=maxima[-1] if np.isfinite(maxima[-1]) else None,
                                coverage_complete=covered,valid_samples=int(finite.sum()),sample_count=len(distances),
                                max_final_two_changes_deg=float(max(np.diff(maxima)[-2:])) if np.isfinite(maxima).all() else None,
                                beyond_radius_elevation_bound_deg=bound,terrain_ceiling_m=terrain_ceiling_m,
                                status=reason,coverage_status="complete" if complete else "unknown"))
    return profile_rows,diagnostics,convergence
