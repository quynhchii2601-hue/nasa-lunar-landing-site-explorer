"""Người 3: kiểm tra ngưỡng trước khi chấm điểm và xếp hạng tập ứng viên."""

from math import isfinite
from .config import Constraints, Criterion, validate_criteria
from .schemas import Row
from .scoring import weighted_score


def rejection_reasons(values: Row, constraints: Constraints) -> list[str]:
    """Các ngưỡng bao gồm giá trị bằng biên; thiếu dữ liệu luôn bị loại."""
    reasons = []
    rules = (
        ("sun_ratio_pct", constraints.min_sun_ratio_pct, True),
        ("earth_ratio_pct", constraints.min_earth_ratio_pct, True),
        ("slope_deg", constraints.max_slope_deg, False),
        ("tri_value", constraints.max_tri_value, False),
        ("max_dark_hours", constraints.max_dark_hours, False),
        ("max_comm_gap_hours", constraints.max_comm_gap_hours, False),
    )
    for name, limit, minimum in rules:
        value = values.get(name)
        if value is None or not isinstance(value, (int, float)) or not isfinite(value):
            reasons.append(f"{name}: thiếu hoặc không hữu hạn")
        elif limit is not None and (value < limit if minimum else value > limit):
            operator = ">=" if minimum else "<="
            reasons.append(f"{name}: {value:g} không đạt {operator} {limit:g}")
    return reasons


def evaluate_candidates(candidates: list[Row], constraints: Constraints,
                        criteria: tuple[Criterion, ...]) -> tuple[list[Row], list[Row]]:
    """Trả (tất cả phương án, chỉ phương án khả thi đã xếp hạng giảm điểm)."""
    validate_criteria(criteria)
    evaluated = []
    for candidate in candidates:
        reasons = rejection_reasons(candidate, constraints)
        row = dict(candidate, feasible=not reasons, rejection_reasons=reasons,
                   mcda_score=None if reasons else weighted_score(candidate, criteria))
        evaluated.append(row)
    ranked = sorted((r for r in evaluated if r["feasible"]),
                    key=lambda r: (-r["mcda_score"], r["site_id"], r["landing_time_utc"]))
    return evaluated, ranked

