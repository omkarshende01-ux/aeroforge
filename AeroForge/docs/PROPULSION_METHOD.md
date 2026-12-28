# M9.1 propulsion method and numerical foundation

## Scope

M9.1 establishes versioned propulsion architecture and numerical contracts. The first supported architecture is an explicitly installed electric-motor-driven propeller; piston-engine-driven propellers are represented by the same installation and accounting boundaries. M9.1 does not size a real motor, battery, engine, or propeller from a performance map.

Supported states are `supported`, `partial`, `unsupported`, `invalid`, and `stale`. Reserved turbine, hybrid-electric, hydrogen fuel-cell, distributed-interaction, governor-dynamics, slipstream, regeneration, windmilling, and reverse-thrust cases remain architectural or explicitly unsupported. No coefficient or map value is invented.

The new contracts live in [`src/domain/propulsion.ts`](../src/domain/propulsion.ts). They are independent of the authoritative `AircraftDesign` schema. Existing aggregate `AircraftDesign.propulsion` values remain the input to M4 constraints, performance, and sizing.

## Existing implementation audit

| Existing implementation | M9.1 finding | Compatibility decision |
|---|---|---|
| [`src/domain/types.ts`](../src/domain/types.ts) `AircraftDesign.propulsion` | Aggregate `shaftPowerW`, constant `propulsiveEfficiency`, `usableShaftEnergyJ`, and reserve are authoritative for legacy workflows; no component identities or installation vectors exist. | Preserve unchanged; new architecture is opt-in and independently versioned. |
| [`src/engineering/performance.ts`](../src/engineering/performance.ts) | Uses shaft power times propulsive efficiency for available useful power and reserve-adjusted aggregate energy for endurance/range. | Preserve behavior; no component efficiency is applied here. |
| [`src/engineering/constraints.ts`](../src/engineering/constraints.ts) | M4 uses installed shaft `P/W`, constant propulsive efficiency, and no altitude derating map; takeoff is not evaluated. | Preserve model and limitations. |
| [`src/engineering/preliminarySizing.ts`](../src/engineering/preliminarySizing.ts) | Electric branch uses effective shaft-specific energy; fuel branch uses brake-specific fuel consumption. Reserve is applied in the existing sizing formulation. | Preserve the effective shaft-energy formulation without a second motor/controller loss. |
| [`src/engineering/massProperties.ts`](../src/engineering/massProperties.ts) | Four lumped masses provide longitudinal CG and mismatch warning; no hierarchy or inertia. | Preserve; M9.1 supplies a separate partial propulsion mass ledger. |
| [`src/engineering/atmosphere.ts`](../src/engineering/atmosphere.ts) | ISA-1976 troposphere values already provide temperature, pressure, density, and speed of sound. | Reuse; no duplicate atmosphere is introduced. |
| [`src/engineering/structuralMass.ts`](../src/engineering/structuralMass.ts) | M8.7 models main-wing structural mass separately from the aircraft component mass assumptions. | Preserve and do not replace with incomplete propulsion mass records. |
| UI/state search | A focused M9.2 electric-powertrain inspector is available inside the existing Performance workspace; authoritative aircraft/store sizing remains aggregate. | Full sizing/workflow integration remains M9.6. |

## Coordinates and installation

AeroForge uses positive `x` aft, positive `y` starboard, and positive `z` up. A forward axial thrust direction is therefore `[-1, 0, 0]`. Each installation retains a position vector, unit thrust-direction vector, unit identifier, component ownership, optional energy source, and operating limits.

For thrust magnitude `T`:

```text
F_thrust = T e_thrust
M_reference = (r_thrust - r_reference) x F_thrust
```

Multiple installations are summed as independent six-component force/moment contributions. A shaft-reaction torque is not added because a rotational sign and reaction convention are not yet part of the supported contract.

## Power and energy boundaries

The numerical helpers in [`src/engineering/propulsionMechanics.ts`](../src/engineering/propulsionMechanics.ts) keep the following boundaries explicit:

```text
P_electrical = V I
P_shaft = eta_motor eta_controller P_electrical
P_shaft = eta_motor eta_controller eta_drivetrain P_electrical
P_shaft = Q omega
omega = 2 pi RPM / 60
Q = P_shaft / omega
E = integral(P dt)
```

Efficiency values are bounded to `[0, 1]`, and the drivetrain efficiency is included only when the caller supplies that component boundary. Zero power at zero speed is distinct from available torque; nonzero power at zero speed is rejected as having no finite torque.

The legacy `AircraftDesign.propulsion.usableShaftEnergyJ` field is audited but not reinterpreted by M9.1. M4 sizing continues to use its effective shaft-specific-energy formulation, including reserve handling, without multiplying a motor or controller efficiency a second time. Legacy `shaftPowerW` remains an aggregate installed/available shaft-power assumption; continuous derating and required operating power are not inferred.

Useful thrust power is `P_thrust = T V_axial`. Conventional forward-flight propulsive efficiency is `eta_prop = T V_axial / P_propeller_shaft` only for positive axial speed and positive propeller shaft power. Static thrust may be nonzero while useful thrust power is zero; static thrust must not be computed by dividing by airspeed.

## Propeller nondimensional quantities

[`src/engineering/propellerNumerics.ts`](../src/engineering/propellerNumerics.ts) defines `n` as revolutions per second and `D` as propeller diameter:

```text
J  = V_axial / (n D)
CT = T / (rho n^2 D^4)
CP = P_shaft / (rho n^3 D^5)
CQ = Q / (rho n^2 D^5)
CP = 2 pi CQ
T  = CT rho n^2 D^4
P  = CP rho n^3 D^5
Q  = CQ rho n^2 D^5
eta_prop = J CT / CP
```

Zero RPM, nonpositive diameter/density, negative powered-propeller quantities, zero airspeed efficiency, and zero-power efficiency are explicit invalid or not-applicable cases. These functions are conversions only; M9.1 contains no `CT`, `CP`, or `CQ` dataset.

## Ideal actuator-disk reference

The limited reference implementation assumes steady axial incompressible flow, uniform disk loading, no swirl loss, no tip loss, no compressibility, and no installation interference:

```text
A = pi D^2 / 4
T = 2 rho A vi (V_axial + vi)
P_ideal = T (V_axial + vi)
vi_static = sqrt(T / (2 rho A))
P_static = T^(3/2) / sqrt(2 rho A)
T_static = (2 rho A P_static^2)^(1/3)
```

For forward flight the positive induced-velocity branch is evaluated with rationalized algebra for numerical stability. These values are sanity references only and are never presented as real-propeller thrust or efficiency.

## Operating condition and tip-speed diagnostics

[`createPropulsionOperatingCondition`](../src/engineering/propulsionMechanics.ts) reuses the existing ISA troposphere model in [`src/engineering/atmosphere.ts`](../src/engineering/atmosphere.ts). It keeps true airspeed, axial propeller inflow, induced velocity, local blade speed, and shaft speed conceptually separate. The preliminary tip-speed diagnostic is:

```text
V_tip,rot = omega R
M_tip,helical = sqrt(V_axial^2 + (omega R)^2) / a
```

This is a simplified helical estimate, not a blade-relative-flow solution or an experimentally validated universal Mach limit.

## Map-data foundation

[`src/engineering/propulsionMaps.ts`](../src/engineering/propulsionMaps.ts) validates provenance-aware map records, finite values, unique ordered coordinates, dimensional metadata, and validity bounds. It provides bounded linear interpolation and rectilinear bilinear interpolation. Extrapolation is rejected. Incomplete interpolation cells are rejected. Evaluation results retain map ID, map revision, interpolation bounds, and warnings.

The contract can carry motor efficiency/torque-speed, controller limits, battery, propeller `CT`/`CP`, and piston-engine power/fuel-consumption data in later milestones. M9.1 includes only manufactured numerical fixtures, not manufacturer databases or physical datasets.

## Mass-accounting interface

[`src/engineering/propulsionMass.ts`](../src/engineering/propulsionMass.ts) represents motor/engine, controller, propeller, gearbox/drivetrain, battery/fuel system, fuel, and supporting-installation mass entries with physical positions, ownership, and source class. Entered, estimated, calculated, and manufactured-verification sources remain distinct. Entries marked as already included in the legacy mass model are not silently added to the owned propulsion total.

The result is intentionally incomplete when component categories are missing. It does not replace the illustrative 1200 kg aircraft mass, the existing four-component mass model, or M8.7 modeled wing structural mass. Full aircraft hierarchy, loading cases, CG envelope, consumable shifts, and inertia remain M9.5.

## Provenance and references

The formulations are standard SI-unit shaft mechanics, propeller coefficient definitions, and ideal actuator-disk momentum theory. Method references include J. D. Anderson, *Introduction to Flight*; G. A. McCormick, *Aerodynamics, Aeronautics, and Flight Mechanics*; and the NASA/ODU parametric electric-aircraft battery-model reference already recorded in [`docs/BENCHMARKS.md`](BENCHMARKS.md). These references establish formulation context only; they do not validate AeroForge aircraft predictions.

## M9.2 electric motor, ESC, and battery models

M9.2 is implemented in [`src/engineering/electricPropulsion.ts`](../src/engineering/electricPropulsion.ts) with versioned contracts in [`src/domain/propulsion.ts`](../src/domain/propulsion.ts). The motor model accepts compatible mechanical KV in rpm/V or a compatible SI torque constant, derives `Ke = 60/(2 pi KV)` and `Kt = Ke`, and rejects ambiguous current/resistance conventions. The analytical equivalent circuit uses:

```text
omega = 2 pi RPM / 60
E = Ke omega
I = Qshaft / Kt + I0
Vmotor = E + I R
Pshaft = Qshaft omega
Pin,motor = Vmotor I
Pcopper = I^2 R
```

An alternative bounded motor-map path interpolates supplied efficiency, electrical-input-power, current, and voltage fields on a shared RPM/torque grid. It rejects extrapolation, incomplete cells, incompatible axes, and missing fields needed by downstream integration; map fields are not analytically corrected or combined with equivalent-circuit losses.

The ESC model keeps motor-side current distinct from battery-side current. With declared efficiency, `Pesc,in = Pmotor,in / etaesc`, controller loss is `Pesc,in - Pmotor,in`, and battery-side current is solved from the available bus voltage. Voltage, continuous/peak current, power, and motor-voltage compatibility limits remain explicit diagnostics.

The cell/pack model scales series and parallel counts explicitly:

```text
Voc,pack = Ns Voc,cell(SOC)
Rpack = Ns Rcell(SOC) / Np + Raddition
Cpack = Np Ccell
Vterminal = Voc,pack - I Rpack
Pterminal = I Vterminal
Ploss,internal = I^2 Rpack
```

Pack mass supports either cells-plus-additions or complete-pack mass, preventing cell mass from being added twice. Constant-power discharge uses the stable lower-current root of `P = I(Voc - I R)` and rejects infeasible maximum-power conditions. Endurance uses discharge-only coulomb counting with explicit SOC reserve and voltage/current-limit termination. It does not infer charging, regeneration, aging, balancing, temperature, electrochemistry, or usable-energy curves.

Single-unit and shared-battery evaluation sum component losses and solve the shared battery as one electrical source. The supplied motor operating point is evaluated directly; propeller matching, takeoff, mission segments, aircraft mass closure, and sizing feedback remain outside M9.2. Component mass entries retain installation positions and ownership through the M9.1 mass ledger.

The focused inspector is rendered inside the existing Performance workspace and labels its default values as a manufactured compatibility fixture. Physical applicability references and evidence boundaries are recorded in [`docs/validation/m9_2_physical_reference_sources.md`](validation/m9_2_physical_reference_sources.md). The M9.2 benchmark artifacts are [`m9_2_electric_propulsion_benchmarks.json`](validation/m9_2_electric_propulsion_benchmarks.json), [`m9_2_electric_propulsion_benchmarks.csv`](validation/m9_2_electric_propulsion_benchmarks.csv), and [`m9_2_electric_propulsion_benchmarks.svg`](validation/m9_2_electric_propulsion_benchmarks.svg).

## Future boundaries

## M9.3 propeller performance maps and coupled operating points

M9.3 adds versioned propeller dataset contracts and import/evaluation helpers in [`src/engineering/propellerPerformance.ts`](../src/engineering/propellerPerformance.ts). The initial library is a deliberately small set of traceable experimental UIUC source samples recorded in [`docs/validation/m9_3_propeller_sources.json`](validation/m9_3_propeller_sources.json). Raw source text is not redistributed; URLs, SHA-256 checksums, byte counts and acquisition instructions are retained. Experimental and computational classifications remain distinct.

Supported imports are UIUC static `RPM CT CP`, UIUC forward-flight `J CT CP eta`, and documented generic CSV forms. Validation preserves source observations, checks identity/diameter/units/finite values/duplicate coordinates, records CP/CQ and supplied-efficiency discrepancies, and rejects incomplete or inconsistent datasets. Nominal pitch remains metadata; complete blade geometry and structural RPM safety are not inferred.

For irregular forward-flight RPM sweeps, evaluation first interpolates CT/CP independently within each bracketing sweep at the requested advance ratio and then interpolates the resulting values in RPM. Both sweeps must support the requested J; unsupported intervals, static/forward gaps, RPM gaps, duplicate coordinates and extrapolation are rejected. Static maps remain separate and use `J=0`; static thrust is not divided by airspeed and conventional forward-flight efficiency is not reported for static operation.

For `n = RPM/60`, dimensional performance uses:

```text
J = Vaxial/(n D)
T = CT rho n^2 D^4
Pprop = CP rho n^3 D^5
Qprop = Pprop/(2 pi n)
CQ = CP/(2 pi)
eta_prop = J CT/CP                 (forward flight only)
Puseful = T Vaxial
```

The evaluator also reports disk loading, rotational tip speed and the existing simplified helical tip Mach diagnostic. Density is supplied from the operating condition; no universal Reynolds-number or Mach scaling is assumed.

The coupled direct-drive solver is in [`src/engineering/electricPropellerSolver.ts`](../src/engineering/electricPropellerSolver.ts). In the supported analytical motor path it uses an explicitly declared effective command approximation, `Vmotor,eff = d Vbus`, and solves the same operating point through motor voltage/current, propeller absorbed torque, ESC conversion, and battery sag. It brackets only connected valid RPM intervals, records candidate residuals and iteration history, uses safeguarded bisection after sign changes, and distinguishes converged admissible, limit-violating, multiple-root, no-root, unsupported-coverage, invalid, stale and non-converged states. The current M9.3 coupled path intentionally returns unsupported for motor maps without an invertible voltage/current law.

Identical shared-battery units are solved with one common battery terminal voltage and summed battery-side demand. Heterogeneous shared-supply coupling remains explicitly unsupported. Installed thrust loads reuse the M9.1 force/moment convention; no slipstream, shaft-reaction torque, structural feed-through or VLM alteration is added.

Independent benchmark cases A-J and the withheld 5007 RPM UIUC assessment are recorded in [`docs/validation/m9_3_propeller_benchmarks.json`](validation/m9_3_propeller_benchmarks.json). Exact source recovery is not treated as independent physical validation. No complete matched motor-propeller-battery experiment or APC computational comparison is claimed.

M9.4 adds conventional piston-engine/fuel-consumption modeling. M9.5 adds aircraft mass hierarchy, loading/CG envelopes, and inertia. M9.6 integrates sizing and workspace behavior. M9.7 independently verifies the integrated result. M9.3 does not begin any of those milestones.

M8.6 structural restrictions remain unchanged: the rectangular/closed-shell torsion failures and unresolved Case B/C comparisons are not reopened. M8.8 usability findings remain unchanged, including the phone-width camera-control overlap deferral. M10.5 and M11.5 remain mandatory public-release gates.
## M9.4 piston-engine and fuel model

M9.4 adds versioned piston-engine contracts in [`src/domain/propulsion.ts`](../src/domain/propulsion.ts) and pure helpers in [`src/engineering/pistonPropulsion.ts`](../src/engineering/pistonPropulsion.ts). Specifications record rated power/RPM, torque, limits, fuel density/LHV, mass/location, optional gearbox, map bounds and provenance class. Supported classes distinguish manufacturer-supplied, estimated, user-entered, calculated and manufactured-verification data.

```text
omega_e = 2 pi RPM_e / 60
Q_e = P_e / omega_e
P_prop,available = eta_gearbox P_e
Q_prop,available = P_prop,available / omega_prop
P_loss,gearbox = P_e - P_prop,available
mdot_fuel[kg/h] = BSFC[g/kWh] P_e[kW] / 1000
Vdot_fuel[L/h] = mdot_fuel / rho_fuel
E_chemical = mdot_fuel[kg/s] LHV[J/kg]
```

Maps use bounded trilinear interpolation over complete RPM/throttle/altitude cells; requests outside declared support return `invalid` or `unsupported` and are never silently extrapolated. The optional naturally aspirated density-power altitude proxy is explicitly analytical and unvalidated. The engine–propeller solver reuses M9.3 maps, solves `Q_engine,propeller - Q_propeller,absorbed = 0`, preserves iteration residuals, detects no/multiple roots, applies gearbox losses and reports limit/stale states. Static and forward maps remain separate.

Fuel integration and endurance are constant-operating-point calculations only. Engine/fuel-system/fuel entries use the existing ownership-aware mass ledger and do not replace authoritative aircraft mass. No combustion-cycle, thermal, governor, turbocharger, transient, mission/range, turbine or jet model is included. Source boundaries are recorded in [`m9_4_engine_sources.json`](validation/m9_4_engine_sources.json).

## M9.5 aircraft component mass, loading, CG and inertia

The approved M9.5 scope is the component hierarchy, explicit loading snapshots, mass closure, CG envelope and inertia. Contracts are in [aircraftMass.ts](../src/domain/aircraftMass.ts); pure calculations and opt-in legacy/propulsion-ledger adapters are in [aircraftMass.ts](../src/engineering/aircraftMass.ts). M9.6 sizing/energy feedback is not implemented.

### Hierarchy and ownership

Assembly nodes contain no independent mass. Only component leaves are summed; assembly totals are descendant subtotals, not extra components. Unique record IDs, physical ownership keys, group-only parents and acyclic ancestry are required. The propulsion adapter accepts the M9.1 ledger used by M9.2 and M9.4, omits legacy-owned records, and retains source class, mass and installation position. Imported detail must replace the corresponding aggregate record under explicit owner control; no inference can identify two physical objects entered under different ownership keys.

The initial inspector snapshot copies the four authoritative lumped mass assumptions. Choosing battery or fuel is explicit. Battery mass remains installed at every SOC. Fuel requires minimum (unusable fuel) and maximum (capacity) mass; operating/payload loads may vary only within their declared bounds. Fuel location is a fixed user-supplied CG. No tank-fill shape, slosh or fuel-burn trajectory is inferred.

Definitions for each snapshot:

- Empty mass = installed empty components + installed batteries + unusable fuel.
- Operating mass = empty mass + operating items (such as crew).
- Loaded/takeoff snapshot = operating mass + payload + usable fuel. The name does not imply a takeoff dynamics calculation.

### Governing equations and axes

Positions use x aft, y starboard, z up, in metres. Mass is kg, first moment kg m and inertia kg m². All intrinsic tensor axes must be body aligned.

```text
M = sum(m_i)
first moment = sum(m_i r_i)
c = sum(m_i r_i) / M
d_i = r_i - c
I_C = sum[I_intrinsic,i + m_i ((d_i dot d_i) E - d_i d_i^T)]
I_R = sum[I_intrinsic,i + m_i ((r_i-R)² E - (r_i-R)(r_i-R)^T)]
difference = M - M_authoritative
closure passes iff abs(difference) <= userToleranceKg
```

Off-diagonal xy/xz/yz fields are signed tensor matrix entries (negative integrals of xy/xz/yz), not positive products of inertia. Intrinsic tensor options are an explicit point mass, uniform box, solid sphere, cylinder along x, or a supplied symmetric body-aligned tensor. Canonical shapes use:

```text
Box: Ixx = m(b²+c²)/12, Iyy = m(a²+c²)/12, Izz = m(a²+b²)/12
Solid sphere: Ixx = Iyy = Izz = 2 m r²/5
Cylinder along x: Ixx = m r²/2, Iyy = Izz = m(3 r²+L²)/12
```

Supplied tensors are checked for physical realizability: S = trace(I)/2 E - I must be positive semidefinite. All principal minors of the scale-normalized S are checked with tolerance 1e-10. Invalid tensors or nonpositive primitive dimensions block results. A local untransformed tensor has explicitly unsupported inertia; mass/CG may remain available. Missing intrinsic inertia does not silently become a point mass. A supplied tensor is not scaled for a changed loading mass; new geometry/tensor inputs are required. Primitive dimensions remain fixed if mass changes, so the declared uniform-shape assumption must be appropriate for that case.

### Envelope, closure and stale results

CG acceptance uses provenance-labelled user limits with ordered mass points and bounded linear forward/aft interpolation; masses outside coverage report unsupported-mass, never extrapolated limits. Without limits, acceptance is unavailable. The envelope reports extrema only across supplied loading cases; it is not proof of all continuous load combinations or an approved safe envelope.

Negative, nonfinite or unlocated masses, unknown load references, duplicate ownership, cycles, infeasible bounds and arithmetic overflow block dependent outputs. A zero-total-mass case has no CG. Closure is diagnostic, not permission to overwrite authoritative mass. Alternate loading cases may intentionally differ from the authoritative takeoff reference. The inspector default closure tolerance is an editable 6 kg, not a universal aircraft acceptance criterion.

Results retain model and source-aircraft revisions. Edits suppress old numbers/plot points and show stale status; a changed aircraft source requires an explicit snapshot refresh. State is local to the Performance inspector while mounted and retained when switching its propulsion tabs. No mission, sizing, VLM, structural, dynamics, persistence or M9.6 coupling is added.
## M9.6 integrated sizing and energy requirements (model 1.0.0)

This milestone composes existing component models; it does not replace M4 sizing, change VLM/structural equations, or simulate a flight mission. The request contains revision-bound aircraft/mass snapshots, 1–32 declared steady operating points and 1–32 supplied candidates. Selection minimizes proposed loaded mass among feasible evaluable candidates; unresolved candidates are explicitly excluded, so it is not a global optimum over unknown equipment.

### Requirements, equilibrium and duration budgets

Each point declares ISA altitude (0–11000 m), airspeed (m/s), duration (0–86400 s), command/throttle (0–1), and explicit thrust demand with source or level-flight/climb demand. For the latter, V must be positive, geometry and aerodynamic coefficients must be valid, and required CL must not exceed supplied CLmax. With proposed **start** mass M:

```text
q = rho V^2 / 2; W = M g; CL = W/(q S)
D = q S [CD0 + CL^2/(pi e AR)]
Trequired = D + W climbRate/V
Puseful = T V
Qdrive - Qprop = 0; Pshaft = Qprop omega
```

This is a quasi-steady parabolic-drag/climb estimate, not a takeoff model or steep-climb flight-dynamics solution. Static requirements need explicit thrust. Start mass is conservatively retained for the declared forward-flight demand; intermediate fuel-burn trajectories are not inferred. Existing bounded M9.3/M9.4 solvers supply thrust, torque, RPM and losses at actual ISA density. Missing map support, ambiguous roots, inadmissible limits and stale revisions block candidate acceptance. Motor duration/continuous power limits are enforced; no undocumented peak-duty allowance is inferred.

Electric sampling includes uniform SOC nodes (2–17), exact endpoints and supplied OCV/resistance-map knots between initial SOC and the single reserve floor. Every sampled state must be supported and meet thrust demand. For each duration, the **maximum-current sample** supplies all current and energy terms consistently:

```text
SOCfloor = max(cell minimum SOC, requested reserve fraction)
Qrequired_Ah = sum(Imax_sample * duration_s / 3600)
Qavailable_Ah = pack_capacity_Ah * (SOCinitial - SOCfloor)
SOCfinal_estimate = SOCinitial - Qrequired_Ah / pack_capacity_Ah
Esource = sum(Pstored_source * duration_s)
Eterminal = sum(Pterminal * duration_s)
Eshaft = sum(Pshaft * duration_s)
Eloss = sum((Psource - Pshaft) * duration_s)
```

This is a sampled steady budget, not a continuous-SOC feasibility proof or transient discharge integration. The constant-OCV analytical fixture is invariant under 3-to-7 sample refinement; that does not establish convergence for arbitrary nonlinear maps. SOC support gaps are rejected before matching. Battery mass remains installed at all SOCs. No second reserve or efficiency multiplier is applied.

Piston accounting uses existing engine/gearbox maps and requires documented fuel LHV for chemical-energy results:

```text
mdot_kg_h = BSFC_g_kWh * Pengine_W / 1e6
mused = sum(mdot_kg_h * duration_s / 3600)
mreserve = mused * reserveFraction / (1 - reserveFraction)
mloaded = munusable + mused + mreserve <= tank capacity
mend = munusable + mreserve
Pprop = etaGear * Pengine; Qprop = etaGear * gearRatio * Qengine
Echemical = sum(mdot_kg_s * LHV_J_kg * duration_s)
```

**Inherited M9.4 correction:** the previous BSFC/W conversion divided by 1000 instead of 1e6, overstating fuel flow by 1000. The independent 172.413793 W / 272.5 g/kWh case now gives 0.04698275862068966 kg/h, and 2 h gives 0.09396551724137932 kg. Cases C/D and committed artifacts are corrected. Direct manufacturer volumetric fuel-flow references are unaffected.

### Explicit mass proposals, provenance and numerical bounds

Drive/controller/storage/propeller bind to distinct existing physical leaf slots in a cloned mass hierarchy. Candidate installation masses **replace** those slots, not add to an already counted lump. Conflicting loading overrides and duplicate physical ownership are invalid. Gearbox mass coverage must be declared. Additional installation equipment must already be represented; no missing mass/location is invented. Supplied tensors cannot be silently rescaled. Existing declared primitive inertia assumptions retain fixed dimensions; missing intrinsic data remains unavailable.

Start/end snapshots use M9.5 definitions, CG limits and full parallel-axis tensor aggregation. Fuel mass decrease must equal consumed fuel; electric mass is constant. Internal conservation is separate from the displayed difference to authoritative takeoff mass. Proposals never modify aircraft mass or geometry and need not equal its old assumption. No automatic mass-closure iteration is claimed.

Numerical acceptance: torque residual <= 1e-5 N m; operating power residual <= max(0.01 W, 1e-4 shaft W); integrated energy residual <= max(0.1 J, 1e-6 source J); fuel/mass residual <= 1e-8 kg. These are numerical tolerances, not physical uncertainty. A single-unit M9.3 scan now refines supported/unsupported RPM boundaries to recover a bracketed light-load root without extrapolation; shared multi-unit scanning is otherwise unchanged.

The workspace shares the mass-inspector draft, retains tabs while mounted, suppresses stale numbers/plots/exports, and supports exact-request JSON import/export plus unit-labelled CSV. Imported requests must match the active aircraft design; they are explicitly separate from live form inputs and do not overwrite the design. Source classes remain manufactured verification, analytical estimates, entered assumptions or manufacturer references. See [M9_CLOSEOUT.md](M9_CLOSEOUT.md) for acceptance boundaries.
## M9.7 independent verification and demonstrated corrections

The independent phase runner is [m9_7Benchmarks.ts](../src/validation/m9_7Benchmarks.ts); [fresh fixture factories](../src/validation/m9_7Fixtures.ts) supply inputs without invoking engineering functions. Expectations are literal mass/tensor tables, independently specified manufacturer/source entries or direct closed-form equations. Existing production outputs never supply their own expected values. The [source manifest](validation/m9_7_sources.json) separates analytical verification, manufacturer specification comparison, experimental-source recovery, external solvers and physical validation.

Key independent references:
- Motor: Ke=Kt=.1, R=.2 ohm, I0=1 A, omega=200 rad/s, Q=1.9 N m gives I=20 A, V=24 V, shaft380 W, input480 W and loss100 W. ESC efficiency .9 requires533.333 W.
- Battery: 10S2P of declared10 V,1 Ah,.04 ohm,.2 kg cells gives100 V,2 Ah,.2 ohm,4 kg. At10 A, terminal98 V; depletion from1 to.2 SOC takes576 s, terminal564480 J and internal loss11520 J. SOC reserve is retained once.
- Coupled electric: with compatible SI Ke=Kt=R=1 and zero no-load current, I=100 command-omega; propeller load k omega² gives omega=200 command/(1+sqrt(1+400 command k)). Shared identical units on a .2 ohm common bus give .014 omega²+omega-100=0 for k=.01 and two units. Propeller thrust is independently CT rho n² D^4.
- Piston: constant engine torque2 N m, omega_engine400 rad/s, ratio2 and gearbox efficiency.75 give800 W engine,600 W propeller,200 W gearbox loss and3 N m prop torque. BSFC300 g/kWh gives.24 kg/h, not240 kg/h; .5 h consumes.12 kg. With reserve.25 and unusable.1 kg, load=.26 kg and final=.14 kg.
- Mass: independently specified six-leaf20.5 kg table has CG x=1 m and Iyy=100/3+26 kg m². Two point masses2 kg@(1,2,3),6 kg@(5,-2,1) give CG=(4,-1,1.5) and tensor entries (xx,yy,zz,xy,xz,yz)=(30,30,48,24,12,-12) kg m².

Nonconstant OCV refinement independently integrates Voc_pack=75+25SOC with10 A discharge,2 Ah capacity, initialSOC1 and100 s duration. Exact terminal energy=98000-25*10000/144 J. The existing left-rule integrator's error is25*100*dt/144 J; errors69.4444/34.7222/17.3611 J at dt4/2/1 confirm first-order convergence. This does not certify arbitrary maps or transient battery physics.

Two M9.7 defects were demonstrated **before** production changes: (1) shared multi-unit RPM scanning missed the light-load supported-edge root already addressed for a single unit in M9.6; (2) shared coupled requests with different physical battery identities were accepted by silently using the first battery. The shared scan now reuses supported-edge bracket refinement. A common-source guard compares battery identity/specification/SOC, full propeller data/revision and atmosphere as well as identical unit parameters. Incompatible requests are explicitly unsupported. No motor, battery, propeller, piston, VLM or structural governing equation changed; tolerances were not relaxed after failures.

Gearbox ratio/efficiency and engine shaft limits are checked. A separate gearbox RPM/thermal limit contract does not exist and is not invented here. Naturally aspirated altitude proxies remain estimates; manufactured altitude interpolation is not a physical engine-altitude validation.

Numerical thresholds were declared with the cases: general max(1e-6 absolute,1e-7 relative); root tests2e-5 rad/s for direct electric and.001 rad/s for nested shared/piston roots; shared-current.001 A; full-chain zero power residual.001 W; refinement-error agreement1e-5 J. Printed Rotax torque comparison uses.06 N m absolute to cover source rounding. Exact boolean gates permit no mismatch.

M9.1–M9.7 software acceptance is complete for its declared bounded scope. Full flight mission, arbitrary equipment optimization, physical powertrain qualification and measured aircraft inertia remain outside the claim. M10 has not begun.
