# Hợp đồng dữ liệu v1.0

## Giai đoạn 3 — scope chân trời và kết quả có điều kiện

Không đổi năm schema CSV. `horizon_convergence.csv` lưu cực đại mỗi hướng ở 50/100/150/200/250 km và chênh góc. `horizon_quality.csv` lưu coverage, trạng thái hội tụ và lý do unknown. Unknown không được biến thành mặt phẳng hoặc trạng thái sáng/tối trong CSV chính.

Ổn định trong vùng finite DEM chưa chứng minh được vật cản ngoài vùng. Kết quả chính của GĐ3 giữ unknown nếu chưa có cơ sở cho phần đó. Tùy chọn `--terrain-ceiling-m` tạo nhánh riêng `conditional_ceiling_<value>m`: chỉ cho complete khi đủ coverage, hội tụ và upper bound hình học từ ceiling nhỏ hơn horizon đã quan sát. Manifest bắt buộc có `result_class=NASA_DERIVED_CONDITIONAL_MODEL`, assumptions và scope; validator không cho dùng ceiling rồi bỏ nhãn điều kiện. Đây là profile của mô hình lấy mẫu với giả định tường minh, không là chứng nhận chân trời vật lý tuyệt đối. Chi tiết yêu cầu ở SRS FR-05/06.

## Adapter REAL bổ sung, giữ nguyên năm schema CSV

Entry point `python -m lunar_model.phase2` nhận ba GeoTIFF, xác minh metadata rồi gọi API/cache. Manifest kết quả REAL là `run_manifest.json`, có WKT/PROJJSON, geotransform, bbox, mask/NoData, SHA-256, URL, bán kính, nguồn xác định datum/frame, cấu hình footprint/horizon, provenance request/response và cấu hình đánh giá. Thời điểm tải gốc và phiên bản không có trong nguồn được ghi chưa biết; không suy từ mtime. `load_manifest` của đường nạp DEMO vẫn chặn REAL để không mở đường bỏ qua adapter.

`horizon.csv` chỉ ghi `complete` khi chân trời đầy đủ đã được xác nhận. Với Site04 hiện tại, toàn bộ hướng là unknown và góc để trống. `horizon_local_diagnostics.csv` là bảng phụ, chứa cực đại địa hình quan sát được, chiều dài tia liên tục và lý do dừng; không thay thế horizon chính. `footprints.csv`, `terrain_screening.csv`, `blocked_scenarios.csv` cũng là bảng phụ, không thuộc năm schema v1. Không thêm cột vào schema chính.

`ephemeris.csv` có dữ liệu thật ngay cả khi chân trời còn thiếu. `visibility.csv` giữ null cho trạng thái chưa xác định. Nhiệm vụ có null không có dòng scenarios/ranking; lý do lưu trong blocked_scenarios thay vì gán tỷ lệ 0 hoặc chấm MCDA. `metrics.json` là mảng rỗng nếu chưa có nhiệm vụ đủ dữ liệu.

Các bảng CSV UTF-8 có header, dấu phẩy; schema chính thức có thể thực thi ở `lunar_model/schemas.py`. Kiểm tra đủ cột và không có cột thừa/trùng. Validator chuyển số hữu hạn, UTC, boolean và JSON; lỗi chỉ rõ bảng/dòng/cột cho lỗi từng ô. Kiểm tra schema trước tính toán và trước xuất CSV.

## Quy ước chung

- `site_id` ổn định, duy nhất trong sites, chỉ chữ ASCII/số/`_`/`-`; không dùng vị trí dòng làm mã. Khi đổi vị trí vật lý phải tạo mã mới. Mã này là khóa ngoại của mọi bảng.
- Vĩ độ planetocentric [-90,90]; kinh độ Đông dương [-180,180). Góc độ; AZ local north=0°, east=90°, south=180°, west=270°, miền [0,360). EL [-90,90]. Không lưu 360° trùng 0°.
- Độ cao/khoảng cách m, thời lượng h, tỷ lệ %, điểm [0,1]. `height_m` là độ cao mặt đất theo vertical datum; `observer_height_m` là độ cao trên mặt đất. Adapter Horizons cần chuyển đơn vị theo tài liệu gốc (ví dụ cao độ km), không truyền thẳng mét.
- UTC ISO 8601 có `T` và timezone `Z` hoặc `+00:00`; xuất dạng `Z`. Từ chối timestamp không timezone hoặc timezone địa phương. Leap second `:60` chưa hỗ trợ bởi datetime; nếu dữ liệu có cần adapter chuyên dụng.
- Boolean xuất 0/1; ô trống là null khi schema cho phép. Không nhận NaN/Inf. Chuỗi `coverage_status` chỉ `complete`/`unknown`.
- Mỗi bộ dữ liệu có cùng frame, datum, độ phân giải và phương pháp TRI. Không gộp khác định nghĩa vào cùng manifest để so sánh trực tiếp.

## Bảng và khóa

| Bảng | Các cột bắt buộc | Khóa / quy tắc |
|---|---|---|
| sites | site_id, latitude_deg, longitude_deg, height_m, slope_deg, aspect_deg, tri_value, tri_method, dem_source | site_id; slope [0,90], TRI ≥0; aspect được trống; tri_method=Riley |
| horizon | site_id, azimuth_deg, horizon_elevation_deg, observer_height_m, coverage_status | (site_id,azimuth_deg); observer ≥0; complete có góc, unknown để trống góc |
| ephemeris | site_id, time_utc, sun_az_deg, sun_el_deg, earth_az_deg, earth_el_deg | (site_id,time_utc); hai thiên thể cùng một dòng để tránh lệch chuỗi |
| visibility | site_id, time_utc, sun_visible, earth_visible, both_visible | (site_id,time_utc); trạng thái được null; both phải nhất quán |
| scenarios | site_id, landing_time_utc, mission_hours, sun_ratio_pct, earth_ratio_pct, both_ratio_pct, max_dark_hours, max_comm_gap_hours, slope_deg, tri_value, mcda_score, feasible, rejection_reasons | (site_id,landing_time_utc,mission_hours); mission >0; both ≤ min(sun,earth); gaps ≤ mission |

`rejection_reasons` là JSON array trong ô CSV, ví dụ `[]` hoặc `["slope_deg: 15 không đạt <= 10"]`; thư viện csv xử lý quote/escape. `feasible=1` phải có điểm và không có lý do; `feasible=0` phải có lý do. Pipeline để trống mcda_score với ứng viên bị loại. Các tổng `sun_hours`, `earth_hours`, `both_hours` giữ trong `metrics.json`, không thêm cột tùy tiện vào schema v1. Thứ tự của `ranking.csv` chính là thứ hạng, dùng schema scenarios.

Horizon phải có đủ lưới đều từ 0 đến <360 cho từng site; một hướng không có dữ liệu vẫn phải có dòng `unknown`. Ephemeris phải có đủ từng site, mỗi nhiệm vụ phải khớp lưới thời gian yêu cầu; bước mẫu không được suy từ hai dòng đầu. Dữ liệu nhập được phép không sắp xếp; pipeline nối bằng khóa và dùng timestamp.

## Manifest đầu vào

Mẫu đầy đủ: `data/demo/manifest.json`. Bắt buộc schema_version, data_label, source, version, retrieved_at_utc, body, reference_frame, crs, vertical_datum, units, resolution_m, coverage, time_coverage_utc, longitude_convention, latitude_type, tri_method, tri_window_cells, horizon và files. Đường dẫn trong files phải tương đối trong thư mục manifest. Cấu hình horizon ghi method, observer_height_m, search_radius_m, azimuth_step_deg. Giai đoạn 1 chấp nhận nhãn DEMO; nhãn REAL bị chặn để tránh coi adapter file hiện tại là xử lý khoa học đã hoàn tất.

Khi triển khai adapter REAL phải mở rộng manifest có kiểm tra: WKT/PROJJSON đầy đủ và geotransform; bbox/polygon có CRS; NoData/mask; checksum và URL/phiên bản cho từng file; bán kính/hình dạng tham chiếu và epoch/frame; footprint và cách tổng hợp slope; nguồn/phương pháp góc apparent/airless; tọa độ/cao độ observer và cấu hình Horizons Sun/Earth; giới hạn thời gian; grid convergence/biến đổi frame. Giai đoạn 1 chỉ kiểm tra hiện diện của các chuỗi CRS/datum/frame, chưa xác minh nội dung khoa học của chúng.

`run_manifest.json` lưu manifest nguồn, nhãn, danh sách landing, mission, step, mốc/trọng số/ngưỡng, quy ước khoảng và số ứng viên/khả thi. Kết quả là DEMO xuyên suốt; các CSV đi cùng manifest, không dùng CSV rời để công bố là kết quả NASA.
