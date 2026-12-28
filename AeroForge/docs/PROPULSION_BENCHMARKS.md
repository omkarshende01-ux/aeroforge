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
## M9.6 integrated sizing benchmark ledger

Run `npm.cmd run benchmark:m9.6`; reproduce evidence with `npm.cmd run benchmark:m9.6:export`. [Runner](../src/validation/m9_6Benchmarks.ts), [JSON with exact input snapshots](validation/m9_6_integrated_sizing_benchmarks.json), [CSV](validation/m9_6_integrated_sizing_benchmarks.csv), [energy plot](validation/m9_6_integrated_sizing_benchmarks.svg), and [importable piston request](validation/m9_6_piston_fixture_request.json). Normal mode checks committed artifact equality with normalized line endings.

**30/30 cases pass.** Maximum absolute error is **0.00045706797391176224** (the source-energy case, J); maximum nonzero-reference relative error is **2.3932376381758913e-10**. General threshold: max(1e-6 absolute in each stated unit, 1e-7 times reference magnitude); the expected-zero integrated energy residual uses 0.01 J absolute. Do not compare heterogeneous maximum absolute errors as a physical accuracy metric.

| Cases | Independent expectation / evidence class |
|---|---|
| A–K | Manufactured electric: Qmotor=1000-omega, Qprop=.001 omega²; omega=(sqrt(5)-1)/.002. Independent 10 s current/power/energy/charge, 19.1 kg mass, first moment 28.1 kg m, Iyy=54.1-28.1²/19.1; battery mass invariant |
| L–R | Manufactured geared piston: Qengine=.25 N m, ratio=2, efficiency=.8, prop RPM=4000, engine RPM=8000; BSFC=250; 1 h fuel=.05235987756 kg, reserve=.01308996939 kg, unusable=.05 kg; closed-form CG/inertia |
| S–W | Finite candidate selection (1P insufficient, 2P feasible), invalid reserve, unsupported static aerodynamic demand, stale input and aliased mass ownership |
| X–Y | Published older Rotax 912 iS rating: 73.5 kW at 5800 RPM and direct 26.1 L/h source recovery |
| Z–AD | Aggregate regressions: M9.1 8/8, M9.2 10/10, M9.3 10/10, M9.4 12/12, M9.5 21/21 |

Eighteen focused integration tests additionally cover malformed imports, missing masses/LHV/SOC support, tank bounds, no roots, thrust demand, CL/demand inputs, duplicate ownership, revisions, unchanged authoritative input, CSV and constant-OCV SOC refinement. Independent analytical expectations are literals/equations rather than production-output copies.

Physical-reference boundary: the [BRP-Powertrain 912 i Series manual](https://www.rotax-owner.com/pdf/isom.pdf) supplies the older non-Sport rating conditions. The associated manufacturer mass reference includes the reduction gearbox, not every installation accessory. Do not mix the older 69 kW continuous rating with later Sport data. These cases recover supplied manufacturer values; they do **not** validate a coupled engine/propeller/aircraft prediction. Full independent M9 closeout is still M9.7.

M9.4 cases C/D are corrected for the inherited BSFC W-to-kW and g-to-kg error (division by 1e6, not 1000). All M9.1–M9.5 gates are rerun after this correction; historical passing counts alone were not evidence that the old conversion was dimensionally correct.
## M9.7 independent phase verification — accepted

Runner: [m9_7Benchmarks.ts](../src/validation/m9_7Benchmarks.ts); independent inputs: [m9_7Fixtures.ts](../src/validation/m9_7Fixtures.ts). Run `npm.cmd run benchmark:m9.7`; reproduce with `npm.cmd run benchmark:m9.7:export`. Normal mode checks committed evidence equality (Windows line endings normalized).

Artifacts: [JSON exact inputs/results](validation/m9_7_independent_verification.json), [unit-labelled CSV](validation/m9_7_independent_verification.csv), [normalized-error engineering plot](validation/m9_7_independent_verification.svg), [source/provenance manifest](validation/m9_7_sources.json), [acceptance ledger](M9_CLOSEOUT.md). **98/98 independent cases pass**; artifact reproduction is a further automated test.

| Evidence group | Coverage / independent reference |
|---|---|
| Electric / battery | Motor, ESC and shared DC source balance; independent low-current quadratic branch; Ns/Np resistance/mass; sag, maximum-power boundary and reserve depletion |
| Battery refinement | Exact variable-OCV integral; dt4/2/1 s errors69.44444444/34.72222222/17.36111111 J, halving at each refinement |
| Equilibria | Static/forward, high/light load, direct/shared closed-form roots; known geared piston root; three distinct bounded roots; zero-command missing root |
| Boundaries | Invalid CP, missing forward coverage, stale map revision, incompatible physical shared batteries, map/operating altitude and throttle, invalid gearbox ratio/efficiency |
| Piston / units | Corrected BSFC, duration integration, reserve endurance, trilinear altitude/throttle points, exact international-pound/US-gallon/hp conversions and torque-versus-power input invariance |
| Mass / inertia / ownership | Authoritative closure and mismatch, two loading extrema, duplicate ownership, zero mass, impossible tensors, complete3-D signed parallel-axis table and common-translation invariance |
| Integrated proposals | Independently calculated charge/fuel/reserve, loaded/end mass/CG/Iyy, capacity infeasibility, stale/invalid states and immutable authoritative inputs |
| Published references | Rotax separately printed torque versus power/RPM; volumetric-flow source recovery; UIUC exact bounded source CT recovery |

Largest analytical relative error is **8.716552208057693e-6**, from shared battery current: absolute error **0.00054743215873998 A**, threshold **0.001 A**. Shared omega error is0.0001244077053854653 rad/s (threshold.001); forward piston omega error0.00011218136594948191 rad/s (threshold.001). Maximum error/tolerance across all cases is **0.54743215873998** (<1). Expected-zero cases use absolute tolerance, not a relative ratio.

The older [Rotax manual](https://www.rotax-owner.com/pdf/isom.pdf), Ed1/Rev0 (2012), page5-3 lists73.5 kW at5800 RPM and rounded121.0 N m. Calculated torque is121.01263776469973 N m: difference **0.012637764699732656 N m**, below the predeclared0.06 N m rounding threshold. Page1-14 fuel26.1 L/h is recovered exactly; this is not independent engine prediction or fuel-density validation. Do not combine takeoff operation (maximum300 s above5500 RPM) with a continuous-power claim.

The [UIUC source row](https://m-selig.ae.illinois.edu/props/volume-4/data/apce_12x6_0631od_4030.txt) at4030 RPM,J=.292675 has CT=.059225 and CP=.028794. CT recovery is exact; this point defines the existing map and is not withheld validation. Earlier M9.3 withheld interpolation evidence remains separate. No new raw manufacturer/experimental file is redistributed.

Two shared-solver regressions initially failed and now pass after supported-edge refinement and a common-source compatibility guard. Governing equations and predeclared tolerances are unchanged. Physical complete-system validation and new external-solver comparisons are **not performed/not claimed**, not silently labelled passed.
