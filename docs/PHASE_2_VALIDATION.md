# Báo cáo dữ liệu NASA thật — Site04

Đã thực thi tại `E:\NASA`, ngày 12/11/2026. Không tạo lại dự án, không xóa mã Giai đoạn 1, không thay schema năm CSV. Các số liệu dưới đây được đọc từ đầu ra pipeline, không phải kết quả dự kiến.

## Phạm vi hoàn thành

- Đọc đủ ba GeoTIFF gốc bằng Rasterio/GDAL; lưu metadata WKT/PROJJSON, kích thước, affine, bbox, mask/NoData, scale/offset, tags và SHA-256.
- Xác nhận hệ chiếu cực Nam, cầu Mặt Trăng R=1.737.400 m. WKT LOLA ghi datum `unknown`; MOON_ME/DE421 được xác định từ README chính thức của đúng sản phẩm, không suy ra từ tên datum trong TIFF.
- Tính và xuất slope Horn, aspect theo Bắc thật địa phương, Riley TRI 3×3; thống kê footprint bán kính 50 m. Gradient dùng toàn bộ chín ô hợp lệ; pixel mép và vùng lân cận NoData để NoData.
- Tính tia vòng lớn bước 5 m, phương vị 1° từ 0 đến 359°, bán kính yêu cầu 100 km, observer 2 m AGL; xét độ cong bằng hình học vectơ trên cầu. Góc 360° tương đương 0° không lưu trùng.
- Truy vấn thật JPL Horizons cho Moon 301 topocentric, Sun 10 và Earth 399, Quantity 4, airless, cùng lưới UTC. Đã có sáu response hợp lệ và kiểm tra chạy lại bằng cache/offline.
- Nối adapter với các mô-đun khả kiến, thống kê, ràng buộc và MCDA cũ. Giữ unknown; không chấm điểm thiếu dữ liệu.
- Chuẩn bị LROC trên cùng lưới DEM để hiển thị, giữ nguyên file gốc.

**Chưa hoàn thành do dữ liệu:** chân trời xa đầy đủ; trạng thái nhìn thấy đầy đủ; tổng giờ/tỷ lệ chiếu sáng và liên lạc; gián đoạn dài nhất thực tế; MCDA/xếp hạng thực tế cho ba kịch bản. Không có kết luận về an toàn hạ cánh. Hàm đánh giá với chân trời đủ đã được kiểm thử bằng fixture tổng hợp có nhãn trong mã kiểm thử, không xuất chúng như NASA thật.

## Metadata ba file

| File dưới data/raw | Kích thước | Độ phân giải | Kiểu | NoData | Khoảng giá trị |
|---|---:|---:|---|---|---|
| lola/Site04_final_adj_5mpp_surf.tif | 3200 × 3200 | 5 m | Float32 | NaN | −2847,8772 đến 1805,0726 m |
| lola/Site04_final_adj_5mpp_slp.tif | 3200 × 3200 | 5 m | Float32 | NaN | 0 đến 69,6472° |
| lroc/WAC_ROI_SOUTH_SUMMER_128P.TIF | 12151 × 12151 | 236,901175 m | UInt8 | Không khai báo | DN 1 đến 255 |

Đơn vị band của cả ba file không được khai báo trong TIFF. Đơn vị cao độ m và slope độ lấy từ README sản phẩm LOLA. LROC là ảnh browse DN để hiển thị, chưa phải radiance đã hiệu chuẩn. Scale=1 và offset=0 cho cả ba. Mask raster báo 100% ô hợp lệ; điều này không có nghĩa mọi pixel được đo trực tiếp hoặc có chất lượng đồng đều. Chưa có count/uncertainty raster đi kèm để phân biệt ô nội suy hoặc lượng hóa sai số từng điểm.

Hai LOLA có bbox chiếu `[−9000, −15000, 7000, 1000]` m, affine `[5,0,−9000,0,−5,1000]`, vùng 16 × 16 km. Dùng tâm pixel theo quy ước GMT pixel registration; không cộng dịch nửa pixel lần thứ hai. Phạm vi có chứa cực Nam: bounding envelope địa lý vĩ độ −90 đến −89,42312747°, kinh độ đầy đủ. Đây là envelope của hình chữ nhật chiếu, không phải mọi cặp lat/lon trong envelope đều nằm trong DEM. Site04 được PGDA mô tả là Shackleton rim.

LROC bbox chiếu khoảng ±1.439.293,09 m. Envelope hình chữ nhật của file đến −29,2782° tại các góc; phạm vi sản phẩm được nhà cung cấp mô tả từ −90 đến −45°. Hai khái niệm này không tương đương. Không dùng envelope hoặc mask TIFF để khẳng định vùng ảnh khoa học ngoài phạm vi công bố.

LROC và DEM có cùng tham số chiếu số học và cùng bán kính, nhưng tên datum trong WKT khác nhau. Đã cắt/resample ảnh vào ROI/lưới DEM, không cần biến đổi tọa độ số học; `reprojected=false`. Chưa kiểm chứng độc lập đồng đăng ký hoặc sai lệch frame của ảnh. Resample lên 5 m không làm tăng độ phân giải gốc 236,9 m. Ảnh ghép lịch sử không được dùng làm trạng thái chiếu sáng của nhiệm vụ 2026.

SHA-256:

```text
DEM:   38ff70dbdf2f066c2cfa94a646c3a59d653ce7f6b4528b15fc1b43ee397ce758
Slope: ec3cfa184b114d95aff498e7452764a8569737ae829e7ff3efd38d5187182579
LROC:  cb04d5b913ea496cfd66cc2b78c96bdae1eef99d90eb8ccb876ff09a82dd2348
```

Metadata đầy đủ: `data/processed/site04_real/raster_metadata.json`. Ngày tải ba file gốc không có bằng chứng nên ghi null; bản sản phẩm được nhận dạng bằng tên và checksum. LROC có tag thời gian tạo sản phẩm `2015-06-09T05:19:25`; không coi đây là thời điểm tải.

## Kết quả địa hình và ba điểm thử

Ba điểm được chọn gần 35/50/65% chiều rộng và 50% chiều cao của lưới DEM, dịch đến tâm hợp lệ có footprint đầy đủ. Không lấy tọa độ dự đoán từ tên Site04, không khẳng định đây là vị trí đề xuất hạ cánh. Mã site gắn với row/column 0-based cố định.

| site_id | Vĩ độ (°) | Kinh độ Đông (°) | Cao độ (m) | Slope tâm (°) | Slope max footprint (°) | Aspect tâm (°) | Riley TRI tâm (m) |
|---|---:|---:|---:|---:|---:|---:|---:|
| SITE04_R1601_C1121 | −89,74325088 | −154,16725483 | 1579,5737 | 20,7042 | 25,0890 | 55,0720 | 4,6168 |
| SITE04_R1601_C1601 | −89,76660142 | −171,93859072 | 764,4744 | 32,0198 | 36,6986 | 265,9253 | 7,6719 |
| SITE04_R1601_C2081 | −89,76429238 | 168,64290405 | −756,7929 | 29,1098 | 39,1009 | 267,2501 | 6,8415 |

Footprint bán kính 50 m có 317 pixel mỗi điểm, 100% hợp lệ. `sites.slope_deg` dùng max footprint, `aspect_deg` và `tri_value` dùng pixel tâm; thống kê mean/max/p95 slope ở `footprints.csv`. Bán kính footprint là lựa chọn minh họa, chưa phải yêu cầu phương tiện cụ thể.

Toàn raster dẫn xuất: slope 0,005093–65,506420°, aspect gần 0–360°, Riley TRI 0,010998–42,227639 m. Có 10.227.204 pixel gradient nội bộ hợp lệ, loại vành mép một ô.

So sánh slope ENU có hiệu chỉnh metric bán kính bề mặt với NASA: MAE **0,253001503°**, RMSE **0,465479215°**, bias **−0,020895939°**, P95 sai khác tuyệt đối **0,953295117°**. Horn chỉ dùng khoảng cách lưới chiếu cho MAE 0,252385466°. README NASA không chỉ rõ estimator slope; đây là sai khác giữa các phép tính cùng lưới và đơn vị, không phải độ chính xác so với thực địa. Không suy diễn MAE slope thành MAE chiếu sáng.

Ngưỡng minh họa: sun ≥50%, Earth ≥50%, slope max ≤10°, TRI ≤8 m, tối/mất liên lạc ≤48 giờ. Mốc MCDA dùng cố định 0–100% cho hai tỷ lệ, 0–20° slope, 0–10 m TRI; trọng số 0,35/0,35/0,20/0,10. Cả ba điểm đã vượt ngưỡng slope minh họa; `terrain_screening.csv` ghi vi phạm đã biết. Chưa có đầy đủ metric nên không tạo điểm MCDA hoặc thứ hạng nhiệm vụ.

## Chân trời và giới hạn vùng phủ

Với d là cung trên cầu R, r_i=R+z_i và r_o=R+z_0+h_AGL, tính `EL=atan2(r_i*cos(d/R)−r_o, r_i*sin(d/R))`. Phương vị dùng vòng lớn theo Bắc thật, cùng quy ước AZ Horizons. Đây là phép chiếu vectơ 3D lên tiếp tuyến tại observer, không là công thức địa hình phẳng.

Nội suy song tuyến từ bốn tâm pixel hợp lệ; tia dừng tại lần thiếu dữ liệu đầu tiên, không nối qua NoData. Không giả định địa hình ngoài DEM. Bước tia 5 m và bước góc 1° chỉ là lấy mẫu ban đầu; chưa có nghiên cứu hội tụ đầy đủ hoặc mô hình subpixel.

| Điểm | Khoảng liên tục được DEM bao phủ theo các hướng | Cực đại cục bộ theo các hướng |
|---|---:|---:|
| C1121 | 5.600–13.035 m | −9,3295 đến 16,3703° |
| C1601 | 7.985–11.305 m | −23,9695 đến 32,2090° |
| C2081 | 5.590–13.105 m | −19,8709 đến 32,4090° |

Chưa tia nào đạt 100 km yêu cầu; chưa có DEM xa hoặc chứng minh vật cản xa không thể nâng chân trời. `horizon.csv` có 1080 dòng unknown; góc để trống theo Data Contract. `horizon_local_diagnostics.csv` giữ 1080 cực đại cục bộ cùng khoảng hợp lệ để kiểm tra/hiển thị. Không được dùng bảng phụ như horizon đầy đủ mà bỏ cảnh báo.

## JPL Horizons thật

Kết nối thành công qua `https://ssd.jpl.nasa.gov/api/horizons.api`. Sáu request: ba observer × Sun 10/Earth 399. `CENTER='coord@301'`, `COORD_TYPE='GEODETIC'`, `QUANTITIES='4'`, `APPARENT='AIRLESS'`, `TIME_TYPE='UT'`, `TIME_ZONE='+00:00'`, bước 60 phút. Khoảng 2026-11-12T00:00:00Z đến 2026-11-19T00:00:00Z có 169 mốc; khi tích phân chỉ tính 168 khoảng, không cộng mốc cuối.

Tài liệu JPL xác nhận thứ tự tọa độ là kinh độ Đông độ, vĩ độ geodetic độ, cao độ km trên ellipsoid tham chiếu. Moon có mặt cầu R=1737,4 km; planetocentric trùng planetodetic. Cao độ gửi = `(height_m + 2)/1000`, không chỉ riêng 2 m AGL. Longitude âm được JPL echo thành Đông dương 0–360; parser so sánh tuần hoàn. Đã kiểm tra header target, Moon 301, radii, tọa độ echo, airless, UTC, tên cột, góc hữu hạn và đủ timestamp, rồi mới ghép Sun/Earth.

API thực tế trả signature **1.2** và nhãn `MEAN_ME (high precision)` dù tài liệu API hiện hiển thị 1.3 và manual minh họa `MOON_ME`. Parser hỗ trợ hai phiên bản đã biết và hai bộ tên cột AZ/EL. Việc diễn giải nhãn MEAN_ME high precision là mean Earth DE421 dựa trên mô tả hệ quy chiếu trong manual là một suy luận đã ghi trong manifest; chưa phải kiểm chứng frame độc lập bằng SPICE. Không áp dụng phép xoay PA/ME tùy đoán. Các response cho target/center vị trí quỹ đạo dùng DE441; điều này không đồng nghĩa frame địa hình là principal-axis DE441.

Ban đầu parser chặn response do chỉ nhận 1.3; đã lưu phản hồi lỗi, kiểm tra cấu trúc thực tế, bổ sung tương thích 1.2 và tái xác minh các response Sun đã lưu. Sáu request hợp lệ được cache. Ba hồ sơ `.error.json` cũ là lịch sử chẩn đoán, không là trạng thái lỗi hiện tại. Thời điểm truy xuất gốc của ba response Sun chưa được ghi lúc chẩn đoán nên để null khi phục hồi cache; không điền thời gian giả.

Khoảng góc cao trong cả tuần:

| Điểm | Sun EL min–max (°) | Earth EL min–max (°) |
|---|---:|---:|
| C1121 | 1,351084–1,701325 | −6,476405–1,618822 |
| C1601 | 1,423245–1,739697 | −6,474396–1,609383 |
| C2081 | 1,495405–1,778067 | −6,472276–1,600045 |

Đây là AZ/EL thật, chưa là trạng thái nhìn thấy sau che khuất. `ephemeris_summary.json` có cả khoảng AZ/EL. Chưa xét đĩa Sun/Earth, nhật thực, chất lượng đường truyền hoặc năng lượng. Góc tới nâng cao chưa được triển khai.

## Đầu ra đã tạo

Tất cả ở `data/processed/site04_real/`:

| File | Số dòng dữ liệu / nội dung |
|---|---|
| sites.csv | 3 điểm địa hình thật |
| footprints.csv | 3 thống kê footprint |
| terrain_screening.csv | 3 kiểm tra ngưỡng địa hình minh họa |
| horizon.csv | 1080 hướng, unknown |
| horizon_local_diagnostics.csv | 1080 cực đại và khoảng quan sát cục bộ |
| ephemeris.csv | 507 dòng Sun/Earth đồng bộ |
| visibility.csv | 507 dòng, trạng thái null vì chân trời chưa đủ |
| blocked_scenarios.csv | 3 lý do chưa tính metric/MCDA |
| scenarios.csv, ranking.csv | Chỉ header; chưa có kết quả nhiệm vụ đủ dữ liệu |
| metrics.json | Mảng rỗng; không phải số liệu bằng 0 |
| raster_metadata.json, run_manifest.json | Nguồn, cấu hình, checksum, giới hạn và trạng thái |
| slope_comparison.json, ephemeris_summary.json | Sai khác slope và tóm tắt AZ/EL |
| slope.tif, aspect.tif, tri.tif | Raster dẫn xuất thật |
| lroc_on_dem.tif | Ảnh hiển thị đã cắt và resample vào lưới DEM |

Cache gốc nằm ở `data/cache/horizons/`. Bản README và trang tài liệu đã truy cập lưu ở `data/raw/documentation/`. File raw và các output lớn được bỏ qua trong Git theo quy tắc dự án.

## Kiểm thử thực sự đã chạy

Trước sửa: `python -m pytest -q` → **44 passed**, một cảnh báo pytest không ghi được thư mục cache. Sau tích hợp: `python -m pytest -q -p no:cacheprovider` → **82 passed**, **0 failed**, không có cảnh báo. Bao gồm nguyên 44 bài cũ và 38 bài mới.

Các kiểm thử mới dùng GeoTIFF tổng hợp nhỏ cho toán học/GIS và một response Horizons thật đã lưu trong `tests/fixtures/horizons_sun_site04.json`. Bộ unit test không gọi mạng và không cần ba raw lớn. Có kiểm tra mặt phẳng/nghiêng, CRS Earth bị từ chối, chuyển tọa độ vòng khép, NoData, scale/offset, footprint, hướng cực và hội tụ lưới, góc vật cản, độ cong, không nối qua vùng thiếu, parser thật, version/header sai, timestamp thiếu, NaN, timeout, cache, offline, lỗi JSON và chặn REAL thiếu provenance.

Ví dụ đối chiếu tay: với z=0,1x+0,2y, pixel 5 m, Horn cho p=0,1; q=0,2; slope=12,60438265°; Riley TRI=`sqrt(6×25×(0,1²+0,2²))=sqrt(7,5)=2,73861279 m`. Trên cầu đều với observer ở mặt cầu, vật cản cùng cao độ cách cung d có EL=−d/(2R) rad; kiểm thử so với công thức vectơ. Vật cản 10 m cách 20 m trong ROI tổng hợp cho góc cục bộ gần atan(10/20), có hiệu chỉnh cong. Những phép thử này không thay thế kiểm chứng dữ liệu Site04 độc lập.

`python main.py` cũng đã chạy lại: DEMO_A vẫn MCDA 0,6675, 1/2 ứng viên khả thi. Pipeline thật đã chạy mạng và chạy lại `--offline` thành công; lần offline lấy đủ sáu cache, không cần truy vấn lại. Trạng thái thực tế vẫn `partial_missing_horizon`, không được trình bày là hoàn thành đánh giá hạ cánh.

## File Python bổ sung/chỉnh sửa

- Tạo: `lunar_model/raster.py`, `lunar_model/horizons.py`, `lunar_model/phase2.py`, `tests/test_phase2.py`.
- Sửa: `lunar_model/pipeline.py` (thêm evaluate_real), `lunar_model/validation.py` (thêm kiểm tra provenance REAL).
- Giữ nguyên mã và test Giai đoạn 1 còn lại. Thêm dependency ở requirements/pyproject, bỏ cache khỏi Git, bổ sung tài liệu và fixture response thực.

## Cách chạy và việc tiếp theo

```powershell
cd E:\NASA
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
.\.venv\Scripts\python.exe main.py
.\.venv\Scripts\python.exe -m lunar_model.phase2
.\.venv\Scripts\python.exe -m lunar_model.phase2 --offline
.\.venv\Scripts\python.exe -m lunar_model.phase2 --help
# Đổi nhiệm vụ hoặc lấy mẫu (sẽ cần request/cache tương ứng):
.\.venv\Scripts\python.exe -m lunar_model.phase2 --landing 2026-12-01T00:00:00Z --mission-hours 168 --step-hours 1 --output data/processed/site04_december
```

Cần bổ sung DEM vùng xa, xác minh cùng frame/datum và xây lưới nhiều độ phân giải, rồi kiểm tra hội tụ bán kính/bước tia/bước góc. Chỉ khi xác nhận chân trời đủ mới chuyển hướng đó thành complete và tính metric/MCDA thực tế. Có thể bổ sung bước thời gian 30/15 phút sau khi giải quyết vùng phủ; thêm count/uncertainty, footprint theo phương tiện và tham chiếu độc lập trước khi đánh giá nhiệm vụ.

Giao diện 2D về sau đọc các raster dẫn xuất, sites và manifest để hiển thị lớp DEM/slope/LROC, vị trí và cảnh báo phạm vi; biểu đồ AZ/EL phải hiện rõ trạng thái unknown. Giao diện 3D dựng mesh body-fixed với cùng R/datum, dùng ảnh LROC làm texture có ghi độ phân giải gốc, giữ đúng height/observer và hướng Sun/Earth. Chưa triển khai 2D/3D, bóng đổ hình học, điện năng hoặc chứng nhận an toàn.

## Nguồn chính thức đã đối chiếu

- [PGDA sản phẩm LOLA Site04](https://pgda.gsfc.nasa.gov/products/78) và [README](https://pgda.gsfc.nasa.gov/data/LOLA_5mpp/README): đơn vị, pixel registration, MOON_ME/DE421.
- [NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/): bán kính tham chiếu LRO 1737,4 km; không dùng ảnh CGI làm nguồn tính toán.
- [JPL Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html): topocentric Moon, longitude, altitude km, frame và Quantity 4.
- [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html) và [ứng dụng](https://ssd.jpl.nasa.gov/horizons/app.html#/): cấu hình API/observer table.
- [LROC WAC South Summer](https://data.lroc.im-ldi.com/lroc/view_rdr_product/WAC_ROI_SOUTH_SUMMER_128P): sản phẩm ảnh, pixel scale và phạm vi công bố.
