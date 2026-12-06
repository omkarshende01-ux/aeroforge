import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from '../domain/structures';
import { evaluateWingBoxStation, generateWingBoxDistribution } from './structuralWingBox';

const material: IsotropicStructuralMaterial = { modelVersion: 1, id: 'al', name: 'Wing-box illustrative aluminum', classification: 'metal', densityKgM3: 2700, youngsModulusPa: 70e9, poissonRatio: 0.3, provenance: { kind: 'illustrative', sourceName: 'M8.1 wing-box analytical fixture' }, validityStatus: 'illustrative', assumptions: [], warnings: [] };
const stiffMaterial: IsotropicStructuralMaterial = { ...material, id: 'cap', name: 'Stiff cap illustrative', youngsModulusPa: 140e9, densityKgM3: 7800 };
const model = (revision = defaultDesign.revision): StructuralGeometryModel => ({ modelVersion: 1, id: 'main-wing-box', parentSurfaceId: 'wing', parentGeometryModelVersion: 2, parentGeometryRevision: revision, spanSide: 'starboard', rootSpanPositionM: 0, tipSpanPositionM: 6, localCoordinateFrame: { chordAxis: 'parent-local-chord', spanAxis: 'parent-span', normalAxis: 'parent-local-normal' }, referenceAxis: { kind: 'chord-fraction', chordFraction: 0.25 }, stations: [
  { id: 'root', spanPositionM: 0, frontSparChordFraction: 0.12, rearSparChordFraction: 0.7, sparWebThicknessM: 0.004, upperSkinThicknessM: 0.003, lowerSkinThicknessM: 0.004, upperSparCapAreaM2: 0.0008, lowerSparCapAreaM2: 0.001, frontSparWebMaterialId: 'al', rearSparWebMaterialId: 'al', upperSkinMaterialId: 'al', lowerSkinMaterialId: 'al', upperSparCapMaterialId: 'cap', lowerSparCapMaterialId: 'cap', stringers: [{ id: 'upper-1', surface: 'upper', chordFraction: 0.4, areaM2: 0.0002, materialId: 'al' }] },
  { id: 'tip', spanPositionM: 6, frontSparChordFraction: 0.15, rearSparChordFraction: 0.68, sparWebThicknessM: 0.0025, upperSkinThicknessM: 0.002, lowerSkinThicknessM: 0.0025, upperSparCapAreaM2: 0.0004, lowerSparCapAreaM2: 0.0005, frontSparWebMaterialId: 'al', rearSparWebMaterialId: 'al', upperSkinMaterialId: 'al', lowerSkinMaterialId: 'al', upperSparCapMaterialId: 'cap', lowerSparCapMaterialId: 'cap', stringers: [{ id: 'upper-1', surface: 'upper', chordFraction: 0.4, areaM2: 0.0001, materialId: 'al' }] },
] });

describe('M8.1 authoritative wing-box structural geometry', () => {
  it('derives an airfoil-conforming two-spar single-cell section and interpolates spanwise properties', () => {
    const distribution = generateWingBoxDistribution(model(), defaultDesign, [material, stiffMaterial], [0, 3, 6]);
    expect(distribution.valid).toBe(true); expect(distribution.stations).toHaveLength(3);
    for (const station of distribution.stations) { expect(station.structuralWidthM).toBeGreaterThan(0); expect(station.structuralDepthM).toBeGreaterThan(0); expect(station.enclosedMedianAreaM2).toBeGreaterThan(0); expect(station.section?.massPerUnitLengthKgM).toBeGreaterThan(0); expect(station.section?.axialStiffnessEAN).toBeGreaterThan(0); expect(station.section?.torsionalStiffnessNm2).toBeGreaterThan(0); }
    expect(distribution.stations[1].section?.bendingStiffness.aboutXMNm2).toBeGreaterThan(0); expect(distribution.stations[0].memberAreasM2['stringer-upper-1']).toBeGreaterThan(distribution.stations[2].memberAreasM2['stringer-upper-1']);
  });

  it('supports mixed isotropic member materials with a stiffness-weighted neutral axis', () => {
    const mixed = model(); mixed.stations[0].upperSkinMaterialId = 'cap'; mixed.stations[1].upperSkinMaterialId = 'cap';
    const evaluated = evaluateWingBoxStation(mixed, defaultDesign, [material, stiffMaterial], 3);
    expect(evaluated.valid).toBe(true); expect(evaluated.section!.elasticNeutralAxisM[1]).not.toBeCloseTo(evaluated.section!.centroidM[1], 8); expect(evaluated.section!.torsionConstantM4).toBeUndefined();
  });

  it('rejects envelope violations and stale parent geometry', () => {
    const invalid = model(); invalid.stations[0].frontSparChordFraction = -0.1; expect(generateWingBoxDistribution(invalid, defaultDesign, [material, stiffMaterial]).valid).toBe(false);
    expect(generateWingBoxDistribution(model(defaultDesign.revision + 1), defaultDesign, [material, stiffMaterial]).stale).toBe(true);
  });

  it('supports an independently represented port branch using the mirrored parent span', () => {
    const port = model(); port.spanSide = 'port';
    const evaluated = evaluateWingBoxStation(port, defaultDesign, [material, stiffMaterial], 3);
    expect(evaluated.valid).toBe(true); expect(evaluated.structuralWidthM).toBeGreaterThan(0);
  });
});
