# Horizon V2 — G1 final implementation report

**Date:** 2026-11-13  
**Scope:** G1 prototype only. Changes are confined to `horizon_v2/` and this report. No G2/G3 work was performed. `lunar_model/`, API v1, MCDA, SRS, historical science artifacts, and strict status were not changed.

## Gate conclusion

**G1: INCOMPLETE.** The prototype now uses analytic grid-line crossing cuts for a spherical great-circle under south-polar stereographic projection, cell-local bilinear bounds, an adaptive interval queue, and an ordered multi-resolution DEM stack. The prior 2.8131° ridge gap is closed for the specified synthetic case. However, this is not yet a formal conservative certificate: transcendental/root computations still rely on platform `libm` plus heuristic floating-point padding, isolated tangent contacts are not independently enumerated as zero-dimensional patch events, and interval coordinates of the arc inside a selected patch are still enclosed by a small rectangle. Those gaps prevent a G1 PASS claim.

No G2/G3 evaluation or real-site certification was attempted. Nothing in this report changes the project's strict result from UNKNOWN.

## Changes made

### Continuous traversal and patch bounds

- `horizon_v2/engine.py::_arc_patch_intervals` solves each projected pixel-center grid-line equation in closed form. For a vertical line `x=X`, the crossing equation is `2R q_y + X q_z - X = 0`; horizontal lines use `2R q_x + Y q_z - Y = 0`, where `q(t)=up*cos(t)+tangent*sin(t)`. This partitions the full arc by grid crossings without stepping along distance or azimuth.
- Crossings are sorted/deduplicated and padded by a small angular guard. An arc coincident with a gridline considers both incident strips. Exact support ends and NoData stay unresolved when the path lacks a valid patch.
- `horizon_v2/engine.py::_arc_patch_upper_exact` selects the open-segment patch and bounds its clipped bilinear UV rectangle. A bilinear function's extrema on a rectangle are at its corners; the elevation upper checks angular endpoints/critical angles and both radial-height endpoints.
- `_elevation_upper` now accounts for non-monotonicity in target radius: for fixed angle its maximum is at one of the radius interval endpoints, and each endpoint checks the possible angular stationary point.
- `horizon_interval` retains its signature and delegates to the traversal implementation. The former rectangular-cap bound remains available as a legacy helper for old tests, but is no longer on this entry point's execution path.
- Added `DEMStack` and `horizon_stack_interval`. Source priority is explicit (first valid source); source values are not blended, shifted, or smoothed. The union of each source's grid/support cuts splits traversal; adjacent intervals retain the source-specific one-sided seam limits.
- `BilinearDEM.locate` accepts the closed maximum-pixel-center edge by evaluating the last incident patch at `u`/`v=1`.
- AZ 360° is normalized to 0° by the new single- and multi-source entry points. Observer distance zero is evaluated by the model's `atan2` limit; DEM/observer height consistency remains caller-provided and is not inferred.

### Bound and numerical guarantees

Within an open segment whose source patch is valid, the corner extrema of the interval UV rectangle upper-bound every bilinear terrain value along the arc. The spherical EL upper then includes all distance-angle extrema for the height interval. The implementation uses outward `nextafter` in interval arithmetic and a 64-epsilon guard for root cuts/index comparisons.

**This is a numerical enclosure argument, not a machine-verified proof.** `math.sin/cos/acos/atan2`, root finding, and raster-coordinate transforms are not executed with directed-rounding interval transcendental functions. The guards are not a documented worst-case error bound for every supported platform/input. A production-quality G1 proof still needs a vetted directed-rounding interval library or rigorous per-operation error bounds, including tangent roots and degenerate gridline coincidence. Therefore the bound evidence below is finite and adversarial, not exhaustive proof.

The bounds are model bounds for the supplied bilinear raster interpolation. They do not bound physical sub-pixel terrain, product vertical uncertainty, registration error, or terrain outside DEM support.

## Tests and evidence

| Test set | Result |
|---|---:|
| `horizon_v2/test_engine.py` | **16 PASS / 0 FAIL** |
| Full repository regression suite | **175 PASS / 0 FAIL** |
| Regression warning | One pytest cache permission warning; assertions passed. |
| Underbounds observed in test fixtures | **0** |

New/expanded adversarial coverage includes:

- Narrow 500 m ridge represented on a 1 m raster and intersected by the radial arc between ordinary sparse samples.
- Independent Cartesian value at the ridge vertex, checked inside the returned envelope.
- Refinement monotonicity: the tighter requested tolerance does not widen the returned envelope; a three-evaluation budget stays unresolved.
- Great-circle contact at a raster-center gridline/corner configuration, azimuth 0° and 360° equivalence, and south-pole traversal.
- NoData and raster-edge behavior remain unresolved.
- 5 m/20 m/80 m-style ordered source stack fixture: a 100 m coarse-side step remains visible in the envelope; sources are not altered.
- PROJ projection comparison and independent Cartesian geometry checks.

These tests do not establish all-input conservatism. A random or finite fixture with zero underbounds is not proof of the bound implementation.

### Required 500 m ridge case

Fixture: 1 m cells, 500 m peak at the 30 m ray vertex, 40 m radial interval, 2 m observer AGL, tolerance 0.02°.

| Measure | Result |
|---|---:|
| Lower witness `L_model` | 86.55162164° |
| Upper `U_model` | 86.56595536° |
| Envelope width | **0.01433372°** |
| Evaluations | **378** |
| Unresolved intervals | **0** |
| Status | `bounded_model` |
| Independent Cartesian vertex oracle | 86.55162164°, inside envelope |

The former prototype result had a 2.8131° gap after 20,000 evaluations. This specified ridge fixture now meets the 0.02° model-envelope tolerance; that result is not generalized to arbitrary terrain or source seams.

## Adaptive convergence

Branch-and-bound stores upper bounds for every accepted/pruned leaf. It returns `bounded_model` only when all leaves have valid support and the global maximum leaf upper is within tolerance of a feasible sample lower. If a leaf reaches the configured minimum interval or evaluation budget without satisfying this condition, status is unresolved. Missing support is never turned into visible.

On the narrow-ridge fixture, tolerance 0.02° converged to width 0.01434° in 378 evaluations. A stricter 0.01° test also converged and had no wider envelope. With a three-evaluation cap and a 0.0001° target, the result remained unresolved. This verifies intended behavior on the fixture, not all DEM landscapes.

## CPU and RAM benchmark

Synthetic Gaussian ridge centered on the tested arc; single-source square clips at 1 m. Timings are local Windows `perf_counter` wall time and `process_time`; peak working set is process-level and includes Python/import overhead. Reproduction details are below.

| Clip | Wall time | Process CPU | Peak working set | Evaluations | Envelope width | Status |
|---:|---:|---:|---:|---:|---:|---|
| 128×128 | 0.0433 s | 0.0469 s | 46.43 MiB | 381 | 0.017829° | bounded_model |
| 256×256 | 0.0652 s | 0.0625 s | 48.30 MiB | 381 | 0.017829° | bounded_model |
| 512×512 | 0.1115 s | 0.1094 s | 55.83 MiB | 381 | 0.017829° | bounded_model |
| 1/4/16 m three-source clips | 0.0722 s | 0.0781 s | 55.83 MiB | 858 | <0.000001° | bounded_model |

These are small synthetic clips, not full lunar raster benchmarks. Memory includes whole in-memory arrays; production-scale I/O and patch caches have not been measured.

## Remaining G1 blockers

1. Replace heuristic libm/root padding with a rigorous directed-rounding interval implementation or a documented, validated worst-case error budget. Include exact treatment of repeated/tangent roots, nearly coincident roots, near-pole conditioning and stereographic singularity.
2. Enumerate isolated tangent/corner contacts as explicit closed-patch events, rather than relying on the adjacent open intervals and shared raster-node continuity. Add a fixture where a tangent-only contact is the unique maximizer and a tangent touches a NoData/support boundary.
3. Bound projected UV coordinates with directed arithmetic. The current per-segment UV rectangle is tighter than the former whole-ray rectangle but can still over-include cells along a diagonal segment; exact arc/patch clipping or a certified interval UV parameterization is needed for exact support classification.
4. Define and test policy for NoData at a shared vertex and for overlapping sources with inconsistent masks. Current stack chooses the first valid bilinear sample at the interval midpoint; it does not attach provenance/uncertainty objects to each source.
5. Add systematic deterministic property tests over all grid crossing orientations, near-tangent perturbations, extreme relief and distances approaching the stereographic singularity. Keep an independent oracle and fail on any underbound.
6. The synthetic benchmark does not establish DEM measurement uncertainty or physical horizon accuracy; no real-terrain MAE/RMSE is available.

## Reproduction commands

```powershell
$env:PROJ_IGNORE_CELESTIAL_BODY = 'YES'
.venv\Scripts\python.exe -m pytest -q horizon_v2/test_engine.py -p no:cacheprovider --basetemp=horizon_v2/.pytest_tmp
.venv\Scripts\python.exe -m pytest -q --basetemp=.pytest_tmp
```

Benchmark snippet (run from repository root):

```powershell
.venv\Scripts\python.exe horizon_v2\benchmark_g1.py
```

This script prints CSV rows with wall time, process CPU, peak working set, evaluations, envelope width and status.

## Final status

**G1: INCOMPLETE.** The high-cost cause (rectangular whole-arc over-enclosure) was materially reduced by analytic grid crossing traversal, and the specified ridge case now converges. A rigorous floating-point enclosure and explicit isolated tangent-contact semantics remain necessary before G1 can pass. G2/G3 remain out of scope and were not attempted.
