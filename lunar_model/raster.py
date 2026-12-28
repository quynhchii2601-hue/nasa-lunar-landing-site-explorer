"""GIS Mặt Trăng: GeoTIFF, Horn/ENU, Riley và chân trời cong có mask."""

from pathlib import Path
import hashlib

import numpy as np
import rasterio
from pyproj import CRS, Transformer, Geod
from rasterio.warp import reproject, Resampling


def lunar_crs(crs: object) -> CRS:
    """Chỉ nhận lưới chiếu theo mét trên cầu Mặt Trăng; không dùng EPSG Trái Đất."""
    if crs is None:
        raise ValueError("GeoTIFF thiếu CRS")
    result = CRS.from_user_input(crs)
    ellipsoid = result.ellipsoid
    if (not result.is_projected or not 1_730_000 < ellipsoid.semi_major_metre < 1_740_000
            or abs(ellipsoid.semi_major_metre - ellipsoid.semi_minor_metre) > 0.01
            or any(axis.unit_conversion_factor != 1 for axis in result.axis_info)):
        raise ValueError("Cần CRS chiếu mét trên cầu Mặt Trăng đã xác minh")
    return result


def inspect_raster(path: Path) -> dict:
    """Metadata nguyên gốc, checksum, mask và bbox địa lý theo chính CRS của file."""
    with path.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    with rasterio.open(path) as src:
        crs = lunar_crs(src.crs)
        inverse = Transformer.from_crs(crs, crs.geodetic_crs, always_xy=True)
        # Densify all four edges; corner-only bbox is wrong near a pole.
        edge = np.linspace(0, 1, 257)
        x = np.concatenate([src.bounds.left + edge * (src.bounds.right-src.bounds.left)]*2
                           + [np.full(257, src.bounds.left), np.full(257, src.bounds.right)])
        y = np.concatenate([np.full(257, src.bounds.bottom), np.full(257, src.bounds.top)]
                           + [src.bounds.bottom + edge * (src.bounds.top-src.bounds.bottom)]*2)
        lon, lat = inverse.transform(x, y)
        forward = Transformer.from_crs(crs.geodetic_crs,crs,always_xy=True)
        south_x,south_y = forward.transform(0,-90)
        includes_south_pole = (src.bounds.left<=south_x<=src.bounds.right
                               and src.bounds.bottom<=south_y<=src.bounds.top)
        minimum, maximum, valid, total = np.inf, -np.inf, 0, 0
        for _, window in src.block_windows(1):
            block = src.read(1, window=window, masked=True).astype("float64")
            values = block.compressed()
            values = values[np.isfinite(values)]
            if len(values):
                minimum, maximum = min(minimum, values.min()), max(maximum, values.max())
            valid += len(values)
            total += block.size
        return dict(path=str(path.resolve()), sha256=checksum, size_bytes=path.stat().st_size,
                    crs_wkt=crs.to_wkt(), crs_projjson=crs.to_json_dict(),
                    reference_radius_m=crs.ellipsoid.semi_major_metre,
                    width=src.width, height=src.height, count=src.count,
                    dtype=list(src.dtypes), resolution_m=list(src.res),
                    transform=list(src.transform)[:6], bounds_m=list(src.bounds),
                    edge_lonlat_bounds_deg=[float(min(lon)), float(min(lat)), float(max(lon)), float(max(lat))],
                    includes_south_pole=includes_south_pole,
                    lonlat_bounds_deg=[-180. if includes_south_pole else float(min(lon)),
                                       -90. if includes_south_pole else float(min(lat)),
                                       180. if includes_south_pole else float(max(lon)),float(max(lat))],
                    nodata=src.nodata if src.nodata is None or np.isfinite(src.nodata) else str(src.nodata),
                    band_units=list(src.units), scales=list(src.scales), offsets=list(src.offsets),
                    tags=src.tags(), band_tags=src.tags(1), valid_pixels=valid,
                    valid_fraction=valid/total,
                    value_range=[float(minimum), float(maximum)] if valid else None)


def read_dem(path: Path) -> tuple[np.ndarray, dict]:
    """Float64 theo đơn vị gốc đã áp dụng scale/offset; NoData -> NaN."""
    with rasterio.open(path) as src:
        lunar_crs(src.crs)
        if src.count != 1 or src.transform.b != 0 or src.transform.d != 0 or src.transform.a <= 0 or src.transform.e >= 0:
            raise ValueError("DEM cần một band và lưới north-up không xoay")
        data = src.read(1, masked=True).astype("float64").filled(np.nan)
        data = data * src.scales[0] + src.offsets[0]
        data[~np.isfinite(data)] = np.nan
        return data, src.profile.copy()


def horn_riley(z: np.ndarray, dx: float, dy: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Horn dz/dgrid-x, dz/dgrid-y (Bắc); Riley 3×3, toàn bộ 9 ô phải hợp lệ."""
    if z.ndim != 2 or min(z.shape) < 3 or not np.isfinite([dx, dy]).all() or min(dx, dy) <= 0:
        raise ValueError("DEM/độ phân giải không hợp lệ")
    a, b, c = z[:-2, :-2], z[:-2, 1:-1], z[:-2, 2:]
    d, e, f = z[1:-1, :-2], z[1:-1, 1:-1], z[1:-1, 2:]
    g, h, i = z[2:, :-2], z[2:, 1:-1], z[2:, 2:]
    valid = np.logical_and.reduce([np.isfinite(v) for v in (a,b,c,d,e,f,g,h,i)])
    p = ((c+2*f+i)-(a+2*d+g))/(8*dx)
    q = ((a+2*b+c)-(g+2*h+i))/(8*dy)
    tri = np.sqrt(sum((v-e)**2 for v in (a,b,c,d,f,g,h,i)))
    output = []
    for v in (p, q, tri):
        result = np.full(z.shape, np.nan)
        result[1:-1, 1:-1] = np.where(valid, v, np.nan)
        output.append(result)
    return tuple(output)


def terrain_layers(z: np.ndarray, profile: dict) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Gradient grid -> ENU qua Jacobian chiếu; điều chỉnh metric theo bán kính bề mặt."""
    crs = lunar_crs(profile["crs"])
    radius = crs.ellipsoid.semi_major_metre
    inv = Transformer.from_crs(crs, crs.geodetic_crs, always_xy=True)
    forward = Transformer.from_crs(crs.geodetic_crs, crs, always_xy=True)
    geod = Geod(a=radius, b=radius)
    t = profile["transform"]
    p, q, tri = horn_riley(z, t.a, -t.e)
    slope, aspect = np.full(z.shape, np.nan), np.full(z.shape, np.nan)
    for first in range(0, z.shape[0], 128):
        last = min(z.shape[0], first+128)
        cols, rows = np.meshgrid(np.arange(z.shape[1])+0.5, np.arange(first,last)+0.5)
        x, y = t.a*cols+t.c, t.e*rows+t.f
        lon, lat = inv.transform(x,y)
        elon, elat, _ = geod.fwd(lon,lat,np.full(lon.shape,90.),np.ones(lon.shape))
        nlon, nlat, _ = geod.fwd(lon,lat,np.zeros(lon.shape),np.ones(lon.shape))
        ex, ey = forward.transform(elon,elat)
        nx, ny = forward.transform(nlon,nlat)
        # DEM z is radial height; distances along actual surface radius R+z.
        scale = radius/(radius+z[first:last])
        east = (p[first:last]*(ex-x)+q[first:last]*(ey-y))*scale
        north = (p[first:last]*(nx-x)+q[first:last]*(ny-y))*scale
        magnitude = np.hypot(east,north)
        slope[first:last] = np.degrees(np.arctan(magnitude))
        aspect[first:last] = np.where(magnitude > 1e-10, np.degrees(np.arctan2(-east,-north))%360, np.nan)
    return slope, aspect, tri


def save_layer(path: Path, values: np.ndarray, profile: dict, unit: str, **tags: str) -> None:
    """Ghi raster dẫn xuất; không bao giờ ghi lên file nguồn."""
    path.parent.mkdir(parents=True, exist_ok=True)
    options = dict(profile, dtype="float32", count=1, nodata=-9999., compress="deflate")
    with rasterio.open(path, "w", **options) as dst:
        dst.write(np.where(np.isfinite(values),values,-9999).astype("float32"),1)
        dst.set_band_unit(1,unit)
        dst.update_tags(**tags)


def bilinear(z: np.ndarray, transform: object, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Nội suy tâm pixel; cả bốn ô phải hợp lệ, không bắc cầu qua NoData."""
    inverse = ~transform
    cols,rows = inverse.a*x+inverse.b*y+inverse.c,inverse.d*x+inverse.e*y+inverse.f
    cols, rows = np.asarray(cols)-0.5, np.asarray(rows)-0.5
    c, r = np.floor(cols).astype(int), np.floor(rows).astype(int)
    inside = (c>=0)&(r>=0)&(c+1<z.shape[1])&(r+1<z.shape[0])
    result = np.full(cols.shape,np.nan)
    ci, ri = c[inside], r[inside]
    u, v = cols[inside]-ci, rows[inside]-ri
    a,b,d,e = z[ri,ci],z[ri,ci+1],z[ri+1,ci],z[ri+1,ci+1]
    result[inside] = (1-u)*(1-v)*a+u*(1-v)*b+(1-u)*v*d+u*v*e
    return result


def spherical_elevation(radius: float, ground_height: float, observer_height: float,
                        distance: np.ndarray, terrain_height: np.ndarray) -> np.ndarray:
    """Vectơ 3D trong mặt phẳng vòng lớn; d là cung trên cầu tham chiếu, m."""
    angle = np.asarray(distance)/radius
    target_radius = radius+np.asarray(terrain_height)
    horizontal = target_radius*np.sin(angle)
    vertical = target_radius*np.cos(angle)-(radius+ground_height+observer_height)
    return np.degrees(np.arctan2(vertical,horizontal))


def solar_incidence(sun_azimuth_deg: float, sun_elevation_deg: float,
                    slope_deg: float, downslope_aspect_deg: float) -> tuple[float,float]:
    """Góc tới tia Mặt Trời trên mặt dốc; AZ Bắc thật, mọi góc vào/ra độ.

    Aspect là hướng dốc xuống. Pháp tuyến đơn vị hướng lên trong ENU là
    (-sin(beta)*sin(A), -sin(beta)*cos(A), cos(beta)); không dùng aspect làm
    phương vị pháp tuyến. Trả (incidence_deg, signed_cos_incidence).
    """
    angles = np.asarray([sun_azimuth_deg,sun_elevation_deg,slope_deg,downslope_aspect_deg],dtype=float)
    if (not np.isfinite(angles).all() or not -90<=sun_elevation_deg<=90
            or not 0<=slope_deg<90):
        raise ValueError("AZ/EL/aspect/slope phải hữu hạn; EL [-90,90], slope [0,90)")
    az,el,beta,aspect = np.radians(angles)
    # Sun unit vector ENU: (cos(el)sin(az), cos(el)cos(az), sin(el)).
    # Aspect points downhill; surface-normal horizontal projection is opposite.
    cos_i = (np.cos(el)*np.sin(beta)*np.cos(az-aspect-np.pi)+np.sin(el)*np.cos(beta))
    cos_i = float(np.clip(cos_i,-1.0,1.0))
    return float(np.degrees(np.arccos(cos_i))),cos_i


def horizon_profile(z: np.ndarray, profile: dict, site: dict, observer_height_m: float = 2,
                    azimuth_step_deg: float = 1, distance_step_m: float = 5,
                    search_radius_m: float = 100_000) -> tuple[list[dict], list[dict]]:
    """Tia vòng lớn 0..<360. Chân trời toàn cục unknown nếu chưa có địa hình xa.

    Bảng phụ giữ cực đại quan sát cục bộ và khoảng liên tục hợp lệ. Không gọi
    cực đại này là chân trời đầy đủ, kể cả khi tia đạt bán kính cấu hình.
    """
    values = [observer_height_m,azimuth_step_deg,distance_step_m,search_radius_m]
    if (not np.isfinite(values).all() or observer_height_m < 0
            or not 0 < azimuth_step_deg <= 180 or min(distance_step_m,search_radius_m)<=0
            or abs(360/azimuth_step_deg-round(360/azimuth_step_deg))>1e-9):
        raise ValueError("Cấu hình chân trời không hợp lệ")
    crs = lunar_crs(profile["crs"])
    radius = crs.ellipsoid.semi_major_metre
    geod = Geod(a=radius,b=radius)
    forward = Transformer.from_crs(crs.geodetic_crs,crs,always_xy=True)
    distances = np.arange(distance_step_m,search_radius_m+distance_step_m/2,distance_step_m)
    if not len(distances):
        raise ValueError("Bán kính nhỏ hơn bước tia")
    official, diagnostics = [], []
    for az in np.arange(0,360,azimuth_step_deg):
        lon,lat,_ = geod.fwd(np.full(distances.shape,site["longitude_deg"]),
                            np.full(distances.shape,site["latitude_deg"]),
                            np.full(distances.shape,az),distances)
        x,y = forward.transform(lon,lat)
        heights = bilinear(z,profile["transform"],x,y)
        missing = np.flatnonzero(~np.isfinite(heights))
        count = int(missing[0]) if len(missing) else len(heights)
        elevation = spherical_elevation(radius,site["height_m"],observer_height_m,
                                        distances[:count],heights[:count])
        local_max = float(elevation.max()) if count else None
        official.append(dict(site_id=site["site_id"],azimuth_deg=float(az),horizon_elevation_deg=None,
                             observer_height_m=observer_height_m,coverage_status="unknown"))
        diagnostics.append(dict(site_id=site["site_id"],azimuth_deg=float(az),
                                local_max_elevation_deg=local_max,
                                continuous_distance_m=float(distances[count-1]) if count else 0,
                                valid_sample_count=count,
                                coverage_reason="edge_or_nodata" if count<len(heights) else "uncertified_far_field"))
    return official,diagnostics


def prepare_lroc(source: Path, destination: Path, dem_profile: dict) -> dict:
    """LROC chỉ để hiển thị: warp ROI lên lưới DEM khi CRS/lưới khác."""
    if source.resolve() == destination.resolve():
        raise ValueError("Không ghi đè LROC gốc")
    with rasterio.open(source) as src:
        source_crs = lunar_crs(src.crs)
        target_crs = lunar_crs(dem_profile["crs"])
        def projection_signature(crs: CRS) -> tuple:
            operation = crs.coordinate_operation
            return (operation.method_code,
                    tuple(sorted((p.code,p.value,p.unit_conversion_factor) for p in operation.params)),
                    crs.ellipsoid.semi_major_metre,crs.ellipsoid.semi_minor_metre,
                    crs.prime_meridian.longitude)
        same_projection = projection_signature(source_crs)==projection_signature(target_crs)
        # CRS datum names differ in these files. Compare numeric operation and radii,
        # then resample only; this does not claim a body-frame transformation.
        same = (src.crs == dem_profile["crs"] and src.transform == dem_profile["transform"]
                and src.width == dem_profile["width"] and src.height == dem_profile["height"])
        if same:
            return dict(path=str(source.resolve()),action="reuse_original",reprojected=False)
        target = np.full((dem_profile["height"],dem_profile["width"]),np.nan,dtype="float32")
        reproject(source=rasterio.band(src,1),destination=target,
                  src_transform=src.transform,src_crs=dem_profile["crs"] if same_projection else src.crs,src_nodata=src.nodata,
                  dst_transform=dem_profile["transform"],dst_crs=dem_profile["crs"],
                  dst_nodata=np.nan,resampling=Resampling.bilinear)
        save_layer(destination,target,dem_profile,"DN",purpose="display_only",
                   source=str(source.resolve()),warning="Resampling does not improve native resolution; frame registration not independently verified")
        return dict(path=str(destination.resolve()),action="crop_align_to_dem",reprojected=not same_projection,
                    native_resolution_m=list(src.res),valid_fraction=float(np.isfinite(target).mean()),
                    warning="Display only; no independent image-to-DEM frame/coregistration validation")
