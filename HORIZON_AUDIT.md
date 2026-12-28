# Audit Backend NASA: horizon và terrain coverage trong strict

Ngày: 13/11/2026, Asia/Saigon. Phạm vi: backend Python và dữ liệu hiện có trong `E:\NASA`; không làm Frontend. Đây là audit kỹ thuật và kiểm chứng mô hình lấy mẫu, không phải chứng nhận khả kiến thực địa.

## 1. Kết luận và nguyên nhân gốc

**Strict vẫn BLOCKED/UNKNOWN. Không tuyên bố strict PASS.** Nguyên nhân trực tiếp của bộ Phase 3 hiện tại là chưa khống chế địa hình ngoài bán kính khảo sát 285 km, dù mọi mẫu bên trong tia hợp lệ và cực đại đã hội tụ theo bán kính. Không phát hiện lỗi công thức cầu, đảo phương vị hoặc lỗi nội suy trên các trường hợp đã kiểm tra có thể giải thích việc blocked hiện tại.

Có hai yếu tố riêng:

1. **Thiếu bằng chứng địa hình ngoài vùng:** chưa có DEM/envelope toàn miền có khả năng che khuất, gắn cùng datum/frame và có bất định đủ để loại trừ vật cản xa. Bán kính ổn định không chứng minh phía ngoài không có đỉnh cao hơn đường chân trời.
2. **Giới hạn triển khai đường xác nhận:** `lunar_model/multiscale_horizon.py:35` luôn trả `converged_but_unbounded_terrain_beyond_DEM` khi `terrain_ceiling_m is None`. Hàm chưa nhận bằng chứng coverage toàn miền hoặc envelope dựa trên dữ liệu. Thêm DEM rộng hơn vào pipeline hiện tại vẫn không tự tạo strict complete. Đây là cổng bảo thủ có chủ đích, phù hợp SRS hiện tại; không được xóa cổng để làm test PASS.

Trần **12.000 m là giả định mô hình**, không phải kết quả quan sát, không phải ground truth và không được dùng để xác nhận strict. Các giá trị địa hình cao nhất từng công bố cũng không tự trở thành bound toàn Mặt Trăng có chứng nhận. Nhánh conditional phải giữ nguyên nhãn và assumptions.

| Nhóm nguyên nhân | Kết luận cho bộ Phase 3 hiện tại | Bằng chứng/địa chỉ |
|---|---|---|
| Thiếu mẫu bên trong 285 km, NoData/rìa | Không phải nguyên nhân trực tiếp của 5.760 hướng hiện tại; chỉ xác nhận trên mẫu tia | `multiscale_horizon.py:120`; đối chứng coverage từng hướng |
| Chưa khống chế ngoài vùng | **Nguyên nhân trực tiếp** | `multiscale_horizon.py:35`; 5.760 status cùng lý do |
| Chưa hội tụ bán kính | Không còn ở run 285 km; run lịch sử 250 km có 25 hướng | `multiscale_horizon.py:33`; giữ nguyên artifact lịch sử |
| Sai công thức độ cong/khoảng cách | Không phát hiện trong miền đã kiểm tra | `raster.py:155`; oracle Cartesian và nghiệm cầu giải tích |
| Sai tọa độ cực Nam/AZ | Không phát hiện trên CRS và site hiện có | `multiscale_horizon.py:100`; Cartesian ↔ PROJ và ridge quay theo kinh độ |
| Lỗi triển khai chuyển unknown thành visible | Không phát hiện; luồng hiện tại giữ null | `visibility.py:45`, `metrics.py:38`, `pipeline.py:101` |
| Thiếu ephemeris | Không phải nguyên nhân hiện tại | Parse lại 16 response cache offline cho 8 site, đối chiếu 4.040 dòng |
| Sai số lấy mẫu/gộp DEM | **Chưa chứng minh đủ chính xác vật lý** | Tia AZ 0,5°, bước 5/20/80 m, overview không bảo toàn max đã xác minh |

Không đồng nhất “không phát hiện lỗi trên phạm vi kiểm tra” với “thuật toán không thể có lỗi”.

## 2. Tài liệu và đường gọi đã đọc

Đã đọc `docs/SRS.md` v0.4, `docs/FINAL_MODEL_CHECK.md`, báo cáo Phase 3 và API contract backend; kiểm tra mã `raster.py`, `multiscale_horizon.py`, `wide_dem.py`, `horizons.py`, `visibility.py`, `schemas.py`, `validation.py`, `metrics.py`, `pipeline.py`, `phase3.py` cùng regression tests liên quan. `backend/` hiện chứa tài liệu hợp đồng; mã thực thi nằm ở `lunar_model/`.

Đường truy vết blocked cụ thể:

1. `phase3.py:175`: chọn radii 50/100/150/200/250/275/285 km; gọi profile không truyền ceiling ở nhánh strict.
2. `multiscale_horizon.py:103`: lấy mẫu vòng lớn, ưu tiên DEM lồng; tính EL và cực đại tích lũy theo radius.
3. `multiscale_horizon.py:28`: thiếu bất kỳ mẫu cần thiết → `missing_terrain`; dòng 33: thay đổi hai radius cuối >0,01° → `radius_not_converged`; dòng 35: đủ mẫu và hội tụ nhưng thiếu far-field bound → unknown.
4. `multiscale_horizon.py:123`: góc horizon chính thức để `None` nếu incomplete; cực đại đã lấy mẫu chỉ lưu bảng quality/convergence.
5. `schemas.py:132`: complete phải có góc, unknown phải để trống. `visibility.py:9` nội suy tuần hoàn chỉ qua hai hướng complete trong max gap; tại hướng đúng nút lấy null của nút unknown.
6. `visibility.py:45`: Sun/Earth null nếu horizon null; both null nếu một nguồn null. Không dùng horizon=0 hoặc coi null là nhìn thấy/ban đêm.
7. `metrics.py:38`: từ chối tổng hợp khi có unknown; `pipeline.py:101` ghi blocked thay vì tạo scenario/score; `phase3.py:213` lưu strict riêng.

Kết quả thực tái kiểm: **5.760 horizon unknown; 4.040 dòng visibility có Sun/Earth/both đều null; 120 kịch bản blocked; 0 evaluated.** Không đổi ngưỡng, trọng số MCDA hoặc các bảng khoa học cũ.

Phase 2 có giới hạn khác: bảng local diagnostics lịch sử gồm 1.080 hướng, tất cả `edge_or_nodata`, đoạn liên tục hợp lệ 5.590–13.105 m. Nhãn này gộp rìa/NoData nên không tự quy mọi dòng cho lỗ NoData. Run 250 km có 5.735 hướng hội tụ nhưng chưa bound và 25 hướng chưa hội tụ. Không dùng các run cũ này để mô tả sai nguyên nhân run 285 km.

## 3. Kiểm tra hình học và lấy mẫu

### Hệ tọa độ và phương vị

Quy ước hiện tại: cầu R=1.737.400 m, height hướng kính, longitude Đông dương, latitude planetocentric; trên cầu bằng planetodetic. AZ Bắc thật 0°, Đông 90°. `Geod(a=R,b=R).fwd` sinh điểm bằng khoảng cách cung trên cầu tham chiếu; không lấy khoảng cách Euclid hoặc hướng grid làm khoảng cách/AZ thật. Grid south-polar stereographic quay tương đối với Bắc thật theo kinh độ.

Oracle độc lập dùng cơ sở Cartesian up/east/north tại site, quay `u_target=cos(d/R)*up+sin(d/R)*(sin(AZ)*east+cos(AZ)*north)`, rồi chiếu stereographic bằng công thức giải tích. Không gọi `Geod.fwd`, `spherical_elevation`, `bilinear` hoặc `sample_nested` để sinh kết quả oracle. PROJ được dùng làm công cụ đối chiếu bổ sung; tài liệu xác định `f=0` là cầu và đường geodesic là vòng lớn. [PROJ Geodesic calculations](https://proj.org/en/stable/geodesic.html).

25 tổ hợp gồm kinh độ sát ±180°, latitude −90°, −89,999999° và vùng site thực; 6 khoảng cách 5 m–400 km. Test tại đúng cực là kiểm tra phép toán với meridian đã chọn: Bắc tại đúng cực không có định nghĩa duy nhất độc lập kinh độ. Adapter Horizons hiện từ chối latitude đúng ±90° (`horizons.py:38`); không tuyên bố hỗ trợ nhiệm vụ tại điểm cực chính xác.

CRS của DEM được kiểm tra cầu Moon, đơn vị mét; profile so phép đổi tọa độ các lớp trước khi dùng chung x/y (`multiscale_horizon.py:91`). Oracle giải tích còn đối chiếu toàn bộ tia thực trong miền 285 km. Tên datum trong WKT không phải bằng chứng độc lập về đăng ký body frame: tài liệu PGDA xác định MOON_ME/DE421 cho các sản phẩm đang dùng, nhưng audit không có ground control hoặc phép kiểm tra SPICE độc lập. [PGDA sản phẩm 90](https://pgda.gsfc.nasa.gov/products/90), [PGDA sản phẩm 78](https://pgda.gsfc.nasa.gov/products/78).

### Công thức độ cong

`raster.py:155` tính `EL=atan2((R+z_i)*cos(d/R)−(R+z_0+h), (R+z_i)*sin(d/R))`. Đây là phép chiếu vector target−observer lên up và phương tiếp tuyến trong mặt phẳng vòng lớn; đúng với các đại lượng đầu vào đã khai báo. Không có phép trừ độ cong phẳng thêm lần nữa.

Đối chứng độc lập lấy target Cartesian có bán kính R+z, trừ observer Cartesian rồi tính `atan2(dot(delta,up),hypot(dot(delta,east),dot(delta,north)))`. Hai nghiệm giải tích bổ sung: mặt cầu đồng cao với h=0 có EL=−d/(2R); observer cao h nhìn tiếp tuyến cầu tại `d=R*acos(R/(R+h))`, góc `−acos(R/(R+h))`. Test h=2/100/1.000 m đạt. Sai số nhỏ của phép đối chiếu chỉ là sai số số học, không phải sai số DEM thật.

### DEM, NoData, rìa và seam

- `raster.py:70`: đọc mask trước, áp dụng scale/offset, chuyển NoData/nonfinite thành NaN. Ba raster hiện dùng scale=1, offset=0; metadata và checksum trong evidence.
- `raster.py:140`: nội suy quanh tâm pixel, trừ 0,5 pixel; cần đủ bốn ô hợp lệ và nằm trong support. Không extrapolate ở rìa. NoData ở corner vẫn làm null kể cả trọng số của corner bằng 0: bảo thủ, đúng hợp đồng bốn tâm hợp lệ của SRS.
- `multiscale_horizon.py:47`: nguồn mịn được ưu tiên trong footprint nội suy; NoData nội bộ không bị nguồn thô lấp. Khi ra ngoài footprint mới chuyển nguồn. Test plane có nghiệm biết trước, rìa, NoData và fallback đạt.
- Site04 5 m ưu tiên trong vùng hỗ trợ; sau đó native 20 m trong 30 km; ngoài 30 km bắt buộc lớp 80 m. Bước tia 5 m đến 25 km, 20 m đến 30 km, 80 m xa hơn; các radius được chèn đúng vào lưới khoảng cách. 5 m là bước bắt đầu, chưa kiểm soát địa vật trong đoạn 0–5 m hoặc dưới kích thước pixel.
- `wide_dem.py` từ chối subset vượt source và không pad bằng z=0. Full overview ±304 km không đồng nghĩa DEM toàn Moon, cũng không đồng nghĩa đã kiểm tra mọi địa hình trong hình vuông.
- DEM overlap 5 m/20 m lịch sử: 25.600 mẫu, MAE **0,519605 m**, RMSE **0,817897 m**; không tự hiệu chỉnh datum/bias. Đây là discrepancy hai mô hình có quan hệ nguồn, **không phải lỗi so ground truth độc lập**. Audit không chạy lại toàn bộ bước selection/terrain; chỉ đọc thống kê overlap lịch sử.

### Ngoài vùng và độ phân giải

`classify_direction` chỉ dùng ceiling khi khai báo tường minh. Với bán kính terrain ≥ observer và `0<d<πR`, đạo hàm góc có dấu của `r_observer*cos(d/R)−r_terrain`, nên âm; EL của ceiling tại radius cuối là bound cho phần xa hơn **dưới giả định ceiling**. Logic không chứng minh giả định đó đúng với Mặt Trăng thật.

Test phản ví dụ đặt một đỉnh toán học 60 km tại 400 km: vẫn có thể nâng horizon sau ba radius có cực đại bằng nhau. Đỉnh này hoàn toàn tổng hợp, không phải quan sát. Điều này xác nhận lý do không suy coverage từ hội tụ radius.

Khoảng cách giữa tia 0,5° tại 285 km xấp xỉ 2,5 km; đỉnh 80 m ở giữa hai tia có thể bị bỏ qua. Bilinear trên overview và nội suy góc tuyến tính không cung cấp upper envelope. Ngay cả khi mọi pixel hữu hạn, “coverage_complete” trong quality chỉ có nghĩa **đủ mẫu tia của mô hình**. Chưa xác nhận các dải giữa tia, các đỉnh dưới pixel hoặc sai số nội suy DEM.

## 4. Illumination và Earth line-of-sight

`horizons.py:44` yêu cầu `coord@301`, GEODETIC lon/lat, altitude `(z+h_AGL)/1000` km, target 10/399, Quantity 4, AIRLESS, UTC. Parser xác nhận target, Moon 301, pole label, bán kính 1737,4 km, observer và lưới thời gian; Sun/Earth dùng cùng timestamp và observer 2 m AGL. Đã parse lại cache thật và so với ephemeris lưu, không gọi mạng lấy ephemeris mới.

JPL xác định AZ từ Bắc quay qua Đông, elevation so với mặt phẳng vuông góc local zenith và tọa độ lunar mean-Earth DE421. Quy ước này khớp horizon cầu hướng kính hiện tại. [JPL Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html).

Visibility dùng tâm thiên thể và điều kiện **EL > horizon**; bằng biên là false. Test equality, seam 359°/0°, Sun unknown với Earth xác định đều đạt. Solar incidence là hình học hướng Sun/pháp tuyến; không phải tỷ lệ chiếu sáng hay công suất. `phase3.py:92` vẫn có thể xuất góc tới hình học khi visibility unknown nhưng phải mang status unknown; không suy có ánh sáng từ riêng cosine/góc tới.

Giới hạn: chưa có kiểm chứng ephemeris bằng SPICE độc lập, chưa xử lý đĩa Sun/Earth, eclipse, link budget hoặc lan truyền bất định thời điểm chuyển trạng thái. Parse lại cùng nguồn JPL là kiểm tra consistency/provenance, không phải ground truth độc lập cho illumination/LOS. Mẫu giờ/phút không loại trừ gián đoạn ngắn giữa các mốc.

## 5. Bằng chứng thực chạy, sai số và PASS/FAIL

### Artifact audit mới

- `scripts/horizon_audit.py`: tái chạy profile hiện tại, oracle riêng cho 8 site ×720 hướng, parse cache và kiểm checksum artifact cũ.
- `tests/test_horizon_audit.py`: 34 test case bổ sung; oracle hình học, nghiệm tiếp tuyến, ridge ở bốn kinh độ, NoData/rìa, phản ví dụ far field, aliasing và visibility null.
- `data/processed/horizon_audit/evidence.json`: phiên bản thư viện, metadata/checksum input, coverage, so sánh và sensitivity.
- `data/processed/horizon_audit/ray_comparison.csv`: toàn bộ 5.760 đối chiếu theo site/AZ.
- `data/processed/horizon_audit/geometry_tests.json`: thống kê nghiệm tổng hợp và kết quả pytest.

### Kết quả định lượng

| Đối chứng | N | MAE | RMSE | Max tuyệt đối | Cách hiểu |
|---|---:|---:|---:|---:|---|
| EL trên nghiệm hình học tổng hợp, độ | 150 | 1,4520×10⁻¹³ | 4,0461×10⁻¹³ | 2,3164×10⁻¹² | Ground truth toán học tổng hợp |
| Vị trí vòng lớn Cartesian ↔ PROJ, m | 150 | 1,9458×10⁻¹⁰ | 2,2476×10⁻¹⁰ | 4,8884×10⁻¹⁰ | Đối chiếu công cụ số, không phải geolocation thực |
| Tọa độ chiếu giải tích ↔ PROJ, m | 150 | 1,7443×10⁻¹⁰ | 2,1066×10⁻¹⁰ | 4,8385×10⁻¹⁰ | Không thấy nhầm phép chiếu cực Nam |
| Cực đại tia current ↔ oracle trên DEM thật, độ | 5.760 | 8,2836×10⁻¹² | 2,6180×10⁻¹¹ | 3,8896×10⁻¹⁰ | Cùng DEM, khác cách sinh ray/chiếu/nội suy/tính EL |
| Cực đại current ↔ artifact lịch sử, độ | 5.760 | 0 | 0 | 0 | Tái lập chính xác; không là sai số vật lý bằng 0 |
| EL từng điểm ↔ Cartesian, độ | 489.600 | 1,6155×10⁻¹¹ | 1,7699×10⁻¹⁰ | 4,3771×10⁻⁹ | Lấy mỗi 100 điểm theo tia để thống kê, không phải tất cả điểm |
| C86: giảm một nửa bước khoảng cách tại AZ cũ, độ | 720 | **0,00117539** | **0,00495128** | **0,04777534** | Độ nhạy lấy mẫu trên cùng DEM; tăng cực đại 0…0,04777534° |
| C86: AZ giữa tia + nửa bước khoảng cách so nội suy cũ, độ | 720 | **0,00472428** | **0,00751515** | **0,05127464** | Joint angular/radial refinement; signed −0,02093874…+0,05127464° |

**Phát hiện định lượng đáng chú ý:** dù hai lần tăng radius cuối có thay đổi 0°, tăng mật độ lấy mẫu tại `SITE04_R1641_C86` vẫn làm horizon thay đổi hơn 0,01°. Vì thế không thể dùng tolerance hội tụ radius 0,01° để khẳng định sai số lấy mẫu hay sai số vật lý ≤0,01°. Thí nghiệm này chỉ khảo sát một site; chưa xác định worst case của tám site, và profile dày hơn vẫn là mô hình, chưa là ground truth.

Coverage thực chạy: 8 site ×720 AZ ×8.439 mẫu = **48.608.640 mẫu terrain**; 7.999.234 mẫu từ Site04 5 m, 22.240.766 từ native 20 m, 18.368.640 từ overview 80 m. Cả 5.760 hướng đủ mẫu, oracle/current không có hướng sai số lượng mẫu; hai thay đổi radius cuối lớn nhất bằng 0°. Thí nghiệm dày hơn dùng 1.440 hướng ở C86, bước AZ 0,25° và bước khoảng cách 2,5/10/40 m; tất cả 1.440 hướng vẫn strict unknown.

| Raster thực đọc | Kích thước | Bounds projected, m | Pixel hữu hạn |
|---|---|---|---:|
| Site04 5 m | 3.200×3.200 | x [−9.000, 7.000], y [−15.000, 1.000] | 100% |
| Native 20 m subset | 4.500×4.500 | x/y [−45.000, 45.000] | 100% |
| Overview 80 m subset | 7.600×7.600 | x/y [−304.000, 304.000] | 100% |

100% pixel hữu hạn không có nghĩa 100% pixel chứa quan sát laser trực tiếp; nội suy đã có ngay trong sản phẩm DEM nguồn. Tỷ lệ pixel hữu hạn và đủ mẫu tia cũng không đo coverage khoa học ngoài vùng.

Không có ground truth horizon/illumination/Earth LOS độc lập cùng site, observer, thời gian và frame trong workspace. Do đó **MAE/RMSE vật lý cho ba đại lượng này: N/A**, không báo 0°. Nghiệm hình học tổng hợp có ground truth giải tích; các so sánh DEM thật chỉ đo chênh giữa triển khai/mô hình, không xác định độ đúng của địa hình thật.

| Kiểm tra | PASS/FAIL/trạng thái | Ý nghĩa |
|---|---|---|
| Regression toàn bộ | **PASS: 159 passed, 0 failed**, 8,65 s | Gồm 125 test có sẵn và 34 case mới |
| Cartesian/PROJ và elevation độc lập | **PASS** | Sai số trong ngưỡng số học của test; gồm vùng cực và seam kinh độ |
| Nghiệm cầu/tangent và ridge đúng hướng | **PASS** | Không thấy lỗi độ cong hoặc nhầm Bắc grid/Bắc thật |
| Pixel center, NoData, rìa và fallback | **PASS** | Không lấp lỗ/ngoài vùng thành zero hoặc visible |
| Giữ unknown và chặn metric/MCDA | **PASS** | Hành vi bảo thủ đúng; không có kết quả strict được xác nhận |
| Tái lập profile từ dữ liệu thật | **PASS** | 5.760/5.760 current khớp archive, sai khác oracle max <10⁻⁷°, không lệch số mẫu |
| Cache Sun/Earth và artifact cũ | **PASS** | 16 cache hit, 4.040 dòng khớp; 97/97 checksum artifact bảo vệ không đổi |
| Hội tụ theo radius trên mẫu hiện tại | **PASS số học** | Hai thay đổi cuối bằng 0; không là sai số vật lý bằng 0 |
| Giả thuyết audit: refinement thay đổi ≤0,01° ở C86 | **FAIL** | Max 0,047775° tại AZ cũ, 0,051275° tại midpoint; đây là phép sàng lọc bổ sung, không thay acceptance radius của SRS |
| Độ chính xác ≤0,01° trên địa hình thực toàn miền | **CHƯA ĐƯỢC CHỨNG MINH** | Tolerance radius không phải ngưỡng sai số vật lý |
| Strict coverage và khả kiến được xác nhận | **BLOCKED/UNKNOWN** | Thiếu bằng chứng far field và cơ chế xác nhận bằng dữ liệu |
| Ground truth illumination/Earth LOS | **CHƯA CÓ** | Không có MAE/RMSE quan sát độc lập để chấm PASS |

Lệnh tái lập tại root bằng virtualenv hiện có:

```powershell
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=data/processed/horizon_audit_pytest
.\.venv\Scripts\python.exe -m scripts.horizon_audit
```

Python toàn cục không có pytest; lệnh `python -m pytest` ban đầu không chạy được test. Kết quả 159 PASS là từ `.venv`, không tính lần thiếu module là một lần regression thành công. Script audit chỉ ghi thư mục audit; chạy lại pytest quản lý thư mục tạm riêng. Không có Git metadata trong workspace để tạo diff; thay đổi được liệt kê đầy đủ dưới đây.

## 6. Thay đổi thực hiện

Chỉ thêm `scripts/horizon_audit.py`, `tests/test_horizon_audit.py`, báo cáo này và artifact bằng chứng/thư mục test tạm. **Không sửa mã runtime trong `lunar_model/`**, vì chưa xác định lỗi runtime thực sự trên dữ liệu hiện tại. Không đổi chữ ký API/schema CSV v1, trọng số, constraint, horizon, ephemeris hay ranking cũ. Giới hạn lấy mẫu đã được ghi rõ trong SRS nên không tự thay thuật toán để tạo kết quả thuận lợi.

Đã hash trước/sau **97 file** trong raw, DEMO, Phase 2, Phase 3 strict/conditional và run radius250: **97/97 không đổi**. Checksum từng file trong `evidence.json`. Ba DEM đầu vào được ghi checksum riêng; trong đó subset 20 m là `52e9941bc44ed96b1e1bf92a795126c4653452f8b7953c8a6d993dfcec91c171`, subset 80 m là `8551b1839f484d1006036ee4d995f0346c4ac786acdd68dc653c868324aaa21d`. Không có tải DEM mới hoặc ghi lại artifact khoa học cũ. Các thư mục không nằm trong danh sách 97 file không được tuyên bố đã hash toàn bộ.

## 7. Dữ liệu cần bổ sung và điều kiện đóng audit strict

Không thể quy định một radius hữu hạn mới như 350/400 km rồi tự coi đã đủ nếu chưa có upper bound hợp lệ cho phần ngoài radius đó. Kế hoạch dữ liệu phải gồm cả coverage, effective resolution và bất định:

1. **Miền gần:** giữ DEM Site04 5 m đúng MOON_ME/DE421; bổ sung count map, total-Z error, clones/point cloud phù hợp, kiểm tra đoạn gần observer và seam. Sản phẩm PGDA cung cấp các loại dữ liệu này; pixel spacing không phải effective resolution. [PGDA Site04 và các sản phẩm liên quan](https://pgda.gsfc.nasa.gov/products/78).
2. **Miền trung/xa hiện có, đến ít nhất 285 km quanh từng site:** bổ sung native 20 m cho phần đang dùng overview 80 m, hoặc pyramids max-preserving có provenance được xác minh, kèm error/effective-resolution/count maps. Native 20 m hiện chỉ cache trong hình vuông ±45 km quanh cực; phần xa chưa có native. Cần halo đủ bốn tâm nội suy, không chỉ bbox cắt đúng radius. Nếu dùng max pyramid, phải xử lý slope/curvature và bất định khi suy upper envelope, không thay pixel average bằng max rồi coi đã chứng minh.
3. **Ngoài 285 km:** cần mosaic DEM toàn Moon hoặc envelope cao độ bảo thủ có nguồn và bất định cho toàn miền chưa loại trừ hình học. Có thể tổ chức nền toàn cầu 100–250 m cho screening/envelope rồi refine native ≤20–80 m nơi còn có thể nâng horizon; các con số này là đề xuất triển khai, **không phải độ phân giải đã chứng minh đủ**. Nếu chỉ có DEM trung bình 100–250 m thì chưa đóng được strict. Cần coverage 360° theo từng site; square ±304 km và nhãn “80S” hiện tại không đáp ứng yêu cầu toàn miền này.
4. **Góc phương vị/bước tia:** muốn mỗi tia cách nhau ≤80 m ở 285 km cần bước khoảng ≤0,0161°; cho 20 m khoảng ≤0,00402°. Ngay cả vậy cũng chưa chứng minh bắt được đỉnh hẹp hơn pixel. Ưu tiên upper envelope theo cell/sector hoặc ray traversal có conservative bounds thay vì chỉ tăng tia. Thực hiện sensitivity trên cả 8 site và các seam; chưa suy kết quả một site cho toàn bộ tập.
5. **Cơ chế xác nhận:** sau khi có dữ liệu, bổ sung đường chứng minh far field từ dữ liệu và uncertainty, phân biệt bounded-by-data với bounded-by-assumption; giữ unknown cho khoảng chưa chứng minh. Test phải có missing patch, ridge xa, vật cản giữa tia, frame mismatch và oracle độc lập. Không gọi `far_field_certified=true` chỉ vì hội tụ số học hoặc tải được file lớn hơn.
6. **Ground truth phù hợp:** cần profile horizon độc lập cùng observer/meridian/datum hoặc ray tracing mesh/DEM độc lập đã đăng ký; cho illumination/LOS cần nguồn độc lập cùng timestamps và quy tắc center/disk. Báo MAE/RMSE góc chỉ trên tập có đối chứng hợp lệ, kèm tỷ lệ coverage; kiểm tra sai phân trạng thái và sai số thời điểm chuyển trạng thái riêng. Một triển khai khác trên cùng DEM chỉ giúp xác minh thuật toán, chưa chứng minh địa hình đúng.

Strict chỉ được xét lại sau khi có bằng chứng cho phần ngoài vùng, sai số DEM/lấy mẫu và cơ chế phân loại bảo thủ từ dữ liệu. Cho đến khi đó, nhánh ceiling 12 km tiếp tục là conditional; strict tiếp tục unknown và không có metric/MCDA hoàn chỉnh.
