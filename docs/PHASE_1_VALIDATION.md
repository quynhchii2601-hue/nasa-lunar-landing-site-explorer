# Kết quả kiểm tra Giai đoạn 1

Ngày kiểm tra: 11/11/2026. Python 3.13.3, Windows, môi trường `.venv` của dự án.

Đã đọc toàn bộ `PROJECT_REQUIREMENTS.md` và hoàn thành khung trong phạm vi Giai đoạn 1:

- Package Python, CLI, cấu hình JSON, schema năm bảng và manifest.
- Nối ba bảng DEMO qua khả kiến, thời lượng/tỷ lệ/gián đoạn, lọc ngưỡng, MCDA và xếp hạng.
- UTC, bước thời gian, khoảng cuối ngắn, không đếm mốc cuối; horizon tuần hoàn và unknown.
- Lưu lý do loại, trường hợp không có nghiệm, kiểm tra đầu vào trước tính toán.
- Tài liệu kiến trúc GIS/toán học, hợp đồng dữ liệu và danh sách dữ liệu thật cho Giai đoạn 2.

Lệnh đã chạy:

```powershell
.\.venv\Scripts\python.exe -m pytest -q --tb=short
.\.venv\Scripts\python.exe main.py --config configs/demo.json
```

Kết quả pytest: **44 passed**. Trong môi trường Codex Windows này cần chạy pytest ngoài sandbox vì quyền truy cập/xóa thư mục tạm được tạo với ACL riêng. Có một `PytestCacheWarning` về quyền tạo cache; không có test thất bại khi chạy ngoài sandbox. Nếu chỉ cần kiểm tra mà không ghi cache, dùng thêm `-p no:cacheprovider`. Trên máy người dùng chạy với tài khoản sở hữu thư mục, dùng lệnh trong README. Pytest được cấu hình dùng `.pytest_tmp` trong workspace, thư mục này dành riêng cho dữ liệu test và pytest có thể xóa nội dung khi chạy lại.

Demo: exit code 0, hai ứng viên, một khả thi, tốt nhất `DEMO_A`. `DEMO_A`: Sun 2 h / 50%, Earth 3 h / 75%, both 2 h / 50%, tối dài nhất 2 h, mất LOS dài nhất 1 h, MCDA 0.6675. `DEMO_B`: loại vì slope 15° vượt 10°, MCDA trống. Đầu ra tại `data/processed/demo/` có ba bảng đầu vào chuẩn hóa, visibility, scenarios, ranking, metrics và run_manifest.

Kiểm thử này chỉ xác nhận các công thức và hợp đồng trên dữ liệu tổng hợp. Chưa tải DEM/Horizons thật, chưa triển khai thuật toán raster/chân trời 3D, chuyển frame hoặc kiểm chứng khoa học bằng dữ liệu độc lập. Không có giao diện hoặc bản đồ 3D.
