# Horizon V2 Prototype — G1/G2 report

**Date:** 2026-11-13  
**Scope:** independent prototype under `horizon_v2/`. No changes to `lunar_model/`, v1 API, MCDA weights, SRS, or historical scientific outputs.

## Executive result

| Gate | Result | Basis |
|---|---|---|
| G1 — continuous geometry and conservative model envelope | **INCOMPLETE** | A new interval-enclosed arc-footprint upper bound and adversarial tests were added. Bounds are not formally certified under floating-point transcendental arithmetic, traversal over-encloses a projected rectangle rather than enumerating exact arc/patch intersections, and the adaptive run exhausted its budget on a synthetic ridge. |
| G2 — eight-site real DEM assessment | **INCOMPLETE** | The workspace contains only SITE04 fine/medium data and a polar 80 m subset up to 304 km. Seven site-specific fine/medium DEMs and a far-field coverage certificate are absent. No eight-site V2 score is claimed. |

Neither gate is PASS. Results are model-only over supplied bilinear pixel-center surfaces. They are not physical terrain upper bounds; strict stays unknown. No assumed 12 km ceiling is used.

## Implemented

- Added `_trig_interval`, outward-ULP interval arithmetic, and `_arc_xy_bounds` to enclose the full spherical great-circle arc interval in south-polar stereographic coordinates. The enclosure includes all continuous points along the interval, including extrema, but may include extra locations/cells.
- Added `_arc_patch_upper`, which takes the maximum height from every DEM patch in the closed projected enclosure and maximizes spherical elevation over the distance interval. The patch upper uses the four pixel-center corner heights; a bilinear function over a rectangle cannot exceed its corner extrema.
- Added `horizon_interval_exact_enclosure`, an independent finite-domain branch-and-bound entry point. Support loss, NoData, projection singularity, or budget exhaustion remains unresolved; it does not convert unknown to visible.
- Added tests for PROJ comparison, polar/azimuth geometry, continuous ridge coverage, a ridge between sparse distance samples, closed grid corner handling, NoData and raster edge behavior.
- Runtime V1 remains untouched.

## Important limitations discovered

1. **Not an exact continuous patch traversal.** The new approach traverses conservatively by enclosing each arc interval in an x/y rectangle and checking every patch in that rectangle. It does not produce the exact ordered list of patches intersected by the spherical arc, nor exact bilinear UV subsegments. It can over-include many patches and become too loose.
2. **Not a formal floating-point proof.** Arithmetic endpoints are expanded by one representable ULP, but Python `libm` `sin/cos/atan2/acos` are not evaluated with directed rounding or verified error bounds. Tests compare against independent oracles; this is controlled numerical evidence, not proof for all inputs.
3. **Adaptive prototype did not meet its envelope budget.** Synthetic 500 m narrow-ridge case with 1 m cells over 40 m: 20,000 evaluations, 3,339 unresolved intervals; observed returned model envelope width was 2.8131° (`-2.8631°` lower, `-0.0500°` upper). This wide gap is not an acceptable certification result. The reported maximum dense sampled oracle is bounded by the raw patch cap test, but the solver did not converge to the configured 0.02° tolerance.
4. **No physical error estimate.** Synthetic analytic geometry checks exercise numerical consistency only. They do not give DEM truth, sub-pixel terrain error, registration uncertainty, or a physical horizon MAE/RMSE. MAE/RMSE versus real lunar ground truth are **not available**.
5. **Near-observer singular geometry.** At distance zero, the horizontal denominator is zero for a colocated target; the implementation must define observer-ground support separately before any certification. This remains a G1 item.
6. **Multi-resolution seams are not represented as a multi-source surface.** Existing one-DEM fixture confirms source arrays are left unchanged, but there is no V2 source-priority/overlap traversal retaining both one-sided limits at 5/20/80 m seams. Seam certification remains unimplemented.
7. **NoData is conservatively unresolved.** Current interval rectangle can touch NoData outside the actual arc and cause a false unresolved result. This is safe in direction but reduces coverage.

## Projection cross-check

The inverse/forward stereographic coordinates were compared to an independently constructed PROJ transform (`+proj=longlat +R=1737400` to south-polar `+proj=stere`, `always_xy=True`) at `(42,-89.9)`, `(-130,-89.63)`, `(179.99,-89.9)` and the pole. Coordinate residual was below `1e-8 m` in these points. This verifies the selected convention on the tested points, not all CRS/frame provenance or every raster registration.

## Test evidence

| Test set | Result | Notes |
|---|---:|---|
| `horizon_v2/test_engine.py` | **12 PASS / 0 FAIL** | Synthetic and numerical checks only; not sufficient alone for G1. |
| Existing backend suite | **175 PASS / 0 FAIL** | Command below; one pytest cache permission warning, unrelated to test assertions. |
| Known analytic continuous-ridge cases | Upper bound contains sampled independent Cartesian oracle in fixture | Finite test instances, not exhaustive proof. |
| Underbound observations in tests | **0 observed** | This count applies only to tested fixtures/dense oracle samples, not all DEMs or all real sites. |
| Real-terrain ground truth MAE/RMSE | **Unavailable** | No independently surveyed horizon or complete truth surface in workspace. |

### Reproduction

From repository root in PowerShell:

```powershell
$env:PROJ_IGNORE_CELESTIAL_BODY = 'YES'
.venv\Scripts\python.exe -m pytest -q horizon_v2/test_engine.py -p no:cacheprovider --basetemp=horizon_v2/.pytest_tmp
.venv\Scripts\python.exe -m pytest -q --basetemp=.pytest_tmp
```

Recorded backend-suite runtime was 7.54 s (175 tests; total command wall time 8.96 s) on the current workspace machine. Peak RAM was not instrumented, so no RAM benchmark is reported. The narrow-ridge adaptive case used the configured 20,000 evaluation cap; that is an evaluation count, not a CPU/RAM performance certification.

## G2 data inventory and coverage

Raster inventory in the workspace:

| Raster | Grid | Footprint in south-polar projected metres | Relevance |
|---|---:|---|---|
| `data/raw/lola/Site04_final_adj_5mpp_surf.tif` | 5 m, 3200×3200 | x [-9,000, 7,000], y [-15,000, 1,000] | Fine local relief only for SITE04 footprint. CRS labels datum unknown. |
| `data/cache/wide_dem/LDEM_80S_subset_20m_45000extent.tif` | 20 m, 4500×4500 | x/y [-45,000, 45,000] | Regional subset only. |
| `data/cache/wide_dem/LDEM_80S_subset_80m_280000extent.tif` | 80 m, 7000×7000 | x/y [-280,000, 280,000] | Not full 285 km coverage in corners; data provenance/uncertainty metadata must be checked per source. |
| `data/cache/wide_dem/LDEM_80S_subset_80m_304000extent.tif` | 80 m, 7600×7600 | x/y [-304,000, 304,000] | Largest local subset, still finite and not a far-field proof. |

No complete 5 m/20 m/80 m sets for the other seven sites were found. The 304 km square footprint does not equal a certified lunar-domain upper envelope: it is a finite DEM subset, its corners and NoData must be audited, and terrain beyond remains unconstrained. Existing 80 m cells also cannot establish sub-cell physical maxima without a product-specific error/uncertainty model.

### DEM/data needed before G2

- The same documented 5 m, 20 m and regional layers for all 8 sites, with complete masks, native resolution, scale/offset, horizontal frame/datum, vertical datum, registration, checksums and source/version provenance.
- A continuous coverage mosaic (not merely a radius choice) across every possible blocking great-circle corridor from each observer, including polar/antimeridian handling, with explicit NoData accounting.
- For finite modeled domains, per-cell elevation uncertainty/error metadata and a justified max-pyramid or other one-sided upper envelope that includes product error and registration error.
- To close *far-field* coverage, authoritative global Moon terrain coverage or a separately validated global elevation envelope with provenance, vertical datum and uncertainty. A DEM to 304 km or an assumed height ceiling cannot prove the remainder harmless.
- Seam overlap sufficient to retain both one-sided source limits; no blending or height adjustment unless specified by the product/model definition.

## V1 versus V2 (current evidence)

| Property | V1 runtime (`lunar_model`) | V2 prototype now | Assessment |
|---|---|---|---|
| Geometry | Discrete azimuth/range samples on spherical geodesic | Spherical arc interval plus projected interval enclosure | V2 covers between-distance locations in the model enclosure, but only sampled site/azimuth API; not full continuous azimuth-sector engine. |
| Terrain surface | Nested source sampling and bilinear interpolation | Single `BilinearDEM` bilinear pixel-center surface | V2 does not yet handle multi-resolution source selection/seams. |
| Peak handling | Can miss peaks between samples | Patch-corner cap bounds all bilinear values in enclosed patches | Conservative for enclosed cells; over-inclusion may make bound too loose. |
| Unknown / NoData | Existing runtime strict gates keep unknown | V2 returns 90°/unresolved when support is incomplete | No unknown-to-visible fallback. |
| Far field | Strict intentionally blocked absent accepted envelope | Finite-domain model-only only | Neither proves physical far-field coverage. |
| Validation | Existing historic regressions | 12 prototype tests; 175 repository tests pass | Test results are not a gate certification. |

## Gate closure criteria

### G1 — remains INCOMPLETE

Required before a PASS proposal:

- Implement and independently validate exact continuous great-circle intersection with stereographic grid/support edges and bilinear patch boundaries, including tangent and corner contacts.
- Replace unverified libm endpoints with directed-rounding interval arithmetic or analytically established, documented error bounds; include conditioning at the pole and near observer.
- Correctly define and prove lower/upper bounds for each clipped bilinear subpatch and all spherical elevation extrema.
- Implement ordered multi-source traversal at 5/20/80 m seams, preserving both one-sided limits without smoothing.
- Establish adaptive convergence invariant and expose per-leaf bounds; provide deterministic adversarial tests with analytic ridge extrema, between-ray and between-distance peaks, NoData, edges, seam and polar cases. No underbounds; finite tolerances and failure states explicit.
- Benchmark width, evaluations, CPU and peak RAM on representative real raster clips.

### G2 — remains INCOMPLETE

Only begin acceptance assessment after G1 closure. Run all 8 sites using the same declared DEM stack and horizons, report each site’s covered/unresolved path intervals and provenance, compare against an independent high-precision/reference implementation, report model-envelope widths and runtime/RAM. Since a complete physical truth horizon is unavailable, report model-vs-oracle numerical error separately from physical terrain uncertainty. Strict remains unknown until the global far-field evidence satisfies SRS criteria.

No source files in `lunar_model/` were changed. No historic scientific artifacts or MCDA values were changed.
