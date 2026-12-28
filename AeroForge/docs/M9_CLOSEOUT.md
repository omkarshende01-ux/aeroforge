# M9.6 acceptance and M9 phase audit

Date: 2026-12-28. Baseline development commit: ba8dcca9a7deaa2da36004985a374bb69b5c3fd7. One-agent implementation. The approved roadmap calls M9.6 **Integrated propulsion sizing, energy requirements and interactive workspace** and separately retains **M9.7 Independent propulsion and aircraft mass verification**. This task completes M9.6 only; it cannot declare full M9 acceptance or remove M9.7.

## Scope and evidence audit

| Milestone | Bounded acceptance implemented | Current independent benchmark gate | Remaining evidence boundary |
|---|---|---|---|
| M9.1 | Versioned propulsion architecture, SI conversions, installation forces/moments, power/energy and numerical foundation | 8/8 cases | No physical system validation |
| M9.2 | Electric motor/ESC/battery scaling, loss/sag/SOC, shared battery and ownership | 10/10 cases | Supplied maps/ratings only; no invented thermal or duty data |
| M9.3 | Traceable UIUC propeller maps, bounded interpolation, equilibrium and workspace | 10/10 cases | Withheld interpolation assessment is not a complete powertrain experiment |
| M9.4 | Bounded piston/gearbox/fuel maps, equilibrium and inspector | 12/12 cases | Manufacturer rating recovery, not physical engine-propeller validation; BSFC error corrected here |
| M9.5 | Component hierarchy, loading snapshots, CG envelope/limits and body-aligned inertia | 21/21 cases | Supplied cases/primitive assumptions, no measured aircraft mass/inertia validation |
| M9.6 | Finite candidate selection, steady operating-point budgets, reserve/consumable accounting, explicit replacement-slot mass/CG/inertia proposals, integrated controls and exports | 30/30 cases plus 18 focused tests | Sampled SOC only, no continuous mission or automatic authoritative mass replacement |
| M9.7 | Not started | Pending | Required independent phase-level propulsion and mass verification |

Acceptance commands: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, and each `npm.cmd run benchmark:m9.1` through `benchmark:m9.6`. Full suite: **349 tests / 58 files**. Typecheck/build pass; production build retains the existing large-chunk advisory. Reproducible M9.6 JSON/CSV/SVG and importable request are linked in [PROPULSION_BENCHMARKS.md](PROPULSION_BENCHMARKS.md). Maximum M9.6 absolute source-energy error is 0.00045706797391176224 J and maximum nonzero-reference relative error is 2.3932376381758913e-10, below declared tolerances.

## Integration decisions and corrected inherited findings

- SI mechanics and energy boundaries remain consistent: torque N m, RPM converted to rad/s, power W, energy J, fuel kg/h, duration s, charge Ah, position m and inertia kg m². Reserve is applied once. Stored battery energy includes internal loss; piston chemical energy uses supplied LHV.
- The M9.4 BSFC formula previously missed one factor of 1000. Independent dimensional checking now verifies `BSFC_g_kWh * power_W / 1e6`; case C is 0.04698275862068966 kg/h and case D is 0.09396551724137932 kg over 2 h. Existing published direct fuel-flow data are unaffected. Historical passing tests did not establish correctness of the previous conversion.
- The single-unit M9.3 electric scan now refines a supported RPM boundary where a narrow light-load equilibrium could be missed. It does not extend map coverage or change electric governing equations. A focused fixture prevents regression.
- Explicit mass-slot replacement and physical IDs prevent aggregate/component double counting. Fuel reserve/unusable mass stays installed; consumed fuel is the only removed mass. Battery mass stays fixed. Supplied tensors cannot be scaled without new input. Missing intrinsic data remains unavailable.
- Authoritative takeoff mass and geometry are untouched. Proposal-to-authoritative mismatch remains visible and is distinct from internal mass/energy closure. Additional engine installation equipment is not silently inferred from a bare rating mass.
- Old Rotax 912 iS 73.5 kW / 5800 RPM and 26.1 L/h are manufacturer-source recovery cases, not a prediction of the demonstration powertrain or current Sport continuous performance. See linked primary source in the benchmark ledger.

## Browser and reproducibility boundary

[VALIDATION.md](VALIDATION.md) records actual electric/piston sizing, invalid reserve, forward map rejection, shared mass stale handling, imported analytical CG/inertia, navigation and export payload checks. JSON/CSV Blob contents and export initiation were checked; browser download-event waits timed out, so final downloaded-file delivery is not claimed. Serialized artifacts reproduce in tests. This practical alternative is accepted for the bounded M9.6 export-content gate, with the tool limitation retained explicitly.

## Final disposition

M9.6 is accepted for the documented steady-point scope. There is no unresolved required numerical/type/build/test gate within that scope. **M9 is not fully accepted: M9.7 remains required and unstarted. M10 readiness is conditional on that phase gate; M10 has not started.** M8.6 unresolved external/experimental validation findings and approved M10.5 geometry-realism/M11.5 UI redesign milestones are unchanged. Owner-managed reference data and unrelated untracked files are not edited or staged. No VLM or structural equations are changed.
