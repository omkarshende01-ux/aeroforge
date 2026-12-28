import { sizeIntegratedPropulsion } from '../engineering/propulsionSizing';
import { evaluatePistonEngine } from '../engineering/pistonPropulsion';
import { m96Request } from './m9_6Fixtures';
import { rotax912iSReference } from './m9_4PistonFixtures';
import { runM91Benchmarks } from './m9_1Benchmarks';
import { runM92Benchmarks } from './m9_2Benchmarks';
import { runM93Benchmarks } from './m9_3Benchmarks';
import { runM94Benchmarks } from './m9_4Benchmarks';
import { runM95Benchmarks } from './m9_5Benchmarks';

export type M96BenchmarkRecord = { id: string; name: string; actual: number; expected: number; unit: string; absoluteError: number; relativeError?: number; tolerance: number; passed: boolean; classification: 'manufactured-analytical' | 'contract-verification' | 'manufacturer-source-recovery' | 'regression'; reference: string };
export function runM96Benchmarks(): M96BenchmarkRecord[] {
  const records: M96BenchmarkRecord[] = [];
  const add = (id: string, name: string, actual: number, expected: number, unit: string, reference: string, classification: M96BenchmarkRecord['classification'] = 'manufactured-analytical', absoluteTolerance = 1e-6, relativeTolerance = 1e-7) => {
    const absoluteError = Math.abs(actual - expected); const tolerance = Math.max(absoluteTolerance, Math.abs(expected) * relativeTolerance);
    records.push({ id, name, actual, expected, unit, absoluteError, relativeError: expected === 0 ? undefined : absoluteError / Math.abs(expected), tolerance, passed: Number.isFinite(actual) && absoluteError <= tolerance, classification, reference });
  };
  const electric = sizeIntegratedPropulsion(m96Request()); const e = electric.candidates[0];
  // Independently solve .001 omega² + omega − 1000 = 0; Kt=Ke=R=1, ideal 1000 V bus.
  const omega = (Math.sqrt(5) - 1) / .002; const current = 1000 - omega;
  add('A', 'Electric coupled RPM', e.points[0].budgetSample!.rpm, omega * 60 / (2 * Math.PI), 'rpm', 'Positive analytical root of .001 omega² + omega − 1000 = 0.');
  add('B', 'Electric shaft energy, 10 seconds', e.shaftEnergyJ!, current * omega * 10, 'J', 'Eshaft = (1000−omega) omega × 10 s.');
  add('C', 'Electric source energy, 10 seconds', e.sourceEnergyJ!, 1000 * current * 10, 'J', 'Estored = V I × 10 s; no nominal-voltage energy substituted for usable capacity.');
  add('D', 'Electric resistive loss energy', e.lossEnergyJ!, current ** 2 * 10, 'J', 'I² R × 10 s with R=1 ohm.');
  add('E', 'Electric charge required', e.requiredChargeAh!, current * 10 / 3600, 'Ah', 'Coulomb budget I t / 3600.');
  add('F', 'Electric reserve applied once', e.availableChargeAh!, 4, 'Ah', '5 Ah × (initial SOC 1 − max(cell floor .2, requested reserve .2)) = 4 Ah.');
  add('G', 'Full-chain electrical energy conservation', e.energyResidualJ!, 0, 'J', 'Estored − Eshaft − Eloss = 0.', 'manufactured-analytical', .01);
  add('H', 'Electric installed mass', e.startMass!.totalMassKg!, 19.1, 'kg', '2 frame +5 motor +1 controller +10 battery +.1 propeller +1 payload.');
  add('I', 'Electric loaded CG', e.startMass!.centerOfGravityM![0], 28.1 / 19.1, 'm', 'Independent first moment 5×1 +10×2 +.1×1 +1×3 =28.1 kg m.');
  add('J', 'Electric CG inertia Iyy', e.startMass!.inertiaAtCgKgM2!.yy, 54.1 - 28.1 ** 2 / 19.1, 'kg m²', 'Independent second moment 54.1 minus M cg².');
  add('K', 'Battery SOC does not remove mass', e.endMass!.totalMassKg! - e.startMass!.totalMassKg!, 0, 'kg', 'Installed electrochemical battery mass is retained.');
  const piston = sizeIntegratedPropulsion(m96Request('piston')).candidates[0];
  const enginePower = .25 * 8000 * 2 * Math.PI / 60; const consumed = 250 * (enginePower / 1000) / 1000; const load = .05 + consumed / .8;
  add('L', 'Geared piston RPM', piston.points[0].budgetSample!.rpm, 4000, 'rpm', 'Qprop,available = .25 Nm × ratio 2 × eta .8 = .4 Nm; chosen k gives omega=4000 rpm.');
  add('M', 'Piston BSFC fuel for 1 hour', piston.requiredFuelKg!, consumed, 'kg', '250 g/kWh × (Pengine,W /1000) ×1 h /1000 g/kg; corrected SI conversion.');
  add('N', 'Piston fuel including unusable and reserve', piston.loadedFuelKg!, load, 'kg', 'Loaded = .05 kg unusable + consumed/(1−.2).');
  add('O', 'Gearbox loss', piston.points[0].budgetSample!.gearboxLossW, enginePower * .2, 'W', 'Pgearbox loss = (1−.8)×Pengine.');
  add('P', 'Piston mass conservation', piston.massResidualKg!, 0, 'kg', 'Mstart − Mend − consumed =0.');
  add('Q', 'Piston start CG', piston.startMass!.centerOfGravityM![0], (8.1 + 2 * load) / (8.1 + load), 'm', 'Base 8.1 kg at first moment 8.1 kg m, fuel at x=2 m.');
  add('R', 'Piston start inertia Iyy', piston.startMass!.inertiaAtCgKgM2!.yy, 14.1 + 4 * load - (8.1 + 2 * load) ** 2 / (8.1 + load), 'kg m²', 'Independent origin second moment 14.1 +4 mfuel minus M cg².');
  const selection = m96Request(); selection.points[0].durationS = 50;
  add('S', 'Finite battery candidate sizing', sizeIntegratedPropulsion(selection).selectedCandidateId === 'electric-2' ? 1 : 0, 1, 'boolean', 'Charge >4 Ah and <8 Ah: only the 2P candidate passes.', 'contract-verification');
  const invalid = m96Request(); invalid.reserveFraction = 1;
  add('T', 'Invalid reserve rejection', sizeIntegratedPropulsion(invalid).status === 'invalid' ? 1 : 0, 1, 'boolean', 'Reserve fraction must be less than one.', 'contract-verification');
  const unsupported = m96Request(); unsupported.points[0].demand = { kind: 'level-flight-or-climb', climbRateMs: 0 };
  add('U', 'Unsupported static aerodynamic demand', sizeIntegratedPropulsion(unsupported).status === 'unsupported' ? 1 : 0, 1, 'boolean', 'Static thrust requires an explicit input, never P/V at V=0.', 'contract-verification');
  const stale = m96Request(); stale.currentMassRevision = 2;
  add('V', 'Stale mass snapshot rejection', sizeIntegratedPropulsion(stale).status === 'stale' ? 1 : 0, 1, 'boolean', 'Source mass revisions must match.', 'contract-verification');
  const duplicate = m96Request(); duplicate.candidates[0].bindings.storage = 'drive';
  add('W', 'Mass-slot double-count protection', sizeIntegratedPropulsion(duplicate).candidates[0].status === 'invalid' ? 1 : 0, 1, 'boolean', 'The same leaf cannot own drive and storage masses.', 'contract-verification');
  const ref = evaluatePistonEngine({ engine: rotax912iSReference, engineRpm: 5800, throttle: 1, altitudeM: 0 });
  add('X', 'Rotax rating source recovery', ref.availableEngineShaftPowerW!, 73500, 'W', 'BRP-Powertrain 912 iS operator manual:73.5 kW at5800 rpm. Source recovery, not prediction validation.', 'manufacturer-source-recovery');
  add('Y', 'Rotax direct fuel-flow source recovery', ref.fuelFlowLPerH!, 26.1, 'L/h', 'Same manual direct published26.1 L/h at5800 rpm; not a BSFC interpolation or full system test.', 'manufacturer-source-recovery');
  add('Z', 'M9.1 regression', runM91Benchmarks().filter((r) => r.validity === 'valid').length, 8, 'cases', 'Existing foundation gates.', 'regression');
  add('AA', 'M9.2 regression', runM92Benchmarks().filter((r) => r.passed).length, 10, 'cases', 'Existing electric component gates.', 'regression');
  add('AB', 'M9.3 regression', runM93Benchmarks().filter((r) => r.passed).length, 10, 'cases', 'Existing map/coupled electrical gates.', 'regression');
  add('AC', 'M9.4 corrected-unit regression', runM94Benchmarks().filter((r) => r.passed).length, 12, 'cases', 'Piston cases with independently corrected BSFC units.', 'regression');
  add('AD', 'M9.5 regression', runM95Benchmarks().filter((r) => r.passed).length, 21, 'cases', 'Existing hierarchy/CG/inertia gates.', 'regression');
  return records;
}

export function summarizeM96Benchmarks() {
  const records = runM96Benchmarks();
  return { milestone: 'M9.6', total: records.length, passed: records.filter((r) => r.passed).length, maxAbsoluteError: Math.max(...records.map((r) => r.absoluteError)), maxNonzeroRelativeError: Math.max(...records.map((r) => r.relativeError ?? 0)), electricInputs: m96Request(), pistonInputs: m96Request('piston'), records, limitations: ['Manufactured analytical verification except explicitly labelled manufacturer source recovery.', 'Finite supplied-candidate/steady-point budgets, not complete mission simulation or independent M9.7 acceptance.', 'Manufacturer source recovery does not validate an engine/propeller/aircraft installation.'] };
}
export function m96BenchmarkCsv() { return 'id,name,actual,expected,unit,absoluteError,tolerance,passed,classification\n' + runM96Benchmarks().map((r) => [r.id, JSON.stringify(r.name), r.actual, r.expected, JSON.stringify(r.unit), r.absoluteError, r.tolerance, r.passed, r.classification].join(',')).join('\n') + '\n'; }
export function m96BenchmarkSvg() {
  const r = sizeIntegratedPropulsion(m96Request()).candidates[0];
  const values = [['Source', r.sourceEnergyJ!], ['Shaft', r.shaftEnergyJ!], ['Loss', r.lossEnergyJ!]] as const;
  const bars = values.map(([name, energy], i) => { const h = energy / r.sourceEnergyJ! * 160; return `<rect x="${80 + 150 * i}" y="${205 - h}" width="70" height="${h}" fill="${i === 2 ? '#efae6b' : '#6bcbd2'}"/><text x="${70 + 150 * i}" y="228">${name}: ${(energy / 1000).toFixed(3)} kJ</text>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="285" viewBox="0 0 600 285"><rect width="600" height="285" fill="#101720"/><g font-family="Arial" fill="#bfd0dc" font-size="11"><text x="25" y="25">M9.6 manufactured electrical energy budget — 10 seconds</text><path d="M55 40V205H565" fill="none" stroke="#667d8e"/><text x="5" y="208">0 kJ</text><text x="5" y="45">${(r.sourceEnergyJ! / 1000).toFixed(1)}</text>${bars}<text x="25" y="258">Source = shaft + losses; current budget = ${r.requiredChargeAh!.toFixed(6)} Ah</text><text x="25" y="278">Independent analytical fixture, not a measured powertrain.</text></g></svg>\n`;
}
