# M8.1–M8.3 Structural Materials, Sections, Load Transfer, and Beam Response

## Scope

M8.1 establishes a versioned numerical foundation for conventional lifting-surface structure. M8.2 adds a conservative aerodynamic-to-structural load-transfer contract for the main wing. It applies actual M7 inviscid physical-edge loads, and optionally compatible M7.6 sectional profile-drag strip loads, to independent port/starboard wing-box branches. Neither milestone solves beam deflections, recovers stress, estimates failure margins, or estimates full-aircraft structural mass.

The existing constant-`EI` cantilever demonstration in [`src/engineering/structures.ts`](../src/engineering/structures.ts) is preserved and remains the only interactive structural analysis workflow. The M8.1 functions are independent of React, Three.js, Zustand, and the existing beam result.

## Coordinates and references

AeroForge uses a right-handed aircraft-fixed system:

- `x` positive aft;
- `y` positive starboard and spanwise;
- `z` positive up.

The wing-box section is evaluated in the parent-local `x-z` plane at a spanwise `y` station. The beam axis is `+y`; the structural frame explicitly records parent-local chord, parent span and parent-local normal axes. Section primitives store metres and square/cubic/fourth-power metre quantities explicitly in their field names. M8.2 represents port and starboard branches independently: structural span position is nonnegative on both branches, while port maps to the parent negative-`y` wing. The geometric frame remains right-handed; the port branch span axis reverses so local spanwise components follow root-to-tip structural distance.

The authoritative parent is the schema-v3 wing station model. Structural geometry stores the parent geometry model version and design revision. A revision mismatch is stale and is rejected for property generation rather than silently using changed wing geometry.

## Material contract

[`src/domain/structures.ts`](../src/domain/structures.ts) defines model-version-1 homogeneous, linear-elastic, isotropic materials. Each record contains density, `E`, optional `G`, Poisson ratio, optional yield/ultimate/shear properties, provenance, environmental limitations, validity status, assumptions, and warnings.

The provenance class is explicit: measured, published, manufacturer-supplied, illustrative, or user-supplied. A published typical property is not a certified allowable. Missing strength values remain missing; ultimate strength is never copied into a yield field. Composite laminates, orthotropy, laminate stacking sequences, and composite failure criteria are intentionally unsupported.

For an isotropic material, the checked consistency relation is

\[
G = \frac{E}{2(1+\nu)}.
\]

If `G` is absent, this relation derives the effective value and records that it was derived. If `G` is supplied, the relative consistency error must be within `1e-6`. Invalid density, modulus, Poisson ratio, or strength values make the material unusable for section calculations. Incomplete or illustrative records can still support numerical demonstrations, but retain warnings.

## Section primitives and area properties

The pure functions in [`src/engineering/structuralSections.ts`](../src/engineering/structuralSections.ts) support:

- solid rectangles;
- hollow rectangles by outer-minus-inner properties;
- circular and annular sections;
- thin rectangular plates between arbitrary endpoints;
- discrete boom/spar-cap areas;
- composite assemblies of those isotropic members.

For a member with area `A`, centroid `(x,z)`, and local centroidal properties, the composite centroid is

\[
\bar{x}=\frac{\sum A_i x_i}{\sum A_i}, \qquad
\bar{z}=\frac{\sum A_i z_i}{\sum A_i}.
\]

The parallel-axis theorem is applied to both diagonal moments and the product of inertia:

\[
I_{xx}=\sum(I_{xx,i}+A_i\Delta z_i^2),\quad
I_{zz}=\sum(I_{zz,i}+A_i\Delta x_i^2),\quad
I_{xz}=\sum(I_{xz,i}+A_i\Delta x_i\Delta z_i).
\]

The product of inertia is retained. It is not silently set to zero for asymmetric member placement. The principal moments are

\[
I_{1,2}=\frac{I_{xx}+I_{zz}}{2}\pm
\sqrt{\left(\frac{I_{xx}-I_{zz}}{2}\right)^2+I_{xz}^2},
\]

with the reported principal-axis angle measured from local `+x` using
`0.5 atan2(-2 Ixz, Ixx - Izz)`.

Circular and annular sections report their Saint-Venant constant,
`J = πR⁴/2` and `J = π(Ro⁴-Ri⁴)/2`, respectively. A polar second moment and a Saint-Venant torsion constant are distinct quantities; no `J = Ixx + Izz` assumption is made for noncircular members.

## Mixed isotropic stiffness

For a composite section, material stiffness is integrated member-by-member. With axial strain and curvatures represented by `[ε, κx, κz]`, each member contributes the stiffness of its `E A` and `E I` terms. The reported axial stiffness is the direct sum

\[
EA=\sum E_i A_i.
\]

The bending stiffnesses are the Schur-complement values after eliminating the axial strain, and the stiffness-weighted elastic neutral axis is reported. This is a transformed/stiffness-weighted formulation; an arbitrary single modulus is never multiplied by a mixed-material geometric inertia. The geometric centroid remains separately reported for mass and area accounting.

## Thin-walled closed-cell torsion

[`calculateClosedCellTorsion`](../src/engineering/structuralSections.ts) accepts one ordered closed median-line loop. It rejects open paths, zero-area paths, unknown materials, nonpositive thickness, and wall thickness at or above ten percent of its segment length. The documented assumptions are thin walls, one cell, Saint-Venant torsion, and uniform shear flow around the cell.

For median-line area `A_m`, wall segments `ds`, thicknesses `t`, and possibly varying shear moduli `G`, the Bredt–Batho rigidity is

\[
GJ = \frac{4A_m^2}{\oint \frac{ds}{G t}}.
\]

For uniform `G`, the equivalent Saint-Venant constant is also reported:

\[
J = \frac{4A_m^2}{\oint \frac{ds}{t}}.
\]

For variable material `G`, only the directly calculated `GJ` is reported; no universal equivalent modulus or `J` is invented. The section contract does not infer the shear center from the centroid.

## Initial wing-box model

[`src/engineering/structuralWingBox.ts`](../src/engineering/structuralWingBox.ts) implements a version-1 conventional single-cell, two-spar wing-box branch. M8.1 introduced the starboard branch; M8.2 represents an independently validated port branch by mapping structural span distance to the mirrored parent wing:

- front and rear spar webs;
- straight idealized upper and lower skin segments;
- discrete upper and lower spar-cap boom areas at each spar;
- optional discrete upper/lower stringer boom areas;
- independently assigned isotropic materials for each web, skin, cap, and stringer.

Spar and stringer positions are chord fractions of the authoritative wing station. Upper and lower skin median-line points are sampled from the actual airfoil thickness distribution at the spar locations, then connected by straight segments. This is a structural idealization, not a closed render surface and not a shell mesh. Skin and web material does not include cap area; caps are discrete booms at the skin median line, so member intersections are not counted a second time as finite cap geometry.

The evaluator reports member areas, structural width/depth, enclosed median-line area, total area, geometric centroid, mass per unit span, `EA`, stiffness-weighted bending stiffness, and supported torsional rigidity. It rejects spar ordering errors, out-of-envelope placement, excessive thickness, incompatible stringer topology during interpolation, invalid materials, invalid parent wing geometry, and stale parent revisions.

## Spanwise interpolation

Structural stations are ordered from root to tip and include both endpoints. Numeric dimensions, spar chord fractions, cap areas, and stringer areas/locations interpolate linearly at requested positions. Material assignments and stringer identity/surface topology must remain compatible between bracketing stations; otherwise interpolation is explicitly rejected. The generated distribution retains one result per requested position and does not extrapolate outside the structural interval.

## Independent numerical verification

The dedicated tests in [`src/engineering/structuralMaterials.test.ts`](../src/engineering/structuralMaterials.test.ts), [`src/engineering/structuralSections.test.ts`](../src/engineering/structuralSections.test.ts), and [`src/engineering/structuralWingBox.test.ts`](../src/engineering/structuralWingBox.test.ts) use independently derived analytical expectations for:

- isotropic `E`, `G`, and `ν` consistency and invalid definitions;
- solid/hollow rectangle area and inertia;
- circular and annular Saint-Venant constants;
- translation, centroid, first moments, product inertia, principal moments, mass, and `EA`;
- uniform-thickness rectangular closed-cell torsion;
- variable thickness and variable-material `GJ`;
- airfoil-envelope constraints, mixed-material stiffness, spanwise interpolation, and stale geometry.

All 15 focused M8.1/M7.6 tests pass at the current checkpoint. The fixtures are numerical verification data, not certification evidence and not sourced material allowables.

## Limitations and M8.2 readiness

M8.1 does not provide distributed aerodynamic/inertial load mapping, reactions, shear/moment diagrams, torsional loads from aerodynamics, deflection, stress recovery, buckling, fatigue, joints, failure criteria, self-weight iteration, aeroelasticity, or structural optimization. It does not support arbitrary topology, multi-cell torsion, open-section torsion, shells/solids/FEA, composites, fuselage structure, or full-aircraft structural mass.

## M8.6 external torsion and matched-model method

The M8.6 external comparison package uses CalculiX CCX 2.24 in `mm-N-MPa` units. CalculiX FRD shell output can contain expanded surface nodes; those nodes are appropriate for displacement-field fitting but are not interchangeable with base support nodes for reaction summation. Targeted models therefore request base-node displacement/reaction print data in DAT output and retain the FRD rigid-section fit separately. Translation and fit residuals are reported in millimetres and rotations in radians.

The independent circular shaft benchmark is the clean torsion reference: a solid circular shaft is meshed with C3D4/C3D8 elements, loaded by a zero-resultant tangential nodal force couple, and checked against `J=pi*d^4/32`, `theta=TL/(GJ)` and `tau=Tr/J`. The rectangular B31 and thin-wall shell discrepancies remain failed evidence; they are not used to alter Saint-Venant or Bredt-Batho production equations. The matched variable wingbox comparison independently constructs physical S4R walls and B31 cap members from exported supported AeroForge root/mid/tip sections and preserves the six-component transferred wrench. It remains limited by external shell/beam idealisation, end effects, mesh convergence and nominal mixed-element stress extraction.

## M8.2 aerodynamic-to-structural load transfer

[`src/domain/structuralLoads.ts`](../src/domain/structuralLoads.ts) defines a model-version-1 load case. It records source result/mesh/design revisions, structural revision, conditions, reference point, selection, provenance, independent branches, station and interval loads, units, coverage/status, warnings, limitations, and scale-normalized conservation diagnostics. Forces are `N`, force densities are `N/m`, moments/equivalent couples are `N m`, and couple densities are `N m/m`.

[`src/engineering/structuralLoadTransfer.ts`](../src/engineering/structuralLoadTransfer.ts) consumes actual M7 main-wing physical-edge loads without CL/CD reconstruction. Unique edge IDs and M7 shared-edge connector allocation are preserved. Profile drag is accepted only from a current compatible M7.6 result and matching airfoil-library revision; unsupported or partial coverage remains explicit and is never called total-aircraft drag.

For a source wrench applied at `r_source` and a structural target station at `r_target`, the translated moment is `M_target = M_source + (r_source-r_target) x F`. Each source contribution is linearly distributed to bracketing stations by span position, with an equivalent station couple that preserves all three global force and all three global moment components. Root loads split equally between branches; out-of-domain loads are counted as unmapped and make the case invalid rather than being silently dropped.

The transfer is aerodynamic-only: no weight, gravity, inertial, maneuver, gust, certification, safety-factor, reaction, beam-response, stress, deflection, failure-margin, or optimization calculation is included. Independent manufactured and actual-solver verification is in [`structuralLoadTransfer.test.ts`](../src/engineering/structuralLoadTransfer.test.ts) and [`m8_2StructuralLoadTransfer.test.ts`](../src/validation/m8_2StructuralLoadTransfer.test.ts); retained artifacts are [`m8_2_load_transfer.json`](validation/m8_2_load_transfer.json) and [`m8_2_spanwise_loads.svg`](validation/m8_2_spanwise_loads.svg).

## M8.3 variable-stiffness structural beam response

[`src/domain/structuralBeam.ts`](../src/domain/structuralBeam.ts) and [`src/engineering/structuralBeam.ts`](../src/engineering/structuralBeam.ts) define and solve a model-version-1, small-displacement 3D Euler–Bernoulli beam. Each node has six degrees of freedom: global translation `[u_x,u_y,u_z]` in metres and small rotation `[theta_x,theta_y,theta_z]` in radians. Port and starboard branches are independent fixed-root cantilevers with free tips; all six root degrees of freedom are eliminated exactly, with no artificial springs.

The beam reference line is the M8.1 stiffness-weighted elastic neutral axis. At each element, the local right-handed basis is `[beam axis, section normal, section chord]`. The constitutive vector is `[epsilon, kappa_chord, kappa_normal, twist]`; `EA`, both bending rigidities, the M8.1 product-of-inertia coupling, and `GJ` are integrated through the element. Variable section stiffness is represented by Gauss integration and linear endpoint-property interpolation. Local 12-by-12 matrices are transformed to global coordinates and assembled into `K u = f`.

M8.2 station forces are applied once at their structural nodes. M8.2 equivalent station couples are translated from the load-case reference point to the elastic neutral axis and are not reconstructed from coefficients or duplicated from interval loads. The result reports global/local nodal response, deformed reference axes, tip deflection/rotation/twist, element matrices, element end resultants, axial force, both shears, both bending moments, torsion, branch root reactions, spanwise resultants, strain energy, external work, global force/moment residuals, free-DOF/interface residuals, symmetry, backward error, pivot proxy, and warnings for small-deformation applicability.

Recovered element end resultants use the `element-end-resisting-resultant-on-node` convention: `K_e q_e` is the resisting force/moment vector associated with that element end and node in the displayed local/global frame. At an interior node, adjacent element end resultants equal the applied nodal load under equilibrium; at a free tip, the end resultant balances the applied tip load; at the fixed root, the assembled reaction is reported separately. The spanwise diagrams therefore retain expected force/moment jumps at concentrated station loads.

The solver uses the existing finite dense partial-pivot LU routine in [`linearSystem.ts`](../src/engineering/linearSystem.ts), with translational/rotational scaling based on a characteristic branch length. It rejects invalid or stale M8.2 load cases, revision mismatches, invalid sections, nonpositive constitutive stiffness, nonpositive coupled bending determinants, zero-length elements, and solver failures. Partial profile coverage is propagated with warning status rather than promoted to complete coverage. It does not invert `K`, regularize singular systems, calculate stress/failure/margins, include shear deformation or warping, infer shear-center offsets, model joints/fuselage flexibility, apply gravity/inertia/maneuver factors, or feed deflection back into aerodynamics.

The focused tests in [`structuralBeam.test.ts`](../src/engineering/structuralBeam.test.ts) cover local axial/torsion/bending/product-coupled matrix assembly, invalid stiffness, actual 128/512-panel positive-AoA loads, negative-AoA, sideslip, stale revisions, fixed-root equilibrium, nonnegative energy, and full-coverage manufactured profile provenance. Benchmark artifacts are [`m8_3_structural_beam.json`](validation/m8_3_structural_beam.json), [`m8_3_structural_beam.csv`](validation/m8_3_structural_beam.csv), and [`m8_3_tip_deflection.svg`](validation/m8_3_tip_deflection.svg). The illustrative box/material source is a numerical demonstration, not physical validation or certification evidence.

## M8.4 member stress recovery and preliminary screening

[`src/domain/structuralStress.ts`](../src/domain/structuralStress.ts) and [`src/engineering/structuralStress.ts`](../src/engineering/structuralStress.ts) add a version-1 stress result contract without changing the aerodynamic source or duplicating M8.2 loads. Stress recovery consumes the M8.3 element-end resisting resultants, M8.1 section stiffness, detailed skin/web/cap/stringer member geometry, and resolved material records. The elastic neutral axis is an absolute section coordinate; its stiffness-weighted definition is retained separately from the geometric centroid.

For each member sample, compatible generalized strain is `epsilon = epsilon_NA - kappa_chord * (z-z_NA) + kappa_normal * (x-x_NA)`. Axial and biaxial bending components are retained independently, with M8.1 product-of-inertia coupling inverted through the positive-definite bending stiffness matrix. Recovered member force and both bending moments are summed and compared with the supplied M8.3 resultant; a case is invalid if the declared reproduction tolerance is not met. Samples cover member endpoints and centers, and summaries/critical locations retain branch, span, member, material, provenance, utilization, factor-of-safety and margin context.

Supported torsional wall shear reuses the M8.1 single-cell Bredt–Batho model with signed `q=T/(2 A_m)` and member-specific `tau=q/t`, including variable wall thickness. The current mixed/asymmetric wing-box does not claim a transverse shear-flow solution: a homogeneous rectangular `VQ/(I t)` benchmark helper is exported and tested, but actual wing-box transverse shear is explicitly unsupported. Von-Mises/principal stress is unavailable whenever the required shear components are missing; no zero shear is substituted.

Failure screening keeps tensile/compressive yield, ultimate tension/compression, and shear allowables separate. Missing allowables are unavailable, zero demand is explicit, and the required safety factor scales the reported margin without changing the raw factor of safety. Local elastic plate buckling is supported only when width, unsupported length, thickness, boundary condition, coefficient, material and provenance are explicitly supplied; no dimensions are invented from the wing-box idealization. Results remain `incomplete` when shear, combined stress, profile coverage, or allowables are incomplete. Actual evidence is retained in [`m8_4_structural_stress.json`](validation/m8_4_structural_stress.json), [`m8_4_structural_stress.csv`](validation/m8_4_structural_stress.csv), and [`m8_4_structural_stress.svg`](validation/m8_4_structural_stress.svg). M8.5 UI integration is not part of this milestone.

## M8.5 interactive workspace and worker pipeline

The M8.5 UI is implemented in `src/components/StructuralWorkspace.tsx` and uses the authoritative `StructuralGeometryModel` and `IsotropicStructuralMaterial` contracts. It supports both wing branches, station insertion/removal/reset, spar chord fractions, skin/web thickness, cap area, stringers and material assignment. Display conversions are UI-only: entered mm/mm² values are converted to metres/metres² before state updates. Geometry and material revisions are part of the result signature; any edit marks a prior result stale.

The worker pipeline in `src/engineering/structuralWorkspace.ts` and `src/workers/structural.worker.ts` runs these stages in order: validation, aerodynamic source selection/generation, M8.2 load transfer, M8.3 beam solve, M8.4 stress/failure screening, and completion. A compatible current VLM result may be reused; otherwise the worker generates a new requested source. The client discards responses from superseded generations and cancels the worker on cleanup.

The cross-section view is an actual airfoil-section projection with configured thin-wall members and booms. It reports area, inertias, coupling, axial/bending/torsional stiffness, centroid and elastic neutral axis. It intentionally does not claim a shear center. Result dashboards and plots use returned arrays from the beam/stress results. Unsupported quantities are rendered as `UNAVAILABLE`; no zero is substituted for missing strength data, transverse shear recovery, or combined stress.

Exports are result snapshots only: JSON preserves the full structural result and CSV includes branch/span/member stress, torsion, utilization, factor of safety, margin and status. The illustrative default aluminum record is labeled as such and is not a certified allowable.

### M8.5 browser smoke checklist

1. Open **Structural analysis** and confirm the 3D viewport, station editor, material inspector and source-load controls render.
2. Change a skin thickness or material field; confirm the result state becomes stale and the run button is gated if validation fails.
3. Add/remove a station and synchronize geometry revision; confirm the section drawing and properties update.
4. Run analysis; confirm visible `validate → aerodynamic → load-transfer → beam → stress → complete` status progression, then inspect dashboard/plots/diagnostics.
5. Toggle aircraft, port/starboard, loads, deformation and stress quantity; confirm overlays change without changing the stored result.
6. Export JSON and CSV; verify the CSV contains explicit blank fields for unavailable quantities and the JSON includes provenance/limitations.

This checklist is a manual UI check and is not represented as automated browser-test evidence unless run in an available browser session.

The structural viewport also provides a display-only deformation amplification selector with `1x`, `5x`, `10x`, `25x`, `50x` and `100x` presets. `1x` is labeled `TRUE SCALE`; larger values are labeled `EXAGGERATED DISPLAY`. The transformation applies the stored displacement and small-rotation contribution about the node's elastic/reference axis for visualization only. It does not change the structural solve, result signature, stale-state logic or JSON/CSV exports. Finite amplification input is required and the transformation is independently tested in [`structuralVisualization.test.ts`](../src/engineering/structuralVisualization.test.ts).

## M8.7 structural mass and preliminary load cases

`engineering/structuralMass.ts` evaluates every physical M8.1 member at spanwise quadrature points. Thin-wall member area is wall length times thickness; boom/member area is used directly. The member center path includes branch sign, span, sweep and dihedral, so `dm = rho A ds` uses physical member length rather than projected span. Material density is resolved from the declared material record. A failed validation returns an invalid result rather than a fabricated mass.

`engineering/structuralLoadCases.ts` wraps an existing M8.2 aerodynamic case without changing its transfer equations. Aerodynamic scale, structural gravity, prescribed translational inertia and supported concentrated branch masses are separate source contributions. Gravity uses `dF = g dm`; translational inertia uses `dF = -a dm`; moments are retained about the declared reference point. Nodal force/couple mapping preserves the six-component wrench and recalculates residuals. No aerodynamic lift-equals-weight assumption, trim, angular acceleration or full-aircraft inertia is applied.

The Structural workspace exposes load-case selection, modeled-wing structural mass inclusion and translational acceleration controls. Existing mass-model values remain an explicit separate aircraft-level assumption; M8.7 reports modeled main-wing structural mass for comparison only. Full details and reproduction outputs are in [`validation/m8_7_structural_mass_benchmark.json`](validation/m8_7_structural_mass_benchmark.json).

## M8.6 independent verification and applicability audit

M8.6 adds no production structural formulation. Independent section and beam reference equations, actual coupled 128/512-panel cases, structural refinement data, performance measurements and acceptance criteria are recorded in [STRUCTURAL_BENCHMARKS.md](STRUCTURAL_BENCHMARKS.md). The standalone reference generator is [`scripts/m8_6_structural_reference.py`](../scripts/m8_6_structural_reference.py); the actual coupled runner is [`scripts/m8_6_coupled_benchmarks.ts`](../scripts/m8_6_coupled_benchmarks.ts). The output is retained in [`m8_6_analytical_reference.json`](validation/m8_6_analytical_reference.json) and [`m8_6_coupled_benchmarks.json`](validation/m8_6_coupled_benchmarks.json).

The audit separates exact analytical verification, independent numerical/convergence evidence, external solver agreement and experimental validation. The analytical section/stress/buckling gates pass at the declared `1e-10` relative criterion. Fixed-source structural refinement reaches two consecutive sub-1% changes for primary global response after the 16-element level. Actual M7-to-M8 cases preserve force/moment transfer and beam residuals below the declared `1e-8` scale.

CalculiX CCX 2.24 was executed from `C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe`; it is outside `PATH` and remains an external validation tool rather than a production dependency. The external package, raw outputs, rotation-recovery check, thin-wall torsion review and reproduction commands are in [`docs/validation/m8_6_external/`](validation/m8_6_external/). Case A measured translations/reactions, fitted transverse/end-moment rotations and nominal stresses pass except torque twist; Case B/C execution and equilibrium remain unmatched cross-model evidence. Public NACA/NASA reports are applicability references only; no experimental validation is claimed without a fully extracted compatible specimen dataset.

## M8.8 application reliability boundary

The M8.8 audit is documented in [`FUNCTIONAL_AUDIT.md`](FUNCTIONAL_AUDIT.md) and the operator workflow in [`USER_GUIDE.md`](USER_GUIDE.md). The application shell orders the supported workspaces by design workflow, marks planned workspaces as disabled rather than broken, contains active-workspace render failures, and reports local/session-only project persistence. Structural prerequisites distinguish structural-input readiness from a compatible retained aerodynamic source and provide direct navigation to VLM analysis. These are presentation and workflow changes only; no M8.1-M8.7 engineering formulation was changed.

The integrated browser verified a 512-panel VLM result and a compatible structural worker result. WebGL fallback was exercised in the browser environment, while numerical/editor content remained usable. Fine mesh over the dense-matrix limit reports an explicit invalid diagnostic. Existing M8.6 external evidence and limitations remain unchanged.
