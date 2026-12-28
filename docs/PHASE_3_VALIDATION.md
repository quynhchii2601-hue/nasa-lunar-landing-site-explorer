# Báo cáo Giai đoạn 3 — DEM diện rộng, ứng viên và hội tụ chân trời

Ngày thực hiện: 12/11/2026 tại `E:\NASA`. Báo cáo được cập nhật theo bằng chứng thực thi. SRS hợp nhất: [SRS.md](SRS.md). Không tạo lại dự án, không xây giao diện 3D, không ghi đè DEMO hoặc kết quả Giai đoạn 2.

## Trạng thái kiểm chứng

Đã hoàn tất lần chạy đến 285 km và chạy lại kiểm thử: **110 passed, 0 failed**, gồm nguyên 82 bài cũ và 28 bài mới. Đã chọn 8 ứng viên địa hình và dùng Sun/Earth thật để khảo sát 15 thời điểm bắt đầu nhiệm vụ, tổng 120 phương án. Cả 5.760 hướng ổn định số học ở hai lần tăng bán kính cuối. Kết quả strict vẫn unknown cho phần ngoài DEM chưa có bound; nhánh có giả định ceiling 12 km tính đủ 120 phương án, có 19 phương án đạt ngưỡng. Không gọi nhánh có điều kiện là kết quả NASA được chứng nhận.

## 1. DEM diện rộng và cách truy cập

Nguồn chính thức: [PGDA sản phẩm 90](https://pgda.gsfc.nasa.gov/products/90), [Barker et al. 2023](https://doi.org/10.3847/PSJ/acf3e1).

Đã khảo sát ưu tiên `LDEM_80S_20MPP_ADJ.TIF` qua HEAD, một Range nhỏ và Rasterio/GDAL metadata. URL: `https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/LDEM_80S_20MPP_ADJ.TIF`.

| Thuộc tính | Giá trị đã đọc |
|---|---|
| Dung lượng toàn file | 2.696.082.051 byte, khoảng 2,51 GiB |
| Kích thước native | 30400 × 30400, Float32 |
| Độ phân giải native | 20 × 20 m |
| Bbox chiếu | ±304000 m theo X/Y |
| Hệ chiếu | Moon sphere, south polar stereographic, IAU:30135 trong WKT |
| Frame vật thể | MOON_ME của DE421 theo tài liệu sản phẩm; mã CRS không tự xác nhận frame |
| Bán kính tham chiếu | 1737400 m |
| Cao độ | Mét trên cầu tham chiếu LOLA/LRO; scale=1, offset=0 |
| NoData | NaN |
| Overview | 2, 4, 8, 16, 32, 64 |
| Tile | 512 × 512 |
| ETag | W/"a0b2f283-189327867b8" |
| Last-Modified | 07/07/2023 22:28:19 GMT |
| HTTP Range | Đã nhận 206 và đúng Content-Range/chiều dài |

Chưa tải toàn bộ file và không có SHA-256 toàn file. Nguồn remote nhận dạng bằng URL/ETag/kích thước/Last-Modified; các subset và đoạn cache có checksum riêng. WKT, affine và tags nguyên gốc được lưu trong `data/cache/wide_dem/remote_metadata.json` và metadata của từng subset.

Adapter lấy native 20 m trong hình vuông ±45 km. Lần đầu lấy overview 80 m trong hình vuông ±280 km để khảo sát R≤250 km; sau kiểm tra hội tụ, mở rộng dùng toàn overview 80 m ±304 km cho R≤285 km. Đây là toàn mức overview 80 m, **không phải toàn COG native 20 m**. Đã tính trước dung lượng giải nén Float32 lần lượt khoảng 77,25; 186,92; 220,34 MiB, đều dưới giới hạn 256 MiB mỗi cửa sổ. Con số này không phải byte nén truyền HTTP hoặc mức RAM Float64 của pipeline. Source overview không khai báo thuật toán resample; không được giả định nó bảo toàn đỉnh cao nhất.

| Subset dùng trong lần cuối | Kích thước | Dung lượng local | Khoảng cao độ (m) | Mask hợp lệ |
|---|---:|---:|---:|---:|
| Native 20 m, ±45 km | 4500 × 4500 | 69.384.719 byte | −4251,2964 đến 1959,4177 | 100% |
| Overview 80 m, ±304 km | 7600 × 7600 | 198.656.171 byte | −7295,8828 đến 7026,4448 | 100% |

SHA-256 subset 20 m: `52e9941bc44ed96b1e1bf92a795126c4653452f8b7953c8a6d993dfcec91c171`.

SHA-256 subset 80 m cuối: `8551b1839f484d1006036ee4d995f0346c4ac786acdd68dc653c868324aaa21d`.

Cache Range có 823 đoạn, tổng 215.744.512 byte. Mở rộng từ subset ±280 km ra toàn overview ±304 km tận dụng các tile đã đọc, **0 byte HTTP mới** theo bộ đếm của adapter trong lần đó. Mức byte cache không phải tổng byte mạng của tất cả lần thử, vì lần đọc GDAL trực tiếp bị lỗi trước đó không có bộ đếm này. Không có bản toàn COG 2.696.082.051 byte trong dữ liệu local.

Lần đọc trực tiếp `/vsicurl/` ban đầu gặp tile thiếu byte. Đã bổ sung cầu HTTP Range chỉ đọc: đoạn 256 KiB, kiểm tra 206/Content-Range/ETag/chiều dài, checksum cache, tối đa ba lần thử và ngân sách 384 MiB mỗi subset. Các đoạn hợp lệ được giữ để tiếp tục, không có fallback tải toàn file hoặc thay tile thiếu bằng mặt phẳng.

Hai DEM cùng hệ chiếu số học, bán kính và frame tài liệu. Kiểm tra chồng phủ 25.600 tâm 5 m, lấy cách 100 m, cho chênh cao Site04−DEM rộng: median −0,041795 m, mean 0,002744 m, MAE 0,519605 m, RMSE 0,817897 m và P95 tuyệt đối 1,447590 m. Không tự trừ bias hoặc sửa cao độ nguồn. Độ phân giải và điều chỉnh track khác nhau có thể gây chênh cao ở đường nối; đối chiếu này không phải ground truth độc lập. Chi tiết ở `dem_overlap.json`.

## 2. Ứng viên địa hình

Quét 404.496 tâm lưới cách nhau 25 m trong Site04. Với mỗi tâm, kiểm tra toàn bộ 317 pixel trong đĩa bán kính 50 m: đầy đủ DEM và gradient Horn/Riley, slope max ≤10°, TRI max ≤8 m. Có 14.034 tâm đạt hai ngưỡng cứng. Trong đó giữ mean TRI thuộc 25% thấp nhất, cutoff 0,768853945 m, được 3.509 tâm. Xếp mean TRI tăng, slope max tăng rồi row/column; chọn greedy với khoảng cách tâm ≥750 m. Không chọn ngẫu nhiên, không nới ngưỡng. Đây là tìm kiếm trên lưới tâm đã nêu, không phải tối ưu liên tục mọi tọa độ.

| site_id | Vĩ độ (°) | Kinh độ Đông (°) | Cao độ (m) | Slope max 50 m (°) | TRI mean 50 m (m) |
|---|---:|---:|---:|---:|---:|
| SITE04_R1641_C86 | −89,63078131 | −130,07257925 | 863,7864 | 3,1314 | 0,25371 |
| SITE04_R2851_C966 | −89,54170549 | −162,54944028 | 1241,8540 | 2,7915 | 0,26769 |
| SITE04_R2646_C386 | −89,53411057 | −149,98221785 | 1652,6978 | 4,0815 | 0,33031 |
| SITE04_R1296_C3136 | −89,71494951 | 129,36636085 | −2772,9417 | 3,8694 | 0,34220 |
| SITE04_R946_C91 | −89,69256995 | −113,60210366 | 613,0554 | 4,2125 | 0,34882 |
| SITE04_R1426_C321 | −89,68324720 | −129,67764058 | 638,7980 | 4,2833 | 0,35152 |
| SITE04_R3161_C611 | −89,47382774 | −158,13357453 | 1293,3424 | 6,0601 | 0,36453 |
| SITE04_R2596_C951 | −89,58080752 | −160,50308383 | 1129,9291 | 4,1228 | 0,37193 |

Tất cả footprint có tỷ lệ pixel hợp lệ 100%; TRI max trong các footprint 0,8703–2,2206 m. `sites.csv` giữ TRI tâm theo Data Contract v1; mean/max footprint ở `footprints.csv`. Dùng các raster GĐ2 có checksum nguồn đúng DEM gốc, cùng lưới và mask, không tính lại rồi ghi đè chúng.

TRI thấp có thể phản ánh nội suy DEM; chưa có count/error rasters để xác nhận mật độ đo và sai số từng footprint. Đây là sàng lọc địa hình minh họa, không là chứng nhận an toàn hoặc danh sách địa điểm NASA phê duyệt.

## 3. Phương pháp chân trời và phân biệt giả định

Ưu tiên DEM Site04 5 m nơi còn hỗ trợ nội suy; dùng native 20 m ở phần còn lại trong khoảng 30 km và overview 80 m ở vùng xa. Tia vòng lớn, AZ Bắc thật, tính EL bằng vectơ trên cầu cùng datum. NoData bên trong raster mịn không tự được lấp bởi raster thô; chỉ đổi nguồn khi ra khỏi footprint hỗ trợ nội suy của nguồn mịn. Không giả định ngoài DEM là phẳng.

Bước tia 5 m đến 25 km, 20 m đến 30 km và 80 m phía ngoài; bước AZ 0,5°. Lần đầu ghi cực đại tại 50/100/150/200/250 km. Có 25/5760 hướng tăng >0,01° từ 150 đến 200 km, nên chưa đạt yêu cầu hai khoảng tăng R cuối dù 200→250 km đã ổn định. Không nới tolerance: lưu nguyên thí nghiệm ở `data/processed/site04_phase3_radius250/`, tăng tiếp đến 275 và 285 km.

Lần cuối có 40.320 dòng hội tụ = 8 điểm ×720 hướng ×7 bán kính. Cả 5760 hướng có đầy đủ mẫu terrain; thay đổi cực đại lớn nhất ở hai khoảng 250→275 và 275→285 km đều **0,000000°**. Điều này xác nhận hội tụ bán kính của mô hình lấy mẫu hiện tại, không xác nhận sai số vật lý bằng 0.

Hội tụ số học trong vùng finite DEM không tự chứng minh chân trời vật lý ngoài vùng. Vì vậy nhánh chính giữ unknown nếu chưa có bound ngoài vùng; không tính tỷ lệ, gián đoạn hay MCDA từ unknown.

Tùy chọn thử nghiệm `--terrain-ceiling-m 12000` tạo thư mục riêng `conditional_ceiling_12000m`. Giả định này giới hạn mọi cao độ hướng kính trên Moon ≤12 km, lấy mức cao quan sát 10.786 m được [NASA/LROC công bố](https://science.nasa.gov/photojournal/highest-point-on-the-moon/) làm bối cảnh và thêm khoảng đệm. **Đây là giả định kỹ thuật, không phải upper bound toàn Moon đã được NASA chứng nhận.** Không được dùng kết quả có điều kiện để thay kết quả nghiêm ngặt.

Dưới giả định ceiling đó, với r_i=R+z_ceiling ≥r_observer, `EL(d)=atan2(r_i cos(d/R)−r_observer, r_i sin(d/R))` giảm theo d trong (0,πR). Do đó EL tại bán kính cuối là upper bound các điểm xa hơn trong mô hình. Ở 285 km, bound tùy observer nằm khoảng −2,633236 đến −1,746957°. Chỉ hướng đã hội tụ, đủ coverage và bound này thấp hơn horizon đã quan sát ít nhất tolerance mới được complete **trong nhánh có điều kiện**. Cả 5.760 hướng đạt kiểm tra này với ceiling 12 km. Chưa có bảo đảm subpixel hoặc vật cản hẹp giữa các tia.

## 4. Horizons và tìm kiếm theo thời gian

Đã truy vấn đủ 16 response Sun/Earth thật cho 8 tọa độ, observer cao hơn mặt đất 2 m. Khoảng API từ 12/11/2026 00:00 UTC đến 03/12/2026 00:00 UTC, bước 1 giờ, 505 mốc mỗi điểm: tổng 4.040 dòng ephemeris. Giữ cùng cách kiểm tra header/frame/radii/tọa độ/đơn vị và cache của GĐ2; không phát sinh thiên văn giả.

Lần đầu so sánh hai nhiệm vụ bắt đầu 12/11 và 26/11/2026 00:00 UTC. Chưa có nghiệm theo toàn bộ ngưỡng. Tiếp tục tìm trên **15 thời điểm 00:00 UTC hàng ngày 12–26/11**, mỗi nhiệm vụ 168 giờ, sử dụng đúng chuỗi ephemeris đã cache; không cần gọi thêm API hoặc nới ngưỡng. Tổng 8×15=120 phương án. Mẫu cuối từng nhiệm vụ không cộng thời lượng; không kéo dài nhiệm vụ thành toàn bộ khoảng API 21 ngày.

Ngưỡng: Sun ≥50%, Earth ≥50%, slope max ≤10°, TRI tâm ≤8 m, tối/mất LOS lâu nhất ≤48 giờ. MCDA dùng cùng trọng số và mốc cố định đã có. Lọc ràng buộc trước khi chấm điểm; phương án bị loại để trống MCDA theo hợp đồng hiện tại. Tất cả ngưỡng/trọng số/ngày bắt đầu là lựa chọn minh họa, không phải tiêu chuẩn NASA.

## 5. Kết quả hội tụ, metrics và MCDA

**Nhánh strict:** `data/processed/site04_phase3/`. Có 5760 dòng horizon unknown; ephemeris thật có 4040 dòng. `blocked_scenarios.csv` có 120 dòng, `scenarios.csv` và `ranking.csv` chỉ có header. Mô hình không biến unknown thành thông hướng hoặc tỷ lệ 0.

**Nhánh có điều kiện:** `data/processed/site04_phase3/conditional_ceiling_12000m/`. Có 5760 hướng complete trong scope mô hình, 4040 dòng visibility, 120 dòng scenarios, không có phương án bị chặn vì thiếu mẫu/horizon; 19 phương án đạt ngưỡng và 101 phương án bị loại. `ranking.csv` chứa đúng 19 phương án đạt, giảm dần MCDA. 5/8 địa điểm không có nhiệm vụ đạt tất cả ngưỡng trong tập thời điểm đã thử, dù địa hình đã qua sàng lọc.

Phương án tốt nhất theo từng địa điểm có nghiệm, **chỉ trong nhánh giả định ceiling**:

| Địa điểm | Số nhiệm vụ đạt | Bắt đầu tốt nhất UTC | Sun (%) | Earth (%) | Tối max (h) | Mất LOS max (h) | MCDA |
|---|---:|---|---:|---:|---:|---:|---:|
| SITE04_R1641_C86 | 6 | 2026-11-21 00:00 | 100 | 100 | 0 | 0 | 0,9673934413 |
| SITE04_R2646_C386 | 6 | 2026-11-19 00:00 | 99,4048 | 100 | 1 | 0 | 0,9548696310 |
| SITE04_R946_C91 | 7 | 2026-11-20 00:00 | 100 | 100 | 0 | 0 | 0,9541683391 |

SITE04_R1641_C86 bắt đầu ngày 21 và 22/11 có cùng điểm cao nhất; quy tắc hòa điểm chọn ngày sớm hơn 21/11. Phương án dẫn đầu có Sun/Earth/both đều 168 h theo tích phân bước 1 h trong nhiệm vụ 7 ngày. Đây không phải xác nhận liên tục ở độ phân giải nhỏ hơn 1 h hoặc chất lượng vô tuyến.

Đối chiếu MCDA bằng tay: `0,35 + 0,35 + 0,20×(20−3,1314127445)/20 + 0,10×(10−0,1292431206)/10 = 0,9673934413`. Việc bỏ phương án không đạt và tie-break được giữ đúng như mô-đun cũ.

Ví dụ cho thấy cần tối ưu thời gian: tại C86, bắt đầu 26/11 có Sun 69,6429%, Earth 56,5476%, nhưng max_dark=51 h và max_comm_gap=73 h, nên bị loại. Không tự giảm ngưỡng gián đoạn hoặc coi phương án này là khả thi.

Các bảng kết quả là đại lượng **dẫn xuất từ DEM/JPL thật theo mô hình và giả định đã khai báo**. Không phải dữ liệu đo trạng thái chiếu sáng/LOS tại chỗ, không phải kết quả phê duyệt của NASA và không phải chứng nhận hạ cánh an toàn.

## 6. Kiểm thử và bảo toàn kết quả

Đã chạy lại 82 bài cơ sở đạt trước sửa. Lần kiểm thử cuối đã chạy: **110 passed, 0 failed**, không có cảnh báo. Bổ sung 28 ca cho lựa chọn ứng viên/NoData/spacing/low-TRI, đọc native/overview COG nhỏ, cache offline/checksum, 206/Range sai, ETag thay đổi, retry thiếu byte, ngân sách byte, hình học far-field ceiling, hội tụ giả/không hội tụ, NoData nguồn mịn và bảo vệ thư mục cũ. Kiểm thử đầu-cuối tổng hợp xác nhận strict/conditional tách riêng, hai nhiệm vụ và MCDA/ranking. Fixture tổng hợp chỉ dùng trong test; không được xuất thành kết quả NASA.

Lần chạy thực đã xác minh **27 artifact DEMO/GĐ2 không thay đổi**, bằng SHA-256 trước/sau, `prior_outputs_unchanged=true`. Cả lần 250 km và 285 km đã chạy thành công bằng cache/offline cho ephemeris; lần 285 km dùng các subset đã xác minh. `pip check` báo `No broken requirements found`. Không ghi đè raw, không xóa các subset/lần thử trước.

## 7. Mã và hướng dẫn chạy

Thêm `range_cache.py`, `wide_dem.py`, `candidates.py`, `multiscale_horizon.py`, `phase3.py`, `tests/test_phase3.py`. Bổ sung validator để không cho bỏ nhãn điều kiện khi dùng ceiling. Không thêm dependency mới.

```powershell
cd E:\NASA
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider
# HEAD/metadata trước; chỉ tải các subset cần thiết:
.\.venv\Scripts\python.exe -m lunar_model.phase3
# Khi đã có subset và cache Horizons đầy đủ:
.\.venv\Scripts\python.exe -m lunar_model.phase3 --offline
# Thử nghiệm có giả định, kết quả luôn vào thư mục con riêng:
.\.venv\Scripts\python.exe -m lunar_model.phase3 --offline --terrain-ceiling-m 12000
```

Có thể đọc metadata remote bằng `rasterio.open('/vsicurl/'+url)` trong GDAL env đã cấu hình; để đọc cửa sổ có kiểm tra byte và giới hạn tải, dùng `wide_dem.cache_window`. Không cần tải bản 2,51 GiB để chạy cấu hình hiện tại. Nếu chủ động muốn tải toàn file về sau, cần tự kiểm tra dung lượng đĩa, kết nối và checksum/phiên bản; pipeline này không thực hiện việc đó.

## 8. Artifact chính và giới hạn còn lại

`site04_phase3/` có sites/footprints/candidate_selection, wide_dem_metadata, dem_overlap, horizon/convergence/quality, ephemeris/visibility, blocked_scenarios, scenarios/ranking và run_manifest. Nhánh `conditional_ceiling_12000m/` có năm CSV chuẩn, ranking, metrics và manifest riêng với assumptions. Lần 250 km được bảo toàn trong `site04_phase3_radius250/`. Metadata và cache Range nằm ở `data/cache/wide_dem/`, raw request/response JPL ở `data/cache/horizons/`.

Giới hạn chưa giải quyết:

- Chưa có upper bound cao độ toàn Moon được chứng nhận để bỏ giả định 12 km; nhánh strict còn unknown và chưa có MCDA thực tế vô điều kiện.
- Overview 80 m có thể làm mượt đỉnh; chưa kiểm tra hội tụ theo AZ, kích thước pixel hoặc bước tia một cách đầy đủ. Kiểm tra bán kính bằng 0° thay đổi không đồng nghĩa sai số vật lý bằng 0°.
- Đường nối 5/20/80 m còn chênh do nội suy/điều chỉnh track; chưa có count/error rasters và lan truyền bất định. TRI thấp không chứng minh mặt đất không có đá/hố nhỏ.
- Ephemeris/horizon dùng tâm thiên thể, chưa xử lý đĩa/nhật thực; mốc 1 h có thể bỏ qua gián đoạn ngắn. Earth LOS không phải chất lượng liên lạc.
- Frame MOON_ME/DE421 được đối chiếu tài liệu/header; chưa có kiểm chứng độc lập bằng SPICE. Không huấn luyện AI, không xây 3D hoặc hệ thống chứng nhận hạ cánh.

Bước tiếp theo hợp lý là xác minh bound địa hình toàn cục hoặc bổ sung mô hình toàn Moon có kiểm soát sai số, kiểm tra hội tụ độ phân giải/AZ/thời gian, bổ sung uncertainty và kiểm chứng độc lập trước khi công bố kết luận nhiệm vụ.
