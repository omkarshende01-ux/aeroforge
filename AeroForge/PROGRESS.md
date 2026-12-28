# AeroForge progress

## Latest checkpoint — M9.7 and bounded M9 acceptance, 2026-12-28

Continued from development commit78620b4c1df32fe1b29d48da6abeb24cda97f099 using one agent. Added fresh analytical motor/ESC/battery/propeller/piston and mass fixtures, independent closed-form expectations, 98 verification cases, reproducible JSON/CSV/error plot/source manifest and a development/production browser harness. No production function computes its own expected answer.

Two demonstrated defects are fixed: the shared multi-unit scan missed a light-load supported-edge root, and different physical batteries were silently treated as the first common source. Existing edge refinement and explicit source/SOC/map/atmosphere compatibility guards fix them; governing equations and tolerances remain unchanged. Corrected BSFC units and the existing single-unit light-load case are independently retested.

Acceptance: **448 tests /59 files**, typecheck, production build and all M9.1–M9.7 benchmark runners pass. **98/98 M9.7 cases** pass; largest analytical relative error8.716552208057693e-6, shared-current error0.00054743215873998 A below0.001 A. Variable-OCV Euler error halves69.444→34.722→17.361 J at4/2/1 s. Rotax rounded torque comparison differs0.012637764699732656 N m below0.06 N m; UIUC source recovery is exact. These are analytical/source comparisons, not physical system validation.

Development and production Edge browser runs each pass15 workflow checks and save/read four actual JSON/CSV downloads; zero uncaught page errors. This resolves the M9.6 browser download-delivery limitation. Evidence: [M9 closeout](docs/M9_CLOSEOUT.md), [benchmark ledger](docs/PROPULSION_BENCHMARKS.md), [browser/source evidence](docs/VALIDATION.md).

**M9.1–M9.7 are accepted for their approved bounded software scope; no mandatory M9 gate remains unresolved.** Broader mission simulation and physical validation are not claimed. M10 is ready for owner-directed scope review but is not started. Authoritative aircraft mass/geometry, VLM/structural equations, M8.6 findings, M10.5/M11.5 milestones, owner reference data and unrelated untracked files are preserved.

## M9.6 checkpoint (historical), 2026-12-28

M9.6 integrated propulsion sizing, energy requirements and interactive workspace is complete on development from ba8dcca9a7deaa2da36004985a374bb69b5c3fd7. Finite supplied electric/piston candidates are evaluated against explicit steady operating-point requirements/durations, with bounded SOC or fuel budgets, single reserve accounting, energy closure and proposed start/end mass/CG/inertia. Explicit slot replacement prevents double counting; authoritative aircraft mass/geometry remain untouched. The Performance inspector supports shared mass drafts, candidate comparison/plots, stale suppression and exact JSON/CSV requests/results.

Corrected the inherited M9.4 BSFC factor-of-1000 unit error using independent dimensional expectations; refined the single-unit electric supported-boundary scan for narrow light-load roots. Added 18 focused integration tests and 30 benchmark cases with reproducible JSON/CSV/SVG and an importable piston fixture. M9.1–M9.5 regression benchmark gates pass unchanged except corrected M9.4 C/D fuel expectations/artifacts.

Acceptance: **349 tests across 58 files**, typecheck and production build pass (existing large-chunk advisory). All dedicated M9.1–M9.6 benchmark runners pass. M9.6 maximum source-energy error **0.00045706797391176224 J**, maximum nonzero-reference relative error **2.3932376381758913e-10**. Browser checks cover electric/piston sizing, invalid reserve, shared-mass stale tracking, forward-map rejection, imported CG/inertia and navigation. Export Blob contents are verified; browser download delivery remains unverified after tool event timeouts.

See [M9 closeout audit](docs/M9_CLOSEOUT.md), [method](docs/PROPULSION_METHOD.md), [benchmark ledger](docs/PROPULSION_BENCHMARKS.md) and [browser evidence](docs/VALIDATION.md). **M9.7 remains a required, unstarted roadmap gate. M9 is not fully accepted and M10 readiness remains conditional.** No M9.7/M10 work started; M8.6 findings and M10.5/M11.5 milestones preserved. Earlier checkpoint text below is historical, not the current stop point.

## M8.4 checkpoint - 2026-12-07

M8.4, member stress recovery and preliminary failure screening, is complete for its declared analytical scope. The versioned stress contract consumes M8.1 section/member properties and M8.3 end resultants, recovers axial/biaxial/product-coupled normal stress at skins, webs, caps and stringers, checks recovered resultants, carries signed single-cell Bredt–Batho torsional shear, and reports explicit material screening, required-safety-factor margins, critical locations and optional explicit local plate buckling.

- Added [`structuralStress.ts`](src/domain/structuralStress.ts) and [`structuralStress.ts`](src/engineering/structuralStress.ts) with versioned samples, member summaries, failure checks, availability/status fields, source revisions, profile provenance, resultant-recovery diagnostics, and explicit limitations. Detailed M8.1 member geometry is now available from [`structuralWingBox.ts`](src/engineering/structuralWingBox.ts).
- Actual evidence covers 128-panel positive-AoA, negative-AoA and sideslip sources plus a 512-panel manufactured-profile source. Axial and both bending resultants reproduce to relative error below `4.21e-15`. The profile case remains partial/warning and the stress result remains incomplete; no unsupported transverse shear, von-Mises value or allowable is fabricated.
- Added analytical tests for axial/pure-bending/biaxial/product-coupled stress, rectangular `VQ/(It)`, signed torsion, plate buckling, utilization/FOS/margin/missing allowables, and actual M7→M8.3 stress recovery. Evidence is [`m8_4_structural_stress.json`](docs/validation/m8_4_structural_stress.json), [`m8_4_structural_stress.csv`](docs/validation/m8_4_structural_stress.csv), and [`m8_4_structural_stress.svg`](docs/validation/m8_4_structural_stress.svg).
- Corrected the absolute elastic-neutral-axis contract and retained M8.1 product-coupling sign consistency in beam constitutive assembly. Partial M8.2 profile coverage is now propagated through M8.3 with warning status and into M8.4 as incomplete.

Current stop point: M8.4 is complete for owner review. M8.5 workspace/UI integration and higher-fidelity structures are outside this task.

## M8.2 checkpoint - 2026-12-06

M8.2, conservative aerodynamic-to-structural load transfer, is complete for its declared aerodynamic-only scope. The versioned load-case contract transfers actual M7 main-wing physical-edge forces and moments to independent port/starboard M8.1 wing-box branches using bracketing-station interpolation and equivalent station couples. M7 shared-edge connector allocation is preserved; no CL/CD reconstruction or panel/edge/strip/component double counting is used. Optional M7.6 sectional profile drag requires a current compatible result and airfoil-library revision, with incomplete coverage explicit.

- Added [`structuralLoads.ts`](src/domain/structuralLoads.ts) and [`structuralLoadTransfer.ts`](src/engineering/structuralLoadTransfer.ts) with revision/status/provenance/coverage contracts, global and branch-local frames, source/target wrench diagnostics, station/interval loads, `N`/`N/m` and `N m`/`N m/m` distinctions, stale/missing handling, and no gravity, inertial, maneuver, certification, beam, stress, deflection, margin, or optimization calculations.
- Extended the M8.1 wing-box geometry contract to represent independent port and starboard branches. Port maps structural root-to-tip distance to the authoritative negative-y wing while retaining a right-handed geometric frame and branch-local span axis.
- Independent manufactured tests cover eccentric six-component loads, pure couples, interpolation, coarse/fine distributions, boundaries, sweep/dihedral/twist, root/tip, mirror branches, reference translation, duplicate physical edges, missing/stale data, and manufactured profile drag. An implementation audit fixed upper-interval misassignment and station-moment overwrite defects found by actual VLM runs.
- Actual unchanged M7 default-aircraft runs cover 128 and 512 panels at positive/negative angle of attack and sideslip. Positive-AoA coefficients remain `CL/CDi=0.4546211245/0.0076140149` and `0.4651094019/0.0083623856`; all transfer cases close force and moment with normalized residuals below `3.3e-14` and zero unmapped/rejected contributions. Results are retained in [`m8_2_load_transfer.json`](docs/validation/m8_2_load_transfer.json) and [`m8_2_spanwise_loads.svg`](docs/validation/m8_2_spanwise_loads.svg).

## M8.3 checkpoint - 2026-12-06

M8.3, variable-stiffness linear-elastic structural beam response, is complete for its declared preliminary Euler–Bernoulli scope. The solver consumes the versioned M8.1 cross-section stiffness and M8.2 station load cases, solves independent port/starboard 3D six-DOF fixed-root branches, preserves bending product coupling and Saint-Venant torsion, and reports nodal response, deformed reference axes, end resultants, root reactions, equilibrium, residual, conditioning-proxy and energy diagnostics.

- Added [`structuralBeam.ts`](src/domain/structuralBeam.ts) and [`structuralBeam.ts`](src/engineering/structuralBeam.ts) with revision/provenance/profile-coverage result contracts, local/global frame transforms, variable `EA`, two-axis `EI`, nonzero product coupling, `GJ`, constrained-DOF elimination, translation/rotation scaling, finite partial-pivot LU, stale/invalid/singular checks, and deterministic diagnostics.
- M8.2 station forces and equivalent couples are consumed once; no coefficient reconstruction, interval double counting, artificial springs, matrix inverse, regularization, stress recovery, failure margin, or aeroelastic feedback is included. Small-deformation and elastic-neutral-axis/shear-center limitations remain explicit.
- Focused verification covers analytical local element stiffness, product coupling and invalid matrices, actual 128/512-panel positive-AoA cases, negative AoA, sideslip, stale revisions, equilibrium, energy consistency, and manufactured full-coverage profile provenance. Artifacts are [`m8_3_structural_beam.json`](docs/validation/m8_3_structural_beam.json), [`m8_3_structural_beam.csv`](docs/validation/m8_3_structural_beam.csv), and [`m8_3_tip_deflection.svg`](docs/validation/m8_3_tip_deflection.svg).

M8.3 remains complete for its declared beam-response scope; M8.4 adds the separate analytical stress-screening scope documented above.

## M8.1 checkpoint - 2026-12-06

M8.1, Structural Materials and Cross-Section Numerical Foundation, is complete for its limited property-calculation scope. The existing constant-EI cantilever workflow remains unchanged. New pure, versioned contracts and calculations provide provenance-aware isotropic materials, analytical structural primitives, mixed-material stiffness, single-cell thin-wall torsion, and a revision-bound starboard-half two-spar wing-box distribution derived from the authoritative wing stations and airfoil thickness.

- Added model-version-1 material and structural-geometry contracts. Material validation checks density, `E`, `G`, Poisson consistency, optional strengths, provenance class, validity status, assumptions and environmental limitations. Missing strengths remain unavailable; no ultimate-to-yield substitution or composite-isotropic approximation is made.
- Added independently tested solid/hollow rectangles, circular/annular sections, thin plates, discrete booms, composite centroid/inertia/principal-axis calculations, parallel-axis translation, mass per unit length, `EA`, and stiffness-weighted mixed-material bending properties.
- Added circular/annular Saint-Venant constants and supported single-cell Bredt-Batho torsion. Variable thickness and variable material `GJ` are calculated directly; unsupported/open/non-thin configurations are rejected and no shear center is inferred.
- Added the initial main-wing box with front/rear webs, straight idealized airfoil-conforming skin segments, discrete spar-cap booms, optional stringers, spanwise interpolation, compatible material topology checks, and stale parent-geometry rejection. No aerodynamic load transfer, beam solving, stress, deflection or margin analysis was added.
- Audited M7 force direction. Existing production behavior matches the documented aircraft axes and reference translation; the added regression explicitly verifies sectional profile drag opposes the freestream. No M7 aerodynamic equation was changed.
- Dedicated focused verification passes: 15 tests across the new M8.1 numerical suites and M7.6 audit regression. Full regression, typecheck and production build remain the final completion checks below.

M8.1 remains complete as the structural property foundation consumed by M8.2.

## M7.5 checkpoint - 2026-12-05

M7.5 is complete within the documented preliminary validation scope. Source-supported moment-sign mapping and independent cross-product/coefficient tests are recorded; separate AR 2/3 span and chord refinements for all six finite-angle Jones cases pass the predeclared CL/CDi convergence criterion. The last span step is 128→160, not a doubling, and near-zero Cm remains more chord-sensitive. Two independent publications, AVL comparisons and experimental uncertainty are documented in [VLM_BENCHMARKS.md](docs/VLM_BENCHMARKS.md). The evidence does not validate stall, viscosity, compressibility, fuselage aerodynamics or arbitrary aircraft configurations. M7.6 is now complete for its separately documented one-way sectional-coupling scope; M8.1–M8.3 are complete for their declared structural scopes.

Earlier joint-refinement results passed provisional screening, but had >2% final CL changes. The later separate-direction refinement and sign corroboration above resolve the stated numerical gate; lift-marker overlap remains an experimental limitation.

Jones NACA RM L52G18 provides a second independent experimental publication: AR 2 and AR 3 small-angle lift-slope comparisons pass the predeclared provisional screening threshold on three meshes; AR 1 is applicability-only. The subsequent finite-angle screening and its limitations are recorded above; slope convergence remains unresolved.

TM 1126 owner-checked normal-force values for two geometries from one publication have been compared at three mesh levels; both lower-angle cases pass a predeclared provisional screening bound, while high-angle cases are applicability checks only. AVL wing-tail and AR 5 slope/strip comparisons were added. Jones slope evidence was added later as noted above; direct lift/moment and broader validation remain open.

Additional independently executed AVL 3.52 wing-only comparisons cover AR 2/5/8/12 rectangles and an AR 5 tapered wing at three joint resolutions each; results agree at AVL's printed precision, but do not establish convergence or experimental validity. Compact taper/sweep/dihedral/twist/tail/sideslip solver studies are recorded. The two primary-source experimental comparisons, wing-and-tail AVL comparison, lift-slope and stripwise external checks remain open. See [VLM_BENCHMARKS.md](docs/VLM_BENCHMARKS.md).

Follow-up: uniform AR 5 span refinement through 128 and 160 strips gives two changes below the original 1% criterion, with the final 128→160 step limited by the existing mesh contract. Official AVL 3.52 was executed for one matched AR 5 case and agrees to the printed precision. This does not complete the required independent solver sweep or published force comparisons; see [VLM_BENCHMARKS.md](docs/VLM_BENCHMARKS.md).

The initial M7.5 study reproduced the M7.4 baseline, separated chordwise and spanwise refinement effects, and added an AR 5 rectangular-wing sequence through 1024 panels and a planar far-wake cross-check. At that point the span gate was not met and AVL had not yet run; subsequent refinements and AVL comparisons are recorded above.

## M7.4 checkpoint - 2026-12-04

M7.4 is complete for the declared preliminary fixed-wake inviscid scope. The worker-backed workspace provides single-point and bounded sweep analysis, numerical diagnostics, loading overlays and plots, and CSV/JSON exports. Worker cancellation and stale-message guarding, data extraction and direct-solver agreement have focused tests. The owner reports all 21 manual checks passed, including actual download and inspection of all six exports, geometry staleness, visualization and navigation. Earlier browser automation verified WebGL recovery, numerical regressions and 128/512-panel responsiveness. See [VLM_METHOD.md](docs/VLM_METHOD.md) for evidence, untested details and limitations. Comprehensive published comparison and aerodynamic mesh convergence remain M7.5 gates.

## M7.3 checkpoint - 2026-12-02

M7.3, Circulation Solver, Aerodynamic Forces and Moment Integration, is complete on `development` for the declared fixed-wake, neutral-control, steady incompressible inviscid attached-flow scope. Partial-pivot LU solves `A Gamma=b`; physical edge strengths reconstruct the oriented rings; near-field Kutta–Joukowski forces and moments are integrated into strip, component and aircraft results with explicit wind axes and references. No visualization workspace, viscous/profile drag, stall, compressibility, wake relaxation or structural coupling was added.

- Results retain geometry revision/mesh configuration, conditions, references, matrix/RHS, panel/edge circulation, strip/component loads, per-collocation residuals, backward error, pivot/growth diagnostics, timings, warnings and limitations. No matrix inverse or diagonal regularization is used.
- All unique finite surface edges contribute midpoint forces using the local freestream plus all other physical filament velocities. Each edge's singular self-velocity is excluded; shared connector forces are apportioned to their adjacent strips without double-counting. Induced drag is the signed near-field force projected onto freestream, never clamped.
- A flat `AR=5` rectangular wing at `alpha=0.05 rad` gives `CL=0.205429`, `CDi=0.00255664`; a simple elliptic-loading lifting-line CL estimate is `0.224399`. This is a preliminary check, not comprehensive aerodynamic validation or convergence acceptance.
- One local 128/512-panel default-aircraft run produced absolute residuals `2.22e-14/1.61e-13 m/s`, backward errors `8.32e-17/1.44e-16`, and minimum relative LU pivot proxies `0.0674/0.0357`. Local total runtimes were `232.1/3286.8 ms`; nearly collinear filament-extension warnings remain visible. See [VLM_METHOD.md](docs/VLM_METHOD.md) for phase timings, force conventions, independent benchmarks and limitations.
- M7.4 may implement the dedicated visualization workspace after owner approval. Comprehensive published comparisons and aerodynamic mesh-convergence acceptance remain M7.5 gates.

## M7.2 checkpoint - 2026-12-02

M7.2, Fixed-Wake Topology and Aerodynamic Influence Matrix, is complete on `development`. Model-v1 ring/shared-edge topology consumes current neutral M5.7 computational meshes, connects only the trailing row to physical trailing-edge nodes and fixed `+x` semi-infinite wake rays, and assembles the dense no-penetration system `A Gamma = b`. It does not solve circulation or calculate aircraft forces, moments, pressure, or drag.

- Panel and edge ordering is deterministic; chordwise/spanwise neighbors, strips, parent IDs, unique bound/connector/wake edges, signed uses, and validation are explicit. Equal shared circulation cancels; unequal values give the signed difference.
- The row-major `Float64Array` matrix uses `1/m`; the boundary vector uses `m/s`; panel circulation uses `m^2/s`. Matrix geometry/wake is independent of freestream speed. The hard limit is 1024 panels.
- Independent one-panel and manually integrated two-panel matrices pass, as do mirrored/asymmetric surfaces, tails, sweep/taper/twist/dihedral, sideslip, freestream scaling, translation/rotation, stale/invalid/singular and near-singular cases. Details and limitations are in [VLM_METHOD.md](docs/VLM_METHOD.md).
- One local Windows/Node run including topology and assembly measured 128 panels in `61.8 ms` and 512 panels in `646.7 ms`, with no errors or warnings; matrix storage was `128 KiB` and `2 MiB` respectively. This is not a browser-performance guarantee.
- M7.3 must implement and independently verify a robust circulation solve, conditioning and residual reporting. No force/moment computation or other excluded model was added.

## M7.1 checkpoint - 2026-12-02

M7.1, Vortex Element Mathematics and Numerical Foundation, is complete on the `development` branch. AeroForge now has independently verified analytical ideal-vortex primitives and explicit frame/sign/numerical contracts suitable for M7.2 topology and influence assembly. No aircraft wake, aerodynamic influence matrix, circulation solve, force/moment result, contour plot, compressibility correction, viscous drag, stall model, deflected-control aerodynamic analysis, CFD, FEA, or optimization was added.

## M7.1 completed

- Added model-v1 finite-segment, semi-infinite-filament, horseshoe, induced-velocity, SI-unit, validity, warning, limitation, and scale-aware numerical-policy contracts.
- Added pure three-dimensional vector operations and analytical Biot-Savart functions for arbitrary orientations, positive/negative/zero circulation, endpoint reversal, and superposition.
- Defined aircraft axes, freestream/angle conventions, bound and wake ordering, circulation signs, induced-velocity signs, panel normals, and Kutta-Joukowski consistency with M5.7 analysis geometry.
- Kept the ideal zero-core model explicit. Nonzero on-filament/endpoint evaluations are singular; zero-length/non-finite inputs are invalid; neither returns a fabricated zero. Zero circulation and exact collinear extensions outside active filaments remain valid zeros.
- Used scale-normalized algebra and a stable finite-segment form. Independent tests cover infinite, finite, ray, horseshoe, sign, superposition, translation, rotation, scaling, symmetry, far field, near singularity, invalid inputs, vector operations, contracts, and angle conventions.
- Nominal analytical maximum error is `4.1633e-17 m/s` (`3.6995e-16` relative); similar geometry from `1e-150` through `1e150` has maximum relative error `6.0549e-16` against a `2e-13` tolerance.
- Documented M7.2 shared-edge/ring topology: internal edges must cancel through orientation/circulation differences and only physical trailing-edge panels shed wake legs, preventing multiple chordwise panels from double-counting wakes.
- Before M7.1, independently corrected the NASA Table I fixture and written affine interpolation benchmark in separate commit `9ac74cd`. All seven `Re=0.5e6` source rows now match the cited table; unknown Mach remains unset and Mach-qualified evaluation remains rejected.
- Full formulation, derivations, numerical policy, benchmark ledger, limitations, and readiness are in [VLM_METHOD.md](docs/VLM_METHOD.md).

## M6.1 checkpoint - 2026-11-27

M6.1, Airfoil Coordinate and Aerodynamic Polar Data Foundation, is complete on the `development` branch. AeroForge now has a separately versioned model-v1 airfoil library while retaining aircraft schema v3 and the existing NACA four-digit generator. Imported geometry and two-dimensional polar data remain source records; they do not alter aircraft-level aerodynamic coefficients automatically.

## M6.1 completed

- Added strongly typed v1 contracts for airfoil identity, normalized upper/lower coordinates, ordering, provenance, polar operating conditions, optional coefficients/transition/convergence metadata, moment reference/sign, generation method, applicability, and raw source retention. Unknown values remain explicitly unavailable.
- Added validated Selig DAT, Lednicer DAT, and documented CSV coordinate imports with chord normalization, leading/trailing-edge detection, surface separation, ordering and duplicate handling, and rejection of nonfinite, degenerate, crossing, or self-intersecting profiles. No smoothing or geometry repair is performed.
- Added documented CSV and XFOIL polar imports with exact Reynolds/Mach grouping, finite-value and condition checks, duplicate-point rejection, missing-coefficient preservation, negative-drag rejection, moment-reference validation, transition/convergence metadata, and explicit experimental/computational/user-supplied classification.
- Integrated imported profiles into the existing cosine-sampled wing, empennage, control-surface, render-loft, and thin analysis-mesh paths without replacing the NACA generator or changing projected reference calculations.
- Added an Airfoils workspace for coordinate/polar file import, validation messages, normalized profile preview, metadata and associated-dataset inspection, reference-safe removal, and imported-profile selection in wing and tail editors.
- Added 13 focused M6.1 tests with synthetic project-authored fixtures covering all supported formats, normalization, ordering, duplicate/invalid/degenerate inputs, missing values, multiple Reynolds datasets, identifier uniqueness, reference checks, imported loft/mesh compatibility, staleness, and NACA regression.
- No solver, interpolation, extrapolation, stall prediction, or automatic sectional-to-aircraft aerodynamic coupling was added. Format and convention details are in `docs/AIRFOIL_DATA.md`.
- Browser smoke passed Selig coordinate import, normalized profile preview, XFOIL polar import/metadata inspection, and imported wing-profile selection with live loft rendering and no validation alert.
- Verification passes: strict typecheck, 149 automated tests across 22 files, and production build. Vite's existing non-blocking main-chunk warning remains (`1,245.50 kB` minified / `341.60 kB` gzip).

## M5.7 checkpoint - 2026-11-27

The repository is on the `development` branch. M5.7, Independent Aircraft Geometry and Computational Mesh Verification, is complete. The complete schema-v3 conventional geometry path has now been independently benchmarked from parametric definitions through closed render lofts and thin computational panels. M5 is complete for its declared conventional, neutral-control geometry scope; no aerodynamic solver, wake, circulation, force, CFD, FEA, or new aircraft component was added.

## M5.7 completed

- Added a reproducible independent fixture and 12 focused tests covering rectangular, trapezoidal, multi-section, asymmetric, swept, dihedral, twisted, fuselage, empennage, control-surface, rendered-loft, migration, stale-mesh, and computational-panel cases. Expected values are constants or independently evaluated equations rather than calls to the production functions under test.
- Reproduced NASA NTRS 20220018375's documented rectangular OpenVSP wing dimensions. AeroForge exactly recovers the area implied by published span and chord; the maximum `0.06284%` comparison difference is the source's independently rounded quarter-chord location.
- Verified panel corners, independent two-triangle areas, centroids/references, unit normals, local directions, bound-vortex endpoints, collocation points, trailing edges, deterministic ordering, station/control boundaries, connected shared-edge topology, and vertical/horizontal orientation. Mirrored horizontal vortices consistently run port-to-starboard, so mirroring does not introduce a circulation-sign reversal.
- Verified render lofts and computational panels consume the same authoritative stations, while preserving the deliberate distinction between closed thickness render surfaces and thin mean-camber analysis surfaces.
- Added coarse/medium/fine geometric refinement evidence. Representative mean-surface area converges `17.690472 -> 17.699828 -> 17.701057 m²` while projected reference area remains exactly `17.5 m²`; cylinder wetted area and station-defined ellipsoid volume converge monotonically toward closed-form values.
- Maximum fine numerical error is `0.02856%` for cylinder wetted area; the fine ellipsoid volume error is `0.02219%`. Analytical planform/tail/panel cases agree to double-precision roundoff.
- Corrected one validation-order defect: invalid parent geometry with attached controls now returns structured `invalid-parent-geometry` mesh errors instead of throwing during dependent control validation. Valid geometry calculations and numerical results are unchanged.
- Audited future horseshoe/vortex-ring compatibility. Current contracts are sufficient for a neutral conventional first VLM, provided M7 defines circulation/wake signs, wake topology, adjacency/strip construction, and force/moment frames. Deflected lattices and unconventional configurations remain explicitly unsupported.
- Verification passes: strict typecheck, 136 automated tests across 21 files, and production build. Vite's existing non-blocking main-chunk warning remains (`1,220.13 kB` minified / `334.28 kB` gzip).

## M5.6 checkpoint - 2026-11-27

The repository is on the `development` branch. M5.6, Analysis-Ready Geometry Discretization, is complete. A versioned computational geometry layer now derives deterministic thin lifting-surface panels from the authoritative schema-v3 design without consuming or modifying visualization meshes. No VLM solve, wake, circulation, force, pressure, CFD, fuselage lattice, or structural FEA was added.

## M5.6 completed

- Added strongly typed model-v1 contracts for lifting surfaces, panel corners, centroids, collocation points, areas, normals, local frames, panel-local quarter-chord bound vortices, trailing-edge flags, parent surface/section/control identifiers, configuration, assumptions, and validation results.
- Added pure main-wing, horizontal-tail, and vertical-tail discretization over the existing station/profile transforms. Symmetric and asymmetric, swept, tapered, twisted, dihedral, incidence, and cambered configurations use interpolated NACA mean-camber geometry rather than the closed render skins.
- Added independent uniform/cosine chordwise and per-engineering-section spanwise resolution. Engineering station breaks plus enabled control span and hinge boundaries are inserted exactly; deterministic ordering is surface, increasing span coordinate, then leading-to-trailing chord index.
- Added finite-coordinate, area/degeneracy, unit-normal/orientation, aspect-ratio, duplicate, connectivity, station-boundary, settings, parent-geometry, and declared-scope diagnostics. Invalid inputs are reported without repair, and the interactive mesh is limited to 20,000 panels.
- Restricted M5.6 analysis geometry to the neutral control configuration. Enabled controls retain panel identifiers and exact boundaries; nonzero current deflections produce explicit warnings instead of silently changing the lattice.
- Added a dedicated mesh workspace with surface selection, coarse/medium/fine presets, resolution and spacing controls, regenerate action, per-component counts, quality summary, persistent stale-mesh detection, and wireframe/normal/collocation/bound-vortex overlays.
- Added independent rectangular area/reference, tapered multi-section, station boundary, swept/dihedral/twist/camber, uniform/cosine, panel-local quarter/three-quarter chord, asymmetric, tail orientation, control boundary, refinement, invalid geometry/configuration, deterministic output, and stale-state tests.
- Browser smoke covered initial generation, 512-panel default counts, coarse 128-panel regeneration, visualization toggles, individual surface selection, quality status, and stale detection after authoritative wing editing/reset.
- Verification passes: strict typecheck, 124 automated tests across 20 files, and production build. Vite's existing non-blocking main-chunk warning remains (approximately 1.220 MB minified / 334 kB gzip).

## M5.5 checkpoint - 2026-11-27

The repository is on the `development` branch. M5.5, Advanced Parametric Fuselage and Empennage Geometry, is complete. `AircraftDesign` is schema version 3; its component-versioned fuselage and conventional empennage station models are authoritative, while the schema-v2 wing remains unchanged. No VLM, CFD, new aerodynamic solver, landing gear, nacelle, cabin, FEA, unconventional tail, or optimization work was added.

## M5.5 completed

- Replaced the scalar fuselage with ordered longitudinal stations carrying width, height, lateral/vertical center offsets, circular/elliptical/superelliptical shape, and exponent. Schema-v1 and schema-v2 migrations preserve the prior overall dimensions and scalar tail planforms.
- Added C1 smoothstep interpolation between fuselage stations, closed nose/tail triangulation, finite normals, circular/superellipse area evaluation, Gaussian volume and volume-centroid integration, and triangulated wetted-area estimation with documented 8-by-48 default discretization.
- Added a full fuselage station editor with add/insert/duplicate/remove/edit, cross-section overlays, station selection/highlighting, live length/width/height/area/volume/wetted-area/centroid feedback, validation, undo, and reset. The UI explicitly distinguishes geometric centroid from aircraft CG and outer volume from usable volume.
- Generalized the conventional horizontal and vertical tails to multi-station chord/leading-edge/twist/airfoil definitions and adjacent sections. Horizontal-tail incidence, dihedral, and three-axis placement are supported; the vertical tail supports lateral/base-height placement and explicitly rejects cant in the conventional configuration.
- Reused the wing station operations, profile interpolation, quarter-chord transform, and lofting path for the empennage. Added live projected areas, aspect ratios, MACs, reference locations, moment arms, and horizontal/vertical tail-volume coefficients.
- Updated elevator and rudder geometry to derive from the actual tail stations and profiles. Tail edits are rejected when they invalidate attached controls; compatible edits preserve hinge coverage and deflection behavior.
- Preserved the existing preliminary sizing, analysis, and M4.6 isolation behavior. Candidate previews now deep-copy the station arrays for fuselage and both tails; no component mass or drag model is inferred from geometric volume or wetted area.
- Added independent circle/ellipse area, cylinder/ellipsoid volume, wetted-area convergence, centroid, editing, invalid-definition, watertightness, tail-reference, volume-coefficient, migration, control-compatibility, store-history, and candidate-isolation tests.
- Browser smoke covered fuselage insertion, live volume updates, invalid-dimension rejection, undo, horizontal-tail insertion and live reference changes, vertical-tail editing/reset, section overlays, and elevator/rudder preservation.
- A follow-up default-design refinement now uses 11 fuselage stations, multi-panel stabilizers, and authoritative low-wing/fuselage/dorsal-fin attachment coordinates to present a coherent conventional subsonic configuration. Smooth computed normals and physically based paint materials improve visual continuity without decorative geometry. All dimensions are documented illustrative assumptions.
- Verification passes: strict typecheck, 111 automated tests across 19 files, and production build. Vite's existing non-blocking main-chunk warning remains (approximately 1.199 MB minified / 328 kB gzip).

## M5.4 checkpoint - 2026-11-26

The repository is on the `development` branch. M5.4, Parametric Control Surface Design, is complete. A separately versioned conventional control-surface model now derives movable geometry from the authoritative parent lifting surfaces and visualizes rigid three-dimensional hinge deflection without changing the undeflected reference aircraft. No VLM, aerodynamic control derivatives, flap corrections, trim, actuators, flight controls, complex high-lift devices, optimization, or persistence was added.

## M5.4 completed

- Added typed, versioned definitions for ailerons, trailing-edge plain flaps, elevators, and rudders with unique identity, parent, span interval, chord/hinge fractions, enabled state, deflection bounds/current command, operation mode, and physical side.
- Added pure validation and editing operations for creation, edit, delete, and neutral reset. Validation rejects incompatible parent/type and side/operation combinations, nonfinite or reversed limits, invalid fractions or deflections, out-of-parent spans, enabled overlaps, and rigid controls crossing a schema-v2 wing station break.
- Derived wing control profiles from the M5.3 span/profile interpolation and quarter-chord transform. Added compatible scalar-tail adapters for horizontal-tail elevators and vertical-tail rudders using their actual taper, sweep, placement, and incidence where applicable.
- Added cosine-spaced trailing-edge skins, straight three-dimensional endpoint hinge axes, Rodrigues rotation, hinge-axis invariance, distinct control colors, visible hinge lines, viewport selection, and real-time deflection. Non-collinear transformed hinges report their midpoint deviation instead of silently hiding the straight-axis approximation.
- Defined command signs explicitly: positive linked flap/elevator command is trailing-edge down on both sides; positive differential aileron command is starboard down/port up; independent horizontal surfaces affect the selected side; positive rudder moves the trailing edge starboard.
- Added the control editor to the geometry workspace with add/select/enable/edit/delete, linked/differential/independent operation, neutral-all reset, actionable errors, and live projected area, total span, hinge fraction, and physical left/right angles.
- Preserved undeflected wing references and existing analyses. Parent geometry changes are rejected when they invalidate controls, and M4.6 candidate previews preserve each wing control's normalized semi-span coverage.
- Added independent area, interpolation, hinge preservation, sign, swept/dihedral rotation, operation, invalid/overlap, neutral recovery, state, and candidate regression tests. Browser smoke covered creation, selection, deflection, validation, reset, a second control type, and deletion.
- Verification passes: strict typecheck, 96 automated tests across 17 files, and the production build. Vite's existing non-blocking main-chunk warning remains (approximately 1.161 MB minified / 321 kB gzip).

## M5.3 checkpoint — 2026-11-26

The repository is on the `development` branch. M5.3, Advanced Section-Level Geometry and Airfoil Lofting, is complete. The renderer now consumes a pure section-transform and interpolated-loft layer derived from the authoritative schema-v2 wing. Projected reference definitions and existing analysis results are unchanged. No control surfaces, VLM, polar database, advanced fuselage geometry, optimization, or persistence was added.

## M5.3 completed

- Separated normalized local NACA four-digit coordinates from the aircraft-coordinate transformation. Each physical station is transformed about its invariant quarter-chord using the documented `x` aft, `y` starboard, `z` up convention; positive and negative geometric twist support wash-in and washout.
- Preserved sweep and dihedral exactly once: leading-edge `x` and propagated station `z` define the reference-line position, while twist alone rotates the local airfoil section. Analytical projected area, span, AR, MAC, and reference locations remain independent of loft tessellation.
- Added matched cosine-sampled interpolation between independently selected station airfoils, with four render intervals per engineering section. The schema-v2 engineering stations remain authoritative; interpolated rings are disposable render geometry.
- Corrected twisted tip-cap centers and root/tip cap winding, retained continuous symmetric/asymmetric loft topology, and computed finite vertex normals. Unsupported or zero-thickness airfoil identifiers are rejected before geometry commit.
- Added exact station cross-section display plus optional chord-line, leading-edge, quarter-chord, and twist-angle guides in the M5.2 editor.
- Added independent rectangular, swept/dihedral, positive/negative twist, quarter-chord invariance, profile interpolation, symmetry/asymmetry, finite triangle, nondegenerate topology, outward cap-normal, and reference-metric regression tests.
- Browser smoke verified independent root/tip profiles, wash-in/washout, cross-section and guide toggles, annotations, asymmetric expansion, and reset. Verification passes: strict typecheck, 84 automated tests across 16 files, and the production build.

## M5.2 checkpoint — 2026-11-26

The repository is on the `development` branch. M5.2, Interactive Wing Section Editor and 3D Lofting, is complete. The dedicated geometry workspace edits the existing schema-v2 wing directly, with validated real-time lofting and reference-property feedback. No control surfaces, VLM, new aerodynamic solver, advanced fuselage geometry, optimization, or persistence was added.

## M5.2 completed

- Added a dedicated wing workspace with an editable station table for span, chord, leading-edge position, derived leading-edge sweep, twist, section dihedral, and supported NACA airfoil identifiers.
- Added validated add-outboard, insert-after, duplicate, remove, symmetric/asymmetric conversion, undo, and reset operations as pure transformations of the authoritative schema-v2 wing. Invalid ordering, dimensions, topology, and symmetry changes are rejected before state mutation with actionable messages.
- Added live span, projected area, aspect ratio, MAC, MAC leading-edge, and quarter-chord reference feedback. Every accepted edit increments the design revision and updates the same geometry consumed by existing analyses.
- Added selectable station rows and viewport markers, selected-station highlighting, optional station dimensions, and top/front/side/isometric engineering views over the actual expanded physical stations.
- Preserved backward compatibility with schema-v1 migration, the simple station model, preliminary sizing, M4.6 detached candidate generation, and all existing analysis regressions.
- Added focused operation, validation, symmetry, live-metric, history, reset, and editor-to-mesh consistency tests. Browser smoke covered insertion, editing, all engineering views, annotations, asymmetric conversion/editing, invalid-input rejection, undo, and reset.
- Verification passes: strict typecheck, 76 automated tests across 15 files, and the production build. Vite's existing non-blocking main-chunk warning remains.

## M5.1 checkpoint — 2026-11-26

The repository is on the `development` branch. M5.1, Multi-Section Aircraft Geometry Foundation, is complete. The authoritative aircraft schema is version 2 and the wing is represented once as validated spanwise stations and connecting piecewise-trapezoidal sections. No advanced editor, control surfaces, VLM, takeoff model, optimization, or project persistence was added.

## M5.1 completed

- Added strongly typed wing stations with span position, chord, leading-edge x, geometric twist, and airfoil identifier; connecting sections carry local dihedral and explicit adjacency.
- Added symmetric half-wing and asymmetric full-span configurations. Symmetric source stations are mirrored analytically; asymmetric stations use signed `y` positions and an explicit root station.
- Added pure validation for model version, station order, unique identifiers, positive chords, finite positions, nonempty airfoils, bounded twist/dihedral, symmetry topology, and complete adjacent section connectivity.
- Added pure piecewise-linear calculations for full projected span, projected planform area, aspect ratio, mean aerodynamic chord, reference leading-edge/quarter-chord locations, spanwise interpolation, physical station height, and section-level area/taper/sweep/MAC properties.
- Migrated the former schema-v1 trapezoid to an equivalent schema-v2 two-station symmetric wing. The existing simple geometry inspector edits the same authoritative station model through validated whole-wing transforms.
- Updated the wing renderer to loft all physical stations while keeping analytical properties independent of tessellation. Existing aerodynamics, structures, stability, metrics, sizing, and isolated M4.6 candidate generation now consume the shared station geometry.
- Preserved M4.6 behavior: a candidate remains a detached, two-station trapezoid sized from area/aspect/taper and retains the source wing's global sweep, dihedral, tip twist, root airfoil, and placement.
- Added independent rectangular, trapezoidal, multi-section, symmetric/asymmetric, MAC/reference-location, interpolation, invalid-definition, and v1-migration tests. Existing M4 sizing and candidate regressions pass.
- Verification passes: strict typecheck, 69 automated tests across 14 files, and the production build. Vite's existing non-blocking main-chunk warning remains (approximately 1.095 MB minified / 302 kB gzip).

## M4.6 checkpoint — 2026-11-26

The repository is on the `development` branch. M4.6, Provisional Aircraft Candidate Generation, is complete. Candidate data remains transient and isolated from the authoritative aircraft design; no apply workflow, takeoff model, advanced geometry, VLM, or optimization was added.

## M4.6 completed

- Added a pure, versioned provisional-candidate generator gated on a converged, current-revision M4.4 result with positive finite mass, wing area, installed shaft power, and energy-storage mass.
- Derived trapezoidal wing span and root/tip chords from required area plus user-selected aspect and taper ratios. Existing sweep, dihedral, twist, airfoil, placement, fuselage, empennage, structure, and propulsion configuration remain unchanged.
- Included calculated takeoff mass, installed shaft power, payload and fuel/battery mass in an isolated preview design without adding an authoritative-state mutation path.
- Added side-by-side current/provisional parameters, a reusable non-destructive 3D preview, sizing assumptions, provenance, limitations, and copied M4.3 constraint statuses.
- Preserved mission-indeterminate status and explicitly unevaluated takeoff. The UI never claims full aircraft validation or feasibility.
- Added deterministic source fingerprints and stale warnings for mission/design revisions, sizing outputs, propulsion type, aspect ratio, and taper ratio. Candidates can be discarded locally.
- Added focused geometry, state-isolation, status-preservation, staleness, revision-mismatch, missing-result, non-convergence, and invalid-input regression tests.
- Verification passes: strict typecheck, 60 automated tests across 13 files, and the production build. The existing bundle-size warning remains non-blocking.

## M4.5 checkpoint — 2026-11-26

The repository is on the `development` branch. M4.5, Independent Engineering Verification and Validation, is complete. No aircraft generation, geometry modification, mission-segment solver, propulsion map, VLM, optimization, or takeoff model was added.

## M4.5 completed

- Added a versioned, reproducible benchmark fixture and `docs/BENCHMARKS.md` with equations, sources, inputs, independent expectations, AeroForge results, differences, tolerances, status, and limitations.
- Independently verified the 1976 standard atmosphere, stall W/S, cruise/climb/service-ceiling shaft P/W, wing area, installed shaft power, mass closure, electric battery mass, fuel mass, mission energy, reserve, and dimensional consistency.
- Verified convergence from three initial masses and three relaxation factors; tolerance behavior, residuals, impossible fractions, infeasible points, extreme ranges, unit invariance, and explicit non-convergence all pass.
- Added published NASA TERA electric regional-aircraft sanity checks for MTOW conversion, wing area, wing loading, motor power, installed shaft P/W, and a simple battery specific-energy example.
- Preserved the boundary between analytical verification and published-data comparison. NASA's complete battery/mission model is not claimed to be reproduced.
- Found no production-equation defect. Corrected one benchmark fixture to the cited sea-level density precision and extracted direct wing/power algebra into a reusable pure helper without changing equations.
- M4.6 is not approved for unqualified automatic geometry application. A provisional, user-reviewed candidate workflow may be considered only with all indeterminate/unsupported statuses preserved.

## M4.4 completed

- Added a pure, versioned preliminary sizing solver that consumes mission requirements and the shared M4.3 W/S–installed-shaft-P/W design point without changing current geometry.
- Added explicit airframe, propulsion, fixed-equipment and payload mass accounting. Empty mass is user supplied; no undocumented empirical correlation is used.
- Added separate electric effective shaft-specific-energy and fuel brake-specific-consumption models with reserve capacity.
- Added cruise shaft-energy estimation by reusing ISA atmosphere, the analytical drag polar, propulsive efficiency, and shared level-flight power model.
- Added damped fixed-point mass closure with configurable initial mass, damping, mass tolerance and iteration limit.
- Added convergence, non-convergence, infeasible and incomplete states; physically impossible energy fractions and invalid design points are rejected.
- Added required wing area, installed shaft power, cruise shaft power, storage mass/capacity, mass residual and energy residual outputs.
- Added two-initial-guess sensitivity, convergence history visualization, mass breakdown, and SI/aviation displays.
- A converged closure remains mission-indeterminate because takeoff distance is mandatory and unevaluated.
- Added independent mass balance, W/S area, P/W power, electric/fuel bookkeeping, convergence sensitivity, non-convergence, infeasibility, invalid-input and unit-conversion tests.

## M4.3 completed

- Added schema version 1, an incrementing in-memory design revision, and a versioned constraint-result contract with model ID/version, validity, assumptions, warnings, and sources. Persistence and migration remain future work.
- Added a pure aircraft constraint solver using wing loading `W/S` and installed shaft power loading `P/W`.
- Added maximum-stall-speed, cruise shaft-power, minimum-rate-of-climb, and supported service-ceiling constraints.
- Reused ISA atmosphere, planform metrics, mass warnings, mission validation, the parabolic drag polar, and a shared level-flight power calculation.
- Distinguished installed shaft power, propulsive power, and available propulsive power. Propulsive efficiency is applied once; shaft-power altitude derating is explicitly unavailable and assumed unity.
- Added an interactive SVG diagram, evaluated-feasible shading, current design point, click-selected candidate, governing constraint, and signed numerical margins.
- Added SI and aviation axis conversions: N/m² ↔ lbf/ft² and W/N ↔ hp/lbf.
- Added the mission service-ceiling input and the FAA 100 ft/min criterion at the parabolic-polar minimum-power point.
- Takeoff remains not evaluated. Passing plotted constraints produces an overall indeterminate label, never overall feasible.
- Added independent stall, cruise, climb, service-ceiling conversion, boundary, intersection, infeasible-domain, invalid-input, unit, and contract tests.

## Phase 4A completed

- Added a strongly typed `MissionRequirements` model to the shared aircraft design state for category, payload, range, cruise speed/altitude, stall and takeoff limits, climb requirement, maximum operating speed, and design objective.
- Added a dedicated Mission workspace and inspector with live editing in SI or aviation units.
- Added deterministic unit conversions for kg/lb, km/nmi, m/ft, m/s/kt, and m/s/ft/min.
- Added finite, bounded mission validation and the operating-speed-above-stall consistency rule.
- Added pass/fail/not-evaluated cards and signed numerical margins.
- Reused the existing mass, atmosphere, stall, power, climb, and range functions. No numerical model was duplicated.
- Payload, requested cruise point, range, sea-level stall speed, and point climb are evaluated where model inputs and validity permit.
- Takeoff distance, category-specific constraints, ceiling, and design-objective optimization remain explicitly not evaluated with visible limitations.
- Existing geometry, aerodynamics, multidisciplinary performance, stability, maneuver-envelope, and structure workflows remain available.

The codebase is a functional conceptual-design demonstrator with three preliminary analysis baselines. It is not yet an end-to-end aircraft sizing, VLM, simulation, controls, optimization, persistence, export, or deployment platform. “Implemented” below means deterministic code and focused tests exist; it does not imply high-fidelity validation.

## What is actually implemented

| Capability | Evidence in repository | Assessment |
|---|---|---|
| Frontend foundation | React 18, strict TypeScript, Vite, Zustand, Three.js/React Three Fiber, Vitest; CAD-style navigation and inspector | Implemented baseline |
| Shared design state | Typed `AircraftDesign` schema version 3 with incrementing revision and mission, geometry, mass, propulsion, stability, and structure groups | Versioned in memory; v1/v2 geometry migrations exist, but project persistence is not implemented |
| Geometry | Validated multi-section wing and conventional empennage, independent station airfoils/twist, cosine-interpolated lofts, generalized fuselage stations/cross-sections, component editors/history, conventional controls, and separate thin mean-camber analysis panels | M5.7 independently verified conventional neutral geometry complete; no unconventional tails, complex high-lift devices, deflected lattice, or VLM solve |
| Geometry metrics | Wing/tail projected area, span, aspect ratio, MAC/reference locations, tail moment arms/volume coefficients, fuselage area distribution/volume/wetted area/centroid, wing loading, and conditional stall speed | Implemented and analytically tested in declared scope |
| Atmosphere | ISA 1976-style troposphere from 0–11 km plus manual density | Implemented and tested; manual-density Mach uses sea-level sound speed with warning |
| Aerodynamics | Linear finite-wing baseline; imported sectional polar processing; fixed-wake VLM circulation, preliminary near-field force/moment integration and strip loads | M7.3 complete for declared inviscid scope; external aerodynamic validation and convergence remain open |
| Weight/CG | Four lumped component masses, longitudinal moments, CG, mismatch warning | Implemented baseline; no hierarchy, envelope, or inertia |
| Propulsion/performance | Supplied shaft power/efficiency/energy, level-flight power, excess-power climb, endurance, range, and aggregate electric/fuel preliminary sizing | Implemented baseline; no maps, derating, takeoff, or segment mission simulation |
| Stability | Tail area/volume, neutral point, static margin from supplied tail/downwash assumptions | Implemented baseline; no trim, control authority, lateral or dynamic stability |
| Flight envelope | Simplified aerodynamic/structural maneuver envelope | Implemented baseline; no gust or dynamic effects |
| Structures | Preserved half-wing Euler–Bernoulli cantilever, constant EI, elliptical limit load, shear/moment/stress/deflection/safety factor; M8.1 material/section/wing-box property foundation | M8.1 property scope implemented; no load transfer, variable-EI solving, structural stress recovery, buckling, or FEA |
| Tests | 224 automated tests in 36 files, including M8.1 material, section, wing-box, M7.6 force-direction, M7.3 LU/force/moment/reconstruction checks plus existing suites | Bounded numerical/analytical verification complete; full-aircraft VLM convergence and external validation remain incomplete |
| Optimization, 6-DOF, flight controls | Conventional movable geometry only; no aerodynamic effectiveness, dynamics, or controller implementation | Planned beyond geometry |
| Save/load, reports, geometry/data export, public release workflow | No implementation found | Planned |

## Verification performed at this checkpoint

- `npm.cmd run typecheck`: **passed**.
- `npm.cmd test`: **passed**, 224 tests across 36 files.
- `npm.cmd run build`: **passed**.
- Vite reports the existing production chunk warning: approximately 1.270 MB minified / 349.04 kB gzip for the main JavaScript asset.

## Phase status against the long-term objective

| Phase | Status | Principal gap |
|---:|---|---|
| 1. Mission requirements and preliminary sizing | M4.2–M4.5 complete; broader phase partial | Analytical pipeline independently verified; no takeoff model, matched full-aircraft closure validation, sourced empty-mass correlation, or segment mission sizing |
| 2. Advanced parametric geometry | M5.7 conventional aircraft and neutral analysis geometry complete | Independently benchmarked schema-v3 definitions, migrations, render lofts, references, controls, and analysis lattice exist; unconventional configurations, complex mechanisms, deflected lattice, persistence, and export remain later extensions |
| 3. Airfoil analysis and VLM | M7.3 circulation and preliminary inviscid loads complete; phase partial | Visualization, aerodynamic convergence assessment, external VLM validation, and viscous/profile coupling remain |
| 4. Structures and materials | M8.1 complete for property foundation; phase partial | Materials, primitive/composite section properties, single-cell torsion and revision-bound wing box are implemented; no load transfer, structural solver, or advanced failure modes |
| 5. Propulsion sizing | Partial precursor | Aggregate electric/fuel cruise sizing exists; no component maps, electrical details, derating, or operating-point coverage |
| 6. Weight and CG | Partial | Fixed-mass closure and four lumped CG masses exist; no hierarchy, loading envelope, inertia, or consumable CG changes |
| 7. Static and dynamic stability | Partial static precursor | Static margin only; no trim, control derivatives, lateral/directional or dynamic modes |
| 8. Performance and mission analysis | Partial | Fixed-condition estimates; no takeoff/landing, ceiling, turns, gusts, or segment mission |
| 9. 6-DOF simulation | Not started | Requires validated force/moment tables, inertia, frames, trim, and integration |
| 10. Flight controls | Not started | Requires 6-DOF plant, actuators/sensors, and stability models |
| 11. MDO | Not started | Requires stable versioned analysis pipeline and feasibility contract |
| 12. Export, reports, deployment | Not started | No persistence, exports, report manifest, CI release, or public deployment evidence |

## Key technical debt and risks

- The in-memory schema and constraint result are versioned and v1 wing migration exists, but project persistence, a serialized envelope, uncertainty, and common contracts for older analysis results remain.
- Input validation is distributed and largely warning-based; UI fields accept values that may make geometry or downstream analysis invalid.
- Aerodynamic lift slope omits sweep and compressibility; `CD0`, Oswald efficiency, section slope, zero-lift angle, and `CLmax` are supplied.
- Elliptical span loading does not respond to taper, twist, sweep, tails, or fuselage.
- Range assumes constant mass, speed, altitude, efficiency, and no wind; mission requirements are not simulated as segments.
- Static stability depends on supplied tail/downwash data and does not establish trim or control authority.
- The beam model has constant stiffness and omits self-weight, torsion, shear stress, buckling, joints, and aeroelasticity.
- No traceable material, airfoil polar, propeller, motor, engine, battery, fuel-consumption, or empirical sizing dataset is integrated; M4.4 therefore requires explicit user properties.
- No project persistence means edits are session-only; the header correctly identifies the project as unsaved.
- Advanced computations may require Web Workers and code splitting before adding a backend; a Python service is not yet justified.

## Planning deliverables completed

- `docs/ROADMAP.md`: 12-phase engineering plan, effort ranges, MVP/stretch boundary, and 12-week schedule.
- `docs/REQUIREMENTS.md`: traceable functional and quality requirements with current status and MVP priority.
- `docs/BACKLOG.md`: dependency-ordered weekly delivery backlog, exit gates, risk responses, and post-MVP work.
- `docs/VALIDATION.md`: evidence levels, audited baseline, discipline benchmarks, tolerances, and release gates.

## M6.2 — aerodynamic polar interpolation and operating-condition evaluation

Implemented the pure `aerodynamicPolars` evaluator, logarithmic-Reynolds/piecewise-linear Mach and angle-of-attack interpolation, compatibility and non-convergence checks, structured provenance/bounds/status results, stale-result revision checks, and ISA/Sutherland operating-condition calculations. The airfoil workspace now includes a compact evaluator for sectional `CL`, `CD`, `CM`, and `L/D`. Focused tests cover exact recovery, alpha/Re/Mach and bilinear interpolation, incomplete grids, metadata/convergence rejection, provenance, stale results, and atmospheric calculations. No extrapolation, solver, stall prediction, or aircraft coefficient substitution is present.

## M6.3 — interactive airfoil analysis and comparison

Added a dedicated analysis workspace with multi-profile geometry overlays, upper/lower surfaces, mean camber and chord lines, derived thickness/camber metrics, gap-aware sectional polar plots, sampled comparison summaries, operating-condition evaluation controls, provenance/validity warnings, and lightweight CSV export. Pure analysis helpers are independently tested; no coefficients are fabricated and no aircraft-level aerodynamic model is changed.

## M6.4 — independent airfoil verification and integration readiness

Added [AIRFOIL_BENCHMARKS.md](docs/AIRFOIL_BENCHMARKS.md), a reproducible NASA/NACA 0012 reference fixture, and independent regression tests for NACA 0012/2412/4415 geometry, imported normalization, synthetic alpha/Re/Mach interpolation, ISA/Sutherland calculations, sampled performance analysis, gap-aware plots, and provenance-aware export. No production equation required correction. The published table's missing row-specific Mach is preserved and correctly rejected for Mach-qualified evaluation. M7 is contract-ready for geometry, local chord, sectional coefficients, validity bounds, and provenance, but no VLM coupling or aerodynamic prediction validation is claimed.

## M7.6 checkpoint - 2026-12-05

M7.6 adds optional one-way sectional polar coupling as post-processing around the validated inviscid VLM result. The CL-based inversion method requires a unique monotone attached-flow branch, compatible Reynolds/Mach metadata and a single airfoil assignment per strip. It rejects extrapolation, unknown Mach, incompatible datasets, negative polar drag, ambiguous branches, mixed-airfoil interpolation, excessive sweep and crossflow. Profile drag is integrated from `q C_D dS`, with separate force/moment vectors, surface totals, coverage diagnostics and combined lifting-surface `CD = CDi + CDp`; it is never reported as total aircraft drag. Disabling coupling preserves the M7.5 circulation and induced-drag path.

The worker, sectional result contract, VLM workspace, plots and CSV/JSON exports carry geometry/mesh/library revisions, operating conditions, dataset provenance, unsupported reasons and stale-result protection. Manufactured analytical benchmarks cover exact constant/variable strip integration, polar inversion and branch rejection, unsupported coverage and library revision invalidation. The bundled closeout fixture is synthetic verification data only; no physical polar is represented as experimental evidence.

## Current stop point

M7 is complete for the documented preliminary VLM and one-way sectional-polar/profile-drag scope. M7.6 closeout includes a reusable manufactured verification fixture, browser procedure, provenance/coverage reporting and manual export inspection instructions. M7 does not claim universal aircraft drag, physical profile-drag validation, nonlinear viscous coupling, stall, compressibility, fuselage aerodynamics, trim, control effectiveness or mission feasibility. M8.1 is now complete for materials and section properties; M8.2 load transfer requires owner approval.

## M8.5 checkpoint - 2026-12-07

M8.5 adds the interactive structural analysis workspace. Port and starboard structural models are editable by station with spar fractions, skin/web thicknesses, cap areas, stringers, material assignment, user material records, revision synchronization, reset, validation and stale-result prevention. Dimensions are displayed in mm/mm² while the engineering model remains SI. The cross-section view uses the actual wing airfoil at the selected span and renders the configured skins, webs, caps, stringers, centroid and elastic neutral axis; shear center remains explicitly unavailable.

The worker-backed pipeline executes validation, source VLM generation or compatible-result reuse, aerodynamic-to-structure load transfer, variable-stiffness beam response, member stress recovery, failure screening and stage timings. The structural workspace exposes run/cancel/clear states, source conditions and profile-coverage limitations, deformation/reaction/stress/utilization summaries, spanwise plots, diagnostics, provenance, and JSON/CSV exports. The 3D overlay renders actual beam axes, sampled stress markers, load vectors and deformed axes with branch and quantity visibility controls.

M8.5 remains preliminary screening: no shell/solid FEA, nonlinear material behavior, fatigue, joints, gravity/inertia, global buckling, certification allowables, aeroelasticity or certification evidence is claimed. Missing material allowables and unsupported shear/combined-stress quantities remain unavailable rather than being replaced with zeros or inferred values. Verification includes the full pre-existing suite plus a worker-pipeline stage/result regression. Browser smoke verification should be completed against the checklist in `docs/STRUCTURAL_METHOD.md` when a browser page is available.

## M8.6 checkpoint - 2026-12-07

M8.6 adds independent structural verification and applicability assessment without changing production structural formulations. Standalone analytical references cover section properties, mixed-material stiffness, single-cell torsion, axial/bending/torsion cantilever formulas, signed product-coupled stress recovery and elastic plate buckling. Actual fixed-source M7 VLM cases cover 128-panel positive angle, 512-panel positive angle, negative angle, load-transfer conservation, beam equilibrium, stress recovery and structural refinement at 8/16/32/64 elements per branch.

The independent section/stress/buckling tests pass at relative tolerance `1e-10`. Coupled force/moment residuals remain below `1e-8`, and two consecutive structural refinements are below 1% for primary global response. CalculiX CCX 2.24 was executed from `C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe`. Case A axial, transverse, torque and end-moment translations/reactions pass the declared comparison gates; external B31 mesh refinement changes by `0.5797%`. Case B variable-section and Case C explicit shell execution/equilibrium evidence is retained, while matched AeroForge response, rotational output and nominal-stress acceptance remain pending. Benchmark evidence is in [`STRUCTURAL_BENCHMARKS.md`](docs/STRUCTURAL_BENCHMARKS.md), [`m8_6_analytical_reference.json`](docs/validation/m8_6_analytical_reference.json), [`m8_6_coupled_benchmarks.json`](docs/validation/m8_6_coupled_benchmarks.json), and [`caseA_comparison.json`](docs/validation/m8_6_external/caseA_comparison.json). Public NACA/NASA sources are applicability-only; no quantitative experimental validation is claimed. M8.6 is not fully accepted until the explicitly pending external quantities are resolved. M8.7 remains reserved for structural mass and load-case integration.

The owner-approved mandatory future milestones were recorded before their execution: M8.8 after M8.7 before M9, M10.5 after M10 before M11, and M11.5 after M11 before M12. M8.8 is now addressed for its bounded scope below; M10.5 and M11.5 remain future public-release requirements.

M8.6 closeout addendum: Case A fitted transverse and end-moment rotations now pass; pure rectangular-solid torque twist is limited at `14.1461%`, and the supplemental explicit thin-wall shell torque case fails at `99.9981%` pending model/output review. Case B/C remain external execution and equilibrium evidence without a mathematically identical AeroForge production model for direct acceptance. The deformation-amplification display control is implemented and tested. A fresh fine browser run no longer crashes in 3D rendering but remains invalid without a current compatible VLM/M8.2 result. M8.6 is not fully accepted; M8.7 is not started.

M8.6 targeted torsion investigation: a circular solid shaft reference was independently constructed and executed with CalculiX CCX 2.24. The 16-axial-element result differs `0.7806%` in twist and `0.7228%` in nominal torsional stress; 4/8/16 mesh outputs, force-couple totals, root torque and multi-point rotation fits are preserved. The rectangular and thin-wall failures remain unchanged. The supported AeroForge root/mid/tip wingbox sections and current 128-panel matched load case were exported, then independently modeled with S4R walls and B31 caps for variable Case B and physical Case C. Those comparisons remain unresolved/failed because the retained external refinement is not converged and the response differs materially; FRD expanded shell nodes were separated from base-node DAT output, and no production equation was modified. M8.6 remains not fully accepted, M8.7 is not started, and no quantitative experimental validation is claimed.

## M8.8 checkpoint - application reliability and functional audit

M8.8 is complete for the bounded reliability/usability scope exercised in [`docs/FUNCTIONAL_AUDIT.md`](docs/FUNCTIONAL_AUDIT.md). The supported workspaces were inventoried and browser-smoked without a reproducible P0/P1 defect. Navigation now follows the approved design workflow, the active module is exposed to assistive technology, the project-control affordance reports its local/unsaved limitation, active workspaces are contained by an error boundary, and Structural analysis exposes explicit prerequisite state plus direct VLM navigation.

The integrated browser completed the actual medium/512-panel VLM case (`CL=0.465109`, `CDi=0.00836239`) and a compatible structural run (`COMPLETE · Completed with limitations`; port/starboard tip deflections `0.041004/0.041040 m`). The fine VLM preset correctly returned the dense-matrix limit as an actionable invalid result. WebGL visualization remained limited by the integrated browser environment, while numerical/editor content stayed available. Existing owner-confirmed cancellation, stale-result and manual export evidence is preserved; the known automated download-event workflow was not repeated and current file inspection remains owner-pending. No new structural formulation or external solver campaign was started, M8.6 limitations are unchanged, and M9 has not started.

## M8.7 checkpoint - structural mass and preliminary load-case integration

M8.7 adds a versioned modeled-main-wing structural mass result and preliminary load-case layer. Mass is integrated from the actual M8.1 wing-box members, spanwise-varying member areas, physical swept/dihedral member lengths, material densities and four-point Gauss-Legendre interval quadrature. Port/starboard branch totals, member/material totals, spanwise mass-per-length samples and structural CG are retained. Existing user-specified aircraft mass assumptions are not silently replaced, and no omitted aircraft mass or full-aircraft inertia is invented.

The worker can preserve the existing aerodynamic case or add explicit structural self-weight, prescribed translational inertia, concentrated branch masses and positive/negative screening load factors. Each contribution retains provenance, application position, branch ownership and six-component wrench contribution; the combined case is mapped once into the existing M8.3 beam and M8.4 stress solvers with conservation diagnostics. Angular acceleration, trim, gust, landing, aeroelasticity, certification loads and quantitative experimental validation remain outside scope.

Focused M8.7 tests cover mirrored mass/CG, mixed materials, invalid density, gravity/inertia signs, conservation and invalid/stale gating. The reproducible benchmark and comparison ledger are in [`m8_7_structural_mass_benchmark.json`](docs/validation/m8_7_structural_mass_benchmark.json), [`m8_7_structural_mass_benchmark.csv`](docs/validation/m8_7_structural_mass_benchmark.csv), and [`m8_7_restricted_gate.json`](docs/validation/m8_7_restricted_gate.json). M8.6 rectangular/closed-shell torsion failures and matched Case B/C unresolved results are preserved unchanged. M8.8 is the completed bounded next checkpoint.

## M9.1 checkpoint - propulsion architecture and numerical foundation - 2026-12-10

M9.1 is complete for its bounded scope. The new versioned contracts in [`src/domain/propulsion.ts`](src/domain/propulsion.ts) represent electric-motor-driven propellers, piston-engine-driven propellers, multiple explicit installations, energy sources, mechanical drivetrain boundaries, controllers, propellers, operating limits, provenance-aware maps, result states, and partial propulsion mass ownership. Unsupported turbine, hybrid-electric, hydrogen fuel-cell, distributed-interaction, governor, slipstream, regeneration, windmilling and reverse-thrust behaviors remain explicit unsupported/partial states.

Pure numerical helpers add RPM/rad/s, shaft power/torque, zero-speed validity, electrical input and series efficiency accounting, constant-power and independent power-history energy integration, thrust-vector/moment assembly, ISA-backed operating conditions, simplified tip-speed diagnostics, propeller `J`/`CT`/`CP`/`CQ` conversions, and ideal actuator-disk reference values. Static operation is separated from forward-flight propulsive efficiency. Bounded linear and bilinear map interpolation rejects extrapolation and incomplete cells while retaining provenance and bounds. The propulsion mass interface distinguishes entered, estimated, calculated and manufactured-verification mass and prevents silent double-counting of legacy components.

The existing aggregate propulsion inputs, M4 constraint/performance/sizing behavior, illustrative 1200 kg mass, M8.7 modeled wing structural mass, M8.6 external evidence restrictions, and M8.8 usability findings are preserved. No authoritative aircraft schema migration, component map, operating-point solver, detailed battery/motor/engine model, full mass hierarchy, inertia, mission integration, takeoff model, or propulsion workspace was added by M9.1.

Independent verification is in [`docs/PROPULSION_BENCHMARKS.md`](docs/PROPULSION_BENCHMARKS.md), [`docs/validation/m9_1_propulsion_benchmarks.json`](docs/validation/m9_1_propulsion_benchmarks.json), [`docs/validation/m9_1_propulsion_benchmarks.csv`](docs/validation/m9_1_propulsion_benchmarks.csv), and [`docs/validation/m9_1_propulsion_benchmarks.svg`](docs/validation/m9_1_propulsion_benchmarks.svg). The dedicated runner passes 8/8 manufactured cases; maximum absolute difference is `7.275957614183426e-12`, maximum relative difference is `2.8848584951120767e-16`.

Final verification: `npm.cmd run typecheck` passed; `npm.cmd test` passed with 274 tests across 48 files; `npm.cmd run build` passed. The production build retains the pre-existing large-main-chunk warning. M8.6 rectangular/closed-shell torsion failures and unresolved Case B/C comparisons remain unchanged. M10.5 and M11.5 remain mandatory future public-release gates.

## M9.2 checkpoint - electric motor, ESC and battery modeling - 2026-12-10

M9.2 is complete for its bounded electric-component scope. Versioned motor, ESC, cell/pack, endurance, integrated-powertrain, shared-battery, and mass-accounting contracts are in [`src/domain/propulsion.ts`](src/domain/propulsion.ts), with pure numerical evaluation in [`src/engineering/electricPropulsion.ts`](src/engineering/electricPropulsion.ts). The motor path supports compatible-SI KV/KT conversion and non-ideal equivalent-circuit evaluation; the map path is bounded and provenance-aware. ESC battery-side current remains distinct from motor-side current. Battery pack scaling, SOC-dependent OCV/resistance maps, internal-resistance sag, stable constant-power solving, reserve termination, and shared-battery demand summation are explicit.

The existing Performance workspace now contains a focused electric powertrain inspector in [`src/components/ElectricPropulsionWorkspace.tsx`](src/components/ElectricPropulsionWorkspace.tsx). It evaluates a supplied RPM/shaft-torque point using a labeled manufactured compatibility fixture and does not migrate the authoritative aircraft schema or feed M4 sizing. Physical manufacturer applicability references and the no-physical-validation boundary are recorded in [`docs/validation/m9_2_physical_reference_sources.md`](docs/validation/m9_2_physical_reference_sources.md).

M9.2 adds 15 focused tests and 10 independent benchmark cases A-J. `npm.cmd run benchmark:m9.2` passes 10/10 with maximum absolute error `4.547473508864641e-13` and maximum relative error `1.885927934327858e-16`.

## M9.3 checkpoint - fixed-pitch propeller maps and coupled electric operating points - 2026-12-10

M9.3 is complete for its bounded fixed-pitch and steady-state electric coupling scope. Versioned source-aware contracts and imports in [`src/domain/propulsion.ts`](src/domain/propulsion.ts) and [`src/engineering/propellerPerformance.ts`](src/engineering/propellerPerformance.ts) support UIUC static/forward-flight text and documented generic CSV forms. The evaluator preserves static/forward separation, rejects extrapolation and disconnected gaps, supports irregular RPM/J coverage, and returns dimensional thrust, shaft power, absorbed torque, efficiency, disk loading and tip diagnostics with source/interpolation provenance.

The coupled solver in [`src/engineering/electricPropellerSolver.ts`](src/engineering/electricPropellerSolver.ts) composes the M9.2 analytical motor, ESC and battery models with the explicit effective command approximation `Vmotor,eff = d Vbus`. It records bus iteration history, torque/electrical/power residuals, connected RPM intervals, no-root/multiple-root/tangent-root, stale, unsupported and limit-violating states. Identical units can solve against one shared battery; heterogeneous shared-supply coupling remains explicitly unsupported. Installed thrust force/moment reuse is included, and the Performance workspace exposes the library, plots and diagnostics without migrating the authoritative aircraft schema or M4 aggregate sizing.

The traceable UIUC source manifest is [`docs/validation/m9_3_propeller_sources.json`](docs/validation/m9_3_propeller_sources.json); raw source text is not redistributed. Independent benchmark cases A-J are in [`src/validation/m9_3Benchmarks.ts`](src/validation/m9_3Benchmarks.ts) and the JSON/CSV/SVG artifacts under [`docs/validation/`](docs/validation/). `npm.cmd run benchmark:m9.3` passes 10/10 with maximum absolute error `0.0007642186183147714`; the withheld UIUC interpolation assessment is within its predeclared 2% threshold at 1.01% CT and 0.33% CP error. The analytical equilibrium recovers `4482.135 rpm` against `4482.134 rpm`, with torque residual `-3.04e-7 N m`. The integrated browser showed the traceable library, a supported UIUC map, a converged static operating point at `3862 rpm`, zero displayed torque/electrical residuals, and explicit unsupported/no-root diagnostics for insufficient forward-map coverage and the illustrative forward coupling. These are source-recovery, manufactured-equation and interpolation-assessment results; no complete physical powertrain validation or APC computational comparison is claimed. M9.4 is complete for its bounded steady-state scope; M9.5 remains owner-gated.
## M9.4 complete — piston-engine propulsion and fuel consumption

Added versioned piston contracts, bounded map/import evaluation, gearbox/fuel/energy accounting, M9.3 propeller coupling, multiple/no-root diagnostics, mass double-count protection, manufactured and manufacturer-reference fixtures, the piston Performance inspector with electric navigation, and reproducible benchmark artifacts. `npm.cmd run benchmark:m9.4`: **12/12 passed**; maximum absolute error `4.145848944217545e-6 N m` under `1e-4 N m` equilibrium tolerance. The model is steady-state only and does not replace authoritative aircraft mass, alter M8.6 findings, start M9.5, or implement turbines/jets/full mission simulation.

## M9.5 checkpoint — component mass hierarchy, loading, CG and inertia

Continued on development from `7186bc953dd72bddde7e416365de22a7e7fd43b0`. Implemented the exact approved M9.5 mass-analysis scope without starting M9.6:

- Versioned, provenance/confidence-aware mass assembly/component contracts; physical ownership keys and leaf-only sums prevent structural double counting.
- Explicit empty/operating/loaded mass definitions, bounded operating/payload/fuel loads, unusable fuel, fixed installed battery mass, 3-D CG, configurable closure tolerance and unchanged authoritative aircraft mass.
- Body-aligned supplied tensors or declared point/box/sphere/cylinder intrinsic inertia, full signed parallel-axis aggregation at CG/reference, physical tensor validation and unavailable/unsupported inertia states.
- Supplied loading-case envelope with bounded user CG limits, case extrema and no invented safe limits.
- Opt-in adapters reusing M9.1 ledgers consumed by M9.2/M9.4; existing propulsion solvers/maps untouched.
- Performance inspector for hierarchy, source/confidence, positions, inertia, loading cases, closure, CG, plots, warnings and stale snapshots. Electric/piston/mass tab state is retained while mounted.
- 15 focused mass tests and 21 independent benchmark cases; deterministic JSON/CSV/SVG generation and exact artifact-reproduction checks.

Browser evidence is in [VALIDATION.md](docs/VALIDATION.md); the nominal snapshot closes at 1200 kg / CG x=3.0275 m. Fuel/payload changes, explicit primitive inertia, invalid negative mass, stale edits/source refresh, user CG limits and electric/piston navigation were exercised.

Evidence is manufactured analytical verification and existing propulsion regression, not physical aircraft mass/inertia validation. Sampled cases do not prove a continuous CG envelope; fuel CG and primitive dimensions are fixed per model. No mission/sizing feedback, aircraft schema replacement or structural/VLM equation change is introduced. M8.6 findings and future M10.5/M11.5 remain preserved.
M9.5 acceptance: **329 automated tests passed across 56 files**. Typecheck and production build passed (existing large-bundle advisory only). All dedicated M9.1–M9.5 benchmark commands passed; M9.5 is **21/21**, maximum absolute and nonzero-relative fixture error **0**. Reproduction command: `npm.cmd run benchmark:m9.5:export`; normal benchmark mode checks committed artifact equality. A development-server refresh interrupted one late browser control lookup; reopening Performance → Aircraft mass & loading recovered it and source-classification/confidence editing was verified. No browser gate remains unresolved. M9.5 is complete for the documented scope; M9.6 has not started.
