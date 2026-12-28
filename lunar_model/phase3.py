"""Ứng viên thật + COG diện rộng + chân trời hội tụ + so sánh nhiều nhiệm vụ."""

import argparse
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import sys
from datetime import datetime,timedelta,timezone

import numpy as np
from rasterio.transform import Affine

from .candidates import search_candidates
from .config import Constraints,DEMO_CRITERIA,Criterion
from .horizons import HorizonsError,fetch_ephemeris
from .io import read_table,write_table
from .multiscale_horizon import multiscale_profile,classify_direction
from .phase2 import dump_json,write_auxiliary
from .pipeline import evaluate_real
from .raster import read_dem,bilinear,solar_incidence
from .timebase import parse_utc,format_utc,interval_starts
from .wide_dem import probe_remote,cache_window


def protected_output(root: Path,output: Path) -> Path:
    """Không cho GĐ3 ghi đè raw, DEMO, GĐ2 hoặc thư mục cha của chúng."""
    target = output.resolve()
    for folder in (root/"data/raw",root/"data/demo",root/"data/processed/demo",root/"data/processed/site04_real"):
        folder = folder.resolve()
        if target==folder or target in folder.parents or folder in target.parents:
            raise ValueError(f"Thư mục được bảo toàn: {folder}")
    return target


def checksum(path: Path) -> str:
    """SHA-256 streaming cho các artifact đã có."""
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


def conditional_assumptions(terrain_ceiling_m: float,azimuth_step_deg: float) -> list[str]:
    """Các giả định conditional phải môושם cấu hình thực đã chạy."""
    return [f"All lunar terrain radial heights <= {terrain_ceiling_m:g} m above R=1737400 m",
            f"Numerical horizon on sampled 5/20/80 m terrain, {azimuth_step_deg:g} deg rays; not a subpixel obstruction guarantee"]


def overlap_statistics(z: np.ndarray,profile: dict,wide: np.ndarray,wide_profile: dict) -> dict:
    """So chênh cao tại tâm 5 m lấy cách 100 m; không tự hiệu chỉnh bias/seam."""
    rows,cols = np.meshgrid(np.arange(1,z.shape[0]-1,20),np.arange(1,z.shape[1]-1,20),indexing="ij")
    t = profile["transform"]
    reference = bilinear(wide,wide_profile["transform"],t.a*(cols+0.5)+t.c,t.e*(rows+0.5)+t.f)
    diff = z[rows,cols]-reference
    diff = diff[np.isfinite(diff)]
    if not len(diff):
        raise ValueError("Không có vùng giao hợp lệ Site04/DEM rộng")
    return dict(sample_count=len(diff),sample_spacing_m=100,median_difference_m=float(np.median(diff)),
                mean_difference_m=float(diff.mean()),mae_m=float(np.abs(diff).mean()),
                p95_absolute_difference_m=float(np.percentile(np.abs(diff),95)),
                rmse_m=float(np.sqrt(np.mean(diff**2))),automatic_vertical_correction=False,
                notice="Different resolutions/track adjustments; discrepancy is not independent truth error")


def evaluate_outputs(output: Path,sites: list[dict],horizon: list[dict],ephemeris: list[dict],
                     manifest: dict,landings: list[str],mission_hours: float,step_hours: float) -> dict:
    """Dùng pipeline toán học hiện có, xuất CSV v1 và lý do chặn riêng."""
    output.mkdir(parents=True,exist_ok=True)
    write_table(output/"sites.csv","sites",sites)
    write_table(output/"horizon.csv","horizon",horizon)
    write_table(output/"ephemeris.csv","ephemeris",ephemeris)
    complete_ids = {row["site_id"] for row in ephemeris}
    visibility,metrics,scenarios,ranking,blocked = [],[],[],[],[]
    criteria = tuple(Criterion(**item) for item in manifest.get("criteria", []))
    if not criteria:
        criteria = DEMO_CRITERIA
    if complete_ids:
        visibility,metrics,scenarios,ranking,blocked = evaluate_real(
            [s for s in sites if s["site_id"] in complete_ids],
            [h for h in horizon if h["site_id"] in complete_ids],ephemeris,manifest,
            landings,mission_hours,step_hours,criteria,Constraints(**manifest["constraints"]))
    site_lookup={s["site_id"]:s for s in sites}
    ephemeris_lookup={(r["site_id"],r["time_utc"]):r for r in ephemeris}
    incidence_rows=[]
    for row in visibility:
        site=site_lookup[row["site_id"]]
        source=ephemeris_lookup[(row["site_id"],row["time_utc"])]
        valid=(row["sun_visible"] is not None and site.get("slope_deg") is not None
               and site.get("aspect_deg") is not None)
        incidence,cosine=(solar_incidence(source["sun_az_deg"],source["sun_el_deg"],
                                          site["slope_deg"],site["aspect_deg"]) if site.get("slope_deg") is not None
                          and site.get("aspect_deg") is not None else (None,None))
        incidence_rows.append(dict(site_id=row["site_id"],time_utc=row["time_utc"],
                                   incidence_deg=incidence,cos_incidence=cosine,
                                   status="derived" if valid else "unknown_missing_visibility_or_terrain"))
    blocked.extend(dict(site_id=s["site_id"],landing_time_utc=landing,reason="Thiếu ephemeris Horizons hợp lệ")
                   for s in sites if s["site_id"] not in complete_ids for landing in landings)
    for name,rows in (("visibility",visibility),("scenarios",scenarios),("ranking",ranking)):
        write_table(output/f"{name}.csv","scenarios" if name=="ranking" else name,rows)
    write_auxiliary(output/"solar_incidence.csv",incidence_rows,
                    ["site_id","time_utc","incidence_deg","cos_incidence","status"])
    write_auxiliary(output/"blocked_scenarios.csv",blocked,["site_id","landing_time_utc","reason"])
    dump_json(output/"metrics.json",metrics)
    report = deepcopy(manifest)
    report["criteria"] = [c.__dict__ for c in criteria]
    report.setdefault("files",{})["solar_incidence"]="solar_incidence.csv"
    # The inherited source record time is distinct from this derived report's time.
    report.setdefault("source_phase2_created_at_utc",manifest.get("created_at_utc"))
    report["created_at_utc"] = format_utc(datetime.now(timezone.utc))
    report.update(candidate_count=len(sites),scenario_count=len(sites)*len(landings),
                  evaluated_count=len(scenarios),blocked_count=len(blocked),feasible_count=len(ranking),
                  blocked=blocked,
                  best_site_id=ranking[0]["site_id"] if ranking else None,
                  best_landing_time_utc=format_utc(ranking[0]["landing_time_utc"]) if ranking else None,
                  status="partial_unknown_horizon_or_ephemeris" if blocked else "evaluated_under_declared_model")
    dump_json(output/"run_manifest.json",report)
    return report


def run_phase3(root: Path,output: Path,offline: bool = False,count: int = 8,
               landings: list[str] | None = None,mission_hours: float = 168,step_hours: float = 1,
               terrain_ceiling_m: float | None = None,azimuth_step_deg: float = 0.5) -> dict:
    """Kết quả nghiêm ngặt luôn riêng; ceiling tùy chọn tạo nhánh có điều kiện rõ ràng."""
    output = protected_output(root,output)
    output.mkdir(parents=True,exist_ok=True)
    dump_json(output/"run_manifest.json",dict(data_label="REAL",phase=3,status="running_not_complete"))
    # Explore the existing cached time span without relaxing constraints or new API data.
    landings = landings or [format_utc(parse_utc("2026-11-12T00:00:00Z")+timedelta(days=day)) for day in range(15)]
    parsed = list(map(parse_utc,landings))
    if not parsed or len(set(parsed))!=len(parsed):
        raise ValueError("Landing rỗng/trùng")
    for time in parsed:
        interval_starts(time,mission_hours,step_hours)
    preserved = {str(p.resolve()):checksum(p) for folder in (root/"data/processed/demo",root/"data/processed/site04_real")
                 for p in folder.iterdir() if p.is_file()}
    raw = root/"data/raw/lola/Site04_final_adj_5mpp_surf.tif"
    phase2 = root/"data/processed/site04_real"
    manifest = json.loads((phase2/"run_manifest.json").read_text(encoding="utf-8"))
    if checksum(raw)!=manifest["raster_metadata"]["dem"]["sha256"]:
        raise ValueError("DEM gốc không khớp nguồn dẫn xuất GĐ2")
    z,profile = read_dem(raw)
    layer_arrays = []
    import rasterio
    for name in ("slope","aspect","tri"):
        path = phase2/f"{name}.tif"
        with rasterio.open(path) as src:
            if (src.tags().get("source_sha256")!=manifest["raster_metadata"]["dem"]["sha256"]
                    or src.shape!=z.shape or src.transform!=profile["transform"] or src.crs!=profile["crs"]):
                raise ValueError("Raster dẫn xuất GĐ2 khác nguồn/lưới")
        layer_arrays.append(read_dem(path)[0])
    sites,footprints,selection = search_candidates(z,tuple(layer_arrays),profile,raw,count=count)
    del layer_arrays
    write_table(output/"sites.csv","sites",sites)
    write_auxiliary(output/"footprints.csv",footprints,list(footprints[0]) if footprints else ["site_id"])
    dump_json(output/"candidate_selection.json",selection)
    if not sites:
        raise ValueError("Không có ứng viên; không nới ngưỡng")
    cache = root/"data/cache/wide_dem"
    cache.mkdir(parents=True,exist_ok=True)
    metadata_path = cache/"remote_metadata.json"
    if offline:
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    else:
        metadata = probe_remote()
        dump_json(metadata_path,metadata)
    if offline and not all((cache/f"LDEM_80S_subset_{resolution}m_{extent}extent.tif").exists()
                           for resolution,extent in ((20,45000),(80,304000))):
        raise ValueError("Offline: thiếu subset DEM diện rộng")
    medium,medium_profile,medium_meta = cache_window(cache,metadata,45000,20,offline=offline)
    far,far_profile,far_meta = cache_window(cache,metadata,304000,80,offline=offline)
    dump_json(output/"wide_dem_metadata.json",dict(source=metadata,subsets=[medium_meta,far_meta]))
    overlap = overlap_statistics(z,profile,medium,medium_profile)
    dump_json(output/"dem_overlap.json",overlap)
    layers = [(z,profile),(medium,medium_profile),(far,far_profile)]
    horizon,diagnostics,convergence = [],[],[]
    radii = [50000,100000,150000,200000,250000,275000,285000]
    for site in sites:
        print(f"Horizon đa độ phân giải: {site['site_id']}",flush=True)
        h,d,c = multiscale_profile(layers,site,radii_m=tuple(radii),azimuth_step_deg=azimuth_step_deg)
        horizon.extend(h);diagnostics.extend(d);convergence.extend(c)
    write_auxiliary(output/"horizon_convergence.csv",convergence,list(convergence[0]))
    write_auxiliary(output/"horizon_quality.csv",diagnostics,list(diagnostics[0]))
    manifest.update(data_label="REAL",result_class="NASA_DERIVED_STRICT_PARTIAL",phase=3,
                    landing_times_utc=landings,mission_hours=mission_hours,step_hours=step_hours,
                    time_coverage_utc=[format_utc(min(parsed)),format_utc(max(parsed)+timedelta(hours=mission_hours))],
                    candidate_selection=selection,wide_dem=metadata,dem_overlap=overlap,
                    constraints=dict(min_sun_ratio_pct=50,min_earth_ratio_pct=50,max_slope_deg=10,max_tri_value=8,
                                     max_dark_hours=48,max_comm_gap_hours=48),
                    warnings=["Thresholds, mission dates and weights are illustrative, not NASA landing standards",
                              "No certified terrain bound beyond DEM; strict horizon remains unknown",
                              "COG overview resampling unknown; coarse surface and sampled azimuths can miss narrow obstructions",
                              "Small TRI may reflect interpolation; count/error rasters not supplied",
                              "No landing safety certification; no independent SPICE frame validation"],
                    tests="See docs/PHASE_3_VALIDATION.md; pipeline execution is not a unit-test result",
                    preserved_output_checksums=preserved)
    manifest["horizon"].update(azimuth_step_deg=azimuth_step_deg,search_radius_m=radii[-1],
                               observer_height_m=2,
                               convergence_radii_m=radii,convergence_tolerance_deg=0.01,
                               far_field_certified=False,terrain_ceiling_m=None,
                               method="body_fixed_3d",distance_steps_m=[5,20,80],
                               certification_scope="strict_unknown_beyond_finite_DEM")
    start,stop = map(parse_utc,manifest["time_coverage_utc"])
    ephemeris,provenance,errors = [],[],[]
    for site in sites:
        print(f"Horizons: {site['site_id']}",flush=True)
        try:
            rows,meta = fetch_ephemeris([site],start,stop,step_hours,2,1737400,root/"data/cache/horizons",offline)
            ephemeris.extend(rows);provenance.extend(meta)
        except HorizonsError as exc:
            errors.append(dict(site_id=site["site_id"],error=str(exc)))
    manifest["horizons"].update(provenance=provenance,errors=errors,
                                status="success" if len(provenance)==2*len(sites) else "partial_or_unavailable")
    print("Đánh giá nghiêm ngặt, không giả định địa hình ngoài vùng...",flush=True)
    strict = evaluate_outputs(output,sites,horizon,ephemeris,manifest,landings,mission_hours,step_hours)
    if terrain_ceiling_m is not None:
        conditional_horizon,quality = [],[]
        by_site = {s["site_id"]:s for s in sites}
        by_direction = {}
        for row in convergence:
            by_direction.setdefault((row["site_id"],row["azimuth_deg"]),[]).append(row)
        for h,d in zip(horizon,diagnostics):
            maxima = [r["sampled_max_elevation_deg"] for r in by_direction[(h["site_id"],h["azimuth_deg"])]]
            complete,reason,bound = classify_direction(maxima,d["coverage_complete"],radii,1737400,
                                                      by_site[h["site_id"]]["height_m"],2,0.01,terrain_ceiling_m)
            conditional_horizon.append(dict(h,coverage_status="complete" if complete else "unknown",
                                            horizon_elevation_deg=maxima[-1] if complete else None))
            quality.append(dict(d,status=reason,terrain_ceiling_m=terrain_ceiling_m,
                                beyond_radius_elevation_bound_deg=bound,
                                coverage_status="complete" if complete else "unknown"))
        conditional_manifest = deepcopy(manifest)
        conditional_manifest.update(result_class="NASA_DERIVED_CONDITIONAL_MODEL",
                                    assumptions=conditional_assumptions(terrain_ceiling_m,azimuth_step_deg),
                                    terrain_ceiling_source="Engineering assumption; NASA/LROC reports observed high point 10786 m, not a certified upper bound",
                                    terrain_ceiling_reference="https://science.nasa.gov/photojournal/highest-point-on-the-moon/")
        conditional_manifest["horizon"].update(terrain_ceiling_m=terrain_ceiling_m,
                                               certification_scope="sampled_surface_converged_under_explicit_ceiling")
        conditional_manifest["warnings"] = [f"CONDITIONAL RESULTS: assumed global terrain ceiling {terrain_ceiling_m:g} m"]+manifest["warnings"][2:]
        conditional_folder = output/f"conditional_ceiling_{terrain_ceiling_m:g}m"
        print(f"Đánh giá nhánh có giả định ceiling {terrain_ceiling_m:g} m, lưu riêng...",flush=True)
        conditional = evaluate_outputs(conditional_folder,sites,conditional_horizon,ephemeris,conditional_manifest,
                                       landings,mission_hours,step_hours)
        write_auxiliary(conditional_folder/"horizon_quality.csv",quality,list(quality[0]))
        strict["conditional_experiment"] = dict(path=str(conditional_folder),status=conditional["status"],
                                                evaluated_count=conditional["evaluated_count"],feasible_count=conditional["feasible_count"],
                                                notice="Not unqualified NASA mission results; depends on explicit global height ceiling assumption")
    if any(checksum(Path(path))!=value for path,value in preserved.items()):
        raise ValueError("Output DEMO/GĐ2 đã thay đổi ngoài dự kiến")
    strict["prior_outputs_unchanged"] = True
    dump_json(output/"run_manifest.json",strict)
    return strict


def main() -> None:
    """CLI GĐ3 giữ raw/DEMO/GĐ2; nhánh giả định luôn được ghi riêng."""
    for stream in (sys.stdout,sys.stderr):
        if hasattr(stream,"reconfigure"):
            stream.reconfigure(encoding="utf-8")
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description="NASA GĐ3 — COG + terrain candidates + convergence + real ephemeris")
    parser.add_argument("--output",type=Path,default=root/"data/processed/site04_phase3")
    parser.add_argument("--offline",action="store_true")
    parser.add_argument("--count",type=int,choices=range(5,11),default=8)
    parser.add_argument("--landing",action="append")
    parser.add_argument("--mission-hours",type=float,default=168)
    parser.add_argument("--step-hours",type=float,default=1)
    parser.add_argument("--azimuth-step-deg",type=float,default=0.5)
    parser.add_argument("--terrain-ceiling-m",type=float,help="Optional explicit global relief assumption; creates separate conditional results")
    args = parser.parse_args()
    try:
        report = run_phase3(root,args.output,args.offline,args.count,args.landing,args.mission_hours,
                            args.step_hours,args.terrain_ceiling_m,args.azimuth_step_deg)
    except (ValueError,OSError,KeyError,TypeError) as exc:
        parser.exit(2,f"Lỗi GĐ3: {exc}\n")
    print(f"Strict: {report['status']}; {report.get('conditional_experiment',{})}")
    print(f"Output: {args.output.resolve()}")


if __name__=="__main__":
    main()
