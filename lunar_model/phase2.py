"""CLI dữ liệu NASA thật, bổ sung pipeline Giai đoạn 1 và giữ nguyên DEMO."""

import argparse
import csv
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys

import numpy as np
from pyproj import Transformer
import rasterio

from .config import Criterion, Constraints, DEMO_CRITERIA
from .horizons import HorizonsError, fetch_ephemeris, request_parameters
from .io import write_table
from .pipeline import evaluate_real
from .raster import (inspect_raster,read_dem,terrain_layers,save_layer,lunar_crs,
                     horizon_profile,prepare_lroc,horn_riley)
from .timebase import parse_utc,format_utc,interval_starts

SOURCES = {
    "dem":"https://pgda.gsfc.nasa.gov/data/LOLA_5mpp/Site04/Site04_final_adj_5mpp_surf.tif",
    "slope":"https://pgda.gsfc.nasa.gov/data/LOLA_5mpp/Site04/Site04_final_adj_5mpp_slp.tif",
    "lroc":"https://data.lroc.im-ldi.com/lroc/view_rdr_product/WAC_ROI_SOUTH_SUMMER_128P",
}
DOCUMENTATION = ["https://pgda.gsfc.nasa.gov/products/78",
                 "https://pgda.gsfc.nasa.gov/data/LOLA_5mpp/README",
                 "https://svs.gsfc.nasa.gov/4720/",
                 "https://ssd.jpl.nasa.gov/horizons/manual.html",
                 "https://ssd-api.jpl.nasa.gov/doc/horizons.html"]


def dump_json(path: Path, value: object) -> None:
    """JSON UTF-8, chặn NaN/Inf; bảo toàn timestamp UTC."""
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2,allow_nan=False,
                              default=lambda v: format_utc(v) if isinstance(v,datetime) else str(v)),encoding="utf-8")


def write_auxiliary(path: Path, rows: list[dict], fields: list[str]) -> None:
    """Bảng phụ tách khỏi schema năm bảng v1."""
    with path.open("w",encoding="utf-8",newline="") as stream:
        writer = csv.DictWriter(stream,fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def locate_inputs(raw: Path) -> dict[str,Path]:
    """Tìm đúng tên dưới data/raw nếu vị trí dự kiến khác thực tế; chặn trùng tên."""
    expected = dict(dem=raw/"lola/Site04_final_adj_5mpp_surf.tif",
                    slope=raw/"lola/Site04_final_adj_5mpp_slp.tif",
                    lroc=raw/"lroc/WAC_ROI_SOUTH_SUMMER_128P.TIF")
    for name,path in expected.items():
        if not path.is_file():
            matches = [p for p in raw.rglob("*") if p.is_file() and p.name.lower()==path.name.lower()]
            if len(matches)!=1:
                raise ValueError(f"Thiếu hoặc trùng {path.name}: {matches}")
            expected[name] = matches[0]
    return expected


def choose_sites(z: np.ndarray, layers: tuple, profile: dict, source: Path,
                 footprint_radius_m: float = 50) -> tuple[list[dict],list[dict]]:
    """Ba tâm gần 35/50/65% chiều rộng, 50% chiều cao từ chính lưới DEM.

    Chỉ lấy footprint đủ DEM và gradient; không gán đây là vị trí an toàn.
    Slope dùng max trong footprint, aspect/TRI lấy tâm, thống kê riêng đi kèm.
    """
    slope,aspect,tri = layers
    crs = lunar_crs(profile["crs"])
    inverse = Transformer.from_crs(crs,crs.geodetic_crs,always_xy=True)
    t = profile["transform"]
    pad = int(np.ceil(footprint_radius_m/min(t.a,-t.e)))+1
    sites,statistics = [],[]
    if min(z.shape)<=2*pad+3:
        raise ValueError("DEM quá nhỏ cho footprint")
    for fraction in (0.35,0.5,0.65):
        anchor = np.array([z.shape[0]//2,round(fraction*z.shape[1])])
        rr,cc = np.meshgrid(np.arange(pad,z.shape[0]-pad,10),np.arange(pad,z.shape[1]-pad,10),indexing="ij")
        order = np.argsort((rr.ravel()-anchor[0])**2+(cc.ravel()-anchor[1])**2)
        selected = None
        for index in order:
            r,c = int(rr.ravel()[index]),int(cc.ravel()[index])
            yy,xx = np.mgrid[-pad:pad+1,-pad:pad+1]
            mask = (xx*t.a)**2+(yy*t.e)**2<=footprint_radius_m**2
            patch = slope[r-pad:r+pad+1,c-pad:c+pad+1][mask]
            if np.isfinite(patch).all() and np.isfinite(tri[r,c]):
                if (r,c) not in [(v["row"],v["column"]) for v in statistics]:
                    selected = (r,c,patch)
                    break
        if selected is None:
            raise ValueError("Không tìm đủ ba footprint hợp lệ")
        r,c,patch = selected
        x,y = t.a*(c+0.5)+t.c,t.e*(r+0.5)+t.f
        lon,lat = inverse.transform(x,y)
        site_id = f"SITE04_R{r}_C{c}"
        sites.append(dict(site_id=site_id,latitude_deg=float(lat),longitude_deg=float((lon+180)%360-180),
                          height_m=float(z[r,c]),slope_deg=float(patch.max()),
                          aspect_deg=float(aspect[r,c]) if np.isfinite(aspect[r,c]) else None,
                          tri_value=float(tri[r,c]),tri_method="Riley",dem_source=str(source.resolve())))
        statistics.append(dict(site_id=site_id,row=r,column=c,x_m=x,y_m=y,
                               footprint_radius_m=footprint_radius_m,footprint_valid_fraction=1.0,
                               footprint_pixel_count=len(patch),slope_center_deg=float(slope[r,c]),
                               slope_mean_deg=float(patch.mean()),slope_max_deg=float(patch.max()),
                               slope_p95_deg=float(np.percentile(patch,95))))
    return sites,statistics


def comparison(slope: np.ndarray,reference: np.ndarray) -> dict:
    """MAE sai khác raster slope cùng lưới/đơn vị; không là MAE chiếu sáng."""
    mask = np.isfinite(slope)&np.isfinite(reference)
    if not mask.any():
        raise ValueError("Không có pixel slope tham chiếu chung")
    difference = slope[mask]-reference[mask]
    return dict(pixel_count=int(mask.sum()),mae_deg=float(np.abs(difference).mean()),
                rmse_deg=float(np.sqrt(np.mean(difference**2))),bias_deg=float(difference.mean()),
                p95_absolute_difference_deg=float(np.percentile(np.abs(difference),95)),
                interpretation="Cross-method raster discrepancy; NASA slope estimator not specified in product README; not independent ground truth")


def run_phase2(root: Path, output: Path, start: str = "2026-11-12T00:00:00Z",
               mission_hours: float = 168, step_hours: float = 1, offline: bool = False,
               azimuth_step_deg: float = 1, distance_step_m: float = 5,
               search_radius_m: float = 100_000, observer_height_m: float = 2,
               footprint_radius_m: float = 50, config: Path | None = None) -> dict:
    """Dữ liệu thật -> GIS -> Horizons -> khả kiến -> đánh giá (nếu đủ dữ liệu)."""
    raw = (root/"data/raw").resolve()
    output = output.resolve()
    if output==raw or raw in output.parents or output in raw.parents:
        raise ValueError("Đầu ra phải tách khỏi data/raw")
    start_time = parse_utc(start)
    interval_starts(start_time,mission_hours,step_hours)
    stop = start_time+timedelta(hours=mission_hours)
    criteria = DEMO_CRITERIA
    constraints = Constraints(50,50,10,8,48,48)  # chỉ minh họa
    if config:
        settings = json.loads(config.read_text(encoding="utf-8"))
        criteria = tuple(Criterion(**c) for c in settings["criteria"])
        constraints = Constraints(**settings["constraints"])
    if not np.isfinite(footprint_radius_m) or footprint_radius_m<=0:
        raise ValueError("Footprint radius cần hữu hạn >0")
    inputs = locate_inputs(raw)
    output.mkdir(parents=True,exist_ok=True)
    dump_json(output/"run_manifest.json",dict(status="running",data_label="REAL",notice="Chưa hoàn thành lần chạy hiện tại"))
    print("Đọc metadata và checksum ba GeoTIFF...",flush=True)
    metadata = {name:inspect_raster(path) for name,path in inputs.items()}
    for name in metadata:
        metadata[name]["source_url"] = SOURCES[name]
        metadata[name]["download_time_utc"] = None  # Không suy diễn từ mtime.
        metadata[name]["product_version"] = "Không có version tag; nhận dạng bằng tên và SHA-256"
    dump_json(output/"raster_metadata.json",metadata)
    dem,profile = read_dem(inputs["dem"])
    radius = lunar_crs(profile["crs"]).ellipsoid.semi_major_metre
    if abs(radius-1_737_400)>0.01 or metadata["dem"]["scales"] != [1.0] or metadata["dem"]["offsets"] != [0.0]:
        raise ValueError("Site04 datum/scale khác sản phẩm đã xác minh")
    metadata["dem"]["interpreted_value_unit"] = "m radial height above 1737400 m sphere"
    metadata["slope"]["interpreted_value_unit"] = "degree (NASA product README)"
    metadata["lroc"]["interpreted_value_unit"] = "8-bit browse DN, display only; not calibrated radiance"
    dump_json(output/"raster_metadata.json",metadata)
    print("Tính Horn slope, aspect ENU và Riley TRI...",flush=True)
    layers = terrain_layers(dem,profile)
    for name,values,unit in zip(("slope","aspect","tri"),layers,("deg","deg","m")):
        save_layer(output/f"{name}.tif",values,profile,unit,method="Horn_ENU" if name!="tri" else "Riley_3x3",
                   frame="MOON_ME_DE421",source_sha256=metadata["dem"]["sha256"])
    reference,reference_profile = read_dem(inputs["slope"])
    if any(profile[key]!=reference_profile[key] for key in ("crs","transform","width","height")):
        raise ValueError("NASA slope không cùng lưới DEM; không so sánh pixel trực tiếp")
    stats = comparison(layers[0],reference)
    p,q,_ = horn_riley(dem,profile["transform"].a,-profile["transform"].e)
    stats["projected_horn_comparison"] = comparison(np.degrees(np.arctan(np.hypot(p,q))),reference)
    del p,q,reference
    dump_json(output/"slope_comparison.json",stats)
    sites,footprints = choose_sites(dem,layers,profile,inputs["dem"],footprint_radius_m)
    write_table(output/"sites.csv","sites",sites)
    write_auxiliary(output/"footprints.csv",footprints,list(footprints[0]))
    terrain_screening = []
    for site in sites:
        violations = []
        for field,limit in (("slope_deg",constraints.max_slope_deg),("tri_value",constraints.max_tri_value)):
            if limit is not None and site[field]>limit:
                violations.append(f"{field}={site[field]:.6g} > {limit:g}")
        terrain_screening.append(dict(site_id=site["site_id"],slope_deg=site["slope_deg"],tri_value=site["tri_value"],
                                      known_violations_json=json.dumps(violations),
                                      status="terrain_threshold_exceeded" if violations else "terrain_only_pass_not_landing_certification"))
    write_auxiliary(output/"terrain_screening.csv",terrain_screening,list(terrain_screening[0]))
    print("Tính chân trời cong từng phương vị; giữ unknown cho địa hình xa chưa có...",flush=True)
    horizon,diagnostics = [],[]
    for site in sites:
        h,d = horizon_profile(dem,profile,site,observer_height_m,azimuth_step_deg,distance_step_m,search_radius_m)
        horizon.extend(h)
        diagnostics.extend(d)
    write_table(output/"horizon.csv","horizon",horizon)
    write_auxiliary(output/"horizon_local_diagnostics.csv",diagnostics,list(diagnostics[0]))
    overlay = prepare_lroc(inputs["lroc"],output/"lroc_on_dem.tif",profile)
    manifest = dict(schema_version="1.0",data_label="REAL",body="Moon",reference_frame="MOON_ME_DE421",
                    vertical_datum="Radial height m above sphere R=1737400 m",reference_radius_m=radius,
                    source="NASA LOLA + LROC + JPL Horizons; no synthetic ephemeris",
                    documentation=DOCUMENTATION,created_at_utc=format_utc(datetime.now(timezone.utc)),
                    longitude_convention="east_positive_-180_180",latitude_type="planetocentric",
                    units=dict(angle="deg",length="m",duration="h",time="UTC"),
                    raster_metadata=metadata,lroc_overlay=overlay,tri_method="Riley",tri_window_cells=3,
                    resolution_m=metadata["dem"]["resolution_m"][0],
                    footprint=dict(radius_m=footprint_radius_m,slope_aggregation="max",tri_aggregation="center"),
                    horizon=dict(method="body_fixed_3d",observer_height_m=observer_height_m,
                                 search_radius_m=search_radius_m,azimuth_step_deg=azimuth_step_deg,
                                 distance_step_m=distance_step_m,far_field_certified=False),
                    time_coverage_utc=[start,format_utc(stop)],mission_hours=mission_hours,step_hours=step_hours,
                    landing_times_utc=[start],criteria=[asdict(c) for c in criteria],constraints=asdict(constraints),
                    thresholds_notice="Các ngưỡng và trọng số chỉ minh họa, không là tiêu chuẩn NASA",
                    interval_convention="[t_i,min(t_i+step,end))",files=dict(sites="sites.csv",horizon="horizon.csv",ephemeris="ephemeris.csv"),
                    warnings=["DEM Site04 giới hạn; chưa có địa hình xa để xác nhận chân trời thực",
                              "Không chứng nhận an toàn hạ cánh; chưa có count/uncertainty raster",
                              "LROC là ảnh ghép lịch sử để hiển thị, không là bản đồ chiếu sáng nhiệm vụ",
                              "Horizon lấy mẫu tia và nội suy DEM; cần kiểm tra hội tụ độ phân giải"])
    # Validate observer coordinates and units before making any live requests.
    for site in sites:
        request_parameters(site,10,start_time,stop,step_hours,observer_height_m,radius)
    print("Truy vấn/cache JPL Horizons Moon 301, Sun 10 và Earth 399...",flush=True)
    ephemeris,provenance = [],[]
    errors = []
    # Per-site failures preserve successful sites and all validated raw cache files.
    for site in sites:
        try:
            rows,provenance_rows = fetch_ephemeris([site],start_time,stop,step_hours,observer_height_m,
                                                  radius,root/"data/cache/horizons",offline)
            ephemeris.extend(rows)
            provenance.extend(provenance_rows)
        except HorizonsError as exc:
            errors.append(dict(site_id=site["site_id"],error=str(exc)))
    write_table(output/"ephemeris.csv","ephemeris",ephemeris)
    manifest["horizons"] = dict(status="success" if len(provenance)==6 else "partial" if provenance else "unavailable",
                                endpoint="https://ssd.jpl.nasa.gov/api/horizons.api",provenance=provenance,errors=errors,
                                observer_convention="GEODETIC east lon deg, spherical lat deg, (DEM height + observer AGL)/1000 km",
                                frame_validation="MOON_ME or MEAN_ME (high precision) interpreted as documented DE421 mean Earth; alias binding is an inference from JPL manual; sphere 1737.4 km and coordinate echo checked")
    dump_json(output/"ephemeris_summary.json",[
        dict(site_id=site["site_id"],sample_count=sum(r["site_id"]==site["site_id"] for r in ephemeris),
             **{key:[min(r[key] for r in ephemeris if r["site_id"]==site["site_id"]),
                      max(r[key] for r in ephemeris if r["site_id"]==site["site_id"])]
                for key in ("sun_az_deg","sun_el_deg","earth_az_deg","earth_el_deg")})
        for site in sites if site["site_id"] in {r["site_id"] for r in ephemeris}])
    completed_ids = {row["site_id"] for row in ephemeris}
    visibility,metrics,scenarios,ranking,blocked = [],[],[],[],[]
    if completed_ids:
        visibility,metrics,scenarios,ranking,blocked = evaluate_real(
            [s for s in sites if s["site_id"] in completed_ids],
            [h for h in horizon if h["site_id"] in completed_ids],ephemeris,manifest,
            [start],mission_hours,step_hours,criteria,constraints)
    blocked.extend(dict(site_id=s["site_id"],landing_time_utc=start,reason="Thiếu ephemeris Horizons hợp lệ")
                   for s in sites if s["site_id"] not in completed_ids)
    for name,rows in (("visibility",visibility),("scenarios",scenarios),("ranking",ranking)):
        write_table(output/f"{name}.csv","scenarios" if name=="ranking" else name,rows)
    write_auxiliary(output/"blocked_scenarios.csv",blocked,["site_id","landing_time_utc","reason"])
    dump_json(output/"metrics.json",metrics)
    manifest.update(status="partial_missing_horizon" if blocked else "complete_for_sampled_model",
                    blocked=blocked,candidate_count=len(sites),evaluated_count=len(scenarios),
                    feasible_count=len(ranking),best_site_id=ranking[0]["site_id"] if ranking else None,
                    slope_comparison=stats,terrain_ranges={name:[float(np.nanmin(v)),float(np.nanmax(v))]
                    for name,v in zip(("slope_deg","aspect_deg","tri_m"),layers)},
                    tests="See docs/PHASE_2_VALIDATION.md; not implied by pipeline execution")
    dump_json(output/"run_manifest.json",manifest)
    return manifest


def main() -> None:
    """Terminal entry point riêng cho REAL; main.py DEMO giữ nguyên hành vi."""
    for stream in (sys.stdout,sys.stderr):
        if hasattr(stream,"reconfigure"):
            stream.reconfigure(encoding="utf-8")
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description="NASA lunar model — dữ liệu thật, chân trời thiếu giữ unknown")
    parser.add_argument("--output",type=Path,default=root/"data/processed/site04_real")
    parser.add_argument("--landing",default="2026-11-12T00:00:00Z")
    parser.add_argument("--mission-hours",type=float,default=168)
    parser.add_argument("--step-hours",type=float,default=1)
    parser.add_argument("--azimuth-step-deg",type=float,default=1)
    parser.add_argument("--distance-step-m",type=float,default=5)
    parser.add_argument("--search-radius-m",type=float,default=100_000)
    parser.add_argument("--observer-height-m",type=float,default=2)
    parser.add_argument("--footprint-radius-m",type=float,default=50)
    parser.add_argument("--config",type=Path)
    parser.add_argument("--offline",action="store_true")
    args = parser.parse_args()
    try:
        report = run_phase2(root,args.output,args.landing,args.mission_hours,args.step_hours,args.offline,
                            args.azimuth_step_deg,args.distance_step_m,args.search_radius_m,
                            args.observer_height_m,args.footprint_radius_m,args.config)
    except (ValueError,OSError,KeyError,TypeError) as exc:
        parser.exit(2,f"Lỗi dữ liệu thật: {exc}\n")
    print(f"Horizons: {report['horizons']['status']}; evaluated={report['evaluated_count']}; status={report['status']}")
    print(f"Đầu ra: {args.output.resolve()}")


if __name__=="__main__":
    main()
