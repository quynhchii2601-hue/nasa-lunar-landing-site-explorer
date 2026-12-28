# Kế hoạch cải thiện Horizon: upper bound, độ chính xác và coverage

Ngày: 13/11/2026, Asia/Saigon. Trạng thái: **phân tích/thiết kế; chưa triển khai thuật toán runtime mới**. Strict tiếp tục UNKNOWN/BLOCKED. Trần 12 km không phải quan sát hay bằng chứng coverage. Không thay API, schema v1, trọng số MCDA, ngưỡng nhiệm vụ hoặc kết quả khoa học cũ.

## 1. Kết quả cần ưu tiên

Khuyến nghị thiết kế **horizon có khoảng bao [L(A), U(A)] bằng traversal toàn cell và upper envelope theo sector**, với cây phân cấp max có kiểm soát coverage/provenance. Tăng số tia chỉ dùng để chẩn đoán và kiểm chứng, không dùng thay cho bằng chứng bảo thủ.

Điều tra mới cho thấy:

- Sai khác C86 **0,047775°** nằm trên tia 71,5°, tại 500–502,5 m, sát rìa support DEM 5 m. Cần giải cực đại nội cell và xử lý seam có chứng cứ; không thể quy sai khác này cho DEM xa 80 m.
- Sai khác C86 **0,051275°** ở 71,25° chủ yếu là bỏ sót theo khoảng cách: **0,00109253°** phần góc + **0,05018211°** phần khoảng cách. Đây không phải hai sai số độc lập để cộng các max toàn tập với nhau.
- Thử cả 8 site tìm thấy thay đổi lớn hơn tại R3161_C611: **0,116291°** trên AZ cũ và **0,120792°** ở midpoint. Cực đại radial lệch lớn nhất của cả tám site đều thuộc DEM 5 m, khoảng cách **77,5–9.007,5 m**. Chỉ bổ sung DEM xa không giải quyết được sai số lấy mẫu gần.
- Toàn bộ **175 regression tests PASS**; thiết kế upper-bound chưa được coi là đã triển khai/kiểm chứng toàn diện. 126 file thuộc danh sách bảo vệ không đổi; runtime không đổi. Dữ liệu thật không có ground truth vật lý độc lập cho MAE/RMSE horizon.

## 2. Tài liệu, mã nguồn và hợp đồng đã rà soát

Đã đọc lại [HORIZON_AUDIT.md](HORIZON_AUDIT.md), [SRS v0.4](docs/SRS.md), [FINAL_MODEL_CHECK.md](docs/FINAL_MODEL_CHECK.md), tài liệu Phase 3 và backend data contract. Các đường mã liên quan đã kiểm tra gồm:

| Vai trò | Mã hiện tại và điểm cần giữ/đổi ở giai đoạn sau |
|---|---|
| DEM, nội suy, hình học | `lunar_model/raster.py:12/70/140/155/185`: CRS cầu, mask/scale, tâm pixel, công thức EL và profile local |
| Nguồn DEM lồng, tia và strict | `lunar_model/multiscale_horizon.py:9/35/47/69/103/114/120`: classify, gate far field, ưu tiên nguồn, bước tia, đổi nguồn tại 30 km, coverage chỉ trên mẫu |
| Tải dữ liệu và cache | `wide_dem.py`, `range_cache.py`: subset/overview, checksum/ETag/Range/budget; chưa có uncertainty envelope hoặc pyramid max |
| Observer/thiên văn | `horizons.py`: Moon ME, radius, UTC, observer và target Sun/Earth; không đổi conventions |
| Visibility và missing | `visibility.py:9/29/31/35`, `schemas.py`, `validation.py`: nội suy tuyến tính hiện tại không phải upper bound; null không được đổi thành visible |
| Tổng hợp/kết quả | `metrics.py`, `pipeline.py:74`, `phase3.py:175/200/213`, `phase2.py`, `io.py`: unknown chặn metrics; strict/conditional tách riêng |
| Site và cấu hình | `candidates.py`, `terrain.py`, `config.py`: giữ tám site, observer 2 m, constraints/MCDA; không chọn lại site để giảm sai khác |
| Bằng chứng/test | `scripts/horizon_audit.py`, `tests/test_horizon_audit.py`, tests Phase 2/3/model và scripts kiểm tra công thức/độ nhạy hiện có |

SRS FR-05/06 yêu cầu hình học cầu, kiểm tra hội tụ và bảo toàn unknown; tolerance radius 0,01° không phải sai số vật lý. Các nhãn PASS có giới hạn trong FINAL_MODEL_CHECK không được mở rộng thành chứng nhận coverage. Không sửa hai tài liệu lịch sử này trong lượt lập kế hoạch.

## 3. Thí nghiệm refinement và truy nguyên C86

### 3.1 Thiết kế thí nghiệm tách yếu tố

Giữ nguyên ba DEM, site/height/observer và radii 50/100/150/200/250/275/285 km. Chạy hàm runtime hiện có để quan sát, không thay mã của nó:

| Nhãn | AZ | Bước khoảng cách | Dùng để tách |
|---|---|---|---|
| B | 0,5° | 5/20/80 m | Profile gốc từ artifact; đã tái tính khớp chính xác |
| A | 0,25° | 5/20/80 m | Chỉ thêm hướng giữa hai tia, giữ bước khoảng cách |
| D | 0,5° | 2,5/10/40 m | Chỉ giảm bước khoảng cách; lấy các hướng chẵn của J |
| J | 0,25° | 2,5/10/40 m | Refinement kết hợp |

Tại midpoint `a+0,25°`, đặt `I_B=(B(a)+B(a+0,5°))/2`. Khi đó:

```text
radial_original = D(a) - B(a)
angular_midpoint = A(a+0,25°) - I_B
radial_midpoint = J(a+0,25°) - A(a+0,25°)
joint_midpoint = angular_midpoint + radial_midpoint
```

Max của tổng có thể ở hướng khác max của từng thành phần. `angular_midpoint` có thể âm vì tuyến tính cũng có thể đánh giá quá cao; refinement radial không giảm cực đại vì lưới mới chứa lưới cũ. Tám site đều xác nhận hai bất biến này. MAE/RMSE dưới đây là **độ chênh mô hình cùng DEM**, không phải lỗi so ground truth thật.

### 3.2 C86, trường hợp 0,047775338938°

| Thuộc tính | B: AZ 71,5°, bước gốc | D: cùng AZ, nửa bước |
|---|---:|---:|
| Cực đại EL | 0,064607785772° | 0,112383124711° |
| Khoảng cách cung | 500,0 m | 502,5 m |
| Cao độ nội suy | 866,422511 m | 866,845267 m |
| Nguồn | DEM Site04 5 m | DEM Site04 5 m |
| Patch nội suy, index từ 0 | row 1588, col 0 | row 1588, col 0 |
| u/v trong patch | 0,668989 / 0,857606 | 0,242334 / 0,596894 |

Bốn cao độ patch là `[[867,169922; 866,274597], [866,985352; 866,107178]] m`. Không phải lỗi độ cong hoặc thay đổi thiên văn: refinement chỉ thêm điểm nằm cao hơn trên cùng patch của mô hình.

Điểm quan trọng hơn: rìa support phía Tây của DEM mịn là **x=−8.997,5 m**. Tia 71,5° cắt rìa này ở **503,919962 m**. Ngay phía trong, EL của mặt nội suy 5 m tiến đến **0,13950034°**; ngay phía ngoài, source chuyển 20 m cho EL khoảng **−0,11280368°**. Hai bề mặt lệch **2,220140 m** ở seam. Vì vậy, mô hình lồng hiện tại có bước nhảy tại nơi đổi nguồn. Cực đại sát biên còn cao hơn D khoảng **0,027117°**, cho thấy nửa bước cũng chưa giải hết cực đại của chính mô hình.

Đây là **bất liên tục giữa hai bề mặt DEM dẫn xuất**, không phải quan sát một vách địa hình thật và chưa chứng minh lỗi datum. Không tự bù offset, nối mượt seam hoặc sửa height để làm kết quả thuận lợi. Traversal phải xét cả giới hạn một phía tại rìa support, không chỉ tâm mẫu.

### 3.3 C86, trường hợp 0,051274635538°

Ở AZ **71,25°**:

- Hai hướng B 71°/71,5° có EL **0,087830394012° / 0,064607785772°**; nội suy giữa là **0,076219089892°**.
- A tại 71,25°: **0,077311618666°**, d=500 m.
- J tại 71,25°: **0,127493725430°**, d=502,5 m, row 1588 col 0, x=−8.997,427506 m.
- Phần góc **+0,001092528774°**; phần radial **+0,050182106764°**; tổng **+0,051274635538°**.

Rìa support nằm ở **502,584731 m**, chỉ xa hơn điểm J khoảng **0,084731 m** theo cung; seam 5 m/20 m ở đây lệch **2,149934 m**. Ở C86, max phần góc thuần lại nằm tại **71,75°: 0,049558524573°**. Không được gọi max joint 0,051275° là “sai số phương vị thuần”.

Nguồn số liệu: [peak_forensics.json](data/processed/horizon_improvement_analysis/peak_forensics.json), [c86_seam_diagnostics.json](data/processed/horizon_improvement_analysis/c86_seam_diagnostics.json). Các giới hạn sát seam dùng ±10⁻⁵ m quanh điểm giao và được ghi là chẩn đoán số, không phải phép đo thực địa.

### 3.4 Đánh giá trên toàn bộ tám site

Đơn vị góc: độ. Mỗi hàng radial có 720 hướng gốc; mỗi hàng midpoint có 720 hướng giữa tia. Tên site rút gọn từ `SITE04_`.

| Site | Radial MAE | Radial RMSE | Max radial | Max góc thuần | Max joint midpoint | Số joint >0,01° tuyệt đối |
|---|---:|---:|---:|---:|---:|---:|
| R1641_C86 | 0,001175 | 0,004951 | 0,047775 | 0,049559 | 0,051275 | 68/720 |
| R2851_C966 | 0,000563 | 0,001502 | 0,016087 | 0,059010 | 0,059010 | 79/720 |
| R2646_C386 | 0,001896 | 0,006331 | 0,055335 | 0,036269 | 0,055205 | 111/720 |
| R1296_C3136 | 0,000146 | 0,000317 | 0,003119 | 0,027414 | 0,027702 | 121/720 |
| R946_C91 | 0,001015 | 0,005029 | 0,040729 | 0,040567 | 0,041474 | 94/720 |
| R1426_C321 | 0,000505 | 0,001368 | 0,015999 | 0,029415 | 0,029415 | 53/720 |
| R3161_C611 | 0,002031 | 0,009676 | **0,116291** | 0,036484 | **0,120792** | 84/720 |
| R2596_C951 | 0,000572 | 0,001550 | 0,018507 | **0,060176** | 0,060176 | 99/720 |

Cả A và J của mỗi site có 1.440/1.440 hướng đủ mẫu terrain theo định nghĩa hiện tại và **1.440/1.440 unknown**. Tổng A và J là 23.040 phép đánh giá hướng; bảng so sánh có 11.520 dòng, mỗi dòng chứa cả hai kết quả. B ở các AZ trùng được tái tính **khớp tuyệt đối** artifact gốc. 7/8 site có max radial >0,01°; 8/8 có max joint >0,01°. Đây là thất bại của giả thuyết “refinement nhỏ hơn 0,01°”, không phải vi phạm ngưỡng accuracy vật lý đã được SRS định nghĩa.

Trường hợp xấu nhất R3161_C611: AZ radial 288°, d=77,5 m, nguồn 5 m; joint ở 288,25°, cùng d=77,5 m. Không khái quát mọi sai khác thành seam: tại đây patch row 3170 col 622 nằm trong DEM; tối ưu nội cell gần observer là một vấn đề riêng.

## 4. Bảng so sánh phương pháp hiện tại và đề xuất

| Tiêu chí | Hiện tại: ray sampling | Chỉ refinement dày hơn | Đề xuất: cell traversal + sector upper envelope |
|---|---|---|---|
| Đại lượng | Max của các mẫu trên hướng AZ | Max nhiều mẫu hơn | Khoảng bao điểm/hướng và upper bound cho mọi vị trí trong sector |
| Ridge giữa mẫu radial | Có thể bỏ sót | Giảm rủi ro, không loại trừ | Xét mọi patch cắt tia, bao cực đại liên tục bên trong patch |
| Vật cản giữa tia AZ | Nội suy hai cực đại không bảo thủ | Vẫn còn khoảng giữa tia | Phân phối cell vào mọi sector có thể giao footprint của nó |
| Độ cong/phương vị | Vòng lớn + cầu Moon | Giữ nguyên | Giữ hình học; dùng bounds spherical/Cartesian đã chứng minh |
| Đường tia trong grid | Lấy điểm bằng Geod | Lấy thêm điểm | Giao **cung cong** với cell; không coi vòng lớn chiếu stereographic là đường thẳng bất kỳ |
| DEM seam | Đổi nguồn tại support, có thể nhảy | Thấy thêm cực đại sát seam | Partition support, xét cả hai giới hạn một phía; physical envelope xử lý bất định/coregistration riêng |
| Pixel max | Không có chứng minh max-preserving của overview | Không phục hồi được đỉnh mất trong overview | Pyramid max của **patch native + halo + mask/bounds**, không max của overview đã làm mượt |
| NoData | Chỉ biết trên mẫu | Có thể phát hiện thêm lỗ | Unknown cell/sector được theo dõi cả giữa tia; không prune do thiếu dữ liệu |
| Far field | None ceiling → unknown | Không thay bản chất | Sổ coverage mọi miền, node bound bằng dữ liệu/loại trừ hình học; còn miền unresolved → unknown |
| Bất định | Chưa lan truyền vào horizon | Không đo được bằng refinement | Tách model bounds, sai số dữ liệu và confidence; không coi RMS là hard bound |
| Điều kiện dừng | Hai delta radius ≤0,01° | Tùy bước, chưa có chứng minh | Khoảng hình học đạt epsilon và mọi node liên quan đã xử lý/prune bằng chứng; hết budget → unresolved |
| CPU/RAM | Hàng chục triệu mẫu; mảng raster lớn | Chi phí tăng theo AZ×distance | Cây tile streaming, branch-and-bound; worst case vẫn lớn, cần benchmark |
| API/visibility | Một góc/null và nội suy tuyến tính | Giữ interface nhưng không thêm guarantee | Sidecar envelope version mới; engine query dùng U/L, không đưa U như góc nominal vào v1 |
| Trạng thái hiện nay | Đã triển khai | Đã chạy diagnostic trên 8 site | **Thiết kế, chưa triển khai runtime và chưa đạt nghiệm thu** |

## 5. Thiết kế conservative upper bound

### 5.1 Phân biệt bốn lớp thông tin

| Lớp | Đại lượng cần lưu | Có thể kết luận gì |
|---|---|---|
| Hình học số trên DEM cố định | `L_model(A), U_model(A), eps_numeric, surface_definition` | Bao được cực đại **mô hình** nếu traversal/bounds đã kiểm chứng |
| Nội suy/mô hình bề mặt DEM | Pixel centers, bilinear patch, source priority, seam, interpolation-error model | Max bốn góc bao bilinear, không tự bao địa hình chưa quan sát |
| Độ phân giải hiệu dụng | Count map, khoảng trống laser, effective-resolution map, native/overview lineage | Pixel spacing 5/20/80 m không chứng minh bắt được mọi ridge/đá kích thước tương ứng |
| Bất định dữ liệu/đăng ký | Vertical/radial intervals, observer error, XY/frame error, biases/correlation, confidence/scope | Chỉ chuyển từ model envelope sang physical envelope khi có bằng chứng đủ mạnh |

PGDA công bố count map, total-Z uncertainty dạng RMS và clones cho các site 5 m; phần lớn pixel có nội suy. Đây là dữ liệu cần cho uncertainty, không phải chứng nhận bound tuyệt đối. [PGDA sản phẩm 78](https://pgda.gsfc.nasa.gov/products/78). Không tự cộng `k×RMS` để gắn nhãn strict: RMS không là worst-case; xét đồng thời hàng triệu cell còn có vấn đề multiplicity/correlation. Nếu dùng phân bố thống kê, phải xuất loại kết quả probabilistic với confidence toàn miền, không đổi thành strict deterministic.

### 5.2 Đơn vị xử lý là patch và miền support

Định nghĩa patch là hình chữ nhật giữa bốn tâm pixel mà bilinear sử dụng. Với bốn số hữu hạn và trọng số không âm tổng bằng 1, `z_model(p) ≤ max(z00,z01,z10,z11)` trên toàn patch. Cây max phải gộp **patch có halo một tâm** ở biên tile; không đồng nhất ô raster quanh tâm với support patch.

Mỗi node chứa footprint cầu bảo thủ, khoảng cao độ, mask coverage toàn bộ, lineage các node con, resolution/effective-resolution, frame/datum và uncertainty. Parent upper phải ≥ mọi child upper. Node có bất kỳ lỗ không được “bỏ qua NaN rồi lấy max hữu hạn” để chứng nhận coverage.

Với physical bound, cần `r_plus = R + sup(z_model + validated_error_envelope)` trên **toàn footprint**, bao gồm sai số nội suy/subpixel và registration nếu chưa được bao sẵn. Không cộng trùng total-Z RMS với thành phần interpolation đã nằm trong nó; phải có ledger thành phần và giả thiết tương quan. Nếu không có hard envelope thì `U_physical` chưa xác lập; vẫn có thể tính `U_model` riêng.

Trong overlap: giữ định nghĩa surface priority 5/20/80 m cho model để đối chiếu lịch sử. Physical envelope không tự coi nguồn mịn là ground truth; lưu seam discrepancy và uncertainty coregistration. Bound xung đột hoặc thiếu provenance → conflict/unknown; không tự căn cao độ, làm mượt hoặc chọn nguồn cho horizon thấp hơn.

### 5.3 Bound góc của một node

Với observer radius `r_o∈[r_o_minus,r_o_plus]`, terrain radius `r∈[r_minus,r_plus]`, và khoảng góc tâm bảo thủ `θ∈[θ_min,θ_max]⊂(0,π)`:

```text
E(r, r_o, θ) = atan2(r cosθ − r_o, r sinθ)
∂E/∂r   = r_o sinθ / D                  > 0
∂E/∂r_o = −r sinθ / D                   < 0
∂E/∂θ   = r (r_o cosθ − r) / D
D = (r cosθ − r_o)² + (r sinθ)²
```

Do đó upper chọn **r_plus** và **r_o_minus**, rồi lấy max tại hai đầu θ và điểm `θ*=acos(r_plus/r_o_minus)` nếu `0<r_plus<r_o_minus` và θ* nằm trong khoảng. **Không luôn dùng θ_min**: terrain thấp hơn observer có thể đạt max tại tiếp tuyến bên trong khoảng. Nếu `r_plus≥r_o_minus`, E giảm theo θ nên θ_min đủ. Bound được làm tròn ra ngoài kèm ngân sách số học; chia node để làm chặt.

`θ_min/θ_max` và azimuth support phải bao **mọi điểm trong footprint**, kể cả cực trị nội cell, tangency, seam ±180° và 359/0°. Chỉ biến đổi bốn góc hoặc lấy khoảng cách đến tâm cell chưa phải chứng minh bounds. Hướng triển khai: inverse projection bằng interval arithmetic hoặc spherical cap đã chứng minh bao footprint; mở rộng theo XY/observer uncertainty. Không tự nhận WKT số học tương đương là đã đăng ký ME/PA. [Tham số stereographic của PROJ](https://proj.org/en/stable/operations/projections/stere.html).

Node chứa observer/θ=0 có singularity và khả năng U=90°; phải xử lý bằng mô hình clearance/địa hình gần và observer uncertainty. Không cắt bỏ 0–5 m chỉ để có kết quả hữu hạn. Miền antipodal θ=π cần nhánh hình học riêng trước khi hỗ trợ toàn cầu.

**Ngân sách số học:** vài test float64 không chứng minh outward rounding của atan2/trig. Giai đoạn prototype phải chọn interval implementation có directed rounding hoặc bound sai số đã kiểm tra với high precision. Không chỉ gọi `nextafter` một lần rồi tuyên bố mọi phép trước đó đã bảo thủ.

### 5.4 Traversal liên tục và sector

1. Chia sphere thành coverage tree theo tile/patch; node toàn miền thiếu dữ liệu tồn tại tường minh. Duy trì sector theo AZ, có wrap và uncertainty footprint.
2. Với query AZ chính xác, tìm mọi patch mà **cung vòng lớn** cắt support. Stereographic biến vòng lớn thành circle/line tùy trường hợp; grid DDA đường thẳng giữa hai projected samples có thể bỏ cell. Dùng intersection cung/cell có chứng minh hoặc subdivision enclosure; xét tiếp xúc/cạnh/góc và rìa nguồn một phía.
3. Trên mỗi đoạn trong patch, evaluate witness và upper bound liên tục; chia đoạn/node có khoảng `[L_model,U_model]` còn rộng nhất. Không yêu cầu EL cực đại rơi vào đỉnh cell hay mẫu d cố định.
4. Với sector, đưa mọi node có azimuth support giao sector vào queue. `U_sector = max(U_node)` bao mọi H(A) trong sector, kể cả đỉnh giữa hai tia. Subdivide sector/node khi U quá lỏng.
5. Prune chỉ khi bound chứng minh node không thể nâng kết quả theo tiêu chí đã ghi. Dừng với `U_model(A)−L_model(A)≤eps_geometry`; nếu hết CPU/RAM hoặc còn unknown node liên quan, ghi unresolved.

```mermaid
flowchart LR
    D[DEM native và provenance] --> V[Kiểm frame, mask, uncertainty]
    V --> T[Cây patch và coverage toàn miền]
    T --> B[Bound cell và giao cung/sector]
    B --> Q{Đã bao miền và gap đủ nhỏ?}
    Q -->|Chưa, còn budget| R[Chia node hoặc lấy dữ liệu cần thiết]
    R --> B
    Q -->|Thiếu chứng cứ hoặc hết budget| U[Unknown và lý do]
    Q -->|Đủ chứng cứ| E[Envelope có scope và proof]
```

Đối với nền toàn cầu, giữ native tiling/CRS được xác minh và tính bounds trên sphere; không ép toàn cầu vào một lưới south-polar stereographic có singularity ở phía đối diện. Cực, dateline và ranh projection là phần của topology ledger.

**Bất biến quan trọng:** witness trên một tia chỉ cho lower bound của tia đó. Max các witness trong sector không phải lower bound cho **mọi** hướng trong sector. Muốn prune toàn sector phải có `L_floor ≤ inf_A H_local(A)` đã chứng minh, rồi mới dùng `U_node≤L_floor`. Nếu chưa có L_floor, giữ node hoặc xét từng query AZ. Không nội suy hai upper bounds tuyến tính rồi coi đã bao toàn khoảng giữa chúng.

Đối với physical L(A), một điểm laser có XY uncertainty có thể lệch khỏi tia; không được chỉ hạ Z rồi coi nó vẫn là witness trên cùng AZ. Cần lower surface/footprint chắc chắn giao ray trong mọi realization được phép, hoặc dùng tối ưu theo uncertainty; nếu chưa có thì lower bound chỉ tầm thường. Upper node phải mở rộng footprint theo XY uncertainty.

### 5.5 Visibility theo interval — thiết kế tương lai, chưa nối pipeline

Nếu sau này có physical horizon interval hợp lệ và target elevation interval `[e_minus,e_plus]`:

- Có thể xác nhận visible khi **`e_minus > U_physical(A)`**, có guard số học và coverage hợp lệ cho toàn miền liên quan.
- Có thể xác nhận occluded khi **`e_plus ≤ L_physical(A)`**, bằng witness directional có chứng cứ. Witness occlusion có thể đủ để bác khả kiến mà không cần upper bound toàn cầu, nhưng đây là đường logic mới phải kiểm chứng riêng.
- Còn lại → unknown. `U_model` đơn thuần không đủ cho xác nhận physical; không lấy upper thay nominal để tính các ratio/MCDA cũ.

Sidecar v2 được đề xuất cho envelope/coverage, còn 5 CSV v1 và hàm cũ giữ nguyên. Trước khi tích hợp phải thiết kế adapter có version, semantic tests và output mới; không backfill artifact khoa học cũ. Chưa thay hành vi strict hiện tại dựa trên quy tắc mới này.

## 6. Far-field coverage bằng dữ liệu, không phải radius tùy chọn

### 6.1 Miền còn thiếu

Hiện ray tìm kiếm dừng 285 km quanh mỗi site. Overview 80 m ±304 km có support thực ra ngoài radius đó theo từng hướng; tính giao support cho 8 site cho khoảng rìa **288,381–441,219 km**. Phần 285 km đến rìa còn chưa được đưa vào horizon gốc; phần ngoài rìa không có trong DEM rộng đang dùng. Bổ sung/chạy đến rìa chỉ xử lý được một phần gap, không chứng minh toàn far field. Các giá trị này dùng hình học cầu/reference projection, chưa là chứng nhận uncertainty footprint.

Không có terrain-height bound, với `r>0`, `r_o>0` và `0<θ<π` luôn có:

```text
E(r,r_o,θ) < 90° − θ
```

Đây là upper limit khi r tiến tới vô hạn. Nếu đã có lower horizon **được chứng minh** `L(A)`, miền `θ≥90°−L(A)` có thể bị loại bằng hình học, không cần giả định trần độ cao. Miền còn lại bên ngoài DEM vẫn phải có dữ liệu/bound. Khoảng dừng là **suy ra từ bằng chứng**, không tùy chọn 350/400 km.

Min/max dùng profile sampled hiện tại làm lower witness **chỉ cho mô hình** gợi ý distance tới giới hạn hình học khoảng **1.935,7–2.785,1 km**, lớn hơn nhiều 285 km. Không dùng những số minh họa này làm phạm vi physical đã chứng nhận: chưa có lower surface với uncertainty hợp lệ. Nếu không có lower bound tốt hơn −90°, lựa chọn an toàn là coverage ledger toàn sphere, tới πR; engine hiện tại chưa xử lý topology toàn cầu và antipode nên không chỉ tăng `radii_m`.

### 6.2 Sổ bằng chứng coverage được đề xuất

Mỗi miền có một trong các trạng thái nội bộ: `covered_by_surface`, `bounded_by_data`, `excluded_by_geometry`, `unresolved`, `conditional_assumption`. Các trạng thái này là thiết kế sidecar, chưa bổ sung vào schema runtime. Một file có URL và checksum mới chỉ qua bước provenance, chưa qua bước xác nhận bound vật lý.

```text
coverage_record:
  domain: spherical polygon/cap + AZ support + radial domain
  source: product/version/URL/SHA256/ETag/retrieved timestamp
  geometry: body_frame + epoch/kernel binding + radius/datum + units + transform
  lineage: native/overview + aggregation + patch halos + source priority
  uncertainty: type(hard interval/probabilistic/unknown), scope, correlation,
               interpolation/subpixel/XY/Z/observer components, validation reference
  proof: bound method/version + inputs hash + U + numeric margin + witness IDs
  decision: retained/pruned/excluded/unresolved + explicit reason
```

Chứng chỉ far field theo query/sector chỉ hợp lệ khi partition bao toàn miền liên quan: mỗi miền được xử lý trực tiếp hoặc bị prune bằng upper bound dữ liệu/hình học đã kiểm chứng. Với một AZ, điều kiện “far field không thể nâng horizon local” chính xác là `U_far(A)≤L_local(A)` với margin bảo thủ; `≤L_local+epsilon` chỉ chứng minh đóng góp ≤epsilon, **không** chứng minh không thể nâng.

Nếu cần sector-wide thì phải dùng lower floor toàn sector như mục 5.4. NoData, uncertainty không xác định, frame mơ hồ, interval xung đột hoặc node thiếu lineage còn có thể nâng horizon → unresolved/unknown. Không chứng nhận chỉ vì checksum hợp lệ, hai radius cuối ổn định hoặc mọi mẫu hữu hạn. Statistical envelope chỉ đi vào nhánh confidence đã ghi, không nhánh strict hard-bound.

Các miền missing vẫn có thể có upper hình học tầm thường; chỉ loại được nếu so sánh với lower bound đã chứng minh thực sự thắng. Không mặc định thiếu DEM → z=0, không lấy 12 km làm fallback.

## 7. Danh sách DEM và bằng chứng cần bổ sung

| Ưu tiên | Dữ liệu | Phạm vi/độ phân giải đề xuất | Thiếu gì hiện nay và điều kiện dùng |
|---|---|---|---|
| P0 | Site04 count map, total-Z error, clones, XYZI và metadata điều chỉnh | Toàn DEM 5 m x [−9,7] km, y [−15,1] km và vùng giáp seam | Có surface nhưng chưa có count/error/realizations cho study; phải xác định RMS/độ tin cậy, effective resolution, cùng version/frame |
| P0 | Overlap 5 m/20 m với point constraints hoặc registration validation | Mọi giao support, ưu tiên C86 AZ 71–72°, d≈500–507 m; 5 m và native 20 m | Seam lệch 2,03–2,31 m trong case C86. Cần phân biệt interpolation, track bias, surface model và datum trước mọi hiệu chỉnh |
| P1 | Native `LDEM_80S_20MPP_ADJ` ngoài subset ±45 km + count/ERR/EFFRES | Toàn source cần thiết cho footprint tia/sector, native 20 m; tile + halo, không tải full tùy tiện | Ngoài 30 km engine đang dùng overview 80 m chưa chứng minh max-preserving. Xây pyramid max từ native/patch, không từ overview đã mượt |
| P1 | Native hoặc envelope xác thực cho phần 285 km→rìa source | Theo từng site/AZ, rìa support ≈288,4–441,2 km | Là phần chưa khảo sát, vẫn chưa đóng far field sau khi thêm |
| P1 | DEM/envelope ngoài source, gồm coverage toàn miền chưa loại trừ | Ưu tiên nền toàn cầu LOLA GDR 128/256 ppd cho screening (≈236,9/118,45 m theo kinh tuyến), refine ≤20–80 m ở node còn ảnh hưởng nếu có dữ liệu | Spacing này không phải hard bound hay độ phân giải đủ. Đọc label/frame ME/PA, uncertainty và gaps; không dùng map trung bình làm peak envelope |
| P1 | Metadata/calibration để tạo hard envelope hoặc simultaneous confidence band | Mọi node toàn miền còn liên quan, gồm interpolation gaps/subpixel | Hiện không có hard bounds toàn miền; nếu nguồn chỉ có RMS, strict physical vẫn chưa đủ bằng chứng |
| P2 | DEM/mesh/reference horizon độc lập | Cùng 8 observer, AGL=2 m, cùng Moon frame/radius/datum; phủ vùng kiểm chứng | Đối chiếu thuật toán trên cùng DEM chỉ kiểm chứng geometry, không là ground truth địa hình |
| P2 | Dữ liệu địa vật gần observer nếu cần xác nhận vật lý dưới pixel | Đặc biệt đoạn 0–5 m và ridge gần 77,5–500 m; finer imagery/SfS hoặc đo đạc theo yêu cầu clearance thực tế | Không khẳng định 5 m surface bắt mọi vật cản; cần ngưỡng vật cản nhỏ nhất được scope nghiệm thu quy định |

Sản phẩm PGDA 90 liệt kê surface/count/error/effective-resolution trong MOON_ME/DE421; tài liệu nguồn đã lưu tại `data/raw/documentation/PGDA_product90.html`. Lượt truy cập live sản phẩm 90 bị timeout nên dùng bản tài liệu lưu cùng dữ liệu để đối chiếu, không suy rằng đã tải sản phẩm bổ sung. [PGDA sản phẩm 90](https://pgda.gsfc.nasa.gov/products/90).

LOLA archive mô tả các mức global GDR 128/256 ppd và tile products; phải đọc label đúng sản phẩm trước khi ghép. Giá trị spacing meridional không có nghĩa pixel equirectangular là hình vuông kích thước đó ở cực. [LOLA archive SIS](https://imbrium.mit.edu/DOCUMENT/archsis.htm). Các nguồn có ME/PA khác nhau cần transform đã xác minh, không chỉ gán CRS hoặc sửa tên datum.

Chưa tải thêm DEM. Kích thước/transfer/RAM sẽ được ước lượng theo tile trước khi tải; checksum/cache giữ nguyên quy tắc HTTP Range hiện có. Ngoài native spacing, phải báo effective resolution, tỷ lệ dữ liệu hỗ trợ và miền chưa bound.

## 8. Kiểm thử đã bổ sung và kế hoạch kiểm chứng

### 8.1 Đã chạy ở giai đoạn thiết kế

`tests/test_horizon_improvement_design.py` thêm **16 case**. Helper bound chỉ nằm trong file test để kiểm công thức; chưa có coverage tree/engine chứng nhận mới.

| Test | Kết quả | Chứng minh/giới hạn |
|---|---|---|
| Upper node với r_plus/r_o_minus, 6 miền góc và 2.000 witness/miền | PASS | Witness Cartesian không vượt công thức; random test bổ trợ lập luận đạo hàm, chưa là formal proof số học runtime |
| Terrain thấp hơn observer có cực đại tiếp tuyến bên trong | PASS | Chặn thiết kế sai “luôn lấy θ_min” |
| Max bốn corner bao bilinear | PASS | Chỉ bao surface model; spike subpixel không có bound vẫn có thể cao hơn |
| Ridge rộng 1 m giữa các mẫu 5 m | PASS | Tái hiện coarse bỏ sót, refinement phát hiện; không gọi coarse algorithm là đã bắt đủ |
| Peak giữa hai ray AZ | PASS | Tái hiện bỏ sót trên lưới góc; upper sector toán học phải bao witness |
| NoData giữa hai ray | PASS | Coarse báo đủ mẫu nhưng góc thêm phát hiện missing; coverage thực theo cell chưa được chứng minh |
| Missing/far-field và giới hạn hình học xa | PASS | Strict vẫn unknown khi chưa có dữ liệu/bound |
| CRS sai central meridian, false easting hoặc Earth | PASS | Runtime hiện tại từ chối ba trường hợp numeric mismatch |
| WKT giống số học nhưng body-frame provenance ME/PA khác | PASS chẩn đoán | Cho thấy phép đổi CRS identity không xác lập body frame; **chưa có validator chứng chỉ mới** |

Toàn bộ test ở lần chạy cuối: **175 passed, 0 failed, 4,54 s**, JUnit ở [regression.xml](data/processed/horizon_improvement_analysis/regression.xml). Test cho các hiện tượng bỏ sót PASS nghĩa là phản ví dụ được tái hiện đúng, không có nghĩa horizon cũ đủ chính xác. 0,01° chỉ là screening threshold dùng trong nghiên cứu, không đổi SRS hoặc tiêu chuẩn nhiệm vụ.

### 8.2 Test bắt buộc trước khi có thể nghiệm thu engine mới

1. **Traversal/topology:** so exhaustive cell-intersection oracle với queue thực thi; không bỏ patch tại tiếp xúc cạnh/góc, seam tile, source support, AZ wrap, longitude seam, cực và antipode. Có ledger mọi node xử lý/prune/missing.
2. **Bound invariant:** mọi witness chuẩn nằm dưới U và trên L phù hợp directional; parent U≥child U; subdivision không làm bound sai; test cả stationary point, near observer, θ≈0/π, source discontinuity và raster affine sai.
3. **Adversarial terrain:** ridge ngắn hơn bước d, đỉnh giữa hai ray, nhiều cell cùng sector, ridge xa ngoài tất cả radii cũ, NoData giữa tia/toàn tile, spike trong halo và surface có max tại biên một phía. Ridge subpixel không được “phát hiện” nếu DEM không chứa nó: engine phải phản ánh uncertainty thiếu, không bịa đỉnh.
4. **Provenance/uncertainty:** checksum sai, tile version trộn, datum/radius/height units sai, ME/PA có WKT giống, thiếu bounds, RMS-only, bias tương quan, observer height uncertainty, mask bị overview làm mất. Các ca này phải từ chối chứng nhận hoặc giữ unknown.
5. **Oracle độc lập:** high-precision Cartesian/interval cho mặt giải tích; ray/mesh intersection độc lập trên cùng surface để kiểm code. Có thể dùng NAIF DSK type-2 và công cụ ray intersection, nhưng triangular mesh không tự trùng bilinear radial surface: phải bound sai số chuyển surface trước khi so. Cùng DEM qua DSK chưa là ground truth độc lập. [NAIF DSK required reading](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/dsk.html).
6. **Dữ liệu thực:** chạy đủ 8 site, so model bounds với profile hiện tại, A/D/J và oracle; giữ C86 seam cùng C611 near-field như regression bắt buộc. Refine thêm quarter-step/adaptive khi cần đo sensitivity, không xem dense run là chân lý.
7. **Integration:** adapter envelope version mới, unknown/ambiguity ở biên, Sun/Earth equality, interval ephemeris, giờ nhiệm vụ nửa mở, criteria không đổi; không false-visible khi thiếu coverage. V1 không bị đưa U_sector thay nominal rồi áp điều kiện scalar như cũ.

## 9. Điều kiện nghiệm thu và thứ tự thực hiện

Các mục sau là **đề xuất gate kỹ thuật**, không tự đặt tiêu chuẩn NASA hay cập nhật acceptance criteria của SRS. Chỉ bắt đầu đổi runtime sau khi có thiết kế oracle/surface/bounds phù hợp và gate review kỹ thuật cụ thể.

| Gate | Điều kiện nghiệm thu đề xuất | Trạng thái hiện tại |
|---|---|---|
| G0 — Scope/baseline | Tám site, AGL/frame/surface version, protected hashes, phân biệt model/physical/probabilistic; reproducible analysis | Đã có baseline và study; scope physical còn thiếu dữ liệu |
| G1 — Mathematical/numeric bound | Lập luận bound + coverage partition; không có witness vi phạm enclosure, số học outward được xác minh; test extrema/near/far/topology | Công thức đã kiểm case; traversal và rounding chưa triển khai |
| G2 — Fixed-DEM geometry | Ban đầu nhắm gap `U_model−L_model≤0,001°` tại query AZ; numeric budget ≤10⁻⁷° được chứng minh, không dùng để bao uncertainty DEM. Không đạt budget → unresolved, không relax để PASS | Chưa có engine; các con số là mục tiêu engineering cần kiểm chứng khả thi |
| G3 — Far-field data | Mọi miền liên quan có surface/envelope với provenance+uncertainty hợp lệ hoặc proof loại trừ; gap area/sector còn ảnh hưởng bằng 0 | Chưa đạt; ngoài source, subpixel/uncertainty và near-field còn thiếu |
| G4 — Physical accuracy | Có ground truth hợp lệ, MAE/RMSE/bias/P95/max + coverage, underbound rate, false-visible rate và uncertainty validation; mục tiêu vật lý phải xác định từ yêu cầu nhiệm vụ trước khi chấm PASS | N/A ground truth hiện tại; không tự dùng 0,01° làm accuracy threshold |
| G5 — API/regression/performance | Toàn regression PASS; API v1/MCDA/old artifacts không đổi; sidecar/adapter có version; benchmark đủ 8 site, peak RAM/IO/worst-case; hết tài nguyên vẫn unknown | Regression hiện tại PASS; benchmark engine mới chưa có |

Khi có reference, sai khác signed `e=H_est−H_ref`; báo MAE, RMSE, bias, P95 và max theo site/AZ/distance/source. Với U bảo thủ cần báo cả **số underbound**, độ rộng enclosure và overbound; MAE nhỏ không thay được điều kiện không underbound trong scope đã chứng minh. Ground truth thiếu thì báo N/A và coverage của phép đối chiếu, không ghi 0. Độ đúng vật lý thống kê không thành deterministic guarantee chỉ vì chưa thấy vi phạm trên bộ hữu hạn.

Trình tự triển khai sau giai đoạn này:

1. Chốt surface model/uncertainty contracts, chuẩn bị fixture độc lập và dữ liệu seam (G0).
2. Tạo prototype **tách khỏi production** cho cell bound và traversal đúng cung cong; kiểm G1/G2 trước khi nghĩ đến tích hợp.
3. Thiết kế streaming max-pyramid/coverage ledger; kiểm missing/halo/provenance và thu thập dữ liệu còn thiếu; không đóng strict bằng radius cố định (G3).
4. Shadow-run engine mới trên output riêng, đủ 8 site, đo CPU/RAM/IO và đối chứng reference/uncertainty (G4/G5).
5. Chỉ tích hợp adapter version mới sau review bằng chứng; chạy regression và kiểm hashes. Không tái ghi kết quả lịch sử. Strict chỉ được xét lại trong đúng scope chứng minh được; nếu G3/G4 còn thiếu thì giữ unknown hoặc xuất model-only/probabilistic có nhãn rõ.

## 10. Artifact mới, tái lập và bảo toàn

- [scripts/horizon_refinement_study.py](scripts/horizon_refinement_study.py): thí nghiệm hai yếu tố đủ 8 site, trace top 3 các sai khác, kiểm hashes; chỉ sinh diagnostic riêng.
- [scripts/horizon_seam_study.py](scripts/horizon_seam_study.py): tính giao support và sai khác hai DEM tại seam C86; không hiệu chỉnh dữ liệu.
- [tests/test_horizon_improvement_design.py](tests/test_horizon_improvement_design.py): test toán học/đối chứng thiết kế và giới hạn hiện tại; không triển khai engine runtime.
- [summary.json](data/processed/horizon_improvement_analysis/summary.json), [direction_comparison.csv](data/processed/horizon_improvement_analysis/direction_comparison.csv), các JSON theo site và trace/seam: bằng chứng số đầy đủ. Thời gian study ghi trong summary khoảng 227,53 s, không tính hash/load đầu vào ban đầu; không phải benchmark candidate engine.
- [sensitivity_summary.csv](data/processed/horizon_improvement_analysis/sensitivity_summary.csv): bảng phẳng MAE/RMSE/max/P95 và số hướng vượt 0,01° cho cả bốn thành phần; được trích từ summary khi kiểm tra cuối. [final_checks.json](data/processed/horizon_improvement_analysis/final_checks.json) lưu kết quả kiểm hashes/link và regression cuối.
- [protected_before.json](data/processed/horizon_improvement_analysis/protected_before.json): 126 file duy nhất được hash trước và so sau; gồm 97 file bảo vệ của audit, mã runtime, tài liệu nguồn/audit và ba DEM đầu vào cùng artifacts audit liên quan. Kết quả `preserved_unchanged=true`, `runtime_changed=[]`. Không tuyên bố đã hash toàn bộ mọi thư mục ngoài danh sách.

```powershell
.\.venv\Scripts\python.exe -m scripts.horizon_refinement_study
.\.venv\Scripts\python.exe -m scripts.horizon_seam_study
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=data/processed/horizon_improvement_pytest --junitxml=data/processed/horizon_improvement_analysis/regression.xml
```

Chưa triển khai cell/sector engine, chưa thay `lunar_model/`, chưa tải thêm DEM, chưa thay artifact science/MCDA và chưa tự chuyển strict thành PASS. Đầu ra của giai đoạn này là phương án thiết kế có baseline đo được, test thiết kế và các gate kiểm chứng còn phải hoàn tất.
