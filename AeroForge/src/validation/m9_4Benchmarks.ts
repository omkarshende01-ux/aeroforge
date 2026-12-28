import type { PropellerPerformanceDataset } from '../domain/propulsion';
import { calculatePistonFuelConsumption, calculatePistonPropulsionMassAccounting, evaluatePistonEngine, solvePistonEnginePropellerOperatingPoint } from '../engineering/pistonPropulsion';
import { runM92Benchmarks } from './m9_2Benchmarks';
import { m94VerificationEngine, rotax912iSReference } from './m9_4PistonFixtures';
import { uiucApc10x6 } from './m9_3PropellerFixtures';

export type M94BenchmarkResult = { id: string; description: string; actual: number; expected: number; absoluteError: number; relativeError: number; acceptanceThreshold: number; passed: boolean; classification: string; evidence: string; limitations: string[] };

const limitations = ['M9.4 steady-state piston model; no combustion-cycle, thermal, mixture, governor, transient, mission or range model.'];
const compare = (id: string, description: string, actual: number, expected: number, classification: string, evidence: string, extraLimitations: string[] = [], relativeThreshold = 1e-8): M94BenchmarkResult => { const absoluteError = Math.abs(actual - expected); const relativeError = absoluteError / Math.max(Math.abs(expected), 1e-12); const acceptanceThreshold = Math.max(1e-8, Math.abs(expected) * relativeThreshold, expected === 0 ? relativeThreshold : 0); return { id, description, actual, expected, absoluteError, relativeError, acceptanceThreshold, passed: absoluteError <= acceptanceThreshold, classification, evidence, limitations: [...limitations, ...extraLimitations] }; };

function multiRootPropeller(): PropellerPerformanceDataset { return { ...uiucApc10x6, id: 'm9.4-multiple-root-propeller', staticSweeps: [2000, 3000, 4000, 5000, 6000].map((rpm, index) => ({ ...uiucApc10x6.staticSweeps[0], id: `m9.4-static-${rpm}`, rpm, observations: [{ advanceRatio: 0, thrustCoefficient: .05, powerCoefficient: index % 2 ? .001 : .05, rawValues: [0, .05, index % 2 ? .001 : .05] }] })), forwardSweeps: [] }; }

export function runM94Benchmarks(): M94BenchmarkResult[] {
  const records: M94BenchmarkResult[] = [];
  const point = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 0 });
  records.push(compare('A', 'Power–torque–RPM relationship', point.engineTorqueNm! * (4000 * 2 * Math.PI / 60), point.availableEngineShaftPowerW!, 'manufactured-analytical', 'Independent P = Q omega reconstruction from returned shaft torque and RPM.'));
  const rotax = evaluatePistonEngine({ engine: rotax912iSReference, engineRpm: 5800, throttle: 1, altitudeM: 0 });
  records.push(compare('B', 'Rotax 912 iS documented rated point', rotax.availableEngineShaftPowerW!, 73500, 'manufacturer-supplied-reference', 'Official Rotax operator-manual rating: 73.5 kW at 5800 RPM; rating-point comparison only.', ['Only the discrete manufacturer reference points represented by the fixture are valid.']));
  records.push(compare('C', 'BSFC to mass-flow conversion', point.fuelFlowKgPerH!, point.bsfcGPerKWh! * point.availableEngineShaftPowerW! / 1000, 'manufactured-analytical', 'Independent mdot = BSFC(g/kWh) × P(kW) / 1000.'));
  const duration = calculatePistonFuelConsumption(point, 7200);
  records.push(compare('D', 'Fuel consumed over two hours', duration.fuelConsumedKg!, point.fuelFlowKgPerH! * 2, 'manufactured-analytical', 'Constant-flow integration mdot × duration.'));
  records.push(compare('E', 'Gearbox energy conservation', point.availablePropellerShaftPowerW! + point.gearboxLossW!, point.availableEngineShaftPowerW!, 'manufactured-analytical', 'Propeller shaft power plus gearbox loss equals engine shaft power.'));
  const altitude = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 1000 });
  records.push(compare('F', 'Bounded altitude-map interpolation', altitude.availableEngineShaftPowerW!, 500 * .5 * 4000 / 5800 * .9, 'manufactured-verification', 'Independent trilinear midpoint of the generated proxy map; provenance marks it as a manufactured fixture.', ['The proxy altitude factor is not a validated natural-aspiration correction.']));
  const equilibrium = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: uiucApc10x6, altitudeM: 0, trueAirspeedMs: 0, throttle: .1 });
  records.push(compare('G', 'Known static torque equilibrium residual', equilibrium.root?.torqueResidualNm ?? Number.NaN, 0, 'manufactured-coupled-analytical', 'Equilibrium contract is Q_engine,prop − Q_propeller = 0 using bounded UIUC propeller coefficients.', ['UIUC measurements and manufactured engine fixture are not a combined physical aircraft test.'], 1e-4));
  records.push(compare('H', 'Unsupported altitude rejection', evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 2500 }).contract.status === 'invalid' ? 1 : 0, 1, 'contract-verification', 'Altitude beyond the declared engine/map bound is rejected rather than extrapolated.'));
  const missing = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: uiucApc10x6, altitudeM: 0, trueAirspeedMs: 0, throttle: .5 });
  records.push(compare('I', 'Missing equilibrium detection', missing.status === 'no-admissible-root' ? 1 : 0, 1, 'contract-verification', 'No torque root in the connected supported RPM interval is reported as no-admissible-root.'));
  const multiple = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: multiRootPropeller(), altitudeM: 0, trueAirspeedMs: 0, throttle: .05 });
  records.push(compare('J', 'Multiple equilibrium detection', multiple.roots.length, 3, 'manufactured-verification', 'Alternating manufactured propeller load curve produces three bounded sign-change roots; solver does not choose one silently.'));
  const mass = calculatePistonPropulsionMassAccounting(m94VerificationEngine, 10, [2, 0, 0], 1, [0, 0, 0]);
  records.push(compare('K', 'Fuel and engine mass accounting', mass.ownedMassKg, 16, 'contract-verification', 'Engine mass + fuel-system mass + fuel mass are included once; legacy-included flag is covered by unit tests.'));
  const electric = runM92Benchmarks().find((record) => record.id === 'I');
  records.push(compare('L', 'Existing electric propulsion regression', electric?.actual ?? Number.NaN, electric?.expected ?? Number.NaN, 'm9.2-regression', 'Reuses the existing M9.2 integrated terminal-power conservation benchmark to guard the preserved electric path.'));
  return records;
}

export function summarizeM94Benchmarks(records = runM94Benchmarks()) { return { total: records.length, passed: records.filter((record) => record.passed).length, maxAbsoluteError: Math.max(...records.map((record) => record.absoluteError)), maxRelativeError: Math.max(...records.map((record) => record.relativeError)), records }; }
