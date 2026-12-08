# AeroForge local workflow guide

## Start the application

From `AeroForge/` run:

```powershell
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/`. The header intentionally shows `LOCAL · UNSAVED`: this release keeps edits in the browser session and does not provide project persistence or file management.

## Recommended workflow

1. **Mission** — enter requirements and review supported feasibility checks. `NOT EVALUATED` means the requirement is not implemented, not that the aircraft failed.
2. **Sizing** — select or iterate a preliminary design point using the supplied assumptions.
3. **Geometry** — edit authoritative wing, fuselage, empennage and control-surface geometry.
4. **Airfoils** — inspect or import supported coordinate and polar records with provenance.
5. **Aerodynamics** — inspect preliminary state/model panels. For a VLM result, open **VLM analysis**.
6. **Structures** — edit the revision-bound wing-box/material model and run the worker-backed structural analysis.
7. **Constraints**, **Analysis mesh**, **VLM analysis**, and **Performance** — use these as advanced analysis and review workspaces.

The **Overview** and **Validation** entries are intentionally marked `SOON`; they are planned capabilities, not broken workspaces.

## VLM analysis

Use an explicit **Run Analysis** action after choosing airspeed, angles, altitude and mesh. The `medium` preset is the supported 512-panel browser case used in the M8.8 acceptance audit. The dense matrix limit is 1024 panels; a larger preset reports an actionable `matrix-size-limit` result instead of silently substituting a lower-resolution analysis. A valid current result enables JSON and CSV export controls.

Results remain preliminary fixed-wake, incompressible, inviscid and attached-flow estimates. Induced drag is not total aircraft drag. Unsupported profile coverage and stale conditions remain visible in the result status.

## Structural analysis

The Structural workspace shows a **Run prerequisites** summary. If no compatible VLM result is retained, use **Open VLM analysis** to create/inspect one, or press **Run Analysis** when an explicit worker-generated source is appropriate. The worker-backed run reports status, deflections, nominal stress screening, supported torsional shear, plots, provenance and diagnostics.

`INCOMPLETE`, `UNAVAILABLE`, and limitation text are intentional when transverse shear, complete equivalent stress, allowables, trim, full-aircraft inertia or other unsupported quantities are missing. The modeled wing structural mass is not silently substituted for the aircraft mass model.

The deformation scale selector is a display aid. `TRUE SCALE` is the physical result; larger factors exaggerate the display only and do not change the engineering result.

## Geometry and WebGL

Three.js visualization requires WebGL. If the browser cannot create a WebGL context, AeroForge displays a recovery/availability message while keeping numerical and editor content available. Retry in a GPU-enabled browser for 3D acceptance. A contained workspace error offers **Retry workspace** and should not blank the application.

## Units and exports

Engineering calculations use SI internally. Individual panels identify display units, and mission inputs can be switched between SI and aviation units at the input boundary. Export buttons are enabled only for current valid results. For release evidence, manually open downloaded JSON/CSV files and verify non-empty structured content; an automated download-event timeout is not evidence of a successful inspection.

## Scope reminders

M8.6 CalculiX comparisons remain independent numerical verification, not experimental validation. The rectangular and thin-wall torsion discrepancies and unresolved matched Case B/C comparisons are retained in [`STRUCTURAL_BENCHMARKS.md`](STRUCTURAL_BENCHMARKS.md). NACA TN-500, TN-1750 and TN-530 remain applicability references only. M9 and later milestones are not part of this guide.
