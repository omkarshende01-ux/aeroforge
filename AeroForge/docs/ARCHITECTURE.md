# Proposed architecture

## M8.1 structural property boundary

## M9.1 propulsion numerical boundary

`domain/propulsion.ts` defines independently versioned architecture, installation, operating-condition, map-provenance, result-state, and component-mass contracts without changing the authoritative aircraft geometry schema. `engineering/propulsionArchitecture.ts` validates supported electric-motor-propeller and piston-engine-propeller references and preserves unsupported/reserved types as explicit states. `engineering/propulsionMechanics.ts` owns SI shaft mechanics, electrical/series efficiency accounting, energy integration, legacy aggregate audit, thrust-vector force/moment assembly, ISA-backed operating conditions, and simplified tip-speed diagnostics. `engineering/propellerNumerics.ts` owns nondimensional propeller conversions and limited ideal actuator-disk references. `engineering/propulsionMaps.ts` owns bounded, provenance-retaining interpolation and rejects extrapolation/incomplete cells. `engineering/propulsionMass.ts` owns the partial propulsion component mass ledger and double-counting guard. These modules do not depend on React, Three.js, Zustand, or a manufacturer database. M9.4–M9.7 remain separate milestones.

## M9.2 electric boundary

`engineering/electricPropulsion.ts` adds the motor, ESC, battery, endurance, integrated/shared-powertrain, and component-mass computations as a pure numerical boundary over the M9.1 contracts. The Performance workspace consumes a manufactured fixture through `components/ElectricPropulsionWorkspace.tsx`; it does not write component data into `AircraftDesign` or alter aggregate M4 sizing. Shared battery ownership is explicit at the evaluation call, and independent energy sources are not inferred. M9.3 composes these models only through the separate coupled solver boundary below.

## M9.3 propeller and coupled boundary

`engineering/propellerPerformance.ts` owns source-aware propeller imports, dataset validation, static/forward map evaluation, irregular RPM/J interpolation and dimensional coefficient conversion. `engineering/electricPropellerSolver.ts` owns the bounded coupled scalar solve, effective command approximation, battery/ESC coupling, root diagnostics, identical shared-battery solve and installed thrust-wrench reuse. `validation/m9_3PropellerFixtures.ts` retains selected source observations with UIUC URLs/checksums while raw source files remain outside the repository. The Performance workspace remains the only UI integration point; no authoritative aircraft schema or M4 aggregate path is migrated.

`domain/structures.ts` defines version-1 isotropic material and revision-bound structural geometry contracts. `engineering/structuralMaterials.ts` validates provenance-aware material records and derives `G` only from the isotropic identity when justified. `engineering/structuralSections.ts` owns pure primitive, composite, inertia, mixed-material stiffness, and supported closed-cell torsion calculations. `engineering/structuralWingBox.ts` derives independent port/starboard two-spar branches from the authoritative schema-v3 wing stations and airfoil sections. `domain/structuralLoads.ts` and `engineering/structuralLoadTransfer.ts` define and execute the revision-bound M8.2 aerodynamic-to-structural transfer. `domain/structuralBeam.ts` and `engineering/structuralBeam.ts` define and execute the M8.3 variable-stiffness beam result and solver. These modules do not depend on React, Three.js, Zustand, or the existing constant-EI beam result.

## M8.3 structural response boundary

The M8.3 solver consumes a complete M8.2 load case and independently evaluates M8.1 section properties at the load stations. It assembles local 12-DOF Euler–Bernoulli elements, transforms them to global coordinates, applies exact fixed-root constraints by DOF elimination, and uses the shared dense partial-pivot LU solver. It owns response, end-resultant, reaction, equilibrium, energy, residual, conditioning-proxy and stale/provenance diagnostics; it does not mutate aerodynamic results or feed displacement back into any upstream model. UI integration, stress/failure/margin visualization, shell/solid FEA and M8.4 scope remain outside this boundary.

## M8.4 stress and failure-result boundary

`domain/structuralStress.ts` owns the versioned result contract. `engineering/structuralStress.ts` resolves detailed M8.1 member geometry/materials and consumes only the versioned M8.3 end resultants; it does not rerun VLM, reconstruct aerodynamic loads, mutate beam results, or infer missing allowables. It owns neutral-axis normal stress, member-level signed torsional wall shear, explicit rectangular shear benchmark, combined-stress availability, failure checks, required-safety-factor margins, optional explicit local plate buckling, summaries and critical-location provenance. Partial source coverage propagates to `incomplete`/warning states. No React/Three/Zustand dependency, UI, shell/solid FEA, nonlinear, fatigue or aeroelastic feedback is introduced; M8.5 remains the separate workspace-UI milestone.

## M7.4 analysis workspace boundary

The VLM workspace snapshots the design, airfoil library, mesh settings, conditions and references into typed worker requests. The worker generates the mesh and invokes the unchanged numerical solver; a generation-guarded client terminates it on cancellation, navigation or disposal. Presentation, plots and export serializers consume returned numerical results and cannot modify the solver. Input changes mark retained results stale and disable export. Visualization errors are isolated from the numerical dashboard; see `VLM_METHOD.md` for details and limitations.

## M7.3 circulation and load boundary

Pure `engineering/linearSystem.ts` owns copied dense LU factorization with partial pivoting and residual diagnostics. Pure `engineering/vlmAnalysis.ts` consumes the M7.2 influence system, reconstructs signed physical edge strengths, recovers midpoint Kutta–Joukowski forces, and produces model-v1 panel/strip/component results with fixed-wake limitations. `domain/linearSystem.ts` and `domain/vlmAnalysis.ts` define typed results; neither solver nor analysis depends on UI, state or rendering. Reference dimensions and moment point are explicit caller inputs, not inferred display settings. No structural coupling, contour UI, or total-drag substitution is performed.

## M7.2 fixed-wake influence boundary

`domain/vortexLattice.ts` defines model-v1 lattice, signed shared edges, strips, neighbor relationships, fixed-wake configuration, diagnostics, and row-major dense influence contracts. Pure `engineering/vortexLattice.ts` consumes the current neutral M5.7 mesh and design revision, reuses M7.1 ideal elements, and assembles `A` and `b`. It does not depend on the renderer or state. Each interior chordwise ring shares the next bound edge; only trailing panels connect to the physical trailing edge and `+x` semi-infinite wake. Shared edge ownership expresses signed circulation differences. The dense matrix is capped at 1024 panels; no circulation solve, load, or result UI is included.

## M6.1 airfoil data boundary

The model-v1 airfoil library is versioned independently from aircraft schema v3. Aircraft lifting-surface stations continue to store stable airfoil identifiers. Pure resolvers map an identifier to either the deterministic NACA four-digit generator or a registered imported geometry, and the library is passed explicitly into render-loft, control-surface, and computational-mesh generation. This avoids global mutable registries and avoids a schema-v4 migration solely for source data.

Imported geometry stores normalized leading-edge-to-trailing-edge upper/lower surfaces plus raw source and provenance. Polar datasets reference an airfoil identifier but remain separate 2-D sectional records. Store operations enforce unique IDs, prevent removal of referenced profiles, and increment the aircraft design revision when a station selection changes, so retained computational meshes become stale through the existing revision contract.

M6.2 adds `engineering/aerodynamicPolars.ts` as a pure boundary over those records. It never mutates aircraft performance coefficients. Evaluations bind the query and library revision, retain supporting IDs/provenance, and report stale state when either changes. The evaluator uses only complete compatible operating-condition support; unknown Mach, incompatible conventions, rejected/non-converged points, and incomplete grid cells remain explicit warnings or unsupported results.

M6.4 establishes the verification boundary in `docs/AIRFOIL_BENCHMARKS.md`. M7 can consume airfoil IDs, normalized geometry, local chord, operating conditions, sectional coefficients, validity bounds, dataset IDs, and provenance. It must not treat geometric angle of attack as induced-flow-corrected effective angle of attack, nor merge sectional profile drag or pitching moments into aircraft totals without an explicit coupling model.

## M7.1 vortex-element boundary

M7.1 adds a separately versioned model-v1 vortex-element contract without changing aircraft schema v3 or analysis-geometry model v1. `domain/vortexElements.ts` owns finite-segment, semi-infinite-filament, horseshoe, units, validity, warning, limitation, and scale-aware numerical-policy types. Pure `engineering/vector3.ts` and `engineering/vortexElements.ts` own analytical vector and Biot-Savart calculations. They do not import React, Three.js, Zustand, rendering, or visualization code.

An evaluation retains its complete element geometry/circulation, evaluation position, optional induced velocity, SI units, status, warnings, and limitations. Invalid and ideal-singular cases omit velocity rather than substituting zero; legitimate zero cases remain distinct. The foundation has no matrix, aircraft wake topology, circulation solve, aerodynamic load, or result state. M7.2 may consume M5.7 ordered bound endpoints and panel normals, but must construct solver-owned shared-edge/ring adjacency and attach downstream wake legs only at trailing edges so multiple chordwise panels do not double-count wakes.

## Stack
React + strict TypeScript + Vite, Three.js via React Three Fiber, Zustand for shared state, Tailwind CSS, Vitest; Plotly.js for plots when needed. Start browser-only. Later use Python with NumPy/SciPy/AeroSandbox and FastAPI for advanced computation, potentially hosted on Railway/Render, while Vercel serves the frontend. GitHub for version control. Verify current library compatibility before installation.

## Suggested source layout (not yet implemented)
```
src/
  app/
  components/
  state/
  domain/          # AircraftDesign, units, model/result types
  engineering/
    geometry/
    atmosphere/
    aerodynamics/
    structures/
    propulsion/
    stability/
    performance/
    optimization/
  rendering/
  tests/
```

## Contracts
Architect must define one typed AircraftDesign schema: mission, mass, wing, fuselage, horizontal tail, vertical tail, flight condition and optional future model inputs. Use explicit names/units, validation and sensible bounds. Keep geometry definition independent of rendered mesh. Engineering functions should be pure where practical and return typed results with assumptions, model identifier and validity warnings. Missing parameters should not silently become invented constants. Use a consistent coordinate convention (proposed x aft, y starboard, z up for geometry, with explicit transforms for any flight-dynamics convention); architect must document it before implementation. Store SI and radians internally or explicitly document any alternative. Do not mix mass and weight. Shared state is the single source of truth for 3D and metrics.

M4.3 establishes the first versioned contract: `AircraftDesign` schema version 1 and an incrementing in-memory revision. Constraint-analysis results include schema/model versions, design revision, validity, assumptions, warnings, and sources. This is sufficient for traceable in-session analysis; serialized project envelopes, migrations, and conversion of older analysis result types remain future work.

M4.4 reuses that contract for preliminary sizing results and adds convergence metadata through a complete iteration history. The selected W/S and installed shaft P/W point is shared as transient workflow state, while sizing assumptions and results remain separate from `AircraftDesign`; no sizing result mutates geometry or authoritative mass until a future explicit apply workflow is approved.

M4.6 adds a pure provisional-candidate boundary. It copies the current design and replaces only sizing-produced wing planform values, takeoff mass, installed shaft power, payload and storage mass for rendering. Candidate state lives locally in the sizing workspace; the renderer accepts the isolated design as an override and the Zustand store exposes no candidate-apply action. A deterministic fingerprint binds the candidate to the design revision, mission, sizing outputs, propulsion branch and planform inputs so changed sources are shown as stale.

M5.1 advances `AircraftDesign` to schema version 2. `wing` is the sole authoritative wing geometry and contains a wing-model version, symmetry mode, vertical root position, ordered stations, and adjacent sections. A station stores signed span position, local chord, leading-edge `x`, geometric twist, and airfoil identifier. A section connects two named adjacent stations and stores local dihedral. Symmetric wings store only the `y >= 0` source half beginning at `y=0`; asymmetric wings store the complete ordered port-to-starboard chain and must include `y=0`. Render meshes, analytical properties, stability references, structures, aerodynamics, and metrics derive from this contract rather than maintaining parallel planforms.

The pure v1 migration converts the old scalar trapezoid to two symmetric stations without changing span, root/tip chord, leading-edge sweep, dihedral, tip twist, root placement, or airfoil. The existing simple inspector remains a compatibility view over schema v2 and applies validated whole-wing transforms to the same stations. It is not a second stored model. Persisted project envelopes and automatic load-time routing remain deferred because project persistence does not yet exist.

M5.1 geometry calculations are independent of the render tessellation. The geometry module expands symmetry, integrates piecewise-linear chord and leading-edge functions, and exposes physical stations and reference properties for future analysis discretization. The renderer consumes expanded stations only to produce the visual loft.

M5.2 adds an editing layer without adding a geometry representation. Pure station operations accept and return `WingGeometry`, rebuild adjacent sections where topology changes, and pass the result through the existing schema-v2 validator before the store may commit it. The store keeps bounded in-memory snapshots for wing-only undo, exposes station selection as transient UI state, increments the shared design revision on accepted geometry changes, and resets through the same validated commit path. Project persistence and durable command history remain deferred.

The dedicated wing workspace computes live feedback with the existing reference-property functions. Viewport station markers, dimensions, selection highlights, and the loft all consume expanded physical stations from the authoritative wing; these overlays are presentation state and do not become analysis inputs. Control surfaces, a separate VLM lattice, generalized tail stations, and persisted editor history remain future contracts.

M5.3 introduces a pure loft boundary between local airfoil geometry and rendering. The airfoil module produces normalized cosine-sampled NACA four-digit coordinates. The loft module validates and blends matching local coordinates, interpolates disposable render rings between physical schema-v2 stations, and transforms those points into aircraft coordinates about the station quarter-chord. The Three.js geometry module only triangulates the resulting rings and closes the two physical tips; it no longer owns the section transformation equations.

Engineering stations remain the only stored geometry. Render-only rings use a fixed visualization refinement and cannot affect projected span, area, aspect ratio, MAC, reference locations, sizing, or candidate generation. Cross-section curves, chord/leading-edge/quarter-chord guides, and twist labels call the same station transform as the mesh. They are transient visualization state, not a second geometry model or an aerodynamic lattice.

M5.4 adds a separately versioned `ControlSurfaceModel` to `AircraftDesign` without changing the schema-v2 wing contract. Each definition stores identity, conventional type, parent lifting surface, root-measured span interval, trailing-edge chord fraction, hinge `x/c`, deflection bounds/current command, enabled state, operation mode, and physical side. Wing controls query the existing M5.3 section interpolation and transform functions. M5.5 replaces the temporary scalar-tail adapters while retaining the same control-surface contract.

Control-surface engineering remains pure and render-independent. Validation owns parent/type compatibility, bounds, side/operation combinations, overlaps, and the M5.4 restriction that a rigid wing control cannot cross a schema-v2 station break. Geometry samples the actual parent profile, forms a cosine-spaced trailing-edge skin, and rotates it with Rodrigues' formula around the straight three-dimensional endpoint hinge axis. The renderer triangulates only the returned vertices and displays the hinge/selection state. The undeflected aircraft stays authoritative, projected references remain unchanged, and no aerodynamic effectiveness or load is inferred. Zustand commits accepted control models atomically and rejects parent-geometry changes that would invalidate them.

M5.5 advances `AircraftDesign` to schema version 3 because fuselage and empennage field shapes change. The wing remains model version 2. The fuselage is component model version 1 with ordered longitudinal stations and no parallel scalar representation. Horizontal and vertical tails are component model version 1 and reuse `WingStation`/`WingSection` topology where applicable; conventional horizontal geometry is symmetric, while the vertical adapter maps the same local section model into height. Explicit schema-v1/v2 migrations build equivalent component station models.

Pure fuselage engineering owns validation, smooth interpolation, cross-section generation, closed mesh data, volume/centroid quadrature, and wetted-area discretization. Pure tail engineering owns validation, reference integration, placement transforms, loft rings, and tail volume coefficients. Three.js only triangulates returned geometry. Store history is component-local and bounded; accepted tail commits are checked against existing elevator/rudder definitions before mutation. M4.6 previews deep-copy every component station array and never become authoritative.

The M5.5 demonstrator refinement changes only `defaultDesign` station coordinates and renderer materials/lights. Wing/fuselage/tail attachment continuity is produced by overlapping the generated authoritative surfaces, not by adding fairing meshes. Smooth shading consumes computed vertex normals from the same loft topology; it does not introduce another geometry source.

M5.6 adds a separately versioned analysis-geometry contract without changing `AircraftDesign` schema version 3. A pure discretizer queries the authoritative wing and tail station samplers and produces thin NACA mean-camber panels; it never reads the closed render meshes or fuselage mesh. Each panel records semantic corners, area, normal, centroid, local chord/span axes, panel-local quarter-chord vortex endpoints, three-quarter-chord collocation point, trailing-edge state, and parent surface/section/control identifiers.

Engineering station boundaries and enabled control-surface span/hinge boundaries are inserted exactly into uniform or cosine grids. Results are deterministic in wing, horizontal-tail, vertical-tail order and are stored only as transient derived analysis state tied to the design revision. The workspace reports stale results after any authoritative design edit. Three.js consumes that result solely for wireframe, normal, collocation, and bound-vortex overlays; visualization cannot change the computational mesh. M5.6 deliberately supports neutral control geometry only and adds no wake, influence matrix, circulation, force, pressure, or aerodynamic result.

M5.7 independently verifies that schema-v3 station boundaries appear identically in the closed render loft and thin analysis lattice while retaining their intentionally separate surface definitions. The analysis contract is suitable input to a future neutral conventional horseshoe or vortex-ring solver: bound segments have a deterministic global increasing-span orientation, normals and frames are explicit, and trailing-edge panels are identified. Wake nodes/legs, neighbor and strip topology, circulation signs, solver frames, and force integration remain solver-owned contracts rather than geometry fields. Invalid selected parent geometry now short-circuits dependent control validation so mesh generation always returns structured diagnostics instead of throwing.

## M7.6 integration boundary

Sectional coupling lives in pure engineering modules and is invoked by the existing VLM worker after the inviscid solve. The React workspace selects whether to enable it and which registered polar datasets are eligible; Three.js only renders results. Versioned result data retain geometry/mesh/library revisions, polar provenance, coverage, warnings and unsupported reasons. CSV/JSON serialization consumes the same result contract, preventing UI-only values from becoming exported engineering data.

## Milestone 1 acceptance
- Local app opens; parameter edits visibly update mathematically generated geometry.
- Orbit/pan/zoom and standard orthographic views work.
- Wing, fuselage and tail dimensions editable; NACA 4-digit geometry generated and correctly scaled.
- Wing area, AR, MAC, tip chord, wing loading and conditional stall-speed estimate computed from shared inputs.
- Invalid inputs rejected or explicitly flagged; unfinished modules clearly labeled.
- Automated independent tests pass, production build passes, instructions reproduce local run.

## M8.6 verification boundary

Verification code remains outside the production frontend: standalone analytical references live under `scripts/`, reproducible evidence lives under `docs/validation/`, and the Vitest independent checks live under `src/validation/`. M8.6 does not add a general-purpose FEA dependency, external solver runtime, or new production structural formulation. External model inputs are isolated under `docs/validation/m8_6_external/`.

The external solver package is execution evidence only. CalculiX inputs and raw outputs remain outside production dependencies, and shell/beam output conventions are not substituted for AeroForge nominal beam quantities without matched extraction. Future M10.5 rendering work must preserve the authoritative computational geometry contract separately from visual geometry.

## M8.7 mass/load integration boundary

`domain/structuralMass.ts` and `engineering/structuralMass.ts` own the revision-bound modeled-wing structural mass result. `engineering/structuralLoadCases.ts` composes that result with the existing M8.2 aerodynamic load case and emits the same beam-compatible station/interval contract plus explicit preliminary-load metadata and contribution provenance. The worker passes the combined case into unchanged M8.3/M8.4 solvers. UI controls are presentation/request state; they do not replace the aircraft mass model or invent omitted masses. M8.8 owns the later reliability/functionality audit and usability improvements.

## M8.8 reliability boundary

`App.tsx` owns only module routing, active-state accessibility, the session-only project notice and the VLM navigation callback. Active workspace rendering is contained by `WorkspaceErrorBoundary`; the boundary preserves in-memory state and offers a retry action. `Viewport` remains responsible for WebGL fallback/context-loss reporting, and worker clients retain their existing cancellation/stale-message guards. The Structural workspace presents prerequisite state without changing the worker contract. `docs/FUNCTIONAL_AUDIT.md` owns the audit evidence; no engineering result is stored in UI-only navigation state.
## M9.4 piston-engine boundary

`domain/propulsion.ts` contains piston engine/fuel/map/root contracts. `engineering/pistonPropulsion.ts` validates provenance, interpolates bounded maps, performs gearbox/fuel accounting, and composes the M9.3 propeller evaluator. `validation/m9_4PistonFixtures.ts` separates manufactured verification from discrete manufacturer references. The piston inspector is presentation-only; M4 aggregate sizing, VLM, structures and authoritative mass remain unchanged.

## M9.5 mass hierarchy boundary

[domain/aircraftMass.ts](../src/domain/aircraftMass.ts) defines a separately versioned assembly/component hierarchy, provenance/confidence, intrinsic tensors/primitives, bounded loading cases, CG limits and revision-bound results. [engineering/aircraftMass.ts](../src/engineering/aircraftMass.ts) owns pure validation, leaf-only aggregation, parallel-axis tensor assembly, case-envelope evaluation and opt-in legacy/M9 propulsion-ledger adapters. It has no React/store dependency and never writes to AircraftDesign.

[AircraftMassWorkspace.tsx](../src/components/AircraftMassWorkspace.tsx) owns inspector-local drafts and calculated snapshots. The existing Performance tab switch retains electric, piston and mass state while mounted. Explicit refresh is required after aircraft revision changes. Existing legacy mass/performance, VLM and structural calculation paths are not redirected. Aircraft-level sizing feedback remains M9.6.
## M9.6 integration boundary

[domain/propulsionSizing.ts](../src/domain/propulsionSizing.ts) defines revision-bound candidate/requirement/result contracts. [engineering/propulsionSizing.ts](../src/engineering/propulsionSizing.ts) is a pure composition layer over atmosphere, geometry metrics, existing electric/piston equilibrium and M9.5 mass aggregation. It creates explicit replacement-slot mass proposals and steady duration budgets; it has no store mutation or React dependency.

[IntegratedPropulsionWorkspace.tsx](../src/components/IntegratedPropulsionWorkspace.tsx) owns input controls, imported snapshots, calculation keys, warnings, comparison plot and JSON/CSV export. The Performance parent receives draft mass inputs through a callback from the mass inspector; all four tabs remain mounted. Shared electric demonstration components live in [electricWorkspaceFixtures.ts](../src/validation/electricWorkspaceFixtures.ts), not duplicated constants. Full-request import must match the current aircraft; live controls and imported-request mode are distinct. Changing the source suppresses stale results.

No new runtime dependency, mission worker, automatic authoritative mass/geometry update, VLM or structural equation change is introduced. M9.7 phase verification now passes. Its input-only factories and direct-equation references are separate from engineering code. The only demonstrated production corrections are shared-solver supported-edge scanning and explicit battery/SOC/map/atmosphere compatibility guards. The browser harness uses externally installed Playwright tooling and the existing local Chromium/Edge executable; it does not add an application dependency. Evidence and bounded acceptance are catalogued in [M9_CLOSEOUT.md](M9_CLOSEOUT.md).
