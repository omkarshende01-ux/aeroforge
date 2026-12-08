import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModels } from './structuralDefaults';
import { calculateStructuralMass } from './structuralMass';

describe('M8.7 structural mass integration', () => {
  it('integrates both mirrored physical branches and preserves a zero lateral CG', () => {
    const models = createDefaultStructuralModels(defaultDesign);
    const result = calculateStructuralMass({ design: structuredClone(defaultDesign), structuralModels: models, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1 });
    expect(result.status).toBe('valid');
    expect(result.totalMassKg).toBeGreaterThan(0);
    expect(result.branches.port.massKg).toBeCloseTo(result.branches.starboard.massKg, 10);
    expect(result.centerOfMassM?.[1]).toBeCloseTo(0, 12);
    expect(Object.keys(result.materialMassKg)).toEqual([DEFAULT_STRUCTURAL_MATERIAL.id]);
    expect(result.segments.length).toBeGreaterThan(0);
  });

  it('separates mixed member materials without double-counting the structural members', () => {
    const second = { ...DEFAULT_STRUCTURAL_MATERIAL, id: 'm8-7-secondary', name: 'Secondary screening alloy', densityKgM3: 1000 };
    const models = createDefaultStructuralModels(defaultDesign);
    models.port.stations = models.port.stations.map((station) => ({ ...station, stringers: [{ id: 'upper-1', surface: 'upper' as const, chordFraction: 0.4, areaM2: 0.0001, materialId: second.id }] }));
    models.starboard.stations = models.starboard.stations.map((station) => ({ ...station, stringers: [{ id: 'upper-1', surface: 'upper' as const, chordFraction: 0.4, areaM2: 0.0001, materialId: second.id }] }));
    const result = calculateStructuralMass({ design: structuredClone(defaultDesign), structuralModels: models, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL, second], structuralRevision: 2, materialRevision: 2 });
    expect(result.status).toBe('valid');
    expect(result.materialMassKg[second.id]).toBeGreaterThan(0);
    expect(result.materialMassKg[DEFAULT_STRUCTURAL_MATERIAL.id] + result.materialMassKg[second.id]).toBeCloseTo(result.totalMassKg, 10);
    expect(result.branches.port.memberMassKg['stringer-upper-1']).toBeGreaterThan(0);
  });

  it('rejects a nonphysical density instead of inventing a mass', () => {
    const result = calculateStructuralMass({ design: structuredClone(defaultDesign), structuralModels: createDefaultStructuralModels(defaultDesign), structuralMaterials: [{ ...DEFAULT_STRUCTURAL_MATERIAL, densityKgM3: 0 }], structuralRevision: 1, materialRevision: 1 });
    expect(result.status).toBe('invalid');
    expect(result.totalMassKg).toBe(0);
    expect(result.warnings.join(' ')).toMatch(/density/i);
  });

  it('rejects stale structural geometry rather than integrating against a different aircraft revision', () => {
    const models = createDefaultStructuralModels(defaultDesign);
    models.port.parentGeometryRevision = defaultDesign.revision + 1;
    const result = calculateStructuralMass({ design: structuredClone(defaultDesign), structuralModels: models, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1 });
    expect(result.status).toBe('invalid');
    expect(result.warnings.join(' ')).toMatch(/stale|revision/i);
  });
});
