import type { AircraftDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel, StructuralStation } from '../domain/structures';

export const DEFAULT_STRUCTURAL_MATERIAL: IsotropicStructuralMaterial = {
  modelVersion: 1,
  id: 'm8-5-illustrative-al',
  name: 'Illustrative aluminum screening material',
  classification: 'metal',
  densityKgM3: 2700,
  youngsModulusPa: 70e9,
  poissonRatio: 0.3,
  tensileYieldStrengthPa: 250e6,
  compressiveYieldStrengthPa: 250e6,
  ultimateTensileStrengthPa: 300e6,
  ultimateCompressiveStrengthPa: 300e6,
  shearAllowablePa: 145e6,
  provenance: { kind: 'illustrative', sourceName: 'AeroForge M8.4/M8.5 analytical benchmark fixture', notes: 'Not a certified design allowable.' },
  validityStatus: 'illustrative',
  assumptions: ['Homogeneous isotropic linear elasticity.', 'Strength values are illustrative screening inputs.'],
  warnings: ['Not a certified design allowable.'],
};

function station(id: string, spanPositionM: number, materialId: string): StructuralStation {
  return { id, spanPositionM, frontSparChordFraction: 0.12, rearSparChordFraction: 0.7, sparWebThicknessM: 0.004, upperSkinThicknessM: 0.003, lowerSkinThicknessM: 0.004, upperSparCapAreaM2: 0.0008, lowerSparCapAreaM2: 0.001, frontSparWebMaterialId: materialId, rearSparWebMaterialId: materialId, upperSkinMaterialId: materialId, lowerSkinMaterialId: materialId, upperSparCapMaterialId: materialId, lowerSparCapMaterialId: materialId, stringers: [] };
}

export function createDefaultStructuralModel(side: 'port' | 'starboard', design: AircraftDesign, materialId = DEFAULT_STRUCTURAL_MATERIAL.id): StructuralGeometryModel {
  const halfSpan = Math.max(...design.wing.stations.map((item) => Math.abs(item.spanPositionM)));
  return { modelVersion: 1, id: `m8-5-${side}-wing-box`, parentSurfaceId: 'wing', parentGeometryModelVersion: design.wing.modelVersion, parentGeometryRevision: design.revision, spanSide: side, rootSpanPositionM: 0, tipSpanPositionM: halfSpan, localCoordinateFrame: { chordAxis: 'parent-local-chord', spanAxis: 'parent-span', normalAxis: 'parent-local-normal' }, referenceAxis: { kind: 'chord-fraction', chordFraction: 0.25 }, stations: [station(`${side}-root`, 0, materialId), station(`${side}-tip`, halfSpan, materialId)] };
}

export function createDefaultStructuralModels(design: AircraftDesign, materialId = DEFAULT_STRUCTURAL_MATERIAL.id): { port: StructuralGeometryModel; starboard: StructuralGeometryModel } {
  return { port: createDefaultStructuralModel('port', design, materialId), starboard: createDefaultStructuralModel('starboard', design, materialId) };
}
