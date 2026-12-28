"""Tổng thời lượng, tỷ lệ và gián đoạn trên các khoảng [t_i,t_{i+1})."""

from datetime import datetime, timedelta
from math import isfinite
from .schemas import Row, validate_rows
from .timebase import interval_starts


def longest_gap(states: list[bool], durations_hours: list[float]) -> float:
    """Độ dài lớn nhất của chuỗi False, gồm cả khoảng đầu/cuối."""
    if not states or len(states) != len(durations_hours):
        raise ValueError("Chuỗi trạng thái và thời lượng phải cùng độ dài, không rỗng")
    current = maximum = 0.0
    for state, hours in zip(states, durations_hours):
        if type(state) is not bool or not isfinite(hours) or hours <= 0:
            raise ValueError("Trạng thái phải bool đã biết, thời lượng phải hữu hạn > 0")
        current = 0.0 if state else current + hours
        maximum = max(maximum, current)
    return maximum


def summarize(rows: list[Row], site_id: str, landing: datetime,
              mission_hours: float, step_hours: float) -> Row:
    """Yêu cầu đủ lưới mẫu trong nhiệm vụ; cho phép mẫu cuối nhưng không tính nó."""
    starts = interval_starts(landing, mission_hours, step_hours)
    end = landing + timedelta(hours=mission_hours)
    selected = [r for r in validate_rows("visibility", rows)
                if r["site_id"] == site_id and landing <= r["time_utc"] < end]
    indexed = {r["time_utc"]: r for r in selected}
    if set(indexed) != set(starts):
        raise ValueError("Thiếu mẫu hoặc lưới thời gian không khớp; không tự lấp khoảng trống")
    durations = [(stop - start).total_seconds() / 3600
                 for start, stop in zip(starts, starts[1:] + [end])]
    result: Row = {}
    for body in ("sun", "earth", "both"):
        states = [indexed[t][f"{body}_visible"] for t in starts]
        if any(type(state) is not bool for state in states):
            raise ValueError("Có trạng thái unknown: không được tính tỷ lệ/MCDA")
        hours = sum(d for state, d in zip(states, durations) if state)
        result[f"{body}_hours"] = hours
        result[f"{body}_ratio_pct"] = 100 * hours / mission_hours
        if body != "both":
            name = "max_dark_hours" if body == "sun" else "max_comm_gap_hours"
            result[name] = longest_gap(states, durations)
    return result

