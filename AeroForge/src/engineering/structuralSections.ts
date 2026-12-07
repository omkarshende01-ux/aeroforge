import type { ResolvedIsotropicMaterial } from './structuralMaterials';

export type SectionPoint = readonly [xM: number, zM: number];
export type StructuralPrimitive =
  | { kind: 'solid-rectangle'; id: string; centerM: SectionPoint; widthM: number; heightM: number; materialId: string }
  | { kind: 'hollow-rectangle'; id: string; centerM: SectionPoint; outerWidthM: number; outerHeightM: number; innerWidthM: number; innerHeightM: number; materialId: string }
  | { kind: 'circular'; id: string; centerM: SectionPoint; radiusM: number; materialId: string }
  | { kind: 'annular'; id: string; centerM: SectionPoint; outerRadiusM: number; innerRadiusM: number; materialId: string }
  | { kind: 'thin-plate'; id: string; startM: SectionPoint; endM: SectionPoint; thicknessM: number; materialId: string }
  | { kind: 'boom'; id: string; centerM: SectionPoint; areaM2: number; materialId: string };

export type ThinWallSegment = { id: string; startM: SectionPoint; endM: SectionPoint; thicknessM: number; materialId: string };
export type SectionInertia = { IxxM4: number; IzzM4: number; IxzM4: number };
export type SectionStiffness = { aboutXMNm2: number; aboutZNm2: number; productXZNm2: number };

export type ClosedCellTorsionResult = {
  valid: boolean;
  enclosedMedianAreaM2: number;
  torsionConstantM4?: number;
  torsionalStiffnessNm2?: number;
  warnings: string[];
  errors: string[];
  assumptions: string[];
};

export type StructuralSectionProperties = {
  valid: boolean;
  areaM2: number;
  centroidM: SectionPoint;
  firstMomentOfArea: { QxM3: number; QzM3: number };
  secondMomentOfArea: SectionInertia;
  centroidalInertia: SectionInertia;
  principalMomentsM4: { majorM4: number; minorM4: number };
  principalAxisAngleRad: number;
  massPerUnitLengthKgM: number;
  axialStiffnessEAN: number;
  bendingStiffness: SectionStiffness;
  elasticNeutralAxisM: SectionPoint;
  torsionConstantM4?: number;
  torsionalStiffnessNm2?: number;
  torsionMethod?: 'circular-saint-venant' | 'annular-saint-venant' | 'bredt-batho-single-cell';
  warnings: string[];
  errors: string[];
  assumptions: string[];
};

type PrimitiveProperties = { areaM2: number; centroidM: SectionPoint; centroidalInertia: SectionInertia; material: ResolvedIsotropicMaterial };
const tolerance = 1e-10;
const finite = (value: number): boolean => Number.isFinite(value);
const pointFinite = (point: SectionPoint): boolean => point.every(finite);
const distance = (a: SectionPoint, b: SectionPoint): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

function invalid(message: string): StructuralSectionProperties {
  return { valid: false, areaM2: 0, centroidM: [0, 0], firstMomentOfArea: { QxM3: 0, QzM3: 0 }, secondMomentOfArea: { IxxM4: 0, IzzM4: 0, IxzM4: 0 }, centroidalInertia: { IxxM4: 0, IzzM4: 0, IxzM4: 0 }, principalMomentsM4: { majorM4: 0, minorM4: 0 }, principalAxisAngleRad: 0, massPerUnitLengthKgM: 0, axialStiffnessEAN: 0, bendingStiffness: { aboutXMNm2: 0, aboutZNm2: 0, productXZNm2: 0 }, elasticNeutralAxisM: [0, 0], warnings: [], errors: [message], assumptions: [] };
}

function rectangleProperties(widthM: number, heightM: number, centerM: SectionPoint, material: ResolvedIsotropicMaterial): PrimitiveProperties | string {
  if (![widthM, heightM].every((value) => finite(value) && value > 0) || !pointFinite(centerM)) return 'Rectangle dimensions and center must be finite and positive.';
  return { areaM2: widthM * heightM, centroidM: centerM, centroidalInertia: { IxxM4: widthM * heightM ** 3 / 12, IzzM4: heightM * widthM ** 3 / 12, IxzM4: 0 }, material };
}

function plateProperties(startM: SectionPoint, endM: SectionPoint, thicknessM: number, material: ResolvedIsotropicMaterial): PrimitiveProperties | string {
  const lengthM = distance(startM, endM);
  if (!pointFinite(startM) || !pointFinite(endM) || !finite(thicknessM) || thicknessM <= 0 || lengthM <= tolerance) return 'Thin plate endpoints must be finite, distinct, and have positive thickness.';
  const theta = Math.atan2(endM[1] - startM[1], endM[0] - startM[0]); const c = Math.cos(theta); const s = Math.sin(theta);
  const aboutUM4 = lengthM * thicknessM ** 3 / 12; const aboutVM4 = thicknessM * lengthM ** 3 / 12;
  return { areaM2: lengthM * thicknessM, centroidM: [(startM[0] + endM[0]) / 2, (startM[1] + endM[1]) / 2], centroidalInertia: { IxxM4: aboutVM4 * s ** 2 + aboutUM4 * c ** 2, IzzM4: aboutVM4 * c ** 2 + aboutUM4 * s ** 2, IxzM4: (aboutVM4 - aboutUM4) * s * c }, material };
}

function primitiveProperties(primitive: StructuralPrimitive, materials: Map<string, ResolvedIsotropicMaterial>): PrimitiveProperties | string {
  const material = materials.get(primitive.materialId);
  if (!material) return `Structural member ${primitive.id} references unknown material "${primitive.materialId}".`;
  if (primitive.kind === 'solid-rectangle') return rectangleProperties(primitive.widthM, primitive.heightM, primitive.centerM, material);
  if (primitive.kind === 'thin-plate') return plateProperties(primitive.startM, primitive.endM, primitive.thicknessM, material);
  if (primitive.kind === 'boom') {
    if (!finite(primitive.areaM2) || primitive.areaM2 <= 0 || !pointFinite(primitive.centerM)) return 'Boom area and center must be finite and positive.';
    return { areaM2: primitive.areaM2, centroidM: primitive.centerM, centroidalInertia: { IxxM4: 0, IzzM4: 0, IxzM4: 0 }, material };
  }
  if (primitive.kind === 'hollow-rectangle') {
    const { outerWidthM, outerHeightM, innerWidthM, innerHeightM, centerM } = primitive;
    if (![outerWidthM, outerHeightM, innerWidthM, innerHeightM].every((value) => finite(value) && value > 0) || innerWidthM >= outerWidthM || innerHeightM >= outerHeightM || !pointFinite(centerM)) return 'Hollow rectangle requires positive inner dimensions smaller than the outer dimensions.';
    const outer = rectangleProperties(outerWidthM, outerHeightM, centerM, material) as PrimitiveProperties;
    const inner = rectangleProperties(innerWidthM, innerHeightM, centerM, material) as PrimitiveProperties;
    return { areaM2: outer.areaM2 - inner.areaM2, centroidM: centerM, centroidalInertia: { IxxM4: outer.centroidalInertia.IxxM4 - inner.centroidalInertia.IxxM4, IzzM4: outer.centroidalInertia.IzzM4 - inner.centroidalInertia.IzzM4, IxzM4: 0 }, material };
  }
  const { centerM } = primitive;
  if (!pointFinite(centerM)) return 'Circular-section center must be finite.';
  if (primitive.kind === 'circular') {
    if (!finite(primitive.radiusM) || primitive.radiusM <= 0) return 'Circular-section radius must be positive and finite.';
    const radius = primitive.radiusM; return { areaM2: Math.PI * radius ** 2, centroidM: centerM, centroidalInertia: { IxxM4: Math.PI * radius ** 4 / 4, IzzM4: Math.PI * radius ** 4 / 4, IxzM4: 0 }, material };
  }
  if (![primitive.outerRadiusM, primitive.innerRadiusM].every((value) => finite(value) && value > 0) || primitive.innerRadiusM >= primitive.outerRadiusM) return 'Annular-section radii must be positive with inner radius smaller than outer radius.';
  const outer = primitive.outerRadiusM; const inner = primitive.innerRadiusM;
  return { areaM2: Math.PI * (outer ** 2 - inner ** 2), centroidM: centerM, centroidalInertia: { IxxM4: Math.PI * (outer ** 4 - inner ** 4) / 4, IzzM4: Math.PI * (outer ** 4 - inner ** 4) / 4, IxzM4: 0 }, material };
}

export function calculateClosedCellTorsion(walls: readonly ThinWallSegment[], materials: Map<string, ResolvedIsotropicMaterial>): ClosedCellTorsionResult {
  const errors: string[] = []; const warnings: string[] = []; const assumptions = ['Thin-wall, single-cell, closed median-line path.', 'Uniform shear flow around the cell and Saint-Venant torsion are assumed.', 'Local wall thickness and shear modulus may vary by wall; no shear-center inference is made.'];
  if (walls.length < 3) return { valid: false, enclosedMedianAreaM2: 0, warnings, errors: ['A closed cell requires at least three wall segments.'], assumptions };
  for (const wall of walls) {
    const material = materials.get(wall.materialId); const lengthM = distance(wall.startM, wall.endM);
    if (!material) errors.push(`Closed-cell wall ${wall.id} references unknown material "${wall.materialId}".`);
    if (!pointFinite(wall.startM) || !pointFinite(wall.endM) || lengthM <= tolerance) errors.push(`Closed-cell wall ${wall.id} must have finite, nonzero length.`);
    if (!finite(wall.thicknessM) || wall.thicknessM <= 0) errors.push(`Closed-cell wall ${wall.id} thickness must be positive and finite.`);
    if (finite(wall.thicknessM) && lengthM > tolerance && wall.thicknessM >= 0.1 * lengthM) errors.push(`Closed-cell wall ${wall.id} violates the thin-wall thickness-to-length limit.`);
  }
  for (let index = 0; index < walls.length; index += 1) {
    const next = walls[(index + 1) % walls.length];
    if (distance(walls[index].endM, next.startM) > 1e-8) errors.push('Closed-cell wall segments must form one ordered closed loop.');
  }
  if (errors.length) return { valid: false, enclosedMedianAreaM2: 0, warnings, errors, assumptions };
  const area2 = walls.reduce((sum, wall) => sum + wall.startM[0] * wall.endM[1] - wall.endM[0] * wall.startM[1], 0);
  const enclosedMedianAreaM2 = Math.abs(area2) / 2;
  if (!finite(enclosedMedianAreaM2) || enclosedMedianAreaM2 <= tolerance) return { valid: false, enclosedMedianAreaM2: 0, warnings, errors: ['Closed-cell median-line area must be positive and finite.'], assumptions };
  const resistance = walls.reduce((sum, wall) => sum + distance(wall.startM, wall.endM) / (materials.get(wall.materialId)!.shearModulusPa * wall.thicknessM), 0);
  const geometricResistance = walls.reduce((sum, wall) => sum + distance(wall.startM, wall.endM) / wall.thicknessM, 0);
  const shearModuli = new Set(walls.map((wall) => materials.get(wall.materialId)!.shearModulusPa));
  const torsionalStiffnessNm2 = 4 * enclosedMedianAreaM2 ** 2 / resistance;
  const result: ClosedCellTorsionResult = { valid: true, enclosedMedianAreaM2, torsionalStiffnessNm2, warnings, errors, assumptions };
  if (shearModuli.size === 1) result.torsionConstantM4 = 4 * enclosedMedianAreaM2 ** 2 / geometricResistance;
  else warnings.push('Variable material shear modulus is supported through direct GJ; no universal Saint-Venant J is reported.');
  return result;
}

export function calculateCompositeSectionProperties(members: readonly StructuralPrimitive[], materials: Map<string, ResolvedIsotropicMaterial>, options: { referenceOriginM?: SectionPoint; closedCellTorsion?: ClosedCellTorsionResult } = {}): StructuralSectionProperties {
  if (!members.length) return invalid('A composite section requires at least one member.');
  const errors: string[] = []; const warnings: string[] = []; const assumptions: string[] = [];
  const items: PrimitiveProperties[] = [];
  for (const member of members) { const properties = primitiveProperties(member, materials); if (typeof properties === 'string') errors.push(properties); else items.push(properties); }
  if (errors.length) return { ...invalid(errors.join(' ')), errors, warnings, assumptions };
  const areaM2 = items.reduce((sum, item) => sum + item.areaM2, 0);
  if (!finite(areaM2) || areaM2 <= 0) return invalid('Composite section area must be positive and finite.');
  const centroidM: SectionPoint = [items.reduce((sum, item) => sum + item.areaM2 * item.centroidM[0], 0) / areaM2, items.reduce((sum, item) => sum + item.areaM2 * item.centroidM[1], 0) / areaM2];
  const centroidalInertia = items.reduce<SectionInertia>((sum, item) => { const dx = item.centroidM[0] - centroidM[0]; const dz = item.centroidM[1] - centroidM[1]; return { IxxM4: sum.IxxM4 + item.centroidalInertia.IxxM4 + item.areaM2 * dz ** 2, IzzM4: sum.IzzM4 + item.centroidalInertia.IzzM4 + item.areaM2 * dx ** 2, IxzM4: sum.IxzM4 + item.centroidalInertia.IxzM4 + item.areaM2 * dx * dz }; }, { IxxM4: 0, IzzM4: 0, IxzM4: 0 });
  const referenceOriginM = options.referenceOriginM ?? [0, 0]; const secondMomentOfArea: SectionInertia = { IxxM4: centroidalInertia.IxxM4 + areaM2 * (centroidM[1] - referenceOriginM[1]) ** 2, IzzM4: centroidalInertia.IzzM4 + areaM2 * (centroidM[0] - referenceOriginM[0]) ** 2, IxzM4: centroidalInertia.IxzM4 + areaM2 * (centroidM[0] - referenceOriginM[0]) * (centroidM[1] - referenceOriginM[1]) };
  const firstMomentOfArea = { QxM3: areaM2 * (centroidM[1] - referenceOriginM[1]), QzM3: areaM2 * (centroidM[0] - referenceOriginM[0]) };
  const average = (centroidalInertia.IxxM4 + centroidalInertia.IzzM4) / 2; const radius = Math.hypot((centroidalInertia.IxxM4 - centroidalInertia.IzzM4) / 2, centroidalInertia.IxzM4); const principalMomentsM4 = { majorM4: average + radius, minorM4: average - radius }; const principalAxisAngleRad = 0.5 * Math.atan2(-2 * centroidalInertia.IxzM4, centroidalInertia.IxxM4 - centroidalInertia.IzzM4);
  let axialStiffnessEAN = 0; let k01 = 0; let k02 = 0; let k11 = 0; let k22 = 0; let k12 = 0; let massPerUnitLengthKgM = 0;
  for (const item of items) {
    const dx = item.centroidM[0] - centroidM[0]; const dz = item.centroidM[1] - centroidM[1]; const E = item.material.youngsModulusPa; const EA = E * item.areaM2;
    axialStiffnessEAN += EA; k01 += -EA * dz; k02 += EA * dx; k11 += E * (item.centroidalInertia.IxxM4 + item.areaM2 * dz ** 2); k22 += E * (item.centroidalInertia.IzzM4 + item.areaM2 * dx ** 2); k12 += -E * (item.centroidalInertia.IxzM4 + item.areaM2 * dx * dz); massPerUnitLengthKgM += item.areaM2 * item.material.densityKgM3;
  }
  const bendingStiffness: SectionStiffness = { aboutXMNm2: k11 - k01 ** 2 / axialStiffnessEAN, aboutZNm2: k22 - k02 ** 2 / axialStiffnessEAN, productXZNm2: -(k12 - k01 * k02 / axialStiffnessEAN) };
  // k01/k02 are formed about the section centroid, so convert the elastic
  // neutral-axis offset back into the absolute section coordinate system used
  // by member geometry and beam station positions.
  const elasticNeutralAxisM: SectionPoint = [centroidM[0] + k02 / axialStiffnessEAN, centroidM[1] - k01 / axialStiffnessEAN];
  let torsionConstantM4 = options.closedCellTorsion?.torsionConstantM4; let torsionalStiffnessNm2 = options.closedCellTorsion?.torsionalStiffnessNm2; let torsionMethod: StructuralSectionProperties['torsionMethod'];
  if (options.closedCellTorsion) { warnings.push(...options.closedCellTorsion.warnings); errors.push(...options.closedCellTorsion.errors); assumptions.push(...options.closedCellTorsion.assumptions); torsionMethod = 'bredt-batho-single-cell'; }
  else if (members.length === 1 && members[0].kind === 'circular') { torsionConstantM4 = Math.PI * members[0].radiusM ** 4 / 2; torsionalStiffnessNm2 = items[0].material.shearModulusPa * torsionConstantM4; torsionMethod = 'circular-saint-venant'; }
  else if (members.length === 1 && members[0].kind === 'annular') { torsionConstantM4 = Math.PI * (members[0].outerRadiusM ** 4 - members[0].innerRadiusM ** 4) / 2; torsionalStiffnessNm2 = items[0].material.shearModulusPa * torsionConstantM4; torsionMethod = 'annular-saint-venant'; }
  if (!torsionMethod) assumptions.push('No torsional rigidity is reported for open or unsupported noncircular sections.');
  return { valid: errors.length === 0, areaM2, centroidM, firstMomentOfArea, secondMomentOfArea, centroidalInertia, principalMomentsM4, principalAxisAngleRad, massPerUnitLengthKgM, axialStiffnessEAN, bendingStiffness, elasticNeutralAxisM, torsionConstantM4, torsionalStiffnessNm2, torsionMethod, warnings, errors, assumptions };
}
