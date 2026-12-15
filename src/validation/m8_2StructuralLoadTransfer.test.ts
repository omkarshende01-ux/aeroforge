import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel, StructuralStation } from '../domain/structures';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../engineering/analysisGeometry';
import { calculateWingReferenceProperties } from '../engineering/wingGeometry';
import { analyzeVlm } from '../engineering/vlmAnalysis';
import { freestreamVelocityAircraftAxes } from '../engineering/vortexElements';
import { transferAerodynamicLoadsToStructure } from '../engineering/structuralLoadTransfer';

const material: IsotropicStructuralMaterial = { modelVersion: 1, id: 'benchmark-al', name: 'M8.2 benchmark aluminum', classification: 'metal', densityKgM3: 2700, youngsModulusPa: 70e9, poissonRatio: 0.3, provenance: { kind: 'illustrative', sourceName: 'M8.2 benchmark fixture' }, validityStatus: 'illustrative', assumptions: [], warnings: [] };
function station(id: string, spanPositionM: number): StructuralStation { return { id, spanPositionM, frontSparChordFraction: 0.12, rearSparChordFraction: 0.7, sparWebThicknessM: 0.004, upperSkinThicknessM: 0.003, lowerSkinThicknessM: 0.004, upperSparCapAreaM2: 0.0008, lowerSparCapAreaM2: 0.001, frontSparWebMaterialId: 'benchmark-al', rearSparWebMaterialId: 'benchmark-al', upperSkinMaterialId: 'benchmark-al', lowerSkinMaterialId: 'benchmark-al', upperSparCapMaterialId: 'benchmark-al', lowerSparCapMaterialId: 'benchmark-al', stringers: [] }; }
function model(side: 'port' | 'starboard'): StructuralGeometryModel { return { modelVersion: 1, id: `benchmark-${side}`, parentSurfaceId: 'wing', parentGeometryModelVersion: 2, parentGeometryRevision: defaultDesign.revision, spanSide: side, rootSpanPositionM: 0, tipSpanPositionM: 6, localCoordinateFrame: { chordAxis: 'parent-local-chord', spanAxis: 'parent-span', normalAxis: 'parent-local-normal' }, referenceAxis: { kind: 'chord-fraction', chordFraction: 0.25 }, stations: [station(`${side}-root`, 0), station(`${side}-mid`, 3), station(`${side}-tip`, 6)] }; }

function run(count: number, alphaDeg: number, betaDeg: number) {
  const wing = calculateWingReferenceProperties(defaultDesign.wing);
  const mesh = generateAnalysisMesh(defaultDesign, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: count, spanwisePanelsPerSection: count });
  const aerodynamicResult = analyzeVlm(mesh, defaultDesign, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, alphaDeg * Math.PI / 180, betaDeg * Math.PI / 180)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] });
  const loadCase = transferAerodynamicLoadsToStructure({ loadCaseId: `m8.2-${mesh.panels.length}-${alphaDeg}-${betaDeg}`, sourceResultId: `vlm-${mesh.panels.length}-${alphaDeg}-${betaDeg}`, aerodynamicResult, aerodynamicMesh: mesh, design: defaultDesign, structuralModels: { port: model('port'), starboard: model('starboard') }, structuralMaterials: [material], structuralRevision: 1, loadSelection: 'inviscid-only' });
  return { panels: mesh.panels.length, alphaDeg, betaDeg, status: aerodynamicResult.status, coefficients: aerodynamicResult.coefficients, transferStatus: loadCase.status, transferDiagnostics: { sourceWrench: loadCase.diagnostics.source, targetWrench: loadCase.diagnostics.target, forceResidualN: loadCase.diagnostics.forceResidualNormN, momentResidualNm: loadCase.diagnostics.momentResidualNormNm, normalizedForceResidual: loadCase.diagnostics.normalizedForceResidual, normalizedMomentResidual: loadCase.diagnostics.normalizedMomentResidual, sourceContributionCount: loadCase.diagnostics.sourceContributionCount, transferredContributionCount: loadCase.diagnostics.transferredContributionCount, unmappedContributionCount: loadCase.diagnostics.unmappedContributionCount, rejectedContributionCount: loadCase.diagnostics.rejectedContributionCount, portForceN: loadCase.diagnostics.port.forceN, starboardForceN: loadCase.diagnostics.starboard.forceN }, timingMs: aerodynamicResult.timingMs };
}

describe('M8.2 actual VLM-to-structure benchmark', () => {
  it('reproduces the M7 128/512 inviscid regressions and conserves transferred wrenches', () => {
    const coarse = run(4, 4, 0); const fine = run(8, 4, 0);
    expect(coarse.panels).toBe(128); expect(fine.panels).toBe(512);
    expect(['success', 'warning']).toContain(coarse.status); expect(['success', 'warning']).toContain(fine.status);
    expect(coarse.coefficients?.CL).toBeCloseTo(0.454621, 5); expect(coarse.coefficients?.CDi).toBeCloseTo(0.00761401, 7);
    expect(fine.coefficients?.CL).toBeCloseTo(0.465109, 5); expect(fine.coefficients?.CDi).toBeCloseTo(0.00836239, 7);
    for (const result of [coarse, fine]) { expect(result.transferStatus).toBe('valid'); expect(result.transferDiagnostics.unmappedContributionCount).toBe(0); expect(result.transferDiagnostics.rejectedContributionCount).toBe(0); expect(result.transferDiagnostics.normalizedForceResidual).toBeLessThan(1e-12); expect(result.transferDiagnostics.normalizedMomentResidual).toBeLessThan(1e-12); }
  }, 30000);

  it('covers negative angle of attack and asymmetric sideslip loading with the same transfer contract', () => {
    const negative = run(4, -4, 0); const sideslip = run(4, 4, 3);
    expect(['success', 'warning']).toContain(negative.status); expect(['success', 'warning']).toContain(sideslip.status);
    expect(negative.transferStatus).toBe('valid'); expect(sideslip.transferStatus).toBe('valid');
    expect(negative.coefficients?.CL).toBeLessThan(0); expect(sideslip.coefficients?.CY).not.toBe(0);
    expect(sideslip.transferDiagnostics.portForceN).not.toEqual(sideslip.transferDiagnostics.starboardForceN);
  }, 30000);
});
