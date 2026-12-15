import { describe, expect, it } from 'vitest';
import type { IsotropicStructuralMaterial } from '../domain/structures';
import { resolveIsotropicMaterial, validateIsotropicMaterial } from './structuralMaterials';

const material = (overrides: Partial<IsotropicStructuralMaterial> = {}): IsotropicStructuralMaterial => ({
  modelVersion: 1, id: 'user-al-1', name: 'User supplied isotropic material', classification: 'metal', densityKgM3: 2700,
  youngsModulusPa: 70e9, poissonRatio: 0.3, provenance: { kind: 'user-supplied', sourceName: 'owner input', notes: 'Illustrative engineering value; not a certified allowable.' },
  validityStatus: 'incomplete', assumptions: ['Linear elastic isotropic behavior in the declared temperature range.'], warnings: [], ...overrides,
});

describe('M8.1 isotropic material contracts', () => {
  it('derives shear modulus from E and Poisson ratio without inventing strengths', () => {
    const resolved = resolveIsotropicMaterial(material());
    expect(resolved.validation.valid).toBe(true); expect(resolved.material?.shearModulusPa).toBeCloseTo(70e9 / (2 * 1.3), 8); expect(resolved.material?.shearModulusSource).toBe('derived');
    expect(resolved.material?.tensileYieldStrengthPa).toBeUndefined(); expect(resolved.validation.warnings.some((warning) => warning.includes('absent strengths'))).toBe(true);
  });

  it('rejects inconsistent isotropic properties and invalid Poisson ratio', () => {
    expect(validateIsotropicMaterial(material({ shearModulusPa: 20e9 })).valid).toBe(false);
    expect(validateIsotropicMaterial(material({ poissonRatio: 0.5 })).errors.join(' ')).toContain('Poisson ratio');
  });

  it('retains provenance class distinctions and does not call typical values certified allowables', () => {
    const result = validateIsotropicMaterial(material({ provenance: { kind: 'published', sourceName: 'published typical table', citation: 'Example citation' }, validityStatus: 'valid', warnings: ['Typical values; certification excluded.'] }));
    expect(result.valid).toBe(true); expect(result.warnings).toContain('Typical values; certification excluded.');
  });
});
