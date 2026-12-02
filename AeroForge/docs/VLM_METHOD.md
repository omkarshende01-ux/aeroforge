# M7.1 vortex element mathematics and numerical foundation

## Scope and model identity

M7.1 implements model-v1 ideal vortex elements for a future conventional, steady, incompressible, inviscid, attached-flow vortex lattice method. It provides analytical induced-velocity kernels and versioned result contracts only. It does not build an aircraft wake, assemble an aerodynamic influence matrix, solve circulation, calculate forces or moments, add viscous/profile drag, predict stall, or apply compressibility corrections.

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
- M7.1 has no no-penetration boundary condition, influence matrix, condition number, residual, circulation solution, aerodynamic loads, reference coefficients, or convergence claim.
- Incompressible inviscid VLM cannot provide profile drag, separation, transition, stall, maximum lift, transonic effects, or viscous pitching moments.
- Existing imported sectional polars remain separate. Their profile drag and moments must not be merged with future inviscid results without an explicit coupling model.
- Deflected-control geometry, unconventional/canted/twin tails, bodies, propeller slipstream, and aeroelastic deformation remain unsupported.

## Method references

- Biot-Savart analytical straight-filament integration and horseshoe superposition follow standard low-speed potential-flow/VLM formulation; see J. Katz and A. Plotkin, *Low-Speed Aerodynamics*, 2nd edition, Cambridge University Press, 2001.
- Geometry axes, panel orientation, and bound-segment ordering are the independently verified M5.7 contracts in `GEOMETRY_BENCHMARKS.md`.
