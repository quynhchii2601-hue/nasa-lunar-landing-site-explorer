# Kiểm tra cuối mô hình NASA Lunar Landing Site Explorer

Ngày kiểm tra: 13/11/2026 (Asia/Saigon). Đây là kiểm tra đọc artifact và chạy test; không chạy lại pipeline ghi vào DEMO, Phase 2 hoặc Phase 3. Báo cáo Phase 3.1 đầy đủ: [PHASE_3_1_VALIDATION.md](PHASE_3_1_VALIDATION.md). SRS đang dùng: [SRS.md](SRS.md) phiên bản 0.4. Kiểm toán 15 nhóm ban đầu: [FORMULA_AUDIT.md](FORMULA_AUDIT.md) và [FORMULA_AUDIT_EVIDENCE.json](FORMULA_AUDIT_EVIDENCE.json); FORMULA_AUDIT là snapshot trước khi I01–I03 được sửa.

## Bảng kết quả theo yêu cầu

| # | Hạng mục | Kết quả | Bằng chứng trực tiếp |
|---:|---|:---:|---|
| 1 | Chạy toàn bộ pytest | **PASS** | `python -m pytest -q -p no:cacheprovider`: **125 passed, 0 failed**, 3,60 giây trong lượt kiểm tra này. |
| 2 | 15 nhóm công thức được triển khai/có đường gọi pipeline | **PASS*** | Đủ 15 ID duy nhất trong ma trận kiểm toán: 1.1–1.6, 2.1–2.4, 3.1–3.5. Ma trận chi tiết bên dưới. Incidence có call path và end-to-end test; artifact Phase 3 gốc không được chạy lại, nên incidence NASA được đối chiếu bằng bảng dẫn xuất riêng. |
| 3 | Regression I01–I03 | **PASS** | `tests/test_phase3.py`: tolerance NaN/Inf và hình học; custom manifest criteria; assumption 2,5° cùng kiểm tra end-to-end 90°. Toàn bộ test module nằm trong lần chạy 125 bài. |
| 4 | `solar_incidence_real.csv`: nguồn, đơn vị, miền và Aspect | **PASS** | 505 dòng khớp timestamp/Sun AZ/EL của ephemeris C86 và slope/aspect từ bảng site LOLA; tính lại từng dòng sai khác góc tối đa **0°**. Incidence **85,33394°–91,95612°**; signed cosine **−0,0341341–0,0813481**, hữu hạn. Độ dùng cho góc, cosine không đơn vị. Aspect là hướng dốc xuống; pháp tuyến hướng lên dùng phương vị Aspect+180°. |
| 5 | 8 địa điểm, 120 kịch bản, ranking MCDA | **PASS** | `sites.csv`: 8; `metrics.json`: 120; `scenarios.csv`: 120; 19 feasible; `ranking.csv`: 19. Tính lại từ metrics + criteria/constraints của manifest cho ranking và điểm **khớp đầy đủ**. Top: C86 21/11 0,9673934413; C86 22/11 cùng điểm; C86 23/11 0,9653101080. |
| 6 | So sánh 60/30/15 phút | **PASS** | `time_sensitivity.csv`: 168 h mỗi cấu hình; 169/337/673 hàng ephemeris gồm endpoint; lần lượt 168/336/672 khoảng tích phân. Cả ba: Sun/Earth/both 100%, dark gap 0 h, Earth LOS gap 0 h, không quan sát thấy đổi trạng thái. Cache Horizons được hit trong lượt tái tạo offline. |
| 7 | Đổi trọng số MCDA làm thay đổi kết quả | **PASS** | `mcda_weight_sensitivity.json`: default top score 0,9673934413 ngày 21/11; Sun-only top 1,0; terrain-only top 0,9152525254 ngày 19/11. Số feasible giữ 19 vì constraint không đổi. |
| 8 | Nguồn NASA/JPL hoặc nguồn dẫn xuất rõ | **PASS** | Phase 2 manifest ghi URL và SHA-256 cho LOLA DEM/slope và LROC. Phase 3 ghi NASA LOLA + LROC + JPL; DEM rộng URL PGDA sản phẩm 90; provenance Horizons có target 10/399 và cache. Artifact dẫn xuất ghi nguồn trong manifest hoặc tên/nhãn input. DEMO và pytest fixtures là dữ liệu tổng hợp, không được tính là đầu vào NASA thật. |
| 9 | DEMO, Phase 2, Phase 3 không bị ghi đè | **PASS*** | 27 checksum được manifest Phase 3 lưu để bảo vệ DEMO/P2 đều khớp file hiện có; không có mismatch. Phase 3 strict/conditional vẫn có cấu trúc và số dòng lịch sử như báo cáo; các phép kiểm tra hiện tại chỉ đọc. Không gọi pipeline ghi vào thư mục cũ; Phase 3.1 artifacts ở thư mục mới. |
| 10 | Strict/conditional và mức xác nhận được phân biệt | **PASS** | Strict manifest `NASA_DERIVED_STRICT_PARTIAL`, `partial_unknown_horizon_or_ephemeris`; scenarios/ranking strict rỗng và trạng thái unknown không bị đổi. Conditional ghi `NASA_DERIVED_CONDITIONAL_MODEL`, ceiling **12.000 m** và assumptions. Metrics, MCDA và độ nhạy 100% đều chỉ có điều kiện này. |

`PASS*` có giới hạn được giải thích ở cột bằng chứng và phần kết luận; không có mục FAIL phát hiện trong phạm vi kiểm tra này.

## Ma trận 15 nhóm công thức

“Được gọi” nghĩa là có call path trong pipeline hiện tại và có artifact/test làm bằng chứng. Với phép tính chỉ có ở kiểm tra Phase 3.1, tôi ghi riêng việc không chạy lại production pipeline để bảo toàn artifact cũ.

| ID | Công thức/đại lượng | Mã thực hiện → call path | Bằng chứng lần kiểm tra này | Trạng thái |
|---|---|---|---|:---:|
| 1.1 | Sun AZ/EL | `horizons.request_parameters/query/parse_response/fetch_ephemeris` → Phase 2/3 fetch | JPL target 10 trong provenance; CSV 4.040 hàng Phase 3; incidence source rows khớp | PASS |
| 1.2 | Earth AZ/EL | Cùng adapter Horizons target 399 | JPL target 399, cùng UTC/observer; 4.040 hàng | PASS |
| 1.3 | Solar terrain visibility | `visibility.horizon_at/compute_visibility` → `pipeline.evaluate_real` | Strict unknown được giữ; conditional visibility có 4.040 hàng | PASS |
| 1.4 | Earth terrain visibility | `visibility.compute_visibility` → `pipeline.evaluate_real` | Earth LOS riêng với Sun; dùng horizon/status tương ứng | PASS |
| 1.5 | Tổng thời lượng Sun/Earth/both | `timebase.interval_starts`, `metrics.summarize` → `evaluate_real` | 120 metrics; lưới nửa mở 168 h; bước mới cũng kiểm tra 168 h | PASS |
| 1.6 | Solar incidence | `raster.solar_incidence` → `phase3.evaluate_outputs` ghi bảng phụ | Unit tests tính tay + end-to-end test; bảng 505 mẫu real được tính lại khớp. Artifact P3 cũ không được tái sinh sau khi thêm incidence | PASS* |
| 2.1 | Slope Horn + Jacobian ENU | `raster.horn_riley/terrain_layers` → Phase 2 raster; Phase 3 candidate search | Raster slope có nguồn LOLA; so sánh Phase 2 ghi MAE với slope NASA | PASS |
| 2.2 | Aspect Bắc thật, hướng dốc xuống | `raster.terrain_layers` | Audit độc lập Jacobian/true-north và 8 vị trí; dùng làm downslope aspect trong incidence | PASS |
| 2.3 | TRI Riley 8 láng giềng | `raster.horn_riley` → Phase 2; `candidates.search_candidates` | TRI raster NASA-derived, footprint và 8 sites; kiểm toán tay Riley | PASS |
| 2.4 | Horizon cầu Moon + NoData/coverage | `raster.spherical_elevation/horizon_profile`; `multiscale_horizon.sample_nested/classify_direction` → Phase 3 | 5.760 hướng × 7 radius; strict unknown; complete conditional ceiling; regression NaN/NoData | PASS* |
| 3.1 | Tỷ lệ chiếu sáng/LOS | `metrics.summarize` | 120 scenarios; tái tính 60/30/15 phút | PASS |
| 3.2 | Gap liên tục dài nhất | `metrics.longest_gap/summarize` | 120 scenarios và 3 resolution summaries; null không được tổng hợp | PASS |
| 3.3 | MCDA Weighted Sum Model | `scoring.normalize/weighted_score` → `optimization.evaluate_candidates` | Tái tính ranking khớp CSV; 3 cấu hình trọng số cho kết quả khác nhau | PASS |
| 3.4 | Tối ưu có ràng buộc | `optimization.rejection_reasons/evaluate_candidates` → pipeline | 120 phương án; lọc trước score; 19 feasible/19 ranked, 101 rejected | PASS |
| 3.5 | MAE | `phase2.comparison`; `phase3.overlap_statistics` | Phase 2 slope discrepancy và Phase 3 DEM overlap statistics có artifact; không có MAE ephemeris/visibility độc lập | PASS* |

Giới hạn các dấu `*`: Horizon chỉ được complete trong mô hình lấy mẫu và giả định ceiling; không chứng minh mọi vật cản thật. MAE hiện có là đối chiếu slope raster và cao độ hai DEM, không phải ground truth độc lập. Incidence được gọi trong code pipeline và test integration, còn bảng NASA dẫn xuất được sinh riêng để không ghi đè kết quả Phase 3 gốc.

## Bằng chứng nguồn và bảo toàn

- Raw inputs Phase 2 tồn tại và SHA-256 khớp manifest: LOLA DEM `38ff70dbdf2f066c2cfa94a646c3a59d653ce7f6b4528b15fc1b43ee397ce758`; LOLA slope `ec3cfa184b114d95aff498e7452764a8569737ae829e7ff3efd38d5187182579`; LROC `cb04d5b913ea496cfd66cc2b78c96bdae1eef99d90eb8ccb876ff09a82dd2348`.
- URLs lưu trong metadata: PGDA Site04 LOLA DEM/slope; LROC product `WAC_ROI_SOUTH_SUMMER_128P`; DEM rộng `https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/LDEM_80S_20MPP_ADJ.TIF`; JPL Horizons endpoint `https://ssd.jpl.nasa.gov/api/horizons.api`.
- Manifest Phase 3 ghi strict unknown bên ngoài DEM; manifest conditional ghi ceiling/assumption 12 km và 0,5° rays. Nhãn và thư mục hai nhánh tách biệt.
- 27/27 checksum được ghi trong `data/processed/site04_phase3/run_manifest.json` cho DEMO và Phase 2 khớp. Phase 3.1 không chạy lệnh ghi Phase 3; kết quả kiểm tra mới nằm dưới `data/processed/site04_phase3_1_final/` và `..._reproduction/`.
- Các tỷ lệ 100% là kết quả tích phân theo mẫu. Không loại trừ bóng tối hoặc LOS gap ngắn hơn 15 phút; không phải chứng cứ liên tục.

## Đánh giá sẵn sàng

**Đủ điều kiện bắt đầu lập trình ứng dụng 2D/3D như lớp hiển thị và khám phá dữ liệu**, với các nhãn NASA source / NASA-derived / synthetic / conditional được giữ nguyên và strict unknown không được vẽ thành địa hình hoặc khả kiến đã xác nhận.

**Chưa đủ điều kiện dùng ứng dụng như công cụ phê duyệt hạ cánh hoặc tuyên bố khả kiến/địa hình đã được xác nhận độc lập.** Horizon diện rộng phụ thuộc overview 80 m, lấy mẫu tia và giả định trần cao độ 12 km ở nhánh conditional; dữ liệu strict vẫn unknown ngoài vùng được kiểm soát. Đây là giới hạn khoa học của mô hình, không phải lỗi kiểm thử phần mềm.
