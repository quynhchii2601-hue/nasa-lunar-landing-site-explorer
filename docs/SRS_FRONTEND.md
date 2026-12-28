# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)
# FRONTEND — LUNAR LANDING SITE EXPLORER

**Phiên bản:** 1.0  
**Loại tài liệu:** Software Requirements Specification — Frontend  
**Dự án:** Lunar Landing Site Explorer  
**Phạm vi:** Giao diện web 2D/3D và trực quan hóa dữ liệu  
**Backend hiện tại:** Python Lunar Model — Phase 3.1  
**Trạng thái:** Đặc tả thiết kế, chưa triển khai frontend

---

# 1. GIỚI THIỆU

## 1.1. Mục đích

Tài liệu này mô tả các yêu cầu về giao diện và trải nghiệm người dùng cho ứng dụng Lunar Landing Site Explorer.

Ứng dụng cho phép người dùng:

- Quan sát địa hình vùng cực Nam Mặt Trăng trong không gian 3D.
- Quan sát hướng Mặt Trời và Trái Đất tại một địa điểm theo thời gian.
- Tìm hiểu các địa điểm ứng viên hạ cánh.
- Phân tích ánh sáng, khả năng liên lạc và điều kiện địa hình.
- So sánh các địa điểm và ngày bắt đầu nhiệm vụ.
- Sử dụng kết quả MCDA để hỗ trợ lựa chọn phương án.
- Kiểm tra nguồn dữ liệu, công thức và giới hạn của mô hình.

Ứng dụng hướng đến giao diện trực quan, dễ sử dụng, phù hợp cho trình diễn trong cuộc thi khoa học và công nghệ.

## 1.2. Nguyên tắc thiết kế

Frontend tuân theo năm nguyên tắc:

**Trực quan:** Ưu tiên bản đồ và mô hình 3D thay vì các bảng số liệu dài.

**Đơn giản:** Mỗi trang chỉ trình bày thông tin cần thiết cho nhiệm vụ của trang đó.

**Có tính tương tác:** Người dùng được xoay mô hình, chọn địa điểm, thay đổi ngày, bật/tắt lớp dữ liệu và xem kết quả tương ứng.

**Chính xác:** Số liệu khoa học phải lấy từ pipeline hiện có, không tự tạo dữ liệu giả để thay thế.

**Minh bạch:** Kết quả có điều kiện phải được phân biệt với dữ liệu NASA gốc và trạng thái chưa xác định.

## 1.3. Giới hạn phạm vi

Frontend là lớp giao diện của hệ thống.

Frontend không tự xây dựng lại các thuật toán:

- Slope, Aspect, TRI.
- Horizon Profile.
- Sun/Earth AZ–EL.
- Visibility.
- Solar Incidence.
- Metrics.
- MCDA.
- Optimization.

Các phép tính này được thực hiện bởi backend Python hiện có.

Frontend có thể thực hiện các phép xử lý phục vụ hiển thị như thay đổi tỷ lệ, lọc bảng, dựng mesh, chuyển màu và điều khiển camera.

---

# 2. KIẾN TRÚC FRONTEND

## 2.1. Công nghệ đề xuất

| Thành phần | Công nghệ |
|---|---|
| Ngôn ngữ | Python |
| Framework frontend ban đầu | Streamlit |
| Đồ thị | Plotly |
| Bản đồ raster | Rasterio + Plotly |
| Mô hình địa hình 3D | Plotly Surface hoặc thư viện WebGL phù hợp |
| Bảng dữ liệu | Pandas + Streamlit |
| Đọc kết quả | CSV, JSON, GeoTIFF |
| Tích hợp backend | Import module Python hiện có |

Có thể sử dụng thành phần giao diện tùy chỉnh nếu Streamlit mặc định không đáp ứng yêu cầu về bố cục hoặc khả năng điều khiển 3D.

Việc thay đổi framework phải giữ nguyên Data Contract và các chức năng khoa học.

## 2.2. Cấu trúc giao diện

Ứng dụng gồm sáu trang:

1. Trang chủ.
2. Bản đồ 2D.
3. Địa hình 3D.
4. Phân tích thời gian.
5. So sánh & MCDA.
6. Dữ liệu & Nguồn.

Mỗi trang có nhiệm vụ riêng nhưng dùng chung trạng thái ứng dụng.

## 2.3. Trạng thái dùng chung

Ứng dụng quản lý các giá trị:

- `selected_site_id`: địa điểm đang chọn.
- `landing_time_utc`: thời điểm bắt đầu nhiệm vụ.
- `mission_duration_hours`: thời lượng nhiệm vụ.
- `time_step_minutes`: bước lấy mẫu.
- `selected_scenario`: kịch bản đang được phân tích.
- `criteria`: bộ tiêu chí và trọng số MCDA.
- `constraints`: các ngưỡng ràng buộc.
- `result_class`: loại kết quả.
- `selected_terrain_layer`: lớp dữ liệu đang hiển thị.
- `selected_visualization_time`: thời điểm đang quan sát trên mô hình 3D.

Khi người dùng đổi địa điểm ở một trang, các trang khác phải đồng bộ lựa chọn đó.

Việc thay đổi một tham số không được tự động gán kết quả của kịch bản khác cho tham số mới.

---

# 3. THIẾT KẾ GIAO DIỆN TỔNG THỂ

## 3.1. Phong cách thiết kế

Phong cách chính: **Dark Space / Scientific Explorer**.

Màu sắc chủ đạo:

| Vai trò | Màu gợi ý |
|---|---|
| Nền chính | Xanh đen `#07111F` |
| Panel | Xanh navy `#111F33` |
| Màu tương tác | Xanh dương `#267DFF` |
| Địa điểm đang chọn | Xanh lá `#39E77B` |
| Cảnh báo | Vàng `#FFBF47` |
| Lỗi | Đỏ `#F05A63` |
| Chữ chính | Trắng `#F4F7FB` |
| Chữ phụ | Xám xanh `#A9B8CD` |

Các màu trên phục vụ thiết kế UI. Thang màu độ cao địa hình được xác định riêng và phải kèm chú giải.

## 3.2. Bố cục chung

Giao diện desktop gồm:

**Header cố định:** Tên ứng dụng, biểu tượng, trạng thái dữ liệu.

**Navigation:** Thanh điều hướng sáu trang.

**Sidebar:** Thanh thiết lập, chỉ xuất hiện khi trang cần cấu hình.

**Main View:** Khu vực nội dung chính chiếm phần lớn diện tích.

**Quick Summary:** Khu vực chỉ số tóm tắt khi cần.

**Scientific Notice:** Nhãn dữ liệu và giới hạn khoa học.

Không bắt buộc tất cả các trang phải có sidebar hoặc thanh chỉ số dưới cùng.

## 3.3. Điều hướng

Thanh điều hướng gồm:

`Trang chủ | Bản đồ 2D | Địa hình 3D | Phân tích thời gian | So sánh & MCDA | Dữ liệu & Nguồn`

Trang hiện tại được đánh dấu bằng màu xanh dương.

Chuyển trang không làm mất địa điểm, thời gian và cấu hình đang chọn.

---

# 4. TRANG 1 — TRANG CHỦ

**Mã:** `HOME`  
**Mức ưu tiên:** P0 — Bắt buộc

## 4.1. Mục tiêu

Trang chủ là không gian khám phá trực quan.

Người dùng phải nhìn thấy ngay địa hình cực Nam Mặt Trăng, điểm ứng viên, Mặt Trời và Trái Đất.

Không sử dụng trang chủ làm dashboard số liệu dày đặc.

## 4.2. Bố cục

Trang chủ gồm ba khu vực:

### A. Cảnh Mặt Trăng 3D

Chiếm khoảng 75–85% chiều rộng nội dung chính khi sidebar mở.

Yêu cầu:

- Hiển thị địa hình 3D từ DEM thật.
- Địa hình chiếm phần lớn không gian hình ảnh.
- Nhìn rõ núi, thung lũng, miệng hố và thay đổi cao độ theo dữ liệu.
- Có điểm đánh dấu ứng viên đang chọn.
- Có hình biểu diễn Mặt Trời và Trái Đất.
- Cho phép xoay, zoom, kéo và đặt lại góc nhìn.
- Có chế độ toàn màn hình.
- Có thể bật/tắt nhãn để không che địa hình.

Mặt Trời và Trái Đất được hiển thị theo hướng thiên văn từ dữ liệu Horizons khi chế độ khoa học được kích hoạt.

Kích thước biểu tượng Mặt Trời và Trái Đất có thể được phóng đại để dễ nhìn, nhưng phải có chú thích **“Biểu tượng không theo tỷ lệ kích thước thực”**.

Không được đặt Mặt Trời hoặc Trái Đất ở hướng tùy ý rồi trình bày như vị trí thiên văn chính xác.

### B. Thanh thiết lập nhanh

Đặt bên trái, có thể thu gọn.

Các trường:

- Chọn địa điểm.
- Chọn ngày bắt đầu nhiệm vụ (UTC).
- Chọn thời lượng nhiệm vụ.
- Chọn bước thời gian: 60, 30 hoặc 15 phút.
- Nút **Phân tích địa điểm**.

Các giá trị mặc định sử dụng cấu hình hợp lệ đã có trong Phase 3.1.

Nếu người dùng chọn thời gian chưa được tính, hệ thống cần truy vấn lại backend hoặc thông báo rằng chưa có kết quả.

### C. Thanh thông tin nhanh

Đặt phía dưới cảnh 3D.

Chỉ hiển thị tối đa năm chỉ số:

- Địa điểm đang chọn.
- Tỷ lệ chiếu sáng.
- Tỷ lệ Earth LOS.
- Slope max.
- Điểm MCDA hoặc trạng thái chưa xác định.

Mỗi chỉ số có nhãn ngắn, giá trị lớn và đơn vị rõ ràng.

Nếu một đại lượng chưa xác định, hiển thị `Chưa xác định` thay vì `0`.

## 4.3. Tương tác

**FR-HOME-01:** Người dùng có thể xoay địa hình bằng chuột.

**FR-HOME-02:** Người dùng có thể phóng to, thu nhỏ.

**FR-HOME-03:** Người dùng có thể chọn ứng viên trực tiếp trên địa hình.

**FR-HOME-04:** Khi chọn ứng viên, bảng thông tin cập nhật.

**FR-HOME-05:** Khi đổi thời gian, hướng Mặt Trời/Trái Đất phải dùng dữ liệu của thời điểm tương ứng.

**FR-HOME-06:** Thanh thiết lập có thể thu gọn.

**FR-HOME-07:** Có nút chuyển sang trang phân tích chi tiết của địa điểm đang chọn.

**FR-HOME-08:** Kết quả có điều kiện được đánh dấu bằng nhãn cảnh báo ngắn.

## 4.4. Quy tắc khoa học

Cảnh 3D có thể sử dụng ánh sáng dựng hình để giúp nhận biết địa hình.

Nếu ánh sáng dựng hình không phải bóng đổ tính từ mô hình, phải gọi là **chế độ hiển thị minh họa**, không gọi là mô phỏng chiếu sáng thực.

Đối với kết quả chiếu sáng và Earth LOS có điều kiện, giao diện phải giữ thông tin về giả định trần địa hình 12.000 m.

---

# 5. TRANG 2 — BẢN ĐỒ 2D

**Mã:** `MAP_2D`  
**Mức ưu tiên:** P0

## 5.1. Mục tiêu

Giúp người dùng quan sát vị trí các ứng viên trên bản đồ cực Nam Mặt Trăng.

## 5.2. Bố cục

**Bên trái:** Bảng chọn lớp bản đồ.

**Trung tâm:** Bản đồ địa hình 2D chiếm khoảng 65–75% nội dung.

**Bên phải:** Thẻ thông tin địa điểm đang chọn.

## 5.3. Lớp dữ liệu

Người dùng có thể lựa chọn:

- LROC — ảnh bề mặt.
- LOLA DEM — bản đồ độ cao.
- Slope — bản đồ độ dốc.
- TRI — bản đồ độ gồ ghề.
- Điểm ứng viên.
- Vùng footprint ứng viên, nếu có dữ liệu hình học phù hợp.

Hỗ trợ bật/tắt lớp và thay đổi độ trong suốt đối với lớp phủ.

Tất cả dữ liệu phải được căn chỉnh theo hệ tọa độ phù hợp trước khi hiển thị.

## 5.4. Chức năng

**FR-MAP-01:** Phóng to, thu nhỏ và kéo bản đồ.

**FR-MAP-02:** Chọn địa điểm bằng marker.

**FR-MAP-03:** Hiển thị tọa độ vĩ độ/kinh độ của marker.

**FR-MAP-04:** Bật/tắt lớp raster.

**FR-MAP-05:** Hiển thị chú giải màu và đơn vị.

**FR-MAP-06:** Có nút **Xem địa hình 3D** tại địa điểm đang chọn.

**FR-MAP-07:** Không vẽ dữ liệu ngoài phạm vi raster như thể đó là dữ liệu hợp lệ.

**FR-MAP-08:** Phân biệt điểm đang chọn, các ứng viên khác và điểm bị loại nếu có trạng thái tương ứng.

## 5.5. Thông tin địa điểm

Thẻ bên phải gồm:

- ID địa điểm.
- Tọa độ.
- Cao độ tại vị trí, nếu có.
- Slope max trong footprint.
- Riley TRI.
- Chiếu sáng và Earth LOS của kịch bản đang chọn, nếu đủ dữ liệu.

---

# 6. TRANG 3 — ĐỊA HÌNH 3D

**Mã:** `TERRAIN_3D`  
**Mức ưu tiên:** P0

## 6.1. Mục tiêu

Cho phép người dùng khám phá trực tiếp địa hình quanh các điểm ứng viên.

Khác trang chủ, trang này tập trung vào công cụ quan sát địa hình chi tiết.

## 6.2. Các thành phần

**Khung 3D chính:**

- Mesh từ LOLA DEM.
- Chế độ tô màu theo cao độ.
- Tùy chọn lớp phủ LROC.
- Marker ứng viên.
- Thanh tỷ lệ cao độ.

**Thanh điều khiển:**

- Xoay.
- Zoom.
- Pan.
- Reset Camera.
- Toàn màn hình.
- Bật/tắt lớp phủ.
- Hiện/ẩn marker.
- Chọn thời điểm quan sát.

**Thông tin nhanh:**

- Cao độ.
- Slope.
- TRI.
- Solar Incidence.
- Trạng thái Sun/Earth LOS.

## 6.3. Chức năng

**FR-3D-01:** Có thể quan sát địa hình từ nhiều góc.

**FR-3D-02:** Camera di chuyển mượt và không bị khóa ở góc nhìn mặc định.

**FR-3D-03:** Được phép giảm độ phân giải mesh để tăng hiệu năng, không làm thay đổi dữ liệu tính toán gốc.

**FR-3D-04:** Khi thay đổi địa điểm, camera chuyển đến khu vực tương ứng.

**FR-3D-05:** Có thể bật/tắt marker ứng viên.

**FR-3D-06:** Có thể hiển thị hướng Mặt Trời và Trái Đất tại thời điểm chọn.

**FR-3D-07:** Có nút quay về góc nhìn mặc định.

**FR-3D-08:** Nếu có vertical exaggeration, phải hiển thị hệ số phóng đại độ cao.

## 6.4. Quy tắc hiển thị

Không tự tạo núi, miệng hố hoặc vật cản giả trong lớp địa hình được gắn nhãn dữ liệu NASA.

LROC phải được đăng ký tọa độ trước khi phủ lên DEM.

Nếu tạo bóng đổ động theo Mặt Trời, thuật toán bóng đổ cần sử dụng địa hình và hướng Mặt Trời nhất quán. Không mặc định bóng đổ từ công cụ dựng hình tương đương kết quả Horizon Profile khoa học.

---

# 7. TRANG 4 — PHÂN TÍCH THỜI GIAN

**Mã:** `TIME_ANALYSIS`  
**Mức ưu tiên:** P0

## 7.1. Mục tiêu

Giúp người dùng hiểu sự thay đổi ánh sáng và liên lạc theo thời gian.

## 7.2. Bộ chọn

- Địa điểm.
- Ngày giờ bắt đầu.
- Thời lượng nhiệm vụ.
- Bước thời gian.
- Loại kết quả strict/conditional nếu có dữ liệu.

## 7.3. Biểu đồ

### Biểu đồ 1 — Mặt Trời

Hiển thị Sun Elevation theo UTC và góc đường chân trời theo hướng Mặt Trời.

### Biểu đồ 2 — Trái Đất

Hiển thị Earth Elevation theo UTC và góc đường chân trời theo hướng Trái Đất.

### Biểu đồ 3 — Trạng thái khả kiến

Sử dụng timeline cho:

- Sun visibility.
- Earth LOS.
- Khả kiến đồng thời.
- Trạng thái unknown.

Trạng thái unknown phải có màu/ký hiệu riêng, không đồng nhất với mất ánh sáng hoặc mất liên lạc.

### Biểu đồ 4 — Solar Incidence

Hiển thị góc tới ánh sáng hoặc signed cosine tại địa điểm theo thời gian.

Góc tới không được trình bày như trực tiếp tương đương công suất điện.

## 7.4. Chỉ số tổng hợp

- Sun Ratio (%).
- Earth LOS Ratio (%).
- Both Ratio (%).
- Maximum Dark Duration (giờ).
- Maximum Communication Gap (giờ).
- Mission Duration (giờ).

## 7.5. Chức năng

**FR-TIME-01:** Chọn một khoảng thời gian và xem biểu đồ tương ứng.

**FR-TIME-02:** Hover vào điểm dữ liệu để xem UTC và giá trị chính xác.

**FR-TIME-03:** Đồng bộ thời điểm được chọn với mô hình 3D.

**FR-TIME-04:** Hiển thị phân biệt Sun/Earth và Horizon.

**FR-TIME-05:** Xuất dữ liệu bảng CSV của kịch bản đang xem.

**FR-TIME-06:** Khi không đủ dữ liệu, hiển thị lý do và trạng thái unknown.

**FR-TIME-07:** Khi thay bước thời gian, sử dụng chuỗi ephemeris/visibility tương ứng, không nội suy nhãn 100% một cách tùy ý.

## 7.6. Cảnh báo

Các kết quả 100% theo bước lấy mẫu 60/30/15 phút không được diễn giải là chứng minh khả kiến liên tục tuyệt đối.

---

# 8. TRANG 5 — SO SÁNH & MCDA

**Mã:** `COMPARE_MCDA`  
**Mức ưu tiên:** P0

## 8.1. Mục tiêu

Giúp người dùng so sánh các ứng viên và kịch bản dựa trên nhiều tiêu chí.

## 8.2. Cấu hình

Người dùng được chọn:

- Tỷ lệ chiếu sáng tối thiểu.
- Tỷ lệ Earth LOS tối thiểu.
- Độ dốc tối đa.
- TRI tối đa.
- Thời gian tối liên tục tối đa.
- Thời gian mất liên lạc tối đa.

## 8.3. Bộ trọng số

Cung cấp:

**Mặc định:**

- Sun: 0,35.
- Earth LOS: 0,35.
- Slope: 0,20.
- TRI: 0,10.

Các cấu hình khác:

- Ưu tiên địa hình.
- Ưu tiên ánh sáng.
- Tùy chỉnh trọng số.

Trọng số tùy chỉnh phải được backend kiểm tra và tổng bằng 1 theo chính sách hiện có.

Không dùng các giá trị trọng số trong hình ảnh mockup như dữ liệu cấu hình thực.

## 8.4. Bảng xếp hạng

Các cột:

- Xếp hạng.
- Địa điểm.
- Ngày bắt đầu.
- Sun Ratio.
- Earth LOS Ratio.
- Slope max.
- TRI.
- MCDA Score.
- Trạng thái ràng buộc.

Bảng hỗ trợ sắp xếp, lọc và chọn hàng.

## 8.5. Biểu đồ

Hiển thị thành phần điểm MCDA theo các tiêu chí.

Giúp người dùng nhận biết một phương án được xếp hạng cao do yếu tố nào.

## 8.6. Chức năng

**FR-MCDA-01:** Thay đổi trọng số và tính lại ranking.

**FR-MCDA-02:** Thay đổi ngưỡng và lọc lại các kịch bản.

**FR-MCDA-03:** Hiển thị nguyên nhân loại kịch bản.

**FR-MCDA-04:** Phân biệt kịch bản đạt ràng buộc và kịch bản bị loại.

**FR-MCDA-05:** So sánh hai hoặc nhiều địa điểm.

**FR-MCDA-06:** Có thể chọn kịch bản để xem lại trên bản đồ hoặc 3D.

**FR-MCDA-07:** Hỗ trợ xuất kết quả CSV.

**FR-MCDA-08:** Khi không còn kịch bản khả thi, hiển thị thông báo rõ ràng; không tự nới lỏng ngưỡng.

**FR-MCDA-09:** Mọi điểm MCDA phải được tính theo đúng criteria đã chọn và ghi nhận.

## 8.7. Cảnh báo

Điểm MCDA là công cụ hỗ trợ đánh giá trong tập ứng viên và ngày đã khảo sát.

Điểm cao nhất không đồng nghĩa địa điểm chắc chắn an toàn hoặc tối ưu toàn cục.

---

# 9. TRANG 6 — DỮ LIỆU & NGUỒN

**Mã:** `DATA_SOURCES`  
**Mức ưu tiên:** P1

## 9.1. Mục tiêu

Giúp người dùng hiểu xuất xứ, các bước xử lý và độ tin cậy của kết quả.

## 9.2. Nguồn dữ liệu

Hiển thị:

- LOLA DEM Site04 5 m/pixel.
- LOLA Slope.
- LROC WAC South Pole Mosaic.
- LOLA/PGDA DEM diện rộng.
- JPL Horizons.

Mỗi nguồn có:

- Tên.
- Đơn vị cung cấp.
- Mô tả ngắn.
- Độ phân giải hoặc loại dữ liệu.
- Liên kết nguồn chính thức.
- Trạng thái đã nạp/chưa nạp theo hệ thống.

## 9.3. Sơ đồ pipeline

Hiển thị:

NASA/JPL Data → GIS Processing → Astronomy → Horizon & Visibility → Mission Metrics → Constraints & MCDA → Ranking.

## 9.4. Danh sách sản phẩm

Các đầu ra như:

- Raster Slope, Aspect, TRI.
- Horizon Profile.
- Ephemeris.
- Visibility.
- Solar Incidence.
- Scenarios.
- Ranking.
- Metadata, manifest và báo cáo kiểm thử.

Danh sách phải được đọc từ artifact thực tế hoặc cấu hình đầu ra hợp lệ.

Không hiển thị file không tồn tại với trạng thái “sẵn sàng”.

## 9.5. Mức độ tin cậy

Frontend phải phân biệt các nhóm:

**NASA_SOURCE:** Dữ liệu gốc có provenance từ NASA/JPL.

**NASA_DERIVED:** Kết quả xử lý từ dữ liệu NASA/JPL.

**CONDITIONAL:** Kết quả phụ thuộc giả định mô hình.

**STRICT_UNKNOWN:** Chưa đủ dữ liệu để đưa ra kết luận.

**SYNTHETIC_DEMO:** Dữ liệu minh họa/kiểm thử.

Đây là các nhãn giao diện về ý nghĩa. Khi đọc dữ liệu, phải ánh xạ từ `result_class`, `assumptions` và các trường trạng thái thực trong Data Contract; không giả định các nhãn trên là giá trị enum backend đã tồn tại.

---

# 10. YÊU CẦU CHỨC NĂNG CHUNG

| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-G01 | Điều hướng qua sáu trang | P0 |
| FR-G02 | Đồng bộ địa điểm đang chọn | P0 |
| FR-G03 | Đồng bộ ngày bắt đầu nhiệm vụ | P0 |
| FR-G04 | Đọc dữ liệu từ pipeline hiện có | P0 |
| FR-G05 | Phân biệt dữ liệu thật và DEMO | P0 |
| FR-G06 | Hiển thị trạng thái unknown đúng nghĩa | P0 |
| FR-G07 | Cảnh báo kết quả conditional | P0 |
| FR-G08 | Giữ trạng thái khi chuyển trang | P0 |
| FR-G09 | Thông báo lỗi dữ liệu dễ hiểu | P0 |
| FR-G10 | Có trạng thái đang tải/tính toán | P1 |
| FR-G11 | Hỗ trợ xuất dữ liệu CSV | P1 |
| FR-G12 | Có chế độ toàn màn hình cho 3D | P1 |
| FR-G13 | Hỗ trợ responsive ở các kích thước màn hình phổ biến | P1 |

---

# 11. YÊU CẦU PHI CHỨC NĂNG

## 11.1. Hiệu năng

**NFR-01:** Giao diện phải phản hồi được khi dùng trên máy tính trình diễn thông thường.

**NFR-02:** Không tải toàn bộ DEM diện rộng vào RAM chỉ để hiển thị.

**NFR-03:** Mesh 3D dùng dữ liệu được giảm mẫu hoặc LOD phù hợp, giữ riêng raster dùng để tính toán.

**NFR-04:** Các dữ liệu không thay đổi nên được cache.

**NFR-05:** Không thực hiện lại pipeline khoa học khi người dùng chỉ xoay camera, kéo bản đồ hoặc bật/tắt layer.

**NFR-06:** Có thông báo tiến độ khi tác vụ phân tích mất thời gian.

## 11.2. Khả năng sử dụng

**NFR-07:** Các thành phần quan trọng có nhãn tiếng Việt dễ hiểu.

**NFR-08:** Chỉ số và biểu đồ phải ghi đơn vị rõ ràng.

**NFR-09:** Có tooltip giải thích những thuật ngữ như TRI, Earth LOS, MCDA.

**NFR-10:** Trang chủ không hiển thị bảng dữ liệu dài.

**NFR-11:** Sidebar có thể thu gọn để tăng diện tích bản đồ.

## 11.3. Khả năng trình diễn

**NFR-12:** Ứng dụng phải chạy được trong điều kiện không có Internet với những artifact đã cache, ngoại trừ truy vấn mới cần mạng.

**NFR-13:** Khi không có Internet, không được âm thầm sinh dữ liệu giả.

**NFR-14:** Có cấu hình khởi động một kịch bản mẫu đã tính sẵn để trình diễn.

**NFR-15:** Trạng thái offline và dữ liệu đã cache phải được hiển thị rõ.

## 11.4. Độ tin cậy

**NFR-16:** Không sửa các file raster gốc khi hiển thị.

**NFR-17:** Không ghi đè artifact DEMO, Phase 2 và Phase 3.

**NFR-18:** Các dữ liệu thiếu hoặc không xác định không được chuyển thành giá trị 0.

**NFR-19:** Không công bố kết quả conditional là kết quả được NASA chứng nhận.

**NFR-20:** Kết quả hiển thị phải truy vết được đến file đầu ra và cấu hình phân tích tương ứng.

---

# 12. KẾT NỐI FRONTEND — BACKEND

## 12.1. Nguyên tắc

Frontend sử dụng trực tiếp các module của dự án hiện có.

Không tạo bản sao công thức ở frontend.

## 12.2. Dữ liệu đầu vào cho frontend

Các nguồn đầu vào chính gồm:

- `data/raw/lola/`
- `data/raw/lroc/`
- `data/processed/site04_phase3/`
- `data/processed/site04_phase3_1_final/`
- Các manifest và artifact mới được pipeline sinh ra.

Dữ liệu phải được nạp thông qua lớp adapter để không phụ thuộc cứng vào tên của từng file CSV.

## 12.3. Giao tiếp logic

Frontend cần các chức năng hoặc interface tương đương:

- `get_available_sites()`
- `get_available_scenarios()`
- `get_terrain_layer(layer_name, extent)`
- `get_ephemeris(site_id, time_range, step)`
- `get_visibility(site_id, time_range, step)`
- `get_incidence(site_id, time_range)`
- `get_mission_metrics(scenario_id)`
- `evaluate_scenarios(criteria, constraints)`
- `get_ranking(criteria, constraints)`
- `get_result_provenance(result_id)`

Đây là các interface **đề xuất**, không phải các hàm được khẳng định đã có trong backend. Khi triển khai, Codex phải kiểm tra module hiện tại và tạo adapter mỏng nếu cần.

## 12.4. Phân biệt tính toán và hiển thị

Thay đổi camera, lớp phủ, kích thước chữ, màu và zoom chỉ cập nhật giao diện.

Thay đổi trọng số MCDA cần tính lại điểm và thứ hạng.

Thay đổi constraint cần đánh giá lại tính khả thi.

Thay đổi địa điểm, thời gian hoặc bước lấy mẫu cần lấy đúng chuỗi dữ liệu tương ứng hoặc chạy lại pipeline hợp lệ.

---

# 13. TIÊU CHÍ NGHIỆM THU FRONTEND

| ID | Tiêu chí | Điều kiện đạt |
|---|---|---|
| AC-01 | Trang chủ 3D | Hiển thị được địa hình từ LOLA DEM và marker ứng viên |
| AC-02 | Điều khiển 3D | Xoay, zoom, pan và reset hoạt động |
| AC-03 | Sun/Earth | Hướng hiển thị theo dữ liệu Horizons tại thời gian chọn |
| AC-04 | Bản đồ 2D | Hiển thị đúng các lớp dữ liệu đã căn chỉnh |
| AC-05 | Chọn địa điểm | Đồng bộ được giữa các trang |
| AC-06 | Phân tích thời gian | Biểu đồ đọc dữ liệu thực từ pipeline |
| AC-07 | MCDA | Thay trọng số dẫn đến kết quả tính lại đúng |
| AC-08 | Constraints | Kịch bản bị loại được hiển thị đúng lý do |
| AC-09 | Conditional | Giả định trần địa hình 12 km được thể hiện rõ |
| AC-10 | Strict unknown | Không chuyển unknown thành giá trị xác định |
| AC-11 | Provenance | Có thể truy nguồn dữ liệu của kết quả |
| AC-12 | Offline | Đọc được các kết quả đã cache |
| AC-13 | Kiểm thử | Backend hiện có tiếp tục vượt qua toàn bộ bài kiểm thử |
| AC-14 | Dữ liệu | DEMO và kết quả NASA không bị trộn lẫn |

---

# 14. KẾ HOẠCH PHÁT TRIỂN FRONTEND

## Phase 4A — Nền tảng giao diện

- Tạo cấu trúc ứng dụng.
- Tạo navigation sáu trang.
- Thiết kế màu sắc và các component dùng chung.
- Tạo adapter đọc artifact.
- Quản lý state đồng bộ.

**Kết quả:** Ứng dụng khởi động và chuyển trang được, đọc dữ liệu có thật.

## Phase 4B — Trang chủ 3D và địa hình

- Dựng cảnh địa hình 3D.
- Hiển thị các ứng viên.
- Hiển thị Sun/Earth theo dữ liệu Horizons.
- Tạo thanh thiết lập nhanh.
- Tạo thông tin tóm tắt.
- Hoàn thiện bản đồ 2D và trang 3D chi tiết.

**Kết quả:** Ứng dụng có cảnh 3D trực quan và tương tác được.

## Phase 4C — Phân tích và MCDA

- Biểu đồ thời gian.
- Timeline visibility.
- Incidence.
- Mission metrics.
- Bảng so sánh và xếp hạng.
- Thay đổi trọng số và constraints.

**Kết quả:** Người dùng có thể khám phá và so sánh các kịch bản.

## Phase 4D — Kiểm chứng và trình diễn

- Trang dữ liệu và nguồn.
- Cảnh báo khoa học.
- Tối ưu hiệu năng.
- Kiểm thử frontend/backend.
- Kiểm thử offline.
- Hoàn thiện trải nghiệm trình diễn.

**Kết quả:** Ứng dụng đủ ổn định để dùng làm sản phẩm trình diễn cuộc thi.

---

# 15. CÁC YÊU CẦU BẮT BUỘC KHI CODEX TRIỂN KHAI

1. Tiếp tục dự án tại `E:\NASA`, không khởi tạo lại.
2. Đọc `docs/SRS.md` và các báo cáo validation hiện có.
3. Không thay thế mô hình khoa học bằng các phép tính đơn giản hóa.
4. Không ghi đè dữ liệu NASA và artifact lịch sử.
5. Không sử dụng dữ liệu mock trong giao diện sản phẩm mà không có nhãn DEMO.
6. Phân biệt dữ liệu NASA gốc, NASA-derived, conditional và strict unknown.
7. Không dùng hình minh họa để giả làm địa hình DEM đo đạc.
8. Không dùng hình minh họa Mặt Trời/Trái Đất như hướng thiên văn chính xác nếu chưa có tọa độ Horizons.
9. Mỗi giai đoạn phải được kiểm thử độc lập trước khi tiếp tục.
10. Ưu tiên giao diện đẹp, dễ hiểu nhưng không đánh đổi tính đúng đắn khoa học.

---

# 16. KẾT LUẬN

Frontend Lunar Landing Site Explorer được thiết kế như một ứng dụng khám phá địa hình và hỗ trợ phân tích địa điểm hạ cánh tại cực Nam Mặt Trăng.

**Trang chủ lấy mô hình địa hình 3D làm trung tâm**, có Mặt Trời, Trái Đất, điểm ứng viên, thanh thiết lập ngắn và một số chỉ số quan trọng.

Năm trang còn lại đảm nhiệm các chức năng chuyên sâu: bản đồ 2D, địa hình 3D, phân tích thời gian, MCDA và nguồn dữ liệu.

Frontend đóng vai trò trực quan hóa và tương tác với pipeline NASA/JPL đã xây dựng, không thay thế quá trình tính toán khoa học.

**Trạng thái tài liệu:** Sẵn sàng làm cơ sở triển khai frontend Phase 4.
