"""Điều phối DEMO theo hợp đồng ba thành viên; không truy cập mạng."""

import json
from dataclasses import asdict
from datetime import datetime, timedelta
from pathlib import Path

from .astronomy import load_ephemeris
from .config import Constraints, Criterion
from .io import load_manifest, write_table
from .metrics import summarize
from .optimization import evaluate_candidates
from .schemas import Row, SCHEMAS
from .terrain import load_terrain
from .timebase import format_utc, parse_utc
from .validation import validate_bundle, validate_real_provenance
from .visibility import compute_visibility


def run_demo(folder: Path, output: Path, landing_times: list[str], mission_hours: float,
             step_hours: float, criteria: tuple[Criterion, ...], constraints: Constraints) -> Row:
    """Chạy tích hợp site × landing; output riêng kèm provenance và cấu hình."""
    if not landing_times or len(landing_times) != len(set(map(parse_utc, landing_times))):
        raise ValueError("Danh sách thời điểm hạ cánh rỗng hoặc trùng")
    source = folder.resolve()
    target = output.resolve()
    if source == target or source in target.parents or target in source.parents:
        raise ValueError("Thư mục đầu ra phải tách khỏi thư mục đầu vào")
    metadata = load_manifest(folder / "manifest.json")
    sites, horizon = load_terrain(folder, metadata["files"])
    ephemeris = load_ephemeris(folder / metadata["files"]["ephemeris"])
    validate_bundle(sites, horizon, ephemeris, metadata)
    visibility = compute_visibility(ephemeris, horizon, metadata["horizon"]["azimuth_step_deg"])
    candidates = []
    coverage_start, coverage_end = map(parse_utc, metadata["time_coverage_utc"])
    for site in sites:
        for landing_string in landing_times:
            landing = parse_utc(landing_string)
            if landing < coverage_start or landing + timedelta(hours=mission_hours) > coverage_end:
                raise ValueError("Toàn bộ nhiệm vụ phải nằm trong time_coverage_utc")
            metrics = summarize(visibility, site["site_id"], landing, mission_hours, step_hours)
            candidates.append({"site_id": site["site_id"], "landing_time_utc": landing,
                               "mission_hours": mission_hours, "slope_deg": site["slope_deg"],
                               "tri_value": site["tri_value"], **metrics})
    evaluated, ranked = evaluate_candidates(candidates, constraints, criteria)
    # CSV bắt buộc giữ nguyên schema v1; thời lượng bổ sung ghi trong metrics.json.
    scenario_rows = [{k: r[k] for k in SCHEMAS["scenarios"]} for r in evaluated]
    output.mkdir(parents=True, exist_ok=True)
    write_table(output / "sites.csv", "sites", sites)
    write_table(output / "horizon.csv", "horizon", horizon)
    write_table(output / "ephemeris.csv", "ephemeris", ephemeris)
    write_table(output / "visibility.csv", "visibility", visibility)
    write_table(output / "scenarios.csv", "scenarios", scenario_rows)
    write_table(output / "ranking.csv", "scenarios", [{k: r[k] for k in SCHEMAS["scenarios"]} for r in ranked])
    def serialize(value: object) -> str:
        if isinstance(value, datetime):
            return format_utc(value)
        raise TypeError(f"Không thể ghi JSON cho {type(value).__name__}")
    (output / "metrics.json").write_text(json.dumps(candidates, ensure_ascii=False, indent=2,
                                                   default=serialize), encoding="utf-8")
    report = {"data_label": "DEMO", "notice": "Dữ liệu tổng hợp; không phải kết quả NASA đã kiểm chứng.",
              "source_manifest": metadata, "mission_hours": mission_hours, "step_hours": step_hours,
              "landing_times_utc": landing_times, "interval_convention": "[t_i, min(t_i+step, end))",
              "criteria": [asdict(c) for c in criteria], "constraints": asdict(constraints),
              "normalization": "fixed anchors; clamp [0,1]; equal bounds -> 0.5",
              "candidate_count": len(evaluated), "feasible_count": len(ranked),
              "best_site_id": ranked[0]["site_id"] if ranked else None,
              "best_landing_time_utc": format_utc(ranked[0]["landing_time_utc"]) if ranked else None,
              "status": "Có ứng viên khả thi trong tập đã khảo sát" if ranked else "Không có ứng viên khả thi"}
    (output / "run_manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def evaluate_real(sites: list[Row], horizon: list[Row], ephemeris: list[Row], metadata: Row,
                  landing_times: list[str], mission_hours: float, step_hours: float,
                  criteria: tuple[Criterion, ...], constraints: Constraints) -> tuple[list[Row], list[Row], list[Row], list[Row], list[Row]]:
    """Nối adapter NASA với các module cũ; nhiệm vụ có unknown không được chấm điểm.

    Trả visibility, metrics, scenarios, ranking, blocked. Không đổi schema CSV v1;
    lý do thiếu dữ liệu ở bảng phụ, không giả thành ứng viên vi phạm ràng buộc.
    """
    from .schemas import validate_rows
    if metadata.get("data_label") != "REAL" or metadata.get("reference_frame") != "MOON_ME_DE421":
        raise ValueError("Adapter REAL cần xác nhận MOON_ME_DE421")
    if not landing_times or len(set(map(parse_utc,landing_times))) != len(landing_times):
        raise ValueError("Danh sách landing rỗng/trùng")
    sites, horizon, ephemeris = (validate_rows(name,rows) for name,rows in
                                (("sites",sites),("horizon",horizon),("ephemeris",ephemeris)))
    validate_real_provenance(metadata,{r["site_id"] for r in sites})
    validate_bundle(sites,horizon,ephemeris,metadata)
    visibility = compute_visibility(ephemeris,horizon,metadata["horizon"]["azimuth_step_deg"])
    candidates,blocked = [],[]
    coverage_start,coverage_end = map(parse_utc,metadata["time_coverage_utc"])
    for site in sites:
        for landing_string in landing_times:
            landing = parse_utc(landing_string)
            if landing<coverage_start or landing+timedelta(hours=mission_hours)>coverage_end:
                raise ValueError("Nhiệm vụ nằm ngoài ephemeris")
            try:
                metrics = summarize(visibility,site["site_id"],landing,mission_hours,step_hours)
            except ValueError as exc:
                blocked.append(dict(site_id=site["site_id"],landing_time_utc=landing_string,reason=str(exc)))
                continue
            candidates.append(dict(site_id=site["site_id"],landing_time_utc=landing,
                                   mission_hours=mission_hours,slope_deg=site["slope_deg"],
                                   tri_value=site["tri_value"],**metrics))
    evaluated,ranked = evaluate_candidates(candidates,constraints,criteria)
    scenarios = [{k:r[k] for k in SCHEMAS["scenarios"]} for r in evaluated]
    ranking = [{k:r[k] for k in SCHEMAS["scenarios"]} for r in ranked]
    return visibility,candidates,scenarios,ranking,blocked

