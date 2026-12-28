"""COG PGDA diện rộng: đánh giá dung lượng trước, chỉ cache các cửa sổ cần thiết."""

import json
import math
from pathlib import Path
from urllib.request import Request,urlopen

import numpy as np
import rasterio
from rasterio.windows import from_bounds,Window

from .phase2 import dump_json
from .raster import lunar_crs,inspect_raster,read_dem,save_layer
from .range_cache import RangeCache

WIDE_URL = "https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/LDEM_80S_20MPP_ADJ.TIF"
PRODUCT_URL = "https://pgda.gsfc.nasa.gov/products/90"
DOCUMENT_URL = "https://doi.org/10.3847/PSJ/acf3e1"
REMOTE_ENV = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".TIF",
                  GDAL_HTTP_TIMEOUT="45",GDAL_HTTP_MAX_RETRY="2",GDAL_HTTP_RETRY_DELAY="1",
                  GDAL_HTTP_MULTIRANGE="SERIAL",GDAL_CACHEMAX=128*1024*1024)


def probe_remote(url: str = WIDE_URL) -> dict:
    """HEAD rồi tối đa 1024 byte kiểm tra 206. Không chấp nhận server gửi toàn file."""
    with urlopen(Request(url,method="HEAD"),timeout=45) as response:
        length = int(response.headers["Content-Length"])
        headers = dict(content_length_bytes=length,etag=response.headers.get("ETag"),
                       last_modified=response.headers.get("Last-Modified"))
    with urlopen(Request(url,headers={"Range":"bytes=0-1023"}),timeout=45) as response:
        if response.status!=206 or response.headers.get("Content-Range")!=f"bytes 0-1023/{length}":
            raise ValueError("Máy chủ không xác nhận HTTP Range; dừng để tránh tải toàn bộ")
        if len(response.read(1025))!=1024:
            raise ValueError("Range response sai chiều dài")
    with rasterio.Env(**REMOTE_ENV),rasterio.open("/vsicurl/"+url) as src:
        crs = lunar_crs(src.crs)
        if abs(crs.ellipsoid.semi_major_metre-1737400)>0.01:
            raise ValueError("Bán kính DEM xa không khớp Site04")
        return dict(url=url,product_url=PRODUCT_URL,document_url=DOCUMENT_URL,**headers,
                    width=src.width,height=src.height,resolution_m=list(src.res),
                    bounds_m=list(src.bounds),transform=list(src.transform)[:6],
                    crs_wkt=crs.to_wkt(),reference_radius_m=1737400,
                    nodata=str(src.nodata),dtype=src.dtypes[0],overviews=src.overviews(1),
                    block_shapes=src.block_shapes,tags=src.tags(),band_tags=src.tags(1),
                    band_units=list(src.units),image_structure=src.tags(ns="IMAGE_STRUCTURE"),
                    scales=list(src.scales),offsets=list(src.offsets),
                    frame="MOON_ME_DE421 (PGDA product documentation)",
                    vertical_datum="radial height in meters above R=1737400 m (LOLA/LRO convention)",
                    access="HTTP 206 verified; COG windows only; original full file not downloaded")


def cache_window(folder: Path,metadata: dict,extent_m: float,resolution_m: float,
                 max_window_mib: float = 256,offline: bool = False) -> tuple[np.ndarray,dict,dict]:
    """Ghi một subset/overview, có checksum riêng; không nhận dạng nó là toàn file gốc.

    Giới hạn RAM/khối lượng giải nén của cửa sổ được đánh giá trước read. Byte
    truyền HTTP phụ thuộc tile nén; không đồng nhất với byte giải nén này.
    """
    if (not np.isfinite([extent_m,resolution_m,max_window_mib]).all()
            or min(extent_m,resolution_m,max_window_mib)<=0):
        raise ValueError("Cấu hình cửa sổ COG không hợp lệ")
    base = metadata["resolution_m"][0]
    factor = resolution_m/base
    if factor not in [1]+metadata["overviews"]:
        raise ValueError("Độ phân giải yêu cầu không có trong COG/overview")
    samples = math.ceil(2*extent_m/resolution_m)
    estimated_bytes = samples*samples*4
    if estimated_bytes>max_window_mib*1024**2:
        raise ValueError(f"Cửa sổ dự kiến {estimated_bytes/1024**2:.1f} MiB vượt giới hạn")
    folder.mkdir(parents=True,exist_ok=True)
    path = folder/f"LDEM_80S_subset_{int(resolution_m)}m_{int(extent_m)}extent.tif"
    manifest_path = path.with_suffix(".json")
    identity = dict(source_url=metadata["url"],etag=metadata["etag"],
                    source_length=metadata["content_length_bytes"],extent_m=extent_m,
                    resolution_m=resolution_m,estimated_uncompressed_bytes=estimated_bytes)
    if path.exists() and manifest_path.exists():
        saved = json.loads(manifest_path.read_text(encoding="utf-8"))
        if saved["identity"]!=identity:
            raise ValueError("Subset cache khác nguồn/cấu hình; dùng thư mục cache khác")
        actual = inspect_raster(path)
        if actual["sha256"]!=saved["raster"]["sha256"]:
            raise ValueError("Checksum subset cache không khớp")
        values,profile = read_dem(path)
        return values,profile,dict(saved,from_cache=True)
    if offline:
        raise ValueError("Offline: thiếu subset COG có manifest/checksum hợp lệ")
    print(f"COG subset: {resolution_m:g} m, ±{extent_m/1000:g} km, giải nén dự kiến {estimated_bytes/1024**2:.1f} MiB",flush=True)
    open_options = {} if factor==1 else {"overview_level":metadata["overviews"].index(int(factor))}
    local_env = dict(REMOTE_ENV,GDAL_HTTP_TIMEOUT="240")  # bounded remote blocks each retain 45 s timeout
    with RangeCache(metadata,folder/"http_ranges") as proxy,rasterio.Env(**local_env),rasterio.open(proxy.url,**open_options) as src:
        if not np.allclose(src.res,[resolution_m,resolution_m]):
            raise ValueError("GDAL không chọn đúng overview yêu cầu")
        window = from_bounds(-extent_m,-extent_m,extent_m,extent_m,src.transform)
        window = Window(math.floor(window.col_off),math.floor(window.row_off),
                        math.ceil(window.width),math.ceil(window.height))
        if (window.col_off<0 or window.row_off<0 or window.col_off+window.width>src.width
                or window.row_off+window.height>src.height):
            raise ValueError("Subset nằm ngoài raster; không tự pad bằng cao độ 0")
        if window.width*window.height*4>max_window_mib*1024**2:
            raise ValueError("Cửa sổ thực vượt giới hạn")
        try:
            values = src.read(1,window=window,masked=True).astype("float64").filled(np.nan)
        except rasterio.errors.RasterioIOError as exc:
            raise ValueError(f"COG subset thất bại: {proxy.last_error or str(exc)}") from exc
        values = values*src.scales[0]+src.offsets[0]
        profile = dict(src.profile,width=int(window.width),height=int(window.height),
                       transform=src.window_transform(window))
        transfer_stats = proxy.stats()
    save_layer(path,values,profile,"m",source_url=metadata["url"],source_etag=str(metadata["etag"]),
               reference_frame="MOON_ME_DE421",warning="Subset; not the original full COG. Overviews may smooth terrain.")
    raster = inspect_raster(path)
    saved = dict(identity=identity,raster=raster,
                 transfer_stats=transfer_stats,
                 overview_resampling="Not declared by source; do not assume max-preserving",
                 source_metadata=metadata,from_cache=False)
    dump_json(manifest_path,saved)
    values,profile = read_dem(path)
    return values,profile,saved
