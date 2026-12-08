import type { AirfoilLibrary } from '../domain/airfoilData';
import type { AircraftDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from '../domain/structures';
import type { StructuralMassBranch, StructuralMassResult, StructuralMassSegment } from '../domain/structuralMass';
import type { StructuralBranchId } from '../domain/structuralLoads';
import type { VortexVector3 } from '../domain/vortexElements';
import { resolveIsotropicMaterial } from './structuralMaterials';
import { evaluateWingBoxStation, structuralBranchSign } from './structuralWingBox';

const nodes4 = [-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526];
const weights4 = [0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538];
const add = (a: VortexVector3, b: VortexVector3): VortexVector3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: VortexVector3, k: number): VortexVector3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: VortexVector3): number => Math.hypot(a[0], a[1], a[2]);
const finite = (value: number): boolean => Number.isFinite(value);

type Position = VortexVector3;
type Inputs = {
  design: AircraftDesign;
  structuralModels: Record<StructuralBranchId, StructuralGeometryModel>;
  structuralMaterials: readonly IsotropicStructuralMaterial[];
  structuralRevision: number;
  materialRevision: number;
  airfoilLibrary?: AirfoilLibrary;
  integrationOrder?: 4;
};

function position(model: StructuralGeometryModel, spanPositionM: number, centerM: readonly [number, number]): Position {
  return [centerM[0], structuralBranchSign(model) * spanPositionM, centerM[1]];
}

function invalid(inputs: Inputs, errors: string[], warnings: string[] = []): StructuralMassResult {
  return { modelVersion: 1, id: `m8-7-structural-mass-${inputs.design.revision}-${inputs.structuralRevision}-${inputs.materialRevision}`, status: 'invalid', designRevision: inputs.design.revision, structuralRevision: inputs.structuralRevision, materialRevision: inputs.materialRevision, integrationOrder: inputs.integrationOrder ?? 4, segments: [], branches: { port: { branchId: 'port', massKg: 0, sectionMassPerLengthKgM: [], memberMassKg: {} }, starboard: { branchId: 'starboard', massKg: 0, sectionMassPerLengthKgM: [], memberMassKg: {} } }, totalMassKg: 0, materialMassKg: {}, warnings: [...warnings, ...errors], limitations: [], assumptions: [] };
}

export function calculateStructuralMass(inputs: Inputs): StructuralMassResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const resolved = new Map<string, IsotropicStructuralMaterial>();
  for (const material of inputs.structuralMaterials) {
    const checked = resolveIsotropicMaterial(material);
    warnings.push(...checked.validation.warnings.map((item) => `${material.id}: ${item}`));
    if (!checked.material) errors.push(...checked.validation.errors.map((item) => `${material.id}: ${item}`));
    else if (resolved.has(material.id)) errors.push(`Duplicate structural material id "${material.id}".`);
    else resolved.set(material.id, checked.material);
  }
  if (errors.length) return invalid(inputs, errors, warnings);
  const segments: StructuralMassSegment[] = [];
  const branches = {} as Record<StructuralBranchId, StructuralMassBranch>;
  const materialMassKg: Record<string, number> = {};
  let totalMassKg = 0;
  let totalFirstMoment: VortexVector3 = [0, 0, 0];
  for (const branchId of ['port', 'starboard'] as const) {
    const model = inputs.structuralModels[branchId];
    const branchSegments: StructuralMassSegment[] = [];
    const memberMassKg: Record<string, number> = {};
    let branchMassKg = 0;
    let branchFirstMoment: VortexVector3 = [0, 0, 0];
    const sectionMassPerLengthKgM: Array<{ spanPositionM: number; massPerLengthKgM: number }> = [];
    for (const station of model.stations) {
      const evaluated = evaluateWingBoxStation(model, inputs.design, inputs.structuralMaterials, station.spanPositionM, inputs.airfoilLibrary);
      if (!evaluated.valid || !evaluated.members) errors.push(`${branchId} station ${station.id}: ${evaluated.errors.join(' ')}`);
      else sectionMassPerLengthKgM.push({ spanPositionM: station.spanPositionM, massPerLengthKgM: evaluated.members.reduce((sum, member) => sum + member.areaM2 * (resolved.get(member.materialId)?.densityKgM3 ?? 0), 0) });
    }
    for (let interval = 0; interval < model.stations.length - 1; interval += 1) {
      const s0 = model.stations[interval].spanPositionM; const s1 = model.stations[interval + 1].spanPositionM; const half = (s1 - s0) / 2; const mid = (s0 + s1) / 2;
      const lower = evaluateWingBoxStation(model, inputs.design, inputs.structuralMaterials, s0, inputs.airfoilLibrary);
      const upper = evaluateWingBoxStation(model, inputs.design, inputs.structuralMaterials, s1, inputs.airfoilLibrary);
      if (!lower.members || !upper.members || !lower.valid || !upper.valid) continue;
      const lowerById = new Map(lower.members.map((member) => [member.id, member])); const upperById = new Map(upper.members.map((member) => [member.id, member]));
      for (const xi of nodes4) {
        const span = mid + half * xi; const section = evaluateWingBoxStation(model, inputs.design, inputs.structuralMaterials, span, inputs.airfoilLibrary);
        if (!section.members || !section.valid) { errors.push(`${branchId} span ${span}: ${section.errors.join(' ')}`); continue; }
        const weight = half * weights4[nodes4.indexOf(xi)];
        for (const member of section.members) {
          const material = resolved.get(member.materialId); const a = lowerById.get(member.id); const b = upperById.get(member.id);
          if (!material || !a || !b) { errors.push(`${branchId} interval ${s0}-${s1}: member topology changed for ${member.id}.`); continue; }
          const p0 = position(model, s0, a.centerM); const p1 = position(model, s1, b.centerM); const lengthScale = norm(scale([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], 1 / (s1 - s0)));
          const massKg = weight * member.areaM2 * material.densityKgM3 * lengthScale;
          const centroidM = position(model, span, member.centerM);
          if (!finite(massKg) || massKg < 0) { errors.push(`Non-finite structural mass for ${branchId}/${member.id}.`); continue; }
          const segment: StructuralMassSegment = { id: `${branchId}:${member.id}:${s0}:${s1}:${xi}`, branchId, memberId: member.id, role: member.role, materialId: member.materialId, spanStartM: s0, spanEndM: s1, lengthM: weight * lengthScale, areaM2: member.areaM2, densityKgM3: material.densityKgM3, massKg, centroidM };
          branchSegments.push(segment); segments.push(segment); branchMassKg += massKg; totalMassKg += massKg; branchFirstMoment = add(branchFirstMoment, scale(centroidM, massKg)); totalFirstMoment = add(totalFirstMoment, scale(centroidM, massKg)); memberMassKg[member.id] = (memberMassKg[member.id] ?? 0) + massKg; materialMassKg[member.materialId] = (materialMassKg[member.materialId] ?? 0) + massKg;
        }
      }
    }
    branches[branchId] = { branchId, massKg: branchMassKg, centerOfMassM: branchMassKg > 0 ? scale(branchFirstMoment, 1 / branchMassKg) : undefined, sectionMassPerLengthKgM, memberMassKg };
  }
  if (errors.length) return invalid(inputs, errors, warnings);
  return { modelVersion: 1, id: `m8-7-structural-mass-${inputs.design.revision}-${inputs.structuralRevision}-${inputs.materialRevision}`, status: 'valid', designRevision: inputs.design.revision, structuralRevision: inputs.structuralRevision, materialRevision: inputs.materialRevision, integrationOrder: 4, segments, branches, totalMassKg, centerOfMassM: totalMassKg > 0 ? scale(totalFirstMoment, 1 / totalMassKg) : undefined, materialMassKg, warnings, limitations: ['This is the modeled main-wing structural mass only; omitted fasteners, fittings, systems and non-modeled aircraft masses are not invented.'], assumptions: ['Each member area is a physical cross-sectional area and is counted once.', 'Member centerlines follow the evaluated structural section and include sweep, dihedral and branch side in physical length.', 'Four-point Gauss-Legendre quadrature is used over each structural interval.'] };
}
