import { describe, expect, it } from 'vitest';
import { emptyAirfoilLibrary, type AerodynamicPolarDataset } from '../domain/airfoilData';
import { naca4PointAtChordFraction } from '../engineering/airfoil';
import { analyzeAirfoilGeometry, buildPolarPlotData, exportAirfoilAnalysisCsv, summarizePolarDataset } from '../engineering/airfoilAnalysis';
import { evaluateAirfoilPolar, calculateOperatingConditions, dynamicViscosityAir } from '../engineering/aerodynamicPolars';
import { standardAtmosphere } from '../engineering/atmosphere';
import { importAirfoilCoordinates, importPolarData } from '../engineering/airfoilData';
import { coordinateCsv } from './fixtures/m6_1AirfoilFixtures';
import nasaNaca0012 from './fixtures/m6_4_nasa_naca0012';

const provenance = { sourceKind: 'user-supplied' as const, sourceName: 'Independent M6.4 fixture' };
const polar = (id: string, re: number, mach: number, points: [number, number, number, number][]): AerodynamicPolarDataset => ({ modelVersion: 1, id, airfoilId: 'TEST', displayName: id, reynoldsNumber: re, machNumber: mach, generationMethod: 'csv-import', momentReference: { axis: 'airfoil-quarter-chord', chordFraction: 0.25, signConvention: 'positive-nose-up' }, provenance, rawSource: 'independent synthetic fixture', points: points.map(([alpha, cl, cd, cm]) => ({ angleOfAttackDeg: alpha, liftCoefficient: cl, dragCoefficient: cd, pitchingMomentCoefficient: cm })) });

describe('M6.4 independent airfoil verification', () => {
  it('checks NACA nominal parameters against independent analytical expectations', () => {
    const expected = [{ id: 'NACA 0012', t: 0.12, camber: 0, camberX: 0 }, { id: 'NACA 2412', t: 0.12, camber: 0.02, camberX: 0.4 }, { id: 'NACA 4415', t: 0.15, camber: 0.04, camberX: 0.4 }];
    expected.forEach(({ id, t, camber, camberX }) => { const result = analyzeAirfoilGeometry(id, emptyAirfoilLibrary(), 192); expect(result.maximumThickness).toBeCloseTo(t, 2); expect(result.maximumThicknessLocation).toBeCloseTo(0.30, 1); expect(result.maximumCamber).toBeCloseTo(camber, 2); if (camber) expect(result.maximumCamberLocation).toBeCloseTo(camberX, 1); else expect(result.maximumCamber).toBe(0); });
    const independentThickness = (x: number, t: number) => 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    expect(independentThickness(0.3, 0.12)).toBeCloseTo(0.0600, 3);
    expect(naca4PointAtChordFraction('NACA 0012', 0.3, 'upper')[1] - naca4PointAtChordFraction('NACA 0012', 0.3, 'lower')[1]).toBeCloseTo(2 * independentThickness(0.3, 0.12), 3);
  });

  it('checks imported normalization, surface ordering and resampling against direct linear interpolation', () => {
    const imported = importAirfoilCoordinates(coordinateCsv, { format: 'csv', airfoilId: 'M64-CSV', provenance }); expect(imported.value).toBeDefined(); const geometry = imported.value!; expect(geometry.upperSurface.points[0][0]).toBe(0); expect(geometry.upperSurface.points.at(-1)?.[0]).toBe(1); expect(geometry.lowerSurface.points[0][0]).toBe(0); const upper = geometry.upperSurface.points.find((point) => point[0] === 0.5)!; const lower = geometry.lowerSurface.points.find((point) => point[0] === 0.5)!; expect(upper[1]).toBeCloseTo(0.08, 8); expect(lower[1]).toBeCloseTo(-0.08, 8); expect(geometry.leadingEdge).toEqual([0, 0]);
  });

  it('verifies interpolation with independently defined affine solutions', () => {
    const values = (re: number, mach: number): [number, number, number, number][] => [0, 2, 4].map((alpha) => [alpha, 0.2 * alpha + Math.log(re / 1e6) + 2 * mach, 0.02 + 0.001 * alpha + 0.01 * mach, -0.1] as [number, number, number, number]); const library = { ...emptyAirfoilLibrary(), polarDatasets: [polar('r1m1', 1e6, 0.1, values(1e6, 0.1)), polar('r2m1', 4e6, 0.1, values(4e6, 0.1)), polar('r1m2', 1e6, 0.3, values(1e6, 0.3)), polar('r2m2', 4e6, 0.3, values(4e6, 0.3))] }; const query = { airfoilId: 'TEST', angleOfAttackDeg: 1, reynoldsNumber: 2e6, machNumber: 0.2 }; const result = evaluateAirfoilPolar(library, query); const expectedCl = 0.2 + Math.log(2) + 2 * 0.2; expect(result.CL).toBeCloseTo(expectedCl, 10); expect(result.CD).toBeCloseTo(0.02 + 0.001 + 0.002, 10); expect(result.status).toBe('interpolated'); expect(result.supportingDatasetIds).toHaveLength(4);
  });

  it('verifies atmosphere and viscosity independently at sea level and 5 km', () => {
    const constants = { t0: 288.15, p0: 101325, lapse: 0.0065, g: 9.80665, r: 287.05287 }; const altitude = 5000; const temperature = constants.t0 - constants.lapse * altitude; const pressure = constants.p0 * (temperature / constants.t0) ** (constants.g / (constants.r * constants.lapse)); const atmosphere = standardAtmosphere(altitude); expect(atmosphere.temperatureK).toBeCloseTo(temperature, 10); expect(atmosphere.pressurePa).toBeCloseTo(pressure, 6); expect(atmosphere.densityKgM3).toBeCloseTo(pressure / (constants.r * temperature), 10); expect(dynamicViscosityAir(288.15)).toBeCloseTo(1.789e-5, 7); const conditions = calculateOperatingConditions(0, 50, 1); expect(conditions.dynamicPressurePa).toBeCloseTo(0.5 * 1.225 * 50 ** 2, 0); expect(conditions.machNumber).toBeCloseTo(50 / Math.sqrt(1.4 * constants.r * constants.t0), 8); expect(conditions.reynoldsNumber).toBeCloseTo(1.225 * 50 / conditions.dynamicViscosityPaS, -3);
  });

  it('verifies sampled extrema, zero-lift, slope, gaps and CSV provenance independently', () => {
    const dataset = polar('summary', 1e6, 0.1, [[-4, -0.4, 0.04, -0.1], [0, 0, 0.02, -0.1], [4, 0.4, 0.04, -0.1]]); const summary = summarizePolarDataset(dataset); expect(summary.maximumObservedLift).toEqual({ value: 0.4, angleOfAttackDeg: 4 }); expect(summary.minimumSampledDrag).toEqual({ value: 0.02, angleOfAttackDeg: 0 }); expect(summary.maximumSampledLiftToDrag).toEqual({ value: 10, angleOfAttackDeg: 4 }); expect(summary.zeroLiftAngleDeg).toBe(0); expect(summary.liftCurveSlopePerRad).toBeCloseTo(0.8 / (8 * Math.PI / 180), 8); const withGap = { ...dataset, points: [{ ...dataset.points[0] }, { ...dataset.points[1], converged: false }, { ...dataset.points[2] }] }; expect(buildPolarPlotData(withGap, 'cl').segments).toHaveLength(2); const csv = exportAirfoilAnalysisCsv([withGap]); expect(csv).toContain('summary'); expect(csv).toContain('Independent M6.4 fixture'); expect(csv).toContain('non-converged');
  });

  it('preserves a published NASA reference and refuses missing Mach rather than inventing it', () => {
    const imported = importPolarData(nasaNaca0012, { format: 'csv', datasetId: 'NASA-NACA0012-1976', airfoilId: 'NACA 0012', provenance: { sourceKind: 'experimental', sourceName: 'NACA/NASA Technical Note 3361 table reproduced in NASA report 1976', sourceUrl: 'https://ntrs.nasa.gov/api/citations/19760003944/downloads/19760003944.pdf', citation: 'NACA 0012 aerodynamic characteristic table; Re=0.5e6 and 1.8e6 conditions' }, momentReference: { axis: 'airfoil-quarter-chord', chordFraction: 0.25, signConvention: 'positive-nose-up' } }); expect(imported.value).toHaveLength(1); expect(imported.value?.[0].reynoldsNumber).toBe(500000); expect(imported.value?.[0].machNumber).toBeUndefined(); expect(imported.value?.[0].points.map((point) => [point.angleOfAttackDeg, point.liftCoefficient, point.dragCoefficient, point.pitchingMomentCoefficient])).toEqual([
      [0, 0, 0.0065, 0], [2, 0.21, 0.009, 0.002], [6, 0.635, 0.01, 0.006], [8, 0.855, 0.012, 0.01], [10, 0.96, 0.014, 0.02], [12, 1.015, 0.045, -0.035], [12.7, 0.8, 0.1, -0.065],
    ]); expect(imported.messages).toContainEqual(expect.objectContaining({ severity: 'warning', code: 'missing-mach' })); const library = { ...emptyAirfoilLibrary(), polarDatasets: imported.value! }; const evaluation = evaluateAirfoilPolar(library, { airfoilId: 'NACA 0012', angleOfAttackDeg: 2, reynoldsNumber: 500000, machNumber: 0.05 }); expect(evaluation.status).toBe('unsupported'); expect(evaluation.warnings.some((warning) => warning.code === 'missing-operating-condition')).toBe(true); expect(evaluation.provenance).toHaveLength(0);
  });
});
