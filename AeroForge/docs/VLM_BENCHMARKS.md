# M7.5 aerodynamic validation ledger — in progress

## Predeclared criteria

These criteria were set before running the M7.5 refinement runner. Exact symmetry and zero-load residuals use absolute tolerance `1e-10` in dimensionless coefficients; dimensional transformation checks use `1e-10` relative to the relevant scale. Approximate finite-wing elliptic lifting-line CL is a comparison, not an exact rectangular-wing acceptance target: report the discrepancy without passing or failing the VLM based on that approximation. A convergence gate requires three successive refinement levels, with both of the last two relative changes below 1% in CL and 3% in CDi, and consistent loading trends. Near-zero values use an absolute tolerance of `1e-8`. These thresholds do not establish experimental accuracy. External solver comparisons and experimental acceptance thresholds must be specified against each matched source before judging results. A small equation residual does not establish aerodynamic accuracy.

## Sources and scope

Lamar, “Sample Wings for Study,” NASA Vortex-Lattice Utilization (1976), [original PDF](https://ntrs.nasa.gov/api/citations/19760021098/downloads/19760021098.pdf), p. 1, figures 1–2, specifies rectangular AR 2 and tapered AR 5, taper 0.5, leading-edge sweep 3.317°, trailing-edge sweep −11.308°. That document cites other reports for measured forces; it does not itself supply numerical force data. Consequently its geometries are traceable but are **not** an experimental force comparison. DeJarnette, [“Arrangement of Vortex Lattices”](https://ntrs.nasa.gov/api/citations/19760021092/downloads/19760021092.pdf), pp. 1–2, discusses leading-edge suction and near-/far-field distinctions for conventional VLM. Neither paper validates AeroForge by citation alone.

The preliminary fixed-axis wake, thin-surface, incompressible, inviscid and attached-flow model does not cover fuselage loads, viscosity, stall or compressibility. No general validated Mach, angle, low-AR or high-sweep operating envelope has been established. M7.5 remains incomplete until independently matched aerodynamic cases, justified tolerances and convergence gates have been evaluated.

## Reproduction and baseline

Run `npx vite-node scripts/m7_5Benchmarks.ts` from the AeroForge project directory. It writes [machine-readable results](validation/m7_5_results.json) and a [drag refinement plot](validation/m7_5_convergence.svg), including geometry, conditions, panel configuration, span loads, forces, coefficients, residuals, backward error, pivot proxy, warnings, timings and matrix storage. Runtime depends on hardware; the 1024-panel case alone took approximately 12 seconds in one Windows/Node run. Original matrix storage is `8N²` bytes; the LU copy adds another `8N²`, excluding other objects.

The default-aircraft calculation uses the full serialized default design in the JSON, 50 m/s, alpha 4°, beta 0°, density 1.225 kg/m³, wing reference S = 18 m², b = 12 m, MAC = 1.5555556 m and moment reference (0,0,0) m. The fixed `+x` wake and neutral surfaces are unchanged. Cosine spacing is used in both directions; the named settings give these actual counts:

| Chord × span per section | Panels | CL | CDi |
|---|---:|---:|---:|
| 4 × 4 | 128 | 0.4546211245 | 0.0076140149 |
| 8 × 4 | 256 | 0.4753450311 | 0.0082828706 |
| 4 × 8 | 256 | 0.4447947225 | 0.0076832308 |
| 8 × 8 | 512 | 0.4651094019 | 0.0083623856 |

The original 128/512 values reproduce to the stated displayed precision; CL rises 2.31%, CDi rises 9.83%. Refining chord alone raises CL approximately 4.56% and CDi 8.78%; refining span alone lowers CL approximately 2.16% and raises CDi 0.91%. The two directions partially offset in CL, so the two presets alone are not a convergence demonstration. Warning messages, LU diagnostics and timings are retained in the JSON. No solver equation was modified.

## Rectangular AR 5: analytical and mesh checks

Wing only, b = 10 m, c = 2 m, S = 20 m², symmetric NACA 0012 mean surface, zero twist/dihedral, uniform spacing, alpha = 0.05 rad, beta = 0, V = 30 m/s, rho = 1.225 kg/m³, moment point (0.5,0,0) m. The approximate *elliptic-loading* lifting-line estimate is `CL=2π AR/(AR+2) α=0.2243995`; it is not an exact solution for a rectangular wing. The 4×16 result `CL=0.2054286` is 0.018971 below it, approximately 8.45%, and is reported as an informative approximation rather than a failed exact comparison. The two-dimensional thin-airfoil limiting slope is `2π` per radian, not an exact finite-AR prediction.

| Chord × full-span | Panels | CL | CDi near field | CDi far-wake estimate |
|---|---:|---:|---:|---:|
| 1 × 16 | 16 | 0.203733 | 0.00251196 | 0.00251510 |
| 2 × 16 | 32 | 0.205099 | 0.00254786 | 0.00255104 |
| 4 × 16 | 64 | 0.205429 | 0.00255664 | 0.00255984 |
| 8 × 16 | 128 | 0.205496 | 0.00255844 | 0.00256164 |
| 4 × 8 | 32 | 0.212553 | 0.00258308 | 0.00258631 |
| 4 × 32 | 128 | 0.201507 | 0.00253444 | 0.00253761 |
| 4 × 64 | 256 | 0.199461 | 0.00252117 | 0.00252432 |
| 8 × 64 | 512 | 0.199553 | 0.00252369 | 0.00252685 |
| 16 × 64 | 1024 | 0.199574 | 0.00252429 | 0.00252745 |

At fixed 16 full-span strips, the last two chord-refinement changes are under the predeclared CL and CDi thresholds: **pass for this one-direction check only**. At fixed four chordwise panels, successive span refinements 16→32→64 change CL by about 1.95% and 1.03% respectively: **fail** the predeclared 1% two-change criterion. No overall convergence or extrapolated limit is claimed. The last two changes in CDi are below 3%, but lift and loading convergence remain open. Normalized residual and pivot diagnostics are numerical checks, not physical validation.

## Independent planar wake cross-check

For these planar, zero-sideslip cases only, a separate reference reconstructs wake filament strengths from jumps in trailing-row strip circulation; each infinite downstream filament contributes `ΔΓ/[2π(y−y_j)]` to far-plane downwash. Midpoint quadrature evaluates `D_i=−ρ/2 Σ Γ_i w_i Δy_i`; the factor 1/2 relates far-plane downwash to induced drag. This is independent of the production near-field force summation but **not** independent of its solved circulation. The fixed `+x` wake is not exactly aligned with freestream at finite alpha; far-wake drag is a small-angle lifting-line comparison, not an exact finite-discretization identity. For 64 panels, near/far CDi differ by 0.00000320 (approximately 0.125% of near value); at 256 they differ by 0.00000315 (approximately 0.125%). This does not independently validate circulation or leading-edge force recovery. A one-strip, two-tip-filament analytical test verifies `D=ρΓ²/π` for span 2 m, and invalid strip geometry is rejected.

## Limited aspect-ratio and angle study

`npx vite-node scripts/m7_5Parameters.ts` writes [parameter results](validation/m7_5_parameters.json) for rectangular symmetric flat-mean wings, 4 chordwise × 16 full-span uniform panels, alpha −0.05, 0 and +0.05 rad. The JSON records geometry and conditions. At zero alpha all listed coefficients are exactly zero; at opposite alpha, CL changes sign and CDi is equal to displayed numerical precision. CY and Cl are below the predeclared `1e-10` absolute symmetry tolerance. This is a **pass for those symmetry cases**, not for convergence or external validation.

| AR | CL at +0.05 | CDi | Elliptic lifting-line CL | Relative difference |
|---:|---:|---:|---:|---:|
| 2 | 0.129670 | 0.00252220 | 0.157080 | −17.45% |
| 5 | 0.205429 | 0.00255664 | 0.224399 | −8.45% |
| 8 | 0.237299 | 0.00216788 | 0.251327 | −5.58% |
| 12 | 0.258961 | 0.00176116 | 0.269279 | −3.83% |

The elliptic formula assumes elliptic loading and differs in model from these rectangular wings, especially at low AR; the differences are **informative/inconclusive**, not validation failures or tolerance passes. Increasing CL with AR is observed at this mesh and incidence; the results do not establish low-AR accuracy.

## Open gates

No AVL or other external VLM has been run. Two matched published aerodynamic force datasets have not been transcribed and checked. Tapered, elliptic-loading and controlled sweep/twist/dihedral/tail-incidence/sideslip studies remain incomplete. A broad published comparison and independent wake/leading-edge analysis are required before asserting a validated operating envelope or M7.6 readiness. This is a partial verification ledger, not a completed M7.5 validation.
