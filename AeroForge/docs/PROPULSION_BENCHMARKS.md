# M9.1 propulsion benchmark ledger

## Evidence boundary

The dedicated runner is [`src/validation/m9_1Benchmarks.ts`](../src/validation/m9_1Benchmarks.ts), executed by `npm.cmd run benchmark:m9.1`. The runner derives each expected value from the stated equation separately from the production helper, records exact inputs, AeroForge outputs, absolute/relative differences, thresholds, validity, and limitations, and covers eight manufactured reference cases.

The JSON, CSV, and SVG artifacts are [`m9_1_propulsion_benchmarks.json`](validation/m9_1_propulsion_benchmarks.json), [`m9_1_propulsion_benchmarks.csv`](validation/m9_1_propulsion_benchmarks.csv), and [`m9_1_propulsion_benchmarks.svg`](validation/m9_1_propulsion_benchmarks.svg).

## Results

| Case | Scope | Status |
|---|---|---|
| A | Electric input power through motor/controller efficiencies | Valid |
| B | RPM, angular velocity, torque, and shaft power | Valid |
| C | `CT` and `CP` dimensional conversions | Valid |
| D | Static ideal actuator-disk induced velocity and power | Valid |
| E | Forward-flight ideal actuator-disk induced velocity and power | Valid |
| F | Multi-unit thrust force and eccentric moments | Valid |
| G | Bounded bilinear map interpolation and provenance | Valid |
| H | Legacy aggregate propulsion regression | Valid |

All 8 of 8 cases passed. Maximum absolute difference is `7.275957614183426e-12`; maximum relative difference is `2.8848584951120767e-16`. The threshold is scale-aware in the runner: a case passes when both absolute and relative differences are not above the declared threshold. The largest absolute difference is the forward-flight ideal power case; its relative difference remains at floating-point roundoff scale.

## Interpretation

These are manufactured numerical verification cases. They verify the declared equations, unit boundaries, conservation relationships, validity guards, installation-vector/moment conventions, interpolation behavior, and legacy isolation. They are not physical propeller validation, motor validation, battery validation, engine validation, or flightworthiness evidence. No CT/CP data, motor map, battery electrochemistry, piston-engine map, or manufacturer performance value is present.

The legacy case confirms that the existing aggregate shaft power and effective shaft-deliverable energy remain unchanged. M4 sizing and performance behavior are not replaced by incomplete component data, and no motor/controller efficiency is applied twice.

# M9.2 electric propulsion benchmark ledger

The dedicated runner is [`src/validation/m9_2Benchmarks.ts`](../src/validation/m9_2Benchmarks.ts), executed by `npm.cmd run benchmark:m9.2`. Cases A-J independently derive KV conversion, non-ideal motor current, invalid operating-point guards, bounded motor-map interpolation, ESC input power, series/parallel battery scaling, current sag, constant-power solution, integrated power conservation, and shared-battery demand summation.

The JSON, CSV, and SVG artifacts are [`m9_2_electric_propulsion_benchmarks.json`](validation/m9_2_electric_propulsion_benchmarks.json), [`m9_2_electric_propulsion_benchmarks.csv`](validation/m9_2_electric_propulsion_benchmarks.csv), and [`m9_2_electric_propulsion_benchmarks.svg`](validation/m9_2_electric_propulsion_benchmarks.svg). All 10 of 10 cases passed; maximum absolute error is `4.547473508864641e-13` and maximum relative error is `1.885927934327858e-16`.

These are manufactured numerical verification cases. Physical manufacturer references are recorded separately in [`m9_2_physical_reference_sources.md`](validation/m9_2_physical_reference_sources.md) as applicability/specification evidence only. No physical motor-efficiency, ESC-loss, battery-endurance, thermal, aging, balancing, electrochemical, propeller-matching, or flightworthiness validation is claimed.

# M9.3 propeller and coupled operating-point benchmark ledger

The dedicated runner is [`src/validation/m9_3Benchmarks.ts`](../src/validation/m9_3Benchmarks.ts), executed by `npm.cmd run benchmark:m9.3`. It covers exact UIUC static and forward-flight source recovery, irregular RPM/J interpolation, a withheld UIUC 5007 RPM assessment, independent analytical equilibrium, coupled electrical residuals, and an identical shared-battery case.

Artifacts are [`m9_3_propeller_benchmarks.json`](validation/m9_3_propeller_benchmarks.json), [`m9_3_propeller_benchmarks.csv`](validation/m9_3_propeller_benchmarks.csv), and [`m9_3_propeller_benchmarks.svg`](validation/m9_3_propeller_benchmarks.svg). All 10 of 10 cases pass. Maximum absolute error is `0.0007642186183147714`; the maximum nonzero-relative error is `0.010053664308304256` from the withheld CT interpolation assessment. Cases with expected zero use absolute residual thresholds and are excluded from the relative-error maximum.

The withheld assessment uses a predeclared 2% relative threshold and is reported as interpolation assessment evidence, not physical validation. UIUC source recovery cases A-B use source observations that define the map and therefore are not independent prediction validation. No APC computational comparison or complete motor-propeller-battery experiment is claimed.

## Required future evidence

M9.2–M9.4 require component-level maps or published datasets with source metadata, validity bounds, uncertainty, and independent cases. M9.3 requires operating-point matching and map coverage. M9.5 requires an independent aircraft mass/CG/inertia hierarchy. M9.7 must verify integrated sizing against independent equations without reusing production outputs as expected values.
## M9.4 piston-engine benchmark ledger

[`src/validation/m9_4Benchmarks.ts`](../src/validation/m9_4Benchmarks.ts), run with `npm.cmd run benchmark:m9.4`, covers power/torque/RPM, Rotax rating reference, BSFC, duration, gearbox conservation, altitude interpolation, torque equilibrium, unsupported altitude, missing/multiple roots, fuel mass ownership, and M9.2 electric regression. **12/12 passed**; maximum absolute error is `4.145848944217545e-6 N m` from the safeguarded equilibrium residual, below its `1e-4 N m` absolute threshold. The expected-zero relative ratio is not physically meaningful. Artifacts: [`m9_4_piston_engine_benchmarks.json`](validation/m9_4_piston_engine_benchmarks.json), [`m9_4_piston_engine_benchmarks.csv`](validation/m9_4_piston_engine_benchmarks.csv), and [`m9_4_piston_engine_benchmarks.svg`](validation/m9_4_piston_engine_benchmarks.svg). Manufacturer values are rating references, not full physical validation.

## M9.5 aircraft mass benchmark ledger

Run `npm.cmd run benchmark:m9.5`; reproduce committed evidence with `npm.cmd run benchmark:m9.5:export`. The deterministic runner is [m9_5Benchmarks.ts](../src/validation/m9_5Benchmarks.ts). The ordinary benchmark gate also compares serialized JSON, CSV and SVG against the committed files byte-for-byte (normalizing Windows newlines); export mode is the only mode that writes artifacts.

Artifacts: [JSON](validation/m9_5_aircraft_mass_benchmarks.json), [CSV](validation/m9_5_aircraft_mass_benchmarks.csv), [engineering plot](validation/m9_5_aircraft_mass_benchmarks.svg).

All **21 cases A–U pass** with maximum absolute error **0** and maximum nonzero-reference relative error **0** for these exactly representable fixtures. Threshold: `max(1e-9 absolute, 1e-10 × abs(expected))`, in each case's stated unit. Expected-zero cases use absolute error only.

| Cases | Independent reference |
|---|---|
| A–F | Two point masses: 2 kg at (0,0,0), 6 kg at (4,2,0); M=8, CG=(3,1.5,0), first y moment=12, CG Iyy=24, Ixy=-12, origin Izz=120 |
| G–I | 12 kg box 2×4×6 m: Ixx=52; 10 kg solid sphere r=2 m: Ixx=16; 12 kg cylinder r=2 m, L=6 m: Iyy=48 |
| J–M | Add 1–4 kg fuel at x=6 m; full-fuel CG=4 m, empty mass including 1 kg unusable fuel=9 kg; sampled forward CG=10/3 m, aft CG=4 m |
| N–P | Negative mass rejected, untransformed local tensor unsupported, stale model blocked |
| Q–S | M9.4 ledger mass=15 kg, all 10 M9.2 cases pass, legacy snapshot=1200 kg without mutation |
| T–U | Co-located partition preserves Izz=30; linearly interpolated exact aft limit is inclusive |

Fifteen focused mass tests additionally cover nested assemblies, cycles, duplicate IDs/ownership/cases, nonfinite locations, zero total mass, closure, fuel/payload bounds, fixed battery mass, missing inertia, invalid dimensions/tensors, overflow, CG limit support and stale design revisions. Mass/inertia aggregation is closed form, so iterative convergence is inapplicable; partition invariance checks discretization consistency.

This is manufactured analytical/contract/regression evidence. No new manufacturer mass/inertia data, empirical correlations, aircraft weighing, pendulum inertia test, or physical validation is claimed. M9.1–M9.4 source classifications and limitations are preserved; existing propulsion regression gates are separately rerun.
