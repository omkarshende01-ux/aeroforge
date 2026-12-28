import { componentIntrinsicInertia, evaluateAircraftCgEnvelope, evaluateAircraftMass, legacyAircraftMassSnapshot, propulsionLedgerMassComponents } from '../engineering/aircraftMass';
import { calculatePistonPropulsionMassAccounting } from '../engineering/pistonPropulsion';
import { defaultDesign } from '../domain/types';
import { m95Component, m95Model, m95Provenance, m95Request } from './m9_5MassFixtures';
import { m94VerificationEngine } from './m9_4PistonFixtures';
import { runM92Benchmarks } from './m9_2Benchmarks';

export type M95BenchmarkRecord = { id: string; name: string; actual: number; expected: number; unit: string; absoluteError: number; relativeError?: number; absoluteTolerance: number; relativeTolerance: number; passed: boolean; reference: string; classification: 'manufactured-analytical' | 'contract-verification' | 'regression' };
export function runM95Benchmarks(): M95BenchmarkRecord[] {
  const records: M95BenchmarkRecord[] = [];
  const add = (id: string, name: string, actual: number, expected: number, unit: string, reference: string, classification: M95BenchmarkRecord['classification'] = 'manufactured-analytical') => {
    const absoluteError = Math.abs(actual - expected); const absoluteTolerance = 1e-9; const relativeTolerance = 1e-10;
    records.push({ id, name, actual, expected, unit, absoluteError, relativeError: expected === 0 ? undefined : absoluteError / Math.abs(expected), absoluteTolerance, relativeTolerance, passed: Number.isFinite(actual) && absoluteError <= Math.max(absoluteTolerance, Math.abs(expected) * relativeTolerance), reference, classification });
  };
  const request = m95Request(); const r = evaluateAircraftMass(request);
  add('A', 'Total mass, two point masses', r.totalMassKg ?? NaN, 8, 'kg', '2 + 6 = 8 kg.');
  add('B', 'Longitudinal CG', r.centerOfGravityM?.[0] ?? NaN, 3, 'm', '(2×0 + 6×4)/8 = 3 m.');
  add('C', 'Lateral first moment', r.firstMomentKgM?.[1] ?? NaN, 12, 'kg m', '2×0 + 6×2 = 12 kg m.');
  add('D', 'CG inertia Iyy', r.inertiaAtCgKgM2?.yy ?? NaN, 24, 'kg m²', '2×(0−3)² + 6×(4−3)² = 24.');
  add('E', 'Signed CG tensor Ixy', r.inertiaAtCgKgM2?.xy ?? NaN, -12, 'kg m²', '−[2×(−3)×(−1.5) + 6×1×0.5] = −12.');
  add('F', 'Reference-origin Izz', r.inertiaAtReferenceKgM2?.zz ?? NaN, 120, 'kg m²', '2×0 + 6×(4²+2²) = 120.');
  add('G', 'Uniform box Ixx', componentIntrinsicInertia(12, { kind: 'uniform-box', dimensionsM: [2, 4, 6] })?.xx ?? NaN, 52, 'kg m²', '12×(4²+6²)/12 = 52.');
  add('H', 'Uniform solid sphere Ixx', componentIntrinsicInertia(10, { kind: 'uniform-sphere', radiusM: 2 })?.xx ?? NaN, 16, 'kg m²', '(2/5)×10×2² = 16.');
  add('I', 'Uniform cylinder transverse Iyy', componentIntrinsicInertia(12, { kind: 'uniform-cylinder-x', radiusM: 2, lengthM: 6 })?.yy ?? NaN, 48, 'kg m²', '12×(3×2²+6²)/12 = 48.');
  const loaded = m95Model(); loaded.nodes.push({ ...m95Component('fuel', 4, [6, 0, 0]), category: 'fuel', loadingBoundsKg: { minimum: 1, maximum: 4 } });
  const full = evaluateAircraftMass({ ...m95Request(loaded), authoritativeMassKg: 12 });
  add('J', 'Fuel-loaded CG', full.centerOfGravityM?.[0] ?? NaN, 4, 'm', '(24+4×6)/(8+4) = 4 m; fixed fuel CG.');
  add('K', 'Empty includes unusable fuel only', full.emptyMassKg ?? NaN, 9, 'kg', '8 kg installed + 1 kg unusable fuel.');
  const envelope = evaluateAircraftCgEnvelope({ ...m95Request(loaded), authoritativeMassKg: 12 }, [{ id: 'full', name: 'Full', componentMassKg: {} }, { id: 'minimum', name: 'Unusable only', componentMassKg: { fuel: 1 } }]);
  add('L', 'Forward sampled CG', envelope.forwardXM ?? NaN, 10 / 3, 'm', '(24+1×6)/(8+1) = 10/3 m.');
  add('M', 'Aft sampled CG', envelope.aftXM ?? NaN, 4, 'm', 'Full fuel case gives 4 m.');
  const invalid = m95Model(); invalid.nodes.push(m95Component('negative', -1, [0, 0, 0]));
  add('N', 'Negative mass rejection', evaluateAircraftMass(m95Request(invalid)).status === 'invalid' ? 1 : 0, 1, 'boolean', 'Negative mass blocks dependent outputs.', 'contract-verification');
  const unsupported = m95Model(); const node = unsupported.nodes[1]; if (node.kind === 'component') node.inertia = { kind: 'supplied-tensor', frame: 'local-untransformed', tensorKgM2: { xx: 1, yy: 1, zz: 1, xy: 0, xz: 0, yz: 0 } };
  add('O', 'Unsupported tensor frame', evaluateAircraftMass(m95Request(unsupported)).inertiaState === 'unsupported' ? 1 : 0, 1, 'boolean', 'Local tensor cannot be treated as body-aligned without a transform.', 'contract-verification');
  add('P', 'Stale model guard', evaluateAircraftMass({ ...request, currentModelRevision: 2 }).status === 'stale' ? 1 : 0, 1, 'boolean', 'Requested/current revisions must agree.', 'contract-verification');
  const ledger = calculatePistonPropulsionMassAccounting(m94VerificationEngine, 10, [2, 0, 0]);
  add('Q', 'M9.4 ledger adapter conservation', propulsionLedgerMassComponents(ledger, 'aircraft').reduce((sum, c) => sum + c.massKg, 0), 15, 'kg', '5 kg manufactured engine + 10 kg entered fuel = 15 kg.', 'regression');
  add('R', 'Existing electric regression', runM92Benchmarks().filter((c) => c.passed).length, 10, 'cases', 'Existing M9.2 electric independent cases A–J remain passing.', 'regression');
  const legacy = legacyAircraftMassSnapshot(defaultDesign, 'battery');
  add('S', 'Legacy mass snapshot conservation', evaluateAircraftMass({ ...m95Request(legacy), currentDesignRevision: defaultDesign.revision, authoritativeMassKg: 1200 }).totalMassKg ?? NaN, 1200, 'kg', '600 + 180 + 250 + 170 = 1200; input aircraft unchanged.', 'regression');
  const split = m95Model(); split.nodes = [split.nodes[0], m95Component('a', 2, [0, 0, 0]), m95Component('b1', 3, [4, 2, 0]), m95Component('b2', 3, [4, 2, 0])];
  add('T', 'Mass partition invariance', evaluateAircraftMass(m95Request(split)).inertiaAtCgKgM2?.zz ?? NaN, 30, 'kg m²', 'Splitting a co-located 6 kg point into two 3 kg points preserves inertia; no iterative convergence is applicable.');
  const bounded = evaluateAircraftMass({ ...request, cgLimits: { provenance: m95Provenance, points: [{ massKg: 6, forwardXM: 1, aftXM: 2 }, { massKg: 10, forwardXM: 2, aftXM: 4 }] } });
  add('U', 'CG bound interpolation at exact aft limit', bounded.cgState === 'within-limits' ? 1 : 0, 1, 'boolean', 'At mass 8 kg, interpolated aft bound is 3 m = fixture CG; endpoint is inclusive.', 'contract-verification');
  return records;
}

export function summarizeM95Benchmarks() {
  const records = runM95Benchmarks();
  return { milestone: 'M9.5', modelVersion: '1.0.0', total: records.length, passed: records.filter((r) => r.passed).length, maxAbsoluteError: Math.max(...records.map((r) => r.absoluteError)), maxNonzeroRelativeError: Math.max(...records.map((r) => r.relativeError ?? 0)), fixture: m95Request(), records, limitations: ['Numerical manufactured analytical verification only, not physical aircraft validation.', 'No new manufacturer masses or empirical correlations are invented.', 'Closed-form mass moments and parallel-axis sums need no iterative solver convergence.', 'CG extrema cover supplied cases only; mission/sizing integration remains M9.6.'] };
}

export function m95BenchmarkCsv(): string {
  return 'id,name,actual,expected,unit,absoluteError,passed,classification\n' + runM95Benchmarks().map((r) => [r.id, JSON.stringify(r.name), r.actual, r.expected, JSON.stringify(r.unit), r.absoluteError, r.passed, r.classification].join(',')).join('\n') + '\n';
}

export function m95BenchmarkSvg(): string {
  // Coordinates are generated directly from the same independently benchmarked fuel loading cases J–M.
  const model = m95Model(); model.nodes.push({ ...m95Component('fuel', 4, [6, 0, 0]), category: 'fuel', loadingBoundsKg: { minimum: 1, maximum: 4 } });
  const rows = [1, 2, 3, 4].map((fuel) => evaluateAircraftMass({ ...m95Request(model), authoritativeMassKg: 8 + fuel, loadingCase: { id: `fuel-${fuel}`, name: `${fuel} kg fuel`, componentMassKg: { fuel } } }));
  const dots = rows.map((r, i) => `<circle cx="${60 + (r.centerOfGravityM![0] - 3) * 440}" cy="${220 - (r.totalMassKg! - 8) * 40}" r="5"/><text x="${68 + (r.centerOfGravityM![0] - 3) * 440}" y="${215 - (r.totalMassKg! - 8) * 40}">${i + 1} kg fuel</text>`).join('');
  const ticks = [8, 9, 10, 11, 12].map((m) => `<text x="32" y="${224 - (m - 8) * 40}">${m}</text>`).join('') + [3, 3.25, 3.5, 3.75, 4].map((x) => `<text x="${50 + (x - 3) * 440}" y="236">${x}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 600 300"><rect width="600" height="300" fill="#101720"/><g font-family="Arial" font-size="12" fill="#b8ccd9"><text x="30" y="25">M9.5 manufactured fuel-loading mass / CG verification</text><path d="M60 45V220H540" fill="none" stroke="#7894a5"/>${ticks}<text x="200" y="260">CG x aft (m)</text><text x="5" y="48">kg</text><text x="30" y="285">Fixed fuel CG; explicit point masses. No aircraft limits inferred.</text><g fill="#efac64">${dots}</g></g></svg>\n`;
}
