import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import { generateAnalysisMesh, DEFAULT_ANALYSIS_MESH_CONFIGURATION } from './analysisGeometry';
import type { AerodynamicMesh } from '../domain/analysisGeometry';
import type { IsotropicStructuralMaterial, StructuralGeometryModel, StructuralStation } from '../domain/structures';
import type { VlmBoundLoad, VlmResult } from '../domain/vlmAnalysis';
import type { AirfoilLibrary } from '../domain/airfoilData';
import type { StructuralLoadTransferRequest } from '../domain/structuralLoads';
import { transferAerodynamicLoadsToStructure, translateStructuralWrench } from './structuralLoadTransfer';

const material: IsotropicStructuralMaterial = { modelVersion: 1, id: 'al', name: 'M8.2 analytical aluminum', classification: 'metal', densityKgM3: 2700, youngsModulusPa: 70e9, poissonRatio: 0.3, provenance: { kind: 'illustrative', sourceName: 'M8.2 manufactured transfer fixture' }, validityStatus: 'illustrative', assumptions: [], warnings: [] };

function station(id: string, spanPositionM: number): StructuralStation {
  return { id, spanPositionM, frontSparChordFraction: 0.12, rearSparChordFraction: 0.7, sparWebThicknessM: 0.004, upperSkinThicknessM: 0.003, lowerSkinThicknessM: 0.004, upperSparCapAreaM2: 0.0008, lowerSparCapAreaM2: 0.001, frontSparWebMaterialId: 'al', rearSparWebMaterialId: 'al', upperSkinMaterialId: 'al', lowerSkinMaterialId: 'al', upperSparCapMaterialId: 'al', lowerSparCapMaterialId: 'al', stringers: [] };
}

function model(spanSide: 'port' | 'starboard', positions = [0, 2, 4, 6]): StructuralGeometryModel {
  return { modelVersion: 1, id: `${spanSide}-box`, parentSurfaceId: 'wing', parentGeometryModelVersion: 2, parentGeometryRevision: defaultDesign.revision, spanSide, rootSpanPositionM: 0, tipSpanPositionM: 6, localCoordinateFrame: { chordAxis: 'parent-local-chord', spanAxis: 'parent-span', normalAxis: 'parent-local-normal' }, referenceAxis: { kind: 'chord-fraction', chordFraction: 0.25 }, stations: positions.map((position, index) => station(`${spanSide}-${index}`, position)) };
}

function bound(edgeId: string, positionM: [number, number, number], forceN: [number, number, number], momentNm: [number, number, number]): VlmBoundLoad {
  return { edgeId, kind: 'bound', panelId: 'wing:s0:c0', surfaceId: 'wing', positionM, forceN, momentNm, liftN: forceN[2], sideForceN: forceN[1], inducedDragN: -forceN[0], edgeVectorM: [0, 1, 0], circulationM2PerS: 1, localVelocityMps: [50, 0, 0], allocationFraction: 1 };
}

function result(mesh: AerodynamicMesh, loads: VlmBoundLoad[], profileDrag?: VlmResult['profileDrag']): VlmResult {
  return { modelVersion: 1, formulation: 'fixed-x-ring-near-field-kutta-joukowski', status: 'success', designSchemaVersion: defaultDesign.schemaVersion, designRevision: defaultDesign.revision, meshModelVersion: mesh.modelVersion, meshConfiguration: structuredClone(mesh.configuration), conditions: { densityKgM3: 1.225, freestreamVelocityMps: [50, 0, 0] }, reference: { areaM2: 18, spanM: 12, meanChordM: 1.5, momentPointM: [0, 0, 0] }, panelIds: mesh.panels.map((panel) => panel.id), strips: [{ stripId: 'wing-strip-0', surfaceId: 'wing', spanIndex: 0, spanStartM: 0, spanEndM: 6, spanWidthM: 6, circulationM2PerS: 1, liftPerSpanNPerM: 1, forceN: [0, 0, 1], momentNm: [0, 0, 0], liftN: 1, sideForceN: 0, inducedDragN: 0, boundLoads: loads, connectorLoads: [] }], profileDrag, timingMs: { assembly: 0, factorization: 0, solution: 0, forceRecovery: 0, total: 0 }, warnings: [], limitations: [] };
}

function request(mesh: AerodynamicMesh, loads: VlmBoundLoad[], patch: Partial<StructuralLoadTransferRequest> = {}): StructuralLoadTransferRequest {
  return { loadCaseId: 'm8.2-fixture', sourceResultId: 'vlm-fixture', aerodynamicResult: result(mesh, loads), aerodynamicMesh: mesh, design: structuredClone(defaultDesign), structuralModels: { port: model('port'), starboard: model('starboard') }, structuralMaterials: [material], structuralRevision: 1, loadSelection: 'inviscid-only', ...patch };
}

const mesh = generateAnalysisMesh(defaultDesign, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 4, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform' });

describe('M8.2 aerodynamic-to-structural load transfer', () => {
  it('preserves all six wrench components through eccentric interpolation and mirror branches', () => {
    const loads = [bound('edge-starboard', [0.7, 3, 0.4], [10, -2, 30], [1, 2, 3]), bound('edge-port', [0.2, -4, -0.1], [-4, 5, 6], [-2, 1, 0]), bound('edge-root', [0.4, 0, 0], [2, 3, -1], [0.5, -0.5, 2])];
    const loadCase = transferAerodynamicLoadsToStructure(request(mesh, loads));
    expect(loadCase.status).toBe('valid');
    expect(loadCase.diagnostics.mappingValid).toBe(true);
    expect(loadCase.diagnostics.normalizedForceResidual).toBeLessThan(1e-12);
    expect(loadCase.diagnostics.normalizedMomentResidual).toBeLessThan(1e-12);
    expect(loadCase.diagnostics.port.forceN).toEqual([-3, 6.5, 5.5]);
    expect(loadCase.diagnostics.starboard.forceN).toEqual([11, -0.5, 29.5]);
    expect(loadCase.branches.port.stationLoads.some((stationLoad) => stationLoad.equivalentCoupleNm.some((value) => Math.abs(value) > 0))).toBe(true);
  });

  it('deduplicates a physical edge while retaining pure couples and maps source loads to intervals', () => {
    const loads = [bound('shared-edge', [0.1, 2, 0], [2, 0, 0], [0, 0, 4]), bound('shared-edge', [0.1, 2, 0], [0, 3, 0], [1, 0, 0]), bound('pure-couple', [0.1, 5, 0], [0, 0, 0], [0, 0, 7])];
    const loadCase = transferAerodynamicLoadsToStructure(request(mesh, loads));
    expect(loadCase.status).toBe('valid');
    expect(loadCase.branches.starboard.sourceLoads).toHaveLength(2);
    expect(loadCase.branches.starboard.intervalLoads).toHaveLength(2);
    expect(loadCase.diagnostics.source.forceN).toEqual([2, 3, 0]);
    expect(loadCase.diagnostics.source.momentNmAboutReference).toEqual([1, 0, 11]);
  });

  it('keeps boundary loads explicit and reports out-of-span coverage instead of dropping them', () => {
    const loadCase = transferAerodynamicLoadsToStructure(request(mesh, [bound('root', [0, 0, 0], [1, 0, 0], [0, 0, 0]), bound('tip', [0, 6, 0], [2, 0, 0], [0, 0, 0]), bound('outside', [0, 7, 0], [3, 0, 0], [0, 0, 0])]));
    expect(loadCase.status).toBe('invalid');
    expect(loadCase.diagnostics.unmappedContributionCount).toBe(1);
    expect(loadCase.warnings.some((warning) => warning.includes('outside starboard structural span'))).toBe(true);
  });

  it('translates a wrench to another reference with the required r cross F term', () => {
    const translated = translateStructuralWrench({ forceN: [3, -2, 4], momentNmAboutReference: [1, 2, 3] }, [2, 1, 0], [0, 0, 0]);
    expect(translated.forceN).toEqual([3, -2, 4]);
    expect(translated.momentNmAboutReference).toEqual([5, -6, -4]);
  });

  it('marks stale aerodynamic results and missing profile-drag inputs explicitly', () => {
    const stale = request(mesh, [bound('edge', [0, 2, 0], [0, 0, 1], [0, 0, 0])]); stale.aerodynamicResult.designRevision += 1;
    expect(transferAerodynamicLoadsToStructure(stale).status).toBe('stale');
    const profile = request(mesh, [bound('edge', [0, 2, 0], [0, 0, 1], [0, 0, 0])], { loadSelection: 'inviscid-plus-profile-drag' });
    expect(transferAerodynamicLoadsToStructure(profile).status).toBe('stale');
    expect(transferAerodynamicLoadsToStructure(profile).warnings.some((warning) => warning.includes('airfoil-library revision'))).toBe(true);
  });

  it('transfers manufactured sectional profile drag once and preserves partial coverage status', () => {
    const library: AirfoilLibrary = { modelVersion: 1, revision: 7, geometries: [], polarDatasets: [] };
    const profileStrip = { stripId: 'wing-strip-0', surfaceId: 'wing' as const, spanCoordinateM: 2, spanStartM: 0, spanEndM: 6, stripAreaM2: 6, localChordM: 1.5, profileDragForceN: 2, profileDragForceVectorN: [2, 0, 0] as [number, number, number], polarDatasetIds: ['manufactured-polar'], provenance: [{ sourceKind: 'user-supplied' as const, sourceName: 'M8.2 manufactured profile drag' }], status: 'supported' as const, unsupportedReasons: [], warnings: [] };
    const profile = { modelVersion: 1 as const, method: 'cl-inversion-unique-attached-branch' as const, geometryRevision: defaultDesign.revision, meshRevision: mesh.designRevision, airfoilLibraryRevision: library.revision, coverage: 'complete' as const, stale: false, profileDragForceN: 2, profileDragCoefficient: 0.01, forceN: [2, 0, 0] as [number, number, number], momentNm: [0, 0, 0] as [number, number, number], strips: [profileStrip], surfaces: {}, warnings: [], limitations: [] };
    const profileResult = result(mesh, [bound('edge', [0.2, 2, 0], [0, 0, 10], [0, 0, 0])], profile);
    const loadCase = transferAerodynamicLoadsToStructure(request(mesh, [bound('edge', [0.2, 2, 0], [0, 0, 10], [0, 0, 0])], { loadSelection: 'inviscid-plus-profile-drag', airfoilLibraryRevision: library.revision, airfoilLibrary: library, aerodynamicResult: profileResult }));
    expect(loadCase.status).toBe('valid');
    expect([...loadCase.branches.port.sourceLoads, ...loadCase.branches.starboard.sourceLoads].filter((source) => source.kind === 'sectional-profile-drag')).toHaveLength(1);
    expect(loadCase.diagnostics.source.forceN).toEqual([2, 0, 10]);
    expect(loadCase.sourceProvenance.profileDragProvenance).toHaveLength(1);

    const partialProfile = { ...profile, coverage: 'partial' as const };
    const partial = transferAerodynamicLoadsToStructure(request(mesh, [bound('edge', [0.2, 2, 0], [0, 0, 10], [0, 0, 0])], { loadSelection: 'inviscid-plus-profile-drag', airfoilLibraryRevision: library.revision, airfoilLibrary: library, aerodynamicResult: result(mesh, [bound('edge', [0.2, 2, 0], [0, 0, 10], [0, 0, 0])], partialProfile) }))
    expect(partial.status).toBe('partial');
    expect(partial.diagnostics.unsupportedCoverage).toBe(true);
  });

  it('forms branch-local frames from sweep, dihedral and twist without changing the global wrench', () => {
    const design = structuredClone(defaultDesign); design.wing.stations[1].leadingEdgeXM += 0.8; design.wing.stations[1].geometricTwistDeg = -8; design.revision += 1;
    const changedMesh = generateAnalysisMesh(design, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 4, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform' });
    const loadCase = transferAerodynamicLoadsToStructure({ ...request(changedMesh, [bound('edge', [0.5, 3, -0.2], [4, 5, 6], [1, 2, 3])]), design, aerodynamicResult: { ...result(changedMesh, [bound('edge', [0.5, 3, -0.2], [4, 5, 6], [1, 2, 3])]), designRevision: design.revision }, aerodynamicMesh: changedMesh, structuralModels: { port: model('port'), starboard: model('starboard') } });
    expect(loadCase.status).toBe('valid');
    const frame = loadCase.branches.starboard.stationLoads[1].frame;
    expect(frame.chordAxisGlobal.every(Number.isFinite)).toBe(true);
    expect(frame.geometricSpanAxisGlobal.every(Number.isFinite)).toBe(true);
    expect(loadCase.diagnostics.normalizedMomentResidual).toBeLessThan(1e-12);
  });
});
