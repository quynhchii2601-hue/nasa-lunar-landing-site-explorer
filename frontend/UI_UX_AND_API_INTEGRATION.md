# Frontend — UI/UX và tích hợp backend

## Ranh giới tích hợp

Backend hiện sinh file artifacts CSV/JSON/GeoTIFF và có Python APIs nội bộ; **chưa có REST/HTTP server**. Tài liệu này định nghĩa cách frontend đọc assets và cấu trúc một data adapter. `fetch()` chỉ hoạt động khi backend/static server serve các file dưới một URL base. Không thể fetch trực tiếp đường dẫn Windows `E:\NASA\...` từ browser.

Contract backend đầy đủ: [`../backend/ALGORITHM_AND_DATA_API.md`](../backend/ALGORITHM_AND_DATA_API.md). Trước mắt có thể serve `data/processed/` dạng read-only hoặc tạo facade theo route proposal trong tài liệu backend. Không để UI gọi JPL Horizons hay đọc `data/cache/` trực tiếp.

## Chọn dataset và nhãn

Mặc định hiển thị banner chọn nguồn trước khi mở bản đồ:

| Lựa chọn UI | Asset base tương đối tới project root | Banner bắt buộc |
|---|---|---|
| Strict | `data/processed/site04_phase3/` | `NASA-derived · strict · horizon outside coverage is unknown`; không đưa metrics/ranking rỗng thành 0. |
| Conditional 12 km | `data/processed/site04_phase3/conditional_ceiling_12000m/` | `Conditional model · assumed global terrain ceiling 12 km`; assumptions luôn truy cập được. |
| Phase 2 | `data/processed/site04_real/` | NASA-derived terrain/ephemeris; horizon/metrics có giới hạn coverage. |
| Demo | `data/processed/demo/` hoặc `data/demo/` | `DEMO · synthetic data`; không đặt cạnh REAL mà thiếu nhãn. |

Chọn run từ manifest, không suy run type từ folder basename. Không trộn DEM từ một run với horizon/visibility của run khác.

## Mô hình TypeScript phía frontend

Đây là type gợi ý cho adapter; không yêu cầu backend thay schema CSV:

```ts
type ResultClass =
  | "DEMO"
  | "NASA_DERIVED_STRICT_PARTIAL"
  | "NASA_DERIVED_CONDITIONAL_MODEL";

interface RunManifest {
  data_label: "DEMO" | "REAL";
  result_class?: ResultClass;
  status: string;
  body: "Moon";
  reference_frame: string;
  reference_radius_m: number;
  vertical_datum: string;
  units: { angle: "deg"; length: "m"; duration: "h"; time: "UTC" };
  time_coverage_utc?: [string, string];
  assumptions?: string[];
  warnings?: string[];
  horizon?: {
    azimuth_step_deg: number;
    search_radius_m: number;
    terrain_ceiling_m?: number | null;
    certification_scope?: string;
  };
  criteria?: Array<{ name: string; weight: number; lower: number; upper: number; benefit: boolean }>;
  files?: Record<string, string>;
}

interface Site {
  site_id: string;
  latitude_deg: number;
  longitude_deg: number;
  height_m: number;
  slope_deg: number;
  aspect_deg: number | null; // downslope bearing from true north
  tri_value: number;
  tri_method: "Riley";
  dem_source: string;
}

interface Horizon {
  site_id: string;
  azimuth_deg: number;
  horizon_elevation_deg: number | null;
  observer_height_m: number;
  coverage_status: "complete" | "unknown";
}

interface Visibility {
  site_id: string;
  time_utc: string;
  sun_visible: boolean | null;
  earth_visible: boolean | null;
  both_visible: boolean | null;
}

interface Scenario {
  site_id: string;
  landing_time_utc: string;
  mission_hours: number;
  sun_ratio_pct: number;
  earth_ratio_pct: number;
  both_ratio_pct: number;
  max_dark_hours: number;
  max_comm_gap_hours: number;
  slope_deg: number;
  tri_value: number;
  mcda_score: number | null;
  feasible: boolean;
  rejection_reasons: string[];
}

interface Ephemeris {
  site_id: string;
  time_utc: string;
  sun_az_deg: number;
  sun_el_deg: number;
  earth_az_deg: number;
  earth_el_deg: number;
}

// Normalized adapter result; CRS/geotransform are read from the GeoTIFF or manifest.
interface RasterAsset {
  url: string;
  format: "GeoTIFF";
  layer: "dem" | "slope" | "aspect" | "tri" | "lroc";
  crsWkt: string;
  transform: [number, number, number, number, number, number];
  width: number;
  height: number;
  resolution_m: number;
  nodata: number | null;
  units: string;
}
```

`solar_incidence_real.csv` Phase 3.1 có bảng dẫn xuất theo helper đã chạy; cột `incidence_deg` là độ, `signed_cos_incidence` không đơn vị. Không thêm hai cột này vào `visibility.csv` schema v1.

## Data adapter đề xuất

Frontend nên có một interface ổn định để sau này chuyển từ static assets sang REST facade mà không đổi components:

```ts
interface LunarDataRepository {
  getManifest(runId: string): Promise<RunManifest>;
  getSites(runId: string): Promise<Site[]>;
  getHorizon(runId: string, siteId: string): Promise<Horizon[]>;
  getEphemeris(runId: string, siteId: string, from?: string, to?: string): Promise<Ephemeris[]>;
  getVisibility(runId: string, siteId: string, from?: string, to?: string): Promise<Visibility[]>;
  getScenarios(runId: string): Promise<Scenario[]>;
  getRanking(runId: string): Promise<Scenario[]>;
  getRaster(runId: string, layer: "dem" | "slope" | "aspect" | "tri" | "lroc"): Promise<RasterAsset>;
}
```

Trong static mode, các method đọc CSV/JSON từ run folder và raster từ đường dẫn allowlisted. Static HTTP paths là cấu hình deploy; không hard-code `E:\NASA` vào ứng dụng đã build. Raster nên tải theo window/tile hoặc dùng overview thay vì đọc GeoTIFF diện rộng đầy đủ vào RAM.

## UX cho màn hình 2D

- Bản đồ ưu tiên LOLA DEM với hillshade; layer toggle DEM, slope, TRI, LROC. Dùng `lroc_on_dem.tif` để overlay đã co-register khi phù hợp; không coi DN ảnh LROC là radiance.
- Hiện 8 site từ `sites.csv`; click site mở slope, downslope aspect, Riley TRI, tọa độ và provenance.
- Horizon polar chart: vẽ `horizon.csv` theo azimuth; gap/unknown là đoạn trống gạch/hatched, không nối qua vùng unknown.
- Mission timeline: Sun/Earth AZ/EL và visibility theo UTC; null hiển thị “unknown”, không vẽ như night/LOS false.
- Scenario table: feasible, MCDA, lý do loại, thời gian tối và mất LOS. Ranking chỉ từ `ranking.csv`; không tự sort lại khi backend đã xếp.
- Có filter run class; bảng conditional luôn kèm badge 12 km và tooltip assumptions.
- Chú giải ghi đơn vị, resolution và source layer; nút “source/provenance” mở URL/hash trong manifest.

## UX cho màn hình 3D

- Dùng cùng `site_id`/run selector/legend semantics của 2D; không tạo một bộ dữ liệu tính toán riêng trong renderer.
- Dùng CRS/wkt/geotransform của GeoTIFF; không diễn giải pixel row/column thành lon/lat tuyến tính.
- Cao độ là radial height theo Moon reference sphere `R=1,737,400 m`; scale đứng/ngang phải được ghi trong UI nếu dùng vertical exaggeration.
- Có thể dựng body-fixed XYZ từ planetocentric lon/lat và `r=R+height`: `X=r cos(lat) cos(lon)`, `Y=r cos(lat) sin(lon)`, `Z=r sin(lat)`. Giữ metadata frame `MOON_ME_DE421`; không dùng EPSG Earth CRS.
- DEM local 5 m, wide DEM subset 20 m/80 m có độ phân giải/phạm vi khác nhau; thể hiện seam/resolution change. NoData làm mask/holes, không fill phẳng.
- Horizon 360° là đường góc theo azimuth, không phải mesh chắn sáng 3D. Chỉ dựng obstruction mesh nếu lấy từ DEM và ghi rõ sampling/coverage.
- Trong strict mode, vùng horizon chưa xác định phải để unknown. Conditional mode hiển thị terrain-ceiling assumption nổi bật; không dùng màu “clear/safe” tuyệt đối.

## Quy tắc hiển thị và lỗi

1. `null`/empty → “Unknown / chưa có dữ liệu”; khác `false` và khác số 0.
2. `coverage_status=unknown` → không render horizon line như thể địa hình phẳng.
3. `feasible=false` → hiện `rejection_reasons`; `mcda_score=null` không phải điểm thấp.
4. Mission interval là `[start,end)`; timestamp cuối không tạo thêm thời lượng.
5. “Earth LOS” là line-of-sight hình học, không phải chất lượng RF hay kết nối thành công.
6. Không ghi “NASA certified”, “safe landing” hoặc “continuous 100%” từ các metrics hiện có.
7. Khi file thiếu/sai schema, hiển thị lỗi load theo run/table; không fallback âm thầm sang DEMO hay run khác.

## Lộ trình tích hợp

1. Tạo static read-only asset server cho run folders và xác nhận CORS/MIME cho CSV, JSON, GeoTIFF.
2. Viết adapter parse CSV theo schema v1 và manifest; kiểm tra status/assumptions trước khi bật metrics UI.
3. Hoàn thiện 2D layer/timeline/horizon views.
4. Thêm 3D terrain view dùng cùng repository, projection metadata và masking.
5. Chỉ khi cần truy vấn động mới triển khai REST facade theo route proposal ở tài liệu backend; API contract phải version hóa trước khi public.
