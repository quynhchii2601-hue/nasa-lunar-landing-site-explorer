# NASA Backend — Checklist nghiệm thu có bằng chứng

Ngày 13/11/2026. Checklist này quy định điều kiện kiểm tra cho lần triển khai tiếp theo; ô chưa đánh dấu không phải việc đã hoàn tất. Ngưỡng research đề xuất dưới đây chưa là accuracy requirement của mission hay tiêu chuẩn NASA.

## 1. Điều kiện chung và baseline hiện tại

- [x] Audit mã và tài liệu theo 55 vấn đề; phân loại ở [gap analysis](NASA_BACKEND_GAP_ANALYSIS.md).
- [x] Chạy lại regression + binary64: 195 passed; Arb: 16 tests OK. Đây là bằng chứng phần mềm, không phải chỉ số accuracy.
- [x] Đọc lại strict: 8 site, 5.760 hướng unknown, 0 scenario/ranking được chấm; conditional: 120 scenarios, 19 ranked. Không đổi nhãn.
- [x] Đối chiếu 27/27 protected-output checksums và 3/3 raw raster hashes trong manifest: khớp; lưu [evidence JSON](docs/NASA_BACKEND_AUDIT_EVIDENCE.json).
- [x] Giữ runtime V1, prototype và historical science artifacts nguyên trạng trong đợt audit; chỉ tạo tài liệu/evidence và scratch kiểm thử riêng.
- [ ] Trước mỗi run mới: ghi input/config hashes, dependency versions, source version/hash, command, UTC/timezone, resource policy, output directory mới; từ chối overwrite raw/DEMO/P2/P3 và benchmark lịch sử.
- [ ] Mỗi kết quả ghi rõ `research/demo`, `bounded_finite_model`, `conditional` hay `strict`; không suy nhãn strict từ `data_label=REAL`, `complete`, số bài test hoặc precision cao.

## 2. G1 — finite-model verification

### Numerical và support inclusion

- [ ] Freeze hợp đồng input: radius, north-up affine, priority/mask, bilinear surface, coordinate/frame/datum, lon/lat/AGL/ground và supported distance/projection domain. Từ chối mọi input ngoài hợp đồng hoặc trả unresolved có reason.
- [ ] Mỗi query bounded có lower witness khả thi và `L <= H_model <= U`, `U-L <= epsilon_query`. Mục tiêu research ban đầu: `epsilon_query=0,02°`; đây là enclosure width, **không phải max physical error**.
- [ ] Ledger phủ chính xác `[0,end]`; không hở/thiếu đoạn, mỗi leaf có support evidence; union upper của mọi leaf không vượt U công bố. Test bỏ/sửa một leaf phải bị từ chối.
- [ ] Root/contact oracle suite gồm simple, repeated interior/endpoint, coincident gridline, corner-only peak, hai roots gần nhau, seam discontinuity, source overlap/priority, shared masked vertex, real support gap và projection singularity. Không bỏ possible root bằng epsilon hoặc midpoint.
- [ ] Với analytic exact extrema: mọi giá trị/cực đại tham chiếu nằm trong khoảng trả về. Với mpmath 100 chữ số: báo numerical agreement, không gọi nó là proof exact chỉ do nhiều chữ số. Không có counterexample containment nào chưa được xử lý trong supported suite.
- [ ] Khi taxonomy chưa xác định, chỉ chấp nhận bounded nếu independent inclusion đầy đủ; nếu chưa có inclusion thì trả `unresolved_topology`. Không yêu cầu exact taxonomy ngoài mức cần cho hợp đồng này.
- [ ] `topology=True/False` đều giữ coverage proof. Đối chiếu trên cùng fixture để phát hiện diagnostics vô tình thay scientific semantics.
- [ ] Toàn bộ unsupported/masked/gap cases được giữ unresolved; không trả partial U như bound toàn miền, không coarse fallback xuyên mask nguồn ưu tiên.

### Hard resources

- [ ] Worker được gắn OS-enforced CPU/committed-memory limits **trước native work**; parent có wall deadline và kill tree. Không gọi cooperative `Budget.tick` là hard limit.
- [ ] Test native call bị kẹt không trở về Python: worker bị kết thúc, parent sống và trả `unresolved_budget`; đo thời gian thực. Mục tiêu research: phản hồi kết thúc không quá deadline + 2 giây trên máy thử được ghi rõ; báo actual overshoot thay vì giả sử chính xác tuyệt đối.
- [ ] Test allocation vượt cap, CPU overrun, worker crash, IPC bị cắt và enforcement setup lỗi; 100% case lỗi không trả completed bound. Không fallback sang unlimited mode khi yêu cầu hard limits.
- [ ] Log riêng wall, CPU, peak committed bytes và peak working set. Memory cap ban đầu 512 MiB và CPU budget 10 s/query là cấu hình thử đề xuất; query vượt cap được unresolved, không được tăng cap/tolerance âm thầm.
- [ ] Không còn worker/process mồ côi sau timeout/cancel. Payload/queue/window size có giới hạn để parent cũng không tải toàn bộ raster vào RAM.
- [ ] Có review độc lập lập luận inclusion và assumptions, kết quả review/counterexamples và phạm vi chấp nhận được lưu. Audit nội bộ này không đánh dấu thay reviewer.

**Ra G1:** hoàn thành verification theo supported finite model và resource requirements; provenance loader phải đạt trước G2. Không dùng G1 để kết luận physical strict.

## 3. G2 — GeoTIFF thật và tám site

- [ ] Loader có round-trip bit-pattern cho samples/hệ số lưu trữ; scale/offset tính rational trước Arb, half-pixel origin đúng; mask/NoData giữ nguyên, kể cả tại halo/corner. Có tests decode và rejection độc lập.
- [ ] Mọi window có source identity, subset hash, crop/halo, affine/CRS/frame/datum/units, resampling, priority và uncertainty type. Một checksum đúng chỉ chứng minh bytes, không chứng minh source/frame/accuracy.
- [ ] Freeze observer/model đồng nhất V1/V2; ghi rõ tọa độ/ground từ float V1 được khai báo finite input hay được biến đổi có enclosure. Không coi pyproj/libm float là geometry certificate.
- [ ] Pilot C86 có 8 hướng được chọn có lý do; ghi bounded/unresolved và bottleneck. Pilot không thay báo cáo đầy đủ.
- [ ] Sau pilot: đủ tám site IDs từ manifest, lưới mục tiêu 0,5° = 720 hướng/site. Mỗi cấu hình toàn lưới có 5.760 requested query records, kể cả timeout/crash/coverage fail; không bỏ row thất bại. Nếu workload chưa hoàn tất, G2 ghi incomplete.
- [ ] Mỗi site báo completed/attempted, unresolved theo reason, min/median/P95/max width cho **bounded subset**, CPU/wall/peak memory; ghi phần trăm mẫu bị loại khỏi từng thống kê. Không trộn synthetic benchmark cases với sites thật.
- [ ] Báo resolution sensitivity 5/20/80 m và radius convergence trên cấu hình thực thi; ghi delta và nguồn resampling. Các lần cuối delta ≤0,01° chỉ là tiêu chí convergence V1 để đối chiếu, không đóng G3.
- [ ] So V1/V2 cùng surface/frame/observer/radius/AZ; mọi mismatch được lưu và phân tích. Không đặt “V1 nằm trong V2” làm yêu cầu ép mọi case PASS, vì V1 là sampled approximation.
- [ ] Có 8 report riêng và một summary tái lập. Research có thể ra báo cáo với unresolved; chỉ xác nhận finite-model bound cho query có chứng cứ. Không extrapolate từ các AZ rời rạc sang mọi AZ.

## 4. G3 — terrain coverage và physical envelope

- [ ] Inventory bao mọi tile có thể ảnh hưởng, gồm ngoài 285 km; mỗi tile ở một trong `bounded / excluded / unresolved`, có source/mask/frame/datum/uncertainty và reason. Không tồn tại vùng bị bỏ qua mà không có trạng thái.
- [ ] Max-pyramid native: mỗi parent upper ≥ mọi child upper có thể đóng góp; test exhaustive trên raster nhỏ và kiểm tra invariant toàn pyramid thực. Halo bảo toàn mọi bilinear patch cắt tile boundary. Không suy bảo toàn physical subpixel peaks từ max samples.
- [ ] Tile chỉ bị excluded khi chứng minh upper elevation của toàn tile/sector/uncertainty không vượt lower witness thích hợp; xét extrema nội miền và domain gần projection/angle singularity. Có negative test distant narrow ridge và coverage hole.
- [ ] 100% support cần để kết luận strict được bao hoặc excluded có chứng cứ; **0 unresolved relevant tile**. Nếu không đủ thì status strict vẫn unknown, kể cả convergence rất nhỏ.
- [ ] Count/ERR/EFFRES và independent registration data đã được QA; nêu rõ statistical uncertainty hay deterministic bound. RMS/percentile/clones không tự là hard bound. Không dùng trần 12 km hoặc `kσ` chưa được biện minh để đóng gate.
- [ ] Có hard-bound justification cho observer location/height, terrain height/location và unresolved subpixel structure trong phạm vi cần chứng nhận; nếu chỉ có confidence interval, kết quả phải ghi đúng confidence/conditional.

**Ra G3 strict:** complete coverage + validated physical uncertainty assumptions/bounds, được review. Tải raster lớn hơn và tăng radius không đủ.

## 5. G4 — validation độc lập và accuracy budget

### Chuẩn hóa so sánh

- [ ] Reference có source/license/version/hash; cùng lon/lat, observer AGL/radial datum, body frame, radius, north/east AZ convention, time system và horizon/Sun/Earth definition.
- [ ] Tách analytic verification, independent implementation trên cùng DEM, và independent physical measurement/reference. Không gọi reference dùng chung terrain/source errors là physical ground truth độc lập.
- [ ] SPICE comparator có LSK/SPK/lunar PCK/FK hashes + kernel coverage; UTC→ET và apparent/airless correction convention được kiểm tra. Geometric vs apparent mismatch được xử lý trước báo residual.
- [ ] Mọi reference bị loại khỏi so sánh có lý do và count; không bỏ outliers sau khi xem kết quả chỉ để đạt ngưỡng.

### Metric định lượng

Với matched horizon residual `e_i = H_model_i - H_ref_i` (độ), báo `N_requested`, `N_matched`, missing/unresolved rate, bias `mean(e)`, MAE `mean(abs(e))`, RMSE `sqrt(mean(e²))`, P95 `quantile(abs(e),0,95)` và max absolute error. Freeze quantile method (đề xuất linear interpolation), weighting theo site/AZ và thời gian trước chạy. Báo từng site và aggregate; không chỉ aggregate che site xấu.

Với AZ residual, dùng circular difference `((AZ_model-AZ_ref+180) mod 360)-180`; gần zenith nơi AZ không ổn định cần vector angular separation và flag. Với events báo số matched/unmatched, false/missed events, bias/MAE/P95/max timestamp error, width bracket và uncertainty của reference. Không tính metric error từ tập không có event rồi công bố error=0.

| Đại lượng | Mục tiêu research đề xuất | Điều kiện strict |
|---|---|---|
| Finite-model horizon interval | Width ≤0,02° cho query bounded; mọi lỗi containment được điều tra | Không thay physical accuracy budget |
| Event isolation | Bracket width ≤60 s ở fixture được hỗ trợ; không bỏ event/tangent trong domain chứng minh | Sai số reference + horizon/ephemeris/time bounds phải nằm trong mission budget |
| Tích phân mẫu | Sai số roundoff ≤1e-9 h ở fixture cộng thời lượng có nghiệm exact; không đếm endpoint | Continuous duration/gap bounds cần bao truth, không chỉ point total |
| Horizon MAE/RMSE/P95/max vật lý | Đo và công bố, **chưa có ngưỡng mission** | `epsilon_H_MAE/P95/max` phải được xác định trước nghiệm thu |
| Ephemeris góc, transition time, Sun/LOS ratio, dark/LOS gaps | Đo theo matched reference, báo uncertainty | `epsilon_angle/time/ratio/gap` cần mission allocation và reviewer xác nhận |

- [ ] Mission owner định nghĩa mục tiêu sử dụng, tolerance/accuracy budget, observer/antenna semantics và consequence của unknown. Chưa có các giá trị này thì không nghiệm thu strict bằng các ngưỡng research tự chọn.
- [ ] Báo cáo residual vật lý nằm trong budget đã freeze, với uncertainty/confidence và source correlations; independent review chấp nhận phạm vi kết luận.

## 6. Illumination, shadow và Earth LOS

- [ ] Interval visibility phân biệt sure visible / sure hidden / unknown theo bounds, giữ quy ước bằng biên là hidden cho center model. Bounds phải tại cùng AZ/time hoặc bao cả segment/sector được dùng.
- [ ] Có fixture Sun/Earth crossing, tangent, nhiều event giữa hai mẫu, event đầu/cuối mission, azimuth wrap 360/0, missing data và interval unknown. Tất cả dùng `[start,end)` nhất quán.
- [ ] Continuous time segment được chứng minh không có hidden event hoặc được subdivide/giữ unresolved; không dùng same-sign endpoints để tự loại double crossing.
- [ ] Duration `[T_min,T_max]` và longest dark/LOS gap `[G_min,G_max]` chứa analytic reference; nếu input unknown, không chuyển thành 0%/100% hay gap xác định.
- [ ] So 60/30/15 phút trên cả tám site và giai đoạn có chuyển trạng thái; báo delta total/gap/event. Agreement giữa lưới chỉ là sensitivity, không là continuous certificate.
- [ ] Sun center / any disc / full disc / partial fraction có tên, angular radius và assumptions riêng; không gán shadow/flux/power nếu chưa có mô hình tương ứng.
- [ ] Earth-center LOS được ghi rõ là hình học. Trạm, Earth disc, RF/link budget và transmission success chỉ được công bố khi có scope/input riêng.
- [ ] Independent illumination/shadow reference có timestamp/registration/mask và error metrics phù hợp; texture mosaic chỉ dùng hiển thị.

## 7. GIS và NAC

- [ ] Khảo sát NAC hiện có theo block/window, provenance/source hash, CRS/frame, DN/mask/NoData/quality và acquisition metadata. Không tải lại file 2 GB khi chưa xác định thiếu/corrupt.
- [ ] Registration dùng control/tie points và **checkpoints tách riêng** hoặc independent controlled products; báo N, spatial distribution, east/north bias, RMSE, P95/max residual theo mét/pixel. Reprojection cùng CRS không tự là registration validation.
- [ ] Nếu cần sửa registration, lưu transform + uncertainty và output mới; không dịch/chỉnh DEM nguồn để ép match hoặc cải thiện report cũ.
- [ ] Mục tiêu kỹ thuật research round-trip transform trên fixture canonical ≤1e-6 pixel, nhưng accuracy đăng ký/DEM vật lý cần threshold nhiệm vụ riêng. Không đánh đồng computational round-trip với geodetic accuracy.
- [ ] Mesh/texture/export giữ mask hoặc alpha và metadata nguồn; NoData test không hiển thị như terrain hợp lệ. Average/LOD chỉ hiển thị, không đưa lại vào horizon/MCDA như DEM native.
- [ ] Pipeline NAC tạo ROI/COG/overviews theo cửa sổ, đủ halo, không cần giữ toàn ảnh trong RAM; log peak memory và kiểm tra alignment với DEM.

## 8. MCDA và ranking

- [ ] Unknown criterion không được thành scalar chắc chắn; feasibility có feasible/infeasible/unknown trong nhánh interval. V1 tiếp tục chặn scoring thiếu input.
- [ ] Fixed anchors/benefit/cost/weights đúng manifest; tests analytic kiểm tra interval extrema cả ở clamp boundaries. Không chuẩn hóa lại theo tập ứng viên để làm ranking đẹp.
- [ ] Báo score interval, assumption/weight domain, possible ranks và sufficient condition cho robust dominance. Overlap intervals phải giữ ambiguous; không ép một total order thành kết luận chắc chắn.
- [ ] Với sensitivity sampling: seed/config/số mẫu và top-1/top-k frequency được công bố như tần suất trong tập khảo sát; không gọi là xác suất thật nếu chưa có phân phối input hợp lệ.
- [ ] Với robust claim: kiểm chứng toàn weight/uncertainty domain được khai báo (analytic/optimization/enclosure), không chỉ thử ba profile trọng số.
- [ ] Ngưỡng/ranking mission có acceptance độc lập; thresholds demo không được gắn nhãn tiêu chuẩn an toàn hạ cánh.

## 9. G5 — contract, HTTP và regression

- [ ] Manifest được load/validate trước data; unknown/conditional/class/assumptions/time coverage không mất qua CSV→JSON→UI. Fetch failure có error state rõ, không chỉ silent empty result.
- [ ] Timestamp chọn không có mẫu: trả null/lý do; nếu policy nearest/interpolation được bật thì hiển thị actual UTC và tolerance. Test date gần boundary, ngoài coverage và thiếu một site, không lấy first sample làm giờ hiện tại.
- [ ] MCDA controls thực sự tính lại theo criteria/ngưỡng; bảng/xuất CSV phản ánh cùng cấu hình. Strict blocked không hiển thị ranking conditional thay thế.
- [ ] Với HTTP facade: routes thực sự có OpenAPI và tests 200/404/422, null semantics, run/layer allowlist, path traversal rejection, pagination/window/response limits. Không công bố REST proposal như endpoint đã triển khai.
- [ ] Raster/tile giữ CRS/units/mask, mesh LOD có provenance, người dùng không bị hiểu nhầm dữ liệu display là computation native.
- [ ] E2E synthetic/mock và real-data integration được phân biệt. Thử luồng load manifest → chọn site/time → visibility/metrics → ranking/export; có case unavailable/unknown/conditional.
- [ ] Regression entrypoint thực sự chạy cả ba suites; pytest mặc định `testpaths=["tests"]` hiện chưa bao V2. CI hoặc script local có log/version/hash, không dùng stale benchmark JSON làm kết quả mới.
- [ ] Benchmark workload thật ghi máy, requested queries, concurrency, wall/CPU/peak memory và unresolved counts; không ngoại suy timing synthetic thành SLA toàn tám site.
- [ ] Chốt baseline SRS có version/authority; trace FR/NFR → code → test/artifact → limitation. Không tự sửa SRS khoa học cũ để hợp thức hóa phần chưa có.

## 10. Quy tắc ký kết quả

**Research/demo được nhận:** contract và nhãn đúng, kết quả tái lập, unknown không bị che, controls hoạt động đúng và limitations được công bố. Có thể có G3/G4 blocked nếu được trình bày minh bạch; không gọi toàn hệ thống hoàn thiện chỉ vì V1 tests đạt.

**Strict/certified chỉ được nhận:** toàn bộ evidence phù hợp G1–G5, physical/angular/temporal uncertainty và coverage đáp ứng mission acceptance đã định nghĩa; independent review chấp nhận phạm vi. Bất kỳ relevant unresolved nào phải chặn claim đó. “Được review nội bộ” và “NASA certified” là hai tuyên bố khác nhau; audit này không tạo chứng nhận NASA.
