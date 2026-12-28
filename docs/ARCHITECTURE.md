# Kiến trúc toán học và GIS

## Bổ sung Giai đoạn 3

`wide_dem.py` đánh giá HTTP HEAD/Range, metadata COG và cache subset 20/80 m; `range_cache.py` kiểm tra response theo từng đoạn, nguồn ETag, checksum và ngân sách truyền. `candidates.py` sàng lọc đĩa 50 m trên lưới xác định, low-TRI và khoảng cách tâm. `multiscale_horizon.py` ghép nguồn mịn–thô, giữ NoData và kiểm tra hội tụ bán kính; `phase3.py` điều phối hai thời điểm nhiệm vụ, dùng lại Horizons và evaluate_real.

Kết quả nghiêm ngặt và nhánh có giả định ceiling được lưu riêng. SRS theo dõi yêu cầu bằng mã FR/NFR và nhật ký thay đổi; Data Contract v1 của năm CSV được giữ nguyên.

## Bổ sung đã thực thi cho dữ liệu thật

`phase2.py` đọc raw qua `raster.py`, lấy AZ/EL qua `horizons.py`, rồi gọi `pipeline.evaluate_real`. Hàm này dùng lại `visibility`, `metrics`, `optimization`, `scoring` và validator Giai đoạn 1. `validation.validate_real_provenance` kiểm tra Moon/frame/bán kính, đơn vị, CRS, checksum và provenance Sun/Earth. `run_demo` giữ nguyên hành vi và 44 kiểm thử cũ.

`raster.py` thực thi Horn 3×3, Jacobian phép chiếu sang Đông–Bắc thật, hiệu chỉnh khoảng cách theo bán kính bề mặt, Riley 3×3, mask NoData, tia vòng lớn và góc cao vectơ 3D trên cầu. Góc cực đại cục bộ lưu riêng; profile chưa xác nhận địa hình xa luôn là unknown. `horizons.py` dùng Quantity 4 airless topocentric Moon, kiểm tra header/observer/radii/UTC, ghép Sun/Earth và cache request/response.

Trạng thái triển khai và các giới hạn khoa học hiện tại nằm trong [PHASE_2_VALIDATION.md](PHASE_2_VALIDATION.md). Những phần “chưa triển khai” dưới đây mô tả thời điểm Giai đoạn 1.

## Luồng và phân công

```mermaid
flowchart TD
  DEM[LOLA DEM + metadata: Giai đoạn 2] --> T[terrain: Người 2]
  T --> S[sites: slope/aspect/Riley TRI + footprint]
  T --> H[horizon: H theo phương vị và độ cao observer]
  J[Horizons Sun 10 / Earth 399: Giai đoạn 3] --> A[astronomy: Người 1]
  A --> E[ephemeris: AZ/EL đồng bộ UTC]
  H --> V[visibility: Người 1]
  E --> V
  V --> M[metrics: Người 1 và Người 3]
  M --> O[optimization: lọc ràng buộc]
  S --> O
  O --> C[scoring: MCDA cho ứng viên đạt]
  C --> R[ranking + lý do loại: Người 3]
```

Giai đoạn 1 thay nguồn DEM/Horizons bằng ba CSV **DEMO** đã chuẩn hóa. Không tạo thuật toán GIS giả để đại diện cho dữ liệu thật. `validation` kiểm tra liên bảng trước khi chạy; kiểm chứng khoa học bằng tham chiếu độc lập là công việc về sau.

| Module | Đầu vào | Đầu ra / interface |
|---|---|---|
| terrain | thư mục, files từ manifest | `load_terrain(...) -> (sites, horizon)` |
| astronomy | đường dẫn CSV chuẩn | `load_ephemeris(...) -> ephemeris` |
| visibility | ephemeris, horizon, max_gap_deg | `compute_visibility(...) -> visibility` |
| metrics | visibility, site_id, landing, mission_hours, step_hours | `summarize(...) -> metrics` |
| scoring | chỉ số, tuple Criterion | `weighted_score(...) -> float [0,1]` |
| optimization | ứng viên site × landing, Constraints, Criterion | `evaluate_candidates(...) -> (all, ranked_feasible)` |
| validation | ba bảng đã kiểm tra schema, metadata đã kiểm tra | `validate_bundle(...) -> None` hoặc ValueError |

## Công thức và hợp đồng nối ba thành viên

Người 2 xuất các đại lượng tại cùng `site_id`, không trộn khác độ phân giải/cửa sổ TRI. Với gradient địa phương Đông–Bắc `p=∂z/∂x`, `q=∂z/∂y`: `slope=atan(sqrt(p²+q²))`, `aspect=atan2(-p,-q) mod 360°`. Riley TRI = `sqrt(sum((z_i-z_0)²))`, có đơn vị m, cửa sổ 3×3. Aspect vùng phẳng để trống. Các công thức raster này mới được thiết kế, chưa thực thi ở Giai đoạn 1.

Định hướng GIS Giai đoạn 2: lấy geotransform, mask NoData, CRS Mặt Trăng và mốc cao độ từ GeoTIFF/README gốc. Chuyển gradient lưới chiếu cực sang Đông–Bắc địa phương bằng Jacobian hoặc cơ sở tiếp tuyến; không dùng grid-north thay true local north. Thống kê slope mean/max/p95 trong vùng tiếp đất và phần diện tích hợp lệ. Quy tắc `sites.slope_deg` cho ngưỡng dự kiến là **max trong footprint**, bán kính và định nghĩa phải ghi metadata. Chưa có footprint thật trong DEMO; slope trong DEMO chỉ là giá trị tự đặt.

Chân trời chính dự kiến dùng vectơ 3D: từ vị trí địa hình trong cùng body-fixed frame, `v=r_i-r_observer`; chiếu lên cơ sở tiếp tuyến `east, north, up` tại observer, `AZ=atan2(v·east,v·north)`, `EL=atan2(v·up,sqrt((v·east)²+(v·north)²))`. Lấy max EL theo tia/phân giải AZ trong phạm vi cấu hình. Cách này xét độ cong khi tọa độ điểm 3D được dựng đúng từ datum/bán kính đã khai báo. Quan hệ cao độ DEM và bán kính vật thể phải được xác nhận trước; không tự lấy EPSG:4326/WGS84. Tại đúng cực, phương Bắc cần kinh tuyến tham chiếu rõ ràng. NoData hoặc tia vượt vùng bao phủ cho `unknown`, không cho 0°.

Người 1 xuất Sun/Earth AZ/EL từ cùng observer vật lý (vị trí bề mặt + độ cao observer), cùng frame/định nghĩa local north và cùng UTC. Sau đó:

`I_s = (El_s > H(Az_s))`, `I_e = (El_e > H(Az_e))`, `I_both = I_s * I_e`.

Đúng bằng chân trời là không thấy. Profile được nội suy tuyến tính tuần hoàn kể cả qua 360/0; chỉ nội suy giữa hai góc đầy đủ cách nhau không quá bước đã khai báo. Nếu thiếu, xuất null; nếu một trạng thái null, both cũng null. Giai đoạn 1 chặn toàn bộ tính metrics/MCDA khi nhiệm vụ chứa null. Đây là lựa chọn bảo thủ, tránh biến thiếu dữ liệu thành bóng tối hay thông hướng. Hình học xét tâm thiên thể; chưa xét đĩa, nhật thực/nguyệt thực, link budget, năng lượng hoặc bóng đổ 3D.

## Thời gian và đánh giá

Nhiệm vụ là `[landing, landing + mission_hours)`. Mỗi mẫu tại `t_i` đại diện `[t_i, min(t_i+step, end))`; `dt_i` tính bằng timestamp, khoảng cuối có thể ngắn hơn. Bắt buộc đủ mẫu đúng lưới, không forward-fill qua mẫu thiếu. Mẫu tại `end` được phép trong ephemeris nhưng không cộng thời lượng.

`T_s=Σ I_s*dt_i`, tương tự Earth/both; `R=100*T/mission_hours`. Khoảng tối/mất LOS dài nhất là tổng `dt_i` lớn nhất của chuỗi False liên tiếp, có tính mép đầu/cuối. Đây là tích phân bậc thang theo đầu khoảng, không xác định chính xác thời điểm chuyển; Giai đoạn 3/5 cần thử giảm bước và khảo sát sai số chuyển trạng thái.

Người 3 nhận metrics + slope/TRI, kiểm tra tất cả ngưỡng đã cấu hình trước khi xếp hạng. Ràng buộc cho phép bằng biên, giữ mọi lý do loại; ứng viên bị loại không có MCDA. Với ứng viên đạt: `F=Σw_i*S_i`, tổng w=1. Benefit: `(x-lower)/(upper-lower)`; cost: `(upper-x)/(upper-lower)`. Clamp về [0,1]; mốc bằng nhau luôn cho 0.5. Mốc là cấu hình cố định, không tính min/max từ ứng viên. Điểm hòa dùng site_id rồi landing UTC để thứ tự tái lập.

Không có nghiệm trả bảng xếp hạng rỗng và trạng thái rõ ràng. Nghiệm tốt nhất chỉ trong tập site × landing đã khảo sát. Trọng số/mốc/ngưỡng DEMO chưa phải thông số kỹ thuật của nhiệm vụ thực.

## Giới hạn triển khai

Chưa tính raster slope/aspect/TRI, chân trời cong, chưa chuyển frame MOON_ME ↔ frame Horizons, chưa parser Horizons thô/API, chưa MAE/accuracy hoặc so thời điểm chuyển với tham chiếu. `validation.py` hiện là kiểm tra dữ liệu, không phải xác nhận độ chính xác khoa học. Giai đoạn sau phải xác nhận cùng định nghĩa, đơn vị, tọa độ, thời gian trước khi dùng MAE; MAE không tham gia MCDA.
