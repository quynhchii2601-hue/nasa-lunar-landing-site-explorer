"""Kiểm thử toán học trên dữ liệu tổng hợp DEMO, không kiểm chứng NASA."""

from datetime import timedelta
from pathlib import Path
import json
import math
import shutil

import pytest

from lunar_model.astronomy import load_ephemeris
from lunar_model.config import Criterion, Constraints, DEMO_CONSTRAINTS, DEMO_CRITERIA
from lunar_model.io import load_manifest, read_table, write_table
from lunar_model.metrics import longest_gap, summarize
from lunar_model.optimization import evaluate_candidates, rejection_reasons
from lunar_model.pipeline import run_demo
from lunar_model.schemas import validate_rows
from lunar_model.scoring import normalize, weighted_score
from lunar_model.terrain import load_terrain
from lunar_model.timebase import format_utc, interval_starts, parse_utc
from lunar_model.validation import validate_bundle
from lunar_model.visibility import compute_visibility, horizon_at
from lunar_model.raster import solar_incidence

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "data/demo"
START = parse_utc("2026-01-01T00:00:00Z")


def visibility(states: list[bool | None], earth: list[bool | None] | None = None) -> list[dict]:
    """Bảng tổng hợp mỗi giờ; both unknown nếu một nguồn unknown."""
    earth = states if earth is None else earth
    return [{"site_id": "TEST", "time_utc": START + timedelta(hours=i),
             "sun_visible": sun, "earth_visible": world,
             "both_visible": None if sun is None or world is None else sun and world}
            for i, (sun, world) in enumerate(zip(states, earth))]


def profile() -> list[dict]:
    """Chân trời tổng hợp phẳng, cùng observer, không đại diện DEM thật."""
    return [{"site_id": "TEST", "azimuth_deg": az, "horizon_elevation_deg": 0,
             "observer_height_m": 1, "coverage_status": "complete"} for az in (0, 90, 180, 270)]


@pytest.mark.parametrize("value", ["2026-01-01", "2026-01-01T00:00:00", "2026-01-01T07:00:00+07:00", "bad"])
def test_reject_non_utc(value: str) -> None:
    with pytest.raises(ValueError):
        parse_utc(value)


def test_utc_roundtrip_and_partial_interval() -> None:
    time = parse_utc("2026-01-01T00:00:00.125+00:00")
    assert format_utc(time) == "2026-01-01T00:00:00.125000Z"
    assert interval_starts(START, 2.5, 1) == [START + timedelta(hours=i) for i in range(3)]


@pytest.mark.parametrize("mission,step", [(0, 1), (-1, 1), (1, 0), (math.nan, 1), (1, math.inf)])
def test_invalid_grid(mission: float, step: float) -> None:
    with pytest.raises(ValueError):
        interval_starts(START, mission, step)


@pytest.mark.parametrize("states,ratio,gap", [([True]*4, 100, 0), ([False]*4, 0, 4),
                                                           ([False, False, True, False], 25, 2)])
def test_extremes_and_edge_gaps(states: list[bool], ratio: float, gap: float) -> None:
    result = summarize(visibility(states), "TEST", START, 4, 1)
    assert result["sun_ratio_pct"] == ratio
    assert result["earth_ratio_pct"] == ratio
    assert result["both_ratio_pct"] == ratio
    assert result["max_dark_hours"] == gap
    assert result["max_comm_gap_hours"] == gap


def test_last_sample_ignored_and_final_partial_interval() -> None:
    rows = visibility([False, True, False, True])
    result = summarize(rows, "TEST", START, 2.5, 1)
    assert result["sun_hours"] == 1
    assert result["sun_ratio_pct"] == 40
    assert result["max_dark_hours"] == 1
    assert summarize(visibility([True, True, False]), "TEST", START, 2, 1)["sun_ratio_pct"] == 100


def test_both_and_comm_gap_are_independent() -> None:
    result = summarize(visibility([True, False, True], [False, True, True]), "TEST", START, 3, 1)
    assert result["both_hours"] == 1
    assert result["max_comm_gap_hours"] == 1
    assert longest_gap([True, False, False], [1, 1, 0.25]) == 1.25


@pytest.mark.parametrize("states", [[True, None], [True]])
def test_missing_unknown_block_metrics(states: list) -> None:
    with pytest.raises(ValueError):
        summarize(visibility(states), "TEST", START, 2, 1)


def test_wrong_grid_and_duplicate_rejected() -> None:
    rows = visibility([True, True])
    rows[1]["time_utc"] += timedelta(minutes=1)
    with pytest.raises(ValueError):
        summarize(rows, "TEST", START, 2, 1)
    with pytest.raises(ValueError, match="Khóa trùng"):
        validate_rows("visibility", [rows[0], rows[0]])


@pytest.mark.parametrize("sun_el,earth_el,sun,earth", [(1, 1, True, True), (0, -1, False, False),
                                                                 (-1, 1, False, True)])
def test_strict_horizon_comparison(sun_el: float, earth_el: float, sun: bool, earth: bool) -> None:
    rows = [{"site_id": "TEST", "time_utc": START, "sun_az_deg": 0, "sun_el_deg": sun_el,
             "earth_az_deg": 359, "earth_el_deg": earth_el}]
    result = compute_visibility(rows, profile(), 90)[0]
    assert result["sun_visible"] is sun
    assert result["earth_visible"] is earth


@pytest.mark.parametrize("sun_az,sun_el,slope,aspect,expected",[
    (0,90,0,0,0),       # thiên đỉnh, mặt phẳng
    (0,30,0,180,60),    # mặt phẳng: incidence = zenith distance
    (0,30,20,180,40),   # dốc xuống Nam, pháp tuyến Bắc, Sun Bắc
    (180,30,20,180,80), # cùng mặt, Sun Nam
])
def test_solar_incidence_hand_calculations(sun_az,sun_el,slope,aspect,expected):
    angle,cosine=solar_incidence(sun_az,sun_el,slope,aspect)
    assert angle==pytest.approx(expected,abs=1e-10)
    assert cosine==pytest.approx(math.cos(math.radians(expected)),abs=1e-12)


def test_solar_incidence_rejects_bad_angles_and_preserves_signed_cosine():
    with pytest.raises(ValueError): solar_incidence(float("nan"),30,10,0)
    with pytest.raises(ValueError): solar_incidence(0,91,10,0)
    assert solar_incidence(0,-5,10,0)[1]==pytest.approx(-math.sin(math.radians(15)))
    backside,cosine=solar_incidence(0,0,20,0)
    assert backside==pytest.approx(110)
    assert cosine==pytest.approx(-math.sin(math.radians(20)))


def test_periodic_interpolation_and_unknown_sector() -> None:
    rows = profile()
    rows[-1]["horizon_elevation_deg"] = 10
    assert horizon_at(rows, 315, 90) == 5
    assert horizon_at(rows, 45, 90) == 0
    rows[0].update(coverage_status="unknown", horizon_elevation_deg=None)
    assert horizon_at(rows, 315, 90) is None
    assert horizon_at(rows, 0, 90) is None
    assert horizon_at(rows[1:], 315, 90) is None
    assert horizon_at([], 0, 90) is None
    assert horizon_at(rows[1:2], 100, 90) is None


def test_unknown_propagates_to_visibility() -> None:
    rows = [{"site_id": "TEST", "time_utc": START, "sun_az_deg": 0, "sun_el_deg": 1,
             "earth_az_deg": 0, "earth_el_deg": -1}]
    result = compute_visibility(rows, [], 90)[0]
    assert result["sun_visible"] is None and result["both_visible"] is None


def test_normalization_and_clamp() -> None:
    benefit = Criterion("x", 1, 0, 10, True)
    cost = Criterion("x", 1, 0, 10, False)
    assert normalize(3, benefit) == pytest.approx(0.3)
    assert normalize(3, cost) == pytest.approx(0.7)
    assert normalize(-2, benefit) == 0
    assert normalize(20, benefit) == 1
    assert normalize(9, Criterion("x", 1, 5, 5, False)) == 0.5
    with pytest.raises(ValueError):
        normalize(math.nan, benefit)


def test_weights_and_fixed_anchors() -> None:
    values = {"sun_ratio_pct": 50, "earth_ratio_pct": 75, "slope_deg": 5, "tri_value": 2}
    assert weighted_score(values, DEMO_CRITERIA) == pytest.approx(0.6675)
    with pytest.raises(ValueError):
        weighted_score({"x": 1}, (Criterion("x", 0.5, 0, 1, True),))
    with pytest.raises(ValueError):
        weighted_score({}, DEMO_CRITERIA)
    with pytest.raises(ValueError):
        Criterion("x", -1, 0, 1, True)
    # Mốc không thay đổi khi thêm phương án khác.
    rows = [{"site_id": "A", "landing_time_utc": START, **values,
             "max_dark_hours": 2, "max_comm_gap_hours": 1}]
    old, _ = evaluate_candidates(rows, Constraints(), DEMO_CRITERIA)
    new, _ = evaluate_candidates(rows + [dict(rows[0], site_id="B", sun_ratio_pct=100)], Constraints(), DEMO_CRITERIA)
    assert old[0]["mcda_score"] == new[0]["mcda_score"]


def test_filter_before_ranking_no_feasible_and_boundaries() -> None:
    rows = [{"site_id": "A", "landing_time_utc": START, "sun_ratio_pct": 100, "earth_ratio_pct": 100,
             "slope_deg": 11, "tri_value": 0, "max_dark_hours": 0, "max_comm_gap_hours": 0}]
    evaluated, ranked = evaluate_candidates(rows, DEMO_CONSTRAINTS, DEMO_CRITERIA)
    assert not ranked
    assert evaluated[0]["mcda_score"] is None
    assert "slope_deg" in evaluated[0]["rejection_reasons"][0]
    rows[0]["slope_deg"] = 10
    assert evaluate_candidates(rows, DEMO_CONSTRAINTS, DEMO_CRITERIA)[1]
    assert rejection_reasons({}, Constraints())
    assert evaluate_candidates([], Constraints(), DEMO_CRITERIA) == ([], [])


@pytest.mark.parametrize("field,value", [("slope_deg", math.nan), ("tri_value", -1),
                                         ("longitude_deg", 180), ("aspect_deg", 360), ("dem_source", "")])
def test_invalid_site_values(field: str, value: object) -> None:
    rows = read_table(DEMO / "sites.csv", "sites")
    rows[0][field] = value
    with pytest.raises(ValueError):
        validate_rows("sites", rows)


def test_flat_aspect_nullable_and_extra_columns_rejected() -> None:
    rows = read_table(DEMO / "sites.csv", "sites")
    rows[0]["aspect_deg"] = None
    rows[0]["slope_deg"] = 0
    assert validate_rows("sites", rows)[0]["aspect_deg"] is None
    rows[0]["extra"] = 1
    with pytest.raises(ValueError):
        validate_rows("sites", rows)


@pytest.mark.parametrize("field,value", [("body", "Earth"), ("crs", ""), ("vertical_datum", ""),
                                         ("resolution_m", -1), ("data_label", "REAL"),
                                         ("units", {"length": "km"}), ("reference_frame", "")])
def test_manifest_rejects_invalid_contract(tmp_path: Path, field: str, value: object) -> None:
    metadata = load_manifest(DEMO / "manifest.json")
    metadata[field] = value
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(metadata), encoding="utf-8")
    with pytest.raises(ValueError):
        load_manifest(path)


def test_csv_roundtrip_empty_header_and_unknown(tmp_path: Path) -> None:
    rows = visibility([None, True, False])
    path = tmp_path / "visibility.csv"
    write_table(path, "visibility", rows)
    assert read_table(path, "visibility") == rows
    write_table(path, "visibility", [])
    assert read_table(path, "visibility") == []
    path.write_text("bad,header\n", encoding="utf-8")
    with pytest.raises(ValueError):
        read_table(path, "visibility")


def test_bundle_foreign_key_observer_and_grid() -> None:
    metadata = load_manifest(DEMO / "manifest.json")
    sites, horizon = load_terrain(DEMO, metadata["files"])
    ephemeris = load_ephemeris(DEMO / "ephemeris.csv")
    validate_bundle(sites, horizon, ephemeris, metadata)
    with pytest.raises(ValueError):
        validate_bundle(sites, horizon[1:], ephemeris, metadata)
    horizon[0]["observer_height_m"] = 2
    with pytest.raises(ValueError):
        validate_bundle(sites, horizon, ephemeris, metadata)
    horizon[0]["observer_height_m"] = 1
    ephemeris[0]["site_id"] = "MISSING"
    with pytest.raises(ValueError):
        validate_bundle(sites, horizon, ephemeris, metadata)


def test_demo_end_to_end(tmp_path: Path) -> None:
    report = run_demo(DEMO, tmp_path / "output", [format_utc(START)], 4, 1, DEMO_CRITERIA, DEMO_CONSTRAINTS)
    assert report["data_label"] == "DEMO"
    assert report["best_site_id"] == "DEMO_A"
    assert report["feasible_count"] == 1
    scenarios = read_table(tmp_path / "output/scenarios.csv", "scenarios")
    a, b = scenarios
    assert (a["sun_ratio_pct"], a["earth_ratio_pct"], a["both_ratio_pct"]) == (50, 75, 50)
    assert a["max_dark_hours"] == 2 and a["max_comm_gap_hours"] == 1
    assert a["mcda_score"] == pytest.approx(0.6675)
    assert not b["feasible"] and b["mcda_score"] is None
    assert len(read_table(tmp_path / "output/ranking.csv", "scenarios")) == 1
    assert json.loads((tmp_path / "output/metrics.json").read_text(encoding="utf-8"))[0]["sun_hours"] == 2


def test_multiple_landings_no_feasible_and_missing_sample(tmp_path: Path) -> None:
    landings = [format_utc(START), format_utc(START + timedelta(hours=1))]
    report = run_demo(DEMO, tmp_path / "multiple", landings, 3, 1, DEMO_CRITERIA, Constraints())
    assert report["candidate_count"] == 4
    report = run_demo(DEMO, tmp_path / "none", [landings[0]], 4, 1, DEMO_CRITERIA, Constraints(max_slope_deg=0))
    assert report["feasible_count"] == 0 and report["best_site_id"] is None
    assert read_table(tmp_path / "none/ranking.csv", "scenarios") == []
    with pytest.raises(ValueError):
        run_demo(DEMO, tmp_path / "bad_grid", [landings[0]], 4, 0.5, DEMO_CRITERIA, Constraints())
    with pytest.raises(ValueError):
        run_demo(DEMO, tmp_path / "overrun", [landings[1]], 4, 1, DEMO_CRITERIA, Constraints())


def test_unknown_bundle_blocks_pipeline(tmp_path: Path) -> None:
    folder = tmp_path / "input"
    shutil.copytree(DEMO, folder)
    horizon = read_table(folder / "horizon.csv", "horizon")
    horizon[0].update(coverage_status="unknown", horizon_elevation_deg=None)
    write_table(folder / "horizon.csv", "horizon", horizon)
    with pytest.raises(ValueError, match="unknown"):
        run_demo(folder, tmp_path / "output", [format_utc(START)], 4, 1, DEMO_CRITERIA, Constraints())
