# NASA Lunar Landing Site Explorer — Giai đoạn 1 + tích hợp dữ liệu thật

Giai đoạn 3 bổ sung sàng lọc 8 ứng viên có slope max footprint ≤10°, đọc COG diện rộng theo cửa sổ và kiểm tra chân trời ở nhiều bán kính. Xem [SRS hợp nhất](docs/SRS.md) và [báo cáo Giai đoạn 3](docs/PHASE_3_VALIDATION.md) để biết trạng thái thực thi và giới hạn. Không xây dựng giao diện 3D.

```powershell
.\.venv\Scripts\python.exe -m lunar_model.phase3
.\.venv\Scripts\python.exe -m lunar_model.phase3 --offline
```

Mặc định so sánh 15 thời điểm 00:00 UTC hàng ngày 12–26/11/2026, mỗi nhiệm vụ 7 ngày, bước 1 giờ: 8×15=120 phương án. Có thể lặp `--landing` để thay đổi thời điểm, chọn `--count 5` đến `--count 10`. Đầu ra GĐ3 nằm riêng ở `data/processed/site04_phase3/`; raw, DEMO và output GĐ2 được bảo vệ. Chỉ tải subset sau khi đánh giá dung lượng; không tải toàn file COG 2,51 GiB. Chân trời đã kiểm tra đến 285 km; lần thử 250 km được lưu riêng.

Nhánh nghiêm ngặt giữ unknown nếu còn địa hình ngoài vùng chưa được khống chế. Thử nghiệm tùy chọn `--terrain-ceiling-m 12000` tạo thư mục con `conditional_ceiling_12000m`, có nhãn giả định toàn Moon cao không quá 12 km. Kết quả ở nhánh đó là đại lượng dẫn xuất từ dữ liệu thật **có điều kiện theo giả định**, không là kết quả NASA được chứng nhận.

Giai đoạn 3 ban đầu chạy 110 kiểm thử; sau sửa lỗi và bổ sung Phase 3.1, bộ hiện tại có 125 kiểm thử đạt. Trong nhánh có điều kiện, 19/120 phương án đạt ngưỡng minh họa. Dẫn đầu: SITE04_R1641_C86, bắt đầu 21/11/2026 00:00 UTC, MCDA 0,967393. Nhánh strict chưa có metric/MCDA vì vẫn giữ unknown ngoài vùng. Xem báo cáo để tránh dùng lẫn hai scope.

---

Giai đoạn 2 đã có adapter GeoTIFF và JPL Horizons thật. Đọc [báo cáo thực thi](docs/PHASE_2_VALIDATION.md) để xem metadata, tọa độ, số liệu và phần chưa đủ dữ liệu. DEMO bên dưới vẫn chạy như trước.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m lunar_model.phase2
# Chạy lại với cache đã có, không gọi mạng:
.\.venv\Scripts\python.exe -m lunar_model.phase2 --offline
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
```

Lần chạy thật mặc định: 3 điểm từ DEM Site04, 12–19/11/2026 UTC, nhiệm vụ 168 giờ, bước 1 giờ, observer 2 m trên mặt đất, footprint bán kính 50 m. Kết quả ở `data/processed/site04_real/`, cache request/response ở `data/cache/horizons/`. `--help` liệt kê tham số GIS, thời gian và cấu hình ngưỡng/trọng số. Adapter không tự tạo thiên văn giả khi mạng lỗi.

**Giới hạn hiện tại:** vùng Site04 chưa đủ địa hình xa để xác nhận chân trời thực. `horizon.csv` giữ `unknown`; bảng phụ có cực đại địa hình quan sát được trong DEM. AZ/EL thật đã có nhưng tỷ lệ chiếu sáng/liên lạc, gián đoạn và MCDA chưa được tính khi còn unknown. Bảng scenarios/ranking chỉ có header; xem `blocked_scenarios.csv`. Đây là kết quả tính toán một phần, không là chứng nhận an toàn hạ cánh.

Các mô tả “chưa xử lý dữ liệu thật” trong phần Giai đoạn 1 bên dưới là ghi nhận phạm vi ban đầu. Giai đoạn 2 bổ sung NumPy, Rasterio và PyProj; không thay schema CSV v1 hoặc hành vi CLI DEMO. `main.py --input` vẫn là đường nạp DEMO; dữ liệu thật dùng entry point `python -m lunar_model.phase2` để bắt buộc đọc và xác minh nguồn.

---

Khung Python kết nối công thức của cả ba thành viên: địa hình/GIS → AZ/EL và khả kiến → thống kê nhiệm vụ → lọc ngưỡng → MCDA và xếp hạng. Dữ liệu đi kèm là **DEMO tổng hợp**, không phải dữ liệu hay kết quả NASA. Công cụ hỗ trợ so sánh phương án, không chứng nhận an toàn hạ cánh.

Giai đoạn 1 tạo khung toán học và DEMO. Backend hiện đã đọc raster NASA/JPL, tạo ứng viên, chạy horizon/visibility/metrics/MCDA trong phạm vi dữ liệu, và tính góc tới; vẫn chưa có ứng dụng frontend hoặc HTTP/REST server. Khi mở project, hai khu vực bàn giao ở [backend/](backend/README.md) và [frontend/](frontend/README.md).

## Cài đặt và chạy (PowerShell, Python ≥ 3.11)

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe main.py
```

Không cần kích hoạt venv. Backend dùng NumPy, Rasterio và PyProj cho GIS/raster. `pyproject.toml` khai báo package để có thể cài bằng `pip install -e .` nếu cần; chạy từ gốc dự án không cần bước này.

Kết quả demo mặc định:

| Điểm | R_s (%) | R_e (%) | R_both (%) | Tối lâu nhất (h) | Mất LOS lâu nhất (h) | MCDA | Trạng thái |
|---|---:|---:|---:|---:|---:|---:|---|
| DEMO_A | 50 | 75 | 50 | 2 | 1 | 0.6675 | Đạt |
| DEMO_B | 100 | 100 | 100 | 0 | 0 | trống | Loại: slope 15° > 10° |

DEMO_A có T_s=2 h, T_e=3 h, T_both=2 h trên nhiệm vụ 4 h. Mẫu 04:00 là mốc cuối, không cộng thêm thời lượng. Tất cả ngưỡng, trọng số và mốc chuẩn hóa này chỉ để minh họa, không phải tiêu chuẩn NASA.

Kết quả trong `data/processed/demo/`: bản sao ba bảng đầu vào chuẩn hóa, `visibility.csv`, `scenarios.csv`, `ranking.csv`, `metrics.json` (thêm các tổng thời lượng), `run_manifest.json` (nhãn DEMO, nguồn, cấu hình và trạng thái). `ranking.csv` chỉ chứa ứng viên đạt ngưỡng, giảm dần theo điểm. Nếu không có nghiệm, file này vẫn có header và báo cáo có `best_site_id: null`.

Cấu hình trọng số/mốc và ngưỡng:

```powershell
.\.venv\Scripts\python.exe main.py --config configs/demo.json
.\.venv\Scripts\python.exe main.py --landing 2026-01-01T00:00:00Z --landing 2026-01-01T01:00:00Z --mission-hours 3 --output data/processed/multiple
```

`--step-hours` phải khớp lưới ephemeris. Demo có bước 1 h; chọn 0.5 h sẽ báo thiếu mẫu, không tự bịa dữ liệu. Chỉ khoảng cuối nhiệm vụ được ngắn hơn bước. `--input` nhận thư mục gồm `manifest.json` và ba CSV chuẩn hóa; không phải thư mục chứa GeoTIFF hoặc bản xuất Horizons thô. Giai đoạn 1 chỉ chấp nhận manifest DEMO.

## Tổ chức mã

```text
main.py                     CLI cho demo
configs/demo.json           Mốc/trọng số/ngưỡng cố định minh họa
lunar_model/
  config.py                 Criterion, Constraints
  schemas.py                Schema năm bảng và validator
  io.py                     CSV + manifest JSON
  timebase.py               UTC và các khoảng nửa mở
  terrain.py                Nạp sites + horizon (Người 2)
  astronomy.py              Nạp AZ/EL chuẩn hóa (Người 1)
  visibility.py             H(AZ), I_s/I_e/I_both
  metrics.py                T, R, D_dark,max, D_comm,max
  scoring.py                Chuẩn hóa cố định và WSM
  optimization.py           Lọc ngưỡng, lý do loại, xếp hạng (Người 3)
  validation.py             Kiểm tra tính nhất quán liên bảng
  pipeline.py               Kết nối các module
data/{raw,processed,demo}/
docs/{ARCHITECTURE,DATA_CONTRACT,PHASE_2}.md
tests/test_model.py
```

Dùng package `lunar_model` để tách logic tái sử dụng khỏi CLI và tránh tên module gốc xung đột khi dự án phát triển. Chưa tạo `app.py` hoặc `visualization.py` vì chưa đến giai đoạn giao diện. Dữ liệu lớn và đầu ra sinh tự động được loại khỏi Git.

Chi tiết: [kiến trúc và công thức](docs/ARCHITECTURE.md), [hợp đồng dữ liệu](docs/DATA_CONTRACT.md), [dữ liệu thật cho Giai đoạn 2](docs/PHASE_2.md).

Tài liệu bàn giao tích hợp giao diện: [Backend — thuật toán và data API](backend/ALGORITHM_AND_DATA_API.md), [Frontend — UI/UX và tích hợp](frontend/UI_UX_AND_API_INTEGRATION.md). Backend hiện xuất artifacts CSV/JSON/GeoTIFF; chưa có HTTP/REST server.

[Báo cáo kiểm tra Giai đoạn 1](docs/PHASE_1_VALIDATION.md): 44 ca đạt; có ghi chú về quyền thư mục tạm/cache trong sandbox Windows.

Kiểm thử hiện tại kiểm tra toán học, schema, UTC, raster, cache, horizon, Horizons adapter, metrics, MCDA và bảo toàn nhãn strict/conditional. Kết quả đạt kiểm thử phần mềm không đồng nghĩa với chứng nhận khoa học độc lập hoặc an toàn hạ cánh.
