import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel, StructuralStation } from '../domain/structures';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from './analysisGeometry';
import { calculateWingReferenceProperties } from './wingGeometry';
import { analyzeVlm } from './vlmAnalysis';
import { freestreamVelocityAircraftAxes } from './vortexElements';
import { transferAerodynamicLoadsToStructure } from './structuralLoadTransfer';
import { analyzeStructuralBeam } from './structuralBeam';
import { buildStructuralBeamElementStiffness } from './structuralBeam';
import type { StructuralSectionProperties } from './structuralSections';

const material: IsotropicStructuralMaterial = { modelVersion: 1, id: 'm8-3-al', name: 'M8.3 illustrative aluminum', classification: 'metal', densityKgM3: 2700, youngsModulusPa: 70e9, poissonRatio: 0.3, provenance: { kind: 'illustrative', sourceName: 'M8.3 beam benchmark fixture' }, validityStatus: 'illustrative', assumptions: [], warnings: [] };
function syntheticSection(axialStiffnessEAN: number, chordBending: number, normalBending: number, product: number, torsionalStiffnessNm2: number): StructuralSectionProperties { return { valid: true, areaM2: 1, centroidM: [0, 0], firstMomentOfArea: { QxM3: 0, QzM3: 0 }, secondMomentOfArea: { IxxM4: 1, IzzM4: 1, IxzM4: 0 }, centroidalInertia: { IxxM4: 1, IzzM4: 1, IxzM4: 0 }, principalMomentsM4: { majorM4: 1, minorM4: 1 }, principalAxisAngleRad: 0, massPerUnitLengthKgM: 1, axialStiffnessEAN, bendingStiffness: { aboutXMNm2: chordBending, aboutZNm2: normalBending, productXZNm2: product }, elasticNeutralAxisM: [0, 0], torsionalStiffnessNm2, warnings: [], errors: [], assumptions: [] }; }
function station(id: string, spanPositionM: number): StructuralStation { return { id, spanPositionM, frontSparChordFraction: 0.12, rearSparChordFraction: 0.7, sparWebThicknessM: 0.004, upperSkinThicknessM: 0.003, lowerSkinThicknessM: 0.004, upperSparCapAreaM2: 0.0008, lowerSparCapAreaM2: 0.001, frontSparWebMaterialId: material.id, rearSparWebMaterialId: material.id, upperSkinMaterialId: material.id, lowerSkinMaterialId: material.id, upperSparCapMaterialId: material.id, lowerSparCapMaterialId: material.id, stringers: [] }; }
function model(side: 'port' | 'starboard', positions = [0, 3, 6]): StructuralGeometryModel { return { modelVersion: 1, id: `m8-3-${side}-${positions.length}`, parentSurfaceId: 'wing', parentGeometryModelVersion: 2, parentGeometryRevision: defaultDesign.revision, spanSide: side, rootSpanPositionM: 0, tipSpanPositionM: 6, localCoordinateFrame: { chordAxis: 'parent-local-chord', spanAxis: 'parent-span', normalAxis: 'parent-local-normal' }, referenceAxis: { kind: 'chord-fraction', chordFraction: 0.25 }, stations: positions.map((position, index) => station(`${side}-${index}`, position)) }; }

function makeLoadCase(chordwisePanels = 4, spanwisePanelsPerSection = chordwisePanels, alphaDeg = 4, betaDeg = 0, structuralPositions = [0, 3, 6]) {
  const wing = calculateWingReferenceProperties(defaultDesign.wing);
  const mesh = generateAnalysisMesh(defaultDesign, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels, spanwisePanelsPerSection });
  const aerodynamicResult = analyzeVlm(mesh, defaultDesign, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, alphaDeg * Math.PI / 180, betaDeg * Math.PI / 180)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] });
  const models = { port: model('port', structuralPositions), starboard: model('starboard', structuralPositions) };
  const loadCase = transferAerodynamicLoadsToStructure({ loadCaseId: `m8-3-vlm-${mesh.panels.length}-${structuralPositions.length}`, sourceResultId: `m7-vlm-${mesh.panels.length}`, aerodynamicResult, aerodynamicMesh: mesh, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 1, loadSelection: 'inviscid-only' });
  return { loadCase, models, aerodynamicResult, panelCount: mesh.panels.length };
}

describe('M8.3 variable-stiffness structural beam solver', () => {
  it('assembles axial, two-axis bending, product coupling and Saint-Venant torsion without inverse or regularization', () => {
    const start = syntheticSection(2e6, 4e5, 6e5, 1e5, 8e5);
    const end = syntheticSection(4e6, 8e5, 1.2e6, 2e5, 1.6e6);
    const assembled = buildStructuralBeamElementStiffness(start, end, 2);
    expect(assembled.valid).toBe(true);
    if (!assembled.valid) return;
    const k = assembled.localStiffnessMatrix;
    expect(k[0]).toBeCloseTo(1.5e6, 8);
    expect(k[3 * 12 + 3]).toBeCloseTo(6e5, 8);
    expect(k[1 * 12 + 2]).not.toBeCloseTo(0, 10);
    expect(assembled.stiffnessSymmetryError).toBeLessThan(1e-14);
    expect(buildStructuralBeamElementStiffness(start, syntheticSection(4e6, 8e5, 1.2e6, 2e5, -1e6), 2).valid).toBe(false);
    expect(buildStructuralBeamElementStiffness(start, syntheticSection(4e6, 8e5, 1.2e6, 2e6, 1.6e6), 2).valid).toBe(false);
  });

  it('solves the actual M8.2 128-panel load case on both cantilever branches', () => {
    const { loadCase, models } = makeLoadCase();
    const result = analyzeStructuralBeam({ analysisId: 'm8-3-128', sourceLoadCase: loadCase, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 1, materialRevision: 1 });
    expect(loadCase.status).toBe('valid');
    expect(result.status).toBe('valid');
    expect(result.boundaryCondition).toBe('fixed-root-cantilever-port-starboard');
    expect(result.discretization.degreesOfFreedomPerNode).toBe(6);
    expect(result.branches.port.nodes).toHaveLength(3);
    expect(result.branches.starboard.nodes).toHaveLength(3);
    expect(result.diagnostics.equilibrium.numericalSolutionValid).toBe(true);
    expect(result.diagnostics.equilibrium.forceResidualNormN).toBeLessThan(1e-7);
    expect(result.diagnostics.equilibrium.momentResidualNormNm).toBeLessThan(1e-7);
    expect(result.diagnostics.equilibrium.elasticStrainEnergyJ).toBeGreaterThan(0);
    expect(result.diagnostics.equilibrium.energyConsistencyValid).toBe(true);
    expect(result.branches.starboard.tipDeflectionM).toBeGreaterThan(0);
    expect(result.branches.port.tipDeflectionM).toBeGreaterThan(0);
  }, 30000);

  it('rejects stale source revisions before assembling a stiffness system', () => {
    const { loadCase, models } = makeLoadCase();
    const stale = { ...loadCase, sourceGeometryRevision: defaultDesign.revision - 1 };
    const result = analyzeStructuralBeam({ analysisId: 'm8-3-stale', sourceLoadCase: stale, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 1, materialRevision: 1 });
    expect(result.status).toBe('stale');
    expect(result.branches.port.nodes).toHaveLength(0);
    expect(result.warnings.join(' ')).toMatch(/stale/i);
  }, 30000);

  it('keeps the fixed-root solve valid for positive, negative and sideslip load directions', () => {
    for (const [resolution, alphaDeg, betaDeg] of [[4, 4, 0], [4, -4, 0], [4, 4, 3], [8, 4, 0]] as const) {
      const { loadCase, models, panelCount } = makeLoadCase(resolution, resolution, alphaDeg, betaDeg);
      const result = analyzeStructuralBeam({ analysisId: `m8-3-${panelCount}-${alphaDeg}-${betaDeg}`, sourceLoadCase: loadCase, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 1, materialRevision: 1 });
      expect(panelCount).toBe(resolution === 4 ? 128 : 512);
      expect(result.status).toBe('valid');
      expect(result.diagnostics.equilibrium.numericalSolutionValid).toBe(true);
      expect(result.diagnostics.equilibrium.energyConsistencyValid).toBe(true);
    }
  }, 30000);

  it('preserves the M8.2 full-coverage profile-drag provenance in the beam result', () => {
    const { loadCase, models } = makeLoadCase();
    const profileLoadCase = { ...loadCase, loadSelection: 'inviscid-plus-profile-drag' as const, sourceProvenance: { ...loadCase.sourceProvenance, profileDragProvenance: [{ sourceKind: 'user-supplied' as const, sourceName: 'M7.6 manufactured full-coverage profile fixture' }] } };
    const result = analyzeStructuralBeam({ analysisId: 'm8-3-profile', sourceLoadCase: profileLoadCase, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: models, structuralMaterials: [material], structuralRevision: 1, materialRevision: 1 });
    expect(result.status).toBe('valid');
    expect(result.sourceLoadSelection).toBe('inviscid-plus-profile-drag');
    expect(result.sourceProfileCoverage).toBe('complete');
    expect(result.sourceProvenance.profileDragProvenance[0].sourceName).toContain('manufactured');
  }, 30000);

  it('shows structural station refinement with the aerodynamic source held fixed', () => {
    const coarse = makeLoadCase(4, 4, 4, 0, [0, 3, 6]);
    const refined = makeLoadCase(4, 4, 4, 0, [0, 1, 2, 3, 4, 5, 6]);
    const solve = (fixture: ReturnType<typeof makeLoadCase>, analysisId: string) => analyzeStructuralBeam({ analysisId, sourceLoadCase: fixture.loadCase, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: fixture.models, structuralMaterials: [material], structuralRevision: 1, materialRevision: 1 });
    const coarseResult = solve(coarse, 'm8-3-coarse-structure');
    const refinedResult = solve(refined, 'm8-3-refined-structure');
    expect(coarseResult.status).toBe('valid');
    expect(refinedResult.status).toBe('valid');
    expect(coarseResult.sourceResultId).toBe(refinedResult.sourceResultId);
    expect(refinedResult.discretization.nodeCountPerBranch).toBeGreaterThan(coarseResult.discretization.nodeCountPerBranch);
    expect(Math.abs(refinedResult.branches.starboard.tipDeflectionM - coarseResult.branches.starboard.tipDeflectionM) / coarseResult.branches.starboard.tipDeflectionM).toBeLessThan(0.15);
  }, 30000);
});
