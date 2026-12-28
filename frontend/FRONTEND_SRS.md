# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)
# FRONTEND — LUNAR LANDING SITE EXPLORER

**Phiên bản:** 1.0  
**Dự án:** Lunar Landing Site Explorer  
**Phạm vi:** Giao diện web 2D/3D và trực quan hóa dữ liệu  
**Backend:** Python Lunar Model — Phase 3.1  
**Trạng thái:** Đặc tả thiết kế, chưa triển khai frontend

---

## 1. Giới thiệu

### 1.1. Mục đích

Ứng dụng cho phép người dùng quan sát địa hình cực Nam Mặt Trăng trong 3D; xem hướng Mặt Trời/Trái Đất; lựa chọn địa điểm và ngày bắt đầu nhiệm vụ; phân tích ánh sáng, liên lạc, độ dốc, độ gồ ghề; so sánh kịch bản bằng MCDA; và truy xuất nguồn dữ liệu, giới hạn khoa học. Giao diện cần dễ hiểu và phù hợp trình diễn cuộc thi.

### 1.2. Nguyên tắc

- **Trực quan:** Ưu tiên mô hình 3D và bản đồ.
- **Đơn giản:** Mỗi trang phục vụ một nhiệm vụ; trang chủ không có bảng dài.
- **Tương tác:** Xoay/zoom địa hình, chọn địa điểm, ngày, lớp dữ liệu.
- **Chính xác:** Không dùng dữ liệu giả thay thế kết quả khoa học.
- **Minh bạch:** Phân biệt NASA source, NASA-derived, conditional, strict unknown và DEMO.

### 1.3. Ngoài phạm vi

Frontend không lập trình lại Slope, Aspect, TRI, Horizon Profile, Sun/Earth AZ–EL, Visibility, Solar Incidence, Metrics, MCDA hay Optimization. Các công thức này thuộc backend hiện có. Frontend chỉ xử lý phục vụ hiển thị, tương tác và điều phối phép tính backend.

---

## 2. Kiến trúc frontend

### 2.1. Công nghệ đề xuất

| Thành phần | Công nghệ |
|---|---|
| Ngôn ngữ | Python |
| Web UI ban đầu | Streamlit |
| Biểu đồ | Plotly |
| Raster | Rasterio + Plotly |
| Mesh 3D | Plotly Surface hoặc WebGL tương đương |
| Bảng dữ liệu | Pandas + Streamlit |
| Kết quả | CSV, JSON, GeoTIFF |
| Tích hợp | Import backend Python hoặc adapter mỏng |

Có thể dùng thành phần tùy chỉnh nếu Streamlit không hỗ trợ 3D/bố cục cần thiết; không được phá Data Contract.

### 2.2. Sáu trang

1. **Trang chủ** — cảnh Mặt Trăng 3D nổi bật, Mặt Trời, Trái Đất, điều khiển ngắn.
2. **Bản đồ 2D** — tìm và chọn các ứng viên trên raster.
3. **Địa hình 3D** — khám phá chi tiết DEM, lớp phủ, camera.
4. **Phân tích thời gian** — Sun/Earth AZ–EL, horizon, visibility, incidence.
5. **So sánh & MCDA** — ràng buộc, trọng số, ranking.
6. **Dữ liệu & Nguồn** — provenance, pipeline, artifact và giới hạn.

### 2.3. Trạng thái toàn ứng dụng

- `selected_site_id`
- `landing_time_utc`
- `mission_duration_hours`
- `time_step_minutes`
- `selected_scenario`
- `criteria`
- `constraints`
- `result_class`
- `selected_terrain_layer`
- `selected_visualization_time`

Các trang đồng bộ lựa chọn. Không hiển thị kết quả của kịch bản cũ dưới nhãn của tham số mới.

---

## 3. Hệ thống thiết kế và bố cục

Phong cách **Dark Space / Scientific Explorer**, giao diện tiếng Việt.

| Vai trò | Màu |
|---|---|
| Nền | `#07111F` |
| Panel | `#111F33` |
| Tương tác | `#267DFF` |
| Điểm được chọn | `#39E77B` |
| Cảnh báo | `#FFBF47` |
| Lỗi | `#F05A63` |
| Chữ chính | `#F4F7FB` |
| Chữ phụ | `#A9B8CD` |

Bố cục: Header (tên ứng dụng/trạng thái dữ liệu), thanh tab sáu trang, sidebar cấu hình có thể thu gọn, khu vực chính lớn, thanh tóm tắt khi cần và nhãn cảnh báo khoa học. Giữ state khi chuyển trang; tab hiện tại được làm nổi bật. Màu DEM phải có thang độ cao và đơn vị riêng.

---

## 4. Trang chủ — `HOME` (P0)

### 4.1. Mục tiêu

Tạo ấn tượng trực quan ngay khi mở app. **Địa hình cực Nam Mặt Trăng trong không gian 3D là nội dung chính**, không phải biểu đồ hay bảng thống kê. Mặt Trời và Trái Đất xuất hiện để thể hiện bối cảnh chiếu sáng/liên lạc.

### 4.2. Bố cục

**A. Cảnh 3D lớn** (khoảng 75–85% chiều ngang nội dung khi sidebar mở):
- Dựng mesh từ DEM thật, nhận biết núi/sườn dốc/miệng hố.
- Đánh dấu ứng viên hiện hành và tùy chọn ẩn/hiện các marker.
- Hiển thị Mặt Trời và Trái Đất theo hướng Horizons tại thời điểm đã chọn; biểu tượng được phép phóng đại nhưng phải ghi không theo tỷ lệ thực.
- Xoay, zoom, pan, reset camera, toàn màn hình.

**B. Sidebar ngắn, thu gọn được:** địa điểm, ngày bắt đầu UTC, thời lượng nhiệm vụ, bước lấy mẫu 60/30/15 phút, nút **Phân tích địa điểm**.

**C. Thanh chỉ số tối đa 5 ô:** địa điểm, Sun Ratio, Earth LOS, Slope max, MCDA hoặc trạng thái chưa xác định. Không hiển thị `0` khi thật ra thiếu dữ liệu.

### 4.3. Yêu cầu chức năng

- **FR-HOME-01:** Xoay địa hình.
- **FR-HOME-02:** Zoom in/out.
- **FR-HOME-03:** Chọn ứng viên trên 3D.
- **FR-HOME-04:** Đổi ứng viên cập nhật thông tin nhanh.
- **FR-HOME-05:** Đổi thời gian cập nhật hướng Sun/Earth bằng đúng ephemeris.
- **FR-HOME-06:** Thu gọn sidebar.
- **FR-HOME-07:** Chuyển tới phân tích chi tiết mà không mất lựa chọn.
- **FR-HOME-08:** Hiển thị nhãn conditional khi kết quả phụ thuộc ceiling 12.000 m.

### 4.4. Quy tắc khoa học

Nếu dùng ánh sáng đồ họa để dễ nhìn DEM, ghi **Hiển thị minh họa**; không tuyên bố đó là bóng đổ khoa học khi chưa tính đúng thuật toán. Biểu tượng Sun/Earth không được đặt tùy ý rồi ghi là vị trí thiên văn chính xác.

---

## 5. Bản đồ 2D — `MAP_2D` (P0)

### 5.1. Mục tiêu và bố cục

Xem ứng viên trên bản đồ cực Nam nhìn từ trên xuống. Sidebar trái chọn lớp; trung tâm bản đồ 65–75%; panel phải hiển thị thông tin điểm.

### 5.2. Lớp dữ liệu

- LROC — ảnh bề mặt.
- LOLA DEM — độ cao.
- Slope — độ dốc.
- TRI — độ gồ ghề.
- Marker ứng viên; footprint nếu có hình học hợp lệ.

Cho phép bật/tắt, điều chỉnh độ trong suốt. Phải xử lý CRS/reprojection và căn chỉnh raster trước khi chồng lớp.

### 5.3. Yêu cầu

- **FR-MAP-01:** Pan/zoom.
- **FR-MAP-02:** Chọn marker.
- **FR-MAP-03:** Hiện vĩ/kinh độ.
- **FR-MAP-04:** Bật/tắt lớp raster.
- **FR-MAP-05:** Chú giải màu, đơn vị.
- **FR-MAP-06:** Chuyển tới 3D khu vực đã chọn.
- **FR-MAP-07:** Không tô dữ liệu ngoài vùng phủ như hợp lệ.
- **FR-MAP-08:** Phân biệt điểm được chọn, ứng viên khác, điểm bị loại nếu có trạng thái.

Panel điểm gồm ID, tọa độ, cao độ nếu có, slope max footprint, Riley TRI, Sun/Earth LOS theo kịch bản hợp lệ.

---

## 6. Địa hình 3D — `TERRAIN_3D` (P0)

### 6.1. Mục tiêu

Khám phá chi tiết bề mặt quanh các ứng viên, trong khi trang chủ chỉ trình bày cảnh tổng quan đơn giản.

### 6.2. Thành phần

- Mesh 3D từ DEM thật, tô theo cao độ.
- Tùy chọn texture LROC đã căn chỉnh.
- Marker ứng viên và chú giải cao độ.
- Điều khiển camera (xoay/zoom/pan/reset/toàn màn hình).
- Bật/tắt elevation overlay, LROC, marker; chọn thời điểm.
- Thanh chỉ số cao độ, slope, TRI, incidence, Sun/Earth LOS.

### 6.3. Yêu cầu

- **FR-3D-01:** Đổi góc quan sát.
- **FR-3D-02:** Camera di chuyển mượt.
- **FR-3D-03:** Downsample/LOD chỉ cho mesh hiển thị, không sửa DEM tính toán.
- **FR-3D-04:** Đổi site cập nhật camera.
- **FR-3D-05:** Bật/tắt marker.
- **FR-3D-06:** Hiện hướng Mặt Trời/Trái Đất theo thời điểm.
- **FR-3D-07:** Reset camera.
- **FR-3D-08:** Nếu phóng đại trục Z, luôn hiển thị hệ số.

Không dựng vật cản giả dưới nhãn NASA. Bóng đổ dựng hình không được coi là bằng chứng Horizon Profile.

---

## 7. Phân tích thời gian — `TIME_ANALYSIS` (P0)

### 7.1. Mục tiêu

Hiểu sự thay đổi của Mặt Trời, Trái Đất, khả kiến và góc tới theo thời gian tại địa điểm được chọn.

### 7.2. Bộ chọn

Địa điểm, ngày giờ UTC bắt đầu, thời lượng, bước thời gian, loại kết quả strict/conditional nếu dữ liệu cho phép.

### 7.3. Các biểu đồ

1. **Sun Elevation:** góc cao Mặt Trời và đường chân trời địa hình tại azimuth Sun tương ứng, theo UTC.
2. **Earth Elevation:** góc cao Trái Đất và đường chân trời theo azimuth Earth, theo UTC.
3. **Visibility timeline:** trạng thái Sun, Earth LOS, đồng thời cả hai, cùng `unknown` tách biệt với trạng thái không thấy.
4. **Solar Incidence:** góc tới ánh sáng hoặc cosine có dấu; không suy thành công suất điện nếu chưa có mô hình pin.

Chỉ số phía dưới: Sun Ratio, Earth LOS Ratio, Both Ratio, Max Dark Duration, Max Communication Gap, Mission Duration.

### 7.4. Yêu cầu

- **FR-TIME-01:** Chọn khoảng thời gian.
- **FR-TIME-02:** Hover hiện UTC và giá trị.
- **FR-TIME-03:** Đồng bộ thời điểm với cảnh 3D.
- **FR-TIME-04:** Phân biệt Sun/Earth và góc chân trời.
- **FR-TIME-05:** Xuất CSV của kịch bản đang xem.
- **FR-TIME-06:** Thiếu dữ liệu hiện `unknown` cùng lý do.
- **FR-TIME-07:** Đổi bước lấy mẫu phải lấy chuỗi đúng hoặc chạy lại pipeline; không gán tùy tiện kết quả của bước khác.

**Cảnh báo bắt buộc:** 100% theo mẫu 60/30/15 phút không phải bằng chứng khả kiến liên tục giữa các mẫu.

---

## 8. So sánh & MCDA — `COMPARE_MCDA` (P0)

### 8.1. Mục tiêu

So sánh nhiều địa điểm và thời điểm theo ràng buộc, trọng số và điểm tổng hợp MCDA.

### 8.2. Ràng buộc

Tùy chỉnh tỷ lệ Sun tối thiểu, Earth LOS tối thiểu, slope tối đa, TRI tối đa, thời gian tối liên tục tối đa, thời gian mất LOS tối đa.

### 8.3. Trọng số

Bộ mặc định đã dùng trong mô hình: **Sun 0,35; Earth LOS 0,35; Slope 0,20; TRI 0,10**.

Cho phép cấu hình ưu tiên địa hình, ưu tiên ánh sáng và tự chỉnh. Tổng trọng số phải bằng 1 theo validation backend. Không mặc định rằng các trọng số trong mockup là giá trị dữ liệu thực.

### 8.4. Kết quả

Bảng: rank, site ID, ngày UTC, Sun Ratio, Earth LOS Ratio, slope max, TRI, MCDA Score, trạng thái/ràng buộc. Có biểu đồ thành phần điểm; lọc, sắp xếp, chọn kịch bản và xuất CSV.

### 8.5. Yêu cầu

- **FR-MCDA-01:** Đổi trọng số → tính lại ranking thực.
- **FR-MCDA-02:** Đổi ngưỡng → lọc lại tính khả thi.
- **FR-MCDA-03:** Hiện lý do bị loại.
- **FR-MCDA-04:** Phân biệt feasible và rejected.
- **FR-MCDA-05:** So sánh nhiều ứng viên.
- **FR-MCDA-06:** Chọn kịch bản để mở bản đồ/3D.
- **FR-MCDA-07:** Xuất CSV.
- **FR-MCDA-08:** Không có nghiệm thì báo rõ, không tự nới ngưỡng.
- **FR-MCDA-09:** Điểm phải được tính đúng theo criteria được chọn, lưu cùng provenance.

**Giới hạn:** MCDA chỉ xếp hạng tập kịch bản khảo sát, không chứng minh tối ưu toàn cục hoặc hạ cánh an toàn.

---

## 9. Dữ liệu & Nguồn — `DATA_SOURCES` (P1)

### 9.1. Mục tiêu

Minh bạch về nguồn, quá trình xử lý, artifact và giới hạn của kết quả.

### 9.2. Thẻ nguồn

- LOLA DEM Site04 5 m/pixel.
- LOLA Slope.
- LROC WAC South Pole Mosaic.
- PGDA DEM diện rộng.
- JPL Horizons.

Mỗi thẻ gồm tên, tổ chức, mô tả, độ phân giải/loại dữ liệu, URL chính thức và trạng thái nạp thực tế.

### 9.3. Pipeline

`NASA/JPL Data → GIS Processing → Astronomy → Horizon & Visibility → Mission Metrics → Constraints & MCDA → Ranking`

### 9.4. Danh sách đầu ra

Slope, Aspect, TRI, Horizon, Ephemeris, Visibility, Solar Incidence, Scenarios, Ranking, metadata/manifest và báo cáo kiểm thử. Chỉ đánh dấu “sẵn sàng” nếu file thực sự tồn tại và đọc được.

### 9.5. Mức độ tin cậy

| Nhãn UI | Ý nghĩa |
|---|---|
| `NASA_SOURCE` | Dữ liệu nguồn có provenance NASA/JPL |
| `NASA_DERIVED` | Dẫn xuất từ dữ liệu NASA/JPL |
| `CONDITIONAL` | Phụ thuộc giả định mô hình |
| `STRICT_UNKNOWN` | Không đủ dữ liệu để kết luận |
| `SYNTHETIC_DEMO` | Dữ liệu minh họa/kiểm thử |

Các nhãn trên là khái niệm UI, **không phải** enum backend được xác nhận đã tồn tại. Adapter phải đọc và ánh xạ `result_class`, assumptions và các trạng thái từ manifest/Data Contract thực.

---

## 10. Các yêu cầu chức năng chung

| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-G01 | Điều hướng 6 trang | P0 |
| FR-G02 | Đồng bộ địa điểm | P0 |
| FR-G03 | Đồng bộ ngày bắt đầu | P0 |
| FR-G04 | Đọc trực tiếp artifact/backend hiện có | P0 |
| FR-G05 | Không trộn dữ liệu DEMO và NASA thật | P0 |
| FR-G06 | Giữ `unknown` đúng nghĩa | P0 |
| FR-G07 | Cảnh báo `conditional` | P0 |
| FR-G08 | Giữ state khi đổi trang | P0 |
| FR-G09 | Báo lỗi dữ liệu dễ hiểu | P0 |
| FR-G10 | Loading/progress khi tính toán | P1 |
| FR-G11 | Xuất CSV | P1 |
| FR-G12 | Fullscreen 3D | P1 |
| FR-G13 | Responsive desktop và kích thước phổ biến | P1 |

---

## 11. Các yêu cầu phi chức năng

### 11.1. Hiệu năng

- **NFR-01:** Chạy đáp ứng trên máy trình diễn thông thường.
- **NFR-02:** Không nạp toàn bộ DEM diện rộng vào RAM chỉ để hiển thị.
- **NFR-03:** Downsample/LOD cho mesh hiển thị, giữ raster gốc độc lập.
- **NFR-04:** Cache các dữ liệu không đổi.
- **NFR-05:** Camera/zoom/layer không làm chạy lại pipeline khoa học.
- **NFR-06:** Tác vụ lâu cần trạng thái tiến độ.

### 11.2. Khả năng sử dụng

- **NFR-07:** Nhãn chính bằng tiếng Việt.
- **NFR-08:** Có đơn vị và chú giải rõ.
- **NFR-09:** Tooltip giải thích TRI, Earth LOS, MCDA.
- **NFR-10:** Trang chủ không có bảng dài.
- **NFR-11:** Sidebar thu gọn được.

### 11.3. Trình diễn/offline

- **NFR-12:** Xem artifact cache được khi mất mạng; truy vấn mới có thể cần mạng.
- **NFR-13:** Không sinh dữ liệu giả ngầm khi offline.
- **NFR-14:** Mở được kịch bản trình diễn có sẵn.
- **NFR-15:** Hiển thị rõ trạng thái offline/cache.

### 11.4. Độ tin cậy

- **NFR-16:** Không thay đổi raster gốc khi hiển thị.
- **NFR-17:** Không ghi đè DEMO và đầu ra Phase 2/3 lịch sử.
- **NFR-18:** Thiếu dữ liệu không được tự biến thành 0.
- **NFR-19:** Không gọi conditional là NASA chứng nhận.
- **NFR-20:** Có thể truy lại artifact/config của kết quả đang xem.

---

## 12. Tích hợp frontend — backend

### 12.1. Nguyên tắc

Frontend dùng các mô-đun Python hiện tại, không sao chép công thức. Adapter chịu trách nhiệm đọc manifest và Data Contract, phân biệt nguồn/kịch bản/tham số.

### 12.2. Nguồn dữ liệu

- `data/raw/lola/`
- `data/raw/lroc/`
- `data/processed/site04_phase3/`
- `data/processed/site04_phase3_1_final/`
- Manifest và artifact tương ứng do pipeline sinh ra.

Tránh phụ thuộc cứng vào tên file CSV khi có thể dùng manifest.

### 12.3. Interface logic đề xuất

```python
get_available_sites()
get_available_scenarios()
get_terrain_layer(layer_name, extent)
get_ephemeris(site_id, time_range, step)
get_visibility(site_id, time_range, step)
get_incidence(site_id, time_range)
get_mission_metrics(scenario_id)
evaluate_scenarios(criteria, constraints)
get_ranking(criteria, constraints)
get_result_provenance(result_id)
```

Đây là **interface đề xuất**, chưa chắc là tên hàm thực sự tồn tại. Codex phải kiểm tra code rồi tạo adapter phù hợp.

### 12.4. Chính sách tính lại

- Đổi camera, màu, lớp phủ → chỉ UI.
- Đổi trọng số → tính lại điểm MCDA/ranking.
- Đổi ngưỡng → đánh giá lại tính khả thi.
- Đổi site/ngày/duration/step → chọn đúng chuỗi tương ứng hoặc chạy backend, không đổi nhãn cho kết quả cũ.

---

## 13. Tiêu chí nghiệm thu

| ID | Tiêu chí | Điều kiện đạt |
|---|---|---|
| AC-01 | Trang chủ 3D | DEM thật và marker hiện đúng |
| AC-02 | Điều khiển camera | Xoay/zoom/pan/reset hoạt động |
| AC-03 | Sun/Earth | Hướng tương ứng Horizons tại UTC đã chọn |
| AC-04 | Bản đồ 2D | Raster/layer được căn chỉnh đúng |
| AC-05 | Chọn site | Đồng bộ các trang |
| AC-06 | Thời gian | Biểu đồ đọc pipeline thật |
| AC-07 | MCDA | Đổi trọng số → ranking đúng |
| AC-08 | Constraints | Kịch bản bị loại có lý do đúng |
| AC-09 | Conditional | Hiển thị giả định trần địa hình 12 km |
| AC-10 | Strict | `unknown` không thành giá trị xác định |
| AC-11 | Provenance | Truy được nguồn/artifact/config |
| AC-12 | Offline | Đọc kết quả cache khi mất mạng |
| AC-13 | Regression | Backend tiếp tục vượt bài kiểm thử |
| AC-14 | Phân loại dữ liệu | DEMO và NASA-derived không bị trộn |

---

## 14. Kế hoạch triển khai

### Phase 4A — Nền tảng

Navigation sáu trang; theme/component chung; adapter đọc dữ liệu; state liên trang; kiểm tra artifact. **Đầu ra:** App chạy và đọc kết quả có sẵn.

### Phase 4B — 3D và bản đồ

Trang chủ có địa hình 3D; hướng Sun/Earth từ Horizons; sidebar ngắn; thanh chỉ số; bản đồ 2D; trang 3D chi tiết. **Đầu ra:** Cảnh địa hình tương tác được.

### Phase 4C — Phân tích và MCDA

Biểu đồ thời gian, visibility, incidence, metrics, constraints, trọng số, ranking, xuất dữ liệu. **Đầu ra:** Khám phá và so sánh kịch bản thực.

### Phase 4D — Kiểm chứng và trình diễn

Nguồn dữ liệu, cảnh báo khoa học, tối ưu hiệu năng, kiểm thử giao diện/backend, vận hành offline. **Đầu ra:** Bản ứng dụng ổn định để trình diễn.

---

## 15. Yêu cầu bắt buộc cho Codex

1. **Tiếp tục** dự án tại `E:\NASA`, không khởi tạo lại.
2. Đọc `docs/SRS.md`, Data Contract, báo cáo Phase 3.1 và kiểm tra cuối mô hình.
3. Không viết lại công thức khoa học bằng công thức rút gọn ở frontend.
4. Không ghi đè NASA raw, DEMO và artifact lịch sử.
5. Không hiển thị dữ liệu mock dưới nhãn NASA.
6. Phân biệt NASA source, derived, conditional, strict unknown.
7. Không dùng ảnh minh họa thay cho địa hình DEM thực.
8. Không đặt hướng Sun/Earth tùy ý dưới nhãn Horizons.
9. Kiểm thử từng phase trước khi tiếp tục.
10. Ưu tiên giao diện rõ và đẹp nhưng không đánh đổi độ tin cậy khoa học.

---

## 16. Kết luận

Ứng dụng được thiết kế như một công cụ khám phá dữ liệu cực Nam Mặt Trăng và hỗ trợ phân tích địa điểm hạ cánh. **Trang chủ lấy địa hình 3D làm trọng tâm**, kèm Mặt Trời, Trái Đất, marker địa điểm, thiết lập ngắn và chỉ số tóm tắt; năm trang còn lại xử lý bản đồ, địa hình chi tiết, thời gian, MCDA và minh bạch dữ liệu.

Frontend là lớp trực quan hóa và tương tác với backend NASA/JPL đã có; mọi kết quả conditional và giới hạn của mô hình phải được thể hiện rõ.

**Trạng thái:** Sẵn sàng làm cơ sở triển khai frontend Phase 4.
