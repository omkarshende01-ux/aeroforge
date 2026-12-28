# AeroForge verification and validation plan

## Purpose

Verification asks whether AeroForge implements its stated equations and contracts correctly. Validation asks whether a model is adequate for a declared use and regime. A passing software test does not make a conceptual model flightworthy. Every released result must name its model, validity range, assumptions, provenance, and evidence level.

Evidence levels:

- **V0 — unverified:** proposed or implemented without an independent check; not releaseable as an engineering result.
- **V1 — unit verified:** equations, invariants, boundaries, and error handling pass focused tests.
- **V2 — benchmark verified:** agrees with an independent analytical, textbook, published, or trusted-tool case within a declared tolerance.
- **V3 — cross-validated:** agrees across multiple configurations or against suitable experimental/public data with uncertainty discussed.

The portfolio MVP requires V2 for its primary reference workflow and at least V1 for all exposed branches. V3 is desirable but is not a certification claim.

## Audited current evidence — 2026-11-26

| Area | Existing evidence found | Level | Limitation |
|---|---|---:|---|
| Geometry/metrics | Independent rectangular, trapezoidal, multi-section and asymmetric reference-property cases; editor history; local/global section transforms; cosine profile blending; quarter-chord invariance; closure, winding and finite topology; invalid topology and v1 migration | V2 for analytical reference properties; V1 for editor and section loft | No external CAD comparison, generalized tail stations, mesh round-trip, or actual wetted-area benchmark |
| Atmosphere | 1976 Standard Atmosphere source plus independent 3000 m and boundary regressions | V2 | Troposphere only; altitude is treated as geopotential in the implemented equation |
| Analytical aerodynamics | Independent coefficient/force formulas, span-load symmetry/tip behavior, CLmax warning | V1 | No numerical span-load integral test, sweep correction, polar data, or external aero benchmark |
| Vortex elements | Independent infinite-line, finite-segment, semi-infinite, horseshoe, sign, superposition, invariance, scaling, symmetry, far-field, and singular/invalid benchmarks | V2 for ideal element mathematics | Full aerodynamic convergence and external wing validation remain open |
| Fixed-wake influence system | Independently integrated one- and two-panel matrices, shared-edge strength cancellation/differences, mirrored and asymmetric geometry, tails, transforms, freestream scaling, and invalid/singular/stale cases | V2 for declared fixed-wake assembly | No rigorous condition number, aerodynamic convergence, or external wing validation |
| Circulation and preliminary inviscid loads | Pivoted and manufactured linear systems, independently calculated single-panel circulation/Kutta–Joukowski force, reference translation, scaling, symmetry, fin sideslip and strip/component conservation | V2 for bounded analytical checks | Conditioning proxy is not a condition number; near-field drag and full-aircraft predictions require mesh convergence and independent published-case validation |
| Mass/CG | Independent four-component mass-moment calculation | V1 | Longitudinal CG only; no hierarchy, envelope, or inertia |
| Mission constraints/performance | Independent stall, cruise, climb, and service-ceiling values plus exact boundaries and failure cases | V2 | No takeoff, changing mass, wind, or segment mission integration |
| Preliminary sizing | Closed-form electric/fuel mass, energy, reserve, wing, and power benchmarks; convergence matrix; NASA TERA direct sizing sanity check | V2 for declared equations | Published full-aircraft mass/battery closure not reproduced; NASA case has a higher-fidelity battery/mission model |
| Propulsion M9.1 foundation | 8 manufactured electrical, shaft, propeller-coefficient, actuator-disk, installation-moment, interpolation, and legacy-regression cases | V2 for declared equations | No physical propeller, motor, battery, engine, map, takeoff, mission, or aircraft-mass validation claimed |
| Propulsion M9.2 electric modeling | 10 manufactured motor, map, ESC, battery, endurance, integrated, and shared-battery cases | V2 for declared equations and conservation bookkeeping | Manufacturer references are applicability evidence only; no physical motor/ESC/battery validation claimed |
| Propulsion M9.3 maps and coupled solver | 10 source-recovery, irregular interpolation, withheld UIUC assessment, analytical equilibrium, coupled electrical, and shared-battery cases | V2 for bounded map/interpolation and declared steady-state equations | Exact source recovery is not independent validation; no complete physical powertrain validation claimed |
| Static stability | Independent tail-volume/neutral-point/static-margin calculation | V1 | Relies on supplied derivatives; no trim or lateral/dynamic modes |
| Structures | Elliptical-load root shear/moment compared with analytical values | V1/V2 | Constant EI; no self-weight/torsion/buckling/material library/load-transfer evidence |
| Build quality | Typecheck, 200 tests across 29 files, production build, M5.7 independent geometry audit, and M7.3 circulation/load audit complete successfully on Windows | V1/V2 geometry and bounded analytical checks | Existing Vite main-chunk warning remains; CI/clean-clone evidence is still planned |

The current suite contains 246 passing tests across 40 test files. Detailed M4.5 evidence and source links are recorded in `BENCHMARKS.md`; the independently reproducible M5.7 geometry ledger is in `GEOMETRY_BENCHMARKS.md`; M7.1–M7.4 formulation and results are in `VLM_METHOD.md`. M7.5 evidence and scope limits are in `VLM_BENCHMARKS.md`; M7.6 closeout evidence is below. This count is inventory, not proof of completeness. Each release must reproduce tests and build from a clean checkout and record tool versions and environment.

## Validation process

1. Define the intended use, supported domain, inputs, outputs, frames, signs, and failure behavior.
2. Cite the governing method and data source, including edition/version and license.
3. Create an independent expected result before or separately from implementation.
4. Set absolute/relative tolerances from method order, discretization, and source uncertainty—not from the observed discrepancy.
5. Test nominal, boundary, invalid, symmetry, conservation, and convergence cases.
6. Record actual result, residual, environment, commit, model version, status, reviewer, and unresolved discrepancy.
7. Expose validity/convergence failures to users and reports. Never tune undocumented coefficients merely to hit a benchmark.

## M9.1 current checkpoint addendum

The full regression suite currently passes 274 tests across 48 files. M9.1 adds 8 manufactured propulsion benchmark cases and 12 focused propulsion numerical/contract tests. The benchmark ledger is [`PROPULSION_BENCHMARKS.md`](PROPULSION_BENCHMARKS.md), with JSON/CSV/SVG evidence under [`docs/validation/`](validation/). Maximum absolute difference is `7.275957614183426e-12` and maximum relative difference is `2.8848584951120767e-16`. These are analytical verification results, not physical propulsion validation. The existing M8.6 external restrictions, M8.8 usability findings, and mandatory M10.5/M11.5 gates remain unchanged.

## M9.2 current checkpoint addendum

M9.2 adds 15 focused electric propulsion tests and 10 standalone benchmark cases A-J. The benchmark runner passes all 10 cases with maximum absolute error `4.547473508864641e-13` and maximum relative error `1.885927934327858e-16`. Evidence is stored in [`docs/validation/m9_2_electric_propulsion_benchmarks.json`](validation/m9_2_electric_propulsion_benchmarks.json), [`docs/validation/m9_2_electric_propulsion_benchmarks.csv`](validation/m9_2_electric_propulsion_benchmarks.csv), and [`docs/validation/m9_2_electric_propulsion_benchmarks.svg`](validation/m9_2_electric_propulsion_benchmarks.svg). The physical source boundary is [`docs/validation/m9_2_physical_reference_sources.md`](validation/m9_2_physical_reference_sources.md). These remain manufactured numerical verification results; no physical performance validation is claimed.

## M9.3 current checkpoint addendum

M9.3 adds UIUC Volume 1/4 source manifests, 10 focused propeller/import/solver tests, and 10 benchmark cases. `npm.cmd run benchmark:m9.3` passes 10/10. Exact source recovery is separated from the withheld 5007 RPM interpolation assessment; the latter has 1.01% CT and 0.33% CP relative error under a predeclared 2% threshold. The integrated solver benchmark recovers `4482.135 rpm` against the independent analytic `4482.134 rpm` reference with torque residual `-3.04e-7 N m`. No APC computational comparison or complete matched physical motor-propeller-battery validation is claimed. Source metadata are in [`docs/validation/m9_3_propeller_sources.json`](validation/m9_3_propeller_sources.json) and result artifacts are in [`docs/validation/m9_3_propeller_benchmarks.json`](validation/m9_3_propeller_benchmarks.json), [`docs/validation/m9_3_propeller_benchmarks.csv`](validation/m9_3_propeller_benchmarks.csv), and [`docs/validation/m9_3_propeller_benchmarks.svg`](validation/m9_3_propeller_benchmarks.svg).

## Test layers

- **Unit and property tests:** pure equations, dimensions, monotonicity, symmetry, conservation, and invalid-input handling.
- **Numerical verification:** solver residual, condition warning, grid/time-step refinement, observed convergence, and repeatability.
- **Integration tests:** shared project revision propagates consistently through geometry, aero, structures, weight, stability, propulsion, and performance.
- **Golden workflow:** versioned reference aircraft/mission, saved project, selected plots/tables, report manifest, and exports.
- **Independent benchmark:** hand calculation, spreadsheet, analytical result, published dataset, or trusted external tool with matched definitions.
- **UI/deployment tests:** accessible input/error behavior, cross-browser smoke, safe import, public build, performance, and rollback.

## Phase validation matrix

### 1. Mission requirements and preliminary sizing

- Rectangular/trapezoidal wing-loading constraint calculations against hand solutions.
- M4.3 stall benchmark independently evaluates `0.5*rho0*Vs,max²*CLmax`.
- M4.3 cruise benchmark independently evaluates `CL`, `CD`, `D/W`, propulsive `P/W`, and shaft `P/W` without calling the shared power helper.
- M4.3 climb benchmark independently adds `ROCmin/eta_p`; service ceiling verifies the FAA 100 ft/min conversion.
- Exact power and stall boundary points pass; immediately lower power or higher W/S points fail. Manufactured crossing curves verify interpolated constraint intersections.
- An excessive but valid climb requirement produces no evaluated-feasible region in the plotted domain.
- Invalid efficiency/input cases return an invalid versioned result; takeoff remains not evaluated and prevents an overall feasible label.
- W/S and shaft P/W aviation conversions have independent one-unit benchmarks and round-trip tests.
- A complete textbook/published sizing case with matched propulsion and empirical assumptions remains required before authoritative automatic geometry application.
- Mass closure from two separated initial guesses; report iteration residual and convergence rate.
- Deliberately infeasible stall/climb/takeoff combinations must return no feasible region.
- Energy/fuel and reserve balances must close within 0.1% for deterministic cases.
- M4.4 independently checks the closed component mass sum, signed mass/energy residuals, `S=W/(W/S)`, and `P_installed=(P/W)*W`.
- Electric storage mass is checked from effective shaft-specific energy; fuel mass is checked independently from brake-specific fuel consumption. Both include reserve as unavailable total capacity.
- Two separated initial masses converge to the same solution within twice the requested tolerance. A one-iteration budget returns non-converged, and an energy mass fraction at least one returns infeasible.
- Missing propulsion properties, invalid iteration controls, non-finite design points, and M4.3-infeasible points return incomplete or infeasible without fabricated outputs.
- Area, power, energy, specific-energy, and fuel-consumption conversions have independent aviation-unit benchmarks or round-trip tests.
- M4.5 independently verifies all preceding equations with a versioned fixture and declared tolerances; see `docs/BENCHMARKS.md`.
- M4.5 compares direct wing/power sizing against NASA's published TERA MTOW, wing area, and motor power. Battery fraction is context only and is not fitted because the NASA source uses a materially higher-fidelity mission and battery model.
- M4.6 provisional generation is verified for the trapezoid identities `S=b(cr+ct)/2`, `AR=b²/S`, and `lambda=ct/cr`; required area and selected aspect/taper are reproduced to floating-point tolerance.
- Candidate isolation tests prove the source design is unchanged and unsupported configuration values are preserved. Constraint statuses, including unevaluated takeoff and mission-indeterminate, are copied without promotion.
- Fingerprint regressions cover mission/design revision, sizing-output, aspect-ratio, and taper changes. Non-converged, revision-mismatched, incomplete, non-finite, and out-of-bound inputs are blocked.
- M4.6 remains blocked from authoritative or automatic application. It validates only candidate transformation and isolation, not full-aircraft geometry, packaging, structures, stability, propulsion integration, or mission feasibility.

### M9.1 propulsion and aircraft-mass foundation

- RPM/rad/s, shaft power/torque, zero-speed, electrical power, series efficiency, constant-power energy, and independent power-history integration are verified with analytical cases.
- Propeller `J`, `CT`, `CP`, `CQ`, dimensional recovery, `CP=2 pi CQ`, static/forward-flight applicability, ideal actuator-disk thrust/power, induced velocity, and zero-speed limits are independently checked.
- Thrust-vector orientation uses the existing `+x` aft convention; eccentric and asymmetric installation forces/moments are checked with independent cross products.
- Operating conditions reuse the existing ISA atmosphere; simplified rotational/helical tip diagnostics are tested without imposing universal Mach limits.
- Map records validate provenance, finite values, duplicate coordinates, dimensions, bounds, exact-point recovery, linear/bilinear interpolation, missing-cell rejection, and out-of-range rejection. Evaluation retains map revision and interpolation bounds.
- Propulsion mass entries preserve ownership, physical locations, entered/estimated/calculated source class, incomplete-category state, and legacy double-counting warnings. Existing aircraft mass and M8.7 modeled structural mass are not replaced.
- `npm.cmd run benchmark:m9.1` passes 8/8 manufactured cases; maximum absolute difference is `7.28e-12`, maximum relative difference is `2.88e-16`. This is analytical verification, not physical propulsion validation.

### 2. Advanced parametric geometry

- M5.1 rectangular check: `b=10 m`, constant `c=2 m` requires `S=20 m²`, `AR=5`, `MAC=2 m`, and quarter-chord `0.5 m` aft of its leading edge.
- M5.1 trapezoid check: `b=12 m`, `cr=2 m`, `ct=1 m` requires `S=18 m²`, `AR=8`, and `MAC=14/9 m`; zero sweep requires `x_LE,MAC=0` and `x_MAC/4=7/18 m` for a root leading edge at zero.
- M5.1 multi-section check independently sums half-wing panels `(y,c)=(0,4),(2,3),(5,1)`: `S=26 m²`, `AR=100/26`, and `MAC=113/39 m`. Section areas and sweeps are checked separately.
- M5.1 asymmetric check uses `(-4,2),(0,3),(6,1)` and requires `b=10 m`, `S=22 m²`, `AR=100/22`, and `MAC=7/3 m`; independent port/starboard dihedral signs produce upward tips without implicit mirroring.
- Spanwise manufactured interpolation verifies chord, leading edge, quarter chord, twist, and integrated height. Invalid ordering, zero/negative chord, broken adjacency, empty airfoil, and 90-degree dihedral are rejected.
- Schema-v1 migration must preserve the established 12 m trapezoid's area, AR, MAC, sweep-derived tip leading edge, dihedral, twist, airfoil, and placement. M4.6 regression tests must continue to reproduce candidate area/aspect/taper and state isolation.
- M5.2 station-operation tests cover insertion with analytical area/MAC preservation, duplicate/add/remove connectivity, station and section edits, supported sweep edits, symmetric-to-asymmetric expansion, independent asymmetric changes, and invalid chord/order/root-removal rejection.
- M5.2 store tests verify accepted edits update the authoritative design revision, undo restores the preceding validated wing, and reset restores the default schema-v2 geometry. Mesh-bound and vertex-count checks verify the viewport consumes the edited physical stations rather than a separate planform.
- M5.2 browser smoke covers station insertion and chord editing with immediate metric changes; top, side, and front views; dimension annotations; asymmetric conversion and port-side editing; actionable negative-chord rejection; airfoil selection; duplicate/remove; undo; and reset.
- M5.3 independently checks an untwisted rectangular section, swept/dihedral station placement, positive and negative twist, and exact quarter-chord invariance using the documented local-to-aircraft transform.
- M5.3 profile-transition tests compare every midpoint coordinate with the arithmetic mean of independently generated NACA 0012 and NACA 4412 cosine samples. Symmetric expansion and an unequal explicit asymmetric chain verify physical-ring endpoints without implicit mirroring.
- Every M5.3 loft triangle is checked for finite coordinates and nonzero area. Indexed cap faces must point toward `-y` at the port tip and `+y` at the starboard tip; computed vertex normals must remain finite. Render refinement is proven not to change analytical reference properties.
- M5.3 browser smoke covers independent NACA 4412 root/NACA 0012 tip selection, `+4 deg` root wash-in, `-6 deg` tip washout, section-curve display, chord/quarter-chord guides, twist annotations, asymmetric expansion, and reset. Span, projected area, AR and MAC remain unchanged when only profile/twist changes.
- M5.4 analytical cases verify rectangular and tapered control area, spanwise hinge interpolation on swept/dihedral/twisted geometry, exact hinge-axis preservation under Rodrigues rotation, consistent outward winding of mirrored closed skins, positive/negative linked command signs, differential and independent side operation, and horizontal/vertical-tail compatibility adapters.
- M5.4 invalid-definition cases reject out-of-parent spans, enabled overlap, and rigid controls crossing a wing station break. Neutral reset reproduces neutral vertices while leaving projected wing metrics unchanged. Store tests reject parent-wing changes that invalidate an attached control, and M4.6 regression preserves normalized control span coverage in resized candidate previews.
- M5.4 browser smoke covers aileron creation/selection, real-time differential deflection, live area/span/physical-angle feedback, invalid span rejection with an actionable message, neutral reset, plain-flap creation, and delete. The viewport shows distinct movable skins and hinge lines derived from the same engineering model.
- M5.5 cross-section benchmarks require `A_circle=pi d^2/4` and `A_ellipse=pi wh/4`. A 5 m by 2 m closed cylinder requires `V=5pi m^3`, centroid `x=2.5 m`, and closed area `12pi m^2`; radial refinement from 8 to 192 segments reduces the surface-area error. A dense 6 m ellipsoid station definition is compared with `4pi abc/3`.
- M5.5 editing and validation cases cover C1 midpoint interpolation, insert/duplicate/remove, ordered longitudinal stations, positive interior dimensions, jointly collapsed endpoints, circular dimension consistency, supported airfoils, and rejection of vertical-tail cant. The collapsed-tip fuselage mesh is checked for finite coordinates, valid indices, and exactly two incident triangles per undirected edge.
- M5.5 tail cases independently recover trapezoid area, aspect ratio, MAC, aerodynamic references, both tail moment arms, and `V_H`/`V_V`. Multi-panel insertion reuses the wing editor transformation and preserves analytical geometry on removal. Store tests verify fuselage/tail undo/reset and reject tail changes that invalidate attached elevators or rudders.
- Schema-v2 migration tests preserve the prior wing metrics, fuselage length/maximum diameter, tail spans, and control model. M4.6 regression verifies detached candidate fuselage and tail station arrays are deep copies. Existing sizing, aerodynamics, stability, structures, and mission tests remain green.
- M5.5 browser smoke covers fuselage insert and live volume/centroid changes, actionable negative-width rejection, undo recovery, horizontal-tail insertion and metric updates, vertical-tail live editing/reset, station cross-section display, and elevator/rudder preservation after compatible tail changes.
- The refined illustrative demonstrator asserts wing and horizontal-tail reference heights lie inside the interpolated fuselage envelope, the vertical-tail base lies within `0.08 m` of the local dorsal surface, and all three component definitions remain editable multi-station models. This verifies attachment consistency, not a structural joint or aerodynamic interference model.
- M5.6 rectangular panels recover `20 m²` for a `10 m × 2 m` wing at coarse and refined resolutions. One-panel chord cases place bound-vortex endpoints at `x/c=0.25` and collocation at `x/c=0.75`; all panel areas, local directions, and declared normals are finite and consistently oriented.
- Tapered multi-section tests preserve every physical station boundary and recover the analytical projected area. Independent cases cover sweep, dihedral, positive/negative twist, blended NACA camber, asymmetric port/starboard geometry, horizontal-tail `+z` normals, vertical-tail `+y` normals, uniform/cosine spacing, control span/hinge insertion, neutral-only deflection warnings, deterministic output, invalid settings/parent geometry, and design-revision staleness.
- M5.6 browser smoke generates the default 512-panel mesh (`128` wing, `256` horizontal tail, `128` vertical tail), regenerates the coarse 128-panel preset, toggles normals/collocation/bound vortices, changes selected surfaces, and proves an authoritative wing edit/reset marks the retained mesh stale. It does not validate a VLM solution because none is implemented.
- M5.7 independently recovers rectangular, trapezoidal, multi-section, asymmetric, tail, control, circle/ellipse, cylinder, and ellipsoid references without using production functions to create expected values. Analytical cases agree to roundoff; fine cylinder wetted-area and station-defined spheroid-volume errors are `0.02856%` and `0.02219%`.
- NASA NTRS 20220018375's documented untwisted, untapered OpenVSP wing is reproduced from its published `3.048 m` span and `0.7141 m` chord. The computed `2.1765768 m2` area differs from the separately rounded published `2.1767 m2` by `0.00566%`; the reconstructed quarter-chord differs by `0.06284%`, within the half-unit rounding implied by the published dimensions.
- Panel audit independently verifies corners, triangle areas, reference points, frames, normal magnitude/orientation, global increasing-span bound-vortex direction, deterministic ordering, shared-edge connectivity, station/control boundaries, trailing edges, neutral-control warnings, and degenerate rejection. Closed render loft station coordinates match the computational boundaries and remain watertight with finite normals.
- Geometric refinement uses 8/96/384 panels on a cambered, swept, twisted, dihedral wing. Three-dimensional mean-surface area converges `17.690472 -> 17.699828 -> 17.701057 m2`, while projected reference area remains invariant at `17.5 m2`. This is not aerodynamic convergence evidence.
- Full regression retains schema-v1/v2 migration, M4 sizing/candidate isolation and stale detection, geometry-edit mesh invalidation, and existing analysis-model limitations. One M5.7 correction prevents attached-control validation from throwing after invalid selected-parent geometry; it now returns a structured invalid-parent result.
- VLM geometry gate: pass for a neutral conventional first solver. M7 must still define wake topology, circulation sign, adjacency/strip construction, force/moment frames, and solver residual/convergence validation. Deflected lattices and unconventional configurations remain outside the verified scope.
- Multi-section volume and independent numerical-integration comparison remain planned because M5.1 defines a reference surface, not a closed wing volume model. Target relative error for later numerical comparisons remains below 0.1%.
- NACA symmetric/cambered section properties, cosine spacing, finite normals, winding, closure, section continuity, and mirrored topology.
- Translation/rotation/reference-frame invariance where applicable; render tessellation changes must not change analytical reference properties.
- Exported mesh reopens in an independent viewer with correct scale and axes.

### 3. Airfoil analysis and VLM

- M7.5 includes Jones NACA RM L52G18 lift-slope and owner-digitized finite-angle lift/moment screening at AR 2 and 3. Together with TM 1126 this uses two independent experimental publications. Source-supported moment-sign mapping and separate-direction CL/CDi convergence are documented; overlapping symbols, the limited final span refinement and moment sensitivity remain limitations. See `VLM_BENCHMARKS.md`.

- M7.5 evidence includes TM 1126 owner-checked normal-force values for two geometries from one experimental publication, Jones slope and finite-angle values from a second publication, AVL wing-tail and lift-slope comparisons, and an AR 5 strip-load comparison. Broader applicability beyond the documented cases remains unvalidated; see `VLM_BENCHMARKS.md`.

- M6.1 uses synthetic project-authored fixtures with declared non-experimental provenance to verify Selig, Lednicer, and coordinate CSV parsing; leading/trailing-edge identification; normalization; ordering; consecutive duplicate handling; and rejection of malformed, degenerate, crossing, nonfinite, or duplicated geometry.
- CSV and XFOIL polar fixtures verify exact tabulated recovery, missing coefficient preservation, convergence and transition metadata, multiple Reynolds groups, negative-drag/invalid-condition rejection, duplicate operating points, explicit moment reference/sign, raw-source retention, and source classification.
- Imported geometry is cosine-resampled through the same wing loft, render mesh, and thin analysis-mesh paths as generated NACA profiles. Station airfoil changes increment design revision and make retained meshes stale; referenced imported geometry cannot be removed.
- Full regression retains schema-v3 geometry, M4 sizing/candidate isolation, control surfaces, NACA lofting, and M5 computational geometry. M6.2 adds independently calculated exact, alpha, log-Reynolds, Mach, bilinear, incomplete-grid, convergence-gap, compatibility, provenance, stale-result, atmospheric, viscosity, Reynolds, Mach, and dynamic-pressure checks. These are sectional 2-D table evaluations, not aircraft aerodynamic solution benchmarks.
- M6.3 independently checks generated-airfoil thickness/camber metrics, sampled extrema, zero-lift interpolation, lift-slope fitting, segmented gap-aware plot data, and CSV provenance/status fields. Browser smoke coverage includes comparison controls, unavailable-data messaging, plot selection, and export preparation.
- M6.4 adds independent NACA 0012/2412/4415 geometry benchmarks, imported normalization/resampling checks, affine alpha/Re/Mach interpolation checks, ISA/Sutherland hand calculations, sampled-analysis checks, and a NASA/NACA 0012 published-table provenance fixture. The published table intentionally lacks row-specific Mach; its unsupported evaluation is a passing metadata-safety result, not an aerodynamic prediction comparison. Full details and tolerances are in `AIRFOIL_BENCHMARKS.md`.
- M7.1 independently verifies infinite-line reference behavior, a finite perpendicular segment, a semi-infinite ray, a complete horseshoe, positive/negative circulation, endpoint reversal, superposition, translation, rotation, inverse geometric scaling from `1e-150` through `1e150`, symmetric cancellation, finite far-field decay, zero circulation, collinear extensions, and singular/invalid inputs. Nominal analytical cases have maximum absolute error `4.1633e-17 m/s`; the maximum relative error across extreme scaling is `6.0549e-16`, within the declared `2e-13` extreme-scale tolerance. See `VLM_METHOD.md`.
- M7.2 independently checks a `-0.5150362148004839 1/m` single-panel coefficient and a hand-integrated two-panel matrix to `5e-13` absolute, as well as boundary conditions, shared-edge strengths, wake topology, symmetry, transforms, topology errors, singularity, and staleness. The 128/512 panel local assembly measurements and limitations are in `VLM_METHOD.md`.
- M7.3 checks pivoting, singular and near-singular cases, per-row residuals/backward error, closed-form single-panel circulation and force, zero/positive/negative incidence, freestream and density scaling, edge reconstruction, strip/component conservation, reference translation, negative-drag detection and fin/sideslip sign. A rectangular `AR=5` wing gives `CL=0.205429` versus the simple elliptic-loading lifting-line estimate `0.224399` at `alpha=0.05 rad`; this is a preliminary sanity check, not comprehensive aerodynamic validation.

- Polar parser exact-point recovery, interpolation manufactured solutions, domain boundary, and prohibited-extrapolation tests.
- Rectangular unswept wing lift-curve trend against lifting-line theory; elliptic loading induced drag approaches `CL²/(pi*AR)` for `e=1`.
- Symmetric geometry at zero sideslip: near-zero side force, rolling moment, and yawing moment.
- Panel refinements of at least three levels; define convergence on `CL`, `CDi`, `Cm`, and span load before accepting a default mesh.
- Compare one published wing and one full-aircraft case with OpenVSP/VSPAERO or another traceable reference using matched axes, wake, reference area, Mach, and boundary conditions.
- VLM must warn outside attached, predominantly subsonic flow and must not supply `CLmax` by itself.

### 4. Structures and materials

- Uniform point/distributed-load cantilever deflection, shear, moment, and stress against closed forms.
- Existing elliptical half-wing requirements: root shear `L/2`, root moment `L*b/(3*pi)`; require reaction/load balance within 0.5%.
- Variable-EI manufactured case and station-refinement study; deflection changes below the declared tolerance.
- Material records checked against named datasheets/handbooks, including temper/direction/environment where relevant.
- One independent spreadsheet or simple FEA beam comparison with identical supports and loads.

### 5. Propulsion sizing

- Exact recovery at map nodes; interpolation manufactured surface; explicit rejection/warning outside RPM, speed, altitude, and power domains.
- Shaft/propulsive/thrust power balance and efficiency bounded in `(0,1]`.
- Electric energy and peak-power limits checked independently; fuel case checked with a cited BSFC/SFC relation.
- Published propeller/motor/engine operating points reproduced within source uncertainty.

### 6. Weight, CG, and inertia

- Independent mass-moment table for empty and forward/aft loading cases.
- Parallel-axis theorem checks using point masses, rods, boxes, and cylinders.
- Component sum, authoritative takeoff mass, and consumable changes reconcile to configured tolerance.
- Coordinate translation changes inertia consistently and leaves mass invariant.

### 7. Static and dynamic stability

- Existing tail-volume/neutral-point/static-margin benchmark retained.
- Trim solve must report force/moment residuals; target normalized residual below `1e-6` for well-conditioned reference cases.
- Finite-difference aerodynamic derivatives compared with solver-reported derivatives across step sizes.
- Static sign trends: aft CG reduces longitudinal margin; increased tail volume increases margin within the model's domain.
- Post-MVP eigenvalues reconstructed from state matrices and compared with textbook longitudinal/lateral cases and nonlinear 6-DOF perturbations.

### 8. Flight performance and mission analysis

- Existing fixed-condition power, climb, endurance, range, and maneuver-limit tests retained.
- Drag/power curve minima checked analytically for a parabolic polar.
- Takeoff/landing constant-force cases checked against closed-form kinematics before variable-force integration.
- Climb integration and mission segment state checked at successively halved step sizes; totals equal segment sums.
- Published aircraft data used only with matched weight, atmosphere, configuration, power rating, and uncertainty.

### 9. Six-degree-of-freedom simulation

- Force-free translation, torque-free rotation, constant gravity, and constant-rate turn canonical cases.
- Quaternion norm maintained within `1e-10` or explicitly renormalized and reported.
- At least three time steps demonstrate convergence of attitude and position histories.
- Trim initial state remains near equilibrium without control input drift beyond tolerance.
- Small perturbations reproduce linear-mode frequency/damping near trim; optional JSBSim trajectory cross-check.

### 10. Flight controls

- Discrete controller unit tests, sample-time changes, saturation, rate limits, anti-windup, and sensor failure behavior.
- Linear loop gain/phase margins and closed-loop pole locations recomputed independently.
- Nonlinear step/disturbance tests meet declared rise time, overshoot, settling, and steady-state error without hidden saturation.
- Monte Carlo/parameter sweeps use recorded seeds and report failure rate, not only successful traces.

### 11. Multidisciplinary optimization

- Known unconstrained and constrained analytic functions; optimum and feasibility tolerance declared.
- Small aircraft trade space compared against exhaustive enumeration.
- Repeated run with identical version/seed reproduces evaluated candidates and selected design.
- Re-evaluate the optimum outside optimizer caching; no invalid/infeasible point can be labeled optimal.
- Sensitivities checked across perturbation sizes and against analytic gradients where available.

### 12. Export, reports, and deployment

- Golden project save/load and old-schema migration; numerical round-trip tolerance `1e-12` unless serialization format justifies otherwise.
- CSV units/headers inspected; STL/OBJ dimensions and axes checked after independent import.
- Report snapshot verifies design revision, inputs, model versions, assumptions, warnings, convergence, evidence, and software commit.
- Clean-clone test/typecheck/build, dependency/license review, CSP/security headers, safe malformed-file imports, and no client secrets.
- Chrome/Edge/Firefox smoke tests, keyboard/accessibility audit, responsive 1280×720 check, and deployment rollback exercise.

## Release gates

### Milestone gate

- New or changed equations are documented and independently reviewed.
- Focused tests, typecheck, and production build pass in the supported environment.
- Validation ledger contains source, expected result, tolerance, actual result, status, and reviewer.
- Result UI/report exposes assumptions, warnings, validity, and convergence.
- Interfaces and saved-project migration are reviewed before integration.

### Portfolio MVP gate

- All P0 requirements are traced to passing evidence.
- The reference mission runs end-to-end from requirements through report/export.
- Primary workflow reaches V2; every exposed optional branch reaches at least V1.
- No unresolved severity-1 correctness, security, data-loss, or accessibility defect.
- Known limitations, dataset licenses, model versions, and the VLM contingency decision are published.

## Benchmark ledger template

| Field | Required content |
|---|---|
| Benchmark ID | Stable ID linked to requirement and test |
| Intended claim | Exact capability being supported |
| Inputs/configuration | Values, units, axes, options, discretization |
| Reference | Source, edition/version, URL/DOI where applicable, license |
| Independent expected result | Value/curve and derivation method |
## M7.6 sectional coupling evidence

Manufactured analytical polar data are used only to verify numerical behavior: Reynolds/Mach operating conditions, exact constant and variable `q CD dS` strip sums, unique CL inversion, ambiguous-branch rejection, missing-data/partial-coverage handling, profile/induced bookkeeping and airfoil-library revision invalidation. These fixtures are explicitly synthetic and are not experimental aerodynamic validation. The default-aircraft inviscid regression remains `CL/CDi = 0.454621/0.00761401` at 128 panels and `0.465109/0.00836239` at 512 panels when coupling is disabled; the one-way layer does not mutate circulation.

The closeout fixture [m7_6_manufactured_full_coverage_polar.csv](../src/validation/fixtures/m7_6_manufactured_full_coverage_polar.csv) is a deliberately manufactured, synthetic table—not measured or experimental data. It covers Re `250,000`–`4,000,000`, Mach `0.14`–`0.16`, and alpha `-30`–`30` degrees. Import it twice in the Airfoil Library: assign it to `NACA 2412` with dataset ID `M7.6-MANUFACTURED-NACA2412`, then to `NACA 0012` with dataset ID `M7.6-MANUFACTURED-NACA0012`. For both imports choose CSV, source classification `Computational`, source `M7.6 manufactured verification fixture (synthetic; not experimental)`, quarter-chord/positive-nose-up moment conventions, and retain the fixture filename. Do not classify either import as Experimental.

Owner browser procedure: use the default design, then open **Geometry → Empennage → VERTICAL** and set `vertical-tail-break leading edge x` and `vertical-tail-tip leading edge x` to `6.55 m` (the root value), leaving all three vertical-tail stations assigned to `NACA 0012`. This temporary demonstration geometry removes the default vertical-tail sweep rejection; it does not change the M7.6 compatibility rule or the M7.5 baseline. Set airspeed to `50 m/s`, altitude to `0 m`, sideslip to `0 deg`, keep the default wing references, select the `coarse` mesh, enable **one-way sectional polar coupling**, leave **Polar datasets** empty (all compatible), and run the single point at alpha `4 deg`. The imported Re/Mach brackets are compatible with this operating point; no Mach metadata is invented and no extrapolation is permitted. The completed result must show `coverage: complete`, supported strips equal to total strips, finite positive profile-drag force and `CDp`, and finite combined lifting-surface drag through `CD = CDi + CDp`. Confirm the sectional plots for local Re, inferred sectional angle, sectional CL, sectional profile CD, profile drag per unit span, and profile drag by span are populated. Confirm the result and exports retain the synthetic source name, dataset IDs, operating conditions, geometry/mesh/library revisions and coverage/unsupported-strip fields. This fixture demonstrates the coupling path only; it is not physical profile-drag validation.

For manual export inspection, after the completed result is visible use each enabled **Export JSON** and **Export summary/panels/strips/components/sweep CSV** button once. In the browser download location, open the files with a text editor or spreadsheet and verify non-empty structured content: JSON includes `profileDrag`, `coverage`, `profileDragCoefficient`, strip statuses and provenance; strips CSV includes per-strip `CDp`/profile-drag fields and dataset provenance; summary/components/sweep files retain coefficients and conditions. The automated download-event workflow previously timed out and is not acceptance evidence; do not repeat it. If a browser prompts for a download location, accept it and inspect the saved file manually.

No traceable compatible physical polar dataset is currently bundled for the default mixed-surface, finite-Reynolds and Mach-qualified demonstration. The NASA/NACA reference table remains intentionally ineligible where row-specific Mach is absent; no Mach values are inferred. Physical profile-drag validation therefore remains an explicit limitation. M7.5 experimental VLM evidence and equations are unchanged.

## M8.1 structural materials and section evidence

The M8.1 benchmark suite is implemented in [`structuralMaterials.test.ts`](../src/engineering/structuralMaterials.test.ts), [`structuralSections.test.ts`](../src/engineering/structuralSections.test.ts), and [`structuralWingBox.test.ts`](../src/engineering/structuralWingBox.test.ts). It independently derives expected material consistency, primitive areas/inertias, parallel-axis translation, product inertia, principal moments, mass, `EA`, circular/annular Saint-Venant constants, uniform closed-cell torsion, variable-thickness `GJ`, variable-material `GJ`, airfoil-envelope constraints, mixed-material neutral-axis behavior, span interpolation, and stale-parent rejection. The expected values are analytical fixtures; no expected value is generated by calling the same production function under test.

The M8.1 scope is property calculation only. No structural stress, deflection, factor-of-safety, load-transfer, reaction, certification, or physical material-validation claim is made. Illustrative material fixtures are labeled as such and do not establish design allowables.

The M7.6 audit regression in [`m7_6SectionalCoupling.test.ts`](../src/validation/m7_6SectionalCoupling.test.ts) independently checks that a supported sectional profile-drag vector has negative projection on the freestream and points opposite the aircraft-axis freestream components. Existing M7.3 tests continue to cover Kutta–Joukowski, wind-axis, moment-translation, and sideslip signs. No M7 aerodynamic equation was changed.

## M8.2 aerodynamic-to-structural load-transfer evidence

The manufactured transfer suite in [`structuralLoadTransfer.test.ts`](../src/engineering/structuralLoadTransfer.test.ts) independently checks eccentric forces, pure couples, all six wrench components, interior interpolation, coarse/fine station distributions, root/tip boundaries, out-of-span reporting, swept/tapered/dihedral/twisted frames, port/starboard orientation, reference-point translation, duplicate physical-edge aggregation, missing/stale results, and manufactured sectional profile drag. The profile-drag fixture is user-supplied synthetic data and is not physical validation.

The actual default-aircraft suite in [`m8_2StructuralLoadTransfer.test.ts`](../src/validation/m8_2StructuralLoadTransfer.test.ts) runs the unchanged M7 solver at 128 panels (4×4) and 512 panels (8×8), at `alpha=+4°`, `alpha=-4°`, and `beta=3°`. It reproduces the M7 positive-AoA inviscid regressions `CL/CDi = 0.4546211245/0.0076140149` and `0.4651094019/0.0083623856`. All cases transfer only main-wing physical-edge loads into independent port/starboard structural branches; normalized force and moment residuals are below `3.3e-14`, with zero unmapped or rejected contributions. The known M7 solver warning status is retained and is not converted to success.

Machine-readable benchmark values are retained in [`m8_2_load_transfer.json`](validation/m8_2_load_transfer.json), with representative port/starboard spanwise station-force plots in [`m8_2_spanwise_loads.svg`](validation/m8_2_spanwise_loads.svg). These artifacts support load-transfer conservation and provenance claims only; they do not claim beam response, structural equilibrium with weight/reactions, stress, deflection, margins, certification, or material allowables.

## M8.3 variable-stiffness beam evidence

The M8.3 suite in [`structuralBeam.test.ts`](../src/engineering/structuralBeam.test.ts) independently checks local element assembly for axial stiffness, both bending axes, nonzero product-of-inertia coupling, variable endpoint stiffness, Saint-Venant torsion, symmetry, positive-definiteness rejection, and missing-torsion rejection. Actual load cases consume the unchanged M8.2 transfer contract for the default aircraft at 128 and 512 panels, positive and negative angle of attack, and asymmetric sideslip. A fixed 128-panel aerodynamic source is also solved with three and seven structural stations to expose structural discretization sensitivity. Each result checks both port/starboard branches, fixed-root response, global force/moment closure, free/interface residuals, nonnegative strain energy, external-work consistency, stale rejection, and profile provenance/coverage metadata.

The retained beam artifacts are [`m8_3_structural_beam.json`](validation/m8_3_structural_beam.json), [`m8_3_structural_beam.csv`](validation/m8_3_structural_beam.csv), and [`m8_3_tip_deflection.svg`](validation/m8_3_tip_deflection.svg). The manufactured profile case is synthetic contract coverage, and the box/material inputs are illustrative. These tests verify deterministic numerical implementation and conservation; they do not validate real material allowables, stress, failure, certification, shell/solid FEA, or aeroelastic behavior.

## M8.4 structural stress evidence

The focused suite in [`structuralStress.test.ts`](../src/engineering/structuralStress.test.ts) contains six tests: independent axial/pure-bending/biaxial/product-coupling recovery; rectangular `VQ/(It)`; signed Bredt–Batho torsion; elastic plate buckling; allowable/utilization/factor-of-safety/margin and missing-data behavior; plus actual M7-to-M8.3 recovery. Actual aerodynamic cases cover 128 panels at positive angle of attack, negative angle of attack and sideslip, and 512 panels with manufactured sectional-profile provenance. All cases reproduce the supplied M8.3 axial and both bending resultants to relative error below `4.21e-15`.

The 512-panel profile case is deliberately `partial` at the load-case level and `warning` at the beam level because unsupported profile strips are retained as incomplete source coverage. The stress result preserves that provenance and is `incomplete`; no unsupported profile contribution, transverse shear, von-Mises value, missing allowable or continuous peak is fabricated. The actual case ledger and plot are [`m8_4_structural_stress.json`](validation/m8_4_structural_stress.json), [`m8_4_structural_stress.csv`](validation/m8_4_structural_stress.csv), and [`m8_4_structural_stress.svg`](validation/m8_4_structural_stress.svg). Material values are illustrative and the buckling panel dimensions are explicit analytical inputs, not certification allowables or physical FEA validation.

| Tolerance | Absolute/relative and rationale |
| Actual result | Value/curve, residual, convergence |
| Environment | Browser/OS/runtime/tool versions |
| Software | Commit and model/schema version |
| Status/reviewer | Pass/fail/limited, date, reviewer |
| Discrepancy/limitations | Open difference and effect on claim |

The ledger is release evidence. A benchmark failure changes the implementation or narrows the claim; it is never hidden by changing a tolerance after observing the result.

## M8.6 independent structural verification

Final external-solver status: CalculiX CCX 2.24 executed Cases A-C from `C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe`, which is outside `PATH`. Case A measured translations, reactions, fitted transverse/end-moment rotations and nominal normal stresses pass their declared gates. Solid rectangular torque twist is limited at 14.1461% relative difference; a supplemental explicit thin-wall shell torque attempt is retained as `fail_model_or_mesh_review` at 99.9981% relative difference. Case B/C execution and equilibrium are preserved, but no mathematically identical AeroForge production model exists for direct matched acceptance. See [`caseA_comparison.json`](validation/m8_6_external/caseA_comparison.json), [`caseA_thinwall_torsion_comparison.json`](validation/m8_6_external/caseA_thinwall_torsion_comparison.json), and [`rotation_recovery.json`](validation/m8_6_external/rotation_recovery.json). This remains independent numerical verification, not experimental validation.

M8.6 evidence is catalogued in [`STRUCTURAL_BENCHMARKS.md`](STRUCTURAL_BENCHMARKS.md). It separates analytical property/stress/buckling checks, fixed-aerodynamic-source structural mesh convergence, executed CalculiX comparison evidence, experimental evidence and physical applicability. External inputs, raw outputs, version information, comparisons and mesh refinement are retained under [`validation/m8_6_external/`](validation/m8_6_external/). The independent analytical reference and actual coupled/convergence artifacts are [`m8_6_analytical_reference.json`](validation/m8_6_analytical_reference.json) and [`m8_6_coupled_benchmarks.json`](validation/m8_6_coupled_benchmarks.json); the dedicated independent test is [`m8_6StructuralVerification.test.ts`](../src/validation/m8_6StructuralVerification.test.ts).

Analytical gates pass at relative `1e-10`; actual coupled force/moment and beam equilibrium residuals are below `1e-8`; 8/16/32/64-element structural refinement shows two consecutive sub-1% changes for primary global response quantities. Case A external translational/reaction comparisons pass the declared screening criteria. Case B/C external execution and equilibrium evidence are retained, but matched AeroForge response, rotational-output and nominal-stress acceptance remain pending. Experimental sources are applicability-only and do not support a quantitative validation claim.

## Approved future public-release milestones

M8.8 is scheduled after M8.7 and before M9 for application reliability and immediate usability improvements; its bounded audit evidence is recorded below. M10.5 is scheduled after M10 and before M11 for advanced aircraft geometry and visual realism with separate computational and rendering geometry. M11.5 is scheduled after M11 and before M12 for professional UI/UX redesign and workflow integration. M10.5 and M11.5 remain approved future requirements and are not implemented here.

## M8.6 targeted torsion and matched external validation status

The original rectangular B31 torque comparison remains failed at `14.1461%`; the supplemental closed-shell comparison remains failed at `99.9981%`. A separately constructed homogeneous circular solid shaft isolates load application and rotation extraction and passes at `0.7806%` twist difference and `0.7228%` nominal torsional-stress difference at the 16-element axial mesh. Full details and raw evidence are in [docs/validation/m8_6_external/](validation/m8_6_external/), especially [torsion_diagnosis_comparison.json](validation/m8_6_external/torsion_diagnosis_comparison.json) and [caseA_circular_shaft_comparison.json](validation/m8_6_external/caseA_circular_shaft_comparison.json).

The supported AeroForge default wingbox and current 128-panel VLM station wrenches were independently exported, then used to construct variable-section Case B and physical shell/beam Case C models without importing AeroForge `EI` or `GJ`. Both remain pending/failed for acceptance because global response is outside the unchanged 5% threshold, external refinement is not converged, and mixed shell/beam nominal stress extraction is not yet comparable. No production equation was changed and no quantitative experimental validation is claimed.

## M8.7 validation status

M8.7 mass and preliminary load-case integration is implemented and focused unit verification passes. The modeled mass source is the actual M8.1 wing-box geometry/material contract; the result distinguishes modeled main-wing structural mass from the existing aircraft component mass model. Gravity, translational inertia, source scaling, branch ownership and equivalent nodal force/couple conservation are explicit. The Structural workspace controls are integrated without a full UI redesign.

The M8.6 restricted continuation gate remains open only for the documented obvious-consistency audit: retained Case B/C unit, wrench and reference-axis checks show no established production defect, and no additional external solver campaign is claimed. Rectangular and closed-shell torsion remain failed; matched Case B/C remains unresolved. See [`m8_7_restricted_gate.json`](validation/m8_7_restricted_gate.json). No quantitative experimental validation is claimed.

## M8.8 functional audit evidence

The supported-workspace inventory, browser procedures, issue severities, environment limits and retest states are recorded in [`FUNCTIONAL_AUDIT.md`](FUNCTIONAL_AUDIT.md). The operator-facing workflow is [`USER_GUIDE.md`](USER_GUIDE.md). The audit found no reproducible P0/P1 supported-workspace defect. It verified the approved navigation order, local/unsaved project disclosure, active-workspace error containment, actionable VLM matrix-limit reporting, an actual 512-panel browser result (`CL=0.465109`, `CDi=0.00836239`) and a compatible structural completion. WebGL availability and manual file-content inspection remain explicitly limited/pending in the audit; no automated download-event timeout is presented as export evidence.
## M9.4 evidence boundary

M9.4 combines manufacturer rating references in [`m9_4_engine_sources.json`](validation/m9_4_engine_sources.json), independent analytical contracts in [`m9_4Benchmarks.ts`](../src/validation/m9_4Benchmarks.ts), and manufactured fixtures for bounded maps/root topology. `npm.cmd run benchmark:m9.4` passes 12/12 cases and emits JSON/CSV/SVG artifacts. No complete engine map, flight-test comparison, altitude-validation claim, transient/thermal model or mission-range prediction is made.

## M9.5 mass hierarchy verification and browser evidence

The approved M9.5 mass/CG/inertia scope is independently verified by [aircraftMass.test.ts](../src/engineering/aircraftMass.test.ts) and [m9_5Benchmarks.ts](../src/validation/m9_5Benchmarks.ts). All 21 cases A–U pass with exact fixture agreement; tolerances are max(1e-9 absolute, 1e-10 relative). JSON/CSV/plot reproduction is checked by the benchmark gate. Normalized supplied-tensor physical-realizability tolerance is 1e-10. These are manufactured analytical and regression fixtures, not physical validation.

Browser verification on the shared local app (1440×1000) exercised:

- Nominal legacy snapshot: loaded 1200 kg, CG x=3.0275 m, empty/operating 1030 kg for installed battery selection, closure PASS. Inertia correctly unavailable until explicit assumptions were entered.
- Component edit invalidates old numbers/plot points. A -1 kg airframe produces INVALID with no dependent mass/inertia outputs; restoring 600 kg recovers.
- Explicit point masses plus a 600 kg, 2×4×6 m uniform airframe box produce complete tensors: CG Ixx=2600, Iyy=3096.1925, Izz=2096.1925 kg m².
- Explicit fuel selection and 125 kg fuel load: loaded 1075 kg, CG x=3.0191 m, mass mismatch -125 kg; authoritative mass stays 1200 kg.
- No-payload case: 1030 kg, CG x=3.0650 m. Optional user bounds produce within-limits classification and the displayed bounds rectangle.
- Changing authoritative takeoff mass marks results stale; calculating against an old source remains STALE until explicit legacy refresh. Reference mass was restored to 1200 kg.
- Electric and piston inspectors remain available; piston default still reports CONVERGED-ADMISSIBLE. Switching tabs preserves the mass draft/case.

The initial page's old development server had stopped (connection refused); restarting the local Vite server restored browser automation. That startup issue was resolved before the checks above. No flight, physical weighing or certified CG-envelope claim is made. M8.6 unresolved external findings remain unchanged.
## M9.6 integrated sizing acceptance — 2026-12-28

Evidence and equations: [benchmark ledger](PROPULSION_BENCHMARKS.md), [method](PROPULSION_METHOD.md), [M9 audit](M9_CLOSEOUT.md). Thirty independent benchmark cases and eighteen focused sizing tests cover both propulsion types, budgets, reserve, ownership, mass/CG/inertia, support boundaries, conservation, stale inputs and regressions. Constant-OCV SOC refinement checks 3 versus 7 samples; arbitrary-map continuous SOC convergence is not established.

Browser verification used the shared local Vite page at 1440×1100:
- Electric integrated sizing: static command .4, 10 s, 20S1P/2P candidates both feasible; 780.850/782.250 kg proposals, lighter 1P recommendation; approximately 74.612 J shaft, 685.519 J source and 610.907 J losses.
- Reserve changed to 1: stale values suppressed and export disabled, then INVALID after Calculate; restored .2 returns COMPLETE.
- Piston static command .1: approximately 5209.4 RPM, 4.319 N thrust, .080 N m, 43.564 W shaft; no authoritative 1200 kg mass overwrite.
- Forward 10 m/s using the selected static/single-RPM UIUC fixture explicitly reports no admissible root rather than fabricated thrust.
- Mass tab airframe draft 600→601 kg invalidates sizing; recalculation adds 1 kg to the proposal and leaves authoritative mass unchanged.
- Full analytical piston JSON import: COMPLETE, CG x 1.01405→1.00773 m; Iyy 6.114→6.063 kg m²; fuel load .11545 kg and .01309 kg reserve plus .05 kg unusable; mass residual zero to displayed precision.
- Electric/piston/mass/sizing navigation retains local controls. Existing standalone workspaces are not replaced.
- Standalone electric inspector remains SUPPORTED at its existing prescribed point (43.9 A motor, 2094 W shaft, 2411 W battery-terminal output). Standalone piston remains converged near 5209 prop RPM and 4.3 N, with corrected small-fixture flow displayed as 0.01 kg/h. Mass calculation returns 1200 kg loaded, CG x=3.0275 m and closure PASS; missing intrinsic inertia remains unavailable. Re-import/recalculate after the final revision-handling edit again returns the analytical piston CG/inertia above.

JSON/CSV export buttons generated verified Blob contents: JSON included exact versioned request, result, selected piston candidate and start/end CG; CSV contained unit-labelled headers and one analytical data row. The integrated browser's download-event wait timed out for both formats: actual downloaded-file delivery is **not verified**. Practical alternative verified the exact generated payloads, and committed artifact serialization is tested reproducibly. Temporary export instrumentation was restored/removed. Initial stopped-server connection and occasional HMR lookup timeouts were recovered by restarting/reopening Performance, not reported as passing browser actions.

This is analytical/manufactured/source-recovery evidence, not physical powertrain or aircraft validation. The BSFC unit correction and supported-edge electric root regression are explicitly included. M9.7 remains a separate required phase-verification gate; unresolved M8.6 external/experimental findings are unchanged.
## M9.7 independent verification and final bounded M9 acceptance

Baseline:78620b4c1df32fe1b29d48da6abeb24cda97f099, development,2026-12-28. [Acceptance ledger](M9_CLOSEOUT.md), [source manifest](validation/m9_7_sources.json), [benchmark evidence](PROPULSION_BENCHMARKS.md).

**98/98 independent M9.7 cases pass**; full suite **448 tests /59 files**, typecheck and production build pass. All dedicated M9.1–M9.7 runners pass. The build retains only its existing large-chunk advisory. Standard evidence export reproduces JSON, CSV, SVG and provenance JSON exactly. Independent expected equations/tables are not computed by production functions.

Demonstrated findings and disposition:
1. Shared light-load root absent although the ideal common-bus closed-form root exists: **fixed**, using supported-edge bracket refinement; direct and shared cases retested.
2. Different physical batteries accepted as a single common source: **fixed**, with explicit shared battery/SOC/map/atmosphere compatibility rejection.
3. The M9.6 corrected BSFC conversion and single-unit light-load regression both pass. No new governing equation, VLM or structural change is made.

### Development and production browser execution

Executed [reproducible local Playwright/Edge harness](../scripts/m9_7_browser_verification.mjs) against Vite development5173 and the newly built production preview4173. Each environment passes **15 checks**, records **zero uncaught page errors**, and observes/saves/reads **four actual download files**. Reports: [development](validation/m9_7_browser_development.json), [production](validation/m9_7_browser_production.json). Each file entry records its observed path, size, suggested name and SHA-256 after content inspection. These are actual saved downloads, not simulated Blob/export initiation.

Checks cover electric prescribed/static equilibrium and plot marker; forward unsupported coverage; piston equilibrium, throttle changes, fuel/endurance and invalid altitude; nominal mass closure, two-case CG plot, invalid/stale mass, explicit point/box inertia (Iyy3096.19 kg m²), no-payload1030 kg; electric/piston candidate budgets; invalidreserve/stale exports; live mass-draft changes; imported analytical CG/inertia; stale imported revision; navigation and unchanged1200 kg authoritative mass. Export JSON contains the exact versioned request/result and correct propulsion type; CSV has unit-labelled headers and data rows. Imported analytical piston CG x1.01405→1.00773 m and Iyy6.114→6.063 kg m² are checked.

The integrated shared browser retained a stopped old server/WebSocket-error history initially; the local dev server was restarted. The dedicated headless Edge harness bypassed the earlier integrated-browser download-event limitation and verified filesystem delivery in **both** builds. The M9.6 historical download-delivery limitation is therefore resolved for these workflows.

Reproduce (PowerShell, from project root): install `playwright` into an external temporary tooling folder; set `AEROFORGE_PLAYWRIGHT_MODULE` to that folder's `node_modules/playwright`. No application dependency is added. Default browser is locally installed Microsoft Edge; override `AEROFORGE_BROWSER_EXE` for another Chromium executable. Run `node scripts/m9_7_browser_verification.mjs http://127.0.0.1:5173 development` and the corresponding4173 production command with servers running. Reports are runtime evidence (timestamp/browser version), not byte-for-byte benchmark snapshots.

Optional manual spot-check: Performance→Integrated sizing→Calculate; export JSON/CSV and inspect downloaded files; set reserve1 to see stale thenINVALID; restore. Open Aircraft mass & loading and calculate/alter a component; return to sizing and verify stale suppression. Import the committed analytical piston request and recalculate. No mandatory browser workflow remains unverified in the executed harness. Other browsers/mobile, physical systems and arbitrary configurations are not certified.

M9 is accepted **only for the approved M9.1–M9.7 bounded software scope**. Physical validation and a new external-solver comparison are not claims or required gates. M8.6 failed/unresolved external findings remain unchanged; M10.5/M11.5 remain future requirements. M10 may be considered next by the owner; it is not started here.
