# Backend — thuật toán và data API contract

## Phạm vi

Tài liệu này mô tả các hàm Python, artifacts và quy ước dữ liệu backend hiện có để frontend tích hợp. **Backend hiện chưa có HTTP/REST server hoặc URL endpoint chạy được.** Không gọi các đường dẫn file dưới đây là REST API. Frontend hiện có thể đọc artifacts được serve dưới static base URL; nếu muốn gửi truy vấn động qua HTTP thì cần xây adapter/server riêng.

Nguồn định nghĩa có thể thực thi: [`lunar_model/schemas.py`](../lunar_model/schemas.py), [`lunar_model/phase3.py`](../lunar_model/phase3.py), [`lunar_model/pipeline.py`](../lunar_model/pipeline.py), [`docs/DATA_CONTRACT.md`](../docs/DATA_CONTRACT.md), [`docs/SRS.md`](../docs/SRS.md).

## Nhãn dữ liệu và chọn run

Không gộp các lớp dữ liệu sau:

| Run / thư mục hiện có | Phân loại | Dùng cho |
|---|---|---|
| `data/processed/site04_phase3/` | `NASA_DERIVED_STRICT_PARTIAL` | Đầu ra strict; hướng thiếu bound giữ `unknown`; scenarios/ranking bị chặn nếu cần trạng thái unknown. |
| `data/processed/site04_phase3/conditional_ceiling_12000m/` | `NASA_DERIVED_CONDITIONAL_MODEL` | Kết quả phụ thuộc giả định toàn Mặt Trăng không cao hơn 12.000 m; không hiển thị như kết quả xác nhận. |
| `data/processed/site04_real/` | `REAL`, Phase 2 | Raster terrain địa phương, Horizons và dữ liệu kiểm tra; không có metrics nhiệm vụ đầy đủ vì horizon xa thiếu. |
| `data/processed/demo/` | `DEMO` | Dữ liệu tổng hợp để thử UI; không phải kết quả NASA. |

Frontend phải đọc `run_manifest.json` trước khi dùng các bảng. Dùng `result_class`, `status`, `assumptions`, `warnings`, `horizon.certification_scope`, `criteria`, `constraints`, `time_coverage_utc` và `files` để gắn nhãn. Không suy `REAL` đồng nghĩa với kết quả đã được xác nhận độc lập.

## File API hiện có

Tất cả CSV là UTF-8, có header, dấu phẩy. UTC ISO-8601 `Z`; góc độ; độ dài mét; thời lượng giờ; tỷ lệ phần trăm; MCDA `[0,1]`. Boolean CSV xuất `0/1`. Ô rỗng chỉ có nghĩa null ở cột cho phép null. Không chuyển null sang `0`, `false`, horizon phẳng hoặc điểm mặc định.

| Artifact | Khóa | Trường chính | Hợp đồng / ý nghĩa |
|---|---|---|---|
| `sites.csv` | `site_id` | `latitude_deg`, `longitude_deg`, `height_m`, `slope_deg`, `aspect_deg`, `tri_value`, `tri_method`, `dem_source` | Tọa độ planetocentric; lon Đông dương; aspect là hướng dốc xuống; slope độ; TRI mét, Riley. |
| `horizon.csv` | `(site_id,azimuth_deg)` | `horizon_elevation_deg`, `observer_height_m`, `coverage_status` | `complete` phải có góc; `unknown` phải để góc rỗng. Hướng AZ là Bắc thật 0°, Đông 90°. |
| `ephemeris.csv` | `(site_id,time_utc)` | `sun_az_deg`, `sun_el_deg`, `earth_az_deg`, `earth_el_deg` | Horizons Quantity 4; hai thiên thể cùng observer và timestamp UTC. |
| `visibility.csv` | `(site_id,time_utc)` | `sun_visible`, `earth_visible`, `both_visible` | Mỗi state là boolean hoặc null. `both_visible` null nếu một bên null. |
| `scenarios.csv` | `(site_id,landing_time_utc,mission_hours)` | ratios, gaps, terrain, score, feasibility, reasons | Tỷ lệ %, gap giờ. Score rỗng nếu infeasible/unknown. |
| `ranking.csv` | như scenarios | cùng schema scenarios | Chỉ phương án feasible, sắp theo MCDA giảm dần. Vị trí dòng là thứ hạng. |
| `metrics.json` | mảng scenario metrics | `sun_hours`, `earth_hours`, `both_hours` và các trường scenarios | Giữ các tổng giờ ngoài CSV v1. |
| `solar_incidence.csv` | `(site_id,time_utc)` | `incidence_deg`, `cos_incidence`, `status` | Artifact phụ được ghi khi chạy Phase 3 với code hiện tại; không nằm trong 5 CSV schema v1. Góc tới geometry, không phải công suất. |
| `blocked_scenarios.csv` | theo site/landing | `reason` | Lý do thiếu dữ liệu/unknown hoặc bị chặn; không gán thành điểm 0. |

Các bảng phụ khác gồm `footprints.csv`, `horizon_quality.csv`, `horizon_convergence.csv`, `candidate_selection.json`, `wide_dem_metadata.json`, `dem_overlap.json`. Chỉ dùng đúng mục đích được ghi trong manifest/report.

## Raster assets hiện có

| Layer | Đường dẫn hiện tại | Giá trị / CRS |
|---|---|---|
| LOLA local DEM | `data/raw/lola/Site04_final_adj_5mpp_surf.tif` | radial elevation m; 5 m/pixel; lunar south-polar stereographic, Moon radius 1.737.400 m. |
| Slope LOLA gốc | `data/raw/lola/Site04_final_adj_5mpp_slp.tif` | degree; 5 m/pixel. |
| Slope dẫn xuất | `data/processed/site04_real/slope.tif` | degree; Horn + local ENU Jacobian. |
| Aspect dẫn xuất | `data/processed/site04_real/aspect.tif` | degree, true-north downslope bearing; flat/invalid pixels NoData. |
| TRI dẫn xuất | `data/processed/site04_real/tri.tif` | meter; Riley 3×3. |
| LROC overlay cùng lưới | `data/processed/site04_real/lroc_on_dem.tif` | browse image/DN để hiển thị, không phải calibrated radiance. |
| DEM wide 20 m subset | `data/cache/wide_dem/LDEM_80S_subset_20m_45000extent.tif` | 20 m/pixel, 45 km extent. |
| DEM wide 80 m overview | `data/cache/wide_dem/LDEM_80S_subset_80m_304000extent.tif` | 80 m/pixel, 304 km extent; overview resampling có giới hạn. |

Các GeoTIFF phải được mở theo CRS/transform/tags/NoData bên trong; không gán Earth EPSG. Wide DEM nằm trong cache, không phải artifact contract ổn định như processed outputs. Lấy source, checksum và metadata từ `wide_dem_metadata.json`/`raster_metadata.json` trước khi publish.

Static asset URL chỉ là ví dụ phụ thuộc cách cấu hình static server, không phải endpoint backend:

```text
<STATIC_BASE>/data/processed/site04_phase3/conditional_ceiling_12000m/run_manifest.json
<STATIC_BASE>/data/processed/site04_phase3/conditional_ceiling_12000m/sites.csv
<STATIC_BASE>/data/processed/site04_real/slope.tif
<STATIC_BASE>/data/processed/site04_real/lroc_on_dem.tif
```

## Hàm backend có thể gọi

Các hàm dưới đây là Python API chạy trong tiến trình backend, không phải HTTP endpoint:

| Hàm | Input → output | Dùng cho |
|---|---|---|
| `phase3.run_phase3(root, output, ..., terrain_ceiling_m, azimuth_step_deg)` | Path/cấu hình → sinh bộ artifacts Phase 3 | Chỉ chạy ở worker/backend; cần thư mục output riêng. |
| `phase3.evaluate_outputs(...)` | sites + horizon + ephemeris + manifest + mission → visibility, metrics, scenarios, ranking, blocked và auxiliary CSV | Adapter pipeline kết quả; metrics chỉ có khi trạng thái đủ biết. |
| `visibility.compute_visibility(ephemeris,horizon,max_gap_deg)` | AZ/EL + horizon → boolean/null states | Không biến unknown thành false. |
| `metrics.summarize(rows,site_id,landing,mission_hours,step_hours)` | Visibility đủ lưới → ratios, durations, longest gaps | Ném lỗi nếu thiếu mẫu hoặc có unknown. |
| `raster.solar_incidence(sun_azimuth_deg,sun_elevation_deg,slope_deg,downslope_aspect_deg)` | Góc độ → `(incidence_deg,signed_cos_incidence)` | Aspect là dốc xuống; pháp tuyến ngang ngược Aspect 180°. Không suy watt. |
| `optimization.evaluate_candidates(candidates,constraints,criteria)` | Candidates/config → mọi phương án + ranking feasible | Reject constraints trước khi chấm WSM. |
| `horizons.fetch_ephemeris(sites,start,stop,step_hours,observer_height_m,radius_m,cache,offline)` | Sites + UTC grid → ephemeris/provenance | Gọi Horizons/cache ở backend; không gọi từ trình duyệt. |

## Gợi ý REST facade — chưa triển khai

Nếu frontend cần query HTTP thay vì tải static artifacts, có thể xây facade chỉ đọc với các route sau. Đây là **đề xuất contract**, hiện không route nào tồn tại:

| Method/path đề xuất | Trả về |
|---|---|
| `GET /api/v1/runs` | Danh sách run + `run_id`, `data_label`, `result_class`, `status`, time coverage. |
| `GET /api/v1/runs/{run_id}/manifest` | Manifest đầy đủ; nguồn chuẩn cho run label/assumptions/units. |
| `GET /api/v1/runs/{run_id}/sites` | Sites CSV chuyển thành JSON array. |
| `GET /api/v1/runs/{run_id}/layers/{layer}` | Raster GeoTIFF hoặc tile/window; allowlist `dem`, `slope`, `aspect`, `tri`, `lroc`. |
| `GET /api/v1/runs/{run_id}/horizon?site_id=...` | Horizon profile/quality theo site; giữ null và coverage. |
| `GET /api/v1/runs/{run_id}/ephemeris?site_id=...&from=...&to=...` | Rows UTC trong thời gian yêu cầu. |
| `GET /api/v1/runs/{run_id}/scenarios` | Scenarios, ranking, blocked và metrics theo run. |

Facade cần path allowlist để không cho client tùy ý đọc file; không được chạy CLI hoặc gọi Horizons đồng bộ trong request vẽ bản đồ.

## Trạng thái/lỗi cần giữ nguyên qua API

- Thiếu run/file: trả lỗi rõ (`404` ở facade tương lai), không fallback sang DEMO âm thầm.
- Raster NoData: mask/transparent; không nội suy thành cao độ 0.
- `horizon.coverage_status=unknown`, state null hoặc scenario bị blocked: giữ trạng thái unknown.
- `result_class=NASA_DERIVED_CONDITIONAL_MODEL`: yêu cầu badge điều kiện và hiện assumptions.
- `mcda_score=null` nghĩa là không có score được xác nhận cho scenario; không sắp hạng nó như score 0.
- Horizons/API provenance, cache và source URLs chỉ đọc; không expose cache write controls cho frontend.
