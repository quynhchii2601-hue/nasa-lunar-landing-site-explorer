"""Interface Người 1: nạp AZ/EL Sun/Earth cùng điểm và timestamp UTC."""

from pathlib import Path
from .io import read_table
from .schemas import Row


def load_ephemeris(path: Path) -> list[Row]:
    """Nạp CSV chuẩn hóa; chưa phải parser dữ liệu thô hoặc client Horizons."""
    return read_table(path, "ephemeris")

