# M8.6 structural verification and applicability assessment

**Checkpoint:** 2026-12-07 · **Status:** analytical and internal numerical gates complete; CalculiX execution complete for Cases A–C; Case A translational/reaction comparison passes; rotational, stress and full Case B/C cross-model comparisons remain limited/pending; quantitative experimental validation pending.

M8.6 is an independent verification milestone. It does not add production structural formulations. Production M8.1–M8.4 equations remain unchanged unless a separately demonstrated defect is found. Agreement between AeroForge and another numerical method is recorded as solver comparison, not experimental validation.

## Acceptance criteria declared before results

| Evidence class | Quantity | Screening threshold | Status meaning |
|---|---|---:|---|
| Exact analytical | area, centroid, inertia, `EA`, `GJ`, plate buckling | relative `1e-10` when reference is nonzero; absolute tolerance for zero terms | pass only when independently calculated equations agree |
| Matched beam | tip displacement/rotation/twist and reactions | relative `1%` against independent matched solution | not claimed for the tapered coupled wing case; analytical fixtures cover formulas and local section response |
| Equilibrium | force/moment residuals | normalized `< 1e-8` | pass |
| Higher-fidelity solver | global displacement/rotation | relative `5%` after matched mesh/model assumptions | Case A translational response pass; rotations/twist and Cases B/C matched response pending |
| Nominal stress | away from support/load singularities | relative `10%` | pending: FRD stress-field convention and matched nominal extraction not yet established |
| Structural refinement | two consecutive changes in primary nonzero global response | relative `< 1%` | pass for tip displacement after 16 elements and for rotation/twist after 16 elements |

The proposed thresholds are project screening criteria, not universal certification standards. Near-zero values use absolute residuals or meaningful reference scales.

## Benchmark matrix

| ID | Geometry/material | Boundary/load | Reference/comparison | Applicability | Status |
|---|---|---|---|---|---|
| SEC-01 | solid rectangle, homogeneous isotropic | section property evaluation | standalone `A`, centroid, `Ixx`, `Izz`, `Ixz`, mass, `EA` equations | exact analytical property check | pass |
| SEC-02 | hollow rectangle, circular and annular sections | section property evaluation | standalone subtraction and Saint-Venant equations | exact analytical property check | pass |
| SEC-03 | asymmetric mixed rectangles | discrete members with different `E` | standalone area-weighted centroid and stiffness sums | mixed-material property check | pass |
| SEC-04 | single-cell rectangular thin wall | variable wall path equation | independent Bredt–Batho `GJ` equation | thin-wall, single-cell only | pass |
| BEAM-01 | constant linear-elastic beam equations | axial force, tip force, UDL, triangular load, end moment, torque | standalone closed-form cantilever equations in [m8_6_analytical_reference.json](validation/m8_6_analytical_reference.json) | slender small-deflection screening | pass as reference fixture; production solver comparison remains limited to existing M8.3 evidence |
| STRESS-01 | rectangular section | axial + biaxial/product-coupled moments | standalone constitutive inversion and signed stress equation | nominal elastic stress recovery | pass |
| BUCK-01 | simply supported isotropic rectangular plate | explicit `b`, `t`, `E`, `nu`, `k` | classical elastic plate buckling equation | elastic bifurcation only; not post-buckling/collapse | pass |
| COUP-01 | AeroForge illustrative tapered wing box | actual M7 VLM 128 panels, `alpha=+4°` | M7 loads → M8.2 → M8.3 → M8.4 | aerodynamic-only structural screening | pass; incomplete stress status remains explicit |
| COUP-02 | same | actual M7 VLM 512 panels, `alpha=+4°` | same pipeline | aerodynamic mesh sensitivity, not structural validation | pass; stress status incomplete |
| COUP-03 | same | actual M7 VLM 128 panels, `alpha=-4°` | same pipeline | signed load-direction regression | pass |
| CONV-01 | same illustrative wing box | fixed 128-panel source; 8/16/32/64 elements per branch | successive response changes | structural refinement only; aerodynamic source fixed | pass for global response convergence |
| EXT-A | constant rectangular cantilever | CalculiX CCX 2.24 B31; separate axial, transverse, torque and end-moment loads | [caseA_comparison.json](validation/m8_6_external/caseA_comparison.json) and [caseA_cantilever.inp](validation/m8_6_external/caseA_cantilever.inp) | matched numerical beam comparison | translation/reactions, fitted transverse/end-moment rotation and nominal stress pass; rectangular-solid torque twist limited at 14.1461% |
| EXT-A-TW | explicit 200 x 100 x 2 mm closed shell torsion supplement | CalculiX CCX 2.24 S4R; fixed root and 420,000 N mm nodal force couple | [caseA_thinwall_torsion_comparison.json](validation/m8_6_external/caseA_thinwall_torsion_comparison.json) and [caseA_thinwall_torsion.inp](validation/m8_6_external/caseA_thinwall_torsion.inp) | independent Bredt-Batho thin-wall check | fail/model-output review: root reaction balances, twist differs 99.9981% |
| EXT-B | variable-stiffness cantilever | CalculiX CCX 2.24 B31; six explicit sections and combined equivalent distributed nodal loads | [caseB_variable.inp](validation/m8_6_external/caseB_variable.inp) and [caseBC_execution_summary.json](validation/m8_6_external/caseBC_execution_summary.json) | independent execution/equilibrium evidence | execution pass; AeroForge cross-model acceptance pending |
| EXT-C | explicit rectangular conventional wing box | CalculiX CCX 2.24 S4R; four shell walls, explicit dimensions/material, fixed root and representative distributed loads | [caseC_wingbox.inp](validation/m8_6_external/caseC_wingbox.inp) and [caseBC_execution_summary.json](validation/m8_6_external/caseBC_execution_summary.json) | independent shell execution/equilibrium evidence | execution pass; matched response, root moments and nominal stress acceptance pending |
| EXP-A | NASA/NACA beam/box/plate evidence | source-specific test conditions | primary report inputs must be fully extracted first | experimental validation | applicability-only/pending |

## Independent analytical results

The reference generator [m8_6_structural_reference.py](../scripts/m8_6_structural_reference.py) contains no imports from AeroForge production code. It generates [m8_6_analytical_reference.json](validation/m8_6_analytical_reference.json) for rectangles, hollow/circular/annular sections, an asymmetric mixed assembly, single-cell torsion, cantilever load cases, and plate buckling. The Vitest suite [m8_6StructuralVerification.test.ts](../src/validation/m8_6StructuralVerification.test.ts) independently evaluates the same equations against the production section, stress and buckling functions.

The analytical beam reference cases cover:

- `u = N L / EA`;
- tip force `v = P L³/(3 EI)`, `theta = P L²/(2 EI)`;
- uniform load `v = w L⁴/(8 EI)`, `theta = w L³/(6 EI)`;
- root-max triangular load `v = w L⁴/(30 EI)`, `theta = w L³/(24 EI)`;
- end moment `v = M L²/(2 EI)`, `theta = M L/EI`;
- pure torque `phi = T L/GJ`.

These equations are independent references; they are not a second copy of the finite-element assembly.

## Actual coupled and convergence results

The reproducible runner [m8_6_coupled_benchmarks.ts](../scripts/m8_6_coupled_benchmarks.ts) generated [m8_6_coupled_benchmarks.json](validation/m8_6_coupled_benchmarks.json) and [m8_6_coupled_benchmarks.csv](validation/m8_6_coupled_benchmarks.csv). It holds the aerodynamic source fixed for the structural sequence and records source wrenches, transfer residuals, root reaction residuals, energy residual, tip response, stress samples, utilization, and runtime. The representative plot is [m8_6_convergence.svg](validation/m8_6_convergence.svg).

For the 128-panel, `alpha=+4°`, `beta=0°` case:

| Structural elements/branch | Starboard tip displacement (m) | Starboard tip rotation (rad) | Max tension (Pa) | Max torsional shear (Pa) |
|---:|---:|---:|---:|---:|
| 8 | 0.0288210604 | 0.0068180549 | 19,478,765 | 281,532 |
| 16 | 0.0285343344 | 0.0067000937 | 19,481,641 | 300,103 |
| 32 | 0.0285101938 | 0.0066898185 | 19,482,677 | 300,092 |
| 64 | 0.0284955441 | 0.0066839053 | 19,483,193 | 300,086 |

Successive changes are `0.9948%`, `0.0846%`, and `0.0514%` for tip displacement; `1.7301%`, `0.1534%`, and `0.0884%` for tip rotation; and `6.5964%`, `0.0038%`, and `0.0019%` for torsional shear. Thus two consecutive refinement changes are below 1% for the primary global responses and sampled nominal stress quantities. The first 8→16 torsional-stress change is not declared converged. Local sampled peaks remain non-certifying.

The fixed 128-panel cases have normalized transfer force/moment residuals below `8e-15` and beam root force/moment residuals below `1e-10`. The 512-panel case remains a separate aerodynamic-source comparison; its higher source load is not structural mesh convergence.

The prior actual VLM cases remain preserved in [m8_2_load_transfer.json](validation/m8_2_load_transfer.json), [m8_3_structural_beam.json](validation/m8_3_structural_beam.json), and [m8_4_structural_stress.json](validation/m8_4_structural_stress.json). They include positive/negative angle, sideslip, 128/512-panel transfer, beam response, stress recovery and manufactured profile provenance.

## External solver comparison

### Final execution and extraction status

CalculiX CCX 2.24 was located at `C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe`, outside `PATH`, and executed for Cases A-C. Reproduction inputs, commands, environment, raw outputs and machine-readable comparisons are in [`docs/validation/m8_6_external/`](validation/m8_6_external/). The B31 transverse 6-to-12 element refinement changes 0.5797%; its refined displacement is 0.1231% from the Euler reference. The fitted rotation recovery is independently verified by [`rotation_recovery.json`](validation/m8_6_external/rotation_recovery.json). CalculiX FRD output is node-based and the current requested output does not provide direct beam nodal rotations/twist or shell rotational reactions; those fitted or unavailable quantities are explicitly labeled. Case B/C execution and equilibrium are retained, but no mathematically identical AeroForge production model exists for direct matched cross-model acceptance, so no values are fabricated.

The pure rectangular-solid torque twist comparison is limited at 14.1461% relative difference, with a reported tip-fit residual of 0.000880579 m. The supplemental explicit S4R thin-wall shell torsion case balances the root reaction but differs from the Bredt-Batho twist reference by 99.9981%; its status is `fail_model_or_mesh_review` and it is retained for follow-up rather than hidden or used to loosen thresholds.

CalculiX CCX 2.24 was executed from `C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe`; `ccx` was not on `PATH`. Version, commands, formulation and environment are preserved in [solver_version.txt](validation/m8_6_external/solver_version.txt). The four Case A load modes, variable-section Case B and explicit shell Case C completed without solver errors. Raw `.frd`, `.sta`, `.cvg`, `.12d` and solver-log files are preserved in [validation/m8_6_external/](validation/m8_6_external/).

### Case A measured comparison

The independent reference uses `E=70,000 MPa`, `nu=0.3`, `L=6,000 mm`, a `200 x 100 mm` rectangle, and the same load magnitudes and axes as each input. Acceptance thresholds were not changed after execution: 1% for the matched beam fixture and 5% for higher-fidelity global response; nominal stress remains 10% away from singularities.

| Case/quantity | Independent reference | CalculiX | Absolute difference | Relative difference | Result |
|---|---:|---:|---:|---:|---|
| Axial tip `D1` (mm) | 0.004285714 | 0.004285710 | 4.29e-9 mm | 1.00e-6 | pass |
| Axial root `F1` (N) | -1000 | -1000 | 0 | 0 | pass |
| Transverse tip `D3` (mm) | 18.514286 | 18.3843 | 0.129986 | 0.7021% | pass |
| Transverse root `F3` (N) | -1200 | -1200 | 0 | 0 | pass |
| Torque root `M1` (N mm) | -420000 | -420000 | 0 | 0 | pass |
| End-moment tip `D3` (mm) | -1.620000 | -1.620000 | 2.22e-16 | 1.37e-14% | pass |
| End-moment root `M2` (N mm) | -420000 | -420000 | 0 | 0 | pass |
| Axial midspan nominal `SXX` (MPa) | 0.050000 | 0.049998 | 2.00e-6 | 0.0040% | pass |
| Transverse x=5,000 mm nominal `SXX` (MPa) | 1.800000 | 1.83762 | 0.03762 | 2.0900% | pass |
| End-moment nominal `SXX` (MPa) | 0.630000 | 0.629996 | 4.00e-6 | 0.000635% | pass |
| Transverse tip rotation | 0.00462857 rad | not in current FRD | — | — | pending |
| Torque tip twist | 0.00204474 rad | not in current FRD | — | — | pending |

The maximum measured relative difference among nonzero Case A global responses is 0.7021% for transverse tip displacement; the maximum measured absolute difference is 0.129986 mm. The maximum nonzero nominal normal-stress difference is 2.0900%, below the declared 10% threshold. Root force/moment residuals are zero to the reported precision for the applied nonzero resultants. The transverse result's remaining difference is consistent with the B31 section/formulation treatment and external discretization, not a production-equation change. The solid-rectangle torsional stress field is not promoted to an accepted comparison because the current AeroForge supported torsional-stress contract is for thin-wall single-cell paths and CalculiX's beam stress component convention is not a matched field definition.

### External mesh convergence and model limitations

The 6-element and 12-element CalculiX B31 transverse models produce 18.3843 mm and 18.4915 mm, respectively: a 0.5797% change. The 12-element result is 0.1231% from the independent Euler reference. Evidence is in [external_mesh_convergence.json](validation/m8_6_external/external_mesh_convergence.json) and [external_mesh_convergence.csv](validation/m8_6_external/external_mesh_convergence.csv). This separates external FEA discretization from AeroForge's already-recorded 8/16/32/64 structural refinement. B31 shear/section treatment and shell local effects are not equivalent to one-dimensional nominal stresses; local shell/solid peaks are not used as beam-stress comparisons.

Case B uses six explicit variable rectangular sections and combined equivalent nodal loads representing distributed loading; it demonstrates external execution and root equilibrium but has no completed AeroForge-matched result ledger. Case C independently constructs a four-wall, 2 mm thick, 400 mm wide by 200 mm deep, 6 m long shell wing box with `E=70,000 MPa`, `nu=0.3`, fixed root and 1,200 N representative top-skin load. Its root force balances the applied vertical load to the reported precision. Rotational reactions, shell nominal stress extraction away from root/load concentrations, and a matched AeroForge comparison remain pending. These physically justified limitations prevent claiming full external closure for B/C.

### External comparison acceptance disposition

Case A passes the declared measured global-response and nominal-normal-stress gates for axial, transverse and end-moment modes; the fitted transverse and end-moment rotations also pass. The maximum passing nonzero global-response difference is 0.7021% in the six-element transverse displacement, and the maximum passing nominal normal-stress difference is 2.0900%. Torque twist is not accepted: the solid B31 result differs 14.1461%, and the supplemental explicit shell result differs 99.9981%. Case B and Case C have execution and equilibrium evidence only, not matched AeroForge acceptance. Therefore M8.6 remains **not fully accepted** for the requested independent external-comparison scope. No quantitative experimental structural validation is claimed.

## Experimental evidence and applicability

Primary NASA/NACA sources were reviewed for relevance:

- [NACA TN-500, The torsional stiffness of thin duralumin shells subjected to large torques](https://ntrs.nasa.gov/citations/19930081234) reports test-wing/box-beam torsional comparisons, but the current checkpoint has not extracted a complete compatible specimen dataset and therefore uses it as applicability context only.
- [NACA TN-1750, Buckling Tests of Flat Rectangular Plates Under Combined Shear and Longitudinal Compression](https://ntrs.nasa.gov/citations/19930082377) reports square-box plate experiments and strain-gage buckling detection. It is not a direct validation of the isolated elastic plate formula or AeroForge’s wing-box, so it remains applicability-only.
- [NACA TN-530, Bending stresses due to torsion in cantilever box beams](https://ntrs.nasa.gov/citations/19930081277) discusses strain-gage tests and box-beam torsion, but no complete extracted specimen/load/material dataset is committed here.

No quantitative experimental comparison is claimed. Solver agreement would not constitute experimental validation. The M8 model remains limited to small-displacement linear Euler–Bernoulli branches, illustrative isotropic materials, a conventional single-cell idealization, explicit local plate-buckling inputs, sampled nominal member stress, unsupported current wing-box transverse shear/complete equivalent stress, and aerodynamic-only source loads.

## M8.5 acceptance audit carried into M8.6

The existing browser evidence verified the Structural Analysis module render, station/material editor, actual cross-section properties, worker run completion, dashboard, plots, limitations, and JSON/CSV action controls. The shared browser snapshot also shows an `INCOMPLETE` result and `UNAVAILABLE` minimum margin rather than silently substituting a value.

The targeted browser closeout is recorded in [m8_6_browser_closeout.md](validation/m8_6_browser_closeout.md). Stale-result behavior passed when the mesh changed; manual JSON and CSV downloads were non-empty and structurally inspected. Cancellation during a long run and a fresh fine/512-panel browser completion remain pending because the attempted run hit the browser worker `ERR_ABORTED` failure. The current UI shows actual deformation but does not provide an independent deformation-amplification control; deformation-display acceptance is therefore limited to the true response scale. This audit does not claim that one worker regression independently validates the full workspace.

## Reproduction

```powershell
python scripts/m8_6_structural_reference.py
node_modules/.bin/vite-node.cmd scripts/m8_6_coupled_benchmarks.ts
npm.cmd test -- src/validation/m8_6StructuralVerification.test.ts
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

The benchmark runner does not modify production code or add a runtime dependency. It writes only the declared validation JSON artifact.

## Targeted M8.6 torsion investigation and matched validation

The targeted follow-up was run against CalculiX CCX 2.24 at `C:\Tools\CalculiX\CalculiX-2.24.0-win-x64\bin\ccx.exe`, using the `mm-N-MPa` system. The initial comparison table, including dimensions, `E`, `G`, `nu`, `GJ`, analytical twist, extracted twist, reaction torque and rigid-fit residual, is preserved in [torsion_diagnosis_comparison.json](validation/m8_6_external/torsion_diagnosis_comparison.json) and [torsion_diagnosis_comparison.csv](validation/m8_6_external/torsion_diagnosis_comparison.csv). FRD translation and fit-residual fields are labelled in millimetres; fitted rotations are radians. This corrects the prior field-label ambiguity without changing any production equation or result.

| Benchmark | Reference twist (rad) | CalculiX twist (rad) | Absolute difference (rad) | Relative difference | Root torque result | Acceptance |
|---|---:|---:|---:|---:|---:|---|
| Original rectangular B31 torque | 0.002044737740 | 0.001755487600 | 0.000289250140 | 14.1461% | -420000 N mm | failed threshold; original failure preserved |
| Original four-wall S4R thin-wall torque | 0.019299413005 | 0.000000364624 | 0.019299048381 | 99.9981% | -420000 N mm | failed threshold; model/output review remains open |
| Independent circular solid shaft, 16 axial elements | 0.000378334036 | 0.000381287259 | 0.000002953223 | 0.7806% | -99999.990 N mm | passed 5% global and 10% nominal-stress thresholds |

The circular isolation benchmark independently constructs a 100 mm diameter, 1 m long C3D4/C3D8 shaft, applies a verified tangential nodal force couple totaling 100000 N mm, recovers twist from 64 tip displacement points, and uses `J=pi*d^4/32`, `theta=TL/(GJ)`, and `tau=Tr/J`. Four-, eight- and sixteen-element axial meshes are retained in [caseA_circular_shaft_comparison.json](validation/m8_6_external/caseA_circular_shaft_comparison.json); successive twist changes are below 1%. AeroForge's circular section stiffness contract independently reproduces the same `GJ` and is recorded in [caseA_circular_shaft_aeroforge_contract.json](validation/m8_6_external/caseA_circular_shaft_aeroforge_contract.json). The full production beam entry point accepts the wingbox geometry contract rather than a standalone circular section, so this is a stiffness-contract check, not a fabricated full-production circular-wing run.

The supported default AeroForge wingbox was independently exported at root, midspan and tip in [default_aeroforge_sections.json](validation/m8_6_external/default_aeroforge_sections.json), and its span-3 m physical walls are retained in [matched_aeroforge_section.json](validation/m8_6_external/matched_aeroforge_section.json). A current 128-panel VLM result and six-component structural station wrenches are retained in [matched_aeroforge_load_case.json](validation/m8_6_external/matched_aeroforge_load_case.json). Independent S4R wall/B31 cap models were executed for variable-section Case B and a matched physical Case C; raw decks and output are [caseB_matched_variable_wingbox_6.inp](validation/m8_6_external/caseB_matched_variable_wingbox_6.inp), [caseB_matched_variable_wingbox_12.inp](validation/m8_6_external/caseB_matched_variable_wingbox_12.inp), [caseC_matched_aeroforge_wingbox_6.inp](validation/m8_6_external/caseC_matched_aeroforge_wingbox_6.inp), and [caseC_matched_aeroforge_wingbox_12.inp](validation/m8_6_external/caseC_matched_aeroforge_wingbox_12.inp). Their numerical ledgers are [caseB_matched_variable_wingbox_comparison.json](validation/m8_6_external/caseB_matched_variable_wingbox_comparison.json) and [caseC_matched_aeroforge_wingbox_comparison.json](validation/m8_6_external/caseC_matched_aeroforge_wingbox_comparison.json).

Case B/C are not accepted: the independent physical models remain outside the 5% global-response threshold, the variable-section shell/beam meshes are not converged over the retained 6-to-12 element refinement, and mixed S4R/B31 nominal stress extraction still needs element/integration-point filtering. The main hypotheses investigated were unit conversion, force/moment axis mapping, application-point translation, closed-cell topology, duplicated constraints and FRD expanded-node correspondence. Unit and wrench totals are correct; root/tip base-node DAT output confirms the force balance, while FRD shell output is expanded and is not summed as a support reaction. The remaining discrepancy is most consistent with external shell/beam idealisation, nodal force-couple/end-effect treatment and reference-axis response differences; no production equation was changed.

The original rectangular and thin-wall failures remain in the ledger and thresholds are unchanged. This targeted work therefore improves evidence and isolates the circular torsion pass but does not promote M8.6 to full acceptance. NACA TN-500, TN-1750 and TN-530 remain applicability references only; no quantitative experimental structural validation is claimed.

## M8.7 structural mass and load-case benchmark

M8.7 is a production-path mass/load integration milestone, not an external FEA campaign. The actual default M8.1 port/starboard wing-box models and the illustrative material record are evaluated without importing section `EI` or `GJ`. The benchmark records modeled main-wing mass, branch masses, material totals, structural CG, member totals and self-weight conservation. It also records the existing M8.6 restricted gate: no new Case B/C solver campaign was run, and the original rectangular/closed-shell failures remain failed/unresolved.

| Quantity | Source/reference | Result and acceptance |
|---|---|---|
| Structural member mass | `dm = rho A ds`, four-point span quadrature | pass if finite, positive and material/member totals close to total mass |
| Mirrored branch mass | independent port/starboard comparison | pass if equal within `1e-10` relative for the symmetric default |
| Structural CG | first moment of integrated member masses | pass if default lateral CG is zero within `1e-12 m` |
| Self-weight wrench | `dF = g dm`, explicit application positions | pass if force/moment residual is below `1e-9` normalized |
| Inertia contract | `dF = -a dm`, explicit acceleration | invalid mass is rejected; no angular acceleration inferred |
| M8.6 external gate | preserved prior ledger | rectangular torsion failed `14.1461%`; closed shell failed `99.9981%`; Case B/C unresolved |

The numerical values and per-material/per-branch breakdown are in [`m8_7_structural_mass_benchmark.json`](validation/m8_7_structural_mass_benchmark.json) and [`m8_7_structural_mass_benchmark.csv`](validation/m8_7_structural_mass_benchmark.csv). This is numerical model verification only; no quantitative experimental structural validation is claimed.

## M8.8 application audit boundary

The M8.8 functional audit is recorded in [`FUNCTIONAL_AUDIT.md`](FUNCTIONAL_AUDIT.md). It does not add a structural benchmark or reopen the CalculiX campaign. The browser completed the actual medium/512-panel VLM result and a compatible structural worker run; the structural status remained `INCOMPLETE` where the existing stress contract does not support complete quantities. WebGL fallback, explicit fine-mesh matrix-limit reporting, stale/cancellation provenance and manual-export limitations are recorded separately from numerical acceptance. All M8.6 external solver discrepancies and the absence of quantitative experimental validation remain unchanged.
