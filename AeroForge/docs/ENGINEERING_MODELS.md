# Engineering model specification (preliminary)

## M7.4 presentation boundary

The workspace displays the existing M7.3 results without changing their equations. Ring circulation is distinct from physical shared-edge strength; strip lift is repeated chordwise only for visualization. Induced drag is not total drag. Sequential angle sweeps use a fixed aircraft-axis wake and do not predict stall or separation. Numerical warnings and pivot proxies remain visible; comprehensive aerodynamic validation remains open.

The independent planar far-wake quadrature is confined to M7.5 verification and does not replace production near-field drag. The declared CL/CDi convergence checks pass for the documented cases with a limited final span increment; moment sensitivity and physical limitations remain. See `VLM_BENCHMARKS.md`.

## M7.3 circulation and inviscid loads

- Solve the unmodified M7.2 `A Gamma=b` with dense double-precision LU, partial pivoting and scale-aware singular-pivot rejection. Record the residual vector, normalized residual, backward error, pivot-growth and minimum-pivot conditioning proxy; do not interpret a small residual as proof of a well-conditioned or accurate solution.
- Reconstruct physical surface/wake edge circulation as signed sums of panel ring strengths. The chordwise bound strengths telescope to the trailing-panel strip circulation; shared edges and wake rays are counted once.
- Apply `F=rho Gamma_e (V_local cross dl_e)` to each finite physical surface edge, at its midpoint, using freestream plus all other nonzero-strength physical edge and wake velocities; omit that edge's self-induced singular velocity. Shared connector forces are allocated equally to adjacent strips for bookkeeping.
- `D=F dot Vhat`, `L=F dot normalize([-Vz,0,Vx])`, and `Y=F dot (Lhat cross Vhat)`. Near-field induced drag is signed, not clamped, and is not total aircraft drag. Explicit `S`, `b`, `c` and moment reference determine dimensionless coefficients.
- Aircraft-axis positive roll is about aft `+x` (starboard wing up), pitch about starboard `+y` (nose up), and yaw about up `+z` (nose turns port). Force/moment sign and reference translation are tested.
- Fixed-aircraft-`+x` wake remains unchanged; warn for angle of attack or sideslip above 10 degrees. Near-singular edge interactions warn and singular interactions fail. These are preliminary attached-flow results, not stall, viscous, compressible or validated full-aircraft predictions. See `docs/VLM_METHOD.md`.

## M7.2 fixed-wake topology and influence assembly

- Model-v1 independent panel circulation is the strength of an oriented finite ring; its front edge is the existing ordered quarter-chord bound segment. Interior rear edges coincide with the following chord row's front edges. Unique edge strength is the signed sum of owning panel circulations.
- The last chord row connects to the actual trailing edge and sheds semi-infinite wake rays along aircraft `+x`, not freestream-aligned. The trailing spanwise surface edge and wake-sheet front edge cancel. No wake rays attach to interior chord rows.
- `A_ij = n_i dot V_ij` in `1/m` and `b_i = -n_i dot V_inf` in `m/s`; `V_ij` is the velocity for unit `m^2/s` panel circulation. The deterministic dense row-major system is `A Gamma = b`. `A` depends on geometry and fixed wake, not freestream speed. No solve or empirical diagonal correction is performed.
- Input mesh must be current, neutral, conventional, connected and valid. Singular/nonfinite influence, unsupported controls, malformed topology and panel counts over 1024 return structured diagnostics without a matrix. See `VLM_METHOD.md` for limitations, independent matrices, and performance measurements.

## M6.1 imported airfoil geometry and polar data

- Imported coordinates use normalized `(x/c,z/c)` with x aft from the leading edge and positive z on the upper surface. Import normalization translates the detected leading edge to `(0,0)` and uniformly scales by detected chord; it does not rotate, smooth, fit, or close data.
- Stored surfaces run leading edge to trailing edge. Render lofts evaluate both surfaces at the established cosine stations, preserving matched topology for spanwise blending. Linear surface evaluation is a geometry resampling operation, not aerodynamic interpolation.
- Polar records are two-dimensional sectional data at exact tabulated angle of attack, Reynolds, and Mach conditions. `CL`, `CD`, and `CM` are dimensionless; angle is degrees. The moment chord reference and nose-up/nose-down sign are stored explicitly. Missing values remain unavailable.
- Experimental, computational, user-supplied, and generated sources are distinct. XFOIL text is classified as computational prediction. No imported polar is assumed to be truth or copied into the existing three-dimensional aircraft analytical model.
- M6.1 adds no Reynolds/Mach interpolation, extrapolation, XFOIL/CFD/VLM solve, stall model, or automatic 2-D-to-3-D correction. See `docs/AIRFOIL_DATA.md` for exact formats and validation rules.

## M7.1 vortex element foundation

- Aircraft axes remain right-handed `x` aft, `y` starboard, `z` up. Freestream is air velocity relative to the aircraft and points `+x` at zero angle. Positive angle of attack gives `+z` freestream velocity; positive sideslip means wind from starboard and gives `-y` freestream velocity.
- Horizontal bound segments are ordered port-to-starboard, vertical-tail segments base-to-tip, and positive circulation follows the right-hand rule about the ordered filament. For `V_inf` in `+x`, a positive horizontal bound circulation gives `+z` Kutta-Joukowski force.
- Model-v1 finite, semi-infinite, and horseshoe elements use metres and `m^2/s`; evaluations return `m/s` with explicit valid/singular/invalid status, numerical warnings, and limitations.
- Finite and semi-infinite induced velocities use closed-form Biot-Savart integrals. The initial horseshoe is one ordered finite bound leg plus a `+Gamma` wake ray from its higher-span endpoint and a `-Gamma` outward ray from its lower-span endpoint, both sharing the prescribed downstream direction.
- No vortex core is used. A default relative singularity tolerance of `1e-10` and warning band of `1e-6` are applied to local geometric scales. Ideal singularities and invalid inputs return no velocity; zero circulation and collinear extensions outside the active filament are valid zeros.
- Difference vectors are nondimensionalized by a local scale before products. Independent benchmarks cover `1e-150` through `1e150` similar geometry with maximum relative error `6.0549e-16`; nominal analytical maximum absolute error is `4.1633e-17 m/s`.
- M7.1 does not create a wake topology, influence matrix, boundary-condition system, circulation solve, force/moment result, compressibility correction, profile drag, or stall model. Full formulation and verification are in `docs/VLM_METHOD.md`.

## Phase 1
- Geometry and rendering use a right-handed aircraft-fixed convention: `x` aft from the nose, `y` starboard and `z` up. Positive sweep moves an outboard leading edge aft; positive dihedral raises both tips; twist is applied about each section's quarter-chord. Component placement stations use the same axes as mass and stability inputs.
For a symmetric, single trapezoidal wing, span b, root chord cr, tip chord ct, taper lambda=ct/cr:
- S=b(cr+ct)/2
- AR=b^2/S
- MAC=(2/3)cr(1+lambda+lambda^2)/(1+lambda)
- W=mg, g=9.80665 m/s^2; W/S in N/m^2.
- Vs=sqrt(2W/(rho*S*CLmax)) for steady 1-g flight with positive supplied rho and aircraft CLmax. This is true airspeed at the chosen density, not automatically indicated airspeed. Do not infer CLmax from geometry alone.
- NACA four-digit upper and lower surfaces use the standard camber and thickness equations with the finite trailing-edge coefficient `-0.1015`. Wings and stabilizers loft closed section loops with outward winding and computed vertex normals. The fuselage loft uses a rounded nose, near-constant cabin section and power-law tapered tail. Reference planform calculations remain independent of projected mesh area.

## Phase 2 aerodynamics
- The implemented ISA atmosphere uses the 1976 standard troposphere equations from 0 through 11,000 m. Manual density remains available. When manual density is selected, Mach uses the standard sea-level speed of sound and is labeled by a warning.
- The finite-wing lift slope is `a=a0/(1+a0/(pi*e*AR))`, where section slope `a0` and Oswald efficiency `e` are supplied inputs. `CL=a(alpha-alpha0)` with angles converted to radians. The model is linear, incompressible and pre-stall; it does not currently correct lift slope for sweep.
- The drag polar is `CD=CD0+CL^2/(pi*e*AR)`, with supplied `CD0` and `e`. `q=rho*V^2/2`, `L=q*S*CL`, and `D=q*S*CD`.
- The displayed span loading is the analytical elliptical estimate `l(y)=4L/(pi*b)*sqrt(1-(2y/b)^2)`. It integrates to total lift but is not a lifting-line or VLM solution and does not respond to taper, twist or sweep.
- Results warn when calculated absolute CL exceeds the supplied CLmax, Mach exceeds 0.3, inputs are invalid, or sweep is present but not modeled in the lift-slope correction.

## Phase 3 multidisciplinary baseline
- Component mass accounting uses `m_total=sum(m_i)` and longitudinal CG `x_cg=sum(m_i*x_i)/m_total`. The entered takeoff mass remains authoritative for flight loads; a mismatch with the component total is reported.
- Level flight uses `CL=W/(q*S)` and the Phase 2 drag polar at the selected true airspeed. Required shaft power is `P_shaft=D*V/eta_p`; climb rate is `(eta_p*P_available-D*V)/W`. Endurance is usable shaft energy after reserve divided by required shaft power, and still-air range is `V*endurance`. Wind, altitude change, propeller maps and changing mass are excluded.
- The maneuver envelope applies `n=q*S*CL/W` using supplied positive and negative CL limits, capped by supplied structural load limits through a supplied maximum operating speed. Gust, compressibility and dynamic effects are excluded.
- Horizontal-tail volume is `V_H=S_t*l_t/(S*c_bar)`. The neutral point is `x_np=x_ac_w+c_bar*eta_t*(a_t/a_w)*(1-d_epsilon/d_alpha)*V_H`, and static margin is `(x_np-x_cg)/c_bar`. Wing and tail quarter-chord stations are derived from the rendered planform placement, sweep, taper and MAC; tail slope, efficiency and downwash gradient remain supplied inputs.
- The wing structure is a rigid-root Euler-Bernoulli cantilever with constant `E*I`. A supplied limit load factor scales an elliptical lift distribution; numerical integration gives shear, moment, curvature, slope and deflection. Root stress is `sigma=M*c/I`, compared with a supplied allowable stress. Wing self-weight, torsion, shear stress, buckling, joints and aeroelasticity are excluded.

## M8.1 structural materials and cross-sections

- M8.1 adds versioned homogeneous linear-elastic isotropic material records with explicit density, `E`, `G`/Poisson consistency, optional strengths, provenance class, validity status, assumptions and environmental limitations. Missing strengths remain unavailable; illustrative or typical values are not certified allowables. Orthotropic composites and laminate theory are excluded.
- Section coordinates use the aircraft-fixed `x` aft, `y` starboard, `z` up convention. Pure section functions calculate supported rectangles, hollow rectangles, circular/annular sections, thin plates, discrete booms and composite assemblies. Area, centroid, first moments, centroidal `Ixx/Izz/Ixz`, principal moments, mass per span and stiffness-weighted `EA/EI` are retained without discarding product-of-inertia coupling.
- Circular/annular Saint-Venant `J` is distinct from the polar second moment. Thin-wall single-cell torsion uses `GJ=4 Am^2 / integral(ds/(G t))`; uniform `G` additionally reports `J`, while variable `G` reports direct `GJ` only. Open, non-thin, zero-area and unsupported topologies are rejected.
- The initial structural geometry is a revision-bound, starboard-half, symmetric main-wing two-spar box. It samples the authoritative airfoil thickness distribution at front/rear spar chord fractions, uses straight idealized upper/lower skin paths, discrete cap/stringer booms, and member-specific isotropic materials. It returns spanwise properties only; it does not map aerodynamic loads or solve stress/deflection.

## M8.2 aerodynamic-to-structural load transfer

- `domain/structuralLoads.ts` defines a versioned load-case contract with source result/mesh/design/structural revisions, inviscid-only or inviscid-plus-profile-drag selection, source provenance, independent port/starboard branches, station and interval resultants/densities, global/local components, coverage/status, and normalized force/moment conservation diagnostics.
- `engineering/structuralLoadTransfer.ts` consumes M7 physical edge forces and moments without CL/CD reconstruction. Unique edge IDs and M7 shared-edge connector allocation are preserved; profile drag is accepted only from a current compatible M7.6 result and matching airfoil-library revision. Partial/missing/stale data remain explicit.
- Source wrenches map to bracketing stations using `M_target = M_source + (r_source-r_target)×F`; equivalent station couples preserve the six-component global wrench. Root loads split between branches, and out-of-span contributions are reported as unmapped rather than discarded.
- M8.2 is aerodynamic-only. It adds no weight/gravity/inertial/maneuver scaling, beam response, reactions, stress, deflection, failure margins, certification, or optimization.

## M8.3 variable-stiffness structural beam response

- `domain/structuralBeam.ts` and `engineering/structuralBeam.ts` define a versioned linear-elastic 3D Euler–Bernoulli beam result. Each node has three translations and three small rotations; independent port/starboard branches are fixed at all six root DOFs and free at their tips.
- The beam line uses the M8.1 elastic neutral axis. Element frames are explicit and right-handed. Local stiffness retains `EA`, bending about both section axes, nonzero product-of-inertia coupling, and M8.1 `GJ`; variable properties are integrated through the element and transformed into the global assembled system.
- M8.2 station forces and equivalent couples are applied once, with couples translated to the elastic neutral axis. The result includes nodal displacements/rotations, deformed reference axes, tip response, element matrices/end resultants, shear/bending/torsion recovery, root reactions, equilibrium and energy diagnostics, residual/backward-error/pivot diagnostics, provenance, profile coverage and revision metadata.
- The solver rejects stale or incomplete source cases and invalid/singular systems. It uses constrained-DOF elimination and scaled partial-pivot LU without inverse or regularization. It remains preliminary beam theory: no stress/failure/margins, shear deformation, warping, shell/solid FEA, joints/fuselage flexibility, shear-center inference, gravity/inertia/maneuver factors, optimization, or aeroelastic feedback.

## Phase 4A mission requirements and design feasibility

- Mission requirements are stored in SI as a typed part of the shared aircraft design. The editor may display kilograms or pounds, kilometres or nautical miles, metres or feet, metres per second or knots, and metres per second or feet per minute. Conversions occur only at the UI boundary.
- Validated Phase 4A inputs are aircraft category, required payload, range, cruise speed and altitude, maximum stall speed, maximum takeoff distance, minimum climb rate, maximum operating speed and a future design objective. Cruise altitude is limited to the implemented ISA troposphere, 0–11,000 m. Maximum operating speed must exceed the maximum permitted stall speed.
- Payload margin is `m_payload,current - m_payload,required`, using the existing component mass model. This checks the modeled payload entry; it does not estimate structural payload capacity.
- Cruise-point, climb and range checks reuse the existing performance calculation at the requested ISA altitude and true airspeed. The cruise point passes only when inputs are valid, required level-flight `CL` does not exceed the supplied `CLmax`, and excess-power climb is nonnegative. Cruise margin is reported as excess climb capability, not maximum-speed or ceiling margin.
- Climb margin is `ROC_calculated - ROC_required` at the requested cruise point. It is a point estimate, not an optimized climb schedule.
- Still-air range margin is `R_calculated - R_required`. Range is not evaluated when the requested cruise point cannot sustain level flight or performance inputs are invalid. The existing constant-speed, constant-altitude, constant-mass energy model and its limitations remain unchanged.
- Stall margin is `Vs,max - Vs_calculated`, using the existing steady 1-g sea-level true-airspeed relation and supplied `CLmax`. Positive constraint margins pass; negative margins fail.
- Takeoff distance is always not evaluated because no ground-roll, thrust-versus-speed, rolling-resistance, rotation or obstacle-clearance model exists. Aircraft category and design objective are recorded context only; no category-specific regulations, statistical sizing, or optimization are performed.
- Invalid mission inputs make all dependent feasibility results not evaluated. Unsupported requirements remain visible with a limitation instead of receiving fabricated values.

## M4.3 aircraft constraint analysis

- The analysis uses wing loading `x=W/S` in N/m² on the horizontal axis and installed shaft power loading `Pshaft/W` in W/N on the vertical axis. SI is authoritative. Aviation display units are lbf/ft² and hp/lbf.
- Design inputs and results use schema version 1. Each edit increments an in-memory design revision. Constraint results identify the schema, design revision, model ID/version, validity, assumptions, warnings, and sources. Project persistence and schema migration are not implemented yet.
- The stall constraint is `W/S <= 0.5*rho0*Vs,max^2*CLmax`, using ISA sea-level density and the supplied aircraft `CLmax`.
- For a flight condition with `q=0.5*rho*V²`, `CL=x/q`, induced factor `k=1/(pi*e*AR)`, and `CD=CD0+k*CL²`, the level-flight drag ratio is `D/W=q*CD/x`.
- Required propulsive power loading is `Pprop/W=V*D/W`. Required installed shaft power loading is `Pshaft/W=(Pprop/W)/eta_p`. The minimum climb constraint adds `ROCmin/eta_p` to the level-flight shaft-power loading. Cruise and climb use the requested cruise true airspeed and ISA altitude.
- The service-ceiling constraint follows the FAA convention of a 100 ft/min (0.508 m/s) steady climb. For constant shaft power and the parabolic polar, minimum power occurs at `CL_mp=sqrt(3*CD0/k)`; `V_mp=sqrt(2*x/(rho*CL_mp))`. Required shaft `P/W` is level-flight shaft `P/W + 0.508/eta_p` at the requested service-ceiling altitude. The curve is not evaluated if `CL_mp` exceeds supplied `CLmax`.
- Installed shaft power is assumed fully available at altitude because AeroForge has no engine/motor/propeller derating map. Altitude changes ISA density and aerodynamic power required; it does not change available shaft power in this model. This is an explicit limitation, not an inferred propulsion capability.
- The attached-flow domain is limited to Mach 0.3, positive bounded inputs, and the supplied `CLmax`. The displayed conceptual search domain is 100–3000 N/m² and 0–30 W/N. “No region” means no evaluated-feasible point in that displayed domain, not proof that no aircraft can satisfy the mission.
- The shaded region satisfies every evaluated constraint: it lies left of the stall limit and above the maximum cruise, climb, and supported service-ceiling power curve. A point's governing constraint is stall when the stall limit is violated; otherwise it is the evaluated power curve requiring the greatest shaft `P/W`.
- Positive numerical margin passes: stall margin is `(W/S)_max-x`; power margin is selected installed shaft `P/W` minus required shaft `P/W`.
- Takeoff distance remains not evaluated because thrust-versus-speed, rolling resistance, rotation, and obstacle-clearance models do not exist. Therefore a point that passes every plotted constraint is labeled evaluated-feasible but overall indeterminate, never overall feasible.
- Service-ceiling provenance: FAA Airplane Flying Handbook glossary, “Service ceiling,” https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/20_afh_glossary.pdf.

## M4.4 iterative preliminary aircraft sizing

- Inputs are the M4.3 selected design point `x=W/S` and `p_i=P_installed,shaft/W`, mission requirements, explicit fixed component masses, reserve fraction, propulsion-specific energy data, and numerical controls. Current aircraft geometry is not modified.
- At each mass estimate `m_n`, weight is `W_n=m_n*g`. Required wing area and installed shaft power after closure are `S=W/x` and `P_installed,shaft=p_i*W`. Mass and weight remain dimensionally distinct.
- The existing level-flight parabolic-polar model supplies cruise shaft power loading `p_c`. Nominal cruise duration is `t=R/V`, and nominal mission shaft energy is `E_mission=p_c*W*t`. This is a constant-mass, steady, level, still-air cruise estimate.
- Electric sizing uses user-supplied effective shaft-deliverable battery specific energy `e_b` in J/kg: `m_battery=E_mission/[e_b*(1-r)]`. The effective property includes pack-to-shaft losses; AeroForge does not silently introduce a motor/controller efficiency.
- Fuel sizing uses user-supplied brake-specific fuel consumption `c_b` in kg/J of shaft energy: `m_fuel=E_mission*c_b/(1-r)`. No engine map, altitude derating, or fuel-flow schedule is inferred.
- Reserve `r` is a fraction of total stored capacity unavailable to the nominal mission. Thus total shaft-energy-equivalent capacity is `E_total=E_mission/(1-r)` and reserve capacity is `E_total-E_mission`.
- Fixed empty mass is the sum of explicit airframe, propulsion, and fixed-equipment inputs. No undocumented statistical empty-mass fraction is used. Target takeoff mass is `F(m_n)=m_empty+m_payload+m_energy(m_n)`.
- Damped fixed-point iteration is `m_(n+1)=m_n+lambda*[F(m_n)-m_n]`, with user-selected `0<lambda<=1`, absolute mass tolerance, and iteration limit. The complete signed residual history is retained. A second user-selected initial mass runs through the same solver for sensitivity.
- The energy-storage mass fraction must be finite and below one. Nonpositive properties, negative masses, invalid design points, non-finite states, excessive mass, violated M4.3 constraints, and exhausted iteration limits produce explicit incomplete, infeasible, or non-converged states.
- A converged result remains mission-indeterminate because takeoff is mandatory and unevaluated. Cruise-only energy excludes takeoff, climb, descent, taxi, loiter, wind, fuel-mass depletion, and altitude-dependent propulsion availability.
- Model provenance is internal analytical power and constraint equations plus clearly labeled user-supplied assumptions. No aircraft-specific empirical coefficient source is claimed.

## M4.5 verification status

- The M4.2–M4.4 deterministic equations are independently checked in `docs/BENCHMARKS.md` using versioned inputs and expected values that are not generated by the production solver.
- Analytical checks cover atmosphere, stall, cruise/climb/service-ceiling power, wing/power sizing, electric and fuel closure, reserve, residuals, convergence controls, failure states, extremes, and unit invariance.
- The NASA TERA comparison verifies direct dimensional wing-loading and motor-power-loading calculations against published MTOW, area, and power. It does not validate AeroForge's complete mass or battery closure because the source's full empty-mass, aerodynamic, and segment inputs are not available.
- NASA's parametric battery study includes climb/descent/reserve segments and state-of-charge, voltage, current, and end-of-mission power limits. M4.4 is deliberately a simpler effective-energy model and must not inherit the NASA study's feasibility claims.
- No production equation was tuned to benchmark data. The only production refactor extracts `S=W/(W/S)` and `P=(P/W)W` into a pure helper reused by the sizing solver and regression tests.

## M4.6 provisional aircraft candidate

- Generation requires a converged M4.4 result tied to the current design revision. Takeoff mass, required wing area, installed shaft power, and fuel/battery mass must be positive and finite. Non-converged, infeasible, incomplete, stale-revision, or invalid results are blocked.
- For required wing area `S`, user-selected aspect ratio `AR`, and taper `lambda`, the trapezoidal preview uses `b=sqrt(AR*S)`, `c_root=2S/[b(1+lambda)]`, and `c_tip=lambda*c_root`. The provisional validity bounds are `3 <= AR <= 20` and `0 < lambda <= 1`; these are input guards, not certification limits.
- Only span, root chord, taper, takeoff mass, installed shaft power, payload mass, and energy-storage mass are populated from sizing. Under schema v2 the provisional wing is deliberately rebuilt as a two-station trapezoid while preserving global leading-edge sweep, dihedral, tip twist, root airfoil and placement. Existing fuselage, empennage, structure, propulsion efficiency, component stations, and other unsupported properties are copied unchanged rather than synthesized.
- The preview is a detached `AircraftDesign` copy and is never written to authoritative state. A source fingerprint covers design revision and mission, sizing model/status/results/design point, propulsion branch, aspect ratio, and taper ratio; any change marks an existing candidate stale.
- M4.3 constraint margins/statuses and M4.4 assumptions, sources, warnings, and mission status are preserved. Mandatory unevaluated takeoff therefore keeps the candidate mission-indeterminate. The preview is not a validated complete aircraft, and no integration, structural, stability, control, landing-gear, or packaging checks are implied.

## M5.1 multi-section wing geometry

- M5.1 introduced `AircraftDesign` schema version 2 and the authoritative wing model, version 2; M5.5 advances the aircraft schema to 3 without changing that wing contract. Each station defines `y` span position, local chord `c`, leading-edge `x_LE`, geometric twist, and an airfoil identifier. Each section connects two adjacent named stations and defines its local dihedral. Lengths use metres and angles use explicitly named degrees.
- Geometry uses the existing right-handed aircraft-fixed axes: `x` aft, `y` starboard, `z` up. Leading-edge positions are absolute aircraft `x` coordinates. Twist rotates about the local quarter-chord; positive rotation follows the renderer's existing section convention. Reference planform properties are analytical and do not depend on render tessellation.
- A symmetric wing stores the starboard/source half at nonnegative `y`, beginning at `y=0`; it is mirrored about the `x-z` plane. An asymmetric wing stores the complete strictly increasing signed-`y` chain from port to starboard and must include a station at `y=0`. The configured `verticalPositionM` is the root-plane height.
- For adjacent stations `i` and `i+1`, `Delta y=y_(i+1)-y_i > 0`. Chord, leading edge, twist, and section height are linearly interpolated in `y`. Height propagates as `z_(i+1)=z_i+Delta y tan(Gamma_i)`, where `Gamma_i` is local dihedral. For a symmetric source half, mirroring produces equal tip heights and opposite signed `dz/dy` on the port half.
- The projected section area is `S_i=Delta y(c_i+c_(i+1))/2`. “Projected” means the `x-y` planform; dihedral does not increase this reference area. Total projected area is `S=sum(S_i)` after symmetry expansion, total span is `b=y_max-y_min`, and `AR=b^2/S`.
- The mean aerodynamic chord is integrated exactly for piecewise-linear chord: `MAC=[sum Delta y(c_i^2+c_i c_(i+1)+c_(i+1)^2)/3]/S`. This is the reference chord length, not an average of station chords.
- The reference quarter-chord location is `x_MAC/4=[sum integral c(y)(x_LE(y)+0.25c(y))dy]/S`; each integrand is quadratic and is integrated exactly. The equivalent MAC leading edge is `x_LE,MAC=x_MAC/4-0.25 MAC`. The span reference is the chord-area first moment; symmetric wings report its positive semi-span magnitude, while asymmetric wings retain the signed centroid.
- Section results expose projected span/area, taper, leading-edge sweep, local dihedral, section MAC, section MAC span station, and leading-edge/quarter-chord positions. A pure span-query function returns interpolated chord, leading edge, quarter chord, height, twist, and airfoil identifier for future lattice generation.
- Validation rejects unsupported versions, fewer than two stations, nonfinite coordinates, nonpositive chords, empty/duplicate identifiers, empty airfoils, unordered stations, twist or dihedral at or beyond 89 degrees, invalid symmetry topology, and sections that do not connect every adjacent station exactly once.
- Schema-v1 migration maps the old trapezoid to root and tip stations at `y=0` and `y=b/2`; `c_tip=lambda c_root`, `x_LE,tip=x_LE,root+(b/2)tan(Lambda_LE)`, and the old dihedral/tip twist/airfoil/placement are retained. No second legacy planform is stored.
- M5.1 does not add control surfaces, an advanced station editor, VLM panels, aerodynamic load prediction, takeoff analysis, or optimization. Per-station airfoil identifiers are geometry metadata only; no polar is inferred.

## M5.2 interactive wing editing

- Editor operations transform the authoritative schema-v2 `WingGeometry`; the station table, analytical metrics, and 3D loft do not keep independent planform values. A candidate change is committed only after the M5.1 topology and physical validation succeeds.
- Insertion linearly interpolates chord, leading-edge position, twist, and section height at the new span station and splits the original section. Duplication creates a nearby station within the selected adjacent interval. Add-outboard extrapolates a finite positive-chord station from the outermost section. Removal reconnects the surviving neighbors. These are geometry-editing rules, not aerodynamic assumptions.
- Changing to asymmetric geometry expands the current symmetric wing to its explicit port-to-starboard physical stations. Changing back retains the root and starboard half and restores analytical mirroring. Asymmetric edits may therefore represent unequal planforms, but no asymmetric aerodynamic loads, lateral stability, or structural response are inferred.
- Leading-edge sweep shown for a section is derived from its adjacent station coordinates, `Lambda_LE=atan2(Delta x_LE, Delta y)`. Editing sweep moves only that section's outboard leading edge. Dihedral remains a section property; twist and airfoil identifier remain station properties.
- Undo stores validated in-session wing snapshots; reset restores the default schema-v2 wing. Neither is project persistence. Selection, markers, dimension annotations, and engineering camera views are visualization state only and do not affect geometry or metrics.
- Live span, projected area, aspect ratio, MAC, and reference locations use the analytical M5.1 equations after every accepted edit. The renderer lofts the same expanded physical stations, so render tessellation and annotations cannot change reference properties.
- M5.2 initially restricted airfoil editing to NACA four-digit identifiers. M6.1 also permits registered imported geometry in wing and tail editors. An identifier selects section coordinates only; it does not supply or apply a polar. VLM, complex-wing aerodynamic validity, takeoff analysis, and optimization remain outside this model.

## M5.3 section transforms and airfoil lofting

- A local airfoil point is `(xi,zeta)`, normalized by local chord with `xi=0` at the leading edge and `xi=1` at the trailing edge. NACA four-digit and M6.1 imported surfaces use 36 cosine intervals on each surface. Positive thickness is required; unsupported identifiers are rejected before geometry commit rather than failing inside the renderer.
- For station chord `c`, leading edge `x_LE`, reference height `z_s`, span position `y_s`, and twist `theta`, define `dx=(xi-0.25)c`, `dz=zeta c`, and `x_q=x_LE+0.25c`. The aircraft-coordinate transform is `x=x_q+dx cos(theta)+dz sin(theta)`, `y=y_s`, `z=z_s-dx sin(theta)+dz cos(theta)`. Angles are converted from stored degrees to radians for evaluation.
- Twist is right-handed about the station `+y` axis in the documented `x`-aft frame. Positive twist raises the leading edge and lowers the trailing edge; negative twist is washout. The point `(xi,zeta)=(0.25,0)` is invariant, so every section preserves its defined quarter-chord reference.
- Sweep is represented by station leading-edge `x`; section dihedral propagates station reference height as defined in M5.1. Neither is reapplied in the local airfoil transform. Engineering cross-sections remain in constant-`y` station planes; this avoids double-counting reference-line sweep or dihedral and preserves the established schema-v2 convention.
- Corresponding cosine-sampled local coordinates are linearly blended between different station profiles. Chord, leading-edge position, reference height, and twist are also linearly interpolated. The display loft uses four intervals per physical engineering section; this is render tessellation, not a new station model or an analysis lattice.
- The complete physical station chain is lofted from port tip to starboard tip. Symmetric source stations are expanded first; asymmetric definitions are used directly. Only the two physical tips are capped. Cap centers lie in the transformed section plane, minimum-`y` winding points outward toward `-y`, maximum-`y` winding points toward `+y`, and vertex normals are computed from the consistently wound triangles.
- Projected reference area remains the M5.1 `x-y` planform integral. The loft's actual wetted surface area is greater and is not currently reported as an engineering result. Changing airfoil thickness/camber, twist, or render refinement does not silently change projected area, MAC, or sizing outputs.
- Cross-section curves and optional chord, leading-edge, quarter-chord, and twist-angle guides use the same transformed physical stations as the loft. They add no aerodynamic meaning. Existing finite-wing aerodynamics still ignores local profiles, twist, sweep breaks and camber; the beam still uses an idealized aggregate load and does not resolve asymmetric or geometry-sensitive loads.

## M5.4 conventional hinged control-surface geometry

- A control surface is a versioned definition attached to `wing`, `horizontal-tail`, or `vertical-tail`. Span limits are nonnegative distances from the parent root. `hingeChordFraction` is measured aft from the local leading edge, and the supported plain trailing-edge surface requires `hingeChordFraction + chordFraction = 1` with both fractions strictly inside `(0,1)`.
- Wing controls use schema-v2 span interpolation, profile interpolation, propagated dihedral height, leading-edge position, and the M5.3 quarter-chord twist transform. Since M5.5, elevators and rudders query the authoritative tail stations, interpolated profiles, placement, twist, and incidence/dihedral where applicable. These profiles remain geometry only and do not imply airfoil polars.
- Each movable skin is sampled between the local hinge and trailing edge with cosine chordwise spacing. The stored parent remains undeflected. Display vertices are rotated rigidly about the three-dimensional line through the transformed hinge endpoints using Rodrigues' rotation formula; parent twist is already present in those points and is not reapplied.
- A straight rigid hinge is supported only within one schema-v2 wing panel. If transformed midpoint hinge geometry is not collinear with the endpoint axis, the UI reports the deviation and uses the documented straight endpoint-axis approximation. Controls that cross a station break are rejected rather than silently treating a kinked hinge as rigid.
- Positive linked flap/elevator command means trailing-edge down on both sides. Because physical hinge axes run root-to-tip, the stored physical angle is positive on starboard and negative on port. Positive differential aileron command produces starboard trailing-edge down and port trailing-edge up; both root-to-tip physical axis angles are positive. Positive rudder command about the vertical `+z` hinge moves the trailing edge toward starboard. Independent horizontal controls apply the command only to the selected side.
- Projected control area integrates the trapezoidal local parent chords over the span interval and multiplies by chord fraction. Total projected span and area sum the active physical instances. These values are geometric only: no lift/drag increment, hinge moment, actuator force, control derivative, trim response, or flight-control effectiveness is fabricated.
- Validation rejects unsupported versions, duplicate/empty identities, mismatched parent/type, invalid side/operation combinations, nonfinite or reversed spans, out-of-parent limits, invalid chord/hinge fractions, limits that exclude neutral or reach 89 degrees, current commands outside limits, enabled overlap on a shared physical side, and rigid controls crossing wing station breaks.
- M4.6 candidate previews preserve a wing control's normalized semi-span coverage when resizing the candidate wing. Existing projected wing references, sizing calculations, stability baseline, and undeflected geometry remain unchanged by control deflection.

## M5.5 fuselage and conventional empennage geometry

- Aircraft coordinates remain right-handed with `x` aft, `y` starboard, and `z` up. A fuselage station is a plane normal to `x`; its width is along `y`, height along `z`, and center offsets are absolute offsets from the reference axis. A horizontal-tail station spans along `y`; a vertical-tail station uses the same local station fields with span interpreted as height above its base.
- Circular and elliptical stations are superellipses with exponent `n=2`. General superellipse area is `A=wh Gamma(1+1/n)^2 / Gamma(1+2/n)`, where `w` and `h` are full width and height. The implementation uses a bounded Lanczos log-gamma evaluation; collapsed end stations have zero area.
- Between longitudinal stations, normalized position `t=(x-x_i)/(x_(i+1)-x_i)` is mapped through `s=t^2(3-2t)`. Width, height, both center offsets, and superellipse exponent interpolate linearly in `s`. This gives zero first derivative at each engineering station and therefore C1 joins for those scalar fields. It is a geometric interpolation, not an aerodynamic or structural fairing model.
- Enclosed geometric volume is `V=integral A(x) dx`. The geometric volume centroid is `(integral xA dx, integral y_c A dx, integral z_c A dx)/V`. Each station segment uses fixed eight-point Gauss-Legendre quadrature. This centroid is not aircraft CG, and the outer closed volume is not usable cabin or payload volume.
- Wetted surface area is the sum of triangles on the closed render-independent mesh data. The default uses eight axial intervals per engineering segment and 48 perimeter segments. It includes nonzero end caps; default migrated/default fuselages instead use collapsed nose/tail vertices. Area is a numerical estimate and must be checked by refinement for accuracy-sensitive use; it is not a drag buildup.
- Horizontal-tail projected area, span, aspect ratio, MAC, equivalent MAC leading edge, and quarter-chord reference reuse the M5.1 piecewise analytical equations. Horizontal incidence adds to each station twist only when transforming section coordinates; it does not change projected references. Section dihedral changes physical `z` once through the station transform.
- The conventional vertical tail integrates the same piecewise-linear chord and leading-edge functions over height, without a symmetry factor. `S_v=integral c(z) dz`, `AR_v=h^2/S_v`, and `MAC_v=integral c^2 dz/S_v`. Cant is currently rejected. The vertical airfoil plane maps local thickness into aircraft `y`; local geometric twist rotates the section about its quarter chord in the aircraft `x-y` plane.
- Tail moment arms are the signed aircraft-`x` distances between the wing and corresponding tail integrated quarter-chord references. The reported coefficients are `V_H=S_H l_H/(S_W MAC_W)` and `V_V=S_V l_V/(S_W b_W)`. They are geometric ratios only; the longitudinal neutral-point model still relies on supplied lift slope, efficiency, and downwash. No lateral stability derivative is inferred from `V_V`.
- Schema-v2 scalar fuselage/tails migrate to equivalent component-v1 station models; schema-v1 migration also retains the established schema-v2 wing transformation. Candidate previews deep-copy these models. Geometry changes do not create component masses, fuselage drag coefficients, structural loads, or usable internal volume.

## M5.6 analysis-ready lifting-surface discretization

- Analysis geometry model version 1 is derived from schema-v3 wing, horizontal-tail, vertical-tail, and control definitions. It is transient and keyed to `design.revision`; it is not another authoritative aircraft model. The fuselage is excluded because M5.6 creates only thin lifting surfaces.
- At chord fraction `xi`, the local NACA mean-camber point is the average of the corresponding upper and lower points. Different station airfoils blend with the established span fraction before the existing quarter-chord transform is applied. Sweep, dihedral, incidence, placement, and twist therefore enter exactly once through the parent station samplers.
- Each physical engineering section receives `N_s` spanwise panels before additional mandatory control boundaries are inserted. Each surface receives `N_c` chordwise panels before enabled hinge fractions are inserted. Uniform spacing uses `u_i=i/N`; cosine spacing uses `u_i=[1-cos(pi i/N)]/2`. Every engineering station and enabled control span endpoint remains an exact mesh boundary.
- A panel covers `[xi_0,xi_1]` and `[s_0,s_1]`. Its bound-vortex endpoints lie at `xi_b=xi_0+0.25(xi_1-xi_0)` on both span edges. Its collocation point lies at the span midpoint and `xi_c=xi_0+0.75(xi_1-xi_0)`. These are panel-local quarter- and three-quarter-chord locations, not necessarily the aircraft surface's absolute 25% and 75% chord lines.
- Quadrilateral area and centroid use two triangles on the curved mean-camber geometry. Summed panel area is therefore an actual three-dimensional mean-surface area and is not substituted for the existing projected aerodynamic reference area. Horizontal-surface winding produces normals with positive `z`; conventional vertical-tail winding produces normals with positive `y`. Local chord and span directions are unit vectors evaluated from transformed points. Panel ordering is surface, increasing span coordinate, then leading-to-trailing chord index.
- Validation reports rather than repairs invalid settings, parent geometry, nonfinite coordinates, degenerate area, invalid or inconsistent normals, excessive aspect ratio, duplicate panels, disconnected surfaces, and missing station boundaries. Interactive limits are 1–40 chordwise panels, 1–80 spanwise panels per engineering section, and 20,000 total panels.
- Enabled control-surface boundaries and identifiers are preserved, but M5.6 always returns `geometryState='neutral'`. A nonzero current deflection produces an explicit warning. Deflected lattices, curved-hinge segmentation, wakes, Biot–Savart influence, circulation, forces, pressure, induced drag, viscous drag, and stall remain outside this model.

## M5.7 independent geometry verification

- Independent constants and closed-form integrations verify rectangular, trapezoidal, multi-section, asymmetric, tail, control, circle/ellipse, cylinder, and station-refined ellipsoid cases. The complete ledger, tolerances, and computed errors are in `GEOMETRY_BENCHMARKS.md`.
- The maximum fine discretization error is `0.02856%` for a 96-segment closed-cylinder wetted area; the 128-interval station-defined spheroid volume error is `0.02219%`. Analytical planform, tail, transform, and flat-panel results agree to double-precision roundoff. These are geometric errors, not aerodynamic errors.
- A representative cambered, swept, twisted, dihedral mean surface converges from `17.690472` to `17.699828` to `17.701057 m2` over 8, 96, and 384 panels. Its projected reference area remains exactly `17.5 m2`; mesh refinement cannot change analytical references.
- Horizontal bound vortices always point toward increasing global `y`, including the port half; vertical-tail bound vortices point toward increasing `z`. This gives one global circulation orientation. A future solver must not reinterpret port panels as root-to-tip and reverse their bound segment.
- Horizontal control hinge axes are locally root-to-tip: `+y` on starboard and `-y` on port. Differential ailerons use equal local right-hand angles to produce opposite global trailing-edge motion; linked flaps/elevators reverse the port local angle to produce equal global motion.
- M5.7 establishes geometry readiness for a neutral conventional first VLM but does not add wake topology, neighbor/strip indices, ring connectivity, circulation, forces, pressure, or aerodynamic convergence evidence. Those definitions and sign tests are mandatory in M7.

### Illustrative default demonstrator assumptions

The default is an invented, editable conventional subsonic light-aircraft configuration for demonstrating the geometry system; it is not based on a specific aircraft, sizing study, certification basis, or packaging analysis. Its principal assumed dimensions are: fuselage length `9.20 m`, maximum width `1.34 m`, maximum height `1.52 m`, and 11 fuselage stations; wing span `12.00 m`, projected area `18.00 m2`, root leading edge `x=2.20 m`, and root reference height `z=-0.38 m`; horizontal-tail span `4.50 m`, projected area `4.108 m2`, root leading edge `x=7.25 m`, and root height `z=0.36 m`; vertical-tail height `2.05 m`, projected area `2.253 m2`, root leading edge `x=6.55 m`, and base height `z=0.62 m`.

The extra nose, cabin, tail-cone, and empennage break stations are authoritative inputs. They provide a rounded nose, nearly constant cabin, gradual upswept tail cone, low-wing attachment, fuselage-mounted horizontal stabilizer, and dorsal vertical stabilizer. Component paint uses smooth normals from those generated meshes with physically based roughness/clearcoat settings; no decorative shell, fairing, hidden attachment mesh, or hardcoded aircraft asset is added. These geometry assumptions do not alter the entered mass model or imply internal accommodation, structural continuity, aerodynamic optimization, or flightworthiness.

## M6.2 sectional polar evaluation

`src/engineering/aerodynamicPolars.ts` is a pure, deterministic evaluator for versioned two-dimensional airfoil datasets. It uses linear interpolation in angle of attack and Mach and linear interpolation in `ln(Re)`; no extrapolation or stall behavior is inferred. Only compatible geometry identity, coefficient/moment convention, transition assumptions, and known methodology groups are combined. Exact, interpolated, unsupported, and invalid statuses include bounds, support IDs, provenance, warnings, and library revision. Operating conditions use the existing ISA troposphere plus Sutherland air viscosity.

The evaluator is intentionally not an XFOIL, CFD, VLM, aircraft-performance, or 2-D-to-3-D substitution model.

## M6.3 interactive airfoil analysis

`engineering/airfoilAnalysis.ts` derives geometry metrics from actual normalized surfaces, creates gap-aware segmented plot data, summarizes sampled polar extrema and a documented `[-5,5] deg` lift-slope fit, compares compatible datasets through the M6.2 evaluator, and exports traceable CSV rows. Continuous curves are never drawn through unsupported or rejected points. All values remain sectional two-dimensional results.

## M6.4 verification and M7 boundary

Independent verification is maintained in `docs/AIRFOIL_BENCHMARKS.md` and `src/validation/m6_4AirfoilBenchmarks.test.ts`. It checks NACA geometry, imported normalization, synthetic interpolation, atmosphere/viscosity, sampled performance analysis, gap handling, and published-data provenance. Future VLM work may consume local geometry, airfoil IDs, chord, operating conditions, sectional coefficients, validity bounds, dataset IDs, and provenance, but must separately define geometric versus effective sectional angle of attack and avoid double-counting profile drag, induced drag, or moments.

## Later physics
- Aerodynamics: add sourced airfoil polars, lifting-line or VLM, geometry-sensitive spanwise loads and component drag buildup. VLM is inviscid and is not a stall/viscous drag model.
- Structures: add geometry-varying stiffness, wing self-weight, torsion, shear stress and validated aerodynamic load transfer; later buckling, modal, fatigue and FEA comparison.
- Performance/propulsion: add propulsion-specific maps, changing mass/energy state, takeoff integration and wind-aware missions.

## M9.1 propulsion architecture and numerical foundation

M9.1 adds the versioned contracts and pure numerical helpers described in [`PROPULSION_METHOD.md`](PROPULSION_METHOD.md). The supported architectural units are electric-motor-driven propellers and piston-engine-driven propellers with explicitly identified installations, energy sources, mechanical drivetrain boundaries, component ownership, and operating limits. Turbine, hybrid-electric, hydrogen fuel-cell, distributed-interaction, slipstream, reverse-thrust, regeneration, windmilling, governor-dynamics, and unsupported map cases remain explicit unsupported or partial states.

The existing aggregate `AircraftDesign.propulsion` contract remains authoritative for M4 performance, constraints, and preliminary sizing. M9.1 audits its installed shaft-power, efficiency, reserve, and effective energy semantics without silently replacing them or applying component efficiencies twice. New component data cannot silently alter M4 candidate generation or the illustrative 1200 kg aircraft mass.

M9.1 implements SI shaft mechanics, electrical input/output accounting, trapezoidal power-history integration, thrust-vector/moment summation, propeller `J`/`CT`/`CP`/`CQ` conversions, static/forward-flight applicability guards, ideal actuator-disk reference equations, ISA-backed operating conditions, simplified tip-speed diagnostics, provenance-aware bounded linear/bilinear interpolation, and a partial propulsion-component mass ledger. It does not implement component operating maps, battery electrochemistry, piston-engine maps, propeller operating-point matching, full aircraft mass hierarchy, inertia, mission segments, takeoff, or propulsion UI integration.

## M9.2 electric motor, ESC and battery modeling

M9.2 adds pure TypeScript component contracts and engineering helpers for compatible-SI motor equivalent circuits, bounded motor performance maps, ESC input/output/loss accounting, series-parallel cell/pack scaling, SOC-dependent open-circuit voltage and resistance maps, internal-resistance voltage sag, stable constant-power discharge, endurance segments, shared-battery powertrain evaluation, and propulsion component mass accounting. Results retain provenance, model status, warnings, and explicit limit violations. The focused inspector is mounted in the existing Performance workspace with manufactured compatibility-fixture defaults; it does not migrate the authoritative aircraft design schema or feed M4 sizing.

M9.2 intentionally stops at a supplied shaft operating point. It does not implement propeller maps or matching, piston engines, thermal/aging/electrochemical battery behavior, balancing, regeneration, phase-current switching behavior, aircraft mass hierarchy, mission/takeoff integration, or full sizing workflow behavior. Independent Cases A-J are in the M9.2 benchmark ledger and all use manufactured numerical fixtures.

## M9.3 propeller maps and coupled operating-point solver

M9.3 adds traceable UIUC experimental propeller fixtures, UIUC/generic import validation, static and forward-flight coefficient evaluation, irregular RPM/J interpolation without rectangular-grid completion, dimensional thrust/power/torque/efficiency conversion, and a bounded direct-drive motor-propeller-battery solver. The solver uses the existing M9.2 analytical motor, ESC and battery models and an explicit effective-voltage command approximation; it does not infer an arbitrary physical throttle law. Solver diagnostics retain intervals, residuals, iteration history, tolerances, root multiplicity, stale revisions and unsupported coverage.

The workspace preserves M9.2 prescribed shaft/RPM workflows and adds propeller selection, source classification, static/forward evaluation, coupled command solving, plots and diagnostics. It remains an illustrative engineering workflow: no blade design, BEM, CFD, slipstream, structural propeller model, mission trajectory, takeoff model, or complete physical powertrain validation is implemented.

Independent manufactured verification is recorded in [`PROPULSION_BENCHMARKS.md`](PROPULSION_BENCHMARKS.md). The benchmark suite verifies equations and contract behavior only; no physical propeller or manufacturer validation is claimed.
- Stability: add trim, control authority, sourced aerodynamic derivatives and later linearized eigenmodes.
- Weight: empirical or component-based estimates with applicability and source; distinguish mass/force; iterate mass closure.
- Optimization: bounded design variables such as span, area, taper, power, spar sizing. Minimize fuel/energy or mass under range, stall, takeoff, stress, static margin and other justified constraints. Start with parameter sweeps; later constrained numerical algorithms and Pareto fronts. Never label an infeasible design as optimized.

## M7.6 sectional profile-drag model

The optional VLM post-processor uses the existing M6 polar and atmosphere contracts. It computes strip area, local chord, `q`, Reynolds and Mach, then inverts a compatible polar on a unique monotone attached-flow `CL` branch. Profile drag is integrated as `q * CD * strip area`; finite-wing induced drag remains the independent VLM result. Missing/unknown/incompatible data, mixed airfoils, unsupported ranges, non-monotone branches, sweep and crossflow are explicit unsupported states. No extrapolation, nonlinear viscous circulation iteration, stall, compressibility, fuselage or aircraft parasite drag is included. `CDp` and `CDi + CDp` are lifting-surface-only quantities.

## Limits
These are preliminary model proposals, not a complete derivation or an airworthiness analysis. Document source, assumptions, valid regime, uncertainty and benchmarks before releasing a model. Do not silently implement arbitrary coefficients or build-critical dimensions. Advanced models may use AeroSandbox/SciPy rather than reinventing solvers.

## M8.4 member stress recovery and failure screening

- `domain/structuralStress.ts` versions stress samples, member summaries, critical locations, failure checks, local buckling inputs/results, availability statuses, source revisions, load-selection/profile provenance, assumptions and limitations. `engineering/structuralStress.ts` is pure and consumes M8.1 member/section properties plus M8.3 end resultants.
- Normal stress is recovered from the stiffness-weighted elastic neutral axis with axial strain, chord bending, normal bending and retained product-of-inertia coupling. Recovered axial force and both bending moments are independently re-integrated over detailed upper/lower skins, front/rear webs, spar-cap booms and stringer booms; mismatch is reported rather than hidden.
- Signed single-cell torsion uses `q=T/(2Am)` and `tau=q/t` for thin-wall members with M8.1 area/thickness/material provenance. Actual transverse shear is unsupported for the current mixed/asymmetric wingbox; the exported `VQ/(It)` calculation is limited to a homogeneous rectangular benchmark. Combined von-Mises/principal stress is unavailable when required components are unavailable.
- Yield, ultimate and shear screening never substitutes one allowable for another. Zero demand, missing allowables, raw factor of safety, required safety factor and margin are distinct result fields. Elastic plate buckling requires explicit panel dimensions and coefficient/provenance; no geometry is inferred.
- Actual 128-panel positive/negative/sideslip and 512-panel manufactured-profile cases reproduce supplied axial/bending resultants to relative error below `4.21e-15`. The result remains `incomplete` for unsupported transverse shear/combined stress and partial profile coverage. No UI, certification, FEA, nonlinear, fatigue, or aeroelastic claim is made.

## M8.7 structural mass and preliminary load cases

`StructuralMassResult` is a separately versioned, modeled-main-wing result. It integrates actual member areas, declared material densities and physical member center paths, preserving branch/member/material totals and first moments. `StructuralLoadCaseDefinition` distinguishes aerodynamic, self-weight, translational-inertia, combined and screening load-factor cases. The integrated case preserves source contributions and six-component wrenches and remains revision-bound to the aerodynamic, design, structural and material inputs. It does not claim complete-aircraft mass, inertia, trim or certification loading.

## M8.6 verification boundary

M8.6 does not change the M8.1–M8.4 equations. It adds independent analytical references for section properties, cantilever load cases, torsion, signed stress recovery and elastic plate buckling; actual fixed-source VLM-to-structure refinement; and an applicability audit. The benchmark thresholds and evidence classes are defined before results in [`STRUCTURAL_BENCHMARKS.md`](STRUCTURAL_BENCHMARKS.md). External solver agreement and experimental validation are separate evidence classes and remain pending where inputs or tools are unavailable.
## M9.4 piston propulsion

[`src/engineering/pistonPropulsion.ts`](../src/engineering/pistonPropulsion.ts) owns versioned piston evaluation, bounded CSV map import, engine–propeller equilibrium, constant-point fuel integration/endurance, and the mass-ledger adapter. It uses `P=Q omega`, `P_prop=eta_gearbox P_engine`, `mdot=BSFC P_kW/1000`, fuel density and optional LHV. Maps require complete bounded cells and provenance; the density-power altitude proxy is explicitly unvalidated. [`src/components/PistonPropulsionWorkspace.tsx`](../src/components/PistonPropulsionWorkspace.tsx) provides the Performance inspector without mutating `AircraftDesign` or removing the electric path.

## M9.5 mass, CG and inertia model

The new hierarchy sums only physical component leaves, maintains grouping subtotals, applies bounded operating/payload/fuel loading, reports empty/operating/loaded masses and 3-D CG, and compares totals with the untouched authoritative mass using an explicit tolerance. Batteries remain fixed installed mass. Body-aligned primitive or supplied intrinsic inertia is combined by the full tensor parallel-axis theorem; absent inertia is unavailable, never assumed zero. An untransformed local tensor is unsupported. Complete methods, units, assumptions, bounds and tensor-sign conventions are documented in [PROPULSION_METHOD.md](PROPULSION_METHOD.md).

The inspector provides component/assembly editing, position/source/confidence/inertia inputs, loading cases, optional user CG limits, mass/CG/tensor outputs, a sampled envelope plot, warnings and stale-result suppression. This is a standalone mass-analysis snapshot, not a mission simulator or sizing integration.
## M9.6 integrated propulsion / mass requirements model

The [sizing composition](../src/engineering/propulsionSizing.ts) evaluates finite supplied equipment candidates against declared steady thrust or parabolic-drag/climb requirements and explicit durations. It combines bounded electric SOC sampling or piston fuel/gearbox accounting with replacement-slot mass proposals and start/end CG/inertia. The selected result is the lightest feasible evaluable candidate, not a universal optimum. Full equations, SI units, reserve definitions and numerical bounds are in [PROPULSION_METHOD.md](PROPULSION_METHOD.md); independent evidence is in [PROPULSION_BENCHMARKS.md](PROPULSION_BENCHMARKS.md).

The inherited M9.4 BSFC conversion is corrected to `mdot_kg_h=BSFC_g_kWh*P_W/1e6`. Direct manufacturer fuel-flow observations remain separate. The single-unit electric root scan refines validity boundaries rather than extrapolating. No chemical/thermal engine cycle, flight mission, arbitrary geometry sizing or automatic mass overwrite is claimed. M8.6 findings and M10.5/M11.5 gates are unchanged.
