# NASA Backend — Audit khoảng trống và hướng xử lý

Ngày: 13/11/2026, Asia/Saigon. Phạm vi: audit mã, SRS, dữ liệu và kiểm thử hiện có; chưa sửa runtime chính. Đây là đánh giá nội bộ, không phải kiểm định độc lập hay chứng nhận của NASA.

## 1. Kết luận để ra quyết định

Nên giữ V1 để chạy research/demo, hoàn thiện prototype Arb theo từng gate và chỉ thay runtime khi có bằng chứng tương ứng. Không cần viết lại backend hoặc giải toàn bộ phân loại nghiệm mới có thể tiến hành G2: conservative inclusion là hướng đã triển khai, với điều kiện kiểm tra được toàn miền và trả unresolved khi không đủ chứng cứ.

Danh sách đầu vào phản ánh một số báo cáo cũ. Báo cáo topology mới nhất và mã hiện tại đã có closed-patch inclusion, source-support partition và leaf ledger. Tuy nhiên **G1 toàn bộ vẫn chưa hoàn thành**: resource limits chỉ hợp tác, loader DEM thật chưa có, và lập luận chưa được thẩm định độc lập. **G2 chưa hoàn thành; G3 bị chặn một phần bởi dữ liệu/bounds; G4 chưa đạt; G5 còn thiếu tích hợp. Strict vẫn UNKNOWN.**

Ba vấn đề tích hợp cần xử lý sớm, có thể độc lập với việc chứng nhận khoa học:

1. `frontend/src/services/dataService.ts::getEphemerisForSiteTime` lấy mẫu đầu cùng ngày hoặc đầu chuỗi khi không có timestamp khớp. Điều này có thể hiển thị sai hướng Sun/Earth cho thời điểm chọn, trái FR-HOME-05 của SRS frontend.
2. `CompareMcdaView.tsx` chứa bảng xếp hạng cố định; lựa chọn trọng số không được dùng để tính lại bảng. Kết quả trên trang chưa đáp ứng FR-MCDA-01/02/09 dù thuật toán Python đã có.
3. `scripts/prepare_frontend_assets.py` đọc DEM không dùng mask đầy đủ, thay NaN bằng cao độ tối thiểu rồi lấy trung bình cho mesh; dịch vụ frontend chưa đọc manifest trước dữ liệu. Đây là rủi ro mất NoData/provenance ở lớp hiển thị. Chưa có bằng chứng nó làm thay đổi các raster khoa học V1.

## 2. Bằng chứng được kiểm tra lại

| Bằng chứng | Kết quả và giới hạn |
|---|---|
| `pytest tests horizon_v2/test_engine.py` | 195 passed, 0 failed; gồm regression V1 và 20 bài prototype binary64. Không phải độ chính xác vật lý. |
| `unittest horizon_v2.test_arb` trong venv numerical study | 16 bài đạt; số 11 trong danh sách đầu vào đã cũ. Có oracle hình học mpmath và adversarial fixtures; không phải ground truth Mặt Trăng. |
| Manifest strict/conditional và CSV hiện hữu | Đọc lại số hàng, trạng thái, site IDs; chi tiết ở `docs/NASA_BACKEND_AUDIT_EVIDENCE.json`. Không chạy lại pipeline thật để ghi đè output. |
| `dem_overlap.json` | 25.600 mẫu, MAE 0,519605 m, RMSE 0,817897 m, P95 1,447590 m giữa DEM; không phải sai số tuyệt đối hay sai số horizon. |
| `state_transitions.json` và báo cáo Phase 3.1 | Đã có thử 60/30/15 phút trên C86 trong một tuần conditional; không có chuyển trạng thái ở các mẫu. Chưa đo được sai số thời điểm sự kiện. |
| NAC trên đĩa | Đã có `data/raw/lroc/nac/NAC_POLE_SOUTH_CM_AVG_P892S2250.TIF`, 45.488 × 45.488, 1 m/pixel, 2.069.522.710 byte. Chỉ kiểm tra header/existence; chưa xác minh checksum nguồn, radiometry, mask hay đồng đăng ký. Không cần tải lại ngay. |
| Tích hợp hiện tại | Python API + artifacts; `backend/ALGORITHM_AND_DATA_API.md` ghi rõ chưa có HTTP server. Frontend đã có static assets; không đồng nghĩa REST hoặc tile service hoàn chỉnh. |

Lệnh tái kiểm tra và checksum snapshot nằm trong evidence JSON. Benchmark topology JSON lịch sử chỉ được đọc; không chạy `benchmark_arb` vì entrypoint hiện ghi đè file kết quả cũ. Thư mục này không có `.git`; snapshot SHA-256 là dấu vết nội bộ của lần audit, không thay thế lịch sử phiên bản.

## 3. Đối chiếu từng vấn đề

Quy ước: **ĐÃ GIẢI QUYẾT** chỉ áp dụng đúng phạm vi ghi ở cột bằng chứng; **CHƯA HOÀN THÀNH** gồm đã có một phần; **BLOCKED DO DỮ LIỆU** cần đầu vào/chứng cứ bên ngoài, vẫn có thể làm phần hạ tầng; **KHÔNG THUỘC PHẠM VI** áp dụng theo SRS hiện tại. ID trùng số mục trong danh sách người dùng.

### G1 — numerical, topology, finite-model coverage

Nguồn chính: `horizon_v2/arb_adapter.py`, `arb_engine.py`, `test_arb.py`, `HORIZON_V2_G1_TOPOLOGY_REPORT.md`.

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 1.1 | Repeated/tangent roots tổng quát | CHƯA HOÀN THÀNH | `isolate` chứng minh một số endpoint/simple/coincident, còn giữ `unresolved_contact`. Không cần ép taxonomy đầy đủ nếu inclusion độc lập đã bao mọi nghiệm; kiểm tra riêng completeness của retention. |
| 1.2 | Corner và nghiệm gần trùng | CHƯA HOÀN THÀNH | Đã có `contact_kind`, không merge bằng epsilon và fixture near roots. Exact taxonomy tổng quát còn thiếu; phần bảo toàn candidate đã có trong finite model. Không đồng nhất “không phân loại được” với “bỏ nghiệm”. |
| 1.3 | Traversal hoặc conservative over-enclosure | ĐÃ GIẢI QUYẾT | Trong **hợp đồng finite model nội bộ**: `closed_indices`, Arb rectangle, `Leaf`, `complete_partition` và kiểm tra `U-L`. Không chứng minh địa hình vật lý hoặc mọi CRS. Thẩm định độc lập vẫn ở 1.7. |
| 1.4 | DEMStack overlap/seam/shared vertices | ĐÃ GIẢI QUYẾT | `surface` chia theo support edges exact, xét tile đóng với priority và NoData; có mosaic/gap/seam tests. Chỉ north-up rectangular grids cùng coordinate model; có thể false unknown vì over-enclosure. |
| 1.5 | Provenance DEM thật → Arb | CHƯA HOÀN THÀNH | `stored_binary` chỉ khai báo giá trị IEEE thành rational; không có GeoTIFF loader Arb, frame/datum/scale/window lineage. Thiếu này chặn G2 tái lập và kết luận vật lý. |
| 1.6 | Hard CPU/RAM, ngắt native call | CHƯA HOÀN THÀNH | `Budget.tick` dùng CPU và working set trước/sau thao tác; một native call có thể vượt budget trước khi quay về Python. Cần worker process + OS limits/supervisor. Monitor hiện chỉ hỗ trợ Windows. |
| 1.7 | Review độc lập enclosure argument | CHƯA HOÀN THÀNH | Có lập luận nội bộ và oracle số cao, chưa có external verifier/reviewer. Cần review giả thiết, coverage, lower witness, cut ledger, domain và negative cases; test PASS không thay thế review. |

### G2 — địa hình thực

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 2.1 | GeoTIFF → Arb | CHƯA HOÀN THÀNH | V1 có `read_dem`, V2 Arb chỉ nhận `DEM(values,x0,y0,dx,dy)`. Làm adapter cửa sổ với tâm pixel exact, mask và provenance; không bọc kết quả libm vào Arb rồi gọi là certified. |
| 2.2 | Đầy đủ 8 site | CHƯA HOÀN THÀNH | Tám ứng viên đã có từ **cùng Site04**, không phải tám vùng NASA độc lập. Chưa có runner/báo cáo Arb thực cho từng ứng viên. |
| 2.3 | V1/V2 trên dữ liệu thật | CHƯA HOÀN THÀNH | Chưa có benchmark Arb tương ứng toàn phạm vi. So cùng surface/frame/observer/radius trước; giữ sai khác lấy mẫu V1 thay vì chỉnh U/L để khớp. |
| 2.4 | Width/convergence/unresolved/performance | CHƯA HOÀN THÀNH | Có benchmark tổng hợp 8 **cases**, không phải 8 **sites**. Cần từng site × AZ, status/reason, workload, CPU/wall/peak memory và denominator rõ. |
| 2.5 | 5/20/80 m sensitivity | CHƯA HOÀN THÀNH | Có DEM overlap và seam studies V1; thiếu phân tích Arb horizon theo resolution. Overview 80 m không được khai báo max-preserving; không coi nó là upper surface. |

### G3 — coverage và dữ liệu

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 3.1 | Bao hết terrain có thể che khuất | BLOCKED DO DỮ LIỆU | Bán kính hội tụ 285 km chỉ kiểm tra sampled finite model. Phải có ledger tile trong miền cần xét và bound loại trừ phần còn lại. |
| 3.2 | Far-field envelope đã kiểm chứng | BLOCKED DO DỮ LIỆU | Chưa có ceiling/bounds có chứng cứ; 12 km là assumption. Cần tile upper envelope có uncertainty, frame và source support. |
| 3.3 | Ledger toàn miền | CHƯA HOÀN THÀNH | Leaf ledger Arb là cho query hữu hạn, không phải ledger địa hình toàn miền. Bổ sung inventory/coverage/mask/frame/uncertainty theo tile. |
| 3.4 | Bảo toàn đỉnh native/max-pyramid | CHƯA HOÀN THÀNH | `wide_dem.cache_window` ghi rõ overview resampling không được nguồn khai báo. Tạo max-pyramid từ native samples, halo và kiểm tra inclusion; vẫn không chứng minh đỉnh subpixel thật. |
| 3.5 | Count/error/effective-resolution/registration | BLOCKED DO DỮ LIỆU | Các raster phụ này chưa thấy trong raw/cache kiểm tra. Có nguồn công khai phù hợp; tải cửa sổ theo tile sau khi xác minh metadata, xem danh sách dữ liệu. |
| 3.6 | Hard bounds độ cao/vị trí/subpixel | BLOCKED DO DỮ LIỆU | Discrepancy, RMS và uncertainty thống kê không tự tạo hard bound. Nếu không có bound tin cậy, chỉ báo confidence/conditional và giữ physical strict unknown. |
| 3.7 | Strict bằng dữ liệu thay vì ceiling | BLOCKED DO DỮ LIỆU | Cần mọi relevant tile được bao hoặc loại bằng chứng minh, kể cả sai số observer/terrain. Tăng radius và đổi nhãn không đáp ứng yêu cầu. |

### G4 — scientific validation

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 4.1 | Independent horizon reference | BLOCKED DO DỮ LIỆU | Chưa có profile cùng lon/lat, AGL, radial datum, frame, AZ và định nghĩa horizon. Reference dùng chung DEM chỉ kiểm tra thuật toán, không phải physical ground truth. |
| 4.2 | MAE/RMSE/bias/P95/max vật lý | BLOCKED DO DỮ LIỆU | Chưa có matched reference nên chưa thể công bố các chỉ số. Không dùng MAE giữa DEM hoặc fixture làm MAE horizon. |
| 4.3 | Illumination/shadow validation | BLOCKED DO DỮ LIỆU | Cần ảnh/tham chiếu có timestamp, geometry, registration, mask shadow và uncertainty; texture WAC/NAC mosaic không tự là truth thời điểm nhiệm vụ. |
| 4.4 | Ephemeris độc lập SPICE | CHƯA HOÀN THÀNH | Horizons/cache đã có; chưa có comparator SPICE cùng body frame, UTC→ET và apparent/airless convention. Dùng chung ephemeris vẫn có tương quan nguồn, không hoàn toàn độc lập vật lý. |
| 4.5 | Sai số thời điểm chuyển trạng thái | CHƯA HOÀN THÀNH | Phase 3.1 không quan sát event. Cần fixture crossing/tangent/multiple events và reference thời gian; lấy mẫu đơn thuần không bound được các event bị bỏ. |
| 4.6 | Liên lạc ngoài LOS | KHÔNG THUỘC PHẠM VI | SRS hiện tính Earth-center LOS, không có anten, trạm, RF/link budget. Nếu mở scope cần yêu cầu và thông số mission mới. |
| 4.7 | Ngưỡng nghiệm thu mission | BLOCKED DO DỮ LIỆU | Weights/thresholds hiện illustrative; chưa có accuracy budget của nhiệm vụ. Các mục tiêu research trong checklist chỉ là đề xuất kỹ thuật. |

### Chiếu sáng và bóng đổ

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 5.1 | Phụ thuộc horizon strict | BLOCKED DO DỮ LIỆU | V1 giữ null đúng; chưa có bound physical cho horizon. V2 nên truyền interval visibility riêng, giữ V1 contract. |
| 5.2 | Khoảng có nắng | CHƯA HOÀN THÀNH | `metrics.summarize` tích phân half-open theo mẫu đúng định nghĩa hiện tại; chưa là kết quả liên tục đã validation. Cần event brackets và duration bounds. |
| 5.3 | Longest dark interval | CHƯA HOÀN THÀNH | `longest_gap` đã có kiểm tra đầu/cuối và duration; chưa bound gap liên tục giữa mẫu hay với unknown. |
| 5.4 | Sensitivity bước thời gian | CHƯA HOÀN THÀNH | Đã thử 60/30/15 phút một site/tuần không có event; mở rộng tám site và khoảng có crossing thật. |
| 5.5 | Đĩa Sun và occultation | CHƯA HOÀN THÀNH | Hiện là tâm Sun. Tách center/any/full disc và partial fraction; mô hình đĩa không tự giải quyết mọi occultation hoặc năng lượng. |
| 5.6 | Strict illumination certified | BLOCKED DO DỮ LIỆU | Cần G1–G4, uncertainty theo AZ/thời gian và acceptance mission; hiện chưa có. |

### Earth LOS

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 6.1 | Horizon strict dependency | BLOCKED DO DỮ LIỆU | Tương tự 5.1, không đổi unknown sang visible. |
| 6.2 | Windows độc lập | BLOCKED DO DỮ LIỆU | Có sampled LOS V1 nhưng không có matched reference windows; Earth-center visible không đảm bảo một trạm mặt đất visible. |
| 6.3 | Angular/time errors | CHƯA HOÀN THÀNH | Cần comparator angle và event brackets trước khi so sai số timestamp; physical error còn phụ thuộc 4.1. |
| 6.4 | Link budget | KHÔNG THUỘC PHẠM VI | Chỉ thêm khi có mission RF/trạm/anten/pointing/frequency; không gọi tỷ lệ LOS là availability liên lạc thực. |
| 6.5 | Uncertainty LOS | CHƯA HOÀN THÀNH | Hiện scalar horizon + bool/null. Cần propagate horizon/ephemeris/observer intervals và temporal coverage trong nhánh V2 riêng. |

### GIS / LOLA / LROC

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 7.1 | Absolute DEM accuracy | BLOCKED DO DỮ LIỆU | Metadata/checksum không đo accuracy; cần external control + uncertainty, không suy từ pixel size 5 m. |
| 7.2 | Registration DEM sources | CHƯA HOÀN THÀNH | Có 25.600 overlap samples, chưa có independent horizontal control/checkpoints. Không tự trừ bias khỏi DEM lịch sử. |
| 7.3 | NAC–LOLA co-registration | CHƯA HOÀN THÀNH | NAC đã có, chưa có quy trình tie points/checkpoints và residual report. Không so DN ảnh trực tiếp với height như cùng đại lượng. |
| 7.4 | NAC → sản phẩm 3D | CHƯA HOÀN THÀNH | Pipeline assets hiện lấy `lroc_on_dem.tif` từ WAC; NAC file lớn chưa có preprocessing truy vết. Chọn ROI, masked reprojection, COG/LOD và nguồn/biến đổi rõ. |
| 7.5 | NoData/interpolation/effective resolution | CHƯA HOÀN THÀNH | Scientific bilinear yêu cầu bốn tâm hợp lệ; mesh export fill/average khác hợp đồng. Cần mask riêng và count/EFFRES; display mesh không làm input tính horizon. |
| 7.6 | Frame/datum/transform thống nhất | CHƯA HOÀN THÀNH | V1 có kiểm tra numeric CRS/radius/manifest nhưng numeric CRS bằng nhau không chứng minh body frame bằng nhau; cần lineage sản phẩm/kernels và kiểm tra round-trip/control points. |

### MCDA

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 8.1 | Unknown illumination/LOS | ĐÃ GIẢI QUYẾT | **Ở backend V1, việc bảo toàn unknown và chặn scoring** đã có trong `metrics`, `optimization`, `phase3`; chưa tạo ra giá trị strict đã biết. Lớp frontend còn cần kiểm tra riêng. |
| 8.2 | Ranking với input bất định | CHƯA HOÀN THÀNH | Chỉ xếp hạng point estimates feasible; cần interval score và tập thứ hạng có thể xảy ra. |
| 8.3 | Weight/assumption stability | CHƯA HOÀN THÀNH | Đã có default/Sun-only/terrain-only; ba cấu hình không chứng minh robustness trên miền trọng số hoặc uncertainty. |
| 8.4 | Terrain → criteria → MCDA uncertainty | CHƯA HOÀN THÀNH | Chưa có propagation xuyên chuỗi. Không độc lập hóa tùy ý các sai số cùng nguồn; interval phải bao được trường hợp tương quan. |
| 8.5 | Independent mission criteria | BLOCKED DO DỮ LIỆU | Cần chủ nhiệm mission cung cấp/duyệt ngưỡng và weight domain; hiện illustrative. |

### G5 — tích hợp

| ID | Vấn đề | Phân loại | Nguyên nhân, ảnh hưởng và xử lý |
|---|---|---|---|
| 9.1 | HTTP API | CHƯA HOÀN THÀNH | Có Python/file contract và REST proposal; chưa có server. Với demo có thể hoàn thiện static contract trước, thêm facade chỉ đọc khi thực sự cần query HTTP. |
| 9.2 | Raster/tile/3D | CHƯA HOÀN THÀNH | Có GeoTIFF, JSON meshes, texture; chưa có service/window limits/mask/provenance thống nhất. Không cần terrain server toàn cầu để phục vụ ROI hiện tại. |
| 9.3 | Pipeline E2E | CHƯA HOÀN THÀNH | Đã có `test_phase3_end_to_end_strict_and_conditional_remain_separate` dùng synthetic/mock; chưa có V2 + real data + frontend E2E. Nhận định “chưa có E2E nào” là quá rộng. |
| 9.4 | Large-data benchmark | CHƯA HOÀN THÀNH | Có timing synthetic/V1; chưa benchmark Arb thực tám site và NAC/window workload với peak memory. |
| 9.5 | Arb resources | CHƯA HOÀN THÀNH | Trùng 1.6; chỉ làm một worker/supervisor dùng chung, tránh hai giải pháp chồng chéo. |
| 9.6 | Automatic regression + result provenance | CHƯA HOÀN THÀNH | Có test CLI, manifests/checksums; pytest mặc định chỉ tìm `tests`, bỏ V2 suites. Chưa có CI hợp nhất hoặc versioned run bundle cho Arb. |
| 9.7 | Final SRS traceability | CHƯA HOÀN THÀNH | Có SRS backend 0.4, nhiều SRS frontend và contract; chưa có baseline hợp nhất/version authority. Ma trận dưới đây là audit ban đầu, chưa tự sửa SRS cũ. |

## 4. Truy vết SRS backend hiện tại

| Yêu cầu | Bằng chứng hiện tại | Giới hạn / việc tiếp theo |
|---|---|---|
| FR-01 | `raster.inspect_raster/read_dem`, Phase 2 metadata | Thêm GeoTIFF→Arb provenance, units và frame assurance. |
| FR-02 | `horn_riley/terrain_layers`, candidate footprint tests | Verification công thức có; absolute terrain accuracy chưa có. |
| FR-03 | `wide_dem`, `range_cache`, cached COG windows và tests | Byte/window limits có; không chứng minh max-preserving/far field. |
| FR-04 | `candidates`, 8 site IDs hiện hữu | Là 8 điểm trong Site04; ngưỡng là mô hình minh họa. |
| FR-05 | Multiscale horizon, 5.760 hướng, 285 km | Convergence V1 không phải continuous enclosure hoặc G3 PASS. |
| FR-06 | `visibility`, `metrics`, strict artifacts | Backend đã giữ unknown; frontend cần manifest và timestamp/error policy. |
| FR-07 | `horizons`, offline fixture/cache | Chưa đối chiếu SPICE và convention độc lập đầy đủ. |
| FR-08 | `metrics`, half-open interval tests | Đúng định nghĩa sampled V1; chưa continuous event validation. |
| FR-09 | `scoring/optimization`, conditional scenarios/ranking | Chưa uncertainty robustness hoặc mission acceptance. |
| FR-10 | `schemas`, DATA_CONTRACT v1 | V2 interval/proof fields nên dùng artifact/schema bổ sung có version. |
| FR-11 | `raster.solar_incidence`, formula tests | Hình học incidence; chưa flux/energy hay shadow validation. |
| NFR-01 | Refuse-overwrite tests, preserved checksums | Mỗi lần chạy mới dùng output directory riêng; không tái sinh historical artifacts. |
| NFR-02 | Các suite hiện chạy được offline | Thêm một entrypoint regression gồm V1, binary64, Arb; không dùng tổng bài làm accuracy. |
| NFR-03 | Manifests/checksums, source URLs | Thiếu loader lineage, kernel hashes, resource termination log và immutable V2 run bundle. |

Với SRS frontend, các gap đã xác định liên quan FR-HOME-05, FR-TIME-07, FR-MCDA-01/02/09, FR-G04/06/07/09 và NFR-18/20 trong `docs/SRS_FRONTEND.md`. Chưa audit toàn bộ tương tác UI hoặc chất lượng rendering. Chưa kết luận bản nào trong các SRS frontend là baseline cuối cùng.

## 5. Ranh giới kết luận

- **Research/demo:** V1 và artifacts có điều kiện dùng để khám phá; phải hiển thị run class, assumptions, unknown và UTC thực sự của mẫu. Các lỗi tích hợp trên cần sửa trước khi nhận toàn ứng dụng như công cụ phân tích tương tác.
- **Verified finite model:** `bounded_finite_model` chỉ là khoảng bao cho raster bilinear exact, geometry và footprint đã khai báo. G1 nội bộ có tiến bộ nhưng chưa đóng toàn gate.
- **Strict/certified:** cần dữ liệu/bounds vật lý, coverage, temporal/angular enclosure, validation và mission acceptance; không hiện hữu trong lần audit này.

Giải pháp, thứ tự, ước lượng và tiêu chí cụ thể nằm ở [roadmap](NASA_BACKEND_ROADMAP.md), [checklist](NASA_BACKEND_ACCEPTANCE_CHECKLIST.md), [danh sách dữ liệu](NASA_BACKEND_DATA_REQUIREMENTS.md). Không thay đổi kết quả khoa học cũ hoặc nâng nhãn strict từ audit này.
