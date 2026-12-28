# Chuẩn bị dữ liệu thật cho Giai đoạn 2

Giai đoạn 1 chưa tải dữ liệu NASA và chưa chạy tính toán GIS thật. Cần chọn một ROI nhỏ và footprint tiếp đất trước khi triển khai Giai đoạn 2.

1. Tại [NASA PGDA — LOLA South Pole DEM](https://pgda.gsfc.nasa.gov/products/78), chọn một site có DEM và tải LDEM GeoTIFF cùng [README của sản phẩm](https://pgda.gsfc.nasa.gov/products/78). Giữ file gốc trong `data/raw/`. Đọc README qua liên kết trên trang sản phẩm; không tự gán datum hoặc frame. Trang mô tả sản phẩm ghi lưới 5 m/pixel, tọa độ south polar stereographic theo m và MOON_ME của DE421; cần xác nhận lại trên file cụ thể. Nếu có, lấy count/uncertainty raster để đánh giá chất lượng vùng nội suy.
2. Ghi URL, tên file, phiên bản/ngày tải, SHA-256, CRS WKT, frame, bán kính/mốc cao độ, đơn vị, geotransform, NoData và bbox. Kiểm tra ROI đủ rộng cho bán kính tìm chân trời; vùng ROI hẹp chỉ đủ tính slope/TRI có thể chưa đủ chân trời. Chưa biết độ cao là so với mặt cầu nào thì dừng dựng điểm 3D.
3. Cung cấp danh sách site: site_id, lat/lon planetocentric, footprint (bán kính/polygon m), độ cao observer/anten, bán kính tìm kiếm, bước phương vị, độ phân giải khoảng cách tia. Chọn quy tắc max slope trong footprint, tỷ lệ phủ hợp lệ; dùng mask NoData xuyên suốt.
4. Thêm phụ thuộc GIS khi bắt đầu xử lý thật: NumPy, Rasterio/GDAL, PyProj; chỉ thêm SciPy khi có thuật toán cần dùng. Đọc metadata trước, không dùng mặc định CRS Trái Đất. Hiện tại chưa cài các thư viện này.
5. Triển khai và kiểm thử Horn slope/aspect trên lưới theo mét, chuyển grid hướng cực về local ENU, Riley 3×3 và thống kê footprint. Với NoData không tính như ô cao độ 0. Dựng chân trời từ body-fixed 3D khi đủ datum/frame; đối chiếu góc vật cản có thể tính tay và kiểm tra độ nhạy phạm vi/độ phân giải tia.
6. Xuất GeoTIFF slope/aspect/TRI, sites.csv, horizon.csv và metadata; thiết kế test hồi quy trên một ROI nhỏ được phép chia sẻ. Cập nhật schema REAL và validator trước khi mở pipeline dữ liệu thật.

[LROC QuickMap](https://quickmap.lroc.asu.edu/) là nguồn ảnh tham khảo/đồng đăng ký về sau; chưa bắt buộc cho phép tính thuần Giai đoạn 2. Kích thước pixel DEM không tự bảo đảm nhận dạng đá/hố nhỏ hoặc khả năng tiếp đất thực tế.

Để sang Giai đoạn 3 cần cấu hình [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html): Observer Table, Moon 301 topocentric, Sun 10 và Earth 399, Apparent AZ/EL, airless, UTC, cùng địa điểm/độ cao và lưới thời gian. Lưu toàn bộ request/response gốc và phiên bản; xác nhận quy ước longitude, altitude và frame thực tế. MOON_ME DEM và frame mà Horizons dùng cần phép biến đổi được kiểm chứng trước khi ghép. Giai đoạn 1 chỉ nạp CSV chuẩn hóa, chưa chuyển đổi tự động các bản xuất Horizons thô.

Hoàn thành Giai đoạn 2 khi các phép tính GIS thật có metadata tái lập, test mặt phẳng/nghiêng/vật cản/NoData, đối chiếu bằng tay và giới hạn sai số được ghi rõ. Chưa bắt đầu giao diện hoặc 3D trong giai đoạn này.
