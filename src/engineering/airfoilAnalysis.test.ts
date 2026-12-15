import { describe, expect, it } from 'vitest';
import { emptyAirfoilLibrary, type AerodynamicPolarDataset } from '../domain/airfoilData';
import { analyzeAirfoilGeometry, buildPolarPlotData, exportAirfoilAnalysisCsv, summarizePolarDataset } from './airfoilAnalysis';

const polar = (points: AerodynamicPolarDataset['points']): AerodynamicPolarDataset => ({ modelVersion: 1, id: 'p', airfoilId: 'NACA 0012', displayName: 'fixture', reynoldsNumber: 1e6, machNumber: 0.1, momentReference: { axis: 'airfoil-quarter-chord', chordFraction: 0.25, signConvention: 'positive-nose-up' }, generationMethod: 'csv-import', provenance: { sourceKind: 'user-supplied', sourceName: 'independent fixture' }, rawSource: 'fixture', points });

describe('M6.3 airfoil analysis helpers', () => {
  it('computes thickness and camber from generated coordinates', () => {
    const metrics = analyzeAirfoilGeometry('NACA 2412', emptyAirfoilLibrary(), 48); expect(metrics.maximumThickness).toBeGreaterThan(0.1); expect(metrics.maximumThicknessLocation).toBeGreaterThan(0.2); expect(metrics.maximumCamber).toBeGreaterThan(0.015); expect(metrics.meanCamberLine).toHaveLength(49); expect(metrics.chordLine).toEqual([[0, 0], [1, 0]]);
  });
  it('summarizes sampled extrema, zero lift and slope', () => {
    const summary = summarizePolarDataset(polar([{ angleOfAttackDeg: -4, liftCoefficient: -0.4, dragCoefficient: 0.04 }, { angleOfAttackDeg: 0, liftCoefficient: 0, dragCoefficient: 0.02 }, { angleOfAttackDeg: 4, liftCoefficient: 0.4, dragCoefficient: 0.04 }])); expect(summary.maximumObservedLift?.value).toBe(0.4); expect(summary.minimumSampledDrag?.value).toBe(0.02); expect(summary.maximumSampledLiftToDrag?.value).toBe(10); expect(summary.zeroLiftAngleDeg).toBe(0); expect(summary.liftCurveSlopePerRad).toBeCloseTo(5.73, 2);
  });
  it('keeps unsupported plot gaps discontinuous and exports traceable CSV', () => {
    const dataset = polar([{ angleOfAttackDeg: -2, liftCoefficient: -0.2, dragCoefficient: 0.03 }, { angleOfAttackDeg: 0, liftCoefficient: undefined, dragCoefficient: undefined, converged: false }, { angleOfAttackDeg: 2, liftCoefficient: 0.2, dragCoefficient: 0.03 }]); const plot = buildPolarPlotData(dataset, 'cl'); expect(plot.segments).toHaveLength(2); expect(plot.gaps[0].reason).toContain('non-converged'); const csv = exportAirfoilAnalysisCsv([dataset]); expect(csv).toContain('dataset_id'); expect(csv).toContain('independent fixture'); expect(csv).toContain('non-converged');
  });
});
