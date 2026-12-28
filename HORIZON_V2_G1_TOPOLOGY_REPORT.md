# Horizon V2 Arb — G1 Topology và Coverage

Ngày 13/11/2026, Asia/Saigon. Phạm vi: prototype Arb, mô hình cầu và DEM bilinear hữu hạn đã khai báo exact. Không sửa `lunar_model`, API v1, SRS, MCDA hoặc artifact khoa học lịch sử. Không thực hiện G2/G3. Strict vẫn UNKNOWN.

## Kết luận

**Topology/coverage inclusion cho mô hình hữu hạn: đạt theo hợp đồng bên dưới. G1 toàn bộ: INCOMPLETE.** Các bất định phân loại root/corner không còn tự động chặn một envelope đã có chứng cứ bao hàm đầy đủ. Ridge và seam thử nghiệm được trả `bounded_finite_model`. Giới hạn CPU/RAM hiện vẫn là kiểm tra hợp tác tại ranh giới thuật toán; chưa có worker được giám sát để ngắt native call hoặc giới hạn peak RAM cứng, là hạn chế vận hành G1 còn lại từ báo cáo tích hợp trước.

Không giữ G1 INCOMPLETE chỉ vì thiếu exact patch taxonomy: yêu cầu hiện tại cho phép conservative over-enclosure có lập luận inclusion. Cũng không dùng thiếu dữ liệu far-field hoặc physical uncertainty làm tiêu chí chặn **finite-model** bound; chúng tiếp tục chặn kết luận strict/physical ở ngoài phạm vi này.

## Thay đổi mã

- `horizon_v2/arb_engine.py::closed_indices`: liệt kê mọi patch đóng có thể giao coordinate interval bằng số hữu tỉ exact.
- `DEM.patch_rectangle`: quyết định support/index bằng rational arithmetic trước khi tạo ball UV. Không tái nhúng rìa support vào ball rồi dùng midpoint để chọn cell.
- `surface`: phân hoạch coordinate rectangle theo **tất cả rìa support** của DEMStack; xét mọi tile như tập đóng, kể cả rectangle suy biến thành đoạn hoặc điểm. Có thể chứng nhận một mosaic được nhiều DEM ghép phủ kín, không bắt buộc một DEM phủ cả hộp ban đầu.
- `contact_kind`: phân biệt corner exact, corner do một gridline-coincident arc cắt gridline khác đã có nghiệm chứng minh, và possible corner được giữ trong enclosure. Không gộp các nghiệm gần nhau bằng epsilon.
- `arb_adapter.isolate`: thêm loại trừ bằng monotonicity và dấu endpoint. Ca tangent nội miền từng vượt 100.000 ticks nay hoàn tất với 853 ticks, không cần làm tròn hoặc tăng tolerance để loại nghiệm.
- `Leaf`, `Result.leaves`, `complete_partition`: lưu distance interval, upper bound và support-tile evidence của mỗi leaf được chấp nhận. Trước khi trả bounded, kiểm tra ledger phủ chính xác `[0,end]`, không hở khoảng, có support evidence, `L <= U` và gap không vượt tolerance.
- `failure_status`: tách bốn trạng thái yêu cầu; kiểm tra budget thêm một lần sau native operation cuối. Lower witness hoặc partial U không được trình bày như kết quả hoàn tất khi chứng cứ thất bại.
- Mở rộng adversarial tests và benchmark theo nguyên nhân unresolved. Numerical backend Arb và phép tính ENU/arc/projection không được xây lại.

## Hợp đồng status

| Status | Điều kiện |
|---|---|
| `bounded_finite_model` | Toàn miền khoảng cách có ledger coverage, mọi candidate patch/source được bao hoặc loại trừ bằng inclusion, phép toán Arb có domain hợp lệ, gap đạt tolerance |
| `unresolved_topology` | Không lập được coordinate/angle enclosure hợp lệ, ví dụ denominator projection không tách khỏi zero; hoặc partition invariant không xác nhận được |
| `unresolved_coverage` | Source support chưa được chứng minh phủ kín hoặc candidate patch ở source ưu tiên có NoData; không fallback qua mask |
| `unresolved_budget` | Hết node/CPU/RAM/precision/spatial subdivision budget hoặc không đọc được resource monitor |

Một root mang nhãn `unresolved_contact` hoặc cặp `possible_corner_enclosed` chỉ là bất định **phân loại**. Nó không làm kết quả thành `unresolved_topology` nếu independent closed-patch enclosure đã bao mọi khả năng của nó. `topology=False` bỏ root diagnostics nhưng không bỏ coverage proof.

Các kết quả chưa hoàn tất không có lower witness và dùng upper toàn cục 90° cùng `coverage_certified=False`. Đây là bound góc tầm thường, không phải visible hoặc terrain certificate. Nếu nhiều nguyên nhân xuất hiện, status phản ánh nguyên nhân cuối ngăn hoàn tất attempt; resource exhaustion có thể xảy ra trước khi quyết định được coverage.

## Phân loại và bảo toàn root/contact

Các numerical primitives Arb được giữ nguyên; isolator áp dụng các proof predicates sau:

1. Loại interval khi residual Arb không chứa zero.
2. Derivative tách khỏi zero và hai dấu endpoint đối nhau chứng minh unique simple root bằng monotonicity và IVT.
3. Endpoint exact có residual zero và derivative khác zero được ghi thành simple point event.
4. Residual và derivative exact zero tại endpoint, second derivative tách khỏi zero trên box, chứng minh repeated/tangent point event.
5. Ba hệ số exact zero chứng minh gridline-coincident event.
6. Box còn chứa possible root nhưng chưa phân loại được giữ `unresolved_contact`, bao gồm khả năng hai nghiệm rất gần nhau. Không suy số nghiệm từ kích thước box.

Ngoài (1), có thể loại một box nếu derivative được chứng minh khác zero trên cả box và hai endpoint cùng dấu nghiêm ngặt: mọi hàm tương ứng đều monotone và không thể đi qua zero. Điều này thu hẹp false candidates do natural interval dependency gần tangent; không loại box đang chứa một repeated root. Chính predicate này giải quyết ca nội miền vừa vượt budget ở phiên bản trước.

Corner exact chỉ được gán khi hai event ở cùng thời điểm rational exact đã được chứng minh. Một coincident gridline và một simple/repeated root của trục kia chứng minh corner trên khoảng root tương ứng. Các trường hợp overlap khác giữ `possible_corner_enclosed`. Các event gốc không bị xóa hay merge.

Midpoint chỉ dùng để chia interval rational và đánh giá lower witness ở một khoảng cách khả thi. Không có topology predicate dựa vào midpoint hoặc float.

## Lập luận inclusion của terrain và source coverage

Các lập luận sau áp dụng cho input model exact, các raster cùng mặt phẳng stereographic đã khai báo, cùng radius/height convention, và contract enclosure của python-flint/Arb. Đây là chứng minh toán học cho cách bao miền; không phải chứng nhận vật lý của sản phẩm DEM.

### 1. Mọi patch giao cung đều được xét

Với một distance interval đóng `D`, Arb tạo rectangle `B=[xl,xh]×[yl,yh]` chứa toàn bộ projected arc trên D. Các endpoint của B được lấy outward dưới dạng rational exact.

Trong tọa độ pixel-center, patch c có support đóng `[c,c+1]`. Nó giao `[c0,c1]` khi và chỉ khi `c <= c1` và `c+1 >= c0`. Vì vậy tập index cần xét chính xác là:

```text
ceil(c0)-1 <= c <= floor(c1)
```

sau khi clip theo grid hữu hạn; hàng được xét tương tự. Tích các tập index chứa mọi patch thực sự giao cung, kể cả tiếp xúc cạnh/góc có độ dài bằng zero. Nó có thể chứa patch không giao cung do rectangle B rộng hơn cung, nhưng không được bỏ patch chỉ vì không phải patch của midpoint.

Mỗi patch được clip UV bằng rational bounds rồi tính bilinear trong Arb. Union các height balls bao mọi giá trị cần thiết. Nếu một candidate có NoData, thuật toán refine hoặc trả unknown; không dùng giá trị zero hay coarse fallback để lấp dữ liệu.

### 2. Phân hoạch source-support không có lỗ

Trong B, thêm tất cả rìa support hình chữ nhật của mọi source vào hai tập cut X và Y. Sort các rational exact và tạo Cartesian product của các band kề nhau. Nếu một trục suy biến, dùng band `[a,a]` thay vì bỏ nó.

Union các tile đóng bằng B. Hai tile kề có thể trùng trên cạnh/vertex, nhưng không có khoảng hở; việc trùng chỉ tạo over-enclosure an toàn. Mỗi tile được xét với **toàn bộ stack theo thứ tự priority**:

- Source được chứng minh disjoint với tile được loại.
- Source có thể giao tile đóng góp mọi candidate patch, bao gồm contact chỉ ở rìa.
- Source phủ toàn tile cho phép dừng xét các source sau, vì chúng không thể được chọn ở điểm nào của tile theo priority model.
- Nếu không có source phủ tile, không suy rằng union các giao điểm lẻ đủ để phủ; trả unresolved. Sau các support-edge cuts, một mosaic phủ kín rectangle có thể có các source phủ từng tile khác nhau.

Xét một điểm p bất kỳ trên cung. Nó nằm trong ít nhất một tile. Nếu source j là source được model chọn tại p, không source ưu tiên hơn có thể được chứng minh phủ toàn tile mà lại bỏ j một cách sai: một source như vậy cũng phủ p và đã là source được chọn. Vì vậy j được xét trước điểm dừng, hoặc một source ưu tiên hơn đã phủ hợp lệ. Height của p nằm trong union đã tính. Đây là lập luận bao hàm cho priority surface, không phụ thuộc root taxonomy.

### 3. Mask, overlap và seam

Priority được khai báo bằng thứ tự stack. Height khác nhau trong overlap không bị chỉnh sửa; source trước là model tại các điểm nó hỗ trợ. Mask trong source ưu tiên khiến point/contact đó unknown. Mask ở source sau không được truy cập nếu source trước đã chứng minh phủ toàn tile, vì source sau không được model chọn ở đó.

Tile straddling seam được cắt tại exact support edge. Do các tile được xét đóng, tile phía ngoài có thể chứa cả fine-side contact và coarse-side values; union giữ cả hai giới hạn một phía. Duplicate contact không làm giảm U. Nếu hai phía khác height, chúng vẫn là hai giá trị của model discontinuous, không được trộn thành bề mặt mới. Thiếu bằng chứng ở một phía vẫn unknown.

### 4. Từ source tiles đến global horizon bound

Root intervals chỉ thêm các cut; chúng không loại khoảng cách. Mọi interval giữa các cut, bao gồm root box chưa quyết định, được đưa vào queue. Subdivision rational thay `[a,b]` bằng `[a,m]` và `[m,b]`, giữ endpoint m ở cả hai phía.

Leaf chỉ được chấp nhận sau khi surface/elevation enclosure hoàn tất. Ledger cuối phải tạo một partition kín từ 0 đến end. Giữ upper của **mọi** leaf; max các upper này bao max horizon trên toàn miền.

Lower witness là lower endpoint của EL enclosure **ở một distance cố định khả thi**, nên không lớn hơn EL thật tại distance đó và không lớn hơn horizon maximum. Nó không phải lower endpoint của range trên cả đoạn. Vì vậy `L <= max_EL <= U`. Chỉ trả `bounded_finite_model` khi ledger hợp lệ và `U-L <= tolerance`.

Nếu ledger hoặc domain proof thất bại, không tái dùng partial local U làm global result. Như vậy bất định topology có hai cách xử lý hợp lệ: chứng nhận bằng conservative inclusion, hoặc trả `unresolved_topology` khi không dựng được enclosure.

## Kiểm thử và oracle

| Suite | PASS | FAIL |
|---|---:|---:|
| Arb, bao gồm adversarial tests mới | 16 | 0 |
| Horizon V2 binary64 cũ | 20 | 0 |
| Backend regression | 175 | 0 |

Các tests mới kiểm tra:

- Tangent-only tại `x=2R` có zero-length repeated event ở đầu query; vertex 500 m không bị bỏ và candidate masked patch làm query unknown kể cả có layer sau. Đây là test contact hình học; height ground được khai báo độc lập, không dùng nó làm chứng nhận observer vật lý.
- Tangent nội miền với observer hợp lệ: bắt đầu tại longitude 89°, latitude 0°, AZ 90°, ground coarse=0. Fine support chỉ rộng 2 m quanh `(2R,0)`, vertex 500 m; coarse phủ phần đường còn lại. Tại `d=R*pi/180` đường cung chỉ tiếp xúc patch phía phải x=2R. Hai root records chưa phân loại exact vẫn được giữ, nhưng enclosure đủ để chứng nhận. EL tại vertex được đối chiếu oracle 100 chữ số. Trên hai nửa fine support, height tăng/giảm với độ dốc theo arc có trị tuyệt đối lớn hơn 999 m/m; trong khi theta xấp xỉ 1° làm các số hạng curvature nhỏ hơn số hạng height trong derivative EL. Do đó EL tăng trước vertex, giảm sau vertex; ngoài fine support terrain=0 cho EL âm, còn vertex EL dương. Đây là cực đại duy nhất với observer nằm trên terrain khai báo.
- Corner peak của ridge 500 m, cell 1 m: ray trùng gridline x=0 và đi qua vertex y=30 m. Root/corner records còn được giữ; ledger vẫn bao phủ end-to-end.
- Hai nghiệm của `sin(t)=1-10^-12` rất gần pi/2: cả hai nghiệm oracle 100 chữ số đều nằm trong root boxes được giữ, không merge hoặc loại bằng epsilon.
- Mosaic hai DEM không có source nào phủ toàn hộp ban đầu nhưng union phủ kín; một khe support thật bị giữ unknown.
- NoData/shared vertices, source priority trong overlap, seam có cả hai phía, partition mất một leaf, projection singularity và budget exhaustion.

Oracle mpmath 100 chữ số độc lập dùng Cartesian geometry; ridge vertex dùng `t=2*atan(30/(2R))`, phân biệt tọa độ chiếu với arc distance. Không có oracle witness vượt U trong tập thử. Finite tests là đối chứng; lập luận inclusion ở trên mới là cơ sở cho việc không cần exact taxonomy trong mọi ca.

## Benchmark và status trước/sau

Kết quả đầy đủ, endpoint rational và count nằm ở `horizon_v2/arb_topology_benchmark_results.json`. File benchmark cũ `arb_benchmark_results.json` được giữ để đối chiếu. Các số float bên dưới chỉ để hiển thị.

| Case | Trước | Sau | Envelope trước → sau |
|---|---|---|---|
| Ridge, không root diagnostics | unresolved_topology | bounded_finite_model | 0.01827029° → 0.01827029° |
| Ridge, có roots/corners | unresolved_topology | bounded_finite_model | 0.01471416° → 0.01471416° |
| Seam 5/20/80 m | unresolved_topology | bounded_finite_model | 0.01607238° → 0.01607238° |
| Tangent nội miền | unresolved_budget với 100.000 ticks trước predicate monotone | bounded_finite_model | chưa hoàn tất → 0.00044653° |
| Masked preferred source | unresolved chung | unresolved_coverage | không có completed envelope |
| Source gap | unresolved chung | unresolved_coverage | không có completed envelope |
| Node budget | unresolved chung | unresolved_budget | không có completed envelope |
| Projection singularity | unresolved chung | unresolved_topology | không có completed envelope |

Không tăng tolerance hoặc sửa khoa học để đổi status. Ba envelope giữ nguyên độ rộng; khác biệt là thêm chứng cứ support partition và ledger để quyết định status.

| Ca bounded | Wall | CPU | RSS sau chạy | Budget ticks | Leaves | Events/corners |
|---|---:|---:|---:|---:|---:|---:|
| Ridge không root diagnostics | 0.0344 s | 0.0313 s | 26.60 MiB | 487 | 9 | 0/0 |
| Ridge có root diagnostics | 0.1844 s | 0.1875 s | 26.87 MiB | 3,896 | 87 | 42/41 |
| Seam 5/20/80 m | 0.1852 s | 0.1563 s | 27.10 MiB | 2,293 | 63 | 15/12 |
| Tangent nội miền | 0.0511 s | 0.0469 s | 27.18 MiB | 853 | 17 | 8/2 |

Status count trong **8 benchmark cases**: bounded 4; unresolved_coverage 2; unresolved_budget 1; unresolved_topology 1. Theo reason: preferred-source NoData 1, support chưa phủ 1, node budget 1, projection denominator 1. Đây không phải thống kê tám site hoặc toàn bộ địa hình Mặt Trăng.

Timing phụ thuộc máy và chịu overhead theo dõi tài nguyên. RSS là working set tại cuối query, không phải peak RAM hay RAM tăng thêm của engine. Budget ticks bao gồm root boxes, source tiles, patch evaluations và event-pair comparisons; không đồng nhất với số lần tính EL.

## Gate và giới hạn còn lại

| Hạng mục | Đánh giá |
|---|---|
| Conservative enclosure khi exact topology chưa quyết định | Đạt với input model exact và domain Arb hợp lệ |
| Root/contact preservation, không bỏ zero-length hoặc near-coincident roots | Đạt theo các proof predicates và interval retention |
| Source-support partition, mask/priority/seam inclusion | Đạt cho rectangular grids khai báo trong cùng coordinate model |
| Ledger global bound và bốn status riêng | Đạt; tests âm/dương đều PASS |
| Exact taxonomy cho mọi nghiệm | Không đầy đủ; không còn là blocker khi enclosure đã chứng minh đủ |
| Hard CPU/peak-RAM enforcement trong native calls | Chưa hoàn thành; vẫn cần supervisor/Windows Job Object hoặc cơ chế tương đương |
| **G1 toàn bộ** | **INCOMPLETE** vì giới hạn tài nguyên cứng còn lại; không vì ba ca bounded còn exact corner chưa phân loại |

Input grids hiện được khai báo exact trong prototype, không có real-DEM provenance loader hoặc validation frame/datum độc lập. Các chứng cứ hữu hạn này không được áp sang DEM vật lý hoặc ngoài footprint. Over-enclosure có thể còn dẫn đến false unknown nếu chạm mask/coverage hole không nằm trên cung thực; thuật toán được phép trả unresolved thay vì bỏ candidate.

Evidence leaf hiện là audit record nội bộ, không phải một định dạng proof-certificate có external verifier chống chỉnh sửa. Source partition có số tile tăng theo số support boundaries; pairwise root diagnostics vẫn quadratic và được tính vào budget. Giám sát hiện tại kiểm tra trước/sau bước thuật toán, chưa ngăn được một native call tăng peak RAM hoặc vượt thời gian trước khi quay lại Python.

## Lệnh chạy lại

```powershell
horizon_v2\numerical_study\.venv\Scripts\python.exe -m unittest horizon_v2.test_arb -v
horizon_v2\numerical_study\.venv\Scripts\python.exe -m horizon_v2.benchmark_arb
.venv\Scripts\python.exe -m pytest -q horizon_v2/test_engine.py -p no:cacheprovider --basetemp=horizon_v2/.pytest_tmp
.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=.pytest_tmp
```

Bounded finite model không đồng nghĩa strict PASS. Không thay trạng thái visibility/MCDA hay artifact khoa học cũ từ kết quả prototype này.
