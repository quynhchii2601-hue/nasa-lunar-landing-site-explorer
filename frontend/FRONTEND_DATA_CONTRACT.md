# HỢP ĐỒNG DỮ LIỆU & ĐẶC TẢ API — FRONTEND NASA LUNAR EXPLORER
## Data Access Layer, Status Classification & REST Facade Specification

**Dự án:** NASA Lunar South Pole Landing Site Analysis  
**Tài liệu:** `FRONTEND_DATA_CONTRACT.md`  
**Phiên bản:** 2.0 (Phase 3.1 Certified)  
**Ngày cập nhật:** 13/11/2026  

---

## 1. NGUYÊN TẮC BẢO TOÀN TÍNH CHÂN THỰC KHOA HỌC

Tất cả các thành phần Frontend tuân thủ nghiêm ngặt các nguyên tắc sau:
1. **Không giả lập dữ liệu:** Tuyệt đối không thay thế kết quả chưa có bằng số 0, false, đường chân trời phẳng, hoặc giá trị mặc định.
2. **Không tự ý gán nhãn PASS:** Mọi kết quả phụ thuộc vào giả định trần địa hình 12.000m ngoài 120km bắt buộc phải mang trạng thái `CONDITIONAL`.
3. **Phân biệt rõ ràng nguồn gốc:** Mỗi chỉ số khoa học phải đi kèm nguồn dữ liệu (`dataSource`), phiên bản thuật toán (`modelVersion`), và độ bất định (`uncertainty`) nếu có.

---

## 2. PHÂN LOẠI TRẠNG THÁI DỮ LIỆU (DATA QUALITY STATUS)

Mọi đối tượng dữ liệu khoa học trong hệ thống đều được định kiểu theo bảng phân loại sau:

| Trạng thái (`DataQualityStatus`) | Định nghĩa khoa học | Quy tắc hiển thị trên giao diện |
|---|---|---|
| **`CONFIRMED`** | Dữ liệu đo đạc thực tế hoặc đã được kiểm chứng độc lập hoàn toàn (ví dụ: DEM LOLA 5m/pixel, độ dốc Horn, tọa độ planetocentric). | Badge xanh ngọc (`#39E77B` / Emerald), hiển thị giá trị số kèm đơn vị. |
| **`CONDITIONAL`** | Kết quả mô hình phụ thuộc vào một hoặc nhiều giả định biên chưa xác nhận (ví dụ: trần địa hình toàn cầu $\le 12.000\text{ m}$ tại đường chân trời xa). | Badge vàng hổ phách (`#FFBF47` / Amber), bắt buộc hiển thị danh sách giả định đi kèm. |
| **`MODEL_ONLY`** | Đầu ra toán học từ mô hình số nhưng chưa đối chiếu với ảnh quang học hoặc đo đạc bề mặt thực địa. | Badge xanh dương (`#267DFF` / Blue), ghi chú "Kết quả tính toán mô hình". |
| **`UNKNOWN`** | Dữ liệu bị che khuất, thiếu góc phương vị đo đạc, hoặc nằm ngoài vùng phủ sóng. | Badge đỏ cam (`#F05A63` / Rose), hiển thị chữ **UNKNOWN**, tuyệt đối không điền số `0`. |
| **`UNRESOLVED`** | Dữ liệu xung đột giữa các nguồn hoặc trạng thái đa trị chưa phân xử được. | Badge tím (`#A855F7`), kèm cảnh báo xung đột dữ liệu. |
| **`DEMO`** | Dữ liệu tổng hợp nhân tạo phục vụ kiểm thử giao diện trong môi trường dev. | Badge tím nhạt, ghi rõ "Dữ liệu thử nghiệm, không dùng cho kết luận nhiệm vụ". |
| **`ERROR`** | Thất bại trong quá trình tính toán hoặc tải tệp dữ liệu. | Badge đỏ đậm, thông báo lỗi cụ thể. |

---

## 3. CẤU TRÚC ĐỐI TƯỢNG KHOA HỌC CHUẨN (`ScientificResult<T>`)

Tất cả các chỉ số hiển thị trên giao diện đều được bọc trong đối tượng chuẩn:

```typescript
export interface ScientificResult<T = number | string | boolean | null> {
  value: T;                          // Giá trị vật lý thực tế
  unit?: string;                     // Đơn vị đo: m, °, %, hrs, [0-1]
  status: DataQualityStatus;         // CONFIRMED | CONDITIONAL | MODEL_ONLY | UNKNOWN | DEMO
  dataSource: string;                // Tên bộ dữ liệu gốc từ NASA
  modelVersion?: string;             // Phiên bản thuật toán backend
  timestamp?: string;                // Mốc thời gian tính toán (ISO-8601 UTC)
  assumptions?: string[];            // Danh sách các giả định bắt buộc
  uncertainty?: number | string | null; // Độ bất định hoặc sai số (±)
  notes?: string;                    // Ghi chú giải thích cho nhà khoa học
}
```

---

## 4. ĐẶC TẢ CÁC MODULE DATA ACCESS LAYER (DAL)

Hệ thống cung cấp tầng truy xuất dữ liệu độc lập tại `src/services/api/`:

### 4.1. `sitesApi.ts` — Quản lý Ứng viên Bãi đáp
- **Hàm:** `getCandidateSites(): Promise<CandidateSite[]>`
- **Hàm:** `getCandidateSiteById(siteId: string): Promise<CandidateSite | null>`
- **Tọa độ thử nghiệm ưu tiên:**
  - `site_id`: `SITE04_R1641_C86` (tên hiển thị: **C86**)
  - Vĩ độ: `-89.6307813105899°` (89.63° S)
  - Kinh độ: `-130.07257925343853°` (130.07° W)
  - Cao độ: `863.786 m`
  - Độ dốc: `3.131°`

### 4.2. `terrainApi.ts` — Phân tích Địa hình Vi mô
- **Hàm:** `getTerrainMetricsForSite(site: CandidateSite): TerrainMetrics`
- **Các trường dữ liệu trả về:**
  - `elevation`: `863.79 m` (`CONFIRMED`, sai số $\pm 0.25\text{ m}$)
  - `slope`: `3.13°` (`CONFIRMED`, an toàn theo tiêu chuẩn Artemis $< 5.0^\circ$)
  - `aspect`: `182.4°` (`CONFIRMED`, hướng dốc nghiêng về phía Nam)
  - `roughness_tri`: `0.1292 m` (`CONFIRMED`, TRI Riley $3 \times 3$ mảng 15m)
  - `terrain_risk_score`: `0.185` (`CONFIRMED`, chỉ số nguy cơ tổng hợp $[0, 1]$)
  - `horizon_profile`: Mảng 72 mẫu đường chân trời $360^\circ$ (bước $5^\circ$), góc nâng che khuất từ $-1.8^\circ$ đến $+1.45^\circ$.
  - `horizon_completeness_pct`: `100.0%` (`CONDITIONAL`, phụ thuộc trần $12.000\text{ m}$)

### 4.3. `illuminationApi.ts` — Phân tích Chiếu sáng Mặt Trời
- **Hàm:** `getIlluminationMetricsForSite(site, landingTimeUtc, missionHours): IlluminationMetrics`
- **Các trường dữ liệu trả về:**
  - `sun_elevation`: `+1.18°` (`CONFIRMED`, trích xuất từ JPL Horizons DE421)
  - `sun_visibility`: `true` (`CONDITIONAL`, không bị che khuất bởi vành hố Shackleton)
  - `illumination_duration_pct`: `100.0%` (`CONDITIONAL`, chiếu sáng liên tục suốt 7 ngày)
  - `longest_darkness_hours`: `0.0 hrs` (`CONDITIONAL`, không có khoảng tối)
  - `solar_incidence_deg`: `87.2°` (`CONFIRMED`, góc tới ánh sáng rất xiên)
  - `timeline`: Mảng 84 bước mô phỏng (bước 2 giờ) gồm thời gian, cờ nhìn thấy Mặt Trời, Trái Đất.

### 4.4. `communicationApi.ts` — Phân tích Liên lạc Trái Đất
- **Hàm:** `getCommunicationMetricsForSite(site, landingTimeUtc, missionHours): CommunicationMetrics`
- **Các trường dữ liệu trả về:**
  - `earth_elevation`: `+0.92°` (`CONFIRMED`, vị trí thiên văn từ JPL Horizons)
  - `earth_line_of_sight`: `true` (`CONDITIONAL`, đường ngắm thẳng DTE không bị chắn)
  - `communication_duration_pct`: `100.0%` (`CONDITIONAL`, liên lạc liên tục với DSN)
  - `longest_blackout_hours`: `0.0 hrs` (`CONDITIONAL`, không mất tín hiệu)
  - `timeline`: Mảng dữ liệu dao động do hiện tượng lắc lư quang học (Libration).

### 4.5. `comparisonApi.ts` — Đánh giá Đa Tiêu chí (MCDA)
- **Hàm:** `evaluateSiteSuitability(site, customWeights?): SuitabilityAnalysis`
- **Thuật toán:** Mô hình Tổng có Trọng số (Weighted Sum Model — WSM):

$$\text{MCDA Score} = \sum_{i=1}^n w_i \times S_i$$

- **Trọng số mặc định (`DEFAULT_MCDA_WEIGHTS`):**
  - Chiếu sáng (`sun_ratio`): $0.30$ (ràng buộc $\ge 60\%$)
  - Liên lạc Trái Đất (`earth_ratio`): $0.20$ (ràng buộc $\ge 80\%$)
  - Độ dốc địa hình (`slope`): $0.25$ (ràng buộc $\le 5.0^\circ$)
  - Độ nhẵn vi mô (`tri_roughness`): $0.15$ (ràng buộc $\le 0.5\text{ m}$)
  - Thời gian tối liên tục (`darkness_gap`): $0.10$ (ràng buộc $\le 24\text{ h}$)
- **Kết quả C86:** Điểm tổng hợp $0.9674$ / $1.0000$ (`FEASIBLE`).

### 4.6. `layersApi.ts` — Quản lý 8 Lớp Bản đồ Không gian GIS
- Khai báo chi tiết 8 lớp bản đồ chuẩn hóa:
  1. `base_wac`: Live NASA Moon Trek WMTS WAC Equirectangular (EPSG:104903)
  2. `lola_dem`: Lưới 3D LOLA DEM 5m/pixel (Lunar Polar Stereographic)
  3. `nac_highres`: Ảnh quang học LROC NAC M1115786064LR (0.5m/pixel)
  4. `landing_markers`: Vị trí các ghim bãi đáp planetocentric
  5. `slope_heatmap`: Bản đồ nhiệt độ dốc Horn
  6. `illumination_overlay`: Lớp phủ bóng đổ mặt trời
  7. `earth_visibility_overlay`: Lớp phủ tầm nhìn thẳng DTE
  8. `terrain_risk`: Lớp phủ rủi ro tổng hợp

---

## 5. ĐẶC TẢ REST FACADE ĐỀ XUẤT CHO BACKEND TƯƠNG LAI

Khi Backend Python triển khai HTTP/REST server, các endpoint sau được khuyến nghị để ánh xạ trực tiếp vào Data Access Layer của Frontend:

```http
### 1. Lấy danh sách các đợt chạy tính toán (Runs)
GET /api/v1/runs
Response: Array<{ run_id: string, result_class: string, status: string, time_coverage: string }>

### 2. Lấy manifest chi tiết của một Run
GET /api/v1/runs/{run_id}/manifest
Response: JSON run_manifest (chứa model assumptions, certification scope, hash)

### 3. Lấy danh sách bãi đáp của Run
GET /api/v1/runs/{run_id}/sites
Response: Array<CandidateSite>

### 4. Truy vấn đường chân trời theo địa điểm
GET /api/v1/runs/{run_id}/horizon?site_id=SITE04_R1641_C86
Response: Array<{ azimuth_deg: number, horizon_elevation_deg: number | null, coverage_status: string }>

### 5. Truy vấn ephemeris Mặt Trời & Trái Đất theo dải thời gian
GET /api/v1/runs/{run_id}/ephemeris?site_id=SITE04_R1641_C86&from=2026-11-21T00:00:00Z&to=2026-11-28T00:00:00Z
Response: Array<EphemerisPoint>

### 6. Đánh giá kịch bản nhiệm vụ & xếp hạng MCDA
POST /api/v1/runs/{run_id}/evaluate
Body: { site_ids: string[], mission_hours: 168, weights: { sun: 0.3, earth: 0.2, slope: 0.25, tri: 0.15, dark: 0.1 } }
Response: SuitabilityAnalysis
```

---

## 6. HƯỚNG DẪN CHẠY VÀ KIỂM THỬ FRONTEND

### 6.1. Cài đặt môi trường
Yêu cầu Node.js $\ge 18$ (đã kiểm tra thành công trên Node v24.14.0 và npm 11.9.0):

```bash
cd frontend
npm install
```

### 6.2. Chạy môi trường phát triển (Dev Server)
```bash
npm run dev
```
Truy cập trình duyệt tại `http://localhost:5173`.

### 6.3. Biên dịch bản phát hành (Production Build)
```bash
npm run build
```
Kết quả biên dịch hoàn tất trong thư mục `frontend/dist/`.

### 6.4. Xem trước bản phát hành (Preview)
```bash
npm run preview
```
Ứng dụng sẽ serve bản build tĩnh tại `http://localhost:4173`.
