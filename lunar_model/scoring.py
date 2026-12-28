"""MCDA/WSM: mốc cố định, clamp [0,1]; không suy ra mốc từ tập ứng viên."""

from math import isfinite
from .config import Criterion, validate_criteria
from .schemas import Row


def normalize(value: float, criterion: Criterion) -> float:
    """Benefit/cost; biên bằng nhau trả 0.5, kể cả giá trị ngoài biên đó."""
    if not isfinite(value):
        raise ValueError("Giá trị chấm điểm phải hữu hạn")
    if criterion.lower == criterion.upper:
        return 0.5
    fraction = (value - criterion.lower) / (criterion.upper - criterion.lower)
    score = fraction if criterion.benefit else 1 - fraction
    return min(1.0, max(0.0, score))


def weighted_score(values: Row, criteria: tuple[Criterion, ...]) -> float:
    """Tổng w_i*S_i; từ chối thiếu giá trị hoặc tổng trọng số sai."""
    validate_criteria(criteria)
    if any(c.name not in values or values[c.name] is None for c in criteria):
        raise ValueError("Thiếu giá trị tiêu chí MCDA")
    return sum(c.weight * normalize(values[c.name], c) for c in criteria)

