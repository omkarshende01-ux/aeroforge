# M8.6 browser closeout checks

Date: 2026-12-07. Browser: shared Chromium page at `http://127.0.0.1:5173/`.

Closeout addendum: the fresh fine run completed without the prior Three.js visualization crash. In this fresh session no compatible current M8.2/VLM result was available, so the UI reported `COMPLETE · Completed with limitations` with result `INVALID`; expanded diagnostics state that structural stress recovery requires a valid M8.2 load case and valid M8.3 beam result. This is a reproducible input-state limitation, not a claim of a valid structural solution. The deformation control now provides 1x/5x/10x/25x/50x/100x display-only amplification; `TRUE SCALE` changes to `EXAGGERATED DISPLAY`, and the transformation is covered by `structuralVisualization.test.ts`.

| Check | Status | Evidence/limitation |
|---|---|---|
| Existing structural result visible | pass | UI showed `COMPLETE · Completed with limitations`, actual deflections/stresses, plots and explicit `INCOMPLETE`/`UNAVAILABLE` fields. |
| Stale-result interaction | pass | Changing the mesh from coarse to fine changed the status to `STALE · COMPLETE · Completed with limitations` before a new run. |
| Actual 512-panel/fine browser structural run | pass with limitations | The earlier worker-boundary attempt remains preserved; the targeted follow-up generated a valid 512-panel medium mesh, completed compatible VLM analysis, and completed structural analysis with current-result status `INCOMPLETE` because unsupported stress quantities remain explicit. |
| Analysis cancellation | pending owner interaction | Requires a long-running browser worker run and clicking `Cancel` while active; the worker failure prevented a meaningful cancellation test. |
| Deformation amplification | pass | The UI exposes the verified display-only `1x/5x/10x/25x/50x/100x` control; the control does not alter engineering results. |
| JSON download | pass | JSON button was clicked manually; the latest downloaded temporary file was 1,867,968 bytes and began with the `aerodynamicResult` object. |
| CSV download | pass | CSV button was clicked manually; the latest downloaded temporary file was 9,020 bytes and contained the header plus structural member rows. |

The known failing automated download-event workflow was not repeated. Owner follow-up for the pending checks: start the dev server with an active browser worker, select **fine**, click **Run Analysis**, click **Cancel** during execution, then confirm the cancelled state; rerun fine to completion and verify that the result status is no longer stale. For deformation, verify only the true deformation visibility unless an amplification control is added in a later approved milestone.

## Targeted M8.6 follow-up

The correct prerequisite workflow was subsequently completed in the shared browser. Analysis mesh was set to the medium preset (`8 x 8`), generated and reported `512` valid panels (`128` main wing, `256` horizontal tail, `128` vertical tail) with no mesh-quality warnings. VLM analysis used the compatible medium result at `50 m/s`, `alpha=4°`, `beta=0°` and completed with a warning while reporting finite force/moment output.

Structural analysis was then opened without changing authoritative geometry, confirmed that the compatible current VLM result was available, and completed with limitations. The displayed starboard tip deflection was `0.041040 m`, maximum tension `1.9606e7 Pa`, supported torsional shear `1.2223e5 Pa`, and the result status was `INCOMPLETE` because unsupported stress quantities remain explicit. JSON and CSV controls were manually activated on this valid current result; earlier owner-confirmed cancellation, stale-result and export evidence remains preserved. The known automated download-event workflow was not repeated.
