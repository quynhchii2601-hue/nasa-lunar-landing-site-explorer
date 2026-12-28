# Software Requirements Specification — NASA Lunar Landing Site Explorer

Phiên bản 0.4, cập nhật 13/11/2026 sau sửa lỗi I01–I03 và bổ sung incidence. Báo cáo giai đoạn lưu bằng chứng thực thi; kết quả conditional không phải chứng nhận của NASA.

## Phạm vi và phân loại kết quả

Công cụ so sánh địa điểm × thời gian nhiệm vụ tại cực Nam Mặt Trăng. Không chứng nhận an toàn hạ cánh. Chưa làm giao diện 3D. Dữ liệu nguồn NASA/JPL, đại lượng dẫn xuất và cấu hình/giả định nhiệm vụ phải ghi riêng trong manifest. DEMO giữ nguyên nhãn và thư mục.

## Các yêu cầu có mã truy vết

| Mã | Yêu cầu | Trạng thái |
|---|---|---|
| FR-01 | Đọc GeoTIFF Moon, WKT/affine/NoData/scale/đơn vị/nguồn/checksum | Đã có GĐ2 |
| FR-02 | Horn slope, aspect Bắc thật, Riley TRI 3×3 và footprint 50 m có mask | Đã có GĐ2 |
| FR-03 | Tải theo cửa sổ COG sau HEAD/Range và đánh giá kích thước, cache metadata | Đã xác minh subset thật, checksum và đọc offline |
| FR-04 | Tìm 5–10 ứng viên xác định, slope max ≤10°, không NoData, TRI thấp; không tự nới ngưỡng | Đã chọn 8 ứng viên, xuất tọa độ và tiêu chí |
| FR-05 | Chân trời đa độ phân giải 5 m + DEM xa, hình học cầu, kiểm tra bán kính hội tụ | Đã hội tụ số học 5760 hướng đến 285 km; scope ngoài vùng vẫn có điều kiện |
| FR-06 | Unknown không được biến thành thông hướng hoặc tỷ lệ 0; nêu phạm vi xác nhận | Đã có, mở rộng GĐ3 |
| FR-07 | Horizons Moon 301, Sun/Earth Quantity 4 airless UTC, cùng observer và mốc thời gian, cache và lỗi | Đã có GĐ2 |
| FR-08 | Tổng giờ/tỷ lệ/gián đoạn từ các khoảng nửa mở, không đếm mốc cuối | Đã tính 120 nhiệm vụ ở nhánh có điều kiện; strict vẫn chặn unknown |
| FR-09 | MCDA mốc cố định, lọc ràng buộc trước xếp hạng, ít nhất hai landing nếu đủ dữ liệu | Đã so 15 landing ×8 điểm; 19 nghiệm có điều kiện |
| FR-10 | Năm schema CSV v1 giữ nguyên; bảng chất lượng/hội tụ/ứng viên là bảng phụ | Đã có |
| NFR-01 | Không ghi đè raw, DEMO hoặc kết quả GĐ2 khi chạy GĐ3 | Bắt buộc |
| NFR-02 | Kiểm thử offline có fixture; chạy lại toàn bộ kiểm thử và ghi số thật | Giai đoạn 3.1: 125 bài đạt; xem báo cáo kiểm chứng |
| NFR-03 | Manifest đủ tái lập và báo cáo giới hạn dữ liệu/mô hình | Đã có, mở rộng GĐ3 |
| FR-11 | Góc tới từ Sun AZ/EL và pháp tuyến ENU; phân biệt aspect dốc xuống | Đã triển khai; không suy công suất |

## Quy ước xuyên suốt

Moon MOON_ME của DE421, cầu tham chiếu R=1.737.400 m, độ cao hướng kính m; longitude Đông dương [-180,180), latitude planetocentric. Trên cầu vĩ độ này bằng planetodetic. AZ Bắc=0°, Đông=90°; EL và slope bằng độ. Observer = cao độ DEM + chiều cao AGL; gửi Horizons bằng km. Nhiệm vụ `[landing, landing+duration)`, mặc định 168 h và bước 1 h. Chỉ tính metric khi đủ mẫu và mọi trạng thái cần thiết xác định.

## Luồng dữ liệu

GeoTIFF/COG → terrain/footprint → candidates → horizon đa độ phân giải và chất lượng → Horizons/cache → visibility + solar incidence → metrics → lọc ngưỡng → MCDA/ranking. LROC là ảnh hiển thị, không làm nguồn trạng thái ánh sáng nhiệm vụ. Các lựa chọn ngưỡng/trọng số, sai số hội tụ và giới hạn vùng xa phải được ghi như cấu hình mô hình.

## Định nghĩa toán học của mô hình hiện tại

1. **Địa hình:** Horn 3×3 cho gradient trên lưới; Jacobian phép chiếu chuyển gradient sang Đông–Bắc thật, hiệu chỉnh metric theo R/(R+z). `slope=atan(hypot(p,q))`, `aspect=atan2(-p,-q) mod 360°` là hướng dốc xuống; mặt phẳng để aspect null. Riley `TRI=sqrt(sum((z_neighbor-z_center)^2))`, tám láng giềng, đơn vị m. Thiếu bất kỳ ô trong cửa sổ cần thiết thì output NoData.
2. **Footprint và chọn điểm:** đĩa bán kính 50 m trong lưới chiếu 5 m, 317 tâm pixel; slope dùng max đĩa. Tâm thử cách 25 m; bắt buộc slope max ≤10°, TRI max trong đĩa ≤8 m, đủ dữ liệu. Mean TRI phải thuộc 25% thấp nhất của tập đạt ngưỡng; chọn theo mean TRI/slope max/row/col và khoảng cách tâm ≥750 m. TRI trong sites/MCDA lấy tâm, mean/max lưu bảng phụ.
3. **Chân trời:** trên tia vòng lớn với cung d, `r_i=R+z_i`, `r_o=R+z_0+h_AGL`; `EL_i=atan2(r_i*cos(d/R)-r_o,r_i*sin(d/R))`. Cực đại EL theo hướng là horizon mô hình. Nguồn 5 m ưu tiên trong vùng hợp lệ; 20 m cho phần còn lại đến 30 km, 80 m xa hơn. Bước tia 5 m đến 25 km, 20 m đến 30 km, 80 m đến bán kính cuối; AZ 0,5°. Nội suy dùng bốn tâm hợp lệ; không nối qua NoData.
4. **Hội tụ và scope:** lưu cực đại tại 50/100/150/200/250/275/285 km. Hai lần tăng R cuối phải thay đổi ≤0,01°, đủ terrain. Bản strict vẫn unknown nếu chưa khống chế ngoài vùng. Ceiling tùy chọn cung cấp upper bound hình học ngoài R_max nhưng chỉ trong giả định đã ghi; profile complete ở nhánh đó là kết quả của mô hình lấy mẫu, không bảo đảm mọi đỉnh địa hình thật.
5. **Thiên văn và khả kiến:** Sun=10, Earth=399, observer coord@301, geodetic lon/lat và altitude `(z_0+h_AGL)/1000` km. Quantity 4 apparent AZ/EL airless UTC, cùng timestamp. Nội suy horizon tuần hoàn; `visible = EL > H(AZ)`, bằng biên là false. Profile unknown hoặc thiếu khoảng nội suy thì trạng thái null; both null nếu một nguồn null.
6. **Góc tới Sun:** Sun unit vector ENU là `(cos(EL)sin(AZ), cos(EL)cos(AZ), sin(EL))`. Aspect là hướng dốc xuống; pháp tuyến lên ENU là `(-sin(beta)sin(A),-sin(beta)cos(A),cos(beta))`. `cos(i)=dot(Sun,normal)`, `i=acos(clamp(cos(i),-1,1))`; API dùng độ, nội bộ radian. Không suy công suất.
7. **Tích phân nhiệm vụ:** mẫu t_i đại diện `[t_i,min(t_i+step,end))`. `T_s=sum(I_s*dt_i)`, tương tự Earth/both; tỷ lệ `100*T/mission_hours`. Gián đoạn là tổng dt dài nhất của chuỗi false liên tiếp, có tính đầu/cuối. Không tính mốc end và không forward-fill mẫu thiếu. Nhiệm vụ có trạng thái null thì không có metric hoặc MCDA hoàn chỉnh.
8. **Ràng buộc và MCDA:** criteria trong manifest được dùng để chấm và được ghi lại trong manifest kết quả; chỉ phương án đạt tất cả ngưỡng được chấm và xếp hạng. Benefit `(x-lower)/(upper-lower)`; cost `(upper-x)/(upper-lower)`; clamp [0,1]; hai mốc bằng nhau →0,5. `F=sum(w_i*S_i)`, tổng w=1. Hòa điểm: site_id rồi landing UTC. Tối ưu chỉ trong tập site × landing đã khảo sát; không có nghiệm trả ranking rỗng và lưu lý do.

| Tiêu chí MCDA | Trọng số | Mốc cố định | Hướng |
|---|---:|---|---|
| Sun ratio | 0,35 | 0–100% | Cao tốt |
| Earth ratio | 0,35 | 0–100% | Cao tốt |
| Slope max footprint | 0,20 | 0–20° | Thấp tốt |
| Riley TRI tâm | 0,10 | 0–10 m | Thấp tốt |

Ngưỡng nhiệm vụ minh họa giữ nguyên: Sun và Earth ≥50%; slope ≤10°; TRI tâm ≤8 m; max_dark và max_comm_gap ≤48 h. Không tự nới chúng để tạo nghiệm. Cấu hình thực thi ghi vào manifest; các con số này chưa phải yêu cầu kỹ thuật của phương tiện hay chuẩn NASA.

## Nhật ký thay đổi

- 12/11/2026 — Khởi tạo SRS hợp nhất từ GĐ1/GĐ2; thêm FR-03/04/05/09 và yêu cầu bảo toàn output cho GĐ3. Chưa tuyên bố các hạng mục mới hoàn thành.
- 12/11/2026 — Thêm wide_dem: HEAD + 206, lưu metadata gốc, subset native 20 m ±45 km và overview 80 m ±280 km; tính trước giới hạn giải nén mỗi cửa sổ 256 MiB. Thêm candidates: tâm lưới 25 m, đĩa bán kính 50 m, slope max ≤10°, TRI max ≤8 m, mean TRI thuộc tứ phân vị thấp và khoảng cách tâm ≥750 m. Không thay điều kiện khi thiếu điểm.
- 12/11/2026 — Thêm range_cache sau lỗi tile thiếu byte: từng đoạn 256 KiB phải trả đúng 206/Content-Range/ETag/chiều dài, checksum đoạn, tối đa ba lần thử và ngân sách 384 MiB mỗi subset, không fallback tải toàn bộ. Thêm 26 ca kiểm thử GĐ3; tổng tạm thời đã chạy 108 ca đạt.
- 12/11/2026 — Thêm multiscale_horizon và phase3: kiểm tra 50/100/150/200/250 km, hai lần tăng bán kính cuối sai khác ≤0,01°. Ổn định số học không tự xác nhận địa hình ngoài vùng. Nhánh nghiêm ngặt giữ unknown; tùy chọn ceiling cao độ toàn Moon phải được ghi là giả định và lưu kết quả có điều kiện trong thư mục con riêng. Không được gọi nhánh đó là kết quả NASA được chứng nhận. Hai landing minh họa mặc định 12 và 26/11/2026, mỗi nhiệm vụ 7 ngày, UTC 1 h; ngưỡng/mốc/trọng số vẫn minh họa.
- 12/11/2026 — Bổ sung kiểm thử đầu-cuối tổng hợp: hai nhiệm vụ, strict unknown, nhánh có điều kiện, MCDA/ranking và bảo toàn artifact cũ. Kiểm thử phát hiện observer_height kế thừa từ manifest cũ; đã sửa GĐ3 khai báo rõ observer 2 m nhất quán với tia và Horizons. Tổng hiện tại 110 kiểm thử đạt, không có lỗi.
- 12/11/2026 — Lần chạy 250 km còn 25/5760 hướng chưa ổn định qua hai lần tăng R; lưu nguyên kết quả ở site04_phase3_radius250. Mở rộng đến 275/285 km, dùng toàn overview 80 m ±304 km từ các tile đã cache (0 byte HTTP mới cho subset này), không tải toàn COG native 20 m. Hai landing ban đầu chưa có nghiệm theo ngưỡng; mở rộng tìm kiếm sang 15 thời điểm 00:00 UTC hàng ngày 12–26/11 trong cùng ephemeris đã cache. Không nới bất kỳ ngưỡng/tolerance nào.
- 12/11/2026 — Hoàn tất lần thực chạy offline: 5760 hướng đủ terrain, thay đổi 250→275 và 275→285 km bằng 0 trong mô hình lấy mẫu; strict vẫn unknown ngoài vùng. Nhánh ceiling 12 km đánh giá 120 phương án, 19 đạt ngưỡng, tốt nhất C86 ngày 21/11 điểm 0,9673934413. Xác minh 27 artifact DEMO/GĐ2 không đổi; 110 kiểm thử đạt. Bằng chứng đầy đủ ở PHASE_3_VALIDATION.md và các manifest.

## Cấu hình và interface Giai đoạn 3

`python -m lunar_model.phase3` là entry point mới, giữ main.py DEMO và phase2.py như cũ. `--count` nhận 5–10, mặc định 8; `--landing` có thể lặp, mặc định 15 ngày bắt đầu 00:00 UTC từ 12 đến 26/11/2026; mission mặc định 168 h, step 1 h. `--offline` yêu cầu subset có manifest/checksum và cache ephemeris đủ cho đúng request. Output khác raw/DEMO/GĐ2; kiểm tra checksum các output cũ trước và sau lần chạy.

Chân trời gồm trường độ tin cậy theo hướng, bảng hội tụ và scope. Tolerance 0,01° là tiêu chí số học minh họa, không là sai số vật lý được chứng nhận. Bước AZ 0,5° và tia 5/20/80 m; chưa có bảo đảm vật cản giữa tia hoặc dưới độ phân giải. Cơ sở Đông–Bắc địa phương và độ cong dùng R=1.737.400 m; phải kiểm tra phép chiếu tương thích trước khi ghép raster.

`--terrain-ceiling-m` không có giá trị mặc định. Nếu khai báo, nó là giả định mô hình bắt buộc lưu trong assumptions, result_class và scope; không được đặt far_field_certified=true hoặc bỏ nhãn điều kiện. Mức 12.000 m dùng trong thử nghiệm là engineering ceiling dựa trên mức cao quan sát được công bố cộng khoảng đệm, chưa là bound NASA chứng nhận. Nhánh strict vẫn được lưu riêng.

Các đại lượng ánh sáng/LOS chỉ xét tâm Sun/Earth và che khuất địa hình trong mô hình; chưa có link budget, công suất pin, nguy cơ đá nhỏ, xử lý đĩa thiên thể/nhật thực hoặc chứng nhận phương tiện. MCDA mốc cố định và ràng buộc minh họa như GĐ2, giữ nguyên quy tắc không chấm điểm phương án bị loại.

## Truy vết triển khai và kiểm chứng

| Yêu cầu | Mã chính | Kiểm chứng |
|---|---|---|
| FR-01/02 | raster.py | test_phase2.py; metadata/checksum và đối chiếu slope |
| FR-03 | wide_dem.py, range_cache.py | test_phase3: subset/overview, 206, ETag, chiều dài, ngân sách, offline |
| FR-04 | candidates.py | test_phase3: xác định, footprint, NoData, low TRI, separation, không nới ngưỡng |
| FR-05/06 | multiscale_horizon.py, validation.py | test_phase3: ridge xa, hội tụ, far-field bound, không lấp NoData, nhãn giả định |
| FR-07 | horizons.py | response thật lưu sẵn, lỗi/timeout/header/timestamp/cache ở test_phase2 |
| FR-08/09 | pipeline.py, metrics.py, optimization.py, scoring.py | test_model.py và test đầu-cuối GĐ3 |
| FR-10/NFR-01 | schemas.py, phase3.protected_output | schema v1 và test bảo toàn thư mục/artifact |
| NFR-02/03 | tests, SRS và các báo cáo PHASE_n_VALIDATION | Số kiểm thử thực chạy; manifest có nguồn và scope |
