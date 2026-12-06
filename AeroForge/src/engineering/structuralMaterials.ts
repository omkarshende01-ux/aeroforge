import type { IsotropicStructuralMaterial } from '../domain/structures';
import { STRUCTURAL_MATERIAL_MODEL_VERSION } from '../domain/structures';

const consistencyTolerance = 1e-6;

export type MaterialValidation = { valid: boolean; errors: string[]; warnings: string[] };
export type ResolvedIsotropicMaterial = IsotropicStructuralMaterial & {
  shearModulusPa: number;
  shearModulusSource: 'provided' | 'derived';
};

const finitePositive = (value: number | undefined): boolean => value === undefined || (Number.isFinite(value) && value > 0);

export function validateIsotropicMaterial(material: IsotropicStructuralMaterial): MaterialValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (material.modelVersion !== STRUCTURAL_MATERIAL_MODEL_VERSION) errors.push(`Unsupported structural material model version ${String(material.modelVersion)}.`);
  if (!material.id.trim()) errors.push('Material id must be nonempty.');
  if (!material.name.trim()) errors.push('Material name must be nonempty.');
  if (!Number.isFinite(material.densityKgM3) || material.densityKgM3 <= 0) errors.push('Material density must be positive and finite.');
  if (!Number.isFinite(material.youngsModulusPa) || material.youngsModulusPa <= 0) errors.push("Young's modulus must be positive and finite.");
  if (!Number.isFinite(material.poissonRatio) || material.poissonRatio <= -1 || material.poissonRatio >= 0.5) errors.push('Poisson ratio must lie strictly between -1 and 0.5 for a stable isotropic elastic material.');
  if (!finitePositive(material.shearModulusPa)) errors.push('Provided shear modulus must be positive and finite.');
  const derivedShearModulusPa = material.youngsModulusPa / (2 * (1 + material.poissonRatio));
  if (material.shearModulusPa !== undefined && Number.isFinite(derivedShearModulusPa)) {
    const relativeError = Math.abs(material.shearModulusPa - derivedShearModulusPa) / derivedShearModulusPa;
    if (relativeError > consistencyTolerance) errors.push(`Shear modulus is inconsistent with E/[2(1+nu)] by ${relativeError}.`);
  }
  for (const [label, value] of [
    ['tensile yield strength', material.tensileYieldStrengthPa],
    ['compressive yield strength', material.compressiveYieldStrengthPa],
    ['ultimate tensile strength', material.ultimateTensileStrengthPa],
    ['ultimate compressive strength', material.ultimateCompressiveStrengthPa],
    ['shear allowable', material.shearAllowablePa],
  ] as const) if (!finitePositive(value)) errors.push(`${label} must be positive and finite when supplied.`);
  if (!material.provenance.sourceName.trim()) errors.push('Material provenance requires a nonempty source name.');
  if (material.validityStatus === 'invalid') errors.push('Material is explicitly marked invalid.');
  if (material.validityStatus === 'incomplete') warnings.push('Material is incomplete; absent strengths remain unavailable and are not inferred.');
  if (material.validityStatus === 'illustrative' || material.provenance.kind === 'illustrative') warnings.push('Material properties are illustrative and are not certified design allowables.');
  if (material.warnings.length) warnings.push(...material.warnings);
  return { valid: errors.length === 0, errors, warnings };
}

export function resolveIsotropicMaterial(material: IsotropicStructuralMaterial): { material?: ResolvedIsotropicMaterial; validation: MaterialValidation } {
  const validation = validateIsotropicMaterial(material);
  if (!validation.valid) return { validation };
  const derivedShearModulusPa = material.youngsModulusPa / (2 * (1 + material.poissonRatio));
  return {
    material: {
      ...material,
      shearModulusPa: material.shearModulusPa ?? derivedShearModulusPa,
      shearModulusSource: material.shearModulusPa === undefined ? 'derived' : 'provided',
    },
    validation,
  };
}

export function materialMap(materials: readonly IsotropicStructuralMaterial[]): Map<string, ResolvedIsotropicMaterial> {
  const resolved = new Map<string, ResolvedIsotropicMaterial>();
  for (const material of materials) {
    const result = resolveIsotropicMaterial(material);
    if (result.material) {
      if (resolved.has(material.id)) throw new RangeError(`Duplicate structural material id "${material.id}".`);
      resolved.set(material.id, result.material);
    }
  }
  return resolved;
}
