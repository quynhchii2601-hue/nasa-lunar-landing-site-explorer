"""Kiểm tra liên bảng và hợp đồng GIS; chưa kiểm chứng khoa học với dữ liệu thật."""

from .schemas import Row
from .timebase import parse_utc


def validate_real_provenance(metadata: Row, site_ids: set[str]) -> None:
    """REAL cần metadata raster cầu Moon và hai response đã xác minh cho mỗi site.

    Kiểm tra cấu trúc nguồn và đơn vị; không thay thế kiểm chứng khoa học độc lập.
    Adapter đọc file/API chịu trách nhiệm kiểm tra checksum và nội dung response.
    """
    import re
    from .raster import lunar_crs
    if (metadata.get("data_label")!="REAL" or metadata.get("reference_frame")!="MOON_ME_DE421"
            or metadata.get("body")!="Moon" or metadata.get("reference_radius_m")!=1737400
            or metadata.get("units")!={"angle":"deg","length":"m","duration":"h","time":"UTC"}
            or metadata.get("longitude_convention")!="east_positive_-180_180"
            or metadata.get("latitude_type")!="planetocentric"):
        raise ValueError("REAL: thiếu/khác frame Moon, bán kính hoặc quy ước đơn vị/tọa độ")
    dem = metadata.get("raster_metadata",{}).get("dem",{})
    if (not isinstance(dem,dict) or not re.fullmatch(r"[0-9a-f]{64}",dem.get("sha256",""))
            or not dem.get("source_url") or dem.get("reference_radius_m")!=1737400):
        raise ValueError("REAL: thiếu checksum/nguồn/bán kính DEM")
    crs = lunar_crs(dem.get("crs_wkt"))
    if crs.ellipsoid.semi_major_metre!=metadata["reference_radius_m"]:
        raise ValueError("REAL: CRS và mốc bán kính không khớp")
    provenance = metadata.get("horizons",{}).get("provenance",[])
    for site_id in site_ids:
        targets = [r.get("target") for r in provenance if r.get("site_id")==site_id]
        if sorted(targets)!=[10,399]:
            raise ValueError(f"REAL: thiếu/trùng provenance Sun/Earth cho {site_id}")
    if metadata.get("horizon",{}).get("method")!="body_fixed_3d":
        raise ValueError("REAL: cần chân trời body-fixed 3D")
    if metadata.get("phase")==3 and metadata["horizon"].get("terrain_ceiling_m") is not None:
        if metadata.get("result_class")!="NASA_DERIVED_CONDITIONAL_MODEL" or not metadata.get("assumptions"):
            raise ValueError("REAL GĐ3: ceiling phải ghi rõ là giả định và kết quả có điều kiện")


def validate_bundle(sites: list[Row], horizon: list[Row], ephemeris: list[Row], metadata: Row) -> None:
    """Kiểm tra khóa ngoại, TRI, độ cao observer, lưới horizon và thời gian."""
    if not sites or not horizon or not ephemeris:
        raise ValueError("Ba bảng đầu vào không được rỗng")
    site_ids = {r["site_id"] for r in sites}
    if {r["site_id"] for r in horizon} != site_ids or {r["site_id"] for r in ephemeris} != site_ids:
        raise ValueError("site_id giữa sites/horizon/ephemeris không khớp")
    if any(r["tri_method"] != metadata["tri_method"] for r in sites):
        raise ValueError("TRI không cùng phương pháp")
    if any(r["observer_height_m"] != metadata["horizon"]["observer_height_m"] for r in horizon):
        raise ValueError("Độ cao observer không khớp manifest")
    step = metadata["horizon"]["azimuth_step_deg"]
    for site in site_ids:
        angles = sorted(r["azimuth_deg"] for r in horizon if r["site_id"] == site)
        if len(angles) < 2 or angles[0] != 0 or any(abs(b - a - step) > 1e-8
                for a, b in zip(angles, angles[1:] + [360])):
            raise ValueError("Profile phải đủ lưới 0..360; dùng unknown cho hướng thiếu")
    start, end = map(parse_utc, metadata["time_coverage_utc"])
    if any(not start <= r["time_utc"] <= end for r in ephemeris):
        raise ValueError("Ephemeris nằm ngoài khoảng thời gian trong manifest")

