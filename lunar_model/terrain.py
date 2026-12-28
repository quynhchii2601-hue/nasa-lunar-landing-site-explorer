"""Interface Người 2: nạp sites và horizon đã chuẩn hóa, chưa xử lý raster DEM."""

from pathlib import Path
from .io import read_table
from .schemas import Row


def load_terrain(folder: Path, files: dict[str, str]) -> tuple[list[Row], list[Row]]:
    """Trả đặc trưng địa hình (deg, m) và profile H(A) (deg)."""
    return read_table(folder / files["sites"], "sites"), read_table(folder / files["horizon"], "horizon")

