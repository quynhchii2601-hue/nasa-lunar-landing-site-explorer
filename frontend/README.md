# NASA Lunar South Pole Landing Site Explorer (Frontend)

Ứng dụng trực quan hóa 3D không gian địa lý và phân tích khoa học hỗ trợ lựa chọn địa điểm đổ bộ tại vùng cực Nam Mặt Trăng (Chương trình NASA Artemis).

## 1. Tính năng nổi bật

- **3D Geospatial Engine (CesiumJS):**
  - Quả cầu Mặt Trăng vật lý hoàn chỉnh với **Moon Ellipsoid IAU chuẩn xác ($R = 1.737.400\text{ m}$)**, không dùng WGS84 Trái Đất.
  - Tích hợp luồng tile trực tiếp từ máy chủ **NASA Moon Trek WMTS** (LRO WAC 303 PPD) và bộ đệm offline chất lượng cao.
  - Công cụ đo khoảng cách trắc địa trực tiếp trên bề mặt Mặt Trăng (`EllipsoidGeodesic`).
  - Định vị tọa độ thiên văn của Mặt Trời và Trái Đất từ dữ liệu **NASA JPL Horizons DE421**.
- **Lưới Vi Địa hình Thực tế (LOLA 5m/pixel DEM):**
  - Mô phỏng địa hình 3D thực tế giải mã từ dữ liệu NASA LOLA DEM ($384 \times 384$ điểm độ cao).
  - Tùy chỉnh hệ số phóng đại phương đứng: $1.0\times$ (tỷ lệ thật 1:1), $1.5\times$, $2.0\times$, $4.0\times$.
  - Chế độ khám phá tầm mắt người ($1.7\text{ m}$) tại bãi đáp C86 (-89.63° S, -130.07° E), cao độ thực $863.79\text{ m}$.
- **Hệ thống 3 Trang Chính & Quản lý Lớp GIS:**
  - **Trang 1 — Lunar Explorer (Trang chủ):** Quả cầu 3D tương tác toàn màn hình, thanh công cụ 8 chức năng bên trái, bảng chỉ số khoa học bên phải, timeline điều khiển mô phỏng thời gian có hỗ trợ chuyển múi giờ UTC / Local ICT.
  - **Trang 2 — Site Analysis (Phân tích chi tiết):** Khung nhìn địa hình 3D bãi đáp kết hợp 5 tab khoa học chuyên sâu với Apache ECharts (Đường chân trời 360°, đường cong chiếu sáng 168h, liên lạc Trái Đất DTE, mô hình MCDA WSM và chất lượng dữ liệu).
  - **Trang 3 — Compare Sites (So sánh bãi đáp):** So sánh đa chỉ số giữa các bãi đáp ứng viên với biểu đồ radar, biểu đồ cột nhóm và bảng ma trận đối chiếu.
  - **GIS Layer Manager:** Quản lý bật/tắt và độ trong suốt của 8 lớp bản đồ không gian.
- **Tính Trung thực Khoa học (Scientific Rigor):**
  - Phân loại trạng thái dữ liệu nghiêm ngặt: `CONFIRMED`, `CONDITIONAL` (giả định trần 12.000m), `MODEL_ONLY`, `UNKNOWN`.
  - Không tự ý chuyển giá trị rỗng thành 0 hoặc gán nhãn xanh PASS cho kết quả chưa kiểm chứng.

---

## 2. Công nghệ sử dụng

- **React 18** + **TypeScript** + **Vite 5**
- **Tailwind CSS** + **Lucide React**
- **CesiumJS 1.147** (`vite-plugin-cesium`)
- **Three.js 0.169**
- **Apache ECharts 6.1** + **echarts-for-react**
- **Zustand 5.1**

---

## 3. Hướng dẫn chạy và kiểm thử

### Cài đặt thư viện
```bash
cd frontend
npm install
```

### Chạy máy chủ phát triển (Dev Server)
```bash
npm run dev
```
Mở trình duyệt tại: `http://localhost:5173`

### Biên dịch bản phát hành (Production Build)
```bash
npm run build
```
Thư mục xuất xưởng: `frontend/dist/`

### Xem trước bản build tĩnh (Preview)
```bash
npm run preview
```
Mở trình duyệt tại: `http://localhost:4173`

---

## 4. Tài liệu kiến trúc & Hợp đồng dữ liệu

- [Kiến trúc Frontend chi tiết (FRONTEND_ARCHITECTURE.md)](FRONTEND_ARCHITECTURE.md)
- [Hợp đồng dữ liệu & Phân loại chất lượng (FRONTEND_DATA_CONTRACT.md)](FRONTEND_DATA_CONTRACT.md)
- [Đặc tả yêu cầu phần mềm Frontend (FRONTEND_SRS.md)](FRONTEND_SRS.md)
- [Đặc tả Backend Python API](../backend/ALGORITHM_AND_DATA_API.md)
