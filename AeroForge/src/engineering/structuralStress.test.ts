import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel, StructuralStation } from '../domain/structures';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from './analysisGeometry';
import { calculateWingReferenceProperties } from './wingGeometry';
import { analyzeVlm } from './vlmAnalysis';
import { freestreamVelocityAircraftAxes } from './vortexElements';
import { transferAerodynamicLoadsToStructure } from './structuralLoadTransfer';
import { analyzeStructuralBeam } from './structuralBeam';
import { analyzeStructuralStress, calculateElasticPlateBucklingStress, recoverClosedCellTorsionalShearStress, recoverNormalStressAtPoint, recoverRectangularShearStress, screenStructuralFailure } from './structuralStress';
import type { StructuralSectionProperties } from './structuralSections';
import type { StructuralBeamEndResultant } from '../domain/structuralBeam';
import type { AirfoilLibrary, AerodynamicPolarDataset } from '../domain/airfoilData';

const material: IsotropicStructuralMaterial = { modelVersion: 1, id: 'm8-4-al', name: 'M8.4 illustrative aluminum', classification: 'metal', densityKgM3: 2700, youngsModulusPa: 70e9, poissonRatio: 0.3, tensileYieldStrengthPa: 250e6, compressiveYieldStrengthPa: 250e6, ultimateTensileStrengthPa: 300e6, ultimateCompressiveStrengthPa: 300e6, shearAllowablePa: 145e6, provenance: { kind: 'illustrative', sourceName: 'M8.4 analytical fixture' }, validityStatus: 'illustrative', assumptions: [], warnings: [] };
const section = (productXZNm2 = 0): StructuralSectionProperties => ({ valid: true, areaM2: 2, centroidM: [0, 0], firstMomentOfArea: { QxM3: 0, QzM3: 0 }, secondMomentOfArea: { IxxM4: 2, IzzM4: 3, IxzM4: 0 }, centroidalInertia: { IxxM4: 2, IzzM4: 3, IxzM4: 0 }, principalMomentsM4: { majorM4: 3, minorM4: 2 }, principalAxisAngleRad: 0, massPerUnitLengthKgM: 1, axialStiffnessEAN: 2000, bendingStiffness: { aboutXMNm2: 4000, aboutZNm2: 6000, productXZNm2 }, elasticNeutralAxisM: [0, 0], torsionalStiffnessNm2: 1000, warnings: [], errors: [], assumptions: [] });
const resultant = (overrides: Partial<StructuralBeamEndResultant> = {}): StructuralBeamEndResultant => ({ elementId: 'e', branchId: 'starboard', end: 'end', spanPositionM: 3, positionM: [0, 3, 0], globalForceN: [0, 0, 0], globalMomentNm: [0, 0, 0], localForceN: [0, 0, 0], localMomentNm: [0, 0, 0], axialForceN: 20, chordwiseShearN: 0, normalShearN: 0, bendingMomentAboutChordNm: 40, bendingMomentAboutNormalNm: 60, torsionalMomentNm: 15, convention: 'element-end-resisting-resultant-on-node', ...overrides });

function station(id: string, spanPositionM: number): StructuralStation { return { id, spanPositionM, frontSparChordFraction: 0.12, rearSparChordFraction: 0.7, sparWebThicknessM: 0.004, upperSkinThicknessM: 0.003, lowerSkinThicknessM: 0.004, upperSparCapAreaM2: 0.0008, lowerSparCapAreaM2: 0.001, frontSparWebMaterialId: material.id, rearSparWebMaterialId: material.id, upperSkinMaterialId: material.id, lowerSkinMaterialId: material.id, upperSparCapMaterialId: material.id, lowerSparCapMaterialId: material.id, stringers: [] }; }
function model(side: 'port' | 'starboard'): StructuralGeometryModel { return { modelVersion: 1, id: `m8-4-${side}`, parentSurfaceId: 'wing', parentGeometryModelVersion: 2, parentGeometryRevision: defaultDesign.revision, spanSide: side, rootSpanPositionM: 0, tipSpanPositionM: 6, localCoordinateFrame: { chordAxis: 'parent-local-chord', spanAxis: 'parent-span', normalAxis: 'parent-local-normal' }, referenceAxis: { kind: 'chord-fraction', chordFraction: 0.25 }, stations: [station(`${side}-root`, 0), station(`${side}-mid`, 3), station(`${side}-tip`, 6)] }; }

type ActualFixtureOptions = { caseId: string; alphaDeg: number; betaDeg: number; spanwisePanelsPerSection: number; profile?: boolean };

function manufacturedProfileLibrary(): AirfoilLibrary {
  const points = Array.from({ length: 61 }, (_, index) => {
    const angleOfAttackDeg = index - 30;
    return { angleOfAttackDeg, liftCoefficient: 0.1 * angleOfAttackDeg, dragCoefficient: 0.018 + 0.00008 * angleOfAttackDeg ** 2, pitchingMomentCoefficient: -0.02, converged: true };
  });
  const datasets: AerodynamicPolarDataset[] = ['NACA 2412', 'NACA 0012'].flatMap((airfoilId) => [
    [1e5, 0], [1e5, 0.4], [1e8, 0], [1e8, 0.4],
  ].map(([reynoldsNumber, machNumber], index) => ({
    modelVersion: 1, id: `m8-4-manufactured-${airfoilId}-${index}`, airfoilId, displayName: 'M8.4 manufactured profile fixture', reynoldsNumber, machNumber,
    momentReference: { axis: 'airfoil-quarter-chord' as const, chordFraction: 0.25, signConvention: 'positive-nose-up' as const }, generationMethod: 'csv-import' as const,
    provenance: { sourceKind: 'user-supplied' as const, sourceName: 'M8.4 manufactured profile provenance fixture', notes: 'Synthetic monotone polar used only to exercise traceability and one-way profile-drag transfer.' }, points, rawSource: 'M8.4 analytical fixture',
  })));
  return { modelVersion: 1, revision: 84, geometries: [], polarDatasets: datasets };
}

function actualFixture(options: ActualFixtureOptions) {
  const wing = calculateWingReferenceProperties(defaultDesign.wing);
  const airfoilLibrary = options.profile ? manufacturedProfileLibrary() : undefined;
  const mesh = generateAnalysisMesh(defaultDesign, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: 4, spanwisePanelsPerSection: options.spanwisePanelsPerSection }, airfoilLibrary);
  const aerodynamicResult = analyzeVlm(mesh, defaultDesign, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, options.alphaDeg * Math.PI / 180, options.betaDeg * Math.PI / 180)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] }, options.profile ? { enabled: true } : undefined, airfoilLibrary);
  const models = { port: model('port'), starboard: model('starboard') };
  const loadCase = transferAerodynamicLoadsToStructure({ loadCaseId: `m8-4-vlm-${options.caseId}`, sourceResultId: `m7-vlm-${options.caseId}`, aerodynamicResult, aerodynamicMesh: mesh, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 2, loadSelection: options.profile ? 'inviscid-plus-profile-drag' : 'inviscid-only', airfoilLibraryRevision: airfoilLibrary?.revision, airfoilLibrary });
  const beam = analyzeStructuralBeam({ analysisId: `m8-4-beam-${options.caseId}`, sourceLoadCase: loadCase, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 2, materialRevision: 1 });
  return { loadCase, beam, models, panelCount: mesh.panels.length, aerodynamicResult };
}

describe('M8.4 structural stress recovery and failure screening', () => {
  it('recovers axial, pure bending, biaxial and coupled normal stress from the elastic neutral axis', () => {
    const normal = recoverNormalStressAtPoint(section(), { youngsModulusPa: 1000 }, [0, 0], resultant({ axialForceN: 20, bendingMomentAboutChordNm: 0, bendingMomentAboutNormalNm: 0 }));
    expect('normalPa' in normal).toBe(true);
    if ('normalPa' in normal) expect(normal.normalPa).toBeCloseTo(10, 12);
    const bending = recoverNormalStressAtPoint(section(), { youngsModulusPa: 1000 }, [0, 2], resultant({ axialForceN: 0, bendingMomentAboutChordNm: 4000, bendingMomentAboutNormalNm: 0 }));
    expect('normalPa' in bending).toBe(true);
    if ('normalPa' in bending) expect(bending.normalPa).toBeCloseTo(-2000, 8);
    const coupled = recoverNormalStressAtPoint(section(1000), { youngsModulusPa: 1000 }, [2, 2], resultant());
    expect('normalPa' in coupled).toBe(true);
    if ('normalPa' in coupled) expect(Number.isFinite(coupled.normalPa)).toBe(true);
  });

  it('verifies rectangular VQ/It shear, signed closed-cell torsion and plate buckling equations', () => {
    const shear = recoverRectangularShearStress({ widthM: 2, heightM: 1, shearForceN: 12, normalCoordinateM: 0 });
    expect(shear.valid).toBe(true);
    expect(shear.shearStressPa).toBeCloseTo(9, 12);
    expect(recoverRectangularShearStress({ widthM: 2, heightM: 1, shearForceN: -12, normalCoordinateM: 0 }).shearStressPa).toBeCloseTo(-9, 12);
    const torsion = recoverClosedCellTorsionalShearStress(-20, 2, 0.5);
    expect(torsion.shearFlowNPerM).toBeCloseTo(-5, 12);
    expect(torsion.shearStressPa).toBeCloseTo(-10, 12);
    const buckling = calculateElasticPlateBucklingStress(70e9, 0.3, 4, 0.003, 0.2);
    expect(buckling.valid).toBe(true);
    expect(buckling.criticalStressPa).toBeCloseTo(56.94e6, -3);
  });

  it('handles material utilization, required safety factor, missing allowables and zero demand explicitly', () => {
    const check = screenStructuralFailure('tensile-yield', 100, 250, 1.5);
    expect(check.status).toBe('evaluated');
    expect(check.utilization).toBeCloseTo(0.4, 12);
    expect(check.factorOfSafety).toBeCloseTo(2.5, 12);
    expect(check.marginOfSafety).toBeCloseTo(2.5 / 1.5 - 1, 12);
    expect(screenStructuralFailure('compressive-yield', 0, undefined).status).toBe('zero-demand');
    expect(screenStructuralFailure('tensile-yield', 100, undefined).status).toBe('unavailable');
  });

  it('recovers actual M8.2/M8.3 wing-box stress samples and preserves incomplete shear/allowable claims', () => {
    const fixture = actualFixture({ caseId: '128-positive', alphaDeg: 4, betaDeg: 0, spanwisePanelsPerSection: 4 });
    const result = analyzeStructuralStress({ analysisId: 'm8-4-128', sourceLoadCase: fixture.loadCase, sourceBeamAnalysis: fixture.beam, design: defaultDesign, structuralModels: fixture.models, structuralMaterials: [material], structuralRevision: 2, materialRevision: 1, bucklingPanels: [{ id: 'upper-skin-panel', branchId: 'starboard', memberId: 'upper-skin', spanPositionM: 3, widthM: 0.12, unsupportedLengthM: 0.5, thicknessM: 0.003, boundaryCondition: 'simply-supported', bucklingCoefficient: 4, provenance: 'M8.4 explicit analytical fixture' }] });
    expect(fixture.panelCount).toBe(128);
    expect(fixture.beam.status).toBe('valid');
    expect(result.status).toBe('incomplete');
    expect(result.diagnostics.resultantRecoveryValid).toBe(true);
    expect(result.branches.starboard.samples.length).toBeGreaterThan(0);
    expect(result.branches.starboard.memberSummaries.some((summary) => summary.memberId === 'upper-front-spar-cap')).toBe(true);
    expect(result.diagnostics.torsionRecoverySupported).toBe(true);
    expect(result.diagnostics.transverseShearRecoverySupported).toBe(false);
    expect(result.criticalLocations.length).toBeGreaterThan(0);
    expect(result.buckling[0].status).toBe('evaluated');
    expect(result.sourceLoadCaseId).toBe('m8-4-vlm-128-positive');
  }, 30000);

  it('keeps actual 128-panel sign and sideslip cases tied to their aerodynamic source provenance', () => {
    for (const [caseId, alphaDeg, betaDeg] of [['128-negative', -4, 0], ['128-sideslip', 0, 4]] as const) {
      const fixture = actualFixture({ caseId, alphaDeg, betaDeg, spanwisePanelsPerSection: 4 });
      const result = analyzeStructuralStress({ analysisId: `m8-4-${caseId}`, sourceLoadCase: fixture.loadCase, sourceBeamAnalysis: fixture.beam, design: defaultDesign, structuralModels: fixture.models, structuralMaterials: [material], structuralRevision: 2, materialRevision: 1 });
      expect(fixture.panelCount).toBe(128);
      expect(fixture.loadCase.status).toBe('valid');
      expect(fixture.loadCase.sourceProvenance.aerodynamicModel).toContain('fixed-x-ring');
      expect(result.status).toBe('incomplete');
      expect(result.diagnostics.resultantRecoveryValid).toBe(true);
      expect(result.sourceLoadCaseId).toBe(`m8-4-vlm-${caseId}`);
    }
  }, 30000);

  it('recovers an actual 512-panel case with manufactured profile provenance', () => {
    const fixture = actualFixture({ caseId: '512-positive-profile', alphaDeg: 4, betaDeg: 0, spanwisePanelsPerSection: 16, profile: true });
    const result = analyzeStructuralStress({ analysisId: 'm8-4-512-profile', sourceLoadCase: fixture.loadCase, sourceBeamAnalysis: fixture.beam, design: defaultDesign, structuralModels: fixture.models, structuralMaterials: [material], structuralRevision: 2, materialRevision: 1 });
    expect(fixture.panelCount).toBe(512);
    expect(fixture.loadCase.status).toBe('partial');
    expect(fixture.beam.status).toBe('warning');
    expect(fixture.loadCase.loadSelection).toBe('inviscid-plus-profile-drag');
    expect(fixture.loadCase.sourceProvenance.profileDragProvenance[0].sourceName).toContain('M8.4 manufactured');
    expect(result.status).toBe('incomplete');
    expect(result.diagnostics.resultantRecoveryValid).toBe(true);
    expect(result.sourceLoadSelection).toBe('inviscid-plus-profile-drag');
    expect(result.sourceProvenance.profileDragProvenance[0].sourceName).toContain('M8.4 manufactured');
  }, 60000);
});
