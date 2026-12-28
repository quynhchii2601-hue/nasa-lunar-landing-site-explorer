"""UTC và lưới thời gian nửa mở: không đếm mẫu cuối nhiệm vụ."""

from datetime import datetime, timedelta
from math import isfinite


def parse_utc(value: str) -> datetime:
    """Đọc ISO 8601 có T, giây, và Z hoặc +00:00; từ chối giờ địa phương."""
    try:
        time = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (ValueError, TypeError) as exc:
        raise ValueError(f"UTC ISO 8601 không hợp lệ: {value!r}") from exc
    if "T" not in value or time.tzinfo is None or time.utcoffset() != timedelta(0):
        raise ValueError("Thời gian phải khai báo UTC bằng Z hoặc +00:00")
    return time


def format_utc(time: datetime) -> str:
    """Xuất ISO 8601 UTC, bảo toàn phần giây lẻ nếu có."""
    parse_utc(time.isoformat())
    return time.isoformat().replace("+00:00", "Z")


def interval_starts(start: datetime, mission_hours: float, step_hours: float) -> list[datetime]:
    """Sinh đầu khoảng; khoảng cuối có thể ngắn hơn bước cấu hình."""
    parse_utc(start.isoformat())
    if not all(isfinite(v) and v > 0 for v in (mission_hours, step_hours)):
        raise ValueError("Thời lượng nhiệm vụ và bước lấy mẫu phải hữu hạn, > 0")
    end = start + timedelta(hours=mission_hours)
    step = timedelta(hours=step_hours)
    if step <= timedelta(0) or end <= start:
        raise ValueError("Bước hoặc thời lượng nhỏ hơn độ phân giải datetime")
    times = []
    time = start
    while time < end:
        times.append(time)
        time += step
    return times

