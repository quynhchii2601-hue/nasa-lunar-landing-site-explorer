# NASA Backend — Kế hoạch xử lý ưu tiên

Ngày 13/11/2026. Đây là kế hoạch sau audit, chưa triển khai runtime. Baseline: [gap analysis](NASA_BACKEND_GAP_ANALYSIS.md). Tiêu chí ra gate: [acceptance checklist](NASA_BACKEND_ACCEPTANCE_CHECKLIST.md).

## 1. Chọn hướng phù hợp dự án

Giữ V1 và CSV v1; tiếp tục Arb như nhánh opt-in, không viết lại pipeline. Dùng conservative closed-support inclusion đã có, tập trung vào resource enforcement, loader và real-data benchmark. Exact taxonomy cho mọi tangent/corner có thể làm sau nếu chưa cản enclosure. Không tải toàn bộ DEM/NAC hoặc xây hạ tầng phân tán trước khi biết workload thực.

Có thể chuẩn bị GIS/NAC, manifest/static contract và comparator khoa học song song về mặt công việc; kết luận G2/G3/G4 vẫn phụ thuộc gate trước. Facade HTTP chỉ đọc là một phần tích hợp, không phải đường tắt để làm thuật toán chính xác.

## 2. Bảng ưu tiên và phụ thuộc

Ước lượng là **ngày công cho một kỹ sư**, giả định môi trường hiện có hoạt động và dữ liệu đã truy cập được; không phải cam kết lịch hay thời gian tải/thu thập ground truth. Các dòng có phạm vi khác nhau, không cộng thẳng thành ngày giao hàng. Thời gian review độc lập/mission acceptance chưa thể chốt.

| Ưu tiên | Công việc | Ảnh hưởng nếu thiếu | Độ khó | Ước lượng | Phụ thuộc | Đầu ra review được |
|---|---|---|---|---|---|---|
| P0 | R0: cố định audit baseline, checksum và gate labels | Nhầm kết quả cũ/mới, mất khả năng truy vết | Thấp | 0,5–1 | Không | Bundle hash + regression commands; audit này đã tạo snapshot ban đầu |
| P0 | R1: worker Arb + hard limits | Native call có thể treo/vượt RAM | Vừa/cao | 2–4 | R0 | `horizon_v2/worker.py`, OS supervisor và termination tests |
| P0 | R2: review finite-model inclusion | Bound có thể dựa giả thiết sai | Cao | 2–4 nội bộ; external TBD | R0, mã topology hiện tại | Review checklist + counterexamples hoặc biên bản chấp nhận phạm vi |
| P0 | R3: loader GeoTIFF→Arb | Không thể chạy G2 có provenance | Vừa/cao | 2–4 | R0; chạy workload lớn cần R1 | `horizon_v2/geotiff_adapter.py`, window manifest và fixtures |
| P0 | R4: G2 pilot rồi 8 site | Chưa biết hiệu năng/enclosure trên terrain thật | Cao | 3–6, chưa tính tối ưu | R1/R2/R3; bounded finite model nội bộ | Runner, per-site CSV/JSON và summary có reason codes |
| P0 | R5: ledger + max-pyramid/far-field | Strict thiếu vật cản chưa kiểm soát | Cao | 4–8 phần phần mềm; data TBD | R3/R4, dữ liệu phụ/bounds | Tile ledger, native-max proof và unresolved coverage map |
| P1 | I1: sửa manifest/time/MCDA ở integration | Người dùng thấy mẫu sai giờ hoặc ranking không đổi | Vừa | 2–4 | R0, artifacts V1 có sẵn | Data adapter + UI tính theo lựa chọn, exact UTC/error state |
| P1 | I2: facade HTTP chỉ đọc nếu cần | Chưa query động qua HTTP | Vừa | 1–3 | I1 contract | OpenAPI, allowlist, tests và tài liệu chạy |
| P1 | D1: count/error/EFFRES, GIS registration, NAC ROI | Không định lượng được chất lượng/đăng ký | Vừa/cao | 3–6 cộng data/control TBD | Danh sách dữ liệu; không cần G4 hoàn tất | QA report, checkpoints và masked display assets |
| P1 | V1: SPICE/reference/error metrics/event timing | Chưa biết accuracy vật lý | Cao | 4–8 dựng harness; reference/review TBD | R4; strict cần R5, reference và mission budget | Matched comparisons, confidence và error budget |
| P1 | U1: interval visibility/duration/MCDA | Uncertainty chưa truyền xuyên chuỗi | Cao | 3–6 cho prototype | R4 và temporal/angular bounds | Schema bổ sung V2, interval scores và partial ranking |
| P1 | Q1: regression automation + provenance bundles | Có thể bỏ sót Arb hoặc dùng stale artifact | Vừa | 1–2 | R0; tích hợp R1–R4 dần | Một lệnh chạy mọi suite, dependency locks và hashes |
| P2 | M1: RF/link budget | Chưa đánh giá được liên lạc thực | Cao | Chưa ước lượng | Scope mới, mission/RF inputs | SRS mở rộng; hiện ngoài phạm vi |

## 3. R1 — đóng resource gap G1 trước

Mã hiện tại: `arb_adapter.Budget.tick`, `working_set`, `precision`, `arb_engine.horizon`. Giữ checks hợp tác cho node/precision; đưa mỗi query/job vào tiến trình riêng để không dùng chung FLINT context giữa request.

Thiết kế cho Windows hiện tại:

1. Parent tạo Job Object với per-process CPU time limit, process/job committed-memory limit và kill-on-job-close; worker được tạo suspended, gán Job trước khi resume. Cài supervisor wall deadline độc lập. Không bắt đầu native work trước khi gắn limits thành công.
2. Process/job memory cap không đồng nghĩa RSS cap. Khai báo rõ metric enforced; thu peak committed memory và peak working set riêng. Nếu deployment yêu cầu RSS hard cap, phải có chính sách OS phù hợp, không gọi polling là hard bound.
3. IPC chỉ truyền request validated và result có version/request ID; hạn chế kích thước payload/queue. Parent ánh xạ timeout, memory kill, native crash, IPC lỗi hoặc OS enforcement không khả dụng thành `unresolved_budget` với lý do riêng, không trả partial L/U như bound hoàn tất.
4. Ghi CPU/wall/peak memory, configured limits, exit code, termination reason. Khi đổi nền tảng, cung cấp cơ chế tương đương hoặc từ chối chế độ cần hard limits; monitor Windows hiện tại không đủ cho Linux.
5. Test thật worker bị kẹt native operation, allocation vượt cap và worker crash. Các test node-budget hiện hữu chỉ kiểm tra cooperative path, không nghiệm thu R1.

Không cần thêm queue server/database cho prototype. Một supervisor và tối đa một worker đồng thời là điểm bắt đầu; tăng concurrency sau benchmark RAM.

## 4. R2/R3 — enclosure review và loader đúng hợp đồng

Review `closed_indices`, `patch_rectangle`, `surface`, `isolate`, `complete_partition` theo proof obligations: mọi distance được phủ; mọi patch/source có thể chọn được bao; lower witness ở điểm khả thi; U bao mọi leaf; mask/domain/budget fail giữ unresolved. Kiểm tra boundary/corner/seam, source priority, projection singularity, distance domain và cancellation. Exact root count không bắt buộc cho một envelope đã chứng minh đủ.

Loader mới dùng cửa sổ và halo, không dựng hàng triệu `Fraction` cho cả raster. Tối thiểu lưu:

- SHA-256 subset, source identity/URL/ETag, source dimensions, window offsets, crop/halo, dtype, mask, affine, scale/offset, units, frame, radial datum, radius, priority và resampling lineage.
- Tâm pixel `x0=c+a/2`, `y0=f+e/2` cho north-up không xoay; hệ số raster là **giá trị lưu trữ được khai báo exact**. Với hệ số/dữ liệu IEEE, dùng rational của bit pattern rồi áp scale/offset bằng rational. Không gọi `str(float)` rồi coi nó phục hồi số gốc trước làm tròn.
- Từ chối CRS không được hỗ trợ, rotation/shear, frame/datum/units không xác minh được, mask sai và priority không rõ. Unknown provenance không được nâng thành physical certificate. Nếu chỉ demo với assumption, ghi assumption thành dữ liệu.
- Observer phải có contract nhất quán: lon/lat exact-declared hoặc tọa độ XY-derived có biến đổi Arb được bao, ground/AGL đúng surface đã chọn. Tọa độ V1 do pyproj float sinh chỉ là input finite model nếu khai báo như vậy; không tự là chứng minh vị trí vật lý. So V1/V2 phải ghi mọi khác biệt này.
- Unit test raster nhỏ: scale/offset khác 1/0, float32 nguyên bit, mask tại vertex, negative heights, support edge, cropped window và half-pixel offset. Kiểm tra cả decode round-trip và rejection paths.

## 5. R4 — G2 chạy tăng dần, đo trước khi mở rộng

Tạo `horizon_v2/benchmark_real.py` với `--output` bắt buộc là thư mục mới; không dùng entrypoint benchmark cũ đang ghi đè JSON cố định. Không import V2 vào runtime V1 trong bước này.

Pilot trên C86: 8 hướng đại diện có near-field, overlap, seam và NoData nếu có, trong footprint dữ liệu kiểm soát được. Chạy `topology=False` và `True` đối chứng inclusion/chi phí diagnostics; cả hai phải giữ coverage. Nếu vượt budget hoặc quá nhiều unresolved, báo nguyên nhân và tối ưu tile/candidate indexing trước.

Sau pilot, chạy đủ tám ID trong `sites.csv`, trước lưới 5° rồi mục tiêu 0,5° (720 hướng/site, 5.760 query cho một cấu hình đầy đủ). Lưới 5° là screening, không đóng G2 toàn lưới. Với radius 50/100/150/200/250/275/285 km, chạy incremental khi khả thi và luôn ghi cấu hình thực; workload không hoàn tất vẫn giữ unresolved, không đổi tolerance âm thầm.

Mỗi query ghi site, AZ, ground/AGL/frame, radius, source hashes, precision, L/U/width hoặc null, status/reason, CPU/wall/peak memory, nodes/leaves và resource policy. Mỗi site có `site_report.json`, `queries.csv`, resolution comparison và summary convergence. Tổng unresolved tính trên **mọi query yêu cầu**, gồm cả killed/crashed; không chỉ tính các query thành công.

So V1/V2 hai lớp: (a) cùng surface, observer, radius và một AZ để khảo sát sai số lấy mẫu/numerical; (b) native/20/80 m để đo thay đổi mô hình dữ liệu. V1 có thể nằm ngoài interval V2 do bỏ đỉnh giữa mẫu: lưu witness/case, không sửa khoảng bao để ép match. Không dùng agreement giữa hai implementation chung DEM làm accuracy vật lý.

## 6. R5 — coverage thực chất

Tile native theo window, kèm một halo pixel tối thiểu cho patches bilinear ở biên; source priority/mask phải giống query model. Sinh max-pyramid từ samples gốc với lineage và child inclusion, không dùng average overview làm upper bound. Tách finite raster upper bound khỏi physical upper envelope có height/position/subpixel uncertainty.

Ledger mỗi tile ghi bbox/support, frame/datum, resolution/effective resolution, count/mask, native min/max, uncertainty type, source hash và trạng thái `bounded / excluded / unresolved` cùng lý do. Với tile xa T, tính enclosure hình học `U_T` trên toàn support và uncertainty; chỉ loại khi chứng minh `U_T <= L_near` cho query/sector tương ứng. Kiểm tra cực trị nội miền, không chỉ corners hay hai bán kính đầu/cuối. Phần ngoài footprint phải được bao bởi ledger hoặc một envelope có nguồn và bound tin cậy; nếu không, G3 vẫn chưa đạt.

Mở rộng DEM khi ledger xác định tile cần thiết, không tải to hơn để coi như hoàn tất. Error/RMS maps chỉ phục vụ bound xác suất khi chưa có hard bound; không lấy `3σ` làm chắc chắn cho mọi pixel.

## 7. V1/U1 — validation và uncertainty

Tạo `horizon_v2/validation.py` riêng cho schema/reference matching và metric errors. Freeze coordinate/AGL/frame/time/correction convention trước so sánh. Dùng SPICE kernels có hash + coverage cho Moon orientation, planetary states và leap seconds. Dùng Horizons/manual để đối chiếu apparent airless AZ/EL; geometric SPICE `NONE` không mặc nhiên so trực tiếp với apparent output. Mismatch model phải được tách trước khi tính residual.

Với horizon `[H_L,H_U]`, elevation `[E_L,E_U]` tại cùng AZ/time đã được bao:

- Chắc chắn visible khi `E_L > H_U`.
- Chắc chắn hidden khi `E_U <= H_L` theo quy ước V1 `EL > H`.
- Các trường hợp khác unknown. Một AZ sampled bound không bao cả sector, và một timestamp bound không bao cả khoảng thời gian.

Đối với thời gian liên tục, dùng interval enclosure theo từng time segment hoặc derivative bounds/root isolation. Chỉ bracket endpoints khác dấu là chưa đủ để loại hai event trong một khoảng hoặc tiếp xúc tangent. Với Sun disc, bổ sung angular radius và định nghĩa any/full/partial; giữ center model như chế độ riêng. Không sửa CSV V1 để nhét interval semantics mới.

Tính `[T_min,T_max]` từ các segment chắc chắn/không chắc chắn, longest-gap bounds từ mọi chuỗi trạng thái có thể xảy ra. MCDA normalize interval theo benefit/cost và fixed anchors, lọc feasibility ba trạng thái. Với trọng số không âm cố định, tổng interval score bảo toàn inclusion; với weight domain, giải extrema theo miền trọng số. Chỉ tuyên bố A hơn B khi chứng minh score A thấp nhất lớn hơn score B cao nhất trong miền chung và feasibility được xác nhận; còn lại báo partial order/possible ranks.

## 8. I1/I2/Q1 — tích hợp gọn và regression

Ưu tiên static run bundle đã có: load manifest trước, validate schema/run class/time coverage, sau đó đọc artifacts theo run. Sửa timestamp fallback thành exact-match/null; chỉ nội suy hoặc nearest nếu có policy, giới hạn gap, actual sample UTC và sai số công bố. Kết nối MCDA controls tới Python evaluation qua facade hoặc artifact sensitivity tương ứng; không hiển thị bảng cố định như kết quả đang tính.

Nếu cần HTTP, thực hiện routes đọc trong `backend/ALGORITHM_AND_DATA_API.md`, allowlist run/layer, pagination/time-window/raster-window limits, cache headers và lỗi 404/422 rõ. Không chạy Horizons/Arb đồng bộ trong request UI. Endpoint trả null/reason/class nguyên nghĩa, không tự chuyển conditional thành strict. Tile rendering phải mask NoData, chỉ là sản phẩm hiển thị.

Q1 cần một entrypoint gọi đủ `tests`, `horizon_v2/test_engine.py` và Arb suite trong đúng môi trường. Pin môi trường tái lập, lưu source/dependency versions và test log trong run mới. Evidence hiện tại có SHA-256 snapshot; chưa có Git repository nên việc thiết lập version control là việc riêng, không giả lập commit SHA. Giữ historical reports nguyên trạng; tạo report mới liên kết baseline.

## 9. Điểm dừng và việc tiếp theo cụ thể

Lần triển khai đầu nên hoàn thành **R1 + fixtures nghiệm thu resource**, rồi **R3 adapter + pilot R4**. Đồng thời xử lý I1 để bản demo không trình bày timestamp/ranking sai. Chưa thay `lunar_model` horizon bằng Arb trước khi có báo cáo G2 review được.

Nếu thiếu bounds/ground truth, vẫn giao research result có provenance và interval finite model; ghi rõ G3/G4 bị chặn. Không hứa thời hạn strict/certified khi chưa có dữ liệu và mission accuracy budget. Danh sách cần bổ sung ở [NASA_BACKEND_DATA_REQUIREMENTS.md](NASA_BACKEND_DATA_REQUIREMENTS.md).
