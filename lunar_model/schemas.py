"""Schema CSV v1. Góc độ, chiều dài m, thời lượng h; ô trống chỉ khi cho phép."""

from dataclasses import dataclass
from math import isfinite
import re
from typing import Any

from .timebase import parse_utc

Row = dict[str, Any]


@dataclass(frozen=True)
class Column:
    """Kiểu dữ liệu và miền hợp lệ của một cột CSV."""

    kind: str = "number"
    lower: float | None = None
    upper: float | None = None
    nullable: bool = False
    choices: tuple[str, ...] = ()
    upper_exclusive: bool = False


TEXT = Column("text")
ID = Column("id")
TIME = Column("utc")
AZ = Column(lower=0, upper=360, upper_exclusive=True)
EL = Column(lower=-90, upper=90)
NONNEG = Column(lower=0)
RATIO = Column(lower=0, upper=100)
STATE = Column("bool", nullable=True)

SCHEMAS: dict[str, dict[str, Column]] = {
    "sites": {
        "site_id": ID, "latitude_deg": EL,
        "longitude_deg": Column(lower=-180, upper=180, upper_exclusive=True),
        "height_m": Column(), "slope_deg": Column(lower=0, upper=90),
        "aspect_deg": Column(lower=0, upper=360, nullable=True, upper_exclusive=True),
        "tri_value": NONNEG, "tri_method": Column("text", choices=("Riley",)),
        "dem_source": TEXT,
    },
    "horizon": {
        "site_id": ID, "azimuth_deg": AZ,
        "horizon_elevation_deg": Column(lower=-90, upper=90, nullable=True),
        "observer_height_m": NONNEG,
        "coverage_status": Column("text", choices=("complete", "unknown")),
    },
    "ephemeris": {
        "site_id": ID, "time_utc": TIME, "sun_az_deg": AZ, "sun_el_deg": EL,
        "earth_az_deg": AZ, "earth_el_deg": EL,
    },
    "visibility": {
        "site_id": ID, "time_utc": TIME,
        "sun_visible": STATE, "earth_visible": STATE, "both_visible": STATE,
    },
    "scenarios": {
        "site_id": ID, "landing_time_utc": TIME,
        "mission_hours": Column(lower=0),
        "sun_ratio_pct": RATIO, "earth_ratio_pct": RATIO, "both_ratio_pct": RATIO,
        "max_dark_hours": NONNEG, "max_comm_gap_hours": NONNEG,
        "slope_deg": Column(lower=0, upper=90), "tri_value": NONNEG,
        "mcda_score": Column(lower=0, upper=1, nullable=True),
        "feasible": Column("bool"), "rejection_reasons": Column("json_list"),
    },
}
KEYS = {
    "sites": ("site_id",), "horizon": ("site_id", "azimuth_deg"),
    "ephemeris": ("site_id", "time_utc"), "visibility": ("site_id", "time_utc"),
    "scenarios": ("site_id", "landing_time_utc", "mission_hours"),
}


def convert(value: Any, column: Column) -> Any:
    """Chuẩn hóa một ô; chặn NaN/Inf và boolean không phải 0/1."""
    import json

    if value is None or value == "":
        if column.nullable:
            return None
        raise ValueError("Thiếu giá trị bắt buộc")
    if column.kind in ("text", "id"):
        result = str(value).strip()
        if not result or (column.kind == "id" and not re.fullmatch(r"[A-Za-z0-9_-]+", result)):
            raise ValueError("Chuỗi rỗng hoặc site_id sai định dạng")
        if column.choices and result not in column.choices:
            raise ValueError(f"Giá trị phải thuộc {column.choices}")
        return result
    if column.kind == "utc":
        return parse_utc(value) if isinstance(value, str) else parse_utc(value.isoformat())
    if column.kind == "bool":
        if str(value) not in ("0", "1", "True", "False"):
            raise ValueError("Boolean chỉ nhận 0/1")
        return str(value) in ("1", "True")
    if column.kind == "json_list":
        result = json.loads(value) if isinstance(value, str) else value
        if not isinstance(result, list) or not all(isinstance(v, str) and v for v in result):
            raise ValueError("rejection_reasons phải là JSON array các chuỗi")
        return result
    if isinstance(value, bool):
        raise ValueError("Số không được là boolean")
    result = float(value)
    if not isfinite(result):
        raise ValueError("Số phải hữu hạn")
    if column.lower is not None and result < column.lower:
        raise ValueError("Giá trị nhỏ hơn cận dưới")
    if column.upper is not None and (result > column.upper or
                                    (column.upper_exclusive and result == column.upper)):
        raise ValueError("Giá trị vượt cận trên")
    return result


def validate_rows(table: str, rows: list[Row]) -> list[Row]:
    """Kiểm tra schema, khóa duy nhất và bất biến; trả về bản sao chuẩn hóa."""
    schema = SCHEMAS[table]
    result: list[Row] = []
    seen: set[tuple[Any, ...]] = set()
    for line, row in enumerate(rows, 2):
        if set(row) != set(schema):
            raise ValueError(f"{table}:{line}: Cột thiếu/thừa: {set(row) ^ set(schema)}")
        converted: Row = {}
        for name, column in schema.items():
            try:
                converted[name] = convert(row[name], column)
            except (ValueError, TypeError, AttributeError) as exc:
                raise ValueError(f"{table}:{line}:{name}: {exc}") from exc
        key = tuple(converted[k] for k in KEYS[table])
        if key in seen:
            raise ValueError(f"{table}:{line}: Khóa trùng {key}")
        seen.add(key)
        if table == "horizon":
            complete = converted["coverage_status"] == "complete"
            if complete != (converted["horizon_elevation_deg"] is not None):
                raise ValueError("Horizon complete phải có góc; unknown phải để trống góc")
        if table == "visibility":
            sun, earth = converted["sun_visible"], converted["earth_visible"]
            both = None if sun is None or earth is None else sun and earth
            if converted["both_visible"] != both:
                raise ValueError("both_visible không nhất quán với Sun/Earth")
        if table == "scenarios":
            if converted["mission_hours"] <= 0:
                raise ValueError("mission_hours phải > 0")
            if converted["both_ratio_pct"] > min(converted["sun_ratio_pct"], converted["earth_ratio_pct"]):
                raise ValueError("Tỷ lệ đồng thời vượt tỷ lệ riêng")
            if max(converted["max_dark_hours"], converted["max_comm_gap_hours"]) > converted["mission_hours"]:
                raise ValueError("Gián đoạn vượt thời lượng nhiệm vụ")
            if converted["feasible"] != (not converted["rejection_reasons"]):
                raise ValueError("feasible không nhất quán với lý do loại")
            if converted["feasible"] and converted["mcda_score"] is None:
                raise ValueError("Ứng viên khả thi cần có điểm MCDA")
        result.append(converted)
    return result

