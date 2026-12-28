# Backend — thuật toán và dữ liệu

Đây là thư mục gốc cho tài liệu backend để phân biệt rõ với ứng dụng UI ở `frontend/`.

Code backend đang nằm trong package [`../lunar_model/`](../lunar_model/) để giữ nguyên import path, CLI và bộ kiểm thử hiện hữu. Không có bản sao thuật toán trong thư mục này.

- [Bản đồ module và API/data contract](ALGORITHM_AND_DATA_API.md)
- [Schema CSV v1](../docs/DATA_CONTRACT.md)
- [SRS và công thức mô hình](../docs/SRS.md)

Backend hiện là Python API nội bộ + pipeline sinh CSV/JSON/GeoTIFF; chưa có HTTP/REST server.
