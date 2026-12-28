# TÀI LIỆU ĐẶC TẢ YÊU CẦU UI/UX PRO MAX (SRS UI/UX)
## Nền Tảng Khám Phá & Hỗ Trợ Ra Quyết Định Lựa Chọn Bãi Đáp Cực Nam Mặt Trăng (NASA Artemis III)

> **Tuyên ngôn chuyển đổi tư duy thiết kế (Design Philosophy Shift):**
> Hệ thống không được xây dựng như một bảng điều khiển kỹ thuật khô cứng dành riêng cho nhà khoa học, mà là **nền tảng khám phá vũ trụ và hỗ trợ ra quyết định lựa chọn bãi đáp (Discovery & Decision-Support Platform)**.
> Mọi số liệu khoa học khắt khe của NASA (LOLA DEM 5m, JPL Horizons DE421, Horizon Ray-tracing) đều được bảo toàn 100%, nhưng được diễn giải qua **4 lớp thông tin trực quan**, giúp bất kỳ ai khi mở hệ thống đều hiểu ngay: *Bãi đáp nào tốt? Vì sao tốt? Có nắng không? Có sóng về Trái Đất không?*

---

## I. MÔ HÌNH KIẾN TRÚC 4 LỚP THÔNG TIN (4-TIER INFORMATION ARCHITECTURE)

```mermaid
flowchart TD
    L1["LỚP 1: TRẢI NGHIỆM THỊ GIÁC KHÔNG GIAN\n(3D Space Viewport: Earth - Moon - Sun, NASA Moon Trek WMTS, Texture quang học thật)"]
    L2["LỚP 2: BẢNG KẾT QUẢ ĐÁNH GIÁ THỜI GIAN THỰC\n(Thẻ trạng thái bãi đáp: Đạt / Chưa đạt, Tỷ lệ chiếu sáng, Liên lạc Trái Đất DTE)"]
    L3["LỚP 3: DIỄN GIẢI KHOA HỌC DỄ HIỂU\n(Plain-language: 'Tại sao địa điểm này được chọn?', 'Thời gian tối dài nhất có ý nghĩa gì?')"]
    L4["LỚP 4: CÔNG CỤ TRA CỨU & PHÂN TÍCH CHUYÊN SÂU\n(ECharts 4 thành phần, ma trận so sánh đa tiêu chí MCDA, kiểm định chân trời 360°)"]

    L1 --> L2
    L2 --> L3
    L3 --> L4
```

### 7 Nguyên Tắc Vàng UI/UX Pro Max:
1. **Tinh lọc số liệu:** Không ném dữ liệu thô ra màn hình; chỉ hiển thị chỉ số có thể hành động (actionable metrics) kèm giải thích.
2. **Quy tắc 4 thành phần bắt buộc cho mọi biểu đồ:** *Tên biểu đồ* $\rightarrow$ *Ý nghĩa trục X* $\rightarrow$ *Ý nghĩa trục Y* $\rightarrow$ *Nhận xét kết luận*.
3. **Phân biệt rành mạch giữa mô phỏng & thực tế:** Ghi rõ thiên thể ghép khung quan sát không theo tỷ lệ khoảng cách thực tế để tránh hiểu nhầm vật lý.
4. **Phân cấp màu sắc vũ trụ chuyên nghiệp:**
   - ☀️ **Vàng hổ phách (#F59E0B):** Nắng, điện mặt trời, góc chiếu sáng.
   - 🌍 **Xanh lam Trái Đất (#38BDF8):** Tầm nhìn Trái Đất, sóng vô tuyến trực tiếp DTE.
   - 🟢 **Xanh ngọc lục bảo (#10B981):** Tiêu chí đạt chuẩn, an toàn hạ cánh ($\le 5^\circ$).
   - 🔴 **Đỏ hoa hồng (#F43F5E):** Vực sâu, sườn dốc hiểm trở, mất liên lạc.
   - 🌌 **Nền vũ trụ Deep Space (#020617 / #0B1120):** Tôn vinh hình ảnh thiên văn thực tế.
5. **Hiển thị lý do song hành:** Không chỉ báo "ĐẠT" hay "KHÔNG ĐẠT", luôn nói rõ "VÌ SAO ĐẠT" và "TIÊU CHÍ NÀO BỊ NGHẼN".
6. **Đồng bộ hóa địa hình với NASA Moon Trek WMTS:** Xem trực tiếp lớp bản đồ chuẩn quốc tế và phóng to chuẩn xác vào bãi đáp $5\text{ m} \times 5\text{ m}$.
7. **Tương tác 1-Click thông suốt:** Từ tổng quan $\rightarrow$ tra cứu thời gian $\rightarrow$ phân tích chi tiết không bị đứt đoạn ngữ cảnh.

---

## II. SƠ ĐỒ CẤU TRÚC 5 TRANG CHÍNH CỦA WEBSITE

```mermaid
flowchart LR
    HOME["TRANG CHỦ\nSpace Explorer\n(Earth-Moon-Sun + Thẻ bãi đáp)"]
    P1["01. KHÁM PHÁ ĐỊA ĐIỂM\n(Bản đồ 3D + Moon Trek WMTS + LOLA 5m DEM)"]
    P2["02. THỜI GIAN & ÁNH SÁNG\n(Tra cứu ngày giờ, chu kỳ 24h/7d, DTE)"]
    P3["03. PHÂN TÍCH KHOA HỌC\n(5 Biểu đồ chuẩn hóa 4 thành phần)"]
    P4["04. SO SÁNH ĐỊA ĐIỂM\n(Ma trận xếp hạng MCDA & Đánh đổi)"]
    P5["NGUỒN DỮ LIỆU & PHƯƠNG PHÁP\n(LOLA DEM, LROC, JPL Horizons, IAU Geodesy)"]

    HOME --> P1
    HOME --> P2
    HOME --> P3
    HOME --> P4
    HOME --> P5
```

---

## III. ĐẶC TẢ CHI TIẾT TỪNG TRANG GIAO DIỆN

### 1. TRANG CHỦ (Home — Space Explorer)

> **Mục tiêu:** Mang lại cảm giác choáng ngợp như đang sử dụng một nền tảng thám hiểm của NASA, hiểu ngay tình trạng hiện tại của Cực Nam Mặt Trăng mà không bị ngập trong bảng số liệu kỹ thuật.

#### A. Khu vực trực quan: Không gian 3 Thiên Thể (Earth — Moon — Sun)
- **Khu vực hiển thị:** Chiếm $65\% - 70\%$ chiều cao màn hình phía trên (hoặc chia cột $60/40$ trên desktop).
- **Thành phần hiển thị:**
  - **Trái Đất (Earth):** Hiển thị quả cầu Trái Đất chân thực (Texture NASA Blue Marble HD), xoay nhẹ theo trục nghiêng $23.4^\circ$.
  - **Mặt Trăng (Moon):** Mô hình quả cầu 3D với texture quang học thực tế LROC WAC. Góc nhìn mặc định hướng vào Cực Nam (-89.63° S).
  - **Mặt Trời (Sun):** Điểm phát sáng định hướng với quầng hào quang (corona) màu cam vàng rực rỡ, chiếu ánh sáng trực tiếp lên bề mặt Mặt Trăng.
  - **Vệt liên kết thiên văn (Celestial Vectors):**
    - Đường nét đứt màu xanh lam nhạt: Vector kết nối Mặt Trăng $\leftrightarrow$ Trái Đất (thể hiện hướng liên lạc DTE).
    - Đường nét đứt màu vàng hổ phách: Vector kết nối Mặt Trời $\leftrightarrow$ Mặt Trăng (thể hiện hướng rọi tia nắng mặt trời).
- **Hành vi tương tác:**
  - Kéo chuột để xoay tự do góc nhìn quanh Mặt Trăng.
  - Cuộn chuột để phóng to/thu nhỏ.
  - Nút bấm nhanh *"Tập trung vào Cực Nam"* đưa camera lướt mượt mà vào tọa độ bãi đáp.
- **Lưu ý khoa học bắt buộc:** Huy hiệu cảnh báo minh bạch:
  > *“Mô phỏng không gian phối cảnh: Ba thiên thể được ghép trong cùng khung nhìn để trực quan hóa hướng chiếu sáng và liên lạc; tỷ lệ khoảng cách và kích thước không phản ánh khoảng cách vật lý thực tế ngoài vũ trụ.”*

#### B. Khu vực đánh giá: Các địa điểm đạt tiêu chuẩn tại thời điểm hiện tại
- **Khu vực hiển thị:** Nằm ở khối bên phải (hoặc panel trượt phía dưới).
- **Thành phần hiển thị:** Thẻ thông tin tiêu điểm (Hero Card) cho bãi đáp dẫn đầu (Lead Candidate **C86 — Shackleton Connecting Ridge**):
  - **Huy hiệu trạng thái:** `ĐẠT TIÊU CHUẨN HẠ CÁNH ARTEMIS III` (màu xanh lục bảo phát sáng nhẹ).
  - **Bộ 4 chỉ số cốt lõi (Core Metrics):**
    1. ⛰️ **Độ dốc:** `3.13°` $\rightarrow$ *Địa hình tương đối bằng phẳng, đạt chuẩn an toàn chân đế tàu HLS (< 5°).*
    2. 📍 **Cao độ:** `+863.8 m` $\rightarrow$ *Nằm trên sống núi cao so với bán kính chuẩn Mặt Trăng (1.737,4 km).*
    3. ☀️ **Chiếu sáng:** `100%` $\rightarrow$ *Nhận ánh nắng liên tục trong cửa sổ khảo sát 168 giờ, pin quang điện sạc tối đa.*
    4. 🌍 **Nhìn thấy Trái Đất:** `CÓ` $\rightarrow$ *Tầm nhìn thẳng (Line-of-Sight) không bị núi che khuất, duy trì liên lạc DTE.*
  - **Khối diễn giải ngôn ngữ tự nhiên:**
    > **Vì sao địa điểm này được chọn?**
    > *"Bãi đáp C86 có sống núi thoai thoải với độ dốc chỉ 3.13°, đón ánh nắng mặt trời gần như liên tục và luôn có hướng nhìn thẳng về Trái Đất để truyền hình ảnh và dữ liệu đo đạc mà không cần vệ tinh trung chuyển."*
  - **Nút hành động:**
    - `Khám phá bãi đáp trên bản đồ 3D →` (Chuyển sang Trang 01).
    - `Xem phân tích khoa học chi tiết →` (Chuyển sang Trang 03).
  - **Danh sách thu nhỏ các ứng viên dự phòng:** Thẻ tóm tắt cho C966, C386, C91... kèm thanh tiến độ mini.

---

### 2. TRANG 01: KHÁM PHÁ ĐỊA ĐIỂM (Site Explorer — 3D & Moon Trek)

> **Mục tiêu:** Bản đồ 3D tương tác đa tỷ lệ cho phép người dùng bay từ toàn cảnh quỹ đạo Mặt Trăng xuống từng mét vuông đất tại bãi đáp, tích hợp luồng dữ liệu NASA Moon Trek WMTS chính xác.

#### A. Kiến trúc Viewport 3 Tầng (3-Tier Exploration Engine)
1. **Tầng 1 (Orbital Moon Globe — Tỷ lệ 1:1.737.400 m):**
   - Sử dụng chuẩn trắc địa IAU Moon Ellipsoid.
   - Tích hợp lớp tile trực tiếp từ máy chủ **NASA Moon Trek WMTS** (`LRO_WAC_Mosaic_Global_303ppd` độ phân giải 100m/pixel toàn cầu).
2. **Tầng 2 (Regional South Pole DEM — Bán kính 120–285 km):**
   - Vùng Cực Nam Mặt Trăng từ vĩ độ -85° S đến -90° S.
   - Thể hiện các miệng hố nổi tiếng: Shackleton, de Gerlache, Faustini, Malapert Mountain.
3. **Tầng 3 (Local Micro-Terrain 5m LOLA DEM — $16\text{ km} \times 16\text{ km}$):**
   - Lưới ma trận độ cao thực tế 384x384 điểm giải mã từ tệp GeoTIFF gốc của NASA PDS.
   - Chế độ góc nhìn phi hành gia (FPS $1.7\text{ m}$ trên mặt đất regolith).

#### B. Thanh công cụ tinh gọn (Docked Floating Toolbar)
- **Chọn nhanh bãi đáp:** Dropdown C86, C966, C386, C91...
- **Bộ chuyển lớp bản đồ trực quan:**
  - 📷 Ảnh quang học thật LROC NAC (1m/pixel).
  - 🎨 Bản đồ cao độ màu LOLA 5m DEM.
  - ⚠️ Bản đồ độ dốc nguy hiểm (Slope Gradient).
- **Thước đo khoảng cách trắc địa:** Click 2 điểm trên bề mặt để tính khoảng cách thực theo độ cong Mặt Trăng (km/m).

---

### 3. TRANG 02: THỜI GIAN & ÁNH SÁNG (Daylight & Timeline Planner)

> **Mục tiêu:** Cho phép người dùng chọn bất kỳ bãi đáp nào và tra cứu điều kiện chiếu sáng, liên lạc theo ngày giờ cụ thể, hiểu rõ chu kỳ ngày đêm cực đoan tại Cực Nam.

#### A. Giao diện biểu mẫu tra cứu 4 bước trực quan
1. **Bước 1 — Chọn địa điểm:** C86, C966, C386, C3136, C91...
2. **Bước 2 — Chọn ngày khảo sát:** Bộ chọn ngày lịch (hỗ trợ nhập bất kỳ ngày nào).
3. **Bước 3 — Chọn giờ bắt đầu & Múi giờ:** Giờ UTC hoặc Giờ Việt Nam (ICT / UTC+7).
4. **Bước 4 — Khoảng thời gian mô phỏng:** 3 nút bấm nhanh: `24 Giờ` | `72 Giờ (3 Ngày)` | `168 Giờ (7 Ngày Artemis)`.
5. **Nút tra cứu:** `Tra cứu điều kiện hạ cánh 🔍`.

#### B. Khung diễn giải kết quả bằng ngôn ngữ tự nhiên

| Thông số khoa học | Câu hỏi người dùng | Cách hệ thống diễn giải cho người dùng |
| :--- | :--- | :--- |
| **Góc cao Mặt Trời ($El_{Sun}$)** | *Mặt Trời đang ở cao bao nhiêu?* | *"Mặt Trời đang ở góc nâng +1.18° so với đường chân trời — đi là là sát mặt đất, tạo ra bóng đổ rất dài."* |
| **Phương vị Mặt Trời ($Az_{Sun}$)** | *Ánh sáng đến từ hướng nào?* | *"Ánh sáng chiếu từ hướng Nam - Đông Nam (171.5°)."* |
| **Thời gian chiếu sáng** | *Khu vực có nắng trong bao lâu?* | *"Bãi đáp nhận ánh nắng 22 giờ liên tục trong chu kỳ 24 giờ được chọn (đạt 91.7%)."* |
| **Thời gian tối liên tục** | *Bãi đáp phải chịu tối bao lâu?* | *"Khoảng tối dài nhất là 2.0 giờ; hệ thống pin lưu trữ dự phòng đáp ứng an toàn."* |
| **Khả năng nhìn thấy Trái Đất** | *Có liên lạc trực tiếp được không?* | *"Nhìn thấy Trái Đất trực tiếp (DTE LOS: Có) — sóng vô tuyến không bị các ngọn núi xung quanh che chắn."* |
| **Góc nhìn Trái Đất ($El_{Earth}$)** | *Trái Đất nằm ở đâu trên bầu trời?* | *"Trái Đất nằm ở góc ngẩng +0.92° gần đường chân trời, hơi dao động do hiện tượng lắc trục (libration)."* |

#### C. Biểu đồ dòng thời gian 24 giờ / 7 ngày tương tác
- Thanh màu sắc phân đoạn trực quan:
  - 🟨 **Vàng:** Đang có nắng trực tiếp (tấm pin tạo điện).
  - ⬛ **Xám đen:** Trong bóng râm của địa hình (chạy pin dự phòng).
  - 🟦 **Chấm xanh:** Thời điểm Trái Đất xuất hiện trên bầu trời (có sóng liên lạc).
- Rê chuột vào từng ô giờ để xem ảnh phối cảnh bầu trời mô phỏng tại giờ đó.

---

### 4. TRANG 03: PHÂN TÍCH KHOA HỌC (Scientific Analysis)

> **Mục tiêu:** Cung cấp đầy đủ chiều sâu khoa học cho các chuyên gia và người muốn nghiên cứu sâu, nhưng **bắt buộc tuân thủ quy tắc 4 thành phần cho mọi biểu đồ** để bất kỳ ai cũng có thể đọc hiểu.

#### Quy tắc 4 thành phần bắt buộc cho mỗi biểu đồ:
```
┌────────────────────────────────────────────────────────┐
│ 1. TÊN BIỂU ĐỒ & MỤC ĐÍCH PHÂN TÍCH                   │
├────────────────────────────────────────────────────────┤
│ 2. Ý NGHĨA TRỤC X: Đại lượng, đơn vị, mốc đo           │
│ 3. Ý NGHĨA TRỤC Y: Đại lượng, đơn vị, ngưỡng an toàn   │
├────────────────────────────────────────────────────────┤
│                 [ KHUNG BIỂU ĐỒ ECHARTS ]               │
├────────────────────────────────────────────────────────┤
│ 4. NHẬN XÉT & KẾT LUẬN THỰC TẾ:                        │
│    Kết quả này cho chúng ta biết điều gì đối với       │
│    nhiệm vụ đổ bộ?                                    │
│ [▼ Nút xem giải thích công thức & dữ liệu chuyên sâu] │
└────────────────────────────────────────────────────────┘
```

#### Danh mục 5 Biểu đồ chuẩn hóa:

#### 1. Biểu đồ 1: Độ cao và Độ dốc địa hình (Elevation & Slope Profile)
- **Ý nghĩa trục:** Trục X: Khoảng cách dọc theo lát cắt địa hình qua tâm bãi đáp (mét); Trục Y trái: Cao độ thực tế (m); Trục Y phải: Độ dốc (độ).
- **Vạch ngưỡng đỏ:** Đường dốc an toàn tối đa $5.0^\circ$ theo quy chuẩn Artemis HLS.
- **Nhận xét kết luận:** *"Bãi đáp C86 nằm trên sống núi thoai thoải, độ dốc dao động từ 2.1° đến 3.13°, hoàn toàn nằm dưới ngưỡng nguy hiểm 5.0°, giảm thiểu tối đa nguy cơ lật tàu khi tiếp đất."*

#### 2. Biểu đồ 2: Đường cong chiếu sáng 168 giờ (Solar Illumination Timeline)
- **Ý nghĩa trục:** Trục X: 168 giờ liên tục của tuần lễ nhiệm vụ (từ $T+0$ đến $T+168$); Trục Y: Góc ngẩng Mặt Trời so với đường chân trời địa phương ($^\circ$).
- **Vạch ngưỡng 0°:** Đường chân trời thực tế bị chắn bởi núi xa.
- **Nhận xét kết luận:** *"Mặt Trời luôn nằm trên đường chân trời địa hình trong suốt 7 ngày, đảm bảo công suất phát điện liên tục cho hệ thống hạ cánh mà không gặp sự cố mất nguồn kéo dài."*

#### 3. Biểu đồ 3: Phân bố vùng bóng tối vĩnh cửu & rủi ro bóng râm (PSR & Shadow Gaps)
- **Ý nghĩa trục:** Trục X: Các bãi đáp khảo sát; Trục Y: Thời gian tối liên tục tối đa (giờ).
- **Nhận xét kết luận:** *"C86 có thời gian tối liên tục bằng 0 giờ trong cửa sổ khảo sát, vượt trội hơn hẳn các bãi đáp vùng trũng lân cận (nơi có thể chìm vào bóng tối từ 18 đến 48 giờ liên tiếp)."*

#### 4. Biểu đồ 4: Khả năng duy trì liên lạc với Trái Đất (Earth Direct LOS Availability)
- **Ý nghĩa trục:** Trục X: Thời gian nhiệm vụ (giờ); Trục Y: Góc ngẩng tâm Trái Đất ($^\circ$).
- **Nhận xét kết luận:** *"Trái Đất duy trì độ cao từ +0.8° đến +1.4° phía trên đỉnh vành Shackleton. Tầm nhìn thẳng (DTE) đạt 100%, cho phép truyền telemetry và video trực tiếp về trung tâm điều hành mặt đất mà không cần trạm trung chuyển quỹ đạo."*

#### 5. Biểu đồ 5: Độ gồ ghề vi địa hình (Terrain Ruggedness Index — Riley TRI)
- **Ý nghĩa trục:** Trục X: Bán kính chân đế 50m quanh bãi đáp; Trục Y: Chỉ số gồ ghề TRI (mét chênh lệch).
- **Nhận xét kết luận:** *"Chỉ số TRI tại tâm bãi đáp là 0.129 m — thuộc nhóm 25% bề mặt phẳng nhất trên toàn bộ sống núi Cực Nam, hạn chế tối đa nguy cơ chân đế tàu đáp trúng đá tảng nhô cao."*

---

### 5. TRANG 04: SO SÁNH ĐỊA ĐIỂM (Site Comparison & Decision Matrix)

> **Mục tiêu:** Trả lời trực tiếp câu hỏi: *"Địa điểm nào tốt hơn và tốt hơn ở tiêu chí nào? Đánh đổi (trade-offs) giữa các phương án là gì?"*

#### A. Bảng ma trận so sánh trực quan đa chỉ số

| Tiêu chí so sánh | C86 (Lead Site) | C966 | C386 | C91 | Ngưỡng an toàn Artemis |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Độ dốc trung bình** | **3.13°** (Tốt nhất) | 2.79° | 4.08° | 4.21° | $\le 5.0^\circ$ (Khắt khe) |
| **Độ nhám bề mặt (TRI)** | **0.129 m** | 0.214 m | 0.223 m | 0.371 m | $\le 0.500\text{ m}$ |
| **Tỷ lệ chiếu sáng 168h** | **100.0%** | 88.5% | 99.4% | 100.0% | $\ge 70.0\%$ |
| **Khoảng tối dài nhất** | **0.0 giờ** | 18.5 giờ | 1.0 giờ | 0.0 giờ | $\le 24.0\text{ giờ}$ |
| **Liên lạc Trái Đất (DTE)** | **100.0%** | 85.0% | 100.0% | 100.0% | $\ge 80.0\%$ |
| **Điểm tổng hợp MCDA** | **0.967** (Hạng 1) | 0.884 (Hạng 4) | 0.955 (Hạng 2) | 0.954 (Hạng 3) | Thang điểm 0 — 1 |

#### B. Khung nhận xét đánh đổi (Trade-off Analysis)
- 🏆 **Địa điểm có địa hình tốt nhất:** `C966` (độ dốc chỉ $2.79^\circ$), nhưng phải đánh đổi bằng $18.5$ giờ bị khuất bóng.
- ☀️ **Địa điểm có ánh sáng & liên lạc tốt nhất:** `C86` và `C91` (đều đạt $100\%$ chiếu sáng và liên lạc trong cửa sổ chọn).
- ⚖️ **Địa điểm toàn diện nhất:** `C86` vươn lên dẫn đầu với điểm số MCDA $0.967$ nhờ sự cân bằng hoàn hảo giữa độ dốc thấp ($3.13^\circ$), độ nhẵn bề mặt cao và không có khoảng tối.

#### C. Minh bạch hóa công thức chấm điểm MCDA (Mô hình WSM)
- Giải thích rõ trọng số được áp dụng:
  $$\text{Score} = 0.35 \times \text{Sun} + 0.35 \times \text{Earth} + 0.20 \times \text{Slope} + 0.10 \times \text{TRI}$$
- Thanh trượt cho phép người dùng tùy chỉnh trọng số theo ưu tiên nhiệm vụ (ví dụ: ưu tiên pin mặt trời hơn hay ưu tiên địa hình bằng phẳng hơn) để quan sát sự thay đổi thứ hạng bãi đáp.

---

### 6. TRANG 05: NGUỒN DỮ LIỆU & PHƯƠNG PHÁP (Data Provenance & Methodology)

> **Mục tiêu:** Chứng minh tính khoa học, độ tin cậy và nguồn gốc chính thức từ NASA của toàn bộ hệ thống.

- **Dữ liệu địa hình:**
  - NASA LOLA DEM 5m/pixel (`Site04_final_adj_5mpp_surf.tif`) từ kho lưu trữ khoa học địa lý hành tinh **NASA PGDA (Planetary Geodynamics Data Archive)**.
  - Chuẩn trắc địa: IAU Moon Ellipsoid ($R = 1.737.400\text{ m}$), phép chiếu cực Nam Stereographic.
- **Dữ liệu thiên văn:**
  - Vector tọa độ Mặt Trời và Trái Đất từ máy chủ **NASA JPL Horizons DE421 Ephemeris**.
- **Luồng dữ liệu bản đồ trực tuyến:**
  - Tích hợp chuẩn **NASA Moon Trek WMTS** (`trek.nasa.gov`).
- **Phân loại chất lượng dữ liệu khoa học:**
  - `CONFIRMED`: Tọa độ trắc địa, cao độ DEM, vị trí thiên thể JPL.
  - `CONDITIONAL`: Kết quả chiếu sáng và liên lạc phụ thuộc giả định trần địa hình xa 12.000m tại đường chân trời bán kính >120km.

---

## IV. BẢNG TIẾN TRÌNH TRIỂN KHAI FRONTEND (ACTION PLAN)

```mermaid
flowchart TD
    STEP1["BƯỚC 1: XÂY DỰNG TRANG CHỦ MỚI (SPACE EXPLORER)\n• Khung hiển thị 3 thiên thể Earth - Moon - Sun 3D chân thực.\n• Khối thẻ bãi đáp đạt chuẩn C86 kèm giải thích lý do."]
    STEP2["BƯỚC 2: TÁI CẤU TRÚC TRANG TRA CỨU NGÀY GIỜ & ÁNH SÁNG\n• Biểu mẫu tra cứu 4 bước trực quan (chọn ngày, giờ, múi giờ, 24h/7d).\n• Diễn giải câu chữ: góc nâng, phương vị, thời gian nắng/tối."]
    STEP3["BƯỚC 3: NÂNG CẤP TRANG PHÂN TÍCH KHOA HỌC\n• Chuẩn hóa 5 biểu đồ theo quy tắc 4 thành phần (Tên - Trục X - Trục Y - Nhận xét)."]
    STEP4["BƯỚC 4: HOÀN THIỆN TRANG SO SÁNH BÃI ĐÁP & ĐÁNH ĐỔI\n• Bảng ma trận đối chiếu trực quan + Giải thích công thức chấm điểm MCDA."]
    STEP5["BƯỚC 5: TÍNH HỢP BẢN ĐỒ NASA MOON TREK WMTS CHUẨN XÁC\n• Xem đúng vùng Cực Nam và định vị chính xác vị trí lựa chọn."]

    STEP1 --> STEP2
    STEP2 --> STEP3
    STEP3 --> STEP4
    STEP4 --> STEP5
```
