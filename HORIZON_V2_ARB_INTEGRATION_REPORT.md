# Horizon V2 — Arb integration report

Date: 2026-11-13. Scope: opt-in prototype under `horizon_v2/`. **G1 remains INCOMPLETE.** No G2/G3 work; no changes to `lunar_model`, API v1, SRS, MCDA, binary64 engine or historical scientific artifacts. Strict remains UNKNOWN.

## Implemented path

The new entry point is `horizon_v2.arb_engine.horizon`. It integrates the adapter with geometry, grid-event isolation, closed-patch coverage, terrain interpolation and maximum-envelope subdivision. It does not silently replace `engine.horizon_interval`. The optional dependency is pinned in `horizon_v2/requirements-arb.txt`; testing used python-flint 0.9.0 on the previously verified CPython 3.13.3 Windows AMD64 environment.

| Module | Responsibility |
|---|---|
| `arb_adapter.py` | Exact rational conversion, Arb balls, outward rational endpoints, three-state interval order plus equality, acos domain guard, serialized precision contexts, escalation, budgets; ENU/arc/projection/EL; root isolation |
| `arb_engine.py` | Declared exact DEM grids, ordered source coverage, UV/bilinear enclosure, grid events and possible corners, feasible lower witnesses, adaptive global upper |
| `test_arb.py` | Independent 100-digit geometry oracle and adversarial numerical/topology/terrain tests |
| `benchmark_arb.py` | Ridge and 5/20/80 m seam benchmark; writes exact endpoints and metrics to `arb_benchmark_results.json` |

## Input and numerical contract

Scalar geometry and grid metadata accept integers, decimal/rational strings or `Fraction`. Float arguments are rejected. ENU uses Arb `sin_pi`/`cos_pi` on exact degree fractions; great-circle vectors and stereographic projection are computed entirely in Arb. No libm vector is wrapped as an exact ball.

`stored_binary()` is an explicit conversion for a stored IEEE raster value as a fixed model declaration. It does not recover its pre-rounding value or certify its provenance. The caller must not use it to relabel derived libm geometry. The new `DEM` takes exact pixel-center coordinates and signed pixel increments; its arrays must be declared explicitly. A missing value is `None`. There is no implicit converter from the old NumPy/CRS raster objects.

`bounds()` returns outward exact rational endpoints from Arb's dyadic endpoints. Float values occur only in timing/RAM configuration and benchmark display. Interval predicates never use float endpoints, epsilon tolerances, or nearest-rounded string displays.

`precision()` serializes adapter-owned FLINT context changes and restores precision even on exceptions. `escalate()` recomputes an attempt from the original exact inputs at 128/256/512 bit. Numeric/support failures can trigger a retry; unresolved topology records are returned explicitly rather than forced into a definite classification by higher precision. Foreign code changing FLINT precision concurrently is outside this lock's contract; deployment should use isolated workers.

## Root and contact handling

Each grid-line residual is `c + a*cos(t) + b*sin(t)` with Arb coefficients derived from exact geometry. Isolation uses interval exclusion and rational bisection over the entire query interval:

- Discard a box only when its residual enclosure excludes zero.
- A derivative excluding zero and strict opposite endpoint signs prove a unique simple root by monotonicity and IVT.
- A certified exact zero at an endpoint plus nonzero derivative records a zero-length simple event.
- An exact endpoint residual and derivative equal to zero, with second derivative excluding zero on the box, records a zero-length repeated-root event.
- Identically zero coefficients record a gridline-coincident event covering the full interval.
- Other small boxes containing possible zeros remain `unresolved_contact`; no existence/absence claim is inferred from their size.

Distinct root boxes are not merged by epsilon. Overlapping x/y events remain `corner_candidates`. These may represent a corner or closely spaced crossings; full corner taxonomy is still incomplete. This is the reason the ridge and seam runs below return `unresolved_topology` despite having valid finite-model numerical enclosures. General tangent contacts at non-rational locations can remain unresolved.

All event interval endpoints become cuts, but the original continuous distance interval is still fully partitioned, including event boxes and zero-length contact points as boundaries. Coincident events are retained separately. Resource exhaustion aborts to unresolved with the trivial 90° upper, rather than exposing a partial local U as a completed global bound.

## Terrain and coverage argument

The query arc is projected to an Arb x/y enclosure on each distance interval. For a pixel-center coordinate range `[c0,c1]`, every incident closed interpolation patch index is in `ceil(c0)-1 ... floor(c1)`, clipped to the actual grid. Row indices follow the same rule. This includes edges/corners and zero-length contacts. It can include extra patches; it never assumes an axis-aligned enclosure proves exact geometric intersection.

Each candidate's clipped UV intervals are evaluated through the bilinear formula entirely in Arb. All candidate height balls are unioned. Missing corners cause unresolved even if their candidate patch might later prove outside the exact arc. This conservative policy can reduce coverage, but does not hide a NoData contact.

Source priority follows geometric support. A source provably covering the entire query box stops fallback. A partially overlapping source contributes its values and the lower-priority source must prove coverage of the remainder. A missing value in any preferred candidate causes unresolved; it cannot be replaced by a coarser layer. At seams, both possible one-sided source ranges remain in the union. No layer is shifted or smoothed. If full support cannot be proved, the query is unresolved.

This gives the following finite-model enclosure argument, conditional on the installed Arb library's enclosure contract and exact input declarations:

1. Exact angle/radius inputs define the ideal spherical great-circle; Arb composition encloses its vectors and projected coordinates. Projection divides only when the denominator is proved positive.
2. Closed-patch enumeration contains every actual patch along that arc interval. UV/height ball operations and source unions therefore contain every possible selected model height.
3. Arb EL evaluation contains the true EL for every distance/height represented. An ambiguous observer origin, nonfinite value or unproven domain produces unresolved.
4. A point evaluation at a fixed feasible distance gives an interval containing that point's actual EL. Its **lower endpoint is a conservative witness for the maximum**, unlike the lower endpoint of a whole distance-interval range.
5. Rational subdivision partitions the full domain. Retained/pruned leaf uppers are never lost. Their maximum bounds the global maximum; acceptance additionally requires `U - L_witness <= tolerance`.

At d=0, a finite vertical-down target is enclosed (the flat terrain / 2 m AGL test gives -90°). If both atan2 components can be zero, the interval is subdivided or unresolved. Physical observer/ground consistency remains an explicit model input responsibility.

This argument establishes conservative **over-enclosure** for the declared finite bilinear model. It does not prove exact patch-set equality, complete topological classification, source physical uncertainty, global far-field coverage or physical accuracy. `bounded_finite_model`, where returned, is not a G1 or strict PASS.

## Test evidence

| Suite | Result |
|---|---:|
| New Arb suite (`unittest horizon_v2.test_arb`) | **11 PASS / 0 FAIL** |
| Existing Horizon V2 binary64 tests | **20 PASS / 0 FAIL** |
| Existing Backend regression suite | **175 PASS / 0 FAIL** |

New tests cover exact-input rejection/context restoration; precision retry; CPU/RAM/node budgets; near-pole ENU/great-circle/projection against an independent 100-digit mpmath vector oracle; projection singularity; simple/repeated/coincident roots; unresolved non-rational tangent; corner/shared vertex; priority-mask conflict; overlap/seam; near-observer and the 500 m ridge. No oracle witness exceeded U in this set. These finite tests are cross-checks, not a replacement for the inclusion argument above.

The tangent-only fixture uses the equatorial eastward arc `x=2R*cos(t), y=-2R*sin(t)`. The patch right of x=2R is touched only at t=0. The event is retained with zero length and repeated-root classification, its 500 m vertex is included in the terrain range, and a masked incident patch makes the contact unresolved even with a second source available. This is an analytic synthetic geometry fixture, not a lunar observation.

## Before/after and benchmark

Before figures are recorded in the earlier certification report; after figures are from the new exact-input model. Both use 1 m cells and a 500 m vertex at projected y=30 m, with a 40 m arc query and 2 m observer AGL.

| Property | Previous binary64 prototype | Arb prototype with root records |
|---|---|---|
| Numeric error mechanism | nextafter/heuristic pads; uncertified libm | Arb propagation from exact declarations |
| Root decision | scalar analytic roots and ambiguity gate | residual/derivative enclosures; unresolved boxes retained |
| Endpoint representation | float degrees | exact rational degrees |
| Ridge width | 0.01433372° | **0.01471416°** |
| Gate/status | unresolved numerical guarantee | unresolved topology |
| Physical/far-field proof | none | none |

Latest local benchmark at 128 bit:

| Case | Wall | CPU | RSS after query | Budget ticks | Events/corner candidates | Width |
|---|---:|---:|---:|---:|---:|---:|
| Ridge, enclosure without root classification | 0.0654 s | 0.0469 s | 26.04 MiB | 418 | 0/0 | 0.01827029° |
| Ridge, with root isolation | 0.2441 s | 0.2500 s | 26.13 MiB | 3,722 | 43/42 | 0.01471416° |
| 5/20/80 m ordered seam grids | 0.1744 s | 0.1719 s | 26.20 MiB | 1,752 | 15/12 | 0.01607238° |

All three cases return `unresolved_topology`. Ridge lower witness is approximately 86.5516216389°, upper with roots approximately 86.5663357973°. The independent 100-digit vertex reference lies between them. Exact fractions are stored in `horizon_v2/arb_benchmark_results.json`; floats in this table are display values.

RSS is current process memory after the run, not peak RAM or incremental engine allocation. Budget ticks count root boxes, patch evaluations and event comparisons, not just elevation samples. Timings include monitoring overhead and are machine-specific; they are not directly comparable to the old benchmark's elevation-evaluation count.

## Limits and G1 decisions

| Area | Evidence/status |
|---|---|
| Exact inputs and numerical composition | Implemented and tested for this declared model; no libm geometry reuse |
| ENU/arc/projection/elevation interval operations | Implemented with Arb; invalid/ambiguous domain remains unresolved |
| Simple/coincident and certain repeated endpoint roots | Implemented with explicit proof predicates |
| General repeated roots and corners | **INCOMPLETE**; root intervals/candidate pairs retained |
| Complete actual patch-intersection taxonomy | **INCOMPLETE**; safe rectangular over-enclosure within subdivided arc remains |
| Preferred-source NoData, seam unions | Implemented conservatively on exact synthetic grids; exact source seam taxonomy remains incomplete |
| CPU/RAM enforcement | Cooperative checks and precision/node caps implemented; hard native-call preemption/process memory limit **not implemented** |
| Full G1 | **INCOMPLETE** |

The CPU/RAM limits are checked at algorithm boundaries. A single native Arb operation or initial DEM construction cannot be interrupted by this adapter. Precision is capped before context entry, but hard resource enforcement requires a supervised worker process (for Windows, an appropriate process/Job Object limit). Root-corner pairing is quadratic and is charged to the node/CPU budget. The Windows memory monitor fails closed on unsupported platforms.

Additional work before G1 acceptance: complete exact contact topology and source-support partition proofs, isolate near-coincident roots without merging, prove exact grid registration/provenance, expand deterministic oracle coverage, harden process resource supervision, and independently review the finite-model enclosure argument. No real DEM loader/provenance conversion is claimed here.

## Reproduction and opt-in usage

```powershell
horizon_v2\numerical_study\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r horizon_v2\requirements-arb.txt
horizon_v2\numerical_study\.venv\Scripts\python.exe -m unittest horizon_v2.test_arb -v
horizon_v2\numerical_study\.venv\Scripts\python.exe -m horizon_v2.benchmark_arb
.venv\Scripts\python.exe -m pytest -q horizon_v2/test_engine.py -p no:cacheprovider --basetemp=horizon_v2/.pytest_tmp
.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=.pytest_tmp
```

Example (all geometry declared exactly):

```python
from horizon_v2.arb_engine import DEM, horizon
grid = DEM(((0, 0, 0), (0, 0, 0), (0, 0, 0)), '-10', '10', '10', '-10')
result = horizon([grid], lon='0', lat='-90', az='0', end='5')
# Check result.status and reason; never infer visibility from finite U alone.
```

The old prototype remains available separately. No result from this path is fed into Backend v1 or historic scientific outputs.
