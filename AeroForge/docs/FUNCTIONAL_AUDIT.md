# M8.8 functional audit

**Audit date:** 2026-12-08
**Baseline:** M8.7 commit `a82c711`
**Audit build:** M8.8 working tree after the focused reliability fixes recorded in this checkpoint
**Scope:** supported local browser workspaces and existing analysis workflows only. Planned or disabled workspaces are not classified as broken.

## Status legend and acceptance rule

- **PASS:** the supported workflow was exercised and no reproducible functional defect was found.
- **LIMITED:** the workflow runs, but the documented model or browser environment prevents a stronger claim.
- **PENDING OWNER:** the check requires a manual interaction or file inspection that was not falsely claimed from automation.
- **PLANNED:** intentionally disabled or outside the current milestone; not a defect.

P0/P1 means a reproducible supported workflow blocks the application or corrupts an engineering result. No P0 or P1 defect was reproduced in this audit. The M8.6 external-solver limitations remain evidence limitations and were not reopened.

## Workspace inventory

| ID / workspace | Intended function and prerequisites | Actual audit result | Status / severity | Reproduction or evidence | Proposed correction / retest |
|---|---|---|---|---|---|
| M8.8-W01 Mission | Edit mission inputs and evaluate supported feasibility checks; no prerequisite beyond the default design | Mission workspace rendered with six supported constraints, pass/fail/not-evaluated states, unit selector and explicit takeoff/objective limitations | PASS / none | Open `Mission`; headings and no application alerts observed | None; retain bounded limitations |
| M8.8-W02 Sizing | Run preliminary sizing from mission and supplied assumptions | Sizing workspace rendered with design-point, mass, energy and iteration controls | PASS / none | Open `Sizing`; all primary panels rendered | None |
| M8.8-W03 Geometry | Edit authoritative wing, fuselage, empennage and controls; WebGL is only a visualization prerequisite | Geometry editors rendered and remained interactive; browser tool exposed the expected WebGL fallback while numerical/editor content remained available | LIMITED / environment | Open `Geometry`; fallback text was `WebGL unavailable; numerical results remain available.` | Keep fallback; retest with a GPU-enabled browser for visual acceptance |
| M8.8-W04 Airfoils | Inspect/import supported airfoil geometry and polar records | Analysis/library workspace rendered with profile preview, comparison and evaluator controls; no alert | PASS / none | Open `Airfoils` | None |
| M8.8-W05 Aerodynamics | Inspect preliminary atmosphere/state and supplied model panels; viewport requires WebGL only for 3D display | Aerodynamics workspace rendered; WebGL fallback was isolated to the viewport | LIMITED / environment | Open `Aerodynamics`; numerical panel content and fallback were both visible | Keep fallback; retest 3D controls in GPU-enabled browser |
| M8.8-W06 Structures | Edit revision-bound wing-box/materials and run the worker; compatible VLM is optional because Run Analysis explicitly generates a source | Structural workspace rendered; prerequisite summary showed structural inputs ready and source state; direct `Open VLM analysis` navigation worked. A current compatible 512-panel result then produced `COMPLETE · Completed with limitations`, deflections, stresses, plots and diagnostics | PASS / no P0/P1; documented incomplete stress status | Open `Structures`; run after current medium/512 VLM case. Result: port `0.041004 m`, starboard `0.041040 m`, max tension `1.9606e+7 Pa`, supported shear `1.2223e+5 Pa`, stress status `INCOMPLETE` | None; retain explicit unsupported quantities |
| M8.8-W07 Constraints | Evaluate supported mission constraint diagram and identify unsupported requirements | Workspace rendered with computed diagram and explicit unsupported items | PASS / none | Open `Constraints` | None |
| M8.8-W08 Analysis mesh | Generate/inspect analysis-ready geometry; depends on valid authoritative geometry | Workspace rendered with mesh controls/status; WebGL fallback did not blank the workspace | LIMITED / environment | Open `Analysis mesh` | Keep fallback; retest visualization with WebGL |
| M8.8-W09 VLM analysis | Run explicit fixed-wake inviscid analysis; current geometry must be valid and mesh must remain within the 1024-panel matrix limit | Medium preset completed the actual 512-panel case at alpha `4°`, showing `CL=0.465109`, `CDi=0.00836239`, plots, residual diagnostics and enabled exports. Fine preset correctly returned an actionable invalid result: `matrix-size-limit: The dense matrix is limited to 1024 panels.` | PASS for supported 512 / LIMITATION for fine > limit; no defect | Open `VLM analysis`; run `medium`, then run `fine` to verify the explicit limit message | None; do not loosen the solver limit without a separate performance/architecture milestone |
| M8.8-W10 Performance | Show preliminary mass/CG, performance, static stability and constant-EI beam estimates; inputs are supplied assumptions | Performance workspace rendered with unit-labeled parameter inspector and explicit conceptual limitations | LIMITED / model scope | Open `Performance`; values and limitations visible | None in M8.8 |
| M8.8-W11 Overview / Validation | Future dashboard and validation workspace | Disabled and labeled `SOON` | PLANNED / not a defect | Buttons are disabled and visibly labeled | Implement only under a later approved milestone |

## Cross-cutting reliability audit

| ID | Function | Result | Status |
|---|---|---|---|
| REL-01 | Startup / blank page | Dev server loaded the app after restart; all supported navigation targets rendered without a blank page | PASS |
| REL-02 | Navigation order and active state | Navigation now follows Mission, Sizing, Geometry, Airfoils, Aerodynamics, Structures, then advanced analysis workspaces. The active workspace exposes `aria-current="page"`. | PASS |
| REL-03 | Project controls | The header control now has an accessible label and explains that the current project is local/session-only and unsaved. Persistence remains explicitly unavailable. | PASS |
| REL-04 | Render error containment | The app shell now wraps active workspaces in `WorkspaceErrorBoundary`; the recovery action is labeled `Retry workspace`. Existing viewport and VLM boundaries remain in place. | PASS by code inspection and browser smoke |
| REL-05 | WebGL loss/unavailability | Viewport fallback preserves numerical/workspace content and states that numerical results remain available | LIMITED / browser environment |
| REL-06 | Worker completion / stale result | VLM 512-panel completion and structural completion were observed. Existing M7.4/M8.5 cancellation and stale-result evidence remains preserved; the known automated download-event timeout was not repeated. | PASS for completion; PENDING OWNER for manual cancellation/export inspection |
| REL-07 | Error reporting | Fine VLM mesh produced a specific matrix-size prerequisite/limit message rather than a blank or generic failure | PASS |
| REL-08 | Export controls | VLM JSON/CSV and structural JSON/CSV buttons were enabled only for current valid results. This audit does not claim file-content inspection from an automated download event. Earlier owner-confirmed manual export evidence remains preserved. | PENDING OWNER |
| REL-09 | Responsive layout | CSS contains tablet/mobile breakpoints for the shell, mesh, airfoil and structural panels; a full device matrix requires owner confirmation in a visible browser | PENDING OWNER |

## Browser environment notes

The integrated browser reported `WebGL unavailable` for viewport canvases, so visualization-specific acceptance is limited to the documented fallback. A prior browser-tool run also reported a suspended Vite WebSocket; this was a transport/tooling event and was not treated as an application defect. No production browser console or network failure was used as evidence of a solver or engineering defect.

## M8.6 evidence boundary retained

This audit does not rerun CalculiX or alter the M8.6 ledger. The rectangular torque difference (`14.1461%`), thin-wall shell difference (`99.9981%`), unresolved matched Case B/C comparisons, CCX 2.24 execution evidence, and lack of quantitative experimental validation remain documented in [`STRUCTURAL_BENCHMARKS.md`](STRUCTURAL_BENCHMARKS.md).

## M8.8 disposition

No reproducible P0/P1 supported-workspace defect was found. M8.8 reliability/usability changes are bounded to navigation, project-control reporting, error recovery wording, structural prerequisites and browser-visible audit documentation. M9 is not started by this checkpoint.
