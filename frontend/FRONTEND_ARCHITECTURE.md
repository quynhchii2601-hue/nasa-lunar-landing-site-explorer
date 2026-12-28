# KIẾN TRÚC FRONTEND — NASA LUNAR SOUTH POLE LANDING SITE ANALYSIS
## Lunar South Pole Explorer · Phase 3.1 & Production Release

**Dự án:** NASA Lunar South Pole Landing Site Analysis  
**Phiên bản:** v2.0 (Scientific 3D Explorer & Mission Control Promax)  
**Tác giả:** Senior Frontend Engineer & 3D GIS Engineer  
**Ngày cập nhật:** 13/11/2026  

---

## 1. TỔNG QUAN HỆ THỐNG VÀ NGUYÊN TẮC THIẾT KẾ

Ứng dụng **Lunar South Pole Explorer** được thiết kế phục vụ nghiên cứu, phân tích và so sánh các địa điểm hạ cánh tiềm năng tại cực Nam Mặt Trăng cho chương trình NASA Artemis.

### 1.1. Triết lý thiết kế (UI/UX Promax & Scientific Mission Control)
- **NASA Mission Control kết hợp Scientific 3D Explorer:** Nền không gian sâu (`#07111F`), điểm nhấn Cyan (`#00F0FF`) cho tương tác và tọa độ, màu vàng (`#FDE047`) cho dữ liệu Mặt Trời, màu xanh dương (`#38BDF8`) cho Trái Đất và liên lạc vô tuyến, màu đỏ/cam (`#F87171`) chỉ dùng khi cảnh báo rủi ro địa hình.
- **Trực quan hóa không gian 3D làm trọng tâm:** Không biến trang chủ thành một dashboard ngập tràn bảng biểu; Mặt Trăng 3D hình cầu vật lý hoàn chỉnh ở vị trí trung tâm, cho phép tương tác tự do, bay lượn camera, đo đạc và phóng to chi tiết địa hình thực.
- **Tính trung thực khoa học (Scientific Integrity):** Phân định rạch ròi giữa dữ liệu đã kiểm chứng (`CONFIRMED`), kết quả phụ thuộc giả định trần địa hình 12.000m (`CONDITIONAL`), mô hình thuần túy (`MODEL_ONLY`), dữ liệu thiếu (`UNKNOWN`) và dữ liệu thử nghiệm (`DEMO`). Không bao giờ tự động chuyển giá trị rỗng thành 0 hoặc gán nhãn xanh PASS cho các kết quả chưa được xác minh.

---

## 2. CÔNG NGHỆ & THƯ VIỆN CỐT LÕI

| Thành phần | Công nghệ lựa chọn | Mục đích sử dụng |
|---|---|---|
| **Core Framework** | React 18 + TypeScript + Vite 5 | Hiệu năng render cao, kiểu dữ liệu tĩnh nghiêm ngặt, build bundle siêu tốc. |
| **Styling & Design System** | Tailwind CSS + Lucide Icons | Giao diện không gian hiện đại, floating panels, thanh công cụ bán trong suốt (glassmorphism tinh tế). |
| **Primary 3D Geospatial Engine** | **CesiumJS (v1.147)** | Engine không gian địa lý chính, quản lý quả cầu Mặt Trăng với ellipsoid tùy biến, tọa độ planetocentric, stream live WMTS và công cụ đo đạc trắc địa. |
| **High-Res Micro-Terrain Engine** | **Three.js (v0.169)** | Engine hiển thị lưới vi địa hình LOLA 5m/pixel ($384 \times 384$ điểm), normal mapping, bóng đổ vật lý thời gian thực và góc nhìn tầm mắt người ($1.7\text{ m}$). |
| **Scientific Data Visualization** | **Apache ECharts (v6.1)** | Biểu đồ đường chân trời 360°, đường cong góc nâng Mặt Trời/Trái Đất 168 giờ, biểu đồ radar đa tiêu chí và biểu đồ cột so sánh. |
| **State Management** | **Zustand (v5.1)** | Quản lý state toàn cục phản ứng nhanh: địa điểm được chọn, mốc thời gian UTC, lớp bản đồ GIS, chế độ xem camera và thước đo trắc địa. |

---

## 3. KIẾN TRÚC ĐỊA LÝ 3D & ELLIPSOID MẶT TRĂNG (LUNAR GEODESY)

### 3.1. Quy tắc Ellipsoid Mặt Trăng bắt buộc
CesiumJS mặc định sử dụng ellipsoid WGS84 của Trái Đất (bán kính $R = 6.378.137\text{ m}$). Ứng dụng **bắt buộc** khởi tạo và sử dụng ellipsoid Mặt Trăng theo chuẩn quốc tế IAU / NASA PDS:

$$\text{Moon Ellipsoid: } R_x = R_y = R_z = 1.737.400,0\text{ m}$$

```typescript
// services/cesiumMoonHelper.ts
export const MOON_RADIUS_METERS = 1737400.0;
export const MoonEllipsoid = new Cesium.Ellipsoid(
  MOON_RADIUS_METERS,
  MOON_RADIUS_METERS,
  MOON_RADIUS_METERS
);
```

Mọi phép biến đổi tọa độ từ kinh vĩ độ sang Cartesian 3D, camera flight, và phép tính khoảng cách trắc địa (`EllipsoidGeodesic`) đều truyền tường minh `MoonEllipsoid`.

### 3.2. Đo đạc khoảng cách trắc địa trên Mặt Trăng (Geodesic Measurement)
Công cụ thước đo trắc địa trên thanh công cụ bên trái sử dụng công thức trắc địa trên hình cầu Mặt Trăng:
```typescript
export function calculateMoonGeodesicDistance(lat1, lon1, lat2, lon2): number {
  const carto1 = Cesium.Cartographic.fromDegrees(lon1, lat1, 0);
  const carto2 = Cesium.Cartographic.fromDegrees(lon2, lat2, 0);
  const geodesic = new Cesium.EllipsoidGeodesic(carto1, carto2, MoonEllipsoid);
  return geodesic.surfaceDistance; // mét
}
```

---

## 4. HỆ THỐNG TRẢI NGHIỆM ĐA TẦNG (MULTI-TIER EXPLORATION PIPELINE)

Hệ thống cho phép người dùng chuyển đổi mượt mà giữa các cấp độ hiển thị không gian:

```
+-----------------------------------------------------------------------+
| TIER 1: QUẢ CẦU CESIUMJS (Orbital View & Moon Trek WMTS Stream)       |
| - Bán kính 1.737,4 km (IAU Moon Ellipsoid)                            |
| - Lớp ảnh toàn cầu NASA Moon Trek WAC (303 PPD)                       |
| - Ghim vị trí các bãi đáp (C86, C966, C1121, C1601, C2081,...)       |
| - Mặt Trời và Trái Đất xuất hiện trong không gian thế giới           |
+-----------------------------------------------------------------------+
                                  |
            [Fly-to South Pole / Phóng to bề mặt]
                                  v
+-----------------------------------------------------------------------+
| TIER 2: LƯỚI ĐỊA HÌNH VI MÔ LOLA 5M (South Pole LOLA DEM Mesh)        |
| - Dữ liệu thực từ Site04_final_adj_5mpp_surf.tif (384 × 384 điểm)     |
| - Phóng đại thẳng đứng 1.0x (chuẩn 1:1), 1.5x, 2.0x, 4.0x             |
| - Kết hợp ảnh quang học LROC NAC và bản đồ pháp tuyến normal map       |
| - Lớp phủ bản đồ độ dốc (Slope Heatmap) và cao độ (Elevation Colormap)|
+-----------------------------------------------------------------------+
                                  |
                [Khám phá tầm mắt / Surface Horizon]
                                  v
+-----------------------------------------------------------------------+
| TIER 3: TẦM MẮT PHI HÀNH GIA (Surface Eye-Level 1.7m at C86)          |
| - Độ cao mắt người 1.7m bám sát độ cao thực tế 863.79m tại C86        |
| - Mô hình tỷ lệ tàu đổ bộ Artemis (~3.8m) và phi hành gia (~1.8m)     |
| - Mặt Trời Horizons chiếu là là mặt đất ở góc cực thấp (+1.18°)       |
+-----------------------------------------------------------------------+
```

---

## 5. CẤU TRÚC BA TRANG CHÍNH & CÁC PANEL CHỨC NĂNG

### Trang 1 — Lunar Explorer (Trang chủ)
- **Viewport 3D toàn màn hình:** Mặt Trăng 3D hình cầu hoàn chỉnh chiếm vị trí trung tâm, cho phép xoay tự do, zoom, pan.
- **Thanh điều hướng Header:** Logo NASA, tiêu đề hệ thống, các tab điều hướng, badge nguồn dữ liệu và nút Settings.
- **Thanh công cụ bên trái (8 công cụ):**
  1. *Rotate / Orbit:* Điều khiển xoay tự do.
  2. *Zoom In / Zoom Out:* Phóng to / thu nhỏ camera.
  3. *Fly to South Pole:* Bay cinematic tới bãi đáp C86 (-89.63° S, -130.07° E).
  4. *Select Landing Site:* Chọn địa điểm bãi đáp.
  5. *Measure Distance:* Đo khoảng cách trắc địa giữa hai điểm trên bề mặt Mặt Trăng.
  6. *Toggle Terrain:* Chuyển đổi giữa Quả cầu Cesium, Lưới LOLA 5m DEM và Tầm mắt bề mặt.
  7. *Toggle Imagery:* Đổi lớp ảnh bề mặt: LROC Quang học / Bản đồ cao độ / Bản đồ độ dốc.
  8. *Reset Camera:* Đặt lại góc nhìn không gian mặc định.
- **Bảng thông số bên phải (Floating Metric Panel):**
  - Hiển thị tên địa điểm, vĩ độ, kinh độ, cao độ, độ dốc, chiếu sáng và liên lạc.
  - Mỗi chỉ số đi kèm đơn vị và badge chất lượng dữ liệu (`CONFIRMED`, `CONDITIONAL`).
  - Nút bấm **View Detailed Analysis** chuyển mượt sang Trang 2.
- **Thanh Timeline dưới cùng:**
  - Lịch chọn ngày, thanh trượt thời gian 0–168 giờ (7 ngày nhiệm vụ).
  - Điều khiển Play/Pause và tốc độ mô phỏng (1x, 5x, 15x, 60x).
  - Nút chuyển đổi múi giờ linh hoạt: **UTC** (chuẩn khoa học) vs **Local (ICT / UTC+7)**.
  - Thẻ hiển thị trực tiếp góc phương vị và góc nâng của Mặt Trời và Trái Đất.

### Trang 2 — Site Analysis (Phân tích Chi tiết)
- **Bên trái (45%):** Mô hình địa hình 3D tương tác của bãi đáp được chọn với độ cao thực từ LOLA DEM và ảnh quang học LROC NAC.
- **Bên phải (55%):** 5 tab phân tích chuyên sâu tích hợp biểu đồ Apache ECharts:
  1. *Tab Terrain:* Cao độ, độ dốc, hướng dốc, TRI Riley, biểu đồ đường chân trời 360° (Horizon Obstruction Profile).
  2. *Tab Illumination:* Góc nâng Mặt Trời, tỷ lệ chiếu sáng, thời gian tối tối đa, góc tới quang học và biểu đồ đường cong chiếu sáng 168 giờ.
  3. *Tab Earth Communication:* Góc nâng Trái Đất, tầm nhìn thẳng Earth LOS, gián đoạn liên lạc tối đa và biểu đồ dao động do hiệu ứng lắc lư (Libration).
  4. *Tab Landing Suitability:* Điểm số MCDA (Weighted Sum Model), biểu đồ Radar 5 tiêu chí, thanh trượt điều chỉnh trọng số tương tác và bảng phân tích yếu tố rủi ro.
  5. *Tab Data Quality:* Báo cáo nguồn gốc dữ liệu PDS, độ phân giải DEM/NAC, phiên bản thuật toán, các giả định mô hình và danh sách tham số chưa xác định (`UNKNOWN`).

### Trang 3 — Compare Sites (So sánh Địa điểm)
- Bộ chọn nhiều bãi đáp đồng thời (C86, C966, C1121, C1601, C2081, C2301,...).
- Biểu đồ đa đường Radar (Multi-series Radar Chart) đối chiếu hồ sơ các ứng viên.
- Biểu đồ cột nhóm (Grouped Bar Chart) so sánh trực quan Tỷ lệ Chiếu sáng, Tầm nhìn Trái Đất và Độ dốc.
- Bảng ma trận so sánh đầy đủ các chỉ số khoa học, gắn cờ điều kiện (`CONDITIONAL MODEL`), cho phép click trực tiếp để chuyển sang xem chi tiết.

### Data Layers Manager (Quản lý 8 Lớp GIS)
Panel trượt quản lý 8 lớp dữ liệu không gian:
1. Base Moon Imagery — LROC WAC (NASA Moon Trek WMTS)
2. Moon Terrain — LOLA DEM
3. High Resolution Imagery — LROC NAC
4. Landing Site Markers — Các điểm hạ cánh
5. Slope Heatmap — Bản đồ độ dốc
6. Illumination Overlay — Vùng chiếu sáng
7. Earth Visibility Overlay — Vùng liên lạc Trái Đất
8. Terrain Risk Overlay — Rủi ro tổng hợp

---

## 6. QUẢN LÝ TRẠNG THÁI (STATE STORE — ZUSTAND)

Toàn bộ ứng dụng sử dụng store tập trung tại `src/store/useAppStore.ts`:
- Đồng bộ hóa mốc thời gian UTC giữa trang chủ và trang phân tích.
- Đồng bộ hóa địa điểm được chọn giữa các khung nhìn 3D và các bảng chỉ số.
- Lưu trữ tùy chọn hiển thị múi giờ, hệ số phóng đại và các lớp bản đồ GIS.

---

## 7. CẤU TRÚC THƯ MỤC DỰ ÁN

```
frontend/
├── dist/                             # Bundle sản phẩm biên dịch
├── public/
│   └── data/                         # Dữ liệu raster, DEM và ephemeris thực tế
│       ├── candidates.json           # Tọa độ và chỉ số các ứng viên bãi đáp
│       ├── ephemeris.json            # Góc phương vị & góc nâng JPL Horizons
│       ├── terrain_dem_384.json      # Lưới độ cao LOLA 5m/pixel (384×384)
│       ├── local_dem_c86.json        # Dữ liệu vi địa hình đỉnh ridge C86
│       ├── lroc_surface.jpg          # Ảnh bề mặt quang học LROC NAC
│       ├── lunar_globe.jpg           # Ảnh toàn cầu Mặt Trăng LROC WAC
│       ├── lunar_normal_map.png      # Bản đồ pháp tuyến địa hình
│       └── elevation_colormap.jpg    # Thang màu độ cao LOLA
├── src/
│   ├── components/
│   │   ├── Header.tsx                # Thanh điều hướng trên cùng & trạng thái
│   │   ├── LeftToolbar.tsx           # Thanh công cụ nổi 8 chức năng bên trái
│   │   ├── RightMetricPanel.tsx      # Bảng chỉ số gọn bên phải
│   │   ├── TimelineBar.tsx           # Thanh timeline mô phỏng thời gian dưới cùng
│   │   ├── CesiumMoonGlobe.tsx       # Viewer CesiumJS quả cầu Mặt Trăng
│   │   ├── TerrainDemViewer.tsx      # Viewer địa hình 3D LOLA DEM vi mô
│   │   ├── DataLayersModal.tsx       # Bảng quản lý 8 lớp bản đồ GIS
│   │   ├── SettingsModal.tsx         # Hộp thoại thiết lập tham số & engine
│   │   ├── MeasurementOverlay.tsx    # HUD hiển thị khoảng cách trắc địa
│   │   └── pages/
│   │       ├── LunarExplorerPage.tsx # TRANG 1 — Lunar Explorer (Trang chủ)
│   │       ├── SiteAnalysisPage.tsx  # TRANG 2 — Site Analysis (Phân tích chi tiết)
│   │       └── CompareSitesPage.tsx  # TRANG 3 — Compare Sites (So sánh bãi đáp)
│   ├── services/
│   │   ├── api/                      # Data Access Layer & TypeScript API contracts
│   │   │   ├── types.ts              # Định nghĩa ScientificResult, DataQualityStatus
│   │   │   ├── sitesApi.ts           # Truy xuất danh sách và chi tiết bãi đáp
│   │   │   ├── terrainApi.ts         # Tính toán độ cao, độ dốc, horizon 360°
│   │   │   ├── illuminationApi.ts    # Tính toán chiếu sáng và timeline mặt trời
│   │   │   ├── communicationApi.ts   # Tính toán tầm nhìn thẳng Trái Đất và libration
│   │   │   ├── comparisonApi.ts      # Mô hình MCDA WSM và đánh giá đa tiêu chí
│   │   │   └── layersApi.ts          # Khai báo cấu hình 8 lớp GIS và WMTS
│   │   ├── cesiumMoonHelper.ts       # Hỗ trợ Cesium Ellipsoid, flight, trắc địa
│   │   └── dataService.ts            # Fetcher nạp tệp tĩnh và cache
│   ├── store/
│   │   └── useAppStore.ts            # Zustand global state store
│   ├── types/
│   │   └── index.ts                  # Shared application interfaces
│   ├── App.tsx                       # Component gốc và điều phối trang
│   ├── main.tsx                      # Entry point React
│   └── index.css                     # Tailwind CSS & glassmorphism theme
├── vite.config.ts                    # Cấu hình Vite & vite-plugin-cesium
├── tailwind.config.js                # Theme màu Space & NASA spec
├── FRONTEND_ARCHITECTURE.md          # Tài liệu kiến trúc frontend này
└── FRONTEND_DATA_CONTRACT.md         # Tài liệu hợp đồng dữ liệu & API
```
