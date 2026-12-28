# Horizon V2 G1 Numerical and Topology Certification

**Date:** 2026-11-13  
**Scope:** Numerical/topological/coverage safeguards in `horizon_v2/` only. No G2/G3 work. `lunar_model/`, API v1, SRS, MCDA, historical science artifacts and strict status were not changed.

## Gate result

**G1: INCOMPLETE.** The engine now fails closed on numerically ambiguous tangencies, near-singular stereographic paths, incomplete support and preferred-source NoData. It has analytic grid-line roots, explicit gridline-coincident handling, multi-source support partitioning and deterministic upper-bound tests. However, a complete directed-rounding implementation for all transcendental and coordinate operations is not present. Consequently, geometrically converged intervals return `unresolved_numerical_guarantee`; the implementation does not claim a certified bound. The requirements do not permit promoting finite test evidence into a proof.

Strict remains UNKNOWN. This report makes no physical-accuracy or global terrain-coverage claim.

## A. Numerical certification

### Work performed

- Added `TopologyUncertain` fail-safe. Root equations with a repeated/near-repeated root inside the query are unresolved instead of choosing zero or two roots from a rounded discriminant.
- A root ambiguity outside the queried arc does not block an otherwise classifiable segment. A gridline-coincident equation is treated separately and both incident strips are considered.
- `horizon_interval_exact_enclosure` and `horizon_stack_interval` return `unresolved_topology_or_numeric_condition` when a possible path approaches the stereographic singularity (`1-q_z <= 1e-12`) or an in-domain tangent cannot be safely classified.
- A geometrically tight envelope now returns `unresolved_numerical_guarantee`, never `bounded_model`, because Python/libm `sin`, `cos`, `acos`, `atan2` and the projection/root calculations do not provide directed rounding or a validated worst-case bound here.
- Added an independent 80-digit `Decimal` oracle for the 500 m ridge vertex using Cartesian up/horizontal components and Taylor series; it does not call engine projection, elevation or interpolation helpers. PROJ remains an independent CRS convention check.

### Evidence and limits

The ridge vertex oracle lies inside the returned numeric envelope. Across the deterministic dense-oracle and analytic fixtures, **zero witnesses exceeded the computed upper value**. This only checks those fixtures. Because the transcendental interval endpoints are not rigorously outward-rounded, the result is evidence, not an all-input numerical certificate.

Near-singularity and in-domain near-tangent tests produce unresolved outputs. Exact mathematical tangent inputs cannot be distinguished from sufficiently close simple-root pairs using the present binary64/libm path, so they also fail closed. More precise arithmetic may resolve them in a later G1 iteration.

## B. Topological certification

### Implemented policy

- Pixel-center vertical/horizontal grid crossings are roots of linear trigonometric equations along `q(t)=up*cos(t)+tangent*sin(t)`. The stereographic line equations are solved without range stepping.
- Root cuts are expanded by a small guard and are no longer merged merely because they are within a few ULPs. This avoids discarding a narrow interval between nearly coincident x/y crossing events.
- An arc coincident with a raster gridline considers both neighboring patch strips. A line crossing a grid corner generates nearby cuts from both equations.
- At a support seam, each open interval uses its own source patch and bound; adjacent source limits are retained independently. No height blend, shift, or smoothing is applied.
- DEMStack priority is first source whose geometric interpolation support contains the point. If that preferred source is NoData/masked inside its support, the result is unknown; it does **not** fall through to a coarser source. Falling back is allowed only when the preferred source is outside its declared support.
- The outermost pixel-center support edge is closed and uses its incident final patch. Outside support remains unresolved.

### Contact tests and remaining topology limits

Tests cover gridline-coincident polar arcs, corner cuts, an elevated vertex at the contact, near-tangent/repeated roots, NoData in a preferred source, and a discontinuous 5 m/20 m-style seam fixture. The tangent root unit test verifies the solver rejects an ambiguous repeated root rather than skipping it.

Isolated tangent-only contacts are **not certified as fully enumerated closed-patch events**. Since ambiguous roots fail closed, the engine does not issue a certified upper bound for those paths. A future PASS requires explicit zero-length contact records listing each incident patch, with dedicated tangent-only maximum, tangent-to-NoData, and tangent-at-seam end-to-end fixtures. Shared-vertex NoData behavior is deliberately unknown if the preferred source mask makes interpolation invalid.

## C. Coverage and DEMStack

- The single-source traversal partitions the arc using that source's grid/support cuts. The multi-source traversal takes the union of cuts, then selects the first valid source on each open segment.
- Overlapping source masks follow the priority policy above. A mask conflict inside the preferred source is unresolved, not silently substituted. No source provenance/uncertainty catalog is yet attached to `BilinearDEM`, so this certifies only geometric model coverage of the supplied arrays, not source data quality.
- Every sampled open-segment patch must be finite and inside interpolation support. Any unresolved leaf remains in the returned upper envelope or causes status unresolved; it cannot become visible.
- The segment UV enclosure is still interval-coordinate based and can over-include in some diagonal/near-contact configurations. It is safer in status (can remain unresolved) but exact patch-set equality is not proven for every topology.

## Tests and regression

| Suite | Result |
|---|---:|
| `horizon_v2/test_engine.py` | **20 PASS / 0 FAIL** |
| Full existing repository suite | **175 PASS / 0 FAIL** |
| Computed upper-bound violations by deterministic oracle witnesses | **0 observed** |
| Strict / physical certification | **Not assessed; remains UNKNOWN** |

Full-suite run emits one pytest cache permission warning for `.pytest_cache`; test assertions pass.

### Main ridge fixture

500 m isolated bilinear vertex on 1 m cells, at approximately 30 m along the polar ray; 40 m query, 2 m observer AGL, requested geometric tolerance 0.02°:

| Quantity | Value |
|---|---:|
| `L_model` | 86.55162164° |
| `U_model` | 86.56595536° |
| Width | 0.01433372° |
| Evaluations | 378 |
| Independent Decimal/Cartesian witness | 86.55162164°, within `[L_model,U_model]` |
| Returned status | `unresolved_numerical_guarantee` |

The envelope meets the geometric tolerance for this fixture, but numerical certification is unavailable, so the status is unresolved by design.

### CPU and RAM (synthetic clips)

Re-run using `horizon_v2/benchmark_g1.py`. Peak working set includes Python and imported libraries. Times are machine-specific.

| Input | Wall | Process CPU | Peak working set | Evaluations | Width | Status |
|---|---:|---:|---:|---:|---:|---|
| 128×128, 1 m ridge clip | 0.04435 s | 0.04688 s | 46.65 MiB | 381 | 0.01782874° | unresolved numerical guarantee |
| 256×256, 1 m ridge clip | 0.06724 s | 0.07812 s | 48.78 MiB | 381 | 0.01782874° | unresolved numerical guarantee |
| 512×512, 1 m ridge clip | 0.11265 s | 0.12500 s | 56.29 MiB | 381 | 0.01782874° | unresolved numerical guarantee |
| Three-source 1/4/16 m clips | 0.07367 s | 0.06250 s | 56.29 MiB | 858 | <0.000001° | unresolved numerical guarantee |

These are small synthetic clips. Full source I/O, large DEM RAM behavior and real-terrain accuracy were not assessed.

## Reproduction

From the repository root in PowerShell:

```powershell
$env:PROJ_IGNORE_CELESTIAL_BODY = 'YES'
.venv\Scripts\python.exe -m pytest -q horizon_v2/test_engine.py -p no:cacheprovider --basetemp=horizon_v2/.pytest_tmp
.venv\Scripts\python.exe -m pytest -q --basetemp=.pytest_tmp
.venv\Scripts\python.exe horizon_v2\benchmark_g1.py
```

## Requirements before G1 can pass

1. Use a vetted interval package with directed-rounding transcendental functions, or provide and validate rigorous error bounds for all operations from input angles and distances through root isolation, stereographic projection, grid-index conversion, bilinear evaluation and final EL.
2. Return explicit isolated-contact records for tangent/corner events and prove the list of incident closed patches; test tangent-only maximum, tangent NoData, and tangent at a multi-source seam.
3. Prove overlap/support/mask partition completeness for a DEMStack, including inconsistent masks and exact shared vertices. Attach source/frame/vertical datum/error provenance before claiming coverage evidence.
4. Retain the fail-closed status behavior until the preceding proofs and independent high-precision tests pass on supported platforms.

**Final: G1 INCOMPLETE.** No G2/G3 work was done. No strict PASS or physical terrain upper bound is claimed.
