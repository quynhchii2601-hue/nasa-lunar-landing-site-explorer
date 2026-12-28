"""Đọc/ghi CSV UTF-8 và manifest JSON; không tự suy diễn metadata bị thiếu."""

import csv
import json
from datetime import datetime
from math import isfinite
from pathlib import Path

from .schemas import Row, SCHEMAS, validate_rows
from .timebase import format_utc, parse_utc


def read_table(path: Path, table: str) -> list[Row]:
    """Nạp bảng, kiểm tra header ngay cả khi không có dòng dữ liệu."""
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        fields = reader.fieldnames or []
        if len(fields) != len(set(fields)) or set(fields) != set(SCHEMAS[table]):
            raise ValueError(f"{path}: Header không đúng schema {table}")
        return validate_rows(table, list(reader))


def write_table(path: Path, table: str, rows: list[Row]) -> None:
    """Kiểm tra trước khi ghi, xuất bool 0/1 và null thành ô trống."""
    clean = validate_rows(table, rows)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(SCHEMAS[table]))
        writer.writeheader()
        for row in clean:
            output = {}
            for name, value in row.items():
                if isinstance(value, datetime):
                    value = format_utc(value)
                elif isinstance(value, bool):
                    value = int(value)
                elif isinstance(value, list):
                    value = json.dumps(value, ensure_ascii=False)
                output[name] = value
            writer.writerow(output)


def load_manifest(path: Path) -> Row:
    """Bắt buộc provenance, frame, datum, đơn vị, vùng/thời gian và cấu hình GIS."""
    metadata = json.loads(path.read_text(encoding="utf-8"))
    required = {
        "schema_version", "data_label", "source", "version", "retrieved_at_utc",
        "body", "reference_frame", "crs", "vertical_datum", "units",
        "resolution_m", "coverage", "time_coverage_utc", "longitude_convention",
        "latitude_type", "tri_method", "tri_window_cells", "horizon", "files",
    }
    if not isinstance(metadata, dict) or not required <= metadata.keys():
        raise ValueError("Manifest thiếu trường bắt buộc")
    if metadata["schema_version"] != "1.0" or metadata["data_label"] not in ("DEMO", "REAL"):
        raise ValueError("Phiên bản schema hoặc nhãn dữ liệu không hợp lệ")
    if metadata["body"] != "Moon" or metadata["longitude_convention"] != "east_positive_-180_180":
        raise ValueError("Cần Moon và kinh độ Đông dương [-180,180)")
    if metadata["latitude_type"] != "planetocentric":
        raise ValueError("Schema v1 chỉ nhận vĩ độ planetocentric")
    for field in ("source", "version", "reference_frame", "crs", "vertical_datum", "coverage"):
        if not isinstance(metadata[field], str) or not metadata[field].strip():
            raise ValueError(f"Metadata {field} phải là chuỗi có nội dung")
    if metadata["units"] != {"angle": "deg", "length": "m", "duration": "h", "time": "UTC"}:
        raise ValueError("Đơn vị không khớp hợp đồng")
    resolution = metadata["resolution_m"]
    if isinstance(resolution, bool) or not isinstance(resolution, (int, float)) or not isfinite(resolution) or resolution <= 0:
        raise ValueError("resolution_m phải hữu hạn và > 0")
    if metadata["tri_method"] != "Riley" or metadata["tri_window_cells"] != 3:
        raise ValueError("Schema v1 dùng Riley cửa sổ 3x3; cần phiên bản mới nếu đổi")
    parse_utc(metadata["retrieved_at_utc"])
    coverage = metadata["time_coverage_utc"]
    if not isinstance(coverage, list) or len(coverage) != 2 or parse_utc(coverage[0]) >= parse_utc(coverage[1]):
        raise ValueError("Khoảng bao phủ thời gian không hợp lệ")
    horizon = metadata["horizon"]
    if not isinstance(horizon, dict) or not {"method", "observer_height_m", "search_radius_m", "azimuth_step_deg"} <= horizon.keys():
        raise ValueError("Thiếu cấu hình horizon")
    if horizon["method"] not in ("DEMO_profile", "body_fixed_3d"):
        raise ValueError("Phương pháp horizon không được hỗ trợ")
    for field in ("observer_height_m", "search_radius_m", "azimuth_step_deg"):
        value = horizon[field]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not isfinite(value) or value < 0:
            raise ValueError(f"Horizon {field} không hợp lệ")
    if horizon["search_radius_m"] <= 0 or not 0 < horizon["azimuth_step_deg"] <= 180:
        raise ValueError("Bán kính/bước phương vị không hợp lệ")
    files = metadata["files"]
    if not isinstance(files, dict) or not {"sites", "horizon", "ephemeris"} <= files.keys():
        raise ValueError("Thiếu danh sách ba file đầu vào")
    for value in files.values():
        if not isinstance(value, str) or not value or Path(value).is_absolute() or ".." in Path(value).parts:
            raise ValueError("Đường dẫn dữ liệu phải tương đối trong thư mục manifest")
    if metadata["data_label"] == "REAL":
        raise ValueError("Giai đoạn 1 chưa hỗ trợ chạy REAL; cần adapter GIS/Horizons đã kiểm chứng")
    return metadata

