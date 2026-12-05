# M7.5 aerodynamic validation ledger — in progress

## Jones finite-angle screening criteria (declared before calculations)

For each owner-supplied digitized AR 2/3 point, screen `|CL_model−CL_digitized| ≤ 0.15|CL_digitized| + 0.025 + 0.057×0.3` and `|Cm_model−Cm_digitized| ≤ 0.015`. The 15% lift term retains the previous provisional experimental screening policy, 0.025 is the stated graphical CL allowance, and 0.057/degree is the largest reported experimental local slope used to allow for ±0.3° reading uncertainty. The absolute moment limit is twice the stated ±0.0075 graphical allowance and is a provisional comparison threshold, not a measurement uncertainty or proof of accurate pitching moment. Criteria were set before running these cases; they do not replace or loosen existing slope and mesh criteria. Report all three mesh levels and any failures. The moment datum is quarter chord; positive `Cm` is nose-up in the AeroForge +y convention.

### Finite-angle results and acceptance disposition

The owner supplied the approximate readings and six source points. Independent visual review of the supplied full figures and enlarged pixel grids confirms the rightmost left-pointing triangles represent Re=3 million and the selected values are consistent with the approximate local-grid readings. The smooth and flagged rough lift symbols overlap: individual smooth marker centers cannot be independently isolated with confidence, so the figures support the supplied broad ±0.025 CL reading allowance rather than precise isolated points. No corrections were justified. The assumed conventional experimental positive-nose-up moment interpretation is consistent with AeroForge's verified positive +y moment, but an explicit source sign statement was not located in the inspected figure; treat that sign mapping as an assumption, not an independently proved fact. Reference quarter chord is x=c/4. Each model uses the six stated input angles, symmetric wing only, 50 m/s and rho 1.225 kg/m³. Experimental Reynolds 3 million and Mach 0.08/0.07 cannot be reproduced physically by an incompressible inviscid model merely by choosing this speed.

| AR | α deg | Experimental CL / Cm | Model CL / Cm (256 panels) | Absolute CL error | Relative CL error | Absolute Cm error | Screening |
|---:|---:|---|---|---:|---:|---:|---|
| 2 | 2.1 | 0.090 / 0.0050 | 0.09292 / 0.00363 | 0.00292 | 3.24% | 0.00137 | pass |
| 2 | 4.3 | 0.190 / 0.0110 | 0.18981 / 0.00742 | 0.00019 | 0.10% | 0.00358 | pass |
| 2 | 6.4 | 0.290 / 0.0160 | 0.28143 / 0.01099 | 0.00857 | 2.95% | 0.00501 | pass |
| 3 | 2.1 | 0.110 / 0.0090 | 0.11788 / 0.00288 | 0.00788 | 7.16% | 0.00612 | pass |
| 3 | 4.2 | 0.230 / 0.0120 | 0.23528 / 0.00574 | 0.00528 | 2.30% | 0.00626 | pass |
| 3 | 6.3 | 0.350 / 0.0140 | 0.35174 / 0.00857 | 0.00174 | 0.50% | 0.00543 | pass |

All 18 model cases pass the predeclared provisional CL and absolute Cm bounds, conditional on the uncertain digitization and sign convention. For example, at the highest stated angle AR 2 CL changes `0.30049 → 0.28809 → 0.28143` and Cm `0.00811 → 0.01041 → 0.01099`; AR 3 CL changes `0.37343 → 0.35935 → 0.35174` and Cm `0.00622 → 0.00807 → 0.00857` across 16/64/256 panels. The last CL changes exceed 2%, so the existing 1% successive-refinement criterion is not established for these cases. A pass against a broad provisional comparison threshold is not proof of precise moment accuracy. The stated ±0.3° / ±0.025 CL / ±0.0075 Cm are graph-reading allowances, not complete experimental uncertainty. Finite thickness, support interference without tare, tunnel corrections, viscosity, and fixed-x wake remain unmatched.

Reproduce using `npx vite-node scripts/m7_5JonesFinite.ts`; [numerical results](validation/m7_5_jones_finite.json) retain actual mesh, inputs and diagnostics, and [reference/model plots](validation/m7_5_jones_finite.svg) show the six points. The [owner-provided reference CSV](../../reference_data/jones/Jones_L52G18_digitized_subset.csv) and associated images remain unmodified outside the AeroForge subdirectory. Source: [NACA RM L52G18](https://ntrs.nasa.gov/citations/19930087204), Figures 2(b)–(c), printed pages 10–11.

Acceptance ledger: analytical element and force checks **pass**; AR 5 spanwise numerical criterion **passes with limited final refinement ratio**; AVL code comparisons **limited pass**, not physical validation; TM 1126 and Jones slopes **pass provisional screening**; Jones finite-angle data **pass conditional screening** with overlapping marks and assumed moment-sign mapping; Jones AR 2/3 mesh convergence **not established**. Consequently M7.5 remains incomplete and no general operating envelope or M7.6 readiness is claimed until mesh convergence and the experimental sign/digitization ambiguity are resolved. No production equations were modified.

## Jones RM L52G18 slope criterion (declared before calculation)

For AR 2 and 3, the primary small-angle lift-curve-slope screening bound is 15% of the measured slope plus the reported half-last-digit rounding interval, `0.0005 per degree` (0.0286479 per radian). This parallels the previously declared TM 1126 preliminary screening criterion; it is not a measured uncertainty, certification tolerance or universal physical-accuracy claim. AR 1 is a low-aspect-ratio applicability check, not a screening pass. Three or more mesh levels are required, and all results including failures will remain visible. A derivative measurement is not an independently measured finite-angle force coefficient.

### Results and remaining gate

Jones, NACA RM L52G18 (1952), [NASA original](https://ntrs.nasa.gov/citations/19930087204), printed p. 4, tabulates smooth-surface lift slopes at Re = 3 million. The owner visually inspected the scan; the experimental and separate Weissinger theoretical columns were independently checked against the accessible original PDF text. Wings have square-cut tips and NACA 0012 sections. Tunnel-wall corrections were applied, but support-fairing interference has no tare correction. Experimental Mach is 0.11/0.08/0.07 for AR 1/2/3; the model is incompressible and has no viscous, tunnel or support-fairing physics. `npx vite-node scripts/m7_5Jones.ts` generates [all operating points and diagnostics](validation/m7_5_jones.json). Slopes are least-squares fits through −2, −1, 0, +1, +2 degrees; model V=50 m/s and rho=1.225 kg/m³ do not match the experimental Reynolds conditions and do not model Reynolds effects.

| AR | Experiment /rad | Weissinger /rad | AeroForge /rad, 16 / 64 / 256 panels | 256-panel absolute error /rad | Relative error | Status |
|---:|---:|---:|---|---:|---:|---|
| 1 | 1.66158 | 1.37510 | 1.61654 / 1.54093 / 1.50085 | 0.16073 | 9.67% | applicability only |
| 2 | 2.52101 | 2.40642 | 2.70707 / 2.59552 / 2.53564 | 0.01463 | 0.58% | pass provisional slope screening |
| 3 | 3.26586 | 3.09397 | 3.41458 / 3.28609 / 3.21660 | 0.04926 | 1.51% | pass provisional slope screening |

Each AR 2 and AR 3 mesh passes the predeclared bound, but the final joint-refinement changes are approximately 2.3% and 2.1% respectively, so slope convergence is not established. AR 1 is not promoted to a validated operating range. Together with TM 1126, this is evidence from two independent experimental publications. The Jones table supplies a lift derivative, not direct finite-angle CL or pitching moment; the subsequent conditional finite-angle screening is recorded above. No general operating envelope is established; only the stated cases have preliminary screening evidence.

## TM 1126 experimental normal-force comparison

[NACA TM 1126 original](https://digital.library.unt.edu/ark:/67531/metadc64461/m2/1/high_res_d/20050019620.pdf), printed pp. 2–3: wings 5 and 9 are two geometries from **one publication**, not two independent experimental publications. The owner supplied and visually checked the table-free reported normal-force values; the original text independently confirms corrected angles and coefficients. A two-decimal reporting interval of ±0.005 is rounding only, not total experimental uncertainty. Geometry: span 1.5 m excluding rounded tips, projected area 0.45 m², root/tip chords 0.4/0.2 m, NACA 0012, nominal 50 m/s and Re about one million; zero sideslip and neutral controls. The reference MAC in each simulation is the calculated aerodynamic MAC, not the 0.3 m geometric mean chord. Only wing panels are enabled.

Quarter-chord sweep conversion uses `tan(Λ_LE)=tan(Λ_c/4)+(c_root−c_tip)/(4 semispan)`; 0° gives 3.814075° and 35° gives 37.483668° leading-edge sweep. AeroForge normal coefficient is aircraft `Fz/(qS)` for this horizontal reference plane, not `CL`. Predeclared screening tolerances are 0.15 × measured coefficient + 0.005 at the lower-angle points; higher angles are applicability-only, not stall validation. Full geometry, diagnostics, warnings and all 12 cases are in [TM 1126 results](validation/m7_5_tm1126.json); reproduce with `npx vite-node scripts/m7_5Tm1126.ts`.

| Wing | Corrected alpha | Measured normal | 16 / 64 / 256 panel normal | 256 panel CL | 256 abs error | 256 relative error | Status |
|---|---:|---:|---|---:|---:|---:|---|
| 5 | 5.7° | 0.42 | 0.42712 / 0.41572 / 0.40917 | 0.41017 | 0.01083 | 2.58% | pass provisional screening |
| 5 | 11.4° | 0.83 | 0.83738 / 0.81503 / 0.80219 | 0.81017 | 0.02781 | 3.35% | applicability only |
| 9 | 5.8° | 0.39 | 0.39465 / 0.38456 / 0.37879 | 0.37984 | 0.01121 | 2.87% | pass provisional screening |
| 9 | 11.6° | 0.74 | 0.77318 / 0.75342 / 0.74210 | 0.75048 | 0.00210 | 0.28% | applicability only |

At 256 panels the lower-angle maximum absolute boundary residuals are `1.95e-13` and `1.28e-13 m/s`, with backward errors `9.37e-16` and `6.61e-16`. The progression is not evidence of a fully converged solution. Finite thickness, rounded tips, viscosity, tunnel corrections, approximate Reynolds number and fixed-x wake differ from the thin inviscid simulation. Jones provides a second publication's conditional finite-angle screening above; the 15% screening bound is not a measurement uncertainty.

## Additional AVL slopes and strip-load comparison

For AR 5, −2°/0°/+2°/+4° AVL 3.52 and AeroForge runs at 16/64/256 panels are in [slope results](validation/m7_5_avl_slopes.json) and the raw AVL outputs alongside the geometry inputs. Central −2° to +2° slopes per radian are AeroForge/AVL `4.24877/4.24877`, `4.11076/4.11069`, `4.03402/4.03391`, respectively; AVL values are affected by its five-decimal printed CL. Reproduce with `npx vite-node scripts/m7_5AvlSlopes.ts`.

For the 64-panel AR 5 case, AVL strip centers match AeroForge centers. AVL local printed `cl × chord × q` is compared with AeroForge's allocated strip lift per span at `q=551.25 Pa`; AVL cl has four-decimal printing precision and the force bookkeeping is not identical. The 16-strip RMS difference is `0.02913 N/m`, maximum `0.05018 N/m`, integrated signed difference `−0.09804 N`; see [strip comparison](validation/m7_5_strip_comparison.json), reproducible with `npx vite-node scripts/m7_5StripComparison.ts`. This is a limited code-to-code check, not independent experimental loading validation.

A separate conventional wing-plus-horizontal-tail case (no fuselage or fin aerodynamic model) uses rectangular 10 m × 2 m wing and 4 m × 1 m tail at x=5 m, z=0.4 m, neutral incidence, reference `(0.5,0,0) m`. A coplanar initial candidate was rejected because tail collocation points lay on wing wake filaments; no regularization was added. At 4° the 32/128/512-panel CL values are AeroForge `0.329264/0.317990/0.311805`, AVL `0.33338/0.31922/0.31200`; Cm values are `−0.06958/−0.06515/−0.06312` versus `−0.07852/−0.06779/−0.06349`. Central lift slopes per radian are `4.72269/4.56085/4.47214` versus `4.78305/4.57994/4.47623`. Discrepancies reduce under these joint refinements but their cause has not been independently isolated; no solver defect or convergence pass is claimed. Outputs and matched inputs are retained in [wing-tail results](validation/m7_5_avl_wingtail.json) and `validation/avl_matrix/`; run `npx vite-node scripts/m7_5AvlWingTail.ts`.

## TM 1126 comparison criterion (declared before calculation)

For the supplied lower-angle TM 1126 normal-force cases, use a preliminary comparison tolerance of 15% of the reported coefficient plus 0.005 rounding allowance. This is an engineering screening threshold, not a quantified measurement uncertainty or proof of validation. Higher-angle cases are applicability checks only and have no pass threshold. Both wings belong to one publication and cannot satisfy the original requirement for two independent experimental publications.

## Additional AVL and parameter studies

The official AVL 3.52 executable identified below was actually executed for five wing-only geometries at three joint chord/span resolutions (2×8, 4×16, 8×32): unswept rectangular AR 2, 5, 8 and 12, plus AR 5 with taper 0.5 and straight leading edge. All use a flat NACA 0012 mean surface, alpha 0.05 rad, beta 0, Mach 0, zero incidence/twist and a common `(0.5,0,0) m` moment point. Reference area, span and MAC are matched per geometry. The independently executed AVL input and raw output for each case, including strip output, and AeroForge comparisons are in [avl_matrix](validation/avl_matrix/); run `npx vite-node scripts/m7_5AvlMatrix.ts` after installing the official executable at the documented temporary location. Raw AVL output is rounded, so agreement within its printed precision is a comparison-resolution observation, not an independently specified universal accuracy tolerance. Both discretizations are refined simultaneously and their closely related potential-flow assumptions limit independence.

| Case, 256 panels | AeroForge CL | AVL CL | AeroForge CDi | AVL CDind | AeroForge planar wake CDi | AVL CDff | AeroForge Cm | AVL Cm |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| AR 2 | 0.12667850 | 0.12668 | 0.00248009 | 0.0024801 | 0.00248319 | 0.0024832 | 0.00495154 | 0.00495 |
| AR 5 | 0.20159277 | 0.20159 | 0.00253678 | 0.0025368 | 0.00253996 | 0.0025400 | 0.00267162 | 0.00267 |
| AR 8 | 0.23340923 | 0.23341 | 0.00216244 | 0.0021624 | 0.00216514 | 0.0021651 | 0.00176139 | 0.00176 |
| AR 12 | 0.25524072 | 0.25524 | 0.00176739 | 0.0017674 | 0.00176960 | 0.0017696 | 0.00118252 | 0.00118 |
| AR 5 taper 0.5 | 0.20606004 | 0.20606 | 0.00263040 | 0.0026304 | 0.00262895 | 0.0026289 | 0.01689927 | 0.01690 |

All 15 tested CL, near CDi, far CDi and Cm pairs agree within the printed resolution, a **limited code-to-code pass**, not experimental validation. It does not establish convergence: for example AR 2 CL changes 0.135245 → 0.129670 → 0.126679 as the joint mesh is refined. Subsequent wing-and-tail, slope and one stripwise comparison are recorded above.

The compact one-variable study `npx vite-node scripts/m7_5Studies.ts` writes [numerical results](validation/m7_5_studies.json) and a [CL plot](validation/m7_5_studies.svg). Wing-only cases hold projected span 10 m and area 20 m² fixed at alpha 4°; taper changes root and tip chords and hence MAC, sweep is leading-edge sweep, dihedral uses projected span, and twist changes tip incidence. Each uses 32 panels, so these trends are not converged. Taper CL varies nonmonotonically (0.29741, 0.29983, 0.30017, 0.29486 for 1, 0.75, 0.5, 0.25); 0→30° sweep lowers CL 0.29741→0.27462; 0→10° dihedral lowers it 0.29741→0.29562; 0→−4° tip twist lowers it 0.29741→0.15848. Default-aircraft tail incidence −2/0/+2° gives CL 0.41887/0.45462/0.49033 and Cm −0.76172/−0.92981/−1.09772 about the origin. At beta ±4°, CY is ∓0.02209 and Cn is ∓0.01317; individual component loads and strips are retained in JSON. These are sign/trend observations, not validation of physical accuracy.

The NASA NACA 1091, TM 1107 and TM 1126 original PDFs were downloaded. The subsequent owner-checked TM 1126 text comparison is recorded above; no graph digitization was needed. The remaining independent-publication gate requires inspecting another original report, checking geometry, Reynolds/Mach and coefficient axes directly, independently digitizing neutral-control attached-flow lift/moment figures with uncertainty if necessary, then running matched geometries and documenting discrepancies. M7.5 remains incomplete and the operating envelope is not established.

## Follow-up: extended span refinement and first AVL execution

The earlier 64-strip 1.03% result remains recorded below and was not rounded into a pass. The same AR 5 geometry, uniform spacing, 4 chordwise panels and operating conditions were extended to the two additional mesh-contract-supported levels. Percent changes below divide by the preceding value:

| Full-span strips | Panels | CL | Absolute change | Relative change | CDi near | CDi far |
|---:|---:|---:|---:|---:|---:|---:|
| 32 | 128 | 0.2015068144 | — | — | 0.0025344424 | 0.0025376137 |
| 64 | 256 | 0.1994608446 | −0.002045970 | 1.015% | 0.0025211674 | 0.0025243222 |
| 128 | 512 | 0.1984189133 | −0.001041931 | 0.522% | 0.0025140464 | 0.0025171923 |
| 160 | 640 | 0.1982090611 | −0.000209852 | 0.106% | 0.0025125849 | 0.0025157289 |

The original two-successive-changes-below-1% criterion now **passes numerically for this sequence**. The last step is only 128→160, not a doubling, because the existing geometry contract permits at most 80 panels per half-span engineering section; this weaker refinement ratio limits the strength of the evidence. The production panel limit was not changed. Cosine spacing at 32/64/128/160 full-span strips gives CL 0.20196738/0.19970684/0.19854508/0.19831045. Detailed per-strip circulation and loads, coefficients, efficiency, diagnostics and timings are in [span extension results](validation/m7_5_span_extension.json); run `npx vite-node scripts/m7_5SpanExtension.ts`. This is a discretization comparison, not a different aerodynamic model or a general validation.

The official [MIT AVL 3.52 Windows executable](https://web.mit.edu/drela/Public/web/avl/avl352.exe) was downloaded and executed separately, not added as an application dependency. Its SHA-256 is `443520d255408491222a8df9060bd000f78da95a68845a2f6efdbc67e203f07a`. The [input](validation/avl_ar5.avl), [total forces](validation/avl_ar5_total.txt), and [strip output](validation/avl_ar5_strips.txt) record an AR 5 flat rectangular wing, Mach 0, alpha 2.864788975654116°, beta 0°, four chordwise and 32 full-span uniform strips, S=20 m², b=10 m, c=2 m and reference (0.5,0,0). AVL reported CL 0.20151, near CDi 0.0025344, Trefftz CDff 0.0025376, Cm 0.00253; corresponding AeroForge values are 0.2015068144, 0.0025344424, 0.0025376137 and 0.0025315592. Differences are within AVL's printed rounding for these entries. AVL uses horseshoes and its own force and wake conventions; this is **one code-to-code check**, not an experimental comparison or a two-solver convergence study. With the executable downloaded to `%TEMP%\\aeroforge-avl-validation\\avl352.exe`, reproduce from the project folder in PowerShell using `@('load docs/validation/avl_ar5.avl','oper','a a 2.864788975654116','x','ft','docs/validation/avl_ar5_total.txt','fs','docs/validation/avl_ar5_strips.txt','','quit') | & "$env:TEMP\\aeroforge-avl-validation\\avl352.exe"`. Choose new output filenames or remove existing output files manually to avoid AVL's overwrite prompt.

At this stage of the ledger, additional cases remained open; the subsequent work is recorded above. Direct experimental lift/moment and broader validation remain open. M7.5 remains incomplete and no general operating envelope is established.

## Predeclared criteria

These criteria were set before running the M7.5 refinement runner. Exact symmetry and zero-load residuals use absolute tolerance `1e-10` in dimensionless coefficients; dimensional transformation checks use `1e-10` relative to the relevant scale. Approximate finite-wing elliptic lifting-line CL is a comparison, not an exact rectangular-wing acceptance target: report the discrepancy without passing or failing the VLM based on that approximation. A convergence gate requires three successive refinement levels, with both of the last two relative changes below 1% in CL and 3% in CDi, and consistent loading trends. Near-zero values use an absolute tolerance of `1e-8`. These thresholds do not establish experimental accuracy. External solver comparisons and experimental acceptance thresholds must be specified against each matched source before judging results. A small equation residual does not establish aerodynamic accuracy.

## Sources and scope

Lamar, “Sample Wings for Study,” NASA Vortex-Lattice Utilization (1976), [original PDF](https://ntrs.nasa.gov/api/citations/19760021098/downloads/19760021098.pdf), p. 1, figures 1–2, specifies rectangular AR 2 and tapered AR 5, taper 0.5, leading-edge sweep 3.317°, trailing-edge sweep −11.308°. That document cites other reports for measured forces; it does not itself supply numerical force data. Consequently its geometries are traceable but are **not** an experimental force comparison. DeJarnette, [“Arrangement of Vortex Lattices”](https://ntrs.nasa.gov/api/citations/19760021092/downloads/19760021092.pdf), pp. 1–2, discusses leading-edge suction and near-/far-field distinctions for conventional VLM. Neither paper validates AeroForge by citation alone.

The preliminary fixed-axis wake, thin-surface, incompressible, inviscid and attached-flow model does not cover fuselage loads, viscosity, stall or compressibility. No general validated Mach, angle, low-AR or high-sweep operating envelope has been established. M7.5 remains incomplete until independently matched aerodynamic cases, justified tolerances and convergence gates have been evaluated.

## Reproduction and baseline

Run `npx vite-node scripts/m7_5Benchmarks.ts` from the AeroForge project directory. It writes [machine-readable results](validation/m7_5_results.json) and a [drag refinement plot](validation/m7_5_convergence.svg), including geometry, conditions, panel configuration, span loads, forces, coefficients, residuals, backward error, pivot proxy, warnings, timings and matrix storage. Runtime depends on hardware; the 1024-panel case alone took approximately 12 seconds in one Windows/Node run. Original matrix storage is `8N²` bytes; the LU copy adds another `8N²`, excluding other objects.

The default-aircraft calculation uses the full serialized default design in the JSON, 50 m/s, alpha 4°, beta 0°, density 1.225 kg/m³, wing reference S = 18 m², b = 12 m, MAC = 1.5555556 m and moment reference (0,0,0) m. The fixed `+x` wake and neutral surfaces are unchanged. Cosine spacing is used in both directions; the named settings give these actual counts:

| Chord × span per section | Panels | CL | CDi |
|---|---:|---:|---:|
| 4 × 4 | 128 | 0.4546211245 | 0.0076140149 |
| 8 × 4 | 256 | 0.4753450311 | 0.0082828706 |
| 4 × 8 | 256 | 0.4447947225 | 0.0076832308 |
| 8 × 8 | 512 | 0.4651094019 | 0.0083623856 |

The original 128/512 values reproduce to the stated displayed precision; CL rises 2.31%, CDi rises 9.83%. Refining chord alone raises CL approximately 4.56% and CDi 8.78%; refining span alone lowers CL approximately 2.16% and raises CDi 0.91%. The two directions partially offset in CL, so the two presets alone are not a convergence demonstration. Warning messages, LU diagnostics and timings are retained in the JSON. No solver equation was modified.

## Rectangular AR 5: analytical and mesh checks

Wing only, b = 10 m, c = 2 m, S = 20 m², symmetric NACA 0012 mean surface, zero twist/dihedral, uniform spacing, alpha = 0.05 rad, beta = 0, V = 30 m/s, rho = 1.225 kg/m³, moment point (0.5,0,0) m. The approximate *elliptic-loading* lifting-line estimate is `CL=2π AR/(AR+2) α=0.2243995`; it is not an exact solution for a rectangular wing. The 4×16 result `CL=0.2054286` is 0.018971 below it, approximately 8.45%, and is reported as an informative approximation rather than a failed exact comparison. The two-dimensional thin-airfoil limiting slope is `2π` per radian, not an exact finite-AR prediction.

| Chord × full-span | Panels | CL | CDi near field | CDi far-wake estimate |
|---|---:|---:|---:|---:|
| 1 × 16 | 16 | 0.203733 | 0.00251196 | 0.00251510 |
| 2 × 16 | 32 | 0.205099 | 0.00254786 | 0.00255104 |
| 4 × 16 | 64 | 0.205429 | 0.00255664 | 0.00255984 |
| 8 × 16 | 128 | 0.205496 | 0.00255844 | 0.00256164 |
| 4 × 8 | 32 | 0.212553 | 0.00258308 | 0.00258631 |
| 4 × 32 | 128 | 0.201507 | 0.00253444 | 0.00253761 |
| 4 × 64 | 256 | 0.199461 | 0.00252117 | 0.00252432 |
| 8 × 64 | 512 | 0.199553 | 0.00252369 | 0.00252685 |
| 16 × 64 | 1024 | 0.199574 | 0.00252429 | 0.00252745 |

At fixed 16 full-span strips, the last two chord-refinement changes are under the predeclared CL and CDi thresholds: **pass for this one-direction check only**. At fixed four chordwise panels, successive span refinements 16→32→64 change CL by about 1.95% and 1.03% respectively: **fail** the predeclared 1% two-change criterion. No overall convergence or extrapolated limit is claimed. The last two changes in CDi are below 3%, but lift and loading convergence remain open. Normalized residual and pivot diagnostics are numerical checks, not physical validation.

## Independent planar wake cross-check

For these planar, zero-sideslip cases only, a separate reference reconstructs wake filament strengths from jumps in trailing-row strip circulation; each infinite downstream filament contributes `ΔΓ/[2π(y−y_j)]` to far-plane downwash. Midpoint quadrature evaluates `D_i=−ρ/2 Σ Γ_i w_i Δy_i`; the factor 1/2 relates far-plane downwash to induced drag. This is independent of the production near-field force summation but **not** independent of its solved circulation. The fixed `+x` wake is not exactly aligned with freestream at finite alpha; far-wake drag is a small-angle lifting-line comparison, not an exact finite-discretization identity. For 64 panels, near/far CDi differ by 0.00000320 (approximately 0.125% of near value); at 256 they differ by 0.00000315 (approximately 0.125%). This does not independently validate circulation or leading-edge force recovery. A one-strip, two-tip-filament analytical test verifies `D=ρΓ²/π` for span 2 m, and invalid strip geometry is rejected.

## Limited aspect-ratio and angle study

`npx vite-node scripts/m7_5Parameters.ts` writes [parameter results](validation/m7_5_parameters.json) for rectangular symmetric flat-mean wings, 4 chordwise × 16 full-span uniform panels, alpha −0.05, 0 and +0.05 rad. The JSON records geometry and conditions. At zero alpha all listed coefficients are exactly zero; at opposite alpha, CL changes sign and CDi is equal to displayed numerical precision. CY and Cl are below the predeclared `1e-10` absolute symmetry tolerance. This is a **pass for those symmetry cases**, not for convergence or external validation.

| AR | CL at +0.05 | CDi | Elliptic lifting-line CL | Relative difference |
|---:|---:|---:|---:|---:|
| 2 | 0.129670 | 0.00252220 | 0.157080 | −17.45% |
| 5 | 0.205429 | 0.00255664 | 0.224399 | −8.45% |
| 8 | 0.237299 | 0.00216788 | 0.251327 | −5.58% |
| 12 | 0.258961 | 0.00176116 | 0.269279 | −3.83% |

The elliptic formula assumes elliptic loading and differs in model from these rectangular wings, especially at low AR; the differences are **informative/inconclusive**, not validation failures or tolerance passes. Increasing CL with AR is observed at this mesh and incidence; the results do not establish low-AR accuracy.

## Open gates

The initial study did not run AVL; subsequent executions and the TM 1126 comparison are recorded above. An independently published second experiment, elliptic-loading verification and broader wake/leading-edge analysis remain open before asserting a validated operating envelope or M7.6 readiness. This is a partial verification ledger, not a completed M7.5 validation.
