import { describe, expect, it } from 'vitest';
import type { IsotropicStructuralMaterial } from '../domain/structures';
import { resolveIsotropicMaterial } from './structuralMaterials';
import { calculateClosedCellTorsion, calculateCompositeSectionProperties } from './structuralSections';

const aluminum: IsotropicStructuralMaterial = { modelVersion: 1, id: 'al', name: 'Aluminum illustrative', classification: 'metal', densityKgM3: 2700, youngsModulusPa: 70e9, poissonRatio: 0.3, provenance: { kind: 'illustrative', sourceName: 'M8.1 analytical fixture' }, validityStatus: 'illustrative', assumptions: [], warnings: [] };
const steel: IsotropicStructuralMaterial = { ...aluminum, id: 'steel', name: 'Steel illustrative', densityKgM3: 7800, youngsModulusPa: 210e9 };
const materials = new Map([['al', resolveIsotropicMaterial(aluminum).material!], ['steel', resolveIsotropicMaterial(steel).material!]]);

describe('M8.1 structural section numerical foundation', () => {
  it('calculates solid and hollow rectangular properties analytically', () => {
    const solid = calculateCompositeSectionProperties([{ kind: 'solid-rectangle', id: 'solid', centerM: [0, 0], widthM: 2, heightM: 3, materialId: 'al' }], materials);
    expect(solid.areaM2).toBeCloseTo(6, 14); expect(solid.centroidalInertia.IxxM4).toBeCloseTo(4.5, 14); expect(solid.centroidalInertia.IzzM4).toBeCloseTo(2, 14);
    const hollow = calculateCompositeSectionProperties([{ kind: 'hollow-rectangle', id: 'hollow', centerM: [0, 0], outerWidthM: 4, outerHeightM: 6, innerWidthM: 2, innerHeightM: 2, materialId: 'al' }], materials);
    expect(hollow.areaM2).toBeCloseTo(20, 14); expect(hollow.centroidalInertia.IxxM4).toBeCloseTo((4 * 6 ** 3 - 2 * 2 ** 3) / 12, 14); expect(hollow.centroidalInertia.IzzM4).toBeCloseTo((6 * 4 ** 3 - 2 * 2 ** 3) / 12, 14);
  });

  it('calculates circular and annular Saint-Venant torsion constants', () => {
    const circular = calculateCompositeSectionProperties([{ kind: 'circular', id: 'circle', centerM: [0, 0], radiusM: 0.5, materialId: 'al' }], materials);
    expect(circular.torsionConstantM4).toBeCloseTo(Math.PI * 0.5 ** 4 / 2, 14); expect(circular.torsionalStiffnessNm2).toBeCloseTo(materials.get('al')!.shearModulusPa * Math.PI * 0.5 ** 4 / 2, 6);
    const annular = calculateCompositeSectionProperties([{ kind: 'annular', id: 'annulus', centerM: [0, 0], outerRadiusM: 0.5, innerRadiusM: 0.25, materialId: 'al' }], materials);
    expect(annular.torsionConstantM4).toBeCloseTo(Math.PI * (0.5 ** 4 - 0.25 ** 4) / 2, 14);
  });

  it('retains parallel-axis translation, product inertia, principal moments and mass/stiffness', () => {
    const section = calculateCompositeSectionProperties([
      { kind: 'boom', id: 'a', centerM: [1, 2], areaM2: 2, materialId: 'al' },
      { kind: 'boom', id: 'b', centerM: [3, 4], areaM2: 2, materialId: 'al' },
    ], materials, { referenceOriginM: [0, 0] });
    expect(section.centroidM).toEqual([2, 3]); expect(section.firstMomentOfArea).toEqual({ QxM3: 12, QzM3: 8 }); expect(section.centroidalInertia.IxxM4).toBeCloseTo(4, 14); expect(section.centroidalInertia.IzzM4).toBeCloseTo(4, 14); expect(section.centroidalInertia.IxzM4).toBeCloseTo(4, 14);
    expect(section.secondMomentOfArea.IxxM4).toBeCloseTo(40, 14); expect(section.secondMomentOfArea.IzzM4).toBeCloseTo(20, 14); expect(section.massPerUnitLengthKgM).toBeCloseTo(4 * 2700, 12); expect(section.axialStiffnessEAN).toBeCloseTo(4 * 70e9, 2); expect(section.principalMomentsM4.majorM4).toBeCloseTo(8, 14); expect(section.principalMomentsM4.minorM4).toBeCloseTo(0, 14);
  });

  it('calculates uniform and variable-material single-cell torsional rigidity', () => {
    const walls = (thicknessM: number, materialId = 'al') => [
      { id: 'top', startM: [0, 0] as const, endM: [2, 0] as const, thicknessM, materialId }, { id: 'right', startM: [2, 0] as const, endM: [2, 1] as const, thicknessM, materialId },
      { id: 'bottom', startM: [2, 1] as const, endM: [0, 1] as const, thicknessM, materialId }, { id: 'left', startM: [0, 1] as const, endM: [0, 0] as const, thicknessM, materialId },
    ];
    const uniform = calculateClosedCellTorsion(walls(0.01), materials); const expectedJ = 4 * 2 ** 2 / (6 / 0.01);
    expect(uniform.valid).toBe(true); expect(uniform.enclosedMedianAreaM2).toBe(2); expect(uniform.torsionConstantM4).toBeCloseTo(expectedJ, 14); expect(uniform.torsionalStiffnessNm2).toBeCloseTo(expectedJ * materials.get('al')!.shearModulusPa, 6);
    const variable = calculateClosedCellTorsion([{ ...walls(0.01)[0], thicknessM: 0.02 }, ...walls(0.01).slice(1).map((wall) => ({ ...wall, materialId: 'steel' }))], materials);
    expect(variable.valid).toBe(true); expect(variable.torsionConstantM4).toBeUndefined(); expect(variable.torsionalStiffnessNm2).toBeCloseTo(16 / (2 / (materials.get('al')!.shearModulusPa * 0.02) + 1 / (materials.get('steel')!.shearModulusPa * 0.01) * 4), 6);
  });
});
