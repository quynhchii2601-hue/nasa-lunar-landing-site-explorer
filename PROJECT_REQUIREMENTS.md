# PROJECT REQUIREMENTS — NASA Lunar Landing Site Explorer

> SRS được cập nhật theo triển khai: [docs/SRS.md](docs/SRS.md). Các ghi chú phạm vi Giai đoạn 1 trong tài liệu này là lịch sử; yêu cầu tiếp tục Giai đoạn 3 hiện tại được theo dõi bằng mã FR/NFR trong SRS, giữ nguyên kiến trúc và Data Contract đang hoạt động.

> **Ngôn ngữ dự án:** Tiếng Việt cho giao diện và tài liệu; tên biến/hàm bằng tiếng Anh.  
> **Phương pháp chính:** Mô hình toán học + GIS, không cần huấn luyện AI.  
> **Mục tiêu:** Công cụ hỗ trợ so sánh địa điểm và thời điểm hạ cánh tại cực Nam Mặt Trăng, **không phải** hệ thống chứng nhận an toàn hạ cánh.

## 1. Vai trò AI lập trình

Bạn là kỹ sư phần mềm Python, chuyên gia GIS, địa hình hành tinh, thiên văn học và tối ưu hóa đa tiêu chí. Hãy triển khai từng giai đoạn một hệ thống có thể chạy và kiểm thử, dùng dữ liệu thực của NASA/JPL. **Không tạo dữ liệu NASA giả** và không đánh đồng mô phỏng với kết quả khoa học đã kiểm chứng.

Khi một nguồn dữ liệu chưa được cung cấp, cần hướng dẫn cách lấy và tạo cơ chế nạp dữ liệu. Dữ liệu minh họa phải được ghi nhãn rõ ràng là **DEMO**.

## 2. Bài toán

Cực Nam Mặt Trăng có địa hình phức tạp, ánh sáng và đường nhìn đến Trái Đất có thể bị núi, vành miệng hố che khuất. Hệ thống cần trả lời:

1. Tại địa điểm và thời điểm nào có ánh sáng Mặt Trời?
2. Khi nào có đường nhìn trực tiếp đến Trái Đất?
3. Khoảng tối và khoảng mất đường nhìn liên tục dài nhất là bao lâu?
4. Địa hình dốc hoặc gồ ghề đến mức nào?
5. Trong tập ứng viên, tổ hợp **địa điểm–ngày hạ cánh** nào đáp ứng các ngưỡng kỹ thuật và có điểm đánh giá tốt nhất?

Người dùng chọn một hoặc nhiều địa điểm, ngày giờ hạ cánh, thời lượng nhiệm vụ, bước lấy mẫu, trọng số và ngưỡng ràng buộc. Các chỉ số phải tính trên **toàn bộ khoảng nhiệm vụ kể từ thời điểm hạ cánh**, không chỉ thời điểm chạm đất.

## 3. Nguồn dữ liệu

- **LOLA DEM:** độ cao địa hình và dẫn xuất GIS. https://pgda.gsfc.nasa.gov/products/78
- **LROC:** ảnh bề mặt, quan sát các đặc điểm địa hình. https://quickmap.lroc.asu.edu/
- **NASA/JPL Horizons:** vị trí biểu kiến Sun và Earth từ vị trí quan sát topocentric trên Mặt Trăng. https://ssd.jpl.nasa.gov/horizons/ ; hướng dẫn https://ssd.jpl.nasa.gov/horizons/manual.html
- **NASA/JPL SPICE/NAIF (tham khảo/mở rộng):** https://naif.jpl.nasa.gov/naif/

**Yêu cầu bắt buộc về dữ liệu:** ghi nguồn, phiên bản, độ phân giải, hệ tọa độ, mốc độ cao, đơn vị, thời gian UTC và vùng bao phủ. Không giả định hệ tọa độ địa lý Trái Đất áp dụng nguyên xi cho Mặt Trăng. Không giả định vùng DEM thiếu dữ liệu là địa hình bằng phẳng.

## 4. Kiến trúc và luồng xử lý

```text
Địa điểm + ngày giờ hạ cánh + thời lượng nhiệm vụ + yêu cầu kỹ thuật
                      |
           +----------+----------+
           |                     |
     LOLA DEM / LROC      JPL Horizons / SPICE
           |                     |
      terrain.py           astronomy.py
  Slope, Aspect, TRI       Sun AZ/EL, Earth AZ/EL
    Horizon Profile             theo thời gian
           +----------+----------+
                      |
                  visibility.py
           I_s(t), I_e(t), I_both(t)
                      |
                    metrics.py
       tỷ lệ, thời lượng, gián đoạn lớn nhất
                      |
                    scoring.py
              chuẩn hóa, MCDA/WSM
                      |
                 optimization.py
          lọc ràng buộc rồi xếp hạng
                      |
           bảng + biểu đồ + bản đồ 2D/3D
                      |
              validation.py (kiểm chứng)
```

### 4.1. Chuẩn dữ liệu trao đổi

Thống nhất ít nhất các bảng sau (có thể bổ sung cột):

- `sites.csv`: `site_id,latitude_deg,longitude_deg,height_m,slope_deg,aspect_deg,tri_value,tri_method,dem_source`
- `horizon.csv`: `site_id,azimuth_deg,horizon_elevation_deg,observer_height_m,coverage_status`
- `ephemeris.csv`: `site_id,time_utc,sun_az_deg,sun_el_deg,earth_az_deg,earth_el_deg`
- `visibility.csv`: `site_id,time_utc,sun_visible,earth_visible,both_visible`
- `scenarios.csv`: `site_id,landing_time_utc,mission_hours,sun_ratio_pct,earth_ratio_pct,both_ratio_pct,max_dark_hours,max_comm_gap_hours,slope_deg,tri_value,mcda_score,feasible,rejection_reasons`

Cần quy định mã địa điểm ổn định, UTC chuẩn ISO 8601, tất cả góc bằng **độ**, độ cao/khoảng cách bằng **mét**, thời lượng bằng **giờ**. Thiết kế schema, kiểm tra dữ liệu thiếu và lỗi trước khi tính.

## 5. Bộ công thức đầy đủ — Người 2 (GIS/địa hình)

### 5.1. Slope — Độ dốc

Với DEM và tọa độ phẳng địa phương `x` hướng Đông, `y` hướng Bắc:

\[
\beta = \arctan\left(\sqrt{\left(\frac{\partial z}{\partial x}\right)^2 + \left(\frac{\partial z}{\partial y}\right)^2}\right)
\]

Chuyển sang độ. Tính từ lưới DEM bằng thuật toán phù hợp (ví dụ Horn), sau khi bảo đảm khoảng cách lưới là mét. Tính thêm đặc trưng độ dốc trong **vùng tiếp đất**, không chỉ một pixel.

### 5.2. Aspect — Hướng sườn

Đặt `p = ∂z/∂x`, `q = ∂z/∂y`. Phương vị hướng dốc xuống:

\[
\alpha = \operatorname{atan2}(-p,-q) \pmod {360^\circ}
\]

Quy ước Bắc 0°, Đông 90°, Nam 180°, Tây 270°; xử lý điểm gần phẳng (aspect không xác định). Chuyển hệ tọa độ vùng cực sang hệ Đông–Bắc địa phương đúng cách.

### 5.3. TRI — Độ gồ ghề

Dùng **Riley TRI** (không nhầm với Wilson TRI):

\[
TRI = \sqrt{\sum_{i=1}^{n}(z_i-z_0)^2}
\]

Trong đó `z_0` là độ cao ô giữa, `z_i` là lân cận. Ghi rõ định nghĩa, kích thước cửa sổ và độ phân giải DEM; không so sánh TRI từ phương pháp hoặc cửa sổ khác nhau như thể tương đương.

### 5.4. Horizon Profile — Đường chân trời địa hình

Gần đúng phẳng ở khoảng cách nhỏ:

\[
\theta_i=\arctan\left(\frac{h_i-h_0}{d_i}\right),\qquad H(A)=\max_{i\text{ theo hướng }A}\theta_i
\]

Tính cho phương vị 0–360° với độ phân giải hướng cấu hình được; phạm vi tìm kiếm và độ cao quan sát cấu hình được. **Đối với tính toán chính nên dùng hình học vectơ 3D trên Mặt Trăng để xét độ cong**, không dùng gần đúng phẳng cho vật cản xa. Khi dữ liệu DEM không bao phủ hướng nhìn, đánh dấu chưa xác định chứ không mặc định `H = 0`.

**Đầu ra Người 2:** các raster slope/aspect/TRI, một profile `H(A)` cho từng điểm, thống kê vùng tiếp đất, lớp địa hình cho hiển thị 3D.

## 6. Bộ công thức đầy đủ — Người 1 (thiên văn, ánh sáng, liên lạc)

### 6.1. Vị trí Mặt Trời

\[
Sun(t)=(Az_s(t),El_s(t))
\]

Lấy `Sun (10)` từ JPL Horizons, Observer Table, vị trí topocentric trên Moon (301), quantity **Apparent AZ & EL**, hiệu chỉnh airless thích hợp, thời gian UTC và cùng quy ước phương vị với Horizon Profile.

### 6.2. Vị trí Trái Đất

\[
Earth(t)=(Az_e(t),El_e(t))
\]

Lấy `Earth (399)` với **cùng điểm quan sát và cùng chuỗi thời gian**. Kiểm tra dữ liệu trả về, cách khai báo tọa độ/độ cao và hệ quy chiếu thực tế.

### 6.3. Chỉ thị nhìn thấy Mặt Trời

\[
I_s(t)=\begin{cases}1,& El_s(t)>H(Az_s(t))\\0,&\text{ngược lại}\end{cases}
\]

### 6.4. Chỉ thị nhìn thấy Trái Đất

\[
I_e(t)=\begin{cases}1,& El_e(t)>H(Az_e(t))\\0,&\text{ngược lại}\end{cases}
\]

Hai công thức đang kiểm tra **tâm thiên thể** với đường chân trời. Có thể mở rộng xét đĩa thiên thể, độ cao anten, sai số DEM. `I_e = 1` chỉ biểu thị thông hướng hình học, **không bảo đảm chất lượng truyền vô tuyến**.

### 6.5. Tổng thời lượng

Với `N` khoảng thời gian không chồng lấn, mỗi khoảng dài `Δt`:

\[
T_s=\sum_{i=1}^{N}I_s(t_i)\Delta t
\]

\[
T_e=\sum_{i=1}^{N}I_e(t_i)\Delta t
\]

\[
T_{both}=\sum_{i=1}^{N}I_s(t_i)I_e(t_i)\Delta t
\]

**Không đếm thừa mẫu thời điểm cuối**; định nghĩa rõ trạng thái tại mẫu đại diện cho khoảng nào. Khuyến nghị kiểm tra độ nhạy khi giảm `Δt` và nội suy/thăm dò thời điểm chuyển trạng thái nếu cần.

### 6.6. Góc tới ánh sáng — mở rộng

\[
\cos(i)=\cos(Z_s)\cos(\beta)+\sin(Z_s)\sin(\beta)\cos(Az_s-A_n)
\]

\[
Z_s=90^\circ-El_s
\]

`β` là độ nghiêng mặt phẳng đang xét, `A_n` là phương vị hình chiếu pháp tuyến mặt phẳng; với tấm pin cần dùng hướng/nghiêng thực của **tấm pin**, không mặc định bằng địa hình. Nếu có dữ liệu bức xạ pháp tuyến `G_DNI`, có thể tính `G_surface = I_s × G_DNI × max(0, cos(i))`. Không suy ra điện năng thực nếu thiếu thông số hệ thống pin.

**Đầu ra Người 1:** chuỗi `Az/El`, `I_s`, `I_e`, `I_both`, `T_s`, `T_e`, `T_both` cho từng địa điểm và khoảng nhiệm vụ.

## 7. Bộ công thức đầy đủ — Người 3 (đánh giá, tối ưu, kiểm chứng)

### 7.1. Tỷ lệ chiếu sáng và liên lạc

\[
R_s=\frac{T_s}{T_{mission}}\times100\%,\qquad
R_e=\frac{T_e}{T_{mission}}\times100\%
\]

Khuyến nghị thêm:

\[
R_{both}=\frac{T_{both}}{T_{mission}}\times100\%
\]

### 7.2. Thời gian gián đoạn liên tục dài nhất

\[
D_{dark,max}=\max(D_{dark,1},\dots,D_{dark,n})
\]

\[
D_{comm,max}=\max(D_{comm,1},\dots,D_{comm,m})
\]

Tách các chuỗi liên tiếp có `I_s = 0` và `I_e = 0`, tính độ dài mỗi chuỗi theo timestamp; xử lý đúng gián đoạn ở mép đầu/cuối khoảng nhiệm vụ. Nếu không có gián đoạn, giá trị bằng 0.

### 7.3. MCDA — Weighted Sum Model

\[
F(p,t)=\sum_{i=1}^{n}w_i S_i(p,t), \quad \sum_iw_i=1,\quad 0\le S_i\le1
\]

Chuẩn hóa lợi ích (càng cao càng tốt):

\[
S_i=\frac{x_i-x_{min}}{x_{max}-x_{min}}
\]

Chuẩn hóa chi phí/rủi ro (càng thấp càng tốt):

\[
S_i=\frac{x_{max}-x_i}{x_{max}-x_{min}}
\]

Bốn tiêu chí **mặc định minh họa**:

| Tiêu chí | Hướng tốt | Trọng số |
|---|---|---:|
| Tỷ lệ chiếu sáng `R_s` | Cao | 0.35 |
| Tỷ lệ nhìn thấy Trái Đất `R_e` | Cao | 0.35 |
| Slope | Thấp | 0.20 |
| TRI | Thấp | 0.10 |

Các trọng số **không phải tiêu chuẩn NASA**. Cho phép người dùng thay đổi trọng số. Dùng các mốc chuẩn hóa được **cấu hình và giữ cố định giữa các lần so sánh**, tránh thay đổi điểm chỉ do thêm ứng viên. Khi `x_min = x_max`, dùng quy tắc được khai báo và thử nghiệm rõ ràng.

### 7.4. Tối ưu địa điểm + thời điểm có ràng buộc

\[
(p^*,t^*)=\underset{(p,t)\in\Omega}{\operatorname{argmax}}F(p,t)
\]

Tập `Ω` gồm các phương án đáp ứng các ngưỡng cấu hình được, ví dụ:

\[
R_s(p,t)\ge R_{s,min},\quad R_e(p,t)\ge R_{e,min}
\]

\[
Slope(p)\le Slope_{max},\quad D_{dark,max}(p,t)\le D_{allow}
\]

Có thể mở rộng ngưỡng TRI và `D_comm,max`. **Lọc phương án không đạt trước khi xếp hạng**, đồng thời lưu lý do bị loại. Nếu không có nghiệm khả thi, trả về thông báo phù hợp. Nghiệm tối ưu chỉ đúng trong tập các địa điểm và ngày đã khảo sát.

### 7.5. Kiểm chứng MAE — mô-đun validation, không dùng tính điểm

\[
MAE=\frac{1}{n}\sum_{i=1}^{n}|y_i-\hat y_i|
\]

Chỉ so sánh giá trị tham chiếu và giá trị mô hình **cùng định nghĩa, đơn vị, tọa độ và thời gian**. Horizons AZ/EL không phải giá trị tham chiếu đầy đủ cho thời lượng chiếu sáng đã xét địa hình. Với chuỗi 0/1, dùng thêm accuracy và sai lệch thời điểm chuyển trạng thái. Không kết luận "chính xác tuyệt đối" chỉ từ MAE nhỏ.

## 8. Yêu cầu giao diện sản phẩm cuối

**Chỉ bắt đầu giao diện sau khi mô hình tính toán cốt lõi chạy đúng và có kiểm thử.**

1. Bản đồ cực Nam Mặt Trăng: lớp ảnh LROC, DEM, slope, vị trí chọn.
2. Bảng điều khiển: chọn điểm/ngày giờ, thời lượng nhiệm vụ, bước lấy mẫu, ngưỡng, trọng số.
3. Biểu đồ: Sun/Earth elevation và góc chân trời; trạng thái sáng/tối và có/mất đường nhìn theo thời gian.
4. Bảng so sánh: `R_s`, `R_e`, `R_both`, `D_dark,max`, `D_comm,max`, slope, TRI, MCDA, trạng thái đạt/loại, lý do.
5. Bản đồ 3D từ DEM và (nếu có) ảnh LROC; vị trí robot; hướng Mặt Trời; thanh thời gian; bóng đổ được tính từ hình học, không chỉ là hiệu ứng trang trí.
6. Cảnh báo khi dữ liệu không đủ độ phân giải để đánh giá đá nhỏ, hố nhỏ hoặc khả năng tiếp đất thực tế.

## 9. Công nghệ và cấu trúc thư mục đề xuất

**Công nghệ:** Python, NumPy, Pandas, Rasterio/GDAL, PyProj, SciPy; lấy Horizons qua cách phù hợp (API/file xuất); Plotly; giao diện Streamlit; 3D bằng Plotly/PyVista/Three.js nếu phù hợp. Không thêm phụ thuộc nặng khi chưa cần.

```text
NASA_Lunar_Model/
├── PROJECT_REQUIREMENTS.md
├── README.md
├── requirements.txt
├── config.py
├── main.py
├── app.py
├── terrain.py
├── astronomy.py
├── visibility.py
├── metrics.py
├── scoring.py
├── optimization.py
├── validation.py
├── visualization.py
├── data/
│   ├── raw/
│   ├── processed/
│   └── demo/
└── tests/
```

Từng module phải có type hints, docstring, quy ước đơn vị, xử lý lỗi và unit test. Có thể tổ chức thành package nếu cần, nhưng phải nêu lý do. Lưu dữ liệu lớn ngoài Git khi phù hợp.

## 10. Kiểm thử khoa học và kỹ thuật

- Slope trên mặt phẳng phẳng, mặt phẳng nghiêng có độ dốc biết trước.
- TRI bằng 0 khi mọi ô bằng độ cao; kiểm tra trường hợp thiếu dữ liệu.
- Horizon Profile trên địa hình đơn giản có một vật cản đã biết góc.
- Tình huống `Sun EL > H` và `Sun EL <= H`; tương tự cho Earth.
- Trạng thái luôn có nắng / luôn tối; không có liên lạc / luôn có liên lạc.
- Tính khoảng tối dài nhất với gián đoạn đầu kỳ và cuối kỳ.
- Tổng trọng số MCDA bằng 1; xử lý tiêu chí không biến thiên.
- Loại phương án có điểm cao nhưng vi phạm ít nhất một ngưỡng.
- Không có ứng viên khả thi.
- Kiểm thử UTC, thời điểm cuối, đơn vị, hệ tọa độ và dữ liệu DEM khuyết.
- Đối chiếu với tài liệu/bộ tham chiếu phù hợp; công bố các giới hạn độ chính xác.

## 11. Kế hoạch triển khai từng giai đoạn

### Giai đoạn 1 — Thiết kế khung, dữ liệu và kiểm thử cơ bản

1. Xác định schema input/output, interface giữa các module, cấu hình đơn vị/hệ tọa độ.
2. Tạo cấu trúc dự án và môi trường Python.
3. Viết unit test và các hàm thuần đơn giản: tỷ lệ, gián đoạn, MCDA, lọc ràng buộc.
4. Viết `main.py` chạy một **demo được ghi nhãn** để chứng minh các module kết nối.

**Đầu ra:** project skeleton chạy được, README hướng dẫn cài đặt/test, không giao diện 3D.

### Giai đoạn 2 — Dữ liệu GIS thật

Chọn vùng nhỏ có DEM phù hợp, đọc metadata, tính slope/aspect/TRI/horizon và lưu đầu ra. Kiểm chứng một vài giá trị bằng tay.

### Giai đoạn 3 — Horizons thật và chuỗi khả kiến

Thiết lập observer topocentric trên Mặt Trăng, đồng bộ thời gian Sun/Earth, kiểm tra AZ/EL, kết hợp horizon tạo chuỗi 0/1.

### Giai đoạn 4 — Đánh giá và tối ưu nhiều địa điểm/ngày

Tính metrics từ mỗi kịch bản, kiểm tra ràng buộc, chuẩn hóa, chấm MCDA, xếp hạng và xuất lý do.

### Giai đoạn 5 — Kiểm chứng

Đối chiếu tham chiếu đúng đại lượng, unit test, báo cáo sai số và phân tích độ nhạy bước thời gian/trọng số.

### Giai đoạn 6 — Giao diện và trực quan hóa 3D

Tích hợp bảng, biểu đồ, bản đồ và mô hình địa hình; triển khai bóng đổ chỉ khi đã có thuật toán và kết quả kiểm chứng hợp lý.

## 12. Chỉ dẫn cho AI lập trình khi đọc file này

**Không cố viết toàn bộ dự án trong một lần.** Hãy bắt đầu với **Giai đoạn 1**:

1. Trình bày kiến trúc tối thiểu và luồng dữ liệu rõ ràng.
2. Tạo cấu trúc thư mục và file theo yêu cầu.
3. Thiết kế model/schema dữ liệu và cách kiểm tra tính hợp lệ.
4. Viết mã Python có thể chạy để kiểm tra tỷ lệ, thời gian gián đoạn, chuẩn hóa, MCDA và ràng buộc.
5. Thêm `pytest`, các trường hợp kiểm thử và lệnh chạy cụ thể.
6. Dùng dữ liệu **DEMO** được ghi nhãn, không gọi là kết quả NASA.
7. Chưa làm Streamlit, 3D hoặc tính năng AI.
8. Sau khi Giai đoạn 1 chạy đúng, nêu rõ dữ liệu thật cần có để sang Giai đoạn 2.

**Tiêu chuẩn hoàn thành:** Có code thực thi, có lệnh cài đặt, có lệnh kiểm thử, có kết quả đầu ra dự kiến và không che giấu phần chưa triển khai.
