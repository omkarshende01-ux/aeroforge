import { describe, expect, it } from 'vitest';
import { emptyAirfoilLibrary, type AerodynamicPolarDataset } from '../domain/airfoilData';
import { calculateOperatingConditions, dynamicViscosityAir, evaluateAirfoilPolar, isPolarEvaluationStale } from './aerodynamicPolars';

const dataset = (id: string, re: number, mach: number, values: [number, number, number][], overrides: Partial<AerodynamicPolarDataset> = {}): AerodynamicPolarDataset => ({ modelVersion: 1, id, airfoilId: 'TEST', displayName: id, reynoldsNumber: re, machNumber: mach, momentReference: { axis: 'airfoil-quarter-chord', chordFraction: 0.25, signConvention: 'positive-nose-up' }, generationMethod: 'csv-import', provenance: { sourceKind: 'user-supplied', sourceName: 'fixture' }, rawSource: 'fixture', points: values.map(([alpha, cl, cd]) => ({ angleOfAttackDeg: alpha, liftCoefficient: cl, dragCoefficient: cd, pitchingMomentCoefficient: -0.1 })), ...overrides });
const library = (datasets: AerodynamicPolarDataset[]) => ({ ...emptyAirfoilLibrary(), polarDatasets: datasets });

describe('aerodynamic polar interpolation', () => {
  it('evaluates imported polar points when Array.prototype.at is unavailable', () => {
    const arrayAt = Array.prototype.at;
    let result;
    Object.defineProperty(Array.prototype, 'at', { configurable: true, value: undefined });
    try { result = evaluateAirfoilPolar(library([dataset('compat', 1e6, 0.1, [[-2, -0.2, 0.03], [2, 0.6, 0.05]])]), { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 1e6, machNumber: 0.1 }); }
    finally { Object.defineProperty(Array.prototype, 'at', { configurable: true, value: arrayAt }); }
    expect(result?.CL).toBeCloseTo(0.2);
  });

  it('recovers exact and alpha-interpolated values', () => {
    const result = evaluateAirfoilPolar(library([dataset('p', 1e6, 0.1, [[-2, -0.2, 0.03], [2, 0.6, 0.05]])]), { airfoilId: 'TEST', angleOfAttackDeg: 2, reynoldsNumber: 1e6, machNumber: 0.1 });
    expect(result.status).toBe('exact-match'); expect(result.CL).toBe(0.6);
    const interpolated = evaluateAirfoilPolar(library([dataset('p', 1e6, 0.1, [[-2, -0.2, 0.03], [2, 0.6, 0.05]])]), { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 1e6, machNumber: 0.1 });
    expect(interpolated.CL).toBeCloseTo(0.2); expect(interpolated.interpolationMethods).toContain('alpha-linear');
  });
  it('uses logarithmic Reynolds and linear Mach interpolation', () => {
    const values = [[0, 1, 0.02], [10, 2, 0.04]] as [number, number, number][];
    const result = evaluateAirfoilPolar(library([dataset('r1', 1e6, 0.1, values), dataset('r2', 4e6, 0.1, values.map(([a, cl, cd]) => [a, cl + 2, cd + 0.02] as [number, number, number])), dataset('r3', 1e6, 0.3, values.map(([a, cl, cd]) => [a, cl + 1, cd + 0.01] as [number, number, number])), dataset('r4', 4e6, 0.3, values.map(([a, cl, cd]) => [a, cl + 3, cd + 0.03] as [number, number, number]))]), { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 2e6, machNumber: 0.2 });
    expect(result.CL).toBeCloseTo(2.5); expect(result.interpolationMethods).toContain('bilinear-log-reynolds-linear-mach');
  });
  it('rejects gaps, invalid queries and missing operating metadata', () => {
    const gap = dataset('gap', 1e6, 0.1, [[-2, 0, 0.02], [0, 0.2, 0.03], [2, 0.4, 0.04]]); gap.points[1] = { ...gap.points[1], converged: false };
    const result = evaluateAirfoilPolar(library([gap, dataset('unknown', 2e6, undefined as never, [[-2, 0, 0.02], [2, 0.4, 0.04]])]), { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 1e6, machNumber: 0.1 });
    expect(result.status).toBe('unsupported'); expect(result.warnings.some((item) => item.code === 'non-converged-point')).toBe(true); expect(result.warnings.some((item) => item.code === 'missing-operating-condition')).toBe(true);
    expect(evaluateAirfoilPolar(library([]), { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 0, machNumber: 0 }).status).toBe('invalid');
  });
  it('preserves provenance and reports incompatible conventions', () => {
    const a = dataset('a', 1e6, 0.1, [[0, 1, 0.03]]); const b = dataset('b', 2e6, 0.1, [[0, 2, 0.04]], { momentReference: { axis: 'unknown', signConvention: 'unknown' } });
    const result = evaluateAirfoilPolar(library([a, b]), { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 1e6, machNumber: 0.1 });
    expect(result.warnings.some((item) => item.code === 'incompatible-dataset-conditions')).toBe(true); expect(result.provenance[0].sourceName).toBe('fixture');
  });
  it('calculates atmospheric operating conditions', () => {
    expect(dynamicViscosityAir(288.15)).toBeCloseTo(1.789e-5, 7);
    const result = calculateOperatingConditions(0, 50, 1); expect(result.machNumber).toBeCloseTo(50 / 340.294, 4); expect(result.reynoldsNumber).toBeGreaterThan(3e6); expect(result.dynamicPressurePa).toBeCloseTo(1531.25, 0); expect(result.viscosityModel).toBe('sutherland-air');
  });
  it('marks results stale when library revision or query changes', () => {
    const lib = library([dataset('p', 1e6, 0.1, [[0, 1, 0.03]])]); const query = { airfoilId: 'TEST', angleOfAttackDeg: 0, reynoldsNumber: 1e6, machNumber: 0.1 }; const result = evaluateAirfoilPolar(lib, query); expect(isPolarEvaluationStale(result, lib, query)).toBe(false); expect(isPolarEvaluationStale(result, { ...lib, revision: 1 }, query)).toBe(true);
  });
});
