import { describe, expect, it } from 'vitest';
import type { IsotropicStructuralMaterial } from '../domain/structures';
import { calculateClosedCellTorsion, calculateCompositeSectionProperties } from '../engineering/structuralSections';
import { materialMap } from '../engineering/structuralMaterials';
import { calculateElasticPlateBucklingStress, recoverNormalStressAtPoint } from '../engineering/structuralStress';

const aluminum = (id = 'm8-6-al', youngsModulusPa = 70e9): IsotropicStructuralMaterial => ({ modelVersion: 1, id, name: 'Independent benchmark isotropic material', classification: 'metal', densityKgM3: 2700, youngsModulusPa, poissonRatio: 0.3, provenance: { kind: 'user-supplied', sourceName: 'M8.6 analytical benchmark fixture' }, validityStatus: 'incomplete', assumptions: ['Linear elastic isotropic material.'], warnings: [] });
const close = (actual: number, expected: number, tolerance = 1e-10) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance * Math.max(1, Math.abs(expected)));

describe('M8.6 independent structural verification', () => {
  it('matches independently calculated rectangle, hollow, circular and annular section properties', () => {
    const materials = materialMap([aluminum()]);
    const rectangle = calculateCompositeSectionProperties([{ kind: 'solid-rectangle', id: 'rectangle', centerM: [0, 0], widthM: 0.3, heightM: 0.2, materialId: 'm8-6-al' }], materials);
    close(rectangle.areaM2, 0.3 * 0.2); close(rectangle.centroidalInertia.IxxM4, 0.3 * 0.2 ** 3 / 12); close(rectangle.centroidalInertia.IzzM4, 0.2 * 0.3 ** 3 / 12); close(rectangle.axialStiffnessEAN, 70e9 * 0.3 * 0.2); close(rectangle.massPerUnitLengthKgM, 2700 * 0.3 * 0.2);
    const hollow = calculateCompositeSectionProperties([{ kind: 'hollow-rectangle', id: 'hollow', centerM: [0.1, -0.05], outerWidthM: 0.4, outerHeightM: 0.3, innerWidthM: 0.3, innerHeightM: 0.2, materialId: 'm8-6-al' }], materials);
    close(hollow.areaM2, 0.4 * 0.3 - 0.3 * 0.2); close(hollow.centroidM[0], 0.1); close(hollow.centroidM[1], -0.05); close(hollow.centroidalInertia.IxxM4, (0.4 * 0.3 ** 3 - 0.3 * 0.2 ** 3) / 12); close(hollow.centroidalInertia.IzzM4, (0.3 * 0.4 ** 3 - 0.2 * 0.3 ** 3) / 12);
    const circle = calculateCompositeSectionProperties([{ kind: 'circular', id: 'circle', centerM: [0, 0], radiusM: 0.15, materialId: 'm8-6-al' }], materials);
    close(circle.areaM2, Math.PI * 0.15 ** 2); close(circle.centroidalInertia.IxxM4, Math.PI * 0.15 ** 4 / 4); close(circle.torsionalStiffnessNm2!, 70e9 / (2 * 1.3) * Math.PI * 0.15 ** 4 / 2);
    const annulus = calculateCompositeSectionProperties([{ kind: 'annular', id: 'annulus', centerM: [0, 0], outerRadiusM: 0.2, innerRadiusM: 0.12, materialId: 'm8-6-al' }], materials);
    close(annulus.areaM2, Math.PI * (0.2 ** 2 - 0.12 ** 2)); close(annulus.centroidalInertia.IzzM4, Math.PI * (0.2 ** 4 - 0.12 ** 4) / 4); close(annulus.torsionalStiffnessNm2!, 70e9 / (2 * 1.3) * Math.PI * (0.2 ** 4 - 0.12 ** 4) / 2);
  });

  it('matches independent mixed-material centroid, product coupling and elastic neutral-axis calculations', () => {
    const materials = materialMap([aluminum('steel-like', 45e9), aluminum('aluminum-like', 70e9)]);
    const members = [
      { kind: 'solid-rectangle' as const, id: 'a', centerM: [-0.22, 0.12] as [number, number], widthM: 0.08, heightM: 0.02, materialId: 'aluminum-like' },
      { kind: 'solid-rectangle' as const, id: 'b', centerM: [0.18, -0.03] as [number, number], widthM: 0.04, heightM: 0.16, materialId: 'steel-like' },
      { kind: 'solid-rectangle' as const, id: 'c', centerM: [0.31, 0.17] as [number, number], widthM: 0.06, heightM: 0.025, materialId: 'aluminum-like' },
    ];
    const result = calculateCompositeSectionProperties(members, materials);
    const items = members.map((member) => ({ ...member, area: member.widthM * member.heightM, E: materials.get(member.materialId)!.youngsModulusPa }));
    const area = items.reduce((sum, item) => sum + item.area, 0); const centroid = [items.reduce((sum, item) => sum + item.area * item.centerM[0], 0) / area, items.reduce((sum, item) => sum + item.area * item.centerM[1], 0) / area] as const;
    const EA = items.reduce((sum, item) => sum + item.E * item.area, 0); const k01 = items.reduce((sum, item) => sum - item.E * item.area * (item.centerM[1] - centroid[1]), 0); const k02 = items.reduce((sum, item) => sum + item.E * item.area * (item.centerM[0] - centroid[0]), 0);
    close(result.areaM2, area); close(result.centroidM[0], centroid[0]); close(result.centroidM[1], centroid[1]); close(result.axialStiffnessEAN, EA); close(result.elasticNeutralAxisM[0], centroid[0] + k02 / EA); close(result.elasticNeutralAxisM[1], centroid[1] - k01 / EA); expect(Math.abs(result.centroidalInertia.IxzM4)).toBeGreaterThan(0);
  });

  it('matches independent single-cell torsion, plate buckling and coupled stress recovery checks', () => {
    const material = aluminum(); const resolved = materialMap([material]); const width = 1; const height = 0.5; const thickness = 0.003; const walls = [{ id: 'bottom', startM: [0, 0] as [number, number], endM: [width, 0] as [number, number], thicknessM: thickness, materialId: material.id }, { id: 'right', startM: [width, 0] as [number, number], endM: [width, height] as [number, number], thicknessM: thickness, materialId: material.id }, { id: 'top', startM: [width, height] as [number, number], endM: [0, height] as [number, number], thicknessM: thickness, materialId: material.id }, { id: 'left', startM: [0, height] as [number, number], endM: [0, 0] as [number, number], thicknessM: thickness, materialId: material.id }];
    const cell = calculateClosedCellTorsion(walls, resolved); const G = 70e9 / (2 * 1.3); const expectedGJ = 4 * (width * height) ** 2 / (2 * width / (G * thickness) + 2 * height / (G * thickness)); expect(cell.valid).toBe(true); close(cell.enclosedMedianAreaM2, width * height); close(cell.torsionalStiffnessNm2!, expectedGJ);
    const buckling = calculateElasticPlateBucklingStress(70e9, 0.3, 4, thickness, 0.5); const expectedBuckling = 4 * Math.PI ** 2 * 70e9 / (12 * (1 - 0.3 ** 2)) * (thickness / 0.5) ** 2; expect(buckling.valid).toBe(true); close(buckling.criticalStressPa!, expectedBuckling);
    const section = calculateCompositeSectionProperties([{ kind: 'solid-rectangle', id: 'stress-section', centerM: [0.02, -0.01], widthM: 0.2, heightM: 0.1, materialId: material.id }], resolved); const point = [0.08, 0.02] as const; const axialForce = 1000; const mx = 250; const mz = -120; const expectedAxialStrain = axialForce / section.axialStiffnessEAN; const determinant = section.bendingStiffness.aboutXMNm2 * section.bendingStiffness.aboutZNm2 - section.bendingStiffness.productXZNm2 ** 2; const kx = (section.bendingStiffness.aboutZNm2 * mx + section.bendingStiffness.productXZNm2 * mz) / determinant; const kz = (section.bendingStiffness.productXZNm2 * mx + section.bendingStiffness.aboutXMNm2 * mz) / determinant; const expectedStress = material.youngsModulusPa * (expectedAxialStrain - kx * (point[1] - section.elasticNeutralAxisM[1]) + kz * (point[0] - section.elasticNeutralAxisM[0])); const recovered = recoverNormalStressAtPoint(section, material, point, { axialForceN: axialForce, bendingMomentAboutChordNm: mx, bendingMomentAboutNormalNm: mz }); expect('normalPa' in recovered).toBe(true); close((recovered as { normalPa: number }).normalPa, expectedStress, 1e-9);
  });
});
