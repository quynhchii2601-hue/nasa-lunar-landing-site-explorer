"""Cấu hình minh họa; góc độ, chiều dài mét, thời lượng giờ. Không là chuẩn NASA."""

from dataclasses import dataclass
from math import isfinite, isclose


@dataclass(frozen=True)
class Criterion:
    """Mốc chuẩn hóa cố định; biên bằng nhau trả điểm 0.5."""

    name: str
    weight: float
    lower: float
    upper: float
    benefit: bool

    def __post_init__(self) -> None:
        if not self.name or not isinstance(self.benefit, bool):
            raise ValueError("Tiêu chí cần tên và hướng benefit dạng bool")
        if not all(isfinite(v) for v in (self.weight, self.lower, self.upper)):
            raise ValueError("Cấu hình tiêu chí phải hữu hạn")
        if self.weight < 0 or self.upper < self.lower:
            raise ValueError("Trọng số âm hoặc mốc chuẩn hóa đảo ngược")


@dataclass(frozen=True)
class Constraints:
    """Ngưỡng min/max; None nghĩa là người dùng chưa áp dụng ngưỡng đó."""

    min_sun_ratio_pct: float | None = None
    min_earth_ratio_pct: float | None = None
    max_slope_deg: float | None = None
    max_tri_value: float | None = None
    max_dark_hours: float | None = None
    max_comm_gap_hours: float | None = None

    def __post_init__(self) -> None:
        for name, value in vars(self).items():
            if value is None:
                continue
            upper = 100 if "ratio" in name else 90 if "slope" in name else float("inf")
            if not isfinite(value) or not 0 <= value <= upper:
                raise ValueError(f"Ngưỡng không hợp lệ: {name}")


DEMO_CRITERIA = (
    Criterion("sun_ratio_pct", 0.35, 0, 100, True),
    Criterion("earth_ratio_pct", 0.35, 0, 100, True),
    Criterion("slope_deg", 0.20, 0, 20, False),
    Criterion("tri_value", 0.10, 0, 10, False),
)
DEMO_CONSTRAINTS = Constraints(50, 50, 10, 8, 2, 2)


def validate_criteria(criteria: tuple[Criterion, ...]) -> None:
    """Yêu cầu tiêu chí duy nhất, tổng trọng số bằng 1 (sai số 1e-9)."""
    if not criteria or len({c.name for c in criteria}) != len(criteria):
        raise ValueError("Tiêu chí trống hoặc trùng tên")
    if not isclose(sum(c.weight for c in criteria), 1, abs_tol=1e-9, rel_tol=0):
        raise ValueError("Tổng trọng số phải bằng 1")

