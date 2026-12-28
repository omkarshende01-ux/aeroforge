# M9.7 independent verification and bounded M9 phase acceptance

Date: 2026-12-28. M9.7 baseline development commit: 78620b4c1df32fe1b29d48da6abeb24cda97f099. One-agent implementation. The approved roadmap calls M9.7 **Independent propulsion and aircraft mass verification**. This audit closes that gate after independent analytical/source comparisons, regressions and development/production browser checks. M9 acceptance means the documented bounded software models, not a physically validated aircraft or full flight mission. M10 is not started.

## Scope and evidence audit

| Milestone | Bounded acceptance implemented | Current independent benchmark gate | Remaining evidence boundary |
|---|---|---|---|
| M9.1 | Versioned propulsion architecture, SI conversions, installation forces/moments, power/energy and numerical foundation | 8/8 cases | No physical system validation |
| M9.2 | Electric motor/ESC/battery scaling, loss/sag/SOC, shared battery and ownership | 10/10 cases | Supplied maps/ratings only; no invented thermal or duty data |
| M9.3 | Traceable UIUC propeller maps, bounded interpolation, equilibrium and workspace | 10/10 cases | Withheld interpolation assessment is not a complete powertrain experiment |
| M9.4 | Bounded piston/gearbox/fuel maps, equilibrium and inspector | 12/12 cases | Manufacturer rating recovery, not physical engine-propeller validation; BSFC error corrected here |
| M9.5 | Component hierarchy, loading snapshots, CG envelope/limits and body-aligned inertia | 21/21 cases | Supplied cases/primitive assumptions, no measured aircraft mass/inertia validation |
| M9.6 | Finite candidate selection, steady operating-point budgets, reserve/consumable accounting, explicit replacement-slot mass/CG/inertia proposals, integrated controls and exports | 30/30 cases plus 18 focused tests | Sampled SOC only, no continuous mission or automatic authoritative mass replacement |
| M9.7 | Independent motor/ESC/battery, propeller/engine roots, gearbox/BSFC, reserves, ownership and 3-D mass/inertia; integrated proposal/workflow verification | 98/98 cases + artifact reproduction | Analytical/manufactured and separately labelled published comparisons, not physical complete-system validation |

Acceptance commands: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, and each `npm.cmd run benchmark:m9.1` through `benchmark:m9.7`. Full suite: **448 tests / 59 files**. Typecheck/build and all seven dedicated benchmark runners pass; production build retains the existing large-chunk advisory. M9.7 JSON/CSV/SVG/source evidence and prior M9 evidence are linked in [PROPULSION_BENCHMARKS.md](PROPULSION_BENCHMARKS.md). Maximum M9.7 normalized error/tolerance is 0.54743215873998; largest analytical relative error is 8.716552208057693e-6 (shared current, absolute0.00054743215873998 A versus0.001 A limit). The separately printed manufacturer torque agrees within0.012637764699732656 N m versus0.06 N m rounding allowance.

## Integration decisions and corrected inherited findings

- SI mechanics and energy boundaries remain consistent: torque N m, RPM converted to rad/s, power W, energy J, fuel kg/h, duration s, charge Ah, position m and inertia kg m². Reserve is applied once. Stored battery energy includes internal loss; piston chemical energy uses supplied LHV.
- The M9.4 BSFC formula previously missed one factor of 1000. Independent dimensional checking now verifies `BSFC_g_kWh * power_W / 1e6`; case C is 0.04698275862068966 kg/h and case D is 0.09396551724137932 kg over 2 h. Existing published direct fuel-flow data are unaffected. Historical passing tests did not establish correctness of the previous conversion.
- The single-unit M9.3 electric scan now refines a supported RPM boundary where a narrow light-load equilibrium could be missed. It does not extend map coverage or change electric governing equations. A focused fixture prevents regression.
- Explicit mass-slot replacement and physical IDs prevent aggregate/component double counting. Fuel reserve/unusable mass stays installed; consumed fuel is the only removed mass. Battery mass stays fixed. Supplied tensors cannot be scaled without new input. Missing intrinsic data remains unavailable.
- Authoritative takeoff mass and geometry are untouched. Proposal-to-authoritative mismatch remains visible and is distinct from internal mass/energy closure. Additional engine installation equipment is not silently inferred from a bare rating mass.
- Old Rotax 912 iS 73.5 kW / 5800 RPM and 26.1 L/h are manufacturer-source recovery cases, not a prediction of the demonstration powertrain or current Sport continuous performance. See linked primary source in the benchmark ledger.

## Browser and reproducibility boundary

[VALIDATION.md](VALIDATION.md) records actual electric/piston sizing, invalid reserve, forward map rejection, shared mass stale handling, imported analytical CG/inertia, navigation and exports. The M9.6 integrated-browser download timeout was resolved using a dedicated headless Edge harness: **15 checks and four observed/saved/inspected downloads per environment**, development and production. Reports retain actual file paths, byte counts and SHA-256. No uncaught page error occurred. Serialized analytical artifacts and source manifest reproduce exactly in tests; runtime browser reports intentionally retain execution metadata.

## Final acceptance gate ledger

| Approved gate | Disposition | Evidence / boundary |
|---|---|---|
| Selected candidates satisfy declared operating points or expose infeasibility | PASS | Static/forward independent roots, missing/multiple roots, thrust/budget limits, explicit unsupported coverage; M9.6/M9.7 |
| Bounded maps, interpolation and source provenance | PASS | M9.1–M9.4 map tests, M9.3 withheld assessment, M9.7 altitude/throttle/map-limit checks and source manifest; no extrapolation silently accepted |
| Independent power, fuel, energy and reserve reconciliation | PASS | Independent motor480W/shaft380W, ESC/battery sag and depletion; geared piston800/600/200W, BSFC.24kg/h; one reserve application |
| Aircraft mass/CG closure and definitions | PASS | Independent20.5kg table closes to explicit reference at.001kg tolerance; mismatch remains diagnostic; loading extrema reproducible; no authoritative overwrite |
| Inertia and parallel-axis signs/frames | PASS | Closed-form box plus complete3-D signed point-mass table; translation invariance; impossible/missing tensors rejected or unavailable |
| Ownership, invalid and stale input guards | PASS | Duplicate physical IDs, shared supply, invalid maps/limits/reserve and source revisions; old numbers/exports suppressed |
| Numerical reliability and convergence | PASS | High/light-load direct/shared roots; 3-root ambiguity; variable-OCV dt4/2/1 energy error halves; no claim of continuous arbitrary-map SOC proof |
| Existing M9 and engineering regressions | PASS | 448 tests including all M9.1–M9.7 runners; VLM/structural equations unchanged |
| Integrated development/production workflows and exports | PASS | 15 checks each; eight total saved/inspected JSON/CSV files; zero uncaught page errors |
| External-solver campaign | NOT REQUIRED / NOT PERFORMED | Approved M9 gates specify analytical balances, canonical loading and published data; no new external-solver requirement is invented |
| Complete-system physical validation | NOT CLAIMED / UNVERIFIED | No matched hardware, aircraft weighing or inertia experiment; published reference recovery is not physical prediction validation |

Two new failed regressions were demonstrated before fixes: shared light-load root scanning and silent use of the first of different physical battery requests. Both now pass using existing supported-edge refinement and an explicit common-source compatibility guard. No governing equation or declared tolerance was changed. Historical M9.4 BSFC correction remains independently retested.

## Final disposition

**M9.1–M9.7 are accepted for the approved bounded software scope. No mandatory M9 acceptance gate remains failed or unverified.** Broader full-mission simulation, arbitrary optimization, transient/thermal physics, measured aircraft validation and separate gearbox RPM/thermal contracts remain unsupported, not silently completed. Existing partial requirement statuses for broader mission functionality remain explicit. M10 is ready for owner-directed scope review, not implemented or automatically authorized here. M8.6 unresolved external/experimental findings and approved M10.5 geometry-realism/M11.5 UI redesign milestones are unchanged. Owner-managed reference data and unrelated untracked files are not edited or staged. No VLM or structural equations are changed.
