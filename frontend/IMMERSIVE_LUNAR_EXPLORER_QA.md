# BÁO CÁO KIỂM THỬ TRẢI NGHIỆM KHÁM PHÁ MẶT TRĂNG 3D (IMMERSIVE LUNAR EXPLORER)
## Lunar Landing Site Explorer — NASA Moon South Pole

**Ngày kiểm định:** 13/11/2026  
**Phiên bản ứng dụng:** v1.0 (Phase 3.1)  
**Trạng thái kiểm thử:** **100% PASS (6/6 Bước kiểm tra đạt chuẩn)**  
**Console Logs:** **0 WebGL errors, 0 runtime crashes, 0 network failures**  
**Dữ liệu khoa học tích hợp:** NASA LOLA DEM (5 m/pixel & 40 m/pixel) + LROC Mosaic + JPL Horizons Ephemeris (DE421)

---

## 1. TỔNG QUAN KIẾN TRÚC TRẢI NGHIỆM 3 CẤP ĐỘ DỮ LIỆU LIÊN TỤC

Hệ thống được thiết kế theo 3 tầng hiển thị liên tục (3-Tier Hierarchical Exploration Architecture) mang lại cảm giác chân thực như một nhà du hành vũ trụ đang tiếp cận từ quỹ đạo xuống vùng cực Nam Mặt Trăng:

1. **Tier 1 — Orbital View (Toàn cảnh Mặt Trăng từ Không gian):**
   - Quả cầu Mặt Trăng 3D hình cầu vật lý hoàn chỉnh với kết cấu quang học NASA LROC độ nét cao.
   - Chiếu sáng thời gian thực theo vector Mặt Trời thực tế từ JPL Horizons (`sun_az = 171.524°`, `sun_el = 1.176°`).
   - Mặt Trời và Trái Đất là các thiên thể 3D độc lập trong không gian thế giới (world space), không phải hình dán 2D cố định trên màn hình.

2. **Tier 2 — South Pole Zoom (Tiếp cận Vùng Cực Nam 16 km × 16 km):**
   - Bay cinematic mượt mà từ quỹ đạo xuống bề mặt vùng cực Nam.
   - Lưới địa hình hình học 3D thực tế giải mã từ NASA LOLA DEM $384 \times 384$ điểm độ cao, thể hiện rõ các vành miệng hố va chạm khổng lồ (Shackleton, de Gerlache, Crater C), các sống núi và vùng bóng tối vĩnh cửu (PSRs).
   - Hệ thống ghim định vị các ứng viên hạ cánh (C86, C1601, C1121, C2081,...) cắm chính xác trên bề mặt lưới DEM cùng vành đai vĩ độ ($88^\circ\text{S}$, $89^\circ\text{S}$, $89.5^\circ\text{S}$).
   - Tùy chọn phóng đại phương đứng khoa học: $1.0\times$ (tỷ lệ thật 1:1), $1.5\times$, $2.0\times$, $4.0\times$.

3. **Tier 3 — Surface View (Tầm mắt Người trên Bề mặt tại C86):**
   - Camera hạ độ cao xuống đúng tầm mắt người ($1.7\text{ m}$) bám sát dữ liệu vi địa hình NASA LOLA độ phân giải siêu cao $5\text{ m/pixel}$ tại khu vực đỉnh sống núi C86.
   - Cao độ điểm bãi đáp C86 được khớp toán học chuẩn xác $863.79\text{ m}$ (sai số $< 3\text{ mm}$ so với `candidates.json` $863.786\text{ m}$).
   - Kết cấu regolith Mặt Trăng vi mô với hố va chạm nhỏ, sóng cát và bóng đổ xiên dài đặc trưng của vùng cực.
   - Mô phỏng tỷ lệ thực tế: Cột định vị bãi đáp C86 (khoảng cách $\approx 120\text{ m}$), mô hình tỷ lệ tàu đổ bộ Artemis ($\approx 3.8\text{ m}$), phi hành gia ($\approx 1.8\text{ m}$).
   - Mặt Trời Horizons thấp là là sát đường chân trời địa phương ($1.2^\circ$).
   - Cho phép người dùng đi bộ khám phá bằng bàn phím (`W, A, S, D` + `Shift` để chạy nhanh) và quan sát toàn cảnh $360^\circ$.

---

## 2. HỆ THỐNG 6 NÚT ĐIỀU HƯỚNG BÊN PHẢI (GÓC NHÌN CAMERA)

Khu vực điều khiển camera bên phải được chuẩn hóa đúng 6 nút thao tác trực quan:

| # | Nút thao tác | Chức năng & Phản hồi |
|---|---|---|
| **1** | **Toàn cảnh Mặt Trăng** | Bay camera mượt mà ra ngoài không gian, quan sát toàn bộ Mặt Trăng hình cầu, Mặt Trời và Trái Đất. |
| **2** | **Zoom đến Cực Nam** | Chuyến bay hạ dần độ cao từ quỹ đạo vào trung tâm nghiên cứu vùng cực Nam ($16\text{ km} \times 16\text{ km}$). |
| **3** | **Tìm vị trí / ứng viên** | Camera phóng to trực diện vào ghim ứng viên đã chọn (mặc định C86), hiển thị thẻ chỉ số cao độ và độ dốc. |
| **4** | **Khám phá tại đây** | Hạ camera xuống độ cao tầm mắt $1.7\text{ m}$ ngay trên bề mặt DEM $5\text{ m/pixel}$ tại ứng viên C86. |
| **5** | **Quay về góc nhìn bề mặt** | Phục hồi góc nhìn toàn cảnh đường chân trời bề mặt từ vị trí người quan sát. |
| **6** | **Reset camera** | Đặt lại góc nhìn và khoảng cách mặc định tương ứng với chế độ xem hiện tại. |
