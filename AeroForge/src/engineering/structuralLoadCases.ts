import type { AircraftDesign } from '../domain/types';
import type { StructuralGeometryModel } from '../domain/structures';
import type { IntegratedStructuralLoadCase, StructuralConcentratedMass, StructuralLoadCaseDefinition, StructuralLoadContribution, StructuralMassResult } from '../domain/structuralMass';
import type { StructuralBranchId, StructuralBranchLoad, StructuralLoadCase, StructuralLoadSource, StructuralStationLoad, StructuralWrenchTotals } from '../domain/structuralLoads';
import type { VortexVector3 } from '../domain/vortexElements';
import { addVector3, crossVector3, magnitudeVector3, scaleVector3, subtractVector3 } from './vector3';

const zero = (): VortexVector3 => [0, 0, 0];
const sum = (a: VortexVector3, b: VortexVector3): VortexVector3 => addVector3(a, b);
const scaled = (a: VortexVector3, k: number): VortexVector3 => scaleVector3(a, k);
const vecNorm = (a: VortexVector3): number => magnitudeVector3(a);
const sourceKind = (kind: StructuralLoadContribution['sourceKind']): StructuralLoadSource['kind'] => kind === 'aerodynamic' ? 'inviscid-physical-edge' : kind;

function scaleBranch(branch: StructuralBranchLoad, factor: number): StructuralBranchLoad {
  return { ...branch, stationLoads: branch.stationLoads.map((load) => ({ ...load, forceN: scaled(load.forceN, factor), equivalentCoupleNm: scaled(load.equivalentCoupleNm, factor), momentNmAboutReference: scaled(load.momentNmAboutReference, factor), localForceN: { chordwise: load.localForceN.chordwise * factor, spanwise: load.localForceN.spanwise * factor, normal: load.localForceN.normal * factor }, localMomentNm: { chordwise: load.localMomentNm.chordwise * factor, spanwise: load.localMomentNm.spanwise * factor, normal: load.localMomentNm.normal * factor } })), intervalLoads: branch.intervalLoads.map((load) => ({ ...load, forceN: scaled(load.forceN, factor), equivalentCoupleNm: scaled(load.equivalentCoupleNm, factor), momentNmAboutReference: scaled(load.momentNmAboutReference, factor), forceDensityNPerM: scaled(load.forceDensityNPerM, factor), coupleDensityNmPerM: scaled(load.coupleDensityNmPerM, factor) })), sourceLoads: branch.sourceLoads.map((load) => ({ ...load, forceN: scaled(load.forceN, factor), momentNmAboutReference: scaled(load.momentNmAboutReference, factor) })) };
}

function addSourceToBranch(branch: StructuralBranchLoad, source: StructuralLoadSource, referencePointM: VortexVector3): void {
  const stations = branch.stationLoads; const first = stations[0]; const last = stations.at(-1);
  if (!first || !last || source.branchSpanCoordinateM < first.spanPositionM - 1e-8 || source.branchSpanCoordinateM > last.spanPositionM + 1e-8) throw new RangeError(`Load source ${source.id} lies outside the ${branch.branchId} structural span.`);
  let lower = first; let upper = last;
  for (let index = 0; index < stations.length - 1; index += 1) if (source.branchSpanCoordinateM <= stations[index + 1].spanPositionM + 1e-8) { lower = stations[index]; upper = stations[index + 1]; break; }
  const denominator = upper.spanPositionM - lower.spanPositionM; const fraction = Math.abs(denominator) < 1e-12 ? 0 : Math.max(0, Math.min(1, (source.branchSpanCoordinateM - lower.spanPositionM) / denominator));
  const weights: Array<[StructuralStationLoad, number]> = [[lower, 1 - fraction]]; if (upper !== lower) weights.push([upper, fraction]);
  const nodalMoment = weights.reduce<VortexVector3>((total, [station, weight]) => sum(total, scaled(crossVector3(subtractVector3(station.applicationPositionM, referencePointM), scaled(source.forceN, weight)), 1)), zero());
  const couple = subtractVector3(source.momentNmAboutReference, nodalMoment);
  for (const [station, weight] of weights) {
    const force = scaled(source.forceN, weight); const stationCouple = scaled(couple, weight);
    station.forceN = sum(station.forceN, force); station.equivalentCoupleNm = sum(station.equivalentCoupleNm, stationCouple); station.momentNmAboutReference = sum(station.momentNmAboutReference, sum(crossVector3(subtractVector3(station.applicationPositionM, referencePointM), force), stationCouple));
    station.localForceN = { chordwise: station.localForceN.chordwise + force[0], spanwise: station.localForceN.spanwise + force[1], normal: station.localForceN.normal + force[2] };
    station.localMomentNm = { chordwise: station.localMomentNm.chordwise + stationCouple[0], spanwise: station.localMomentNm.spanwise + stationCouple[1], normal: station.localMomentNm.normal + stationCouple[2] }; station.sourceContributionCount += 1;
  }
  branch.sourceLoads.push(source);
}

function contributionSource(id: string, kind: StructuralLoadContribution['sourceKind'], branchId: StructuralBranchId, positionM: VortexVector3, forceN: VortexVector3, momentNmAboutReference: VortexVector3, referencePointM: VortexVector3, spanPositionM: number, massKg: number, accelerationMps2: VortexVector3): StructuralLoadContribution {
  return { id, sourceKind: kind, kind: sourceKind(kind), branchId, sourcePositionM: positionM, sourceReferencePointM: referencePointM, forceN, momentNmAboutReference, branchSpanCoordinateM: spanPositionM, allocationFraction: 1, polarDatasetIds: [], provenance: [], massKg, accelerationMps2 };
}

function diagnostics(branches: Record<StructuralBranchId, StructuralBranchLoad>, referencePointM: VortexVector3, base: StructuralLoadCase['diagnostics']): StructuralLoadCase['diagnostics'] {
  const sources = [...branches.port.sourceLoads, ...branches.starboard.sourceLoads]; const sourceForce = sources.reduce((total, item) => sum(total, item.forceN), zero()); const sourceMoment = sources.reduce((total, item) => sum(total, item.momentNmAboutReference), zero());
  const branchTotals = (branch: StructuralBranchLoad): StructuralWrenchTotals => ({ forceN: branch.stationLoads.reduce((total, item) => sum(total, item.forceN), zero()), momentNmAboutReference: branch.stationLoads.reduce((total, item) => sum(total, item.momentNmAboutReference), zero()) });
  const port = branchTotals(branches.port); const starboard = branchTotals(branches.starboard); const target = { forceN: sum(port.forceN, starboard.forceN), momentNmAboutReference: sum(port.momentNmAboutReference, starboard.momentNmAboutReference) }; const residualForceN = subtractVector3(target.forceN, sourceForce); const residualMomentNm = subtractVector3(target.momentNmAboutReference, sourceMoment); const forceScaleN = Math.max(1, ...sources.map((item) => vecNorm(item.forceN))); const momentScaleNm = Math.max(1, ...sources.map((item) => vecNorm(item.momentNmAboutReference)), vecNorm(referencePointM));
  return { ...base, source: { forceN: sourceForce, momentNmAboutReference: sourceMoment }, target, residualForceN, residualMomentNm, forceResidualNormN: vecNorm(residualForceN), momentResidualNormNm: vecNorm(residualMomentNm), forceScaleN, momentScaleNm, normalizedForceResidual: vecNorm(residualForceN) / forceScaleN, normalizedMomentResidual: vecNorm(residualMomentNm) / momentScaleNm, sourceContributionCount: sources.length, transferredContributionCount: sources.length, unmappedContributionCount: 0, rejectedContributionCount: 0, mappingValid: vecNorm(residualForceN) <= 1e-9 * forceScaleN && vecNorm(residualMomentNm) <= 1e-9 * momentScaleNm, port, starboard };
}

function addMassSources(branches: Record<StructuralBranchId, StructuralBranchLoad>, mass: StructuralMassResult, definition: StructuralLoadCaseDefinition, referencePointM: VortexVector3, warnings: string[]): StructuralLoadContribution[] {
  const contributions: StructuralLoadContribution[] = []; const gravity = definition.gravityVectorMps2 ?? [0, 0, -9.80665] as VortexVector3; const acceleration = definition.inertialAccelerationMps2 ?? [0, 0, 0] as VortexVector3; const useGravity = definition.kind === 'self-weight' || definition.kind === 'aero-plus-self-weight' || definition.kind === 'combined' || definition.kind === 'positive-load-factor' || definition.kind === 'negative-load-factor'; const useInertia = definition.kind === 'inertial' || definition.kind === 'combined'; const loadFactor = definition.normalLoadFactor ?? (definition.kind === 'negative-load-factor' ? -1 : 1); const add = (kind: StructuralLoadContribution['sourceKind'], branchId: StructuralBranchId, positionM: VortexVector3, span: number, massKg: number, accelerationMps2: VortexVector3) => { const force = scaled(accelerationMps2, massKg); const moment = crossVector3(subtractVector3(positionM, referencePointM), force); const source = contributionSource(`${kind}:${branchId}:${contributions.length}`, kind, branchId, positionM, force, moment, referencePointM, span, massKg, accelerationMps2); addSourceToBranch(branches[branchId], source, referencePointM); contributions.push(source); };
  if (useGravity && definition.includeStructuralMass !== false) for (const segment of mass.segments) add('structural-gravity', segment.branchId, segment.centroidM, (segment.spanStartM + segment.spanEndM) / 2, segment.massKg, scaled(gravity, loadFactor));
  if (useInertia && vecNorm(acceleration) > 0) for (const segment of mass.segments) add('structural-inertia', segment.branchId, segment.centroidM, (segment.spanStartM + segment.spanEndM) / 2, segment.massKg, scaled(acceleration, -1));
  for (const item of definition.concentratedMasses ?? []) { if (!Number.isFinite(item.massKg) || item.massKg < 0) { warnings.push(`Concentrated mass ${item.id} is invalid and was not applied.`); continue; } if (useGravity) add('concentrated-mass', item.branchId, item.positionM, Math.abs(item.positionM[1]), item.massKg, scaled(gravity, loadFactor)); if (useInertia && vecNorm(acceleration) > 0) add('concentrated-mass', item.branchId, item.positionM, Math.abs(item.positionM[1]), item.massKg, scaled(acceleration, -1)); }
  return contributions;
}

export function createPreliminaryStructuralLoadCase(base: StructuralLoadCase, definition: StructuralLoadCaseDefinition, mass: StructuralMassResult, design: AircraftDesign, structuralModels: Record<StructuralBranchId, StructuralGeometryModel>): IntegratedStructuralLoadCase {
  const warnings = [...base.warnings]; const scaleFactor = definition.aerodynamicScale ?? 1; if (!Number.isFinite(scaleFactor)) warnings.push('Aerodynamic scale is not finite; aerodynamic contribution was disabled.');
  const aeroEnabled = definition.kind === 'aerodynamic' || definition.kind === 'aero-plus-self-weight' || definition.kind === 'combined' || definition.kind === 'positive-load-factor' || definition.kind === 'negative-load-factor';
  const appliedAeroScale = aeroEnabled && Number.isFinite(scaleFactor) ? scaleFactor : 0;
  const branches: Record<StructuralBranchId, StructuralBranchLoad> = { port: scaleBranch(base.branches.port, appliedAeroScale), starboard: scaleBranch(base.branches.starboard, appliedAeroScale) };
  const contributions: StructuralLoadContribution[] = [];
  for (const branch of [branches.port, branches.starboard]) for (const source of branch.sourceLoads) contributions.push({ ...source, sourceKind: 'aerodynamic' });
  if (definition.kind !== 'aerodynamic') { if (mass.status !== 'valid') warnings.push('Structural mass result is not valid; self-weight/inertial sources were not applied.'); else contributions.push(...addMassSources(branches, mass, definition, base.referencePointM, warnings)); }
  const diag = diagnostics(branches, base.referencePointM, base.diagnostics); if (!diag.mappingValid) warnings.push('Integrated preliminary load-case conservation residual exceeds tolerance.');
  const status = mass.status !== 'valid' && definition.kind !== 'aerodynamic' ? 'invalid' : diag.mappingValid ? base.status : 'invalid';
  return { ...base, loadCaseId: `${base.loadCaseId}:${definition.kind}`, status, branches, diagnostics: diag, warnings, limitations: [...base.limitations, 'M8.7 preliminary structural load integration is not a full-aircraft trim or certification load analysis.', 'Angular acceleration and full aircraft inertia are not modeled.'], assumptions: [...base.assumptions, 'Aerodynamic source is scaled explicitly and is never silently balanced to aircraft weight.', 'Gravity and inertial sources are applied as distributed or concentrated wrenches with their declared sign convention.'], caseKind: definition.kind, preliminaryLoadModelVersion: 1, aerodynamicScale: appliedAeroScale, massResultId: mass.id, loadContributions: contributions } as IntegratedStructuralLoadCase;
}
