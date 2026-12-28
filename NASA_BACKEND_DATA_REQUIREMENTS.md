# NASA Backend — Dữ liệu và tham chiếu còn cần bổ sung

Ngày 13/11/2026. Danh sách dựa trên filesystem hiện có và nguồn chính thức kiểm tra trong lần audit. Đây là đề xuất acquisition/QA; chưa tải thêm hoặc thay dữ liệu nguồn. Dung lượng và availability phải kiểm tra lại bằng HEAD/Range trước tải.

## 1. Có sẵn — ưu tiên kiểm tra và tái sử dụng

| Dữ liệu | Hiện trạng | Việc cần làm |
|---|---|---|
| Site04 DEM và slope 5 m | Hai raw GeoTIFF; SHA-256 khớp manifest | Loader Arb + quality maps; không tải lại DEM chỉ để có file mới. |
| Wide DEM 20 m ±45 km; 80 m ±280/304 km | Cached subsets có metadata/checksums; 80 m là overview của nguồn được pipeline dùng | Đọc lại source resampling lineage; không coi overview là native max bound. Các con số extent là nửa cạnh vuông ở projection, khác radius geodesic quanh observer. |
| WAC summer mosaic và `lroc_on_dem.tif` | Đang dùng cho display/export | Giữ nhãn WAC, DN/texture; không gọi là NAC hoặc shadow ground truth thời điểm nhiệm vụ. |
| NAC south-pole mosaic | File 2,07 GB đã có, 45.488² pixel, 1 m/pixel; header không khai báo NoData | Xác minh source/label/frame/hash và valid mask trước crop/reproject; không suy DN=0 tự động là NoData. File tồn tại không đủ chứng minh nguồn chính thức. |
| Horizons caches và ephemeris | Có dữ liệu Sun/Earth cho tám ứng viên Site04 | Tái sử dụng offline với đúng timestamp/request parameters; source độc lập hơn cần comparator bên dưới. |

## 2. Danh sách bổ sung ưu tiên

| Mã / ưu tiên | Sản phẩm/nguồn cần lấy | Thiếu hiện tại và mục đích | Gate / điều kiện dùng |
|---|---|---|---|
| D01 / P0 | Site04 LDEC, total-Z uncertainty, slope uncertainty, ROI và clones/XYZI cần thiết | Thiếu density/error/control để hiểu interpolation và propagate terrain uncertainty | G3/GIS/MCDA; RMS/clones là statistical evidence, chưa là deterministic bound |
| D02 / P0 | Wide-area LDEC + height ERR + EFFRES đúng phiên bản LDEM | Chưa có quality layers đồng miền 20 m để ledger thể hiện empty/interpolated/effective resolution | G3; QA cùng grid/source/frame trước combine |
| D03 / P0 | Native DEM windows cho các relevant far-field tiles, hoặc upper-envelope dataset có bound đã kiểm chứng | Không có proof terrain ngoài 285 km đã bị loại; overview có thể làm mất đỉnh | G3; mọi tile phải bao hoặc excluded, không coi mở rộng vùng là proof |
| D04 / P0 | Chứng cứ/bounds cho horizontal registration, vertical/subpixel terrain và observer position/AGL | Các discrepancy hiện tại không cung cấp hard physical bounds | G3/strict; nếu không có thì chỉ confidence/conditional, không thể hứa tải một file là xong |
| D05 / P1 | Lunar/planetary SPICE kernel bundle từ NAIF, LSK + SPK + lunar orientation PCK + matching FK | Chưa có comparator tái lập theo frame/correction/time conventions | G4 ephemeris; chọn phiên bản theo frame và time coverage, pin hash, không tải “latest” rồi giả định khớp |
| D06 / P1 | Independent horizon profiles/controlled terrain references cho đúng tám observer hoặc subset pilot | Chưa có cùng coordinate/height/frame/AZ/support và uncertainty | G4 horizon; cùng DEM + implementation khác chỉ là verification bổ sung |
| D07 / P1 | Timestamped illumination/shadow references và registration/control metadata | Mosaic display không đại diện một thời điểm Sun geometry | G4 illumination; cần truth mask, pixel support/time và uncertainty |
| D08 / P1 | NAC product label/source metadata, quality/geometry và independent checkpoints | Raw NAC hiện chỉ kiểm tra existence/header, chưa truy vết/đồng đăng ký | GIS/NAC; dữ liệu label/control bổ sung trước tải lại imagery |
| D09 / P1 | Mission accuracy budget, observer/antenna semantics, allowed uncertainty, thresholds/weight domain | Criteria hiện illustrative, thiếu tiêu chí nhận physical accuracy | G4/MCDA/strict; do chủ nhiệm nhiệm vụ cung cấp, không phải dữ liệu NASA tải sẵn |
| D10 / ngoài scope | Trạm mặt đất, antenna pattern/height/pointing, RF power/frequency/bandwidth/noise và margin requirements | Chưa đánh giá link budget | Chỉ khi mở phạm vi liên lạc thực; Earth-center LOS không đủ |

### Nguồn chính thức đã đối chiếu

**D01:** Trang [PGDA product 78](https://pgda.gsfc.nasa.gov/products/78) cung cấp nhóm Site04 LDEM/LDEC, total-height và slope uncertainty, ROI/clones. Nguồn mô tả uncertainty và interpolation theo mô hình thống kê; không nên biến RMS thành hard bound cho mọi điểm. Chọn đúng Site04 hiện dùng và giữ version/hash.

**D02/D03:** [PGDA product 90](https://pgda.gsfc.nasa.gov/products/90) công bố COGs trong MOON_ME của DE421, với các loại LDEM, LDEC, height ERR và EFFRES. Nhóm 80S/20MPP phù hợp để bắt đầu tìm quality layers cùng nguồn wide DEM hiện tại; phải xác nhận grid/version bằng metadata. Tên sản phẩm ứng viên gồm `LDEC_80S_20MPP_ADJ.TIF`, `LDEM_80S_20MPP_ADJ_ERR.TIF`, `LDEM_80S_20MPP_ADJ_EFFRES.TIF`; lấy link thực từ trang sản phẩm, không tự ghép URL tải và coi đã xác minh.

Nếu ledger cần nền phủ rộng hơn, tra [LOLA PDS Data Node](https://imbrium.mit.edu/) và product labels để chọn native windows/quality coverage phù hợp. [PGDA product 81](https://pgda.gsfc.nasa.gov/products/81) có mosaic 5 m và count map vùng 87–90°S; đây là lựa chọn bổ sung near-field, không tự giải quyết far field toàn miền. Mosaic counts có thể không nguyên do blending, không được ép kiểu nguyên làm mất ý nghĩa nguồn.

**D05:** [NAIF lunar-frame tutorial](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/Tutorials/pdf/individual_docs/23_lunar-earth_pck-fk.pdf) giải thích ME/PA frames gắn với ephemeris và aliases. [NAIF generic kernels](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/) là điểm lấy kernels; cần kiểm tra coverage của bộ được chọn cho thời gian phân tích. Không trộn `MOON_ME_DE421` với frame của ephemeris khác mà thiếu biến đổi được kiểm tra.

Để comparator khớp Horizons, [manual Quantity 4](https://ssd.jpl.nasa.gov/horizons/manual.html#specific-quantities) định nghĩa apparent AZ/EL và corrections; AZ Bắc 0°, Đông 90°. Comparator phải dùng đúng convention thay vì so apparent với geometric states rồi gộp sai khác thành lỗi code.

**D06/D07/D08:** Chưa xác minh được một bộ reference công khai khớp đủ observer/frame/time cho tám site. Cần khảo sát product labels/công bố khoa học hoặc yêu cầu bộ reference phù hợp. Trang NAC thử mở trong lần audit không truy cập được qua web tool, nên không coi URL suy đoán hay filename cục bộ là provenance đã xác nhận. Không hứa có ground truth độc lập chỉ từ việc tải một mosaic.

## 3. Phương án tile và QA tối thiểu

1. Đọc metadata và kiểm tra HEAD/206; lưu source URL, ETag/Last-Modified, size, product version, label/license/citation. Ưu tiên dùng RangeCache hiện có; mỗi window có checksum riêng, không ghi checksum subset như checksum toàn nguồn.
2. Chọn tiles theo vùng relevant xác định bởi geometry/ledger; khởi đầu tile 1.024² samples + halo tối thiểu một pixel cho bilinear. Đây là cấu hình benchmark đề xuất; kiểm tra bộ nhớ cả decoded arrays/masks/rationals, không chỉ compressed bytes.
3. Cache native data, mask và quality layers đồng lưới; source priority quyết định rõ tại overlap. Không tự average qua seam/NoData hoặc dịch vertical datum để giảm residual.
4. Sinh native-max hierarchy với child inclusion và halo/cross-tile patch evidence. Giữ separate physical envelope nếu có uncertainty bounds; average imagery/DEM overview chỉ phục vụ display nếu không có max-preservation proof.
5. Ledger lưu tile footprint/support, frame/datum/radius, native/effective resolution, count, mask, uncertainty type/value/source, input/output hashes, processing version, status/reason và chứng cứ exclusion. Derived window QA phải tái lập offline.
6. Với NAC, crop ROI trước; tạo valid mask theo label/quality evidence, reproject display vào DEM grid và đo checkpoints. Color/gamma/normal textures ghi là derived display, không radiance/shadow validation hay DEM mới.

## 4. Điều kiện chưa thể khép lại bằng phần mềm

Ngay cả khi đủ raster công khai, **physical hard bound, matched independent ground truth và mission accuracy budget vẫn có thể thiếu**. Khi đó có thể hoàn thành loader, G2 reports, statistical uncertainty và demo integration nhưng G3/G4 strict còn blocked. Phương án đúng là công bố phạm vi/confidence và giữ unknown, không nâng ceiling assumption hoặc số tests thành chứng nhận.
