# AeroForge product and engineering requirements

## Purpose and scope

This specification defines the portfolio MVP and the contracts that preserve a path to the long-term multidisciplinary platform. The initial supported class is a conventional, subsonic, fixed-wing propeller aircraft or UAV. AeroForge provides conceptual/preliminary estimates only. It must not imply airworthiness, certification, validated CFD/FEA, or safe real-world operation.

Priority: **P0** is required for a releasable MVP, **P1** is desired if it does not threaten P0 gates, and **P2** is a post-MVP stretch goal. Status is **implemented**, **partial**, or **planned** based on the 2026-11-26 repository audit.

## System-wide requirements

| ID | Requirement | Priority | Status | Verification |
|---|---|---:|---|---|
| SYS-001 | Use a versioned, serializable aircraft/project schema shared by geometry, analyses, UI, persistence, and exports. Provide explicit migrations. | P0 | Partial | Schema round-trip and migration tests |
| SYS-002 | Store physical quantities in SI units; label UI conversions; document axes, signs, reference points, and angle conventions. | P0 | Partial | Unit and frame contract tests |
| SYS-003 | Keep domain types, pure engineering calculations, rendering, state, and UI separable. Rendering meshes must not be the sole engineering definition. | P0 | Partial | Architecture review and dependency checks |
| SYS-004 | Every analysis result shall include model/version, inputs or design revision, assumptions, warnings, validity status, convergence metadata where applicable, and source provenance. | P0 | Partial | Constraint and sizing contracts plus M4.5 benchmark traceability; older result types still need migration |
| SYS-005 | Reject non-finite, physically invalid, or topologically invalid inputs before dependent analysis; do not silently invent missing coefficients. | P0 | Partial | Boundary/property tests |
| SYS-006 | Deterministic calculations shall reproduce from the same versioned project and run settings. Optimization randomness shall use recorded seeds. | P0 | Partial | Repeat-run equality tests |
| SYS-007 | The UI shall distinguish user inputs, illustrative defaults, estimated values, imported data, unavailable results, and validated results. | P0 | Partial | UX review and accessibility tests |
| SYS-008 | Long computations shall not block interactive editing; solver cancellation/progress and Web Worker or service boundaries shall be available when justified. | P1 | Planned | Responsiveness and cancellation tests |
| SYS-009 | The browser MVP shall operate without accounts, payments, databases, AI APIs, or required Python services. | P0 | Implemented | Clean local and deployed smoke tests |

## Functional requirements

### Mission and preliminary sizing

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| MIS-001 | Define payload, crew, range/endurance, cruise speed/altitude, stall speed, climb, ceiling, takeoff/landing, reserve, and propulsion type with units. | P0 | Partial |
| MIS-002 | Plot applicable wing-loading versus power/thrust-loading constraints and identify feasible regions and the selected design point. | P0 | Implemented | M4.3 |
| MIS-003 | Iterate takeoff mass, empty mass, energy/fuel, wing area, and installed power to a reported residual or an infeasibility result. | P0 | Implemented | M4.4 |
| MIS-004 | Preserve the source, applicability range, and uncertainty of empirical sizing correlations. | P0 | Partial | M4.4 uses explicit user inputs and provenance; sourced statistical correlations remain planned |
| MIS-005 | Generate a stale-aware, non-destructive provisional geometry candidate from converged sizing while preserving unsupported constraints and requiring user review. | P0 | Implemented | M4.6 |

### Parametric geometry

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| GEO-001 | Edit and render wing, fuselage, horizontal tail, and vertical tail from shared mathematical parameters with live derived metrics. | P0 | Implemented |
| GEO-002 | Support multi-section lifting surfaces with section span/chord/sweep/dihedral/twist/airfoil and continuous loft validation. | P0 | **Implemented (M5.5 conventional scope):** schema-v2 wing plus component-v1 horizontal/vertical tail station editing, lofting, references, and validation are complete; unconventional tails remain planned |
| GEO-003 | Define aerodynamic references and analysis discretization independently of render tessellation. | P0 | **Implemented and independently verified (M5.7 conventional neutral scope):** deterministic mean-camber panels, refinement invariance, exact station/control boundaries, panel frames/references, topology/orientation diagnostics, render separation, published-dimension comparison, and stale detection pass; deflected lattices and the VLM solver remain planned |
| GEO-003A | Define control surfaces and reject overlaps or invalid hinge geometry. | P1 | **Implemented (M5.4 conventional scope):** aileron, plain flap, elevator, and rudder definitions, operation modes, bounds/overlap validation, parent-derived hinge geometry, rigid deflection visualization, and geometric properties; aerodynamic effectiveness and complex high-lift devices remain planned |
| GEO-004 | Support generalized fuselage stations for noncircular cross-sections; nacelles, gear, and arbitrary configurations are P2. | P1 | **Implemented (M5.5 fuselage scope):** circular, elliptical, and superelliptical stations, closed loft, geometric volume/wetted area/centroid, migration, and editor are complete |
| GEO-005 | Provide standard views, orbit/pan/zoom, axes, and geometry diagnostics. | P0 | Implemented |

### Aerodynamics

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| AER-001 | Retain the documented ISA/manual-density and analytical finite-wing/parabolic-polar model as a fast comparison model. | P0 | Implemented |
| AER-002 | Import airfoil coordinates and polar tables with Reynolds number, Mach, transition settings, source, and license metadata. | P0 | **Implemented (M6.1):** versioned Selig/Lednicer/CSV geometry and CSV/XFOIL polar imports, raw provenance, explicit unknowns, library UI, and geometry selection |
| AER-003 | Interpolate only inside supported polar domains unless explicit, warned extrapolation is selected. | P0 | **Implemented (M6.2):** deterministic alpha/Re/Mach interpolation with strict compatibility, incomplete-grid, convergence, metadata, and out-of-domain reporting; no extrapolation |
| AER-004 | Inspect and compare supported airfoil geometry and sectional aerodynamic data. | P0 | **Implemented (M6.3):** geometry metrics, comparison overlays, gap-aware plots, sampled summaries, operating-point integration, and traceable CSV export |
| AER-005 | Independently verify airfoil data processing and document future VLM integration readiness. | P0 | **Implemented (M6.4):** independent geometry/interpolation/atmosphere/performance benchmarks, published reference ingestion audit, and M7 boundary/readiness documentation |
| AER-006 | Provide independently verified, versioned ideal vortex elements with documented frames, signs, units, singularity policy, and numerical limitations. | P0 | **Implemented (M7.1):** finite, semi-infinite, horseshoe, superposition, scale-aware validity, and analytical/invariance/scaling benchmarks pass |
| AER-006A | Construct a current neutral conventional fixed-wake ring topology and no-penetration influence matrix with deterministic identifiers and structured numerical validity. | P0 | **Implemented (M7.2):** shared-edge topology, trailing-only `+x` wake, row-major matrix, boundary vector, size cap, and independently derived small matrices |
| AER-006B | Solve the circulation system with pivot/residual diagnostics and recover documented preliminary inviscid distributed forces, moments, wind-axis coefficients and strip loads. | P0 | **Implemented (M7.3):** partial-pivot LU, physical-edge strengths, signed near-field loads and analytical verification; full aerodynamic validation remains open |
| AER-007 | Compute geometry-sensitive attached-flow forces, moments, and span loads with a documented VLM and panel-convergence controls. | P0 | **Implemented for documented preliminary scope (M7.5):** numerical results, visualization, mesh studies and limited experimental comparisons; moment sensitivity and physical limitations remain |
| AER-008 | Keep profile/viscous drag and stall treatment separate from inviscid VLM; never present VLM as stall-capable CFD. | P0 | Planned |
| AER-009 | CFD coupling, transonic flow, unsteady aerodynamics, and aeroelasticity are P2. | P2 | Planned |

### Structures and materials

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| STR-001 | Preserve the current constant-EI cantilever as a transparent benchmark model. | P0 | Implemented |
| STR-002 | Map aerodynamic and inertial loads to spanwise structure while demonstrating force/moment equilibrium. | P0 | **Partial (M8.3):** actual M7/M8.2 aerodynamic load cases and fixed-root beam reactions/equilibrium are implemented; weight, gravity, inertia and maneuver cases remain excluded |
| STR-003 | Model spanwise spar/wing-box properties and calculate stress, deflection, and margins for declared load cases. | P1 | **Partial (M8.4):** revision-bound M8.1 stiffness, M8.2/M8.3 response, member normal stress, signed torsional shear, explicit plate-buckling screening and preliminary yield/ultimate/shear checks are implemented; current wingbox transverse shear, complete von-Mises, certification allowables and continuous peak proof remain excluded |
| STR-004 | Compare traceable material candidates by density and allowables; keep safety factors/load factors explicit. | P0 | **Partial (M8.4):** provenance-aware isotropic materials, separate allowables, required safety factor, factor-of-safety and margin fields exist; candidate ranking and certified allowables remain planned |
| STR-005 | Detailed buckling, fatigue, joints, composites, modal response, and general FEA are P2. | P2 | Planned |

### Propulsion

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| PRO-001 | Calculate required shaft power, available excess power, energy-based endurance, and range using explicit efficiencies. | P0 | Implemented |
| PRO-002 | Represent electric and fuel propulsion with distinct mass, energy, reserve, and derating models. | P0 | Implemented for bounded M9 component/steady-budget scope; supplied validity limits and distinct reserve/ownership preserved; physical coverage remains limited |
| PRO-003 | Import and interpolate propeller/motor/engine maps with domain checks and source metadata. | P0 | Partial | M9.1 provenance-aware bounded interpolation plus M9.2 motor, M9.3 propeller and M9.4 engine contracts; full data coverage remains limited |
| PRO-004 | Size installed power/thrust and energy/fuel capacity across mission operating points. | P0 | Partial: M4.4 preliminary sizing plus M9.6 finite equipment selection across declared steady operating points and durations; full mission simulation remains unsupported |

### Weight, CG, and inertia

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| WGT-001 | Sum component mass and longitudinal moments and report mismatch with authoritative takeoff mass. | P0 | Implemented |
| WGT-002 | Support a component hierarchy, loading cases, CG envelope, and empty/operating/takeoff mass definitions. | P0 | Implemented (M9.5): bounded explicit loading snapshots, supplied-case envelope, user limits and closure diagnostics |
| WGT-003 | Estimate or accept inertia tensors with source and confidence, and apply the parallel-axis theorem consistently. | P1 | Implemented (M9.5): body-aligned supplied tensors or explicit primitive assumptions; missing inertia remains unavailable |
| WGT-004 | Feed consumable mass changes back into mission CG and performance. | P1 | Partial: M9.6 proposed start/end fuel mass, CG/inertia and start-mass demand; continuous mission trajectory remains unsupported |

### Stability and performance

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| STA-001 | Calculate horizontal-tail volume, neutral point, and static margin with declared supplied assumptions. | P0 | Implemented |
| STA-002 | Solve longitudinal trim and elevator/control authority with residual and limit reporting. | P1 | Planned |
| STA-003 | Calculate directional/lateral static derivatives where supported and record derivative provenance. | P1 | Planned |
| STA-004 | Produce linear longitudinal and lateral-directional modes only when complete, validated derivative/inertia inputs exist. | P2 | Planned |
| PER-001 | Calculate point drag/power, climb, range/endurance, and maneuver limits with applicability warnings. | P0 | Partial |
| PER-002 | Add takeoff/landing, climb/ceiling, turn performance, gust envelope, and plotted optima. | P0 | Planned |
| PER-003 | Integrate ordered mission segments with changing time, distance, altitude, mass, and energy/fuel. | P0 | Planned |

### Simulation and controls

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| SIM-001 | Integrate rigid-body 6-DOF Newton–Euler equations using documented frames and normalized quaternions. | P2 | Planned |
| SIM-002 | Initialize from trim, support scripted controls/disturbances, and export time histories. | P2 | Planned |
| SIM-003 | Demonstrate integrator convergence and canonical invariants; flag aerodynamic table excursions. | P2 | Planned |
| FCS-001 | Model actuator/sensor limits and deterministic sampled-data control. | P2 | Planned |
| FCS-002 | Tune and assess PID stability augmentation/autopilot loops with time/frequency metrics and saturation visibility. | P2 | Planned |
| FCS-003 | LQR, gain scheduling, and Monte Carlo robustness follow validated baseline controls. | P2 | Planned |

### Optimization

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| OPT-001 | Register bounded design variables, objectives, constraints, scaling, model versions, and run settings. | P0 | Planned |
| OPT-002 | Run parameter sweeps and sensitivity studies, showing feasible and invalid candidates distinctly. | P0 | Planned |
| OPT-003 | Run a bounded single-objective search and re-evaluate the reported optimum through the normal analysis pipeline. | P1 | Planned |
| OPT-004 | Pareto, surrogate, robust, and distributed optimization are P2. | P2 | Planned |

### Persistence, export, reporting, and deployment

| ID | Requirement | Priority | Status |
|---|---|---:|---|
| EXP-001 | Save/load versioned project JSON locally with validation and migration; never execute imported content. | P0 | Planned |
| EXP-002 | Export selected tables/time histories as CSV and tessellated geometry as STL/OBJ with units and axes. | P0 | Planned |
| EXP-003 | Generate a printable engineering report containing inputs, configuration, results, models, warnings, evidence, and software version. | P0 | Planned |
| EXP-004 | STEP/IGES and native CAD feature export are P2 and may require a service or specialized library. | P2 | Planned |
| DEP-001 | Publish a reproducible static build with CI, HTTPS, security headers, error handling, and no secrets in the client. | P0 | Planned |
| DEP-002 | Provide at least one versioned example project and benchmark walkthrough. | P0 | Planned |

## Quality attributes and release thresholds

- **Correctness:** P0 benchmark tolerances in the validation plan pass; conservation/residual checks are visible.
- **Performance:** ordinary edits update the viewport and fast metrics within 100 ms on the reference development machine; long analyses show progress and do not freeze the UI for more than 200 ms.
- **Reliability:** invalid inputs produce actionable diagnostics, not NaN/Infinity or stale results.
- **Accessibility:** keyboard navigation, visible focus, semantic labels, non-color-only status, and WCAG 2.1 AA contrast for primary workflows.
- **Compatibility:** current stable Chrome, Edge, and Firefox desktop; responsive layout remains usable at 1280×720.
- **Maintainability:** strict TypeScript, pure engineering functions where practical, focused tests, no undocumented model constants, and model docs updated with code.
- **Security/privacy:** local-first MVP, safe file parsing, dependency audit, CSP-compatible deployment, no uploaded design data or telemetry without explicit disclosure and consent.
- **Performance budget:** initial compressed JavaScript target below 500 kB where practical; code-split Three.js and advanced solvers; document justified exceptions.

## M7.6 requirements and restrictions

Sectional profile drag is optional, traceable and incomplete-data-safe. It must preserve the inviscid circulation solution, use compatible M6 polar metadata and ISA/Sutherland conditions, distinguish geometric/inferred angles, reject extrapolation and ambiguous branches, and expose strip/surface/lifting-surface coverage. Combined drag is not total aircraft drag. Nonlinear viscous iteration, stall, compressibility, wake relaxation, fuselage/interference drag and structural coupling remain excluded.

## MVP exclusions

The 12-week MVP excludes certification compliance, general-purpose CAD, arbitrary aircraft configurations, viscous/transonic CFD, nonlinear stall/departure, high-fidelity FEA, flutter/aeroelasticity, fatigue/life prediction, real-time pilot training, hardware-in-the-loop, production autopilots, collaboration/accounts, and claims of global optimization. These may be researched only after their dependencies and validation evidence exist.

## Change control

The owner is chief engineer and approves scope, engineering correlations, reference datasets, and release claims. A requirement may enter the MVP only with an identifier, acceptance test, dependencies, validation method, and schedule trade. Failed validation narrows or removes a capability claim; coefficients are not tuned solely to match a target.

## M8.6 structural verification requirements

- Independent analytical section, beam, stress and elastic plate-buckling references must be recorded separately from production equations.
- Actual M7-derived load cases must preserve source provenance and report normalized force/moment conservation and beam equilibrium residuals.
- Structural refinement must keep the aerodynamic source fixed and report successive changes for displacement, rotation, internal response, stress and margins where supported.
- External solver comparison and experimental validation must be labeled separately from analytical verification and may remain pending with documented reproduction instructions.
- Missing transverse shear, complete equivalent stress, certified allowables, nonlinear buckling and external validation must remain explicitly unsupported.

## Approved future public-release requirements

- **M8.8:** after M8.7 and before M9, audit all supported workspaces for functional reliability and immediately improve broken behavior, control simplicity, navigation and error reporting.
- **M10.5:** after M10 and before M11, improve aircraft visual realism while keeping verified computational geometry separate from rendering geometry.
- **M11.5:** after M11 and before M12, deliver a unified UI/UX system, guided design workflow, beginner/advanced modes, tutorials, engineering dashboards, project management, accessibility and user acceptance testing.

M8.8, M10.5 and M11.5 are mandatory public-release requirements. They are approved roadmap scope only and are not implemented by M8.6.

## M8.7 requirements status

M8.7 requirements are satisfied for the bounded preliminary scope: actual M8.1 member/material mass integration, separate modeled structural mass versus existing aircraft component assumptions, structural CG and material totals, explicit gravity/inertial source contracts, load-case provenance, six-component conservation diagnostics, beam/stress reuse and focused automated verification. Full aircraft mass/inertia, trim, gust, landing, aeroelastic and experimental validation remain out of scope.

## M8.8 requirements status

M8.8 is satisfied for the bounded application-reliability scope: all supported workspaces are inventoried in [`FUNCTIONAL_AUDIT.md`](FUNCTIONAL_AUDIT.md), navigation follows the approved workflow, planned workspaces remain clearly disabled, render failures are contained, project persistence limitations are explicit, structural prerequisites are visible, fine-mesh prerequisite errors are actionable, and browser evidence distinguishes numerical completion from WebGL and manual-export limitations. No new structural formulation or external validation claim is introduced. M9.1 is now complete only for its documented numerical-foundation scope.

## M9.1 requirements status

M9.1 is satisfied for the bounded propulsion numerical-foundation scope: independently versioned electric/piston propeller architecture, explicit installations and coordinate conventions, shaft/electrical/energy accounting, propeller coefficient conversions, ideal actuator-disk references, atmosphere-bound operating conditions, provenance-aware bounded map interpolation, and a non-double-counting component-mass interface are implemented and independently benchmarked. Detailed motor, controller, battery, propeller, piston-engine, aircraft-mass hierarchy, operating-point, mission, takeoff, and interactive-sizing behavior remains outside M9.1.

## M9.2 requirements status

M9.2 is complete for its bounded electric component scope: compatible-SI motor equivalent-circuit evaluation, bounded motor maps, ESC loss/current/voltage limits, explicit cell-to-pack scaling and mass modes, internal-resistance sag, constant-current/constant-power SOC endurance, single-unit and shared-battery accounting, component mass ownership, physical source provenance, independent A-J benchmarks, and a focused Performance-workspace inspector. M9.3 is complete for its bounded fixed-pitch propeller and steady-state coupling scope. M9.4 is complete for bounded piston modeling, including the M9.6 BSFC unit correction. M9.5 mass analysis, M9.6 sizing/workflow integration and M9.7 independent verification are complete for documented bounds. M9.7 additionally closes demonstrated shared-source/root-scan defects without changing governing equations.

## M9.3 requirements status

M9.3 is complete for its bounded fixed-pitch propeller and steady-state electric coupling scope: traceable UIUC source manifests, supported UIUC/generic imports, static and forward-flight maps, bounded irregular RPM/J interpolation, dimensional propeller performance, effective controller command coupling, safeguarded equilibrium solving, root/limit/stale diagnostics, identical shared-battery solving, installed thrust-force/moment reuse, workspace plots and A-J evidence. BEM, blade design, CFD, structural/noise models, slipstream/VLM interaction, variable-pitch dynamics, takeoff/mission integration, heterogeneous shared-supply solving and complete physical validation remain outside M9.3.
## M9.4 piston propulsion requirements

| ID | Requirement | Status |
|---|---|---|
| PRO-005 | Versioned piston contracts for rated power/RPM, torque, limits, fuel/BSFC, mass/location, gearbox, map bounds and provenance. | Implemented |
| PRO-006 | Bounded static/forward engine–propeller equilibrium with gearbox loss, root diagnostics and limit states. | Implemented |
| PRO-007 | kg/h and L/h fuel flow, duration consumption, reserve endurance, energy and mass ownership. | Implemented; constant point only |
| PRO-008 | Piston inspector while preserving electric propulsion and legacy aircraft mass. | Implemented |
| PRO-009 | Manufacturer/reference/fixture distinctions and no unsupported extrapolation. | Implemented |

Turbine/jet, detailed engine-cycle/thermal, full mission simulation and M9.5 mass hierarchy remain out of scope.

## M9.5 acceptance boundary

WGT-002 and WGT-003 are implemented for the approved component hierarchy, bounded snapshot loading, empty/operating/loaded mass definitions, mass closure, 3-D CG, supplied-case envelope, intrinsic inertia inputs/primitive estimates and parallel-axis aggregation. Provenance/confidence, ownership, validity bounds, stale results and unsupported frames remain explicit. WGT-004 mission feedback and integrated sizing/workflow coupling remain outside M9.5. No authoritative aircraft-mass replacement is automatic.

## M9.7 acceptance boundary

TR-007 and the bounded PRO-01/PRO-02/WGT-01 roadmap gates are independently verified: supplied operating points either pass or expose infeasibility; bounded map/source checks, power/energy/reserve closure, explicit mass ownership, configured authoritative closure, reproducible CG/loading cases and signed parallel-axis inertia pass. The final [gate ledger](M9_CLOSEOUT.md) records 98 independent cases and actual development/production exports. M9.1–M9.7 are accepted within these documented bounds. Broader PRO-004/WGT-004 full-mission functionality remains explicitly partial; no full mission, automatic mass overwrite, hardware qualification or measured-aircraft validation is inferred from M9 acceptance.
