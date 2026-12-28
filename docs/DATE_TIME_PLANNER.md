# Ngày giờ và ánh sáng — hướng dẫn tính và chạy

Chức năng mới nằm ở menu **Ngày giờ & ánh sáng**. Mặc định là **Ánh sáng trong ngày**; không yêu cầu chọn nhiệm vụ 7 ngày để biết một ngày cụ thể có nắng lúc nào.

## Cách dùng

1. Nhập ngày tháng năm, giờ/phút muốn kiểm tra và múi giờ Việt Nam (UTC+7) hoặc UTC.
2. Chọn bước khảo sát trong ngày: 60, 30 hoặc 15 phút. Giờ kiểm tra cụ thể được lấy đúng timestamp ngay cả khi không nằm trên lưới khảo sát ngày; không lấy mẫu đầu ngày hoặc giờ gần nhất thay thế.
3. Bấm **Xem ánh sáng**. Bảng hiển thị Sun/Earth LOS tại giờ chọn, góc cao Sun, tổng giờ nắng theo mẫu và địa hình của tám ứng viên Site04.
4. Chọn dòng vị trí để xem các khoảng có nắng và thanh thời gian 24 giờ. Có thể xuất JSON đầy đủ, gồm nguồn, hash, trạng thái và các mẫu.

Ngày lịch là 24 giờ theo múi giờ đã chọn, không phải một chu kỳ ngày/đêm Mặt Trăng. Ở cực Nam có thể có nắng suốt 24 giờ được khảo sát, hoặc không có mẫu nào thấy nắng. Một khoảng kéo tới cuối ngày chỉ là phạm vi khảo sát; không có nghĩa Mặt Trời lặn tại 00:00.

Tab phụ **Tìm lịch nhiệm vụ nhiều giờ** cho phép nhập thời lượng 1–336 giờ, so sánh vị trí tại giờ cố định hoặc tìm nhiều giờ bắt đầu trong khoảng tối đa 31 ngày. Tab này dùng criteria của manifest và ngưỡng người dùng chọn; không dùng ranking mẫu cố định của các trang cũ.

## Chạy cục bộ

Tại `E:\NASA`, mở terminal backend:

```powershell
.venv\Scripts\python.exe -m lunar_model.planner_server
```

Mặc định API ở `127.0.0.1:8000`. Yêu cầu thiếu mẫu chính xác sẽ gọi adapter JPL Horizons hiện có và cache vào **`data/cache/planner_horizons/`**, không ghi lại raw hoặc artifacts khoa học lịch sử. JPL có thể mất vài phút hoặc trả lỗi; hệ thống giữ lỗi, không tạo ephemeris giả.

Muốn chỉ dùng dữ liệu đã có:

```powershell
.venv\Scripts\python.exe -m lunar_model.planner_server --offline
```

Trong terminal frontend:

```powershell
cd E:\NASA\frontend
npm run dev
```

Vite proxy `/api/planner` sang port 8000. Khi host production/preview tĩnh cần cấu hình reverse proxy tương đương; đây là backend Python cục bộ, chưa được deploy bằng Sites. API mặc định bind loopback, không có authentication/production hosting trong phạm vi thay đổi này.

## API và dữ liệu

- `GET /api/planner/config`: site IDs, coverage/bước mẫu lưu sẵn, khả năng gọi mạng.
- `POST /api/planner/jobs`: validate và trả `202 {job_id}`; `422` input không hợp lệ, `409` nếu đã có job đang chạy. Body JSON giới hạn 8 KiB.
- `GET /api/planner/jobs/{job_id}`: queued/running/completed/failed; kết quả hoặc lỗi không có dữ liệu thay thế. Chỉ giữ tám job gần nhất trong bộ nhớ, mất khi restart; tải JSON để lưu kết quả.

Ví dụ phân tích ngày **21/11/2026, 07:00 giờ Việt Nam**:

```json
{
  "analysis_kind": "daylight",
  "day_start_utc": "2026-11-20T17:00:00Z",
  "selected_utc": "2026-11-21T00:00:00Z",
  "step_minutes": 60,
  "result_mode": "conditional"
}
```

`day_start_utc` là đầu ngày lịch trong múi giờ giao diện sau chuyển UTC; `selected_utc` phải nằm trong 24 giờ đó. Dữ liệu query theo phút, khoảng ứng dụng 1900–2100; khả năng cung cấp ephemeris thực tế còn phụ thuộc JPL/parser/frame được hỗ trợ. Được nhập ngày không đồng nghĩa ngày đó đã có validation khoa học.

Kết quả daily có `sites[].sun_visible_at_selected`, `earth_visible_at_selected`, `sun_hours_estimate`, `sun_windows`, `samples` và ephemeris đúng giờ. Null giữ nghĩa chưa xác định. `source_hashes`, provenance/cache keys và ephemeris hash dùng truy vết inputs. Một file hash đúng không phải chứng minh accuracy vật lý.

Đề xuất vị trí chỉ dựa trên: có Sun và Earth LOS tại giờ chọn, dốc ≤10°, TRI ≤8 m. Trong các vị trí đạt, ưu tiên tổng giờ nắng sampled của ngày, sau đó dốc thấp, TRI thấp và site ID. Đây là quy tắc minh họa có công bố, không phải chứng nhận mission hoặc MCDA mới được kiểm chứng.

## Giới hạn và kiểm chứng

- Dùng **V1 horizon hiện có**, không đưa prototype Arb vào runtime chính. `conditional` giữ giả định trần địa hình 12 km và sampled terrain 5/20/80 m; `strict` giữ unknown khi thiếu chứng cứ terrain coverage.
- Sun là tâm thiên thể. “Có nắng” là Sun center cao hơn horizon mô hình, chưa xét đầy đủ đĩa Sun, partial illumination, bề mặt từng pixel, energy hoặc RF.
- Tổng giờ và cửa sổ nắng dùng mẫu đầu khoảng `[t_i,t_i+step)`. Mốc chuyển trạng thái có brackets của các mẫu đổi dấu khi xác định được, nhưng **không có chứng minh không tồn tại event ngắn giữa mẫu**. Không gọi các mốc này là giờ mọc/lặn chính xác.
- Khi bất kỳ mẫu Sun của site là unknown, tổng giờ của site là null. Không biến unknown thành tối/0 giờ. Recommended-at-time chỉ dùng các site có điều kiện tại timestamp đã biết.
- Chưa thay các trang phân tích/so sánh cũ và các animation/display assumptions của chúng. Kết quả mới ở riêng menu này; không dùng giả lập 3D làm tham chiếu khoa học.
- API chạy một job một lúc; job không có cancel giữa các request Horizons. Network adapter timeout theo từng request. Không có tuyên bố OS hard resource enforcement cho Arb từ chức năng này.

Đã kiểm tra dữ liệu thật cached qua API: ngày 21/11/2026 giờ Việt Nam, chọn 07:00, bước 60 phút. Tám site trả về đầy đủ; C86 có 22 giờ nắng sampled (02:00 đến hết ngày), C386 và C91 có 24 giờ sampled. Theo quy tắc daily công bố, C386 đứng trước C91 rồi C86 tại giờ chọn. Đây khác bài toán MCDA 7 ngày và vẫn là kết quả conditional, không phải independent ground truth.

Kiểm tra API strict cùng ngày: tổng giờ Sun null ở cả tám site, không đề xuất site. Ngày ngoài dữ liệu trong offline mode thất bại rõ, không tạo kết quả. Frontend dev server trả HTTP 200; build TypeScript/Vite thành công. Chưa kiểm tra giao diện bằng trình duyệt tự động trong môi trường này.

Kiểm thử tái lập, không mạng:

```powershell
.venv\Scripts\python.exe -m pytest tests/test_planning.py -q -p no:cacheprovider --basetemp=.pytest_tmp_planner_check
.venv\Scripts\python.exe -m pytest tests horizon_v2/test_engine.py -q -p no:cacheprovider --basetemp=.pytest_tmp_planner_all
```

Kết quả kiểm tra cuối: **215 passed** (regression V1 + binary64 + 20 bài planner). Fixtures mới kiểm tra ngày/giờ khác nhau cho kết quả khác, missing timestamp, unknown, đêm, full-day Sun, khoảng nhiệm vụ nửa mở, ngưỡng/trọng số, request limits, ngày mới/phút ngoài lưới qua mock JPL và HTTP job failure. Tests này xác minh phần mềm theo mô hình, không định lượng physical accuracy mới. Đối chiếu lại 27 protected-artifact hashes và các file Phase 3 trong snapshot audit: không phát hiện thay đổi.
