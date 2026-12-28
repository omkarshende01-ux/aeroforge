import type { AircraftCgEnvelopeResult, AircraftCgLimits, AircraftLoadingCase, AircraftMassComponent, AircraftMassModel, AircraftMassRequest, AircraftMassResult, ComponentInertia, MassProvenance, MassTensor } from '../domain/aircraftMass';
import type { PropulsionMassAccountingResult, Vector3 } from '../domain/propulsion';
import type { AircraftDesign } from '../domain/types';

const zeroTensor = (): MassTensor => ({ xx: 0, yy: 0, zz: 0, xy: 0, xz: 0, yz: 0 });
const finiteVector = (v: Vector3) => v.length === 3 && v.every(Number.isFinite);
const nonnegative = (n: number) => Number.isFinite(n) && n >= 0;
const provenance: MassProvenance = { classification: 'entered', source: 'Legacy aircraft mass-model snapshot', confidence: 'unknown', limitations: ['Lumped user assumptions; no intrinsic component inertia is supplied.'] };

/** All tensors and primitive axes are aligned with aircraft x aft, y starboard, z up. */
export function componentIntrinsicInertia(massKg: number, inertia: ComponentInertia): MassTensor | undefined {
  if (!nonnegative(massKg)) return undefined;
  const tensor = zeroTensor();
  if (inertia.kind === 'point-mass') return tensor;
  if (inertia.kind === 'supplied-tensor') {
    if (inertia.frame !== 'body-aligned') return undefined;
    const t = inertia.tensorKgM2;
    if (!Object.values(t).every(Number.isFinite)) return undefined;
    // Physical inertia requires S = trace(I)/2 E - I (second moment matrix) positive semidefinite.
    const scale = Math.max(1e-300, ...Object.values(t).map(Math.abs));
    const a = (t.yy / scale + t.zz / scale - t.xx / scale) / 2; const b = (t.xx / scale + t.zz / scale - t.yy / scale) / 2; const c = (t.xx / scale + t.yy / scale - t.zz / scale) / 2;
    const xy = t.xy / scale; const xz = t.xz / scale; const yz = t.yz / scale; const tolerance = 1e-10;
    if (Math.min(a, b, c) < -tolerance || a * b - xy ** 2 < -tolerance || a * c - xz ** 2 < -tolerance || b * c - yz ** 2 < -tolerance || a * b * c - 2 * xy * xz * yz - a * yz ** 2 - b * xz ** 2 - c * xy ** 2 < -tolerance) return undefined;
    return { ...t };
  }
  if (inertia.kind === 'uniform-box') {
    if (!finiteVector(inertia.dimensionsM) || inertia.dimensionsM.some((v) => v <= 0)) return undefined;
    const [x, y, z] = inertia.dimensionsM;
    return { ...tensor, xx: massKg * (y * y + z * z) / 12, yy: massKg * (x * x + z * z) / 12, zz: massKg * (x * x + y * y) / 12 };
  }
  if (!Number.isFinite(inertia.radiusM) || inertia.radiusM <= 0) return undefined;
  if (inertia.kind === 'uniform-sphere') return { ...tensor, xx: .4 * massKg * inertia.radiusM ** 2, yy: .4 * massKg * inertia.radiusM ** 2, zz: .4 * massKg * inertia.radiusM ** 2 };
  if (!Number.isFinite(inertia.lengthM) || inertia.lengthM <= 0) return undefined;
  return { ...tensor, xx: .5 * massKg * inertia.radiusM ** 2, yy: massKg * (3 * inertia.radiusM ** 2 + inertia.lengthM ** 2) / 12, zz: massKg * (3 * inertia.radiusM ** 2 + inertia.lengthM ** 2) / 12 };
}

function sumTensor(target: MassTensor, own: MassTensor, mass: number, offset: Vector3): void {
  const [x, y, z] = offset;
  target.xx += own.xx + mass * (y * y + z * z); target.yy += own.yy + mass * (x * x + z * z); target.zz += own.zz + mass * (x * x + y * y);
  target.xy += own.xy - mass * x * y; target.xz += own.xz - mass * x * z; target.yz += own.yz - mass * y * z;
}

function validateCgLimits(limits: AircraftCgLimits): boolean {
  return limits.points.length >= 1 && Boolean(limits.provenance.source.trim()) && limits.points.every((p, i) => nonnegative(p.massKg) && Number.isFinite(p.forwardXM) && Number.isFinite(p.aftXM) && p.forwardXM <= p.aftXM && (i === 0 || p.massKg > limits.points[i - 1].massKg));
}

export function evaluateAircraftMass(request: AircraftMassRequest): AircraftMassResult {
  const { model, loadingCase } = request;
  const result: AircraftMassResult = { modelVersion: '1.0.0', status: 'invalid', modelRevision: model.revision, loadingCaseId: loadingCase.id, components: [], inertiaState: 'unavailable', groupMassKg: {}, cgState: 'limits-unavailable', warnings: [], errors: [], limitations: ['Explicit loading snapshots only; no mission integration or sizing feedback.', 'Intrinsic inertia requires explicit body-aligned tensors or declared primitive/point-mass assumptions.', 'Authoritative aircraft mass and existing VLM/structural equations are unchanged.'] };
  if (model.revision !== request.currentModelRevision || model.sourceDesignRevision !== request.currentDesignRevision) return { ...result, status: 'stale', warnings: ['Mass model or source aircraft revision changed; refresh the snapshot and recalculate.'] };
  const errors = result.errors;
  if (model.modelVersion !== '1.0.0' || !Number.isInteger(model.revision) || model.revision < 1) errors.push('Unsupported mass contract or invalid revision.');
  if (!Number.isFinite(request.authoritativeMassKg) || request.authoritativeMassKg <= 0 || !nonnegative(request.closureToleranceKg) || !finiteVector(request.referencePositionM)) errors.push('Authoritative mass, closure tolerance and reference position must be finite and valid.');
  const nodes = new Map(model.nodes.map((n) => [n.id, n]));
  if (nodes.size !== model.nodes.length || model.nodes.some((n) => !n.id.trim())) errors.push('Component/group identifiers must be nonempty and unique.');
  const ownership = new Set<string>();
  for (const node of model.nodes) {
    if (node.parentId !== undefined && nodes.get(node.parentId)?.kind !== 'group') errors.push(`${node.id}: parent must reference a group.`);
    const ancestors = new Set([node.id]); let parent = node.parentId;
    while (parent !== undefined && nodes.has(parent)) { if (ancestors.has(parent)) { errors.push(`${node.id}: hierarchy cycle.`); break; } ancestors.add(parent); parent = nodes.get(parent)!.parentId; }
    if (node.kind === 'group') { result.groupMassKg[node.id] = 0; continue; }
    if (!node.physicalId.trim() || ownership.has(node.physicalId)) errors.push(`${node.id}: duplicate or missing physical ownership key.`);
    ownership.add(node.physicalId);
    if (!nonnegative(node.massKg) || !finiteVector(node.positionM)) errors.push(`${node.id}: negative/nonfinite mass or unlocated component.`);
    if (!node.provenance.source.trim()) errors.push(`${node.id}: source provenance is required.`);
    if (node.category === 'fuel' && !node.loadingBoundsKg) errors.push(`${node.id}: fuel needs unusable/minimum and capacity/maximum bounds.`);
    const bounds = node.loadingBoundsKg;
    if (bounds && (!nonnegative(bounds.minimum) || !nonnegative(bounds.maximum) || bounds.minimum > bounds.maximum || node.massKg < bounds.minimum || node.massKg > bounds.maximum)) errors.push(`${node.id}: invalid loading bounds/default mass.`);
    const override = loadingCase.componentMassKg[node.id]; const mass = override ?? node.massKg;
    if (override !== undefined && (!['fuel', 'payload', 'operating'].includes(node.category) || !bounds)) errors.push(`${node.id}: fixed installed mass cannot be overridden; batteries retain mass with SOC.`);
    if (!nonnegative(mass) || (bounds && (mass < bounds.minimum || mass > bounds.maximum))) errors.push(`${node.id}: requested load is outside declared bounds.`);
    if (node.inertia?.kind === 'supplied-tensor' && override !== undefined && mass !== node.massKg) errors.push(`${node.id}: cannot scale a supplied tensor for a changed mass; provide a primitive or a new mass/tensor contract.`);
    if (node.inertia?.kind === 'supplied-tensor' && node.inertia.frame === 'local-untransformed') result.inertiaState = 'unsupported';
    else if (node.inertia && !componentIntrinsicInertia(mass, node.inertia)) errors.push(`${node.id}: invalid/nonphysical intrinsic inertia or primitive dimensions.`);
    result.components.push({ ...node, massKg: mass });
  }
  for (const id of Object.keys(loadingCase.componentMassKg)) if (nodes.get(id)?.kind !== 'component') errors.push(`${id}: unknown loading component.`);
  if (request.cgLimits && !validateCgLimits(request.cgLimits)) errors.push('CG limits need ordered finite mass points, forward <= aft, and source provenance.');
  if (errors.length) { result.components = []; return result; }
  const mass = result.components.reduce((sum, c) => sum + c.massKg, 0);
  if (!(mass > 0) || !Number.isFinite(mass)) { errors.push('Total loaded mass must be finite and positive.'); return result; }
  const moment: [number, number, number] = [0, 0, 0];
  for (const c of result.components) {
    for (let i = 0; i < 3; i++) moment[i] += c.massKg * c.positionM[i];
    let parent = c.parentId;
    while (parent !== undefined) { result.groupMassKg[parent] += c.massKg; parent = nodes.get(parent)!.parentId; }
  }
  const cg: Vector3 = [moment[0] / mass, moment[1] / mass, moment[2] / mass];
  result.totalMassKg = mass; result.takeoffMassKg = mass; result.firstMomentKgM = moment; result.centerOfGravityM = cg;
  result.emptyMassKg = result.components.reduce((sum, c) => sum + (c.category === 'empty' || c.category === 'battery' ? c.massKg : c.category === 'fuel' ? c.loadingBoundsKg!.minimum : 0), 0);
  result.operatingMassKg = result.emptyMassKg + result.components.filter((c) => c.category === 'operating').reduce((sum, c) => sum + c.massKg, 0);
  result.massDifferenceKg = mass - request.authoritativeMassKg; result.closurePassed = Math.abs(result.massDifferenceKg) <= request.closureToleranceKg;
  if (!result.closurePassed) result.warnings.push('Loaded mass does not close to the authoritative aircraft mass within the supplied tolerance; no automatic replacement is made.');
  if (result.components.some((c) => c.provenance.classification === 'estimated' || c.provenance.confidence === 'unknown')) result.warnings.push('Some mass/location inputs are estimates or have unknown confidence.');
  const missing = result.components.filter((c) => c.massKg > 0 && !c.inertia);
  if (missing.length) result.warnings.push(`Intrinsic inertia unavailable: ${missing.map((c) => c.name).join(', ')}. No point-mass substitution is made.`);
  if (!missing.length && result.inertiaState !== 'unsupported') {
    const atCg = zeroTensor(); const atReference = zeroTensor();
    for (const c of result.components) {
      if (c.massKg === 0) continue;
      const own = componentIntrinsicInertia(c.massKg, c.inertia!)!;
      sumTensor(atCg, own, c.massKg, [c.positionM[0] - cg[0], c.positionM[1] - cg[1], c.positionM[2] - cg[2]]);
      sumTensor(atReference, own, c.massKg, [c.positionM[0] - request.referencePositionM[0], c.positionM[1] - request.referencePositionM[1], c.positionM[2] - request.referencePositionM[2]]);
    }
    result.inertiaState = 'complete'; result.inertiaAtCgKgM2 = atCg; result.inertiaAtReferenceKgM2 = atReference;
  }
  if (request.cgLimits) {
    const points = request.cgLimits.points;
    if (mass < points[0].massKg || mass > points[points.length - 1].massKg) result.cgState = 'unsupported-mass';
    else {
      const upper = points.findIndex((p) => p.massKg >= mass); const hi = points[upper]; const lo = points[Math.max(0, upper - 1)]; const f = hi.massKg === lo.massKg ? 0 : (mass - lo.massKg) / (hi.massKg - lo.massKg);
      const forward = lo.forwardXM + f * (hi.forwardXM - lo.forwardXM); const aft = lo.aftXM + f * (hi.aftXM - lo.aftXM);
      result.cgState = cg[0] >= forward && cg[0] <= aft ? 'within-limits' : 'outside-limits';
    }
    if (result.cgState !== 'within-limits') result.warnings.push(`CG evaluation: ${result.cgState}.`);
  }
  const numbers = [...moment, ...cg, ...Object.values(result.inertiaAtCgKgM2 ?? {}), ...Object.values(result.inertiaAtReferenceKgM2 ?? {})];
  if (numbers.some((v) => !Number.isFinite(v))) return { ...result, status: 'invalid', components: [], groupMassKg: {}, totalMassKg: undefined, emptyMassKg: undefined, operatingMassKg: undefined, takeoffMassKg: undefined, firstMomentKgM: undefined, massDifferenceKg: undefined, closurePassed: undefined, centerOfGravityM: undefined, inertiaState: 'unavailable', inertiaAtCgKgM2: undefined, inertiaAtReferenceKgM2: undefined, cgState: 'limits-unavailable', errors: ['Mass-moment or inertia arithmetic overflow.'] };
  result.status = result.inertiaState === 'complete' && !result.warnings.length ? 'supported' : 'partial';
  return result;
}

export function evaluateAircraftCgEnvelope(request: Omit<AircraftMassRequest, 'loadingCase'>, cases: readonly AircraftLoadingCase[]): AircraftCgEnvelopeResult {
  const results = cases.map((loadingCase) => evaluateAircraftMass({ ...request, loadingCase }));
  const duplicateIds = new Set(cases.map((c) => c.id)).size !== cases.length;
  const status = !cases.length || duplicateIds || results.some((r) => r.status === 'invalid') ? 'invalid' : results.some((r) => r.status === 'stale') ? 'stale' : results.some((r) => r.status !== 'supported') ? 'partial' : 'supported';
  const valid = !['invalid', 'stale'].includes(status);
  return { status, cases: results, forwardXM: valid ? Math.min(...results.map((r) => r.centerOfGravityM![0])) : undefined, aftXM: valid ? Math.max(...results.map((r) => r.centerOfGravityM![0])) : undefined, limitations: ['Sampled loading-case envelope only; extrema do not prove every continuous loading combination.', 'CG acceptance requires explicit user-supplied limits; no universal safe CG range is inferred.', ...(duplicateIds ? ['Loading-case identifiers must be unique.'] : [])] };
}

/** Explicit opt-in adapter: returns records, never appends them to a legacy aggregate automatically. */
export function propulsionLedgerMassComponents(ledger: PropulsionMassAccountingResult, parentId: string): AircraftMassComponent[] {
  if (ledger.errors.length) throw new Error('Cannot import an invalid propulsion mass ledger.');
  return ledger.components.filter((c) => c.ownership === 'propulsion-system' && !c.alreadyIncludedInLegacyMassModel).map((c) => ({ kind: 'component', id: c.id, physicalId: c.id, parentId, name: c.id, category: c.kind === 'fuel' ? 'fuel' : c.kind === 'battery-system' ? 'battery' : 'empty', massKg: c.massKg, positionM: c.positionM, loadingBoundsKg: c.kind === 'fuel' ? { minimum: 0, maximum: c.massKg } : undefined, provenance: { classification: c.source, source: `M9 propulsion ledger: ${c.id}`, confidence: 'unknown', limitations: ['Imported mass/location only; intrinsic inertia and tank geometry unavailable.'] } }));
}

export function legacyAircraftMassSnapshot(design: AircraftDesign, energyKind: 'battery' | 'fuel'): AircraftMassModel {
  const m = design.massModel;
  const component = (id: string, name: string, category: AircraftMassComponent['category'], massKg: number, x: number): AircraftMassComponent => ({ kind: 'component', id, physicalId: `legacy-${id}`, parentId: 'aircraft', name, category, massKg, positionM: [x, 0, 0], provenance, loadingBoundsKg: category === 'fuel' || category === 'payload' ? { minimum: 0, maximum: massKg } : undefined });
  return { modelVersion: '1.0.0', revision: 1, sourceDesignRevision: design.revision, assumptions: ['Explicit snapshot of four legacy lumped masses, not measured data.', 'Lateral/vertical locations assumed zero; intrinsic inertia unavailable.', 'Fuel snapshot assumes zero unusable fuel until edited.'], nodes: [{ kind: 'group', id: 'aircraft', name: 'Aircraft (legacy snapshot)' }, component('airframe', 'Airframe', 'empty', m.airframeMassKg, m.airframeXM), component('propulsion', 'Installed propulsion', 'empty', m.propulsionMassKg, m.propulsionXM), component('energy', 'Energy storage', energyKind, m.energyMassKg, m.energyXM), component('payload', 'Payload', 'payload', m.payloadMassKg, m.payloadXM)] };
}
