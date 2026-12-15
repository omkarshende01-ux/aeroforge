# M7.1 vortex element mathematics and numerical foundation

## M7.3 circulation, forces, and moments

M7.3 solves the M7.2 fixed-`+x` ring system `A Gamma=b` and recovers preliminary steady, incompressible, inviscid, attached-flow loads. Inputs include density, the aircraft-axis air-relative freestream vector, explicit reference area `S`, span `b`, mean chord `c`, and moment-reference point. The result is versioned and retains the source design revision, mesh configuration, operating conditions, input matrix and boundary vector, panel circulations, edge strengths, distributed loads, units implicit in field names, diagnostics, timings, warnings and limitations. `isVlmResultStale` compares the stored schema/revision with the current authoritative design and, when supplied, the current mesh configuration and panel IDs; callers must apply it after later edits. It relies on the authoritative design revision and does not fingerprint arbitrary in-place mesh-coordinate mutations.

### Linear system and diagnostics

Dense double-precision LU factorization uses deterministic partial row pivoting. It copies `A`, applies a row permutation, and performs forward/back substitution; neither `A` nor `b` is changed, no inverse is formed, and no diagonal correction is added. A pivot no greater than `epsilon_machine * N * ||A||_infinity` is rejected as numerically unresolved. Non-finite matrices, solutions, diagnostics and invalid dimensions are rejected. A minimum absolute LU pivot divided by `||A||_infinity` below `1e-10` generates a warning. This is a **pivot proxy**, not a condition-number estimate or a guarantee that the system is well conditioned; pivot growth above `1e8` also warns.

The stored collocation residual vector is `r=A Gamma-b` in `m/s`, the absolute residual is `||r||_infinity`, the normalized residual is `||r||_infinity/||b||_infinity` (zero when both are zero), and the relative backward error is `||r||_infinity/(||A||_infinity ||Gamma||_infinity+||b||_infinity)`. A backward error above `1e-10` warns. A small residual only shows that the computed vector nearly satisfies the supplied discrete equations: an ill-conditioned system can still have a large solution error. The pivot proxy cannot detect every ill-conditioned matrix. `success`, `warning`, `invalid`, and `failed` statuses preserve these distinctions.

### Circulation and near-field force recovery

Panel `Gamma_c` is a ring strength, not a physical bound-filament strength. Every unique edge uses the signed owner sum from M7.2: a chordwise bound edge carries `Gamma_c-Gamma_(c-1)`, each spanwise connector carries the corresponding difference between strips, and trailing wake rays carry signed differences of trailing-row strengths. Summing the chordwise bound strengths on a strip telescopes to the trailing panel's `Gamma`, which is recorded as the strip circulation. No wake or shared edge is counted twice.

For each unique finite surface edge (spanwise bound **and** chordwise connector), the midpoint local velocity is freestream plus the induced velocity of all other nonzero-strength physical edges and wake rays. The target edge's own singular induced velocity is excluded in its entirety. Each source uses the M7.1 analytical ideal-filament kernel; a truly singular interaction fails force recovery, and near-singular/scale warnings are retained. The steady Kutta–Joukowski edge force and moment are

```text
F_e = rho * Gamma_e * (V_local,e cross (end_e - start_e))
M_e = (midpoint_e - reference_point) cross F_e
```

This is a midpoint near-field force estimate, including finite chordwise surface filaments. Wake rays induce velocity but are not themselves assigned body forces. For a connector shared by two strips, its single physical force and moment are apportioned one half to each strip for bookkeeping; an edge on an outer boundary belongs wholly to its one strip. Allocations sum to one and therefore preserve integrated component loads. Such allocation is a discretization convention, not a claim of resolved structural load distribution. Spanwise lift per unit span divides strip lift by projected `y` width (horizontal surfaces) or `z` width (vertical tail). Each strip retains its physical edge positions, vectors, local velocities, circulations, forces and moments for later load-transfer design.

The method follows the usual vortex-filament Kutta–Joukowski formulation and oriented-ring effective strengths; see the primary research formulation in [Aerodynamic Modeling and Simulation of Multi-Lifting Surfaces Based on the Unsteady Vortex Lattice Method](https://www.mdpi.com/2226-4310/10/2/203). M7.3 uses only the steady part. The near-field wind-axis drag is the signed projection of the integrated inviscid force on the freestream direction; it is not aircraft-axis `Fx`, total aircraft drag, or a Trefftz-plane result. A negative net value beyond `1e-10 max(qS,1 N)` is returned unchanged with a nonphysical-result warning, never clamped. Cross-component interference may yield negative *individual* strip or component contributions; only the net check is used. Near-field induced drag is sensitive to discretization and fixed-wake assumptions and must be independently checked in M7.5.

### Wind axes, moment signs, and coefficients

With `Dhat=V_inf/|V_inf|`, `Lhat=normalize([-V_z,0,V_x])`, and `Yhat=Lhat cross Dhat`, `D=F dot Dhat`, `L=F dot Lhat`, `Y=F dot Yhat`. Thus drag is positive downstream, lift is positive generally up, and side force is positive generally starboard. Freestream must have positive aircraft `x` and a nonzero `x-z` component. `q=rho|V_inf|^2/2`, `CL=L/(qS)`, `CDi=D/(qS)`, and `CY=Y/(qS)`.

Moments remain right-handed aircraft-axis vector components: `Cl=M_x/(qSb)` is positive about `+x` aft (starboard wing rises), `Cm=M_y/(qSc)` is positive about `+y` starboard (nose up), and `Cn=M_z/(qSb)` is positive about `+z` up (nose turns port). Reference translation is `M_new=M_old+(r_old-r_new) cross F`. These are not conventional forward-right-down body-axis roll/yaw signs; consumers must transform explicitly. No total drag or lift-to-drag ratio is reported.

### Verification, preliminary results and performance

Independent linear tests cover known and row-pivoted systems, manufactured circulation, singular and near-singular matrices, preserved inputs, per-row residuals, and independently recomputed backward error. For the flat single-panel M7.2 case, `A=-0.5150362148004839 1/m`, hence `Gamma=-V sin(alpha)/A`; the wake induces `w=-Gamma/(2pi)` at the bound midpoint, yielding `Fx=-2 rho Gamma (V sin(alpha)+w)` and `Fz=2 rho Gamma V cos(alpha)`. The tests reproduce this force, its wind-axis projection, zero/positive/negative incidence, density/speed scaling, moment translation, fin/sideslip sign, equal/unequal shared strengths and exact strip/component allocation. These checks do not establish aerodynamic convergence.

For a flat rectangular wing `b=10 m`, `c=2 m`, `AR=5`, `alpha=0.05 rad`, `V=30 m/s`, `rho=1.225 kg/m^3`, 4 chordwise by 16 full-span uniform panels, the computed `CL=0.205429` and near-field `CDi=0.00255664`. The elementary elliptic-loading lifting-line estimate `CL=2pi AR/(AR+2) * alpha=0.224399` is 8.46% higher; using the computed CL, `CL^2/(pi AR)=0.0026866`, about 4.8% higher than the near-field drag. These are preliminary sanity checks with different loading/discretization assumptions, not external validation or convergence acceptance.

On Windows with Node v26.13.1, a single local run of `npx vite-node src/validation/m7_3PerformanceAudit.ts` on the illustrative default aircraft at `V=50 m/s`, `alpha=4 deg`, `rho=1.225 kg/m^3` and moment reference `(0,0,0) m` measured:

| Panels | Assembly | LU factorization | Substitution | Force recovery | Total | Matrix bytes | Max residual | Backward error | Minimum relative pivot |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 128 | 61.4 ms | 9.5 ms | 1.1 ms | 156.6 ms | 232.1 ms | 131,072 | 2.22e-14 m/s | 8.32e-17 | 0.0674 |
| 512 | 878.7 ms | 149.4 ms | 0.57 ms | 2246.8 ms | 3286.8 ms | 2,097,152 | 1.61e-13 m/s | 1.44e-16 | 0.0357 |

The 128/512 runs yield `CL=0.454621/0.465109` and `CDi=0.0076140/0.0083624`; moments are about the stated origin, not the aircraft CG. Both carry near-singular/extreme-scale warnings from almost collinear extensions of adjacent surface filaments. They are preliminary results, not proof of convergence. Timings are machine- and runtime-dependent. The original dense matrix plus LU copy require `16N^2` bytes (4 MiB at 512, 16 MiB at the 1024 cap), excluding topology, vectors, objects and runtime overhead; a 512-panel original matrix alone is 2 MiB. LU costs `O(N^3)`, assembly and edge-induced velocity recovery `O(N^2)` in this implementation, while strip allocation adds bookkeeping overhead. A worker may be necessary for interactive use.

Comprehensive published aerodynamic comparisons, systematic panel refinement, cross-surface-intersection checks, and a far-field drag cross-check remain future gates. Fixed-axis wake alignment is warned above 10 degrees angle of attack or sideslip; the threshold is a warning convention, not a validated physical boundary. Viscous/profile drag, stall, compressibility, wake roll-up, deflected-control aerodynamics and structural coupling remain unavailable.

## M7.2 fixed-wake ring topology and influence system

M7.2 extends the M7.1 element foundation with a solver-independent model-v1 lattice and dense aerodynamic influence system. Aircraft axes, circulation signs, M5.7 normal orientations, and SI units remain unchanged. The wake is fixed to the **aircraft `+x` axis**, not rotated to follow freestream angle of attack or sideslip. No wake relaxation is performed.

For each span strip and chord row `c`, the front span edge is the existing panel-local quarter-chord bound segment `A_c -> B_c`. For a non-trailing row the back span edge is the next row's bound segment, with opposite direction. The lateral connectors join corresponding endpoints. For the final row, lateral connectors end at the physical trailing-edge corners and continue downstream as semi-infinite rays; the physical trailing-edge span edge of a closed surface ring is exactly cancelled by the front edge of its wake sheet. There is consequently no remaining physical trailing-edge span filament in this equivalent open-ring basis:

```text
          A_c -----> B_c                +span
           ^          |                 (port -> starboard / base -> tip)
           |          v
       A_(c+1) <--- B_(c+1)             interior ring, opposite rear edge

          A_TE <---- B_TE               cancelled sheet interface (not evaluated)
           ^          |
      infinity       infinity            A ray carries -Gamma; B ray +Gamma
```

Each panel's independent unknown `Gamma_c` is its oriented ring/wake-sheet strength in `m^2/s`. Each unique physical edge stores its ordered geometry and signed panel uses. Its physical strength is `sum(sign * Gamma_panel)`. For a shared chordwise bound edge, strength is `Gamma_c - Gamma_(c-1)` in global increasing-span orientation; the front edge of the leading row carries `Gamma_0`. Shared spanwise connectors carry the difference of neighboring strip strengths. Wake ray strength at an internal span station is the difference between the trailing-row strengths of adjacent strips; outside tips carry the corresponding signed trailing-row strength. Equal adjacent values cancel exactly; unequal values remain. No complete horseshoe wake is attached to interior chord rows.

Topology is ordered by wing, horizontal tail, vertical tail, increasing physical span index, then increasing chord index. Each panel records chordwise and spanwise neighbors; each strip records its panel IDs and trailing panel. Edges retain parent surface, orientation, owners, and unit-strength signs. Grid neighbors must share panel corners and vortex nodes. Fixed wake rays originate only at physical trailing-edge nodes, with one ray per span station per surface.

For panel `i`, normal `n_i`, prescribed freestream `V_inf` and unit-circulation basis velocity `V_ij`, no penetration requires

```text
n_i dot (V_inf + sum_j Gamma_j V_ij) = 0
A_ij = n_i dot V_ij       b_i = -n_i dot V_inf       A Gamma = b
```

Rows are collocation panels, columns are independent panel rings; the explicit row/column ID arrays describe the row-major `Float64Array` index `i*N+j`. `A` is `1/m`, `Gamma` is `m^2/s`, and `b` is `m/s`. Each unit edge is evaluated once per collocation point via the verified M7.1 finite/ray kernel, then its signed projection is accumulated into its owner columns. There is no diagonal correction, core regularization, inversion, or circulation solve. For fixed geometry and the fixed `+x` wake, `A` is independent of freestream speed and direction; `b` varies linearly with the freestream vector.

Construction rejects stale revisions, invalid/unsupported mesh versions and configurations, deflected controls, invalid geometry/normals, duplicate panel IDs, positive-area projected overlap within each surface, nonconforming or incomplete grid adjacency, inconsistent trailing flags, invalid edge ownership, non-finite/zero freestream, and more than 1024 panels. Singular M7.1 evaluations reject the matrix; near-singular warnings remain visible. A matrix is returned only if every entry and boundary value is finite. The source mesh's own validation remains required. The overlap check conservatively assumes convex conventional panels in their `x-y` or `x-z` reference projection; it is not a general three-dimensional intersection detector and does not test intersections between distinct surfaces. Grid-connected conventional neutral surfaces are the supported domain, not arbitrary nonconforming or intersecting geometries.

For `N` panels and `E=O(N)` unique edges, the current evaluation costs `O(N E)`, projected-overlap checks cost `O(N^2)`, and storage for `A` is exactly `8N^2` bytes, plus `O(N)` topology, boundary vector and diagnostics. A cost warning is emitted above 512 panels; the 1024-panel hard cap limits the matrix itself to 8 MiB, not a responsiveness guarantee. On Windows with Node v26.13.1, one local non-browser run including topology construction and matrix assembly measured: 128 panels, `61.8 ms`, `131,072` matrix bytes; 512 panels, `646.7 ms`, `2,097,152` matrix bytes. Both returned no errors or warnings. Reproduce with `npx vite-node src/validation/m7_2PerformanceAudit.ts`. Timing is machine- and runtime-dependent and should not be treated as a browser responsiveness guarantee.

### M7.2 independent benchmarks

For a flat rectangular panel spanning `y=-1..1 m`, `x=0..1 m`, with collocation at `x=0.75 m`, unit circulation and normal `+z`, direct finite-segment and semi-infinite line integration gives `A_00=-0.5150362148004839 1/m`. The implemented result agrees within `5e-14` absolute. For two chordwise panels on the same geometry, bound positions are `x=0.125,0.625 m`, collocation positions `0.375,0.875 m`; independently integrating the four finite edges of the front ring and the rear horseshoe yields

```text
A = [ -1.3124252824141047   0.4970576981151570 ]  1/m
    [  0.3909544027205601  -0.8153675842989476 ]
```

All four entries pass `5e-13` absolute tolerance. For `V_inf=(10,0,1) m/s`, independent `-n dot V_inf` gives `b=(-1,-1) m/s` exactly. The test suite also checks equal-strength cancellation, unequal strength `5-2=3 m^2/s`, trailing wake strength, mirrored matrix symmetry, asymmetric geometry, tails, sweep/taper/twist/dihedral, sideslip, speed scaling, deterministic IDs, translation, rotation about the fixed wake axis, stale/invalid/singular/near-singular cases and the cap. These verify matrix construction, not a converged aircraft aerodynamic solution.

### M7.2-to-M7.3 handoff

M7.2 left the matrix and boundary vector ready for a circulation-solver milestone; M7.3 adds the pivoted solve, residuals, conditioning proxy and preliminary force/moment method described above. A reliable condition-number estimate, systematic aerodynamic convergence, and independent published-case validation remain open. Wake relaxation, compressibility, profile drag and stall remain out of scope.

## Scope and model identity

M7.1 implements model-v1 ideal vortex elements for a conventional, steady, incompressible, inviscid, attached-flow vortex lattice method. M7.1 itself provides analytical induced-velocity kernels and versioned result contracts only; M7.2 builds the fixed-wake influence system and M7.3 solves it and recovers preliminary loads. No milestone adds viscous/profile drag, predicts stall, or applies compressibility corrections.

All geometry is in metres, circulation `Gamma` is in `m^2/s`, and induced velocity is in `m/s`. Angles passed to the M7.1 freestream helper are radians. The implementation is pure TypeScript and has no React, Three.js, state, or visualization dependency.

## Coordinate, flow, normal, and circulation conventions

AeroForge retains the M5.7 right-handed aircraft-fixed axes:

- `+x` is aft from the aircraft nose, `+y` is starboard, and `+z` is up.
- The freestream velocity is the air velocity relative to the fixed aircraft. At zero angle it points downstream in `+x`.
- Positive angle of attack rotates the freestream toward `+z`. Positive sideslip means wind from starboard and gives a freestream component in `-y`.
- For speed `V`, angle of attack `alpha`, and sideslip `beta`, `V_inf = V[cos(alpha)cos(beta), -sin(beta), sin(alpha)cos(beta)]`.
- Horizontal bound vortices follow the existing analysis-geometry contract from port to starboard. A conventional vertical-tail bound vortex runs base-to-tip.
- Positive circulation follows the right-hand rule about the ordered filament. Reversing endpoint order or changing the circulation sign reverses induced velocity.
- With a horizontal bound segment in `+y` and freestream in `+x`, positive circulation gives positive vertical Kutta-Joukowski force because `V_inf cross dl` points `+z`.
- Wing and horizontal-tail panel normals point generally `+z`; the conventional vertical-tail normal points generally `+y`, exactly as verified in M5.7.

The initial horseshoe is ordered as a finite bound segment `A -> B`, where `A` is the lower global span coordinate and `B` the higher. Its prescribed wake direction is downstream `+x` for the initial straight wake. The `B` wake leg runs `B -> infinity` with `+Gamma`; the `A` leg represents `infinity -> A` and is evaluated as an outward ray with `-Gamma`. This produces one consistently oriented open-at-infinity horseshoe.

## Governing equations

For a filament carrying circulation `Gamma`, the ideal Biot-Savart relation is

```text
dv = Gamma/(4 pi) (dl cross r) / |r|^3
```

where `r` points from the filament integration point to the evaluation point.

### Finite straight segment

For ordered endpoints `A`, `B`, evaluation point `P`, `r1=P-A`, `r2=P-B`, and `r0=B-A`, analytical integration gives

```text
v = Gamma/(4 pi) (r1 cross r2)/|r1 cross r2|^2
    [r0 dot (r1/|r1| - r2/|r2|)]
```

Production uses the algebraically equivalent form

```text
v = Gamma/(4 pi)
    (r1 cross r2)(|r1|+|r2|)
    / [|r1||r2|(|r1||r2| + r1 dot r2)]
```

after nondimensionalizing all difference vectors by a local characteristic length. Cancelling the small `1-cos(theta)` factor avoids the worst far-field subtractive cancellation while preserving the ideal result.

For a segment of half-length `a`, observed at perpendicular distance `R` from its midpoint,

```text
|v| = Gamma a / [2 pi R sqrt(a^2+R^2)]
```

and the infinite-line limit is `Gamma/(2 pi R)`.

### Semi-infinite straight filament

For ray origin `A`, unit direction `d`, `r=P-A`, axial coordinate `s=d dot r`, and perpendicular distance `rho`,

```text
v = Gamma/(4 pi) (d cross r)/rho^2 (1 + s/|r|)
```

For points behind the ray origin (`s<0`), production evaluates the equivalent stable expression `(d cross r)/[|r|(|r|-s)]`. A point exactly on the backward extension is a valid zero-induced-velocity configuration because it is not on the ray and every Biot-Savart cross product is zero.

### Horseshoe and superposition

The horseshoe contribution is

```text
v_H = v_finite(A -> B, Gamma)
    + v_ray(B, wake, Gamma)
    + v_ray(A, wake, -Gamma)
```

Induced velocity is linear: `v_total = sum(v_i)`. Positive, negative, and zero circulation therefore require no separate empirical rule.

## Versioned contracts

Model version 1 defines finite-segment, semi-infinite-filament, and horseshoe geometry. Every evaluation records the complete input element collection, circulation, evaluation position, optional induced-velocity vector, SI unit labels, validity status, structured numerical warnings, and limitations. Status is:

- `valid`: a finite vector is available, including legitimate zero configurations;
- `singular`: a nonzero-circulation evaluation lies on an ideal filament or endpoint within policy tolerance, so no finite velocity is returned;
- `invalid`: geometry, circulation, position, model version, or numerical policy is invalid, so no velocity is returned.

Superposition returns no partial vector when any requested contribution is singular or invalid. This prevents an unusable contribution from being silently omitted.

## Singularity and numerical policy

No vortex-core regularization is present. The mathematical effect is therefore the ideal `1/r` divergence of a line vortex rather than a capped or smoothed core velocity.

The default scale-aware policy uses a relative singularity tolerance of `1e-10` and a near-singular warning distance ratio of `1e-6`. Finite-segment tolerance is based on the largest of segment length and endpoint distances; ray tolerance is based on distance from its origin. A nonzero-circulation point on/near the active filament is `singular`. A valid point outside that band is evaluated analytically and receives a `near-singular` warning inside the warning band.

The implementation distinguishes:

- zero circulation: exact valid zero after finite, nondegenerate geometry is confirmed;
- zero-length segments or zero direction vectors: invalid geometry;
- endpoint coincidence or active-filament coincidence: singular for nonzero circulation;
- a finite segment's exact collinear extension outside its endpoints: valid zero;
- a semi-infinite ray's exact collinear extension behind its origin: valid zero;
- non-finite inputs or finite-range overflow: invalid, never zero;
- extreme scale ratios of at least `1e12`: valid when computable, with a roundoff warning.

Difference vectors are nondimensionalized before products, allowing the verified similar-geometry range from `1e-150 m` through `1e150 m`. IEEE-754 cannot recover small coordinate differences that were already lost when very large absolute coordinates were supplied; callers should keep aircraft geometry near a sensible local origin.

## M5.7 compatibility and proposed M7.2 wake topology

The M5.7 `analysisGeometry` panels already supply ordered quarter-chord bound endpoints, three-quarter-chord collocation points, explicit panel normals, local chord/span directions, and trailing-edge flags. Their tuple shape is structurally compatible with the M7.1 three-vector type, and their SI coordinates require no rendering transform.

The standalone horseshoe primitive does not authorize attaching two infinite wake legs to every chordwise panel. For multiple chordwise panels, M7.2 should assemble panel vortex rings or an equivalent shared-edge topology:

1. Use ordered finite edges around each panel.
2. Share coincident internal edges with opposite orientation; their net strength is the adjacent circulation difference rather than two unrelated wake contributions.
3. Shed downstream wake filaments only from the physical trailing-edge row identified by `trailingEdge`.
4. Deduplicate coincident wake nodes/legs before influence assembly.
5. Use the M7.1 horseshoe directly only for a declared single-chordwise-row formulation or as the analytically equivalent trailing-edge element.

This prevents interior chordwise panels from each producing a full downstream wake and avoids double-counting shared finite edges. Wake roll-up, wake relaxation, free-wake motion, and deflected-control lattices remain outside M7.2's initial fixed-wake scope unless separately approved.

## Independent verification

Expected values are analytical expressions in `m/s` for `Gamma=1 m^2/s`; they are not generated by production functions. The primary acceptance tolerance is `2e-14` relative (or absolute for expected zero). Extreme geometric scaling uses `2e-13` relative.

| ID | Input | Independent expected | Calculated | Maximum error | Result |
|---|---|---:|---:|---:|---|
| VOR-INF-001 | Infinite line along `+x`, `R=1 m` assembled from two rays | `[0,0,1/(2pi)] = [0,0,0.15915494309189535]` | Same | `0` | Pass |
| VOR-FIN-001 | `A=(-1,0,0)`, `B=(1,0,0)`, `P=(0,1,0)` | `[0,0,sqrt(2)/(4pi)] = [0,0,0.11253953951963827]` | `0.11253953951963823` in `z` | `4.1633e-17 m/s`, `3.6995e-16` relative | Pass |
| VOR-SEMI-001 | Ray from origin in `+x`, `P=(0,1,0)` | `[0,0,1/(4pi)] = [0,0,0.07957747154594767]` | Same | `0` | Pass |
| VOR-HS-001 | Bound `(0,-1,0)->(0,1,0)`, wake `+x`, `P=(0,0,1)` | `[sqrt(2)/(4pi),0,-1/(4pi)]` | Same to roundoff | `4.1633e-17 m/s`, `3.6995e-16` relative | Pass |
| VOR-FAR-001 | Finite case at `R=10,20 m` | `0.0015836508738219029`, `0.0003973909291425018`; ratio `3.98512084118059` | Same within tolerance | `<2e-14` relative | Pass |
| VOR-SCALE-001 | Similar finite cases scaled `1e-150`, `1e-9`, `1e9`, `1e150` | Velocity scales as `1/length` | Same | `6.0549e-16` maximum relative | Pass |

Additional automated checks cover circulation linearity, negative circulation, endpoint reversal, superposition, translational invariance, cyclic three-dimensional rotation, symmetric cancellation, zero circulation, zero length, non-finite inputs, endpoint/on-filament/near-filament behavior, collinear extensions, invalid superposition, vector operations, unit contracts, and angle conventions. Across the nominal analytical cases the maximum absolute error is `4.1633e-17 m/s`; across the extreme-scale cases the meaningful maximum is `6.0549e-16` relative (absolute error scales with the deliberately scaled velocity magnitude).

## Physical and numerical limitations

- Ideal line vortices have no viscous core and are undefined on their active filaments.
- Semi-infinite wakes are straight analytical rays; no finite wake length, roll-up, relaxation, or ground effect is modeled.
- M7.1 alone has no no-penetration boundary condition or influence matrix; M7.2 adds both but still has no condition number, residual, circulation solution, aerodynamic loads, reference coefficients, or convergence claim.
- Incompressible inviscid VLM cannot provide profile drag, separation, transition, stall, maximum lift, transonic effects, or viscous pitching moments.
- Existing imported sectional polars remain separate. Their profile drag and moments must not be merged with future inviscid results without an explicit coupling model.
- Deflected-control geometry, unconventional/canted/twin tails, bodies, propeller slipstream, and aeroelastic deformation remain unsupported.

## Method references

- Biot-Savart analytical straight-filament integration and horseshoe superposition follow standard low-speed potential-flow/VLM formulation; see J. Katz and A. Plotkin, *Low-Speed Aerodynamics*, 2nd edition, Cambridge University Press, 2001.
- Geometry axes, panel orientation, and bound-segment ordering are the independently verified M5.7 contracts in `GEOMETRY_BENCHMARKS.md`.
# M7.6 one-way sectional polar coupling

M7.6 is an optional post-processing layer. The VLM circulation, near-field Kutta-Joukowski forces and `CDi` are solved exactly as in M7.5. Each strip derives mesh area, local chord, span location, airfoil assignment, geometric twist/incidence, local sectional `CL`, ISA/Sutherland Reynolds number, Mach number and dynamic pressure. Sectional `CL` is inverted on a unique monotone attached-flow polar branch; the returned angle is an **inferred polar angle**, not the aircraft geometric angle or an induced effective angle. No induced velocity is added to the polar query, so induced drag is not double-counted.

Profile drag is `dD_p = q C_D dS`, with the polar drag vector applied opposite the freestream projected into the local section plane. Strip contributions are summed into wing, horizontal-tail, vertical-tail and lifting-surface totals. `CDp` and `CD = CDi + CDp` are lifting-surface quantities, never total-aircraft drag. Imported 2-D pitching moments are not integrated.

Only complete Reynolds/Mach metadata and compatible source/convention groups are eligible. Unknown Mach is not Mach zero. There is no extrapolation, synthetic fill, nonlinear viscous iteration, stall model, compressibility correction, wake relaxation or body drag. Mixed-airfoil stations, excessive sweep and crossflow are reported unsupported. Partial coverage is visible and unsupported strips do not contribute fabricated zero drag. Results and exports bind design, mesh and airfoil-library revisions, operating conditions, dataset IDs, provenance and warnings.

# M7.4 interactive analysis workspace

M7.5 refinement, planar wake checks, AVL comparisons, TM 1126 normal-force screening and Jones lift, moment and slope screening are recorded in [VLM_BENCHMARKS.md](VLM_BENCHMARKS.md). Separate AR 2/3 and AR 5 refinements pass the predeclared CL/CDi criterion with a limited final span increment; Jones moment sign is physically corroborated, while digitization uncertainty and chordwise moment sensitivity remain. These checks do not change the M7.3 production force model or establish a general aerodynamic operating envelope.

The workspace generates the neutral mesh and executes the existing M7.3 solver in a module Web Worker. Requests carry an identifier and complete input snapshot. A new request, cancellation, navigation away or unmount terminates the worker; its generation token rejects late messages. Angle sweeps contain at most 21 sequential points and independently assemble each point; no influence-matrix reuse is claimed. The UI keeps previous results on navigation and marks them stale when geometry, project mesh settings, operating conditions or workspace settings change. Stale results cannot be exported as current.

Panel colors are signed ring circulation in m²/s or the corresponding strip lift in N, using a symmetric automatic or user-fixed range. The strip value is repeated across chordwise panels for display; it is not a panel force or pressure coefficient. Bound lines, a finite 10 m depiction of the +x semi-infinite wake, collocation points, normals and scaled allocated-edge forces are visualization overlays, not changes to the solver. Wing and horizontal-tail plots use y; vertical-tail plots use z. Component plots use the stored integrated component force and moment vectors. Solver warnings, residuals and pivot proxy remain distinct from physical validation.

Summary, ring circulation, strip loading, component and sweep CSV files and JSON retain solver identity, conditions, references, revision and diagnostics. The owner manually reports that all six files downloaded, opened and contained structured nonempty results: panel CSV had 128 panel rows, component CSV contained all three surfaces, sweep CSV had five angle rows, and JSON held five points with result and mesh data. Separately, browser-side payload inspection verified the 128-panel JSON circulation length, a summary coefficient matching the solver, and expected headers. The integrated browser's automated download event timed out; manual evidence, not that automation, establishes delivery.

On the development browser, the 128- and 512-panel default cases reproduced CL/CDi `0.454621/0.00761401` and `0.465109/0.00836239`; a 512-panel run took approximately 4.0 s in one measurement and a camera-view interaction completed before it finished. Numeric legends, selection of a wing panel, cancellation and operating-condition staleness were observed. Simulated WebGL context loss left the numerical dashboard visible and showed a retry control. On the production build, the 128/512 runs took approximately 2.0/3.6 s; a camera interaction completed while the latter ran, no page exceptions were observed during those runs, and editing wing-tip chord then returning marked the retained result stale and disabled export. These smoke checks do not establish aerodynamic validation.

On 2026-12-04 the owner reported 21/21 manual checks passed: both numerical presets, rotation during a 21-point sweep, signed circulation and strip lift, force vectors, bound/wake visibility, panel selection, automatic/fixed ranges, all surface filters, five-point sweep and 21-point cancellation, stale geometry, all six downloaded and inspected exports, and navigation among the listed workspaces. Subsequent M7.5 comparisons and mesh checks are recorded in `VLM_BENCHMARKS.md`; they do not establish universal accuracy.

At 1280 × 720, the production workspace had no document-level horizontal overflow and the results panel scrolled; a forced WebGL context loss was followed by a successful retry that restored the canvas without losing the displayed numerical results. Other viewport sizes and the complete end-to-end browser checklist have not been established.
