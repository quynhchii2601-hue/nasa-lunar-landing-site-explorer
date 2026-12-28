# Kiểm toán công thức toán học — NASA Lunar Landing Site Explorer

> **Snapshot kiểm toán trước sửa lỗi.** Báo cáo này ghi trạng thái tại thời điểm audit 12–13/11/2026. I01–I03 đã được xử lý và công thức solar incidence đã được bổ sung trong [PHASE_3_1_VALIDATION.md](PHASE_3_1_VALIDATION.md); dùng báo cáo mới đó làm trạng thái hiện tại. Các số liệu và kết luận lịch sử dưới đây không bị viết lại.

Kiểm toán bắt đầu 12/11, hoàn tất báo cáo 13/11/2026 theo Asia/Saigon; timestamp bằng chứng lưu UTC. Workspace: `E:\NASA`. Phạm vi: đủ **15 nhóm công thức**, theo 6 nhóm Người 1 +4 nhóm Người 2 +5 nhóm Người 3.

**Không sửa công thức, mã runtime, Data Contract hoặc kết quả NASA trong đợt này.** Không chạy lại CLI sinh kết quả vào thư mục production. Chỉ thêm báo cáo này, [bằng chứng JSON](FORMULA_AUDIT_EVIDENCE.json) và [script kiểm toán chỉ đọc](../scripts/formula_audit_checks.py). SRS và các báo cáo cũ được giữ nguyên để đối chiếu.

## 1. Kết luận và mức bằng chứng

- Bộ kiểm thử hiện có được chạy thực tế: **110 passed, 0 failed**, không có cảnh báo trong lần cuối. Đây vẫn là 110 bài cũ, không cộng các nhóm audit thành bài pytest.
- Chạy thêm **19 nhóm đối chiếu độc lập** bằng Decimal, Jacobian chiếu cực giải tích, vectơ body-fixed 3D, đếm trực tiếp CSV và tính lại từ raster NASA. Các nhóm đạt điều kiện đối chiếu đã nêu; không phải 19 chứng nhận độ chính xác thực địa.
- TRI thực hiện đúng căn tổng bình phương tám chênh cao Riley. Aspect đã chuyển gradient sang **Bắc thật địa phương**, có bằng chứng giải tích và kiểm tra tại tám điểm NASA. Phép chiếu vectơ chân trời có độ cong cầu Moon, không dùng bán kính Earth.
- Một nhiệm vụ 7 ngày dùng **168 khoảng ×1 h**, không cộng mốc cuối thành 169 h. Tỷ lệ 100% hiện tại là kết quả tích phân bậc thang từ mẫu 1 h; chưa chứng minh không có bóng tối hoặc mất LOS giữa mẫu.
- MCDA hiện tại dùng đúng **0,35; 0,35; 0,20; 0,10**, chuẩn hóa đúng chiều và loại vi phạm trước khi xếp hạng. Tính lại độc lập khớp cả 19 điểm được chấm và thứ tự bảng ranking.
- **Góc tới ánh sáng chưa triển khai.** Aspect được tính/lưu nhưng chưa có hàm dùng nó cùng Sun AZ/EL để tính incidence hoặc công suất.
- MAE hiện có cho **sai khác slope** và **chênh cao hai DEM**. Chưa có MAE AZ/EL, tỷ lệ/thời lượng chiếu sáng, LOS hay thời điểm chuyển trạng thái với tham chiếu độc lập.
- Phát hiện **ba vấn đề cần sửa**: tolerance NaN lọt qua hàm phân loại chân trời; criteria ghi trong manifest có thể khác criteria thực dùng; chuỗi assumptions ghi cứng bước AZ 0,5°. Chi tiết I01–I03, không suy diễn chúng đã làm sai cấu hình hiện tại.
- Kết quả GĐ3 được phân biệt bằng thư mục và manifest. **Không có kết quả nhiệm vụ được xác nhận vô điều kiện**: strict còn unknown ngoài finite DEM; 19 nghiệm thuộc mô hình có giả định ceiling 12 km.

Trong báo cáo này, “**Đã triển khai đúng**” nghĩa là phép toán rời rạc/adapter phù hợp đặc tả và có bằng chứng mã + đối chiếu trong scope đã ghi. Nó **không** nghĩa là mô hình đã được kiểm chứng vật lý độc lập hoặc được NASA chứng nhận. “Chạy trên dữ liệu NASA” và “kiểm chứng bằng tham chiếu độc lập” được ghi riêng.

## 2. Tài liệu, mã và dữ liệu đã kiểm tra

Đã đối chiếu `PROJECT_REQUIREMENTS.md`, `docs/SRS.md`, hai báo cáo PHASE_2/PHASE_3_VALIDATION, Data Contract và kiến trúc; mã `lunar_model/*.py`, CLI, cả ba file test và fixture JPL. [JSON bằng chứng](FORMULA_AUDIT_EVIDENCE.json) lưu inventory tên hàm và số dòng.

Nguồn thực đã đọc trong audit: DEM Site04, slope NASA, các raster slope/aspect/TRI dẫn xuất, subset 20 m, CSV/manifest GĐ2/GĐ3, bảng hội tụ và 16 response JPL của lần chạy 21 ngày. Không gọi API mới, không tải DEM mới.

Phân biệt ba mức:

1. **Kiểm tra thuật toán:** phép tính tay hoặc dữ liệu tổng hợp có đáp án biết trước.
2. **Kiểm tra áp dụng trên NASA:** tính lại cùng raw raster hoặc đối chiếu CSV với raw response. Kiểm tra được mapping và phép toán, chưa tạo ground truth độc lập.
3. **Kiểm chứng khoa học độc lập:** SPICE/nguồn khác cùng frame, hoặc quan sát/chuỗi chiếu sáng tham chiếu cùng định nghĩa. Hiện chưa có mức này cho toàn bộ mô hình.

Nguồn chính thức phục vụ đối chiếu:

- **R1:** [JPL Horizons manual, Quantity 4 và observer/frame](https://ssd.jpl.nasa.gov/horizons/manual.html), [API](https://ssd-api.jpl.nasa.gov/doc/horizons.html). Xác nhận AZ theo Bắc→Đông, đơn vị độ; observer geodetic gồm longitude/latitude độ, altitude km; Moon dùng mean-Earth DE421 trong thời kỳ hiện tại.
- **R2:** [GDAL gdaldem](https://gdal.org/en/stable/programs/gdaldem.html), các phần slope/aspect/TRI. Dùng làm đối chiếu định nghĩa Horn/aspect/Riley; dự án **tự tính**, không gọi gdaldem TRI để sinh raster.
- **R3:** [Barker et al., Improved LOLA elevation maps…](https://ntrs.nasa.gov/api/citations/20205009660/downloads/Mike%20Barker_%20Paper_%20Improved%20Lola.pdf?attachment=true), mục 5. Nghiên cứu dùng nguồn Sun mở rộng, không tương đương trực tiếp biến khả kiến tâm thiên thể 0/1 của dự án. Nó cũng xét bất định bằng các DEM clone; dự án chưa có bước đó.
- **R4:** [PGDA Site04](https://pgda.gsfc.nasa.gov/products/78), [DEM diện rộng](https://pgda.gsfc.nasa.gov/products/90): nguồn, đơn vị, hệ chiếu và frame. Không coi việc tải đúng nguồn là xác nhận mọi đại lượng dẫn xuất.
- **R5:** Công thức/quy tắc ứng dụng trong [yêu cầu](../PROJECT_REQUIREMENTS.md), [SRS](SRS.md) và [Data Contract](DATA_CONTRACT.md), gồm WSM, mốc cố định, null và quy tắc thời gian.

## 3. Ma trận công thức, interface, đơn vị và pipeline — đủ 15 nhóm

Ký hiệu: `D(x)=180x/π`; `R=1737400 m`; `z0` là cao độ mặt đất; `h` là observer AGL; `p,q` là gradient Đông–Bắc sau hiệu chỉnh. `P2/P3` chỉ pipeline thật tương ứng. Các phương trình đầy đủ hơn ở mục 5.

| ID — phân công | Công thức thực sự dùng | File/hàm bằng chứng | Đầu vào → đầu ra; đơn vị | Được gọi thực tế và dữ liệu NASA |
|---|---|---|---|---|
| **1.1 — Sun AZ/EL** | `Sun(t)=JPL_Q4(target=10,coord@301,lon,lat,(z0+h)/1000,UTC,AIRLESS)`; không có mô hình quỹ đạo Sun tự viết trong repo | [horizons.py:26](../lunar_model/horizons.py#L26) `request_parameters`; `query`:113, `parse_response`:54, `fetch_ephemeris`:148 | Site, UTC, step, AGL, R → `sun_az_deg,sun_el_deg`; input lon/lat độ, height m đổi km; output độ | P2/P3 gọi `fetch_ephemeris`. Đã đối chiếu raw JPL với CSV. `astronomy.load_ephemeris` chỉ nạp CSV, không tính quỹ đạo |
| **1.2 — Earth AZ/EL** | Như 1.1 với `target=399`; Sun/Earth phải trùng observer và timestamp | [horizons.py:148](../lunar_model/horizons.py#L148) `fetch_ephemeris`, các hàm request/parser trên | Cùng site và UTC → `earth_az_deg,earth_el_deg`; độ | P2/P3 có dữ liệu JPL thật; ghép hai thiên thể cùng dòng. Chưa có engine/SPICE độc lập để kiểm sai số ephemeris |
| **1.3 — Solar Terrain Visibility** | `I_s(t)=1[El_s(t)>H(Az_s(t))]`; horizon null → `None` | [visibility.py:9](../lunar_model/visibility.py#L9) `horizon_at`; `compute_visibility`:35 | Sun AZ/EL và profile → boolean/null; góc độ | `pipeline.evaluate_real` gọi trên NASA thật. Strict: null; conditional: trạng thái mô hình. Không có quan sát chiếu sáng độc lập |
| **1.4 — Earth Terrain Visibility** | `I_e(t)=1[El_e(t)>H(Az_e(t))]`; null không thành thông hướng | [visibility.py:35](../lunar_model/visibility.py#L35) `compute_visibility` | Earth AZ/EL và profile → boolean/null; độ | P2/P3 dùng thật; là LOS hình học tới tâm Earth, chưa phải chất lượng vô tuyến |
| **1.5 — Tổng thời lượng** | `I_both=I_s AND I_e`; `T_b=Σ I_b(t_i) dt_i`, `b=s,e,both` | [visibility.py:35](../lunar_model/visibility.py#L35); [metrics.py:22](../lunar_model/metrics.py#L22) `summarize`; [timebase.py:24](../lunar_model/timebase.py#L24) `interval_starts` | Trạng thái + landing/duration/step → `sun_hours,earth_hours,both_hours`; h | P3 conditional đã gọi cho 120 nhiệm vụ; strict bị chặn. Tổng giờ thêm ở metrics.json, không tự thêm cột CSV v1 |
| **1.6 — Góc tới ánh sáng** | **Chưa có công thức thực thi.** Công thức dự kiến trong yêu cầu là `cos i=cos Z cos β+sin Z sin β cos(Az_s−A_n)` | Không tìm thấy hàm incidence, cos-incidence hoặc phép dùng aspect + Sun để tính incidence trong `lunar_model/` | Dự kiến: Sun AZ/EL, nghiêng/hướng pháp tuyến → `i` độ hoặc cos không đơn vị; hiện không có output | Không được gọi ở P2/P3, không có kiểm chứng NASA cho incidence |
| **2.1 — Slope** | Horn `p_g,q_g` → Jacobian ENU ×`R/(R+z)` → `β=D(atan(hypot(p,q)))` | [raster.py:82](../lunar_model/raster.py#L82) `horn_riley`; `terrain_layers`:101; [candidates.py:11](../lunar_model/candidates.py#L11) `search_candidates` lấy max footprint | DEM m, spacing m, CRS → slope độ; max đĩa 50 m dùng trong sites | P2 tính raster thật; P3 nạp lại raster đó và sàng lọc. Đã đối chiếu slope NASA, không phải ground truth độc lập |
| **2.2 — Aspect** | `α=D(atan2(−p_E,−q_N)) mod 360`; magnitude ≤1e−10 → NaN | [raster.py:101](../lunar_model/raster.py#L101) `terrain_layers` | Gradient ENU → phương vị dốc xuống, Bắc=0°, Đông=90°; độ | P2 đã tính/lưu; P3 lấy tâm vào sites. Chưa được dùng tính góc tới hoặc MCDA |
| **2.3 — Riley TRI** | `TRI=sqrt(Σ_8(z_i−z0)^2)`; không chia 8 | [raster.py:82](../lunar_model/raster.py#L82) `horn_riley`; [candidates.py:11](../lunar_model/candidates.py#L11) thống kê footprint | DEM/cửa sổ 3×3 → TRI m | P2 tính thật, P3 dùng thật. TRI tâm vào MCDA; mean/max footprint dùng sàng lọc riêng. Chưa có TRI tham chiếu độc lập |
| **2.4 — Horizon cong** | `δ=d/R`; `EL=D(atan2((R+z_i)cosδ−(R+z0+h),(R+z_i)sinδ))`; `H(A)=max EL` trên tia; kiểm coverage, hội tụ và ceiling | [raster.py:155](../lunar_model/raster.py#L155) `spherical_elevation`; `horizon_profile`:165; [multiscale_horizon.py:40](../lunar_model/multiscale_horizon.py#L40) `sample_nested`, `multiscale_profile`:62, `classify_direction`:9 | DEM 5/20/80 m, site/AGL, AZ, radii → H độ hoặc unknown, bảng chất lượng | P2 local unknown; P3 5760 hướng, 7 radii đến 285 km. Complete chỉ trong scope conditional; chưa có horizon quan sát độc lập |
| **3.1 — Tỷ lệ ánh sáng/LOS** | `R_b=100*T_b/T_mission`, kể cả both | [metrics.py:22](../lunar_model/metrics.py#L22) `summarize` | Tổng giờ/misson h → tỷ lệ % | P3 conditional có 120 dòng; tính lại từ CSV khớp. Chưa có tỷ lệ đo tham chiếu |
| **3.2 — Gián đoạn dài nhất** | `D_max=max_run Σ dt_i` trên các đoạn liên tiếp có trạng thái False | [metrics.py:9](../lunar_model/metrics.py#L9) `longest_gap`; `summarize`:22 | Boolean + độ dài từng khoảng → `max_dark_hours,max_comm_gap_hours`; h | Gọi thật trên 120 nhiệm vụ có điều kiện; có tính mép đầu/cuối; null chặn tổng hợp |
| **3.3 — MCDA/WSM** | `F=Σ w_i S_i`; benefit `(x−L)/(U−L)`; cost `(U−x)/(U−L)`; clamp; mốc bằng nhau →0,5 | [scoring.py:8](../lunar_model/scoring.py#L8) `normalize`, `weighted_score`:19; [config.py:55](../lunar_model/config.py#L55) `validate_criteria` | Tỷ lệ %, slope độ, TRI m + criteria → điểm [0,1] | P3 thật gọi với DEMO_CRITERIA mặc định, chấm 19 nghiệm. Có lỗi tiềm ẩn I02 giữa metadata và criteria thực dùng |
| **3.4 — Tối ưu có ràng buộc** | `argmax_(p,t)∈Ω F(p,t)`; Ω là tập phương án đạt **tất cả** min/max; score giảm dần, hòa theo site_id rồi landing | [optimization.py:9](../lunar_model/optimization.py#L9) `rejection_reasons`, `evaluate_candidates`:30; [pipeline.py:74](../lunar_model/pipeline.py#L74) `evaluate_real` | Tập ứng viên ×landing + ngưỡng → mọi scenarios, ranking chỉ feasible và lý do loại | 8 điểm ×15 landing =120, 19 đạt/101 bị loại. Tối ưu trong tập rời rạc đã khảo sát, không toàn bề mặt Moon hoặc thời gian liên tục |
| **3.5 — MAE** | `mean(abs(model−reference))` trên cặp hữu hạn cùng định nghĩa; thêm RMSE/bias/P95 | [phase2.py:110](../lunar_model/phase2.py#L110) `comparison`; [phase3.py:42](../lunar_model/phase3.py#L42) `overlap_statistics` | Slope cùng lưới → MAE độ; cao độ 5 m và 20 m được nội suy cùng vị trí → MAE m | P2/P3 đã gọi trên NASA; validation.py chỉ kiểm schema/provenance. Chưa có MAE tổng quát hoặc MAE thiên văn/chiếu sáng/LOS |

## 4. Ma trận kiểm thử, sai khác nghiên cứu và trạng thái — cùng 15 nhóm

Tên test dưới đây thuộc bộ 110 bài thực chạy. A01–A19 là nhóm kiểm toán ở JSON/script, **không phải** bài pytest mới. Lỗi I01–I03 không bị bộ 110 bài phát hiện; phần tái hiện được ghi riêng như lỗi, không tính thành bằng chứng “công thức đúng”.

| ID | Kiểm thử hiện có và đối chiếu độc lập | Sai khác/giới hạn so với đặc tả hoặc nghiên cứu | Trạng thái trong phạm vi đã kiểm |
|---|---|---|---|
| 1.1 | `test_horizons_request_height_m_to_km_east_longitude`, `test_actual_archived_horizons_parser`, `test_horizons_wrong_observer_and_unsupported_version`; **A12** kiểm raw JPL thật | Khớp adapter R1; không tự triển khai lý thuyết thiên văn, chưa so SPICE độc lập | **Đã triển khai đúng — adapter**, không chứng nhận ephemeris độc lập |
| 1.2 | Các test request/parser/cache; test lỗi header/body/time; **A12** có cả Earth thật | Chưa có fixture Earth riêng trong test_phase2; audit lần này kiểm cả response Earth thực. R1 là nguồn, không là đối chứng độc lập với chính nó | **Đã triển khai đúng — adapter** |
| 1.3 | `test_strict_horizon_comparison`, `test_periodic_interpolation_and_unknown_sector`, `test_unknown_propagates_to_visibility`; **A06/A13** | Tâm Sun 0/1 khác đại lượng phần đĩa Sun của R3; không phải incidence/công suất | **Đã triển khai đúng — mô hình tâm thiên thể**; độ chính xác vật lý chưa đủ bằng chứng |
| 1.4 | Các test khả kiến trên; **A06/A13** tính lại Earth, không gộp với Sun | LOS tâm Earth không phải link budget hay tỷ lệ truyền dữ liệu thành công | **Đã triển khai đúng — LOS hình học** |
| 1.5 | `test_last_sample_ignored_and_final_partial_interval`, `test_both_and_comm_gap_are_independent`; **A07/A13** | Tích phân bậc thang theo đầu khoảng; không tìm chính xác thời điểm chuyển | **Đã triển khai đúng — tích phân rời rạc** |
| 1.6 | Không có test/hàm production; **A18 chỉ tính tay công thức dự kiến** | Thiếu một công thức được yêu cầu; chưa dùng normal mặt đất hoặc tấm pin | **Chưa triển khai** |
| 2.1 | `test_horn_riley_flat_and_edges`, `test_horn_riley_inclined_plane_hand_calculation`, `test_horn_nodata_dilates_neighborhood`; **A02/A03/A16/A17** | Khớp Horn và đặc tả R2/R5; thêm ENU và metric bề mặt. NASA slope estimator chưa rõ nên MAE là sai khác phương pháp | **Đã triển khai đúng — Horn/ENU trong scope cầu** |
| 2.2 | `test_aspect_grid_convergence_true_north`, test flat/null; **A03/A16** | Không dùng grid-north trực tiếp; chưa có bản đồ aspect thực địa độc lập | **Đã triển khai đúng — Bắc thật trên cầu/CRS hiện tại** |
| 2.3 | Test mặt phẳng/nghiêng/NoData; **A01/A02/A16** | Khớp Riley/R2, không phải Wilson/RMS/std. Giá trị phụ thuộc độ phân giải/cửa sổ; không coi TRI thấp là không có đá | **Đã triển khai đúng — Riley 3×3** |
| 2.4 | `test_curved_horizon_uniform_sphere_hand_calculation`, `test_curved_obstacle_hand_calculation`, `test_horizon_profile_known_ridge_angle`, các test multiscale/convergence/nested NoData; **A04/A05/A15** | Hình học cong khớp vectơ. Scope 5/20/80 m khác bộ lưới nghiên cứu R3; chưa hội tụ AZ/pixel/time, ceiling chưa được chứng nhận. Có **I01** | **Phát hiện sai — kiểm tra tham số I01**; hình học đã đối chiếu, horizon vật lý **chưa đủ bằng chứng** |
| 3.1 | `test_extremes_and_edge_gaps`, test khoảng cuối; **A07/A08/A13** | Công thức tỷ lệ đúng nhưng 100% ở step 1 h chưa là liên tục 100%; định nghĩa khác phân số đĩa Sun | **Đã triển khai đúng — tỷ lệ rời rạc** |
| 3.2 | `test_extremes_and_edge_gaps`, `test_both_and_comm_gap_are_independent`, test unknown/missing; **A07/A13** | Đúng với trạng thái bậc thang; chưa kiểm thời điểm chuyển ở dưới 1 h | **Đã triển khai đúng — gián đoạn rời rạc** |
| 3.3 | `test_normalization_and_clamp`, `test_weights_and_fixed_anchors`; **A09/A10/A14**, Decimal cho 19 điểm | WSM hiện tại khớp R5, weights không phải chuẩn NASA. Có **I02**: cấu hình ghi nhận có thể không phải cấu hình tính | **Phát hiện sai — metadata I02**; công thức/điểm ở cấu hình hiện tại đúng |
| 3.4 | `test_filter_before_ranking_no_feasible_and_boundaries`, test không nghiệm/nhiều landing, test đầu-cuối GĐ3; **A10/A14** | Không phải tối ưu liên tục/toàn cục; chỉ trên tập tâm địa hình và ngày đã chọn | **Đã triển khai đúng — tối ưu tập rời rạc** |
| 3.5 | `test_slope_comparison_hand_mae_and_missing`, `test_overlap_statistics_no_automatic_datum_correction`; **A11/A17/A19** | Hai DEM/slope có quan hệ nguồn; không suy ra MAE ánh sáng từ MAE slope. Thiếu tham chiếu độc lập cho các đại lượng còn lại | **Đã triển khai đúng — hai phép đo sai khác**; MAE các đại lượng khác chưa triển khai |

Các test được định vị bằng số dòng trong trường `source_locations` của JSON; ví dụ [test_model.py](../tests/test_model.py), [test_phase2.py](../tests/test_phase2.py), [test_phase3.py](../tests/test_phase3.py). `terrain.py` và `astronomy.py` vẫn là loader CSV của GĐ1; việc chúng chưa có công thức không có nghĩa các adapter mới không được gọi.

## 5. Công thức đầy đủ và phép tính tay độc lập

### 5.1. Horn, Riley và phương vị Bắc thật

Với cửa sổ x tăng sang phải, y tăng lên trên:

```text
a b c
d e f
g h i

p_g = ((c+2f+i) − (a+2d+g)) / (8 dx)
q_g = ((a+2b+c) − (g+2h+i)) / (8 dy)
TRI = sqrt((a−e)^2+(b−e)^2+(c−e)^2+(d−e)^2
           +(f−e)^2+(g−e)^2+(h−e)^2+(i−e)^2)
```

Code truyền `dy=−transform.e>0`, nên dấu q đúng cho raster north-up có row tăng về phía Nam. Không chia tổng bình phương cho tám: nếu chia sẽ thành RMS, không phải Riley đang yêu cầu.

Phép tính tay **A01**: tâm 10 m, tám láng giềng 11…18 m → chênh 1…8 m → tổng bình phương **204 m²**, Riley **14,2828568571 m**. Mean absolute difference ở ví dụ này là 4,5 m, khác rõ kết quả code.

Phép tính **A02**: `z=0,1x+0,2y`, pixel 5 m → `p=0,1`, `q=0,2`, slope **12,6043826484°**, TRI `sqrt(7,5)`=**2,7386127875 m**. Nếu p/q đã ở Đông–Bắc thật, aspect là **206,5650511771°**. Không lấy aspect này áp nguyên xi cho lưới cực chưa chuyển hướng.

Code chuyển gradient bằng Jacobian số: dời 1 m theo East/North trên cầu, chiếu lại để lấy `dx/dE,dy/dE,dx/dN,dy/dN`. Sau đó nhân `R/(R+z)` để đổi metric cầu tham chiếu sang bán kính bề mặt.

Đối chứng giải tích riêng cho south-polar stereo: `x=ρ sinλ`, `y=ρ cosλ`, `ρ=2R tan(π/4+φ/2)`, `k=2/(1−sinφ)`:

```text
p_E = k R/(R+z) × (p_g cosλ − q_g sinλ)
q_N = k R/(R+z) × (p_g sinλ + q_g cosλ)
β = degrees(atan(hypot(p_E,q_N)))
α = degrees(atan2(−p_E,−q_N)) mod 360
```

**A03**, φ=−89°, λ=37°, z=1000 m, p_g=0,1, q_g=−0,2:

| Đại lượng | Giải tích độc lập | Code |
|---|---:|---:|
| Slope | 12,5982923316° | 12,5982923564° |
| Aspect Bắc thật | 296,4349488229° | 296,4349487493° |

**A16** kiểm tại đủ tám tâm NASA, dùng nghịch chiếu cầu giải tích và stencil raw 3×3. Ví dụ C86: slope tâm tay **0,6025153281°**, raster **0,6025153399°**; aspect tay **182,3899946577°**, raster **182,3899993896°**; TRI tay **0,1292431215 m**, raster **0,1292431206 m**. Sai khác phù hợp lượng tử Float32 và Jacobian sai phân 1 m. Slope MCDA tại điểm này là **max footprint 3,1314127445°**, không nhầm với slope tâm 0,6025°.

### 5.2. Độ cong, NoData và xác nhận chân trời

Vectơ tới terrain có thành phần tiếp tuyến `r_i sinδ` và thẳng đứng `r_i cosδ−r_o`, với `r_i=R+z_i`, `r_o=R+z0+h`, `δ=d/R`. Công thức `spherical_elevation` vì vậy chính là chiếu vectơ body-fixed lên ENU, có độ cong đầy đủ cho mô hình cầu.

**A04** dựng tọa độ 3D của cả observer và target bằng phương trình vòng lớn, rồi dot-product với east/north/up; không gọi phép geodesic của production để tạo đáp án. Vật cản 10 m cách cung 100 m, observer 2 m, z0=0: tay **4,5722566354°**, code **4,5722566356°**. Trên cầu đều, h=0, target cùng cao độ, đẳng thức chính xác là `EL=−d/(2R)` rad; d=10000 m cho **−0,1648894311°**, không phải EL=0°.

Mask được xử lý theo chuỗi: `read_dem` → NaN; Horn/Riley yêu cầu chín ô hữu hạn; `bilinear` yêu cầu bốn ô; nested sampler không lấp lỗ bên trong DEM mịn bằng DEM thô; thiếu một mẫu terrain cần thiết làm `covered=False` và profile unknown. **A05** và test NoData xác nhận các nhánh này. Lấy max các EL hữu hạn trong bảng chẩn đoán không làm hướng đó thành complete khi còn mẫu thiếu.

Hội tụ dùng cực đại tích lũy theo bán kính và yêu cầu hai increment cuối ≤0,01°. **A15** đọc lại 40.320 dòng, xác nhận đủ bảy bán kính và 5.760 hướng có increment cuối bằng 0. Điều này không kiểm chứng vật cản giữa tia, giữa mẫu hoặc ngoài vùng.

Ceiling là giả định, không là terrain được tải. Với `r_c=R+z_ceiling≥r_o`, đạo hàm góc theo δ có dấu của `−r_c(r_c−r_o cosδ)`, không dương. Do đó EL của ceiling ở R_max là bound xa hơn **nếu giả định ceiling đúng**. Toán học bound phù hợp, nhưng nguồn dữ liệu chưa chứng nhận ceiling 12 km. Scope này không xử lý đỉnh bị làm mượt trong phạm vi 285 km.

### 5.3. Khả kiến, thời gian và vấn đề 100%

Nội suy H tuyến tính, tuần hoàn qua 360/0, chỉ giữa hai hướng đầy đủ trong max-gap. Ví dụ H(270)=10°, H(0)=0° → H(315)=5°. **A06**: Sun EL=5° → False; Earth EL=6° → True; both=False. Nếu một đầu nội suy unknown, không tự nối qua lỗ. Khi một trạng thái null, both cũng null theo Data Contract, dù một số trường hợp có thể suy luận bảo thủ hơn về both.

Với `end=landing+168h`, code lấy `landing≤t_i<end` và `dt_i=(stop_i−t_i)/3600`. **A07** có 169 timestamp, 168 mẫu đầu True và mẫu cuối False: tổng vẫn **168 h**, không thành 169 h và không tính mẫu False tại end. Ví dụ 2,5 h với dt `[1,1,0,5]`, Sun `[0,1,0]`, Earth `[0,0,1]` cho T_s=1 h, T_e=0,5 h, T_both=0, R_s=40%, R_e=20%, tối max=1 h, mất LOS max=2 h.

**A13** dùng `csv` và `itertools.groupby` để đếm lại cả 120 nhiệm vụ thật: mỗi nhiệm vụ chọn đúng 168 mẫu và đúng 168 h; tỷ lệ và hai loại gap đều khớp các dòng đã lưu. Đây là kiểm tra phép tổng hợp, không xác nhận trạng thái đầu vào bằng quan sát độc lập.

**A08 — phản ví dụ aliasing, không phải kết luận rằng NASA bị sai 56 giờ:** giả sử mỗi giờ bị che từ phút 20 đến 40, nhưng ở phút 00 đều thông hướng. Mẫu 1 h cho 100% và 168 h, trong khi tích phân liên tục của chuỗi giả định này chỉ có **112 h, 66,6667%**. Không thể từ “100% mẫu” suy ra “liên tục không gián đoạn”. Chưa có phép chạy 30/15 phút hoặc refinement chuyển trạng thái trên dữ liệu NASA để đo sai số thực tế của các tỷ lệ 100% đang lưu.

Đại lượng Sun-visible hiện là nhìn thấy **tâm Sun tại observer cao 2 m**, không phải công suất pin, tỷ lệ đĩa Sun hoặc chiếu sáng mặt phẳng dốc. R3 dùng đĩa mở rộng và lưới lồng khác; không đối chiếu trực tiếp các tỷ lệ đó với output hiện tại khi chưa thống nhất định nghĩa.

### 5.4. Góc tới: chỉ có công thức tham chiếu, chưa có code production

Trong ENU, hướng Sun là `(cos El sin Az, cos El cos Az, sin El)` và normal mặt phẳng là `(sinβ sin A_n, sinβ cos A_n, cosβ)`. Dot-product cho công thức trong yêu cầu:

```text
Z = 90°−El
cos(i) = cos(Z)cos(β) + sin(Z)sin(β)cos(Az−A_n)
```

**A18 chỉ kiểm phép tính tay**: El=30°, β=0° → i=60°; β=20° với normal hướng Sun → i=40°; normal đối hướng → i=80°. Không có hàm production trả các giá trị này, không có pipeline irradiance. Khi triển khai sau cần normal đúng của terrain/tấm pin; không mặc định normal tấm pin bằng aspect terrain.

### 5.5. MCDA, ràng buộc và tối ưu

| Tiêu chí | w | L,U cố định | Hướng chuẩn hóa |
|---|---:|---|---|
| Sun ratio | 0,35 | 0,100% | Benefit |
| Earth ratio | 0,35 | 0,100% | Benefit |
| Slope max footprint | 0,20 | 0,20° | Cost |
| TRI tâm | 0,10 | 0,10 m | Cost |

`normalize` dùng clamp [0,1]. **A09**: benefit 25/100→0,25; slope cost 5/20→0,75; slope 30°→0; giá trị ngoài mốc không tự làm điểm vượt [0,1]. Mốc bằng nhau được xử lý bằng 0,5, đúng quy tắc đã công bố chứ không dùng chia 0. `validate_criteria` yêu cầu tên duy nhất và tổng w=1 trong tolerance 1e−9.

**A14** tính lại Decimal 45 chữ số cho toàn bộ 19 nghiệm; không gọi `weighted_score` để tạo đáp án. Ví dụ dẫn đầu:

```text
0,35×1 +0,35×1
+0,20×(20−3,1314127445220947)/20
+0,10×(10−0,12924312055110931)/10
= 0,967393441349268…
```

Code khớp trong tolerance 1e−14 ở 19 dòng. Audit kiểm lại độc lập các ngưỡng: Sun/Earth≥50%, slope≤10°, TRI≤8 m, dark/comm gap≤48 h; đủ 19 feasible và 101 rejected. Mọi dòng rejected để trống MCDA, không xuất vào ranking. Toàn bộ thứ tự ranking khớp sort `(-score,site_id,landing)`.

C86 ngày 21 và 22/11 hòa điểm; tie-break chọn ngày 21. C86 ngày 26/11 có tỷ lệ đạt 50% nhưng gap 51 h/73 h vượt 48 h, bị loại đúng. Tối ưu không chứng minh đã tìm được địa điểm/thời gian tốt nhất ngoài 8×15 phương án này.

### 5.6. MAE đã và chưa có

| Đại lượng | Nơi tính | Bằng chứng audit | Ý nghĩa thực tế |
|---|---|---|---|
| Slope tự tính với slope NASA | `phase2.comparison` | A11 ví dụ abs(1−2),abs(3−5) → MAE=1,5°. A17 tính lại toàn raster lưu | Sai khác phương pháp cùng lưới/đơn vị, không là độ chính xác terrain thực |
| Cao độ Site04 với DEM rộng 20 m | `phase3.overlap_statistics` | A19 tự nội suy bốn nút và tính lại 25.600 chênh cao | Sai khác DEM liên quan nguồn, không phải hai phép đo ground truth độc lập |
| Sun/Earth AZ/EL | Chưa có MAE tham chiếu độc lập | A12 chỉ cho chênh bằng 0 giữa CSV và chính raw JPL | Kiểm tra không đổi/mis-map dữ liệu, không phải kiểm chứng độ chính xác thiên văn |
| Thời lượng/tỷ lệ/gap/transition của Sun/LOS | Chưa có | Chưa có series tham chiếu phù hợp định nghĩa | Không được suy từ MAE slope |
| Incidence/công suất | Chưa có | Chưa triển khai công thức production | Không có cơ sở công bố MAE |

**A17:** 10.227.204 pixel hợp lệ; MAE từ slope Float32 lưu là **0,25300150297394275°**, báo cáo tính bằng Float64 trước khi ghi là **0,2530015030086904°**. Sai khác khoảng 3,5×10⁻¹¹° phù hợp lượng tử và tổng số học; không phát hiện sai phép lấy mean absolute difference.

**A19:** MAE cao độ tính lại độc lập **0,5196054942471665 m**, khớp đúng giá trị đã ghi, trên 25.600 điểm. Không tự hiệu chỉnh bias. RMSE/bias/P95 là thống kê bổ sung, không tham gia điểm MCDA hiện tại.

## 6. Mười câu hỏi trọng tâm

| # | Kết luận có bằng chứng |
|---|---|
| 1 — Riley | Đúng căn tổng bình phương tám chênh cao, không chia tám. Có ví dụ 204 m² và tính lại tại 8 tâm NASA |
| 2 — Bắc thật | Có chuyển grid gradient sang ENU; kiểm giải tích ở λ=37° và 8 tâm NASA, không chỉ hai hướng trục |
| 3 — Cong/NoData | Hình học cầu đúng; NaN không thành terrain phẳng. Complete chỉ có điều kiện; có lỗi guard tolerance I01 |
| 4 — 168 giờ | Đúng 168 khoảng, bỏ timestamp cuối; kiểm thêm khoảng cuối không nguyên giờ và cả 120 dòng thực |
| 5 — 100%/1 h | Có ảnh hưởng tiềm tàng do aliasing. Chưa kiểm hội tụ thời gian thật; không chứng minh 100% liên tục |
| 6 — Trọng số | Cấu hình thực dùng hiện tại đúng 0,35/0,35/0,20/0,10; có lỗi đồng bộ metadata I02 khi đổi nguồn criteria |
| 7 — Chiều tiêu chí | Sun/Earth benefit; slope/TRI cost; clamp và mốc bằng nhau khớp đặc tả |
| 8 — Loại vi phạm | Có lọc trước chấm điểm/xếp hạng; 101 dòng rejected không lọt ranking |
| 9 — Có điều kiện | Có thư mục/result_class/assumptions/scope. CSV đứng riêng không tự thể hiện hết scope; phải đi cùng manifest. Strict vẫn unknown |
| 10 — MAE | Có slope và chênh cao; chưa có MAE các trạng thái/tỷ lệ/giờ/thiên văn với nguồn độc lập |

## 7. Vấn đề cần sửa hoặc bổ sung — chưa sửa trong đợt kiểm toán

### I01 — Phát hiện sai: tolerance NaN có thể được phân loại complete

Bằng chứng: [multiscale_horizon.py:9](../lunar_model/multiscale_horizon.py#L9) `classify_direction`. Tái hiện đã chạy:

```python
classify_direction([0,1,1], True, [50000,100000,250000],
                   1737400, 0, 2, float('nan'), 12000)
# (True, 'converged_with_explicit_terrain_ceiling_assumption', -1.3887672009…)
```

Điều mong đợi: từ chối tolerance không hữu hạn hoặc giữ unknown. Các so sánh với NaN đều False nên hai điều kiện loại có thể bị vượt qua. **Không có bằng chứng kết quả hiện tại bị ảnh hưởng**: P3 truyền 0,01 hữu hạn; `multiscale_profile` có kiểm finite trước khi gọi, nhưng P3 còn gọi classifier trực tiếp trong nhánh conditional.

Ưu tiên sửa trước phát triển thêm API/config: validate finite/domain ngay trong classifier, kể cả radii, R, height, tolerance; thêm regression NaN/Inf. Không cần sửa công thức vectơ đã đối chiếu chỉ vì lỗi guard này.

### I02 — Phát hiện sai: criteria ghi nhận có thể khác criteria thực tính

Bằng chứng: [phase3.py:58](../lunar_model/phase3.py#L58) `evaluate_outputs` luôn truyền `DEMO_CRITERIA` vào `evaluate_real`, nhưng report sao chép `manifest['criteria']`. `run_phase3` kế thừa manifest P2, nơi `--config` có thể cung cấp criteria khác.

Tái hiện **chỉ trong bộ nhớ**, patch toàn bộ writer và mkdir, không tạo hay ghi đè scenario: đặt trọng số giả định trong manifest thành `[1,0,0,0]` cho dữ liệu C86 có Sun=100%. Điểm theo manifest phải là **1,0**; điểm thực tính vẫn **0,967393441349268**; report vẫn ghi `[1,0,0,0]`.

**Cấu hình đã lưu hiện tại không bị lệch:** manifest đúng bằng các defaults và 19 điểm được tính lại khớp. Cần chọn rõ policy: dùng criteria đã validate từ cấu hình, hoặc luôn dùng defaults và ghi lại chính criteria đó. Thêm regression kiểm cấu hình report trùng cấu hình gọi solver. Chưa thay policy trong audit này.

### I03 — Phát hiện sai trong metadata: assumptions ghi cứng AZ 0,5°

[phase3.py:92](../lunar_model/phase3.py#L92) `run_phase3` nhận `azimuth_step_deg` từ CLI nhưng chuỗi assumptions luôn chứa `0.5 deg rays`. Trường `horizon.azimuth_step_deg` dùng biến thật, do đó hai mô tả sẽ mâu thuẫn khi chọn bước khác 0,5°. Đây là kết luận từ nhánh mã đã đọc; không chạy lại pipeline production chỉ để tạo ví dụ.

Hiện cấu hình là 0,5°, nên các báo cáo hiện tại vẫn nhất quán về điểm này. Cần sinh mọi mô tả từ cấu hình thực và test với AZ khác mặc định.

### Thiếu triển khai/bằng chứng, không được gọi là công thức hiện tại đã sai

| Ưu tiên | Việc còn thiếu | Điều kiện để đóng |
|---|---|---|
| P1 | Incidence chưa có | Hàm + normal mặt phẳng được khai báo + test dot-product, góc độ/radian và nối pipeline; chưa tính điện năng khi thiếu hệ pin |
| P1 | Chưa có hội tụ thời gian/AZ/pixel/bước tia | Đối chiếu các lưới mịn hơn bằng cùng dữ liệu/định nghĩa; lượng hóa thay đổi tỷ lệ/gap và biên chuyển |
| P1 | Ceiling 12 km chưa có chứng nhận | Giữ nhánh strict unknown; chỉ bỏ điều kiện khi có nguồn/bound phù hợp hoặc mô hình bao phủ và sai số được xác minh |
| P1 | Thiếu tham chiếu độc lập về chiếu sáng/LOS | Chuỗi cùng vị trí, observer, frame, thời gian, tâm/đĩa; sau đó mới MAE/accuracy/transition-error |
| P2 | Chưa lan truyền sai số DEM, interpolation và seam | Count/error rasters hoặc mô hình bất định; đánh giá tác động lên horizon, không dùng TRI thay uncertainty |
| P2 | Chưa kiểm chứng frame/ephemeris độc lập | SPICE hoặc đối chứng tương đương cùng frame/observer; không dùng raw JPL so với bản sao để tuyên bố accuracy thiên văn |

## 8. Tái lập kiểm toán và bảo toàn dự án

```powershell
cd E:\NASA
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
.\.venv\Scripts\python.exe -X utf8 scripts/formula_audit_checks.py
```

Script không gọi mạng, không gọi `run_phase2/run_phase3` sinh output và không sửa file trong `data/`. Một tái hiện `evaluate_outputs` chạy với toàn bộ writer/mkdir đã được mock để chỉ quan sát trong bộ nhớ. Chỉ ghi `docs/FORMULA_AUDIT_EVIDENCE.json`.

Đã SHA-256 trước/sau **1.822 file đang có** trong phạm vi bảo vệ: toàn `data/`, mã runtime và test Python, các tài liệu đầu vào được liệt kê trong script, main/requirements/pyproject. Kết quả: **không file nào thay đổi**; aggregate trước và sau cùng là:

```text
64f7683b0b58a5ba86099c611c70410c62b03e9a83d3cb472558a1c8e14cb17d
```

Đây là bằng chứng bảo toàn của lần audit, không phải checksum ground truth hoặc chứng nhận khoa học. Các kết quả 19 nghiệm/100%/0,967393 được giữ nguyên và được mô tả đúng scope; chưa có căn cứ để tự sửa chúng thành một bộ kết quả khác.
