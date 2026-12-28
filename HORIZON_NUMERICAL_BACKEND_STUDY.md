# Nghiên cứu numerical backend cho Horizon V2 G1

Ngày 2026-11-13. Phạm vi: nghiên cứu và PoC độc lập. Không sửa `horizon_v2/engine.py`, Backend V1, API, SRS, MCDA hoặc artifact khoa học. G2/G3 không được thực hiện. **G1 vẫn INCOMPLETE; strict vẫn UNKNOWN.**

## Khuyến nghị

Chọn **Arb qua python-flint** làm numerical backend thử nghiệm tiếp theo, bắt đầu ở 128 bit và tăng precision khi cần. Ball arithmetic theo dõi cả sai số đầu vào và sai số làm tròn; không cần tự điều khiển rounding mode của CPU. Điều này giảm số quy tắc interval mà dự án phải tự chứng minh. FLINT mô tả việc tự cộng các sai số vào radius để tạo enclosure khi toàn bộ biểu thức dùng hàm Arb. [FLINT Arb](https://flintlib.org/doc/arb/index.html).

Giữ **MPFR/gmpy2** làm backend đối chiếu và phương án dự phòng. Nó có các phép tính correctly rounded với rounding mode rõ ràng, nhưng một phép tính điểm có directed rounding chưa phải interval evaluator trên cả một miền. Dự án vẫn phải xây range reduction, extrema, branch cut và endpoint propagation đúng. [MPFR manual](https://www.mpfr.org/mpfr-current/mpfr.html), [gmpy2 contexts](https://gmpy2.readthedocs.io/en/latest/contexts.html).

Đây là lựa chọn dựa trên tài liệu và cài đặt/PoC thực tế trên máy hiện tại; không phải benchmark đầy đủ giữa các thư viện.

## 1. Môi trường đã kiểm tra

| Thành phần | Quan sát thực tế |
|---|---|
| Hệ điều hành | Windows 11, build 26200, AMD64 |
| Python dự án | CPython 3.13.3, MSC v.1943, 64 bit |
| Thư viện ban đầu | numpy 2.5.4, rasterio 1.5.2, pyproj 3.8.0, pytest 9.2.0; không có Arb/MPFR Python bindings |
| Môi trường nghiên cứu | `horizon_v2/numerical_study/.venv`, tách khỏi `.venv` của Backend |
| Cài bằng wheel thành công | python-flint 0.9.0, gmpy2 2.3.2, mpmath 1.4.1 |
| MPFR trong gmpy2 | 4.2.2 |
| Wheel thử thành công | `python_flint-0.9.0-cp313-cp313-win_amd64.whl`, `gmpy2-2.3.2-cp313-cp313-win_amd64.whl` |

Không cần compiler để cài hai wheel trên. Không thử build MPFI hoặc Boost C++ trên máy này, nên không khẳng định toolchain của chúng đã hoạt động. Wheel compatibility chỉ được đo cho CPython 3.13 AMD64 hiện tại, không suy ra mọi phiên bản Windows/Python. python-flint có hướng dẫn cài/build chính thức. [Installation](https://python-flint.readthedocs.io/en/stable/install.html).

## 2. So sánh lựa chọn

| Lựa chọn | Cơ sở bảo đảm | sin/cos/acos/atan2 | Python/Windows | Root, projection, elevation | Chi phí và tái lập |
|---|---|---|---|---|---|
| **Arb/FLINT, python-flint** | Enclosure dạng midpoint ± radius với propagated rounding error | Có đủ API ball; branch cut có thể cho enclosure rất rộng hoặc không hữu ích | Wheel CP313 AMD64 đã cài và chạy | Có thể giữ toàn bộ biểu thức trong Arb; root isolation/topology phải viết riêng | Ít glue Python; precision có thể tăng; cần pin wheel và cô lập precision context |
| **MPFR, gmpy2** | Correct rounding từng scalar operation theo mode | Có đủ các hàm; RoundDown/RoundUp | Wheel đã cài; MPFR 4.2.2 | Cần tự viết interval layer; sin/cos phải gồm extrema; atan2 cần branch logic; không chỉ lấy hai endpoints | Độ phức tạp trung bình/cao; phù hợp đối chiếu; chưa đo tốc độ interval layer |
| **MPFI trên MPFR** | Interval arithmetic arbitrary precision dựa trên MPFR | Có nhiều elementary functions; API/semantics atan2 của bản định build chưa được xác minh trong nghiên cứu này | Chưa xác nhận wheel/native binding CP313 Windows phù hợp; cần đánh giá C binding hoặc build riêng | Phép chiếu và elevation có thể ghép từ interval primitives; root isolation vẫn cần thuật toán riêng | Thêm native build/binding và dependency distribution; chưa benchmark |
| **Boost.Interval** | Phụ thuộc rounding policy, compiler, base type và transcendental implementation | Có policy cho sin/cos/acos; không giả định atan2 hoặc `std::libm` mặc định đã được chứng nhận | Cần extension C++/binding và toolchain Windows | Nếu dựa trên MPFR policy có thể xây evaluator; vẫn cần branch/domain logic và root proof | Khó audit compiler/optimization/FENV hơn cho dự án Python; chưa benchmark |

MPFI là thư viện interval C dựa trên MPFR, được giới thiệu từ website MPFR; nguồn hiện tại cần kiểm tra/build trước khi cam kết API. [MPFR extensions](https://mpfr.org/), [MPFI source](https://gitlab.inria.fr/mpfi/mpfi).

Boost có rounding policy và ví dụ dùng MPFR cho transcendental functions. Vì vậy cấu hình mặc định với `double`/libm không tự loại bỏ rủi ro đang có trong Horizon. [Boost rounding](https://www.boost.org/doc/libs/latest/libs/numeric/interval/doc/rounding.htm), [Boost MPFR example](https://www.boost.org/doc/libs/1_69_0/libs/numeric/interval/doc/examples.htm).

### Đánh giá theo phép tính Horizon

- **Gridline roots:** đối với `c+a cos(t)+b sin(t)=0`, Arb có thể bao residual và derivative. Dùng interval Newton khi derivative tách khỏi 0; chia miền và lưu root enclosure. Repeated roots/tangent phải kiểm tra riêng bằng residual/derivative, exact identities hoặc symbolic/rational structure. Độ chính xác cao đơn thuần không chứng minh số nghiệm. MPFR cần tự xây tất cả interval operations tương ứng; Boost/MPFI không tự giải topology.
- **Projection:** tính `2R*q_y/(1-q_z)` và `2R*q_x/(1-q_z)` hoàn toàn bằng ball. Chỉ chia khi denominator được chứng minh tách khỏi 0. Nếu không, tăng precision/chia miền rồi unresolved khi hết budget. Không có ngưỡng padding cố định thay cho kiểm tra containment.
- **Elevation:** tính vertical/horizontal components bằng interval, rồi `atan2`. Cần định nghĩa miền near-observer và branch cut. FLINT có `arb_atan2`; nếu ball cắt branch cut có thể bao cả `[-pi,pi]`, nghĩa là không đủ chặt để nghiệm thu. [FLINT atan2](https://flintlib.org/doc/arb.html).
- **acos:** chỉ đánh giá khi input được chứng minh trong miền; nếu ball gần ±1 làm kết quả quá rộng, tăng precision/chia miền. Không clamp input bằng binary64.
- **Index/cell selection:** không chuyển midpoint sang float rồi `floor` để quyết định topology. So sánh ball với gridline exact; nếu không phân định được phải giữ cả khả năng hoặc unresolved.

## 3. PoC độc lập

Code: `horizon_v2/numerical_study/poc.py`. Dependencies pin trong `requirements.txt`; kết quả máy đọc được ở `results.json`. Không import engine, DEMStack hoặc lunar_model.

PoC bao toàn miền hộp `d in [d0,d1]`, `z in [z0,z1]` bằng:

```text
theta = d/R
vertical = (R+z)*cos(theta) - (R+ground+AGL)
horizontal = (R+z)*sin(theta)
EL = atan2(vertical,horizontal)*180/pi
```

Đầu vào decimal được chuyển thành rational exact trước khi tạo ball. Mọi arithmetic/trig/constant sau đó nằm trong Arb. Chỉ trả enclosure nếu các bán kính dương, `0 < theta < pi`, horizontal được chứng minh dương và kết quả finite; còn lại trả `None` (unresolved). Origin d=0 được chủ động từ chối trong PoC, chưa áp đặt một near-observer convention vào engine.

**Cơ sở upper bound:** theo tính bao hàm của ball operations, interval kết quả chứa mọi EL trong hộp đầu vào; endpoint `upper()` do Arb làm tròn hướng lên vì vậy bao supremum của hộp, dù có thể lỏng do dependency. Đây là range enclosure, không phải thuật toán tìm maximum tối ưu hay physical terrain bound. `lower()` là lower endpoint của range, không phải lower witness cho maximum horizon.

Endpoints được xuất dưới dạng exact dyadic `(mantissa, exponent)` lấy bằng `man_exp()`. Chuỗi hiển thị và float width chỉ để đọc; không dùng làm chứng cứ hoặc quyết định topology. API mô tả `lower()`/`upper()` với outward rounding. [python-flint arb API](https://python-flint.readthedocs.io/en/stable/arb.html).

Oracle độc lập dùng mpmath 120 chữ số với vector Cartesian ở cực Nam, không dùng Arb/MPFR cho phép tính tham chiếu và không gọi hàm hình học engine. Oracle số chính xác cao là cross-check; bảo đảm enclosure đến từ contract của thư viện và composition, không đến từ số lượng witness.

## 4. Kết quả kiểm thử và benchmark

**4 tests PASS, 0 FAIL, 0 ERROR**, bao gồm 45 oracle witnesses trên 5 hộp: ridge, flat terrain, near-observer ở 10^-12 m, far field hữu hạn 280–285 km và gần antipode. **0 witness vượt U hoặc nằm dưới lower endpoint.** Tests còn kiểm tra origin/domain rejection, precision context restoration và exact endpoint export.

Near-antipode của elevation không phải test stereographic singularity: PoC chưa tính phép chiếu. Không tuyên bố root finding, pole frame, tangent hay coverage đã được kiểm chứng từ test này.

Benchmark mỗi hàng gồm 1.000 lần tạo input rational và đánh giá point enclosure tại d=30 m, z=500 m, AGL=2 m. Không có DEM I/O/traversal. Số đo ngắn có nhiễu; không thể kết luận thứ tự tốc độ theo precision từ một run.

| Precision | Wall / 1.000 calls | CPU / 1.000 calls | Width enclosure point (độ) |
|---:|---:|---:|---:|
| 80 bit | 0,03081 s | 0,03125 s | 4,4893e-20 |
| 128 bit | 0,03674 s | 0,03125 s | 1,5949e-34 |
| 256 bit | 0,03433 s | 0,03125 s | 4,6870e-73 |

Giá trị trung tâm xấp xỉ 86,551621641497°. Không đo RAM riêng của PoC; benchmark không chứng minh hiệu năng whole-engine. MPFI/Boost và MPFR interval evaluator chưa benchmark, nên không có tuyên bố Arb nhanh nhất.

## 5. Tái lập

```powershell
.venv\Scripts\python.exe -m venv horizon_v2\numerical_study\.venv
horizon_v2\numerical_study\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r horizon_v2\numerical_study\requirements.txt
horizon_v2\numerical_study\.venv\Scripts\python.exe horizon_v2\numerical_study\poc.py
```

Run cuối tạo `results.json` chứa environment, version, test counts, exact endpoints và timing. Pin version hiện tại chưa thay thế wheel hash/build provenance: trước integration cần archive wheel, hash SHA256, FLINT build version và platform matrix. Không lấy endpoint từ một decimal display bị làm tròn. Context precision phải được quản lý ở ranh giới worker; không giả định việc thay global precision an toàn khi chạy nhiều thread.

## 6. Kế hoạch tích hợp đề xuất

1. Tạo numerical adapter tách biệt: exact input conversion, `Ball`, outward endpoints, comparisons ba trạng thái, domain/finite checks, precision escalation với budget. Giữ runtime hiện tại cho đến khi adapter review xong.
2. Chuyển ENU, great-circle vectors, pi và stereographic projection từ đầu vào exact vào adapter; không bọc các kết quả libm đã làm tròn như thể chúng exact. Affine raster coefficients và DEM heights phải có cách biểu diễn/provenance rõ ràng.
3. Thay analytic scalar roots bằng certified interval isolation, lưu root intervals và unresolved intervals. Phân biệt simple, repeated, corner và coincident events. Không gộp root chỉ vì khoảng cách nhỏ.
4. Chuyển clipped UV/bilinear bounds và EL extrema sang ball; giữ lower witness riêng. Test subdivision vừa bảo toàn global U vừa thu hẹp gap.
5. Chứng minh source-support partition/mask policy và zero-length contacts; kiểm tra seam theo hai giới hạn một phía. Gắn exact gridline predicates với root intervals.
6. Đối chiếu deterministic adversarial corpus bằng mpmath/MPFR precision cao; kiểm tra inclusion, invariant, resource exhaustion, serialization và Windows CI. Benchmark clip và cả cây traversal trước đề xuất runtime switch.

## 7. Giới hạn và điều kiện G1 còn thiếu

- PoC mới chứng minh composition của một biểu thức elevation trên miền đã kiểm tra; chưa thay heuristic nào trong engine.
- Arb cung cấp arithmetic enclosure, không tự chứng minh traversal đầy đủ, số nghiệm hoặc coverage. Tangent roots có thể bất định ở mọi precision nếu input uncertainty thực sự phủ nhiều topology.
- Cần bằng chứng toàn chuỗi từ input/datum đến ENU, projection, roots, UV, source masks và EL. Bọc một float không khôi phục giá trị trước khi float bị làm tròn.
- Cần policy zero-distance/observer-ground consistency; exact coincident identities; isolated tangent/corner events; NoData/shared-vertex và overlap mask completeness.
- Cần giới hạn precision/time/memory và status unresolved có reason; không dùng default radius/height ceiling để vượt gate.
- Ball dependency có thể làm envelope rộng; subdivision và precision escalation giải quyết các nguyên nhân khác nhau. Tăng precision không loại uncertainty DEM hoặc thiếu terrain coverage.

**Kết luận:** Arb/python-flint khả thi trên môi trường Windows hiện tại và là lựa chọn ưu tiên cho bước triển khai numerical adapter. PoC thành công không làm G1 PASS, không xác nhận physical accuracy và không thay strict UNKNOWN.
