# Giai đoạn 3.1 — sửa lỗi kiểm toán và hoàn thiện công thức

Ngày thực hiện: 13/11/2026 (Asia/Saigon). Đây là sửa lỗi và kiểm tra bổ sung trên dự án có sẵn. Không khởi tạo lại kiến trúc, không sửa DEM/DEMO hay các kết quả P2/P3 cũ. Kết quả phân tích thời gian dưới đây là dữ liệu JPL Horizons thật xử lý qua chân trời **conditional** đã có; không phải xác nhận NASA hay xác nhận khả kiến liên tục.

## 1. Thay đổi mã

- `lunar_model/multiscale_horizon.py`: `classify_direction` từ chối tolerance NaN/Inf, radius/height không hữu hạn, radius không dương, observer âm, ground radius không hợp lệ, dãy bán kính thiếu/không tăng/vượt nửa chu vi. Ceiling cũng phải tạo bán kính mục tiêu dương và cao hơn observer. Nhánh không coverage hoặc maxima thiếu vẫn trả unknown; không còn so sánh `delta > NaN` rồi vô tình complete.
- `lunar_model/phase3.py`: criteria từ manifest được dựng thành `Criterion`, truyền nguyên bộ sang `evaluate_real`, và ghi lại trong manifest đầu ra. Nếu manifest thực sự không có criteria thì dùng default rõ ràng và ghi default đó. Assumption conditional lấy `azimuth_step_deg` đang chạy, không còn chuỗi 0,5° viết cứng. Pipeline xuất bảng phụ `solar_incidence.csv`, giữ nguyên năm CSV schema v1.
- `lunar_model/raster.py`: thêm `solar_incidence(sun_azimuth_deg, sun_elevation_deg, slope_deg, downslope_aspect_deg)`. Tất cả góc vào/ra độ, nội bộ radian. Dùng Sun unit-vector ENU và pháp tuyến lên; Aspect là phương vị **dốc xuống**, nên phương vị ngang pháp tuyến là Aspect+180°. Trả góc tới và signed cosine `dot(Sun,normal)`; clamp chỉ số cosine trong [-1,1] để chống sai số số thực. Không chuyển sang watt hay công suất.
- `tests/test_phase3.py`, `tests/test_model.py`: regression cho I01–I03, criteria manifest và phép tính tay incidence.
- `scripts/phase3_1_sensitivity.py`: tái tạo so sánh 60/30/15 phút ở offline mode từ cache Horizons, tính lại metrics và thứ hạng với cấu hình MCDA đổi.
- `docs/SRS.md`: phiên bản 0.4, bổ sung FR-11, công thức ENU incidence, đường dữ liệu, đồng bộ criteria và số kiểm thử mới.

## 2. Regression và kiểm thử

Chạy `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider` sau các thay đổi: **125 passed, 0 failed** (3,49 giây). Kiểm thử mục tiêu `tests/test_model.py tests/test_phase3.py`: **87 passed, 0 failed**.

Regression đã chạy gồm:

- I01: tolerance NaN và Inf; radius NaN/0; ground height Inf; observer âm; radii lặp; kết quả phải từ chối bằng `ValueError`.
- I02: fixture Phase 3 dùng trọng số `[1,0,0,0]`; điểm được ghi là 1,0 theo Sun ratio, criteria trả trong report khớp manifest. So sánh thật bên dưới cũng tính lại cùng tập nghiệm với ba bộ trọng số.
- I03: helper conditional sinh assumption `2.5 deg rays` khi cấu hình 2,5°, không ghi 0,5°.
- Incidence: thiên đỉnh/mặt phẳng 0°; mặt phẳng Sun EL=30° cho 60°; dốc xuống Nam, Sun Bắc cho 40°; Sun Nam cho 80°; phương diện quay lưng giữ cosine âm/góc >90°; NaN và EL ngoài miền bị từ chối.
- Các test strict unknown, conditional ceiling, NoData và bảo vệ đầu ra P3 cũ tiếp tục đạt trong bộ 125 bài.

Phép tính tay: Với beta=20°, aspect dốc xuống Nam 180°, pháp tuyến hướng lên nghiêng Bắc 20°. Sun Bắc/EL=30°: `cos(i)=sin(30°)cos(20°)+cos(30°)sin(20°)=cos(40°)`, nên `i=40°`. Sun Nam cùng EL: `cos(i)=sin(30°)cos(20°)-cos(30°)sin(20°)=cos(80°)`, nên `i=80°`. Với beta=0° và EL=30°, `cos(i)=sin(30°)` nên `i=60°`. Đây là fixture hình học và unit test, không phải phép đo incidence độc lập tại Mặt Trăng.

## 3. Độ nhạy lấy mẫu thời gian

Địa điểm cố định `SITE04_R1641_C86` (tọa độ/địa hình trong bảng `sites.csv` nhánh conditional), nhiệm vụ cố định `[2026-11-21T00:00Z, 2026-11-28T00:00Z)` = **168 giờ**. Giữ chân trời tại `conditional_ceiling_12000m`; Sun/Earth AZ/EL lấy Horizons cho cùng site, UTC và bước; 6 response được đọc lại từ cache trong lần tái tạo cuối (`all_horizons_cache_hits=true`).

| Bước | Số hàng ephemeris (có endpoint) | Khoảng được tích phân | Sun | Earth LOS | Tối liên tục dài nhất | Mất Earth LOS dài nhất | Chuyển trạng thái nội nhiệm vụ |
|---|---:|---:|---:|---:|---:|---:|---|
| 60 phút | 169 | 168 × 1 h | 100% | 100% | 0 h | 0 h | Sun 0; Earth 0 |
| 30 phút | 337 | 336 × 0,5 h | 100% | 100% | 0 h | 0 h | Sun 0; Earth 0 |
| 15 phút | 673 | 672 × 0,25 h | 100% | 100% | 0 h | 0 h | Sun 0; Earth 0 |

Không tính endpoint cuối vào thời lượng. Trong 3 lưới không quan sát thấy lần đổi trạng thái nào; điều này chỉ mô tả mẫu đã truy vấn. Ba tỷ lệ 100% **không chứng minh** tính liên tục giữa các thời điểm, không loại trừ chuyển trạng thái ngắn hơn 15 phút và đều phụ thuộc giả định ceiling 12 km cùng chân trời phân giải hữu hạn. Strict branch vẫn unknown và không được đổi nhãn. Horizons được gọi/cache riêng theo mỗi bước; bản chạy tái tạo cuối offline xác nhận dùng cache.

Artifact mới, không ghi đè kết quả giai đoạn trước:

- `data/processed/site04_phase3_1_final/time_sensitivity.csv`
- `data/processed/site04_phase3_1_final/state_transitions.json`
- `data/processed/site04_phase3_1_final/mcda_weight_sensitivity.json`
- `data/processed/site04_phase3_1_final/solar_incidence_real.csv` — 505 mẫu Sun AZ/EL Horizons thật cho C86 kết hợp slope/aspect LOLA dẫn xuất.

Bảng incidence NASA dẫn xuất có 505 thời điểm Horizons cho C86. Mẫu đầu `2026-11-12T00:00Z`: Sun AZ/EL = 281,0672°/1,6243°, slope=3,1314°, downslope aspect=182,3900°, incidence=87,9058°, signed cosine=0,0365421. Đây là phép chiếu hình học từ ephemeris/raster đã nạp, không phải ground truth độc lập; chuỗi 505 mẫu là phạm vi ephemeris cache hiện có, khác khoảng 7 ngày dùng trong bảng độ nhạy.

Tái tạo phân tích offline trong thư mục mới: `.\.venv\Scripts\python.exe scripts/phase3_1_sensitivity.py --output data/processed/site04_phase3_1_reproduction`. Script từ chối ghi đè thư mục đã có.

## 4. MCDA sau sửa I02

Trong 120 kịch bản đã có (8 site × 15 landing), giữ nguyên ngưỡng illustrative và lọc feasible trước xếp hạng. Tính lại từ `metrics.json` bằng `evaluate_candidates`:

| Criteria/trọng số Sun, Earth, slope, TRI | Feasible | Ba xếp hạng đầu |
|---|---:|---|
| Mặc định 0,35 / 0,35 / 0,20 / 0,10 | 19 | C86 21/11: 0,9673934413; C86 22/11: 0,9673934413; C86 23/11: 0,9653101080 |
| Sun-only 1 / 0 / 0 / 0 | 19 | C86 21/11: 1,0; C86 22/11: 1,0; C86 23/11: 1,0 |
| Terrain-only 0 / 0 / 0,5 / 0,5 | 19 | C86 19/11: 0,9152525254; C86 20/11: 0,9152525254; C86 21/11: 0,9152525254 |

So sánh chứng minh trọng số đổi làm điểm và thứ tự thời điểm thay đổi, trong khi feasibility vẫn 19 vì cấu hình ràng buộc không đổi. Đây là sensitivity theo tiêu chí, không phải khuyến nghị trọng số nhiệm vụ. Cấu hình mặc định hiện khớp hoàn toàn giữa criteria dùng chấm và manifest đã ghi; regression kiểm tra cấu hình khác.

## 5. Phân loại và bảo toàn

- Strict horizon không có chứng minh địa hình ngoài DEM vẫn unknown; scoring vẫn bị chặn nếu visibility unknown.
- Ceiling 12.000 m vẫn chỉ nằm trong `NASA_DERIVED_CONDITIONAL_MODEL`, tách khỏi strict, không được gọi là bound NASA đã chứng nhận.
- Không thay CSV schema v1, DEMO, raw NASA, artifact Phase 2 hay output Phase 3 hiện hữu. Độ nhạy lưu trong thư mục Phase 3.1 mới; Horizons cache được mở rộng với các request sampling mới.
- Không có tuyên bố NASA chứng nhận hay an toàn hạ cánh.

## 6. Hạn chế khoa học còn tồn tại

1. Horizon vẫn dùng DEM overview 80 m xa, các tia AZ rời rạc và nội suy; có thể bỏ qua đỉnh hẹp/nhỏ hơn pixel. Nhánh conditional còn phụ thuộc global ceiling 12 km không được chứng nhận; nhánh strict vì vậy vẫn chưa có metric/MCDA xác nhận vô điều kiện.
2. Thử độ nhạy thời gian mới kiểm tra một site, một tuần, một horizon conditional và các mẫu đều thấy visibility 100%. Chưa có chuyển trạng thái để định lượng sai lệch timestamp; chưa chứng minh hội tụ dưới 15 phút.
3. Sun là tâm thiên thể theo Horizons; chưa dùng đĩa Mặt Trời, limb darkening, che khuất một phần hay mô hình nguồn năng lượng.
4. Incidence là pháp tuyến địa hình raster tại site (slope/aspect đầu vào), chưa tích hợp slope/aspect biến thiên theo từng pixel footprint. Chưa có vector chứng minh độc lập SPICE/ENU và không phải kiểm chứng incidence NASA ground truth.
5. Earth LOS hình học không đồng nghĩa link budget, RF availability hay liên lạc thành công. MCDA weights/thresholds vẫn illustrative. Không có chứng nhận an toàn hạ cánh.
