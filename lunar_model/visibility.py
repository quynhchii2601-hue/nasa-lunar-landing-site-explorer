"""Tâm thiên thể nhìn thấy khi EL > H(AZ); thiếu chân trời trả None."""

from bisect import bisect_right
from math import isfinite

from .schemas import Row, validate_rows


def horizon_at(profile: list[Row], azimuth_deg: float, max_gap_deg: float) -> float | None:
    """Nội suy tuyến tính tuần hoàn, kể cả qua 360/0; không nối qua vùng thiếu."""
    if not isfinite(azimuth_deg) or not 0 <= azimuth_deg < 360:
        raise ValueError("AZ phải thuộc [0,360)")
    if not isfinite(max_gap_deg) or not 0 < max_gap_deg <= 180:
        raise ValueError("Khoảng nội suy tối đa phải thuộc (0,180]")
    rows = sorted(validate_rows("horizon", profile), key=lambda r: r["azimuth_deg"])
    if not rows:
        return None
    if len({r["site_id"] for r in rows}) != 1 or len({r["observer_height_m"] for r in rows}) != 1:
        raise ValueError("Profile phải cùng site và độ cao observer")
    angles = [r["azimuth_deg"] for r in rows]
    index = bisect_right(angles, azimuth_deg)
    left = rows[(index - 1) % len(rows)]
    if left["azimuth_deg"] == azimuth_deg:
        return left["horizon_elevation_deg"]
    if len(rows) < 2:
        return None
    right = rows[index % len(rows)]
    span = (right["azimuth_deg"] - left["azimuth_deg"]) % 360
    if span > max_gap_deg + 1e-9 or any(r["coverage_status"] != "complete" for r in (left, right)):
        return None
    fraction = ((azimuth_deg - left["azimuth_deg"]) % 360) / span
    return left["horizon_elevation_deg"] + fraction * (right["horizon_elevation_deg"] - left["horizon_elevation_deg"])


def compute_visibility(ephemeris: list[Row], horizon: list[Row], max_gap_deg: float) -> list[Row]:
    """Ghép site_id; unknown giữ nguyên, không giả thành ban đêm hoặc mặt phẳng."""
    profiles: dict[str, list[Row]] = {}
    for row in validate_rows("horizon", horizon):
        profiles.setdefault(row["site_id"], []).append(row)
    result = []
    for row in validate_rows("ephemeris", ephemeris):
        profile = profiles.get(row["site_id"], [])
        sun_h = horizon_at(profile, row["sun_az_deg"], max_gap_deg)
        earth_h = horizon_at(profile, row["earth_az_deg"], max_gap_deg)
        sun = None if sun_h is None else row["sun_el_deg"] > sun_h
        earth = None if earth_h is None else row["earth_el_deg"] > earth_h
        result.append({"site_id": row["site_id"], "time_utc": row["time_utc"],
                       "sun_visible": sun, "earth_visible": earth,
                       "both_visible": None if sun is None or earth is None else sun and earth})
    return validate_rows("visibility", result)

