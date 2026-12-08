import { describe, expect, it } from 'vitest';
import type { StructuralLoadCase } from '../domain/structuralLoads';
import { defaultDesign } from '../domain/types';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModels } from './structuralDefaults';
import { calculateStructuralMass } from './structuralMass';
import { createPreliminaryStructuralLoadCase } from './structuralLoadCases';

function baseCase(): StructuralLoadCase {
  const models = createDefaultStructuralModels(defaultDesign);
  const branch = (branchId: 'port' | 'starboard') => ({ branchId, structuralModelId: models[branchId].id, sourceLoads: [], intervalLoads: [], stationLoads: models[branchId].stations.map((station) => ({ branchId, stationId: station.id, spanPositionM: station.spanPositionM, applicationPositionM: [0, branchId === 'port' ? -station.spanPositionM : station.spanPositionM, 0] as [number, number, number], frame: { chordAxisGlobal: [1, 0, 0] as [number, number, number], geometricSpanAxisGlobal: [0, 1, 0] as [number, number, number], branchSpanAxisGlobal: [0, branchId === 'port' ? -1 : 1, 0] as [number, number, number], normalAxisGlobal: [0, 0, 1] as [number, number, number], handedness: 'right-handed-geometric-frame' as const }, forceN: [0, 0, 0] as [number, number, number], equivalentCoupleNm: [0, 0, 0] as [number, number, number], momentNmAboutReference: [0, 0, 0] as [number, number, number], localForceN: { chordwise: 0, spanwise: 0, normal: 0 }, localMomentNm: { chordwise: 0, spanwise: 0, normal: 0 }, sourceContributionCount: 0 })) });
  return { modelVersion: 1, loadCaseId: 'test-aero', sourceResultId: 'test-source', loadSelection: 'inviscid-only', status: 'valid', sourceGeometryRevision: defaultDesign.revision, sourceMeshRevision: 1, structuralRevision: 1, conditions: { densityKgM3: 1.225, freestreamVelocityMps: [50, 0, 0] }, referencePointM: [0, 0, 0], sourceProvenance: { aerodynamicModel: 'test', aerodynamicModelVersion: 1, profileDragProvenance: [] }, branches: { port: branch('port'), starboard: branch('starboard') }, diagnostics: { source: { forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0] }, target: { forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0] }, residualForceN: [0, 0, 0], residualMomentNm: [0, 0, 0], forceResidualNormN: 0, momentResidualNormNm: 0, forceScaleN: 1, momentScaleNm: 1, normalizedForceResidual: 0, normalizedMomentResidual: 0, sourceContributionCount: 0, transferredContributionCount: 0, unmappedContributionCount: 0, rejectedContributionCount: 0, unsupportedCoverage: false, mappingValid: true, port: { forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0] }, starboard: { forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0] } }, warnings: [], limitations: [], assumptions: [] };
}

describe('M8.7 preliminary load cases', () => {
  it('conserves distributed self-weight and applies the declared gravity sign', () => {
    const models = createDefaultStructuralModels(defaultDesign); const mass = calculateStructuralMass({ design: structuredClone(defaultDesign), structuralModels: models, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1 });
    const result = createPreliminaryStructuralLoadCase(baseCase(), { modelVersion: 1, kind: 'self-weight', gravityVectorMps2: [0, 0, -9.80665], includeStructuralMass: true }, mass, defaultDesign, models);
    expect(result.status).toBe('valid');
    expect(result.diagnostics.mappingValid).toBe(true);
    expect(result.diagnostics.target.forceN[2]).toBeCloseTo(-mass.totalMassKg * 9.80665, 8);
    expect(result.loadContributions?.every((item) => item.sourceKind === 'structural-gravity')).toBe(true);
  });

  it('keeps inertia distinct from gravity and rejects an invalid mass result', () => {
    const models = createDefaultStructuralModels(defaultDesign); const invalidMass = calculateStructuralMass({ design: structuredClone(defaultDesign), structuralModels: models, structuralMaterials: [{ ...DEFAULT_STRUCTURAL_MATERIAL, densityKgM3: -1 }], structuralRevision: 1, materialRevision: 1 });
    const result = createPreliminaryStructuralLoadCase(baseCase(), { modelVersion: 1, kind: 'inertial', inertialAccelerationMps2: [2, 0, 0], includeStructuralMass: true }, invalidMass, defaultDesign, models);
    expect(result.status).toBe('invalid');
    expect(result.diagnostics.target.forceN).toEqual([0, 0, 0]);
  });
});
