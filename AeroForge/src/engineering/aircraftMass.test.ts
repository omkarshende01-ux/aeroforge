import { describe, expect, it } from 'vitest';
import { componentIntrinsicInertia, evaluateAircraftCgEnvelope, evaluateAircraftMass, legacyAircraftMassSnapshot, propulsionLedgerMassComponents } from './aircraftMass';
import { m95Component, m95Model, m95Provenance, m95Request } from '../validation/m9_5MassFixtures';
import { defaultDesign } from '../domain/types';
import { calculatePistonPropulsionMassAccounting } from './pistonPropulsion';
import { m94VerificationEngine } from '../validation/m9_4PistonFixtures';

describe('M9.5 mass hierarchy and loading', () => {
  it('conserves independent mass/moments with off-axis parallel-axis products', () => {
    const r = evaluateAircraftMass(m95Request());
    expect(r.status).toBe('supported'); expect(r.totalMassKg).toBe(8);
    expect(r.firstMomentKgM).toEqual([24, 12, 0]); expect(r.centerOfGravityM).toEqual([3, 1.5, 0]);
    expect(r.inertiaAtCgKgM2).toEqual({ xx: 6, yy: 24, zz: 30, xy: -12, xz: 0, yz: 0 });
    expect(r.inertiaAtReferenceKgM2).toEqual({ xx: 24, yy: 96, zz: 120, xy: -48, xz: 0, yz: 0 });
  });
  it('sums nested groups exactly once, rejecting ownership duplication and cycles', () => {
    const model = m95Model(); model.nodes.push({ kind: 'group', id: 'propulsion', parentId: 'aircraft', name: 'Propulsion' }); model.nodes[2].parentId = 'propulsion';
    expect(evaluateAircraftMass(m95Request(model)).groupMassKg).toEqual({ aircraft: 8, propulsion: 6 });
    model.nodes.push({ ...m95Component('duplicate', 6, [4, 2, 0]), physicalId: 'b' });
    expect(evaluateAircraftMass(m95Request(model)).status).toBe('invalid');
    model.nodes.pop(); model.nodes[0].parentId = 'propulsion';
    expect(evaluateAircraftMass(m95Request(model)).errors.join(' ')).toContain('cycle');
  });
  it('rejects duplicate IDs, missing parents, negative/nonfinite or unlocated masses', () => {
    for (const node of [m95Component('a', 1, [0, 0, 0]), m95Component('bad', -1, [0, 0, 0]), m95Component('bad', NaN, [0, 0, 0]), m95Component('bad', 1, [0, Infinity, 0]), { ...m95Component('bad', 1, [0, 0, 0]), parentId: 'missing' }]) {
      const model = m95Model(); model.nodes.push(node); expect(evaluateAircraftMass(m95Request(model)).status).toBe('invalid');
    }
  });
  it('preserves authoritative mass and enforces closure tolerance', () => {
    const r = evaluateAircraftMass({ ...m95Request(), authoritativeMassKg: 10, closureToleranceKg: 1 });
    expect(r.massDifferenceKg).toBe(-2); expect(r.closurePassed).toBe(false); expect(r.totalMassKg).toBe(8);
    expect(evaluateAircraftMass({ ...m95Request(), closureToleranceKg: -1 }).status).toBe('invalid');
  });
  it('makes zero-total mass and unknown load references invalid', () => {
    const model = m95Model(); model.nodes = [{ ...m95Component('zero', 0, [0, 0, 0]), parentId: undefined }];
    expect(evaluateAircraftMass(m95Request(model)).status).toBe('invalid');
    expect(evaluateAircraftMass({ ...m95Request(), loadingCase: { id: 'bad', name: 'bad', componentMassKg: { missing: 1 } } }).status).toBe('invalid');
  });
  it('does not invent intrinsic inertia for unknown geometry', () => {
    const model = m95Model(); const node = model.nodes[1]; if (node.kind === 'component') node.inertia = undefined;
    const r = evaluateAircraftMass(m95Request(model)); expect(r.status).toBe('partial'); expect(r.totalMassKg).toBe(8); expect(r.inertiaAtCgKgM2).toBeUndefined();
  });
  it('verifies sphere, box, and cylinder intrinsic inertia independently', () => {
    expect(componentIntrinsicInertia(10, { kind: 'uniform-sphere', radiusM: 2 })?.xx).toBe(16);
    expect(componentIntrinsicInertia(12, { kind: 'uniform-box', dimensionsM: [2, 4, 6] })).toEqual({ xx: 52, yy: 40, zz: 20, xy: 0, xz: 0, yz: 0 });
    expect(componentIntrinsicInertia(12, { kind: 'uniform-cylinder-x', radiusM: 2, lengthM: 6 })).toEqual({ xx: 24, yy: 48, zz: 48, xy: 0, xz: 0, yz: 0 });
    expect(componentIntrinsicInertia(12, { kind: 'uniform-box', dimensionsM: [0, 4, 6] })).toBeUndefined();
  });
  it('validates supplied tensors including physical triangle constraints and unsupported frames', () => {
    const tensorKgM2 = { xx: 1, yy: 1, zz: 3, xy: 0, xz: 0, yz: 0 };
    expect(componentIntrinsicInertia(1, { kind: 'supplied-tensor', frame: 'body-aligned', tensorKgM2 })).toBeUndefined();
    const model = m95Model(); const node = model.nodes[1];
    if (node.kind === 'component') node.inertia = { kind: 'supplied-tensor', frame: 'local-untransformed', tensorKgM2 };
    const r = evaluateAircraftMass(m95Request(model)); expect(r.inertiaState).toBe('unsupported'); expect(r.inertiaAtCgKgM2).toBeUndefined();
  });
  it('applies fuel/payload bounds and explicit empty/operating/takeoff definitions', () => {
    const model = m95Model();
    model.nodes.push({ ...m95Component('fuel', 5, [6, 0, 0]), category: 'fuel', loadingBoundsKg: { minimum: 1, maximum: 5 } }, { ...m95Component('crew', 3, [2, 0, 0]), category: 'operating', loadingBoundsKg: { minimum: 0, maximum: 3 } }, { ...m95Component('payload', 4, [5, 0, 0]), category: 'payload', loadingBoundsKg: { minimum: 0, maximum: 4 } });
    const request = { ...m95Request(model), authoritativeMassKg: 18, loadingCase: { id: 'load', name: 'load', componentMassKg: { fuel: 3, payload: 4 } } };
    const r = evaluateAircraftMass(request); expect(r.emptyMassKg).toBe(9); expect(r.operatingMassKg).toBe(12); expect(r.takeoffMassKg).toBe(18);
    expect(evaluateAircraftMass({ ...request, loadingCase: { ...request.loadingCase, componentMassKg: { fuel: .9 } } }).status).toBe('invalid');
  });
  it('keeps installed batteries fixed and rejects supplied-tensor mass scaling', () => {
    const model = m95Model(); const node = model.nodes[1];
    if (node.kind === 'component') { node.category = 'battery'; node.loadingBoundsKg = { minimum: 0, maximum: 2 }; }
    expect(evaluateAircraftMass({ ...m95Request(model), loadingCase: { id: 'soc', name: 'soc', componentMassKg: { a: 0 } } }).status).toBe('invalid');
    if (node.kind === 'component') { node.category = 'payload'; node.inertia = { kind: 'supplied-tensor', frame: 'body-aligned', tensorKgM2: { xx: 1, yy: 1, zz: 1, xy: 0, xz: 0, yz: 0 } }; }
    expect(evaluateAircraftMass({ ...m95Request(model), loadingCase: { id: 'change', name: 'change', componentMassKg: { a: 1 } } }).status).toBe('invalid');
  });
  it('bounds CG limit interpolation and exposes sampled case extrema', () => {
    const limits = { provenance: m95Provenance, points: [{ massKg: 6, forwardXM: 1, aftXM: 3 }, { massKg: 10, forwardXM: 2, aftXM: 4 }] };
    expect(evaluateAircraftMass({ ...m95Request(), cgLimits: limits }).cgState).toBe('within-limits');
    expect(evaluateAircraftMass({ ...m95Request(), cgLimits: { ...limits, points: [{ massKg: 9, forwardXM: 1, aftXM: 2 }] } }).cgState).toBe('unsupported-mass');
    expect(evaluateAircraftMass({ ...m95Request(), cgLimits: { ...limits, points: [{ massKg: 8, forwardXM: 0, aftXM: 1 }] } }).cgState).toBe('outside-limits');
    expect(evaluateAircraftCgEnvelope(m95Request(), [{ id: 'one', name: 'one', componentMassKg: {} }]).forwardXM).toBe(3);
    expect(evaluateAircraftCgEnvelope(m95Request(), []).status).toBe('invalid');
  });
  it('rejects invalid CG envelopes and infeasible supplied tensor products', () => {
    const badLimits = { provenance: m95Provenance, points: [{ massKg: 10, forwardXM: 2, aftXM: 1 }] };
    expect(evaluateAircraftMass({ ...m95Request(), cgLimits: badLimits }).status).toBe('invalid');
    expect(componentIntrinsicInertia(1, { kind: 'supplied-tensor', frame: 'body-aligned', tensorKgM2: { xx: 1, yy: 1, zz: 1, xy: 2, xz: 0, yz: 0 } })).toBeUndefined();
    const supplied = { xx: 6, yy: 24, zz: 30, xy: -12, xz: 0, yz: 0 };
    expect(componentIntrinsicInertia(8, { kind: 'supplied-tensor', frame: 'body-aligned', tensorKgM2: supplied })).toEqual(supplied);
  });
  it('rejects duplicate case IDs and arithmetic overflow', () => {
    const request = m95Request();
    expect(evaluateAircraftCgEnvelope(request, [request.loadingCase, request.loadingCase]).status).toBe('invalid');
    const model = m95Model(); model.nodes.push(m95Component('overflow', 1e300, [1e300, 0, 0]));
    const r = evaluateAircraftMass(m95Request(model)); expect(r.status).toBe('invalid'); expect(r.inertiaAtCgKgM2).toBeUndefined(); expect(r.firstMomentKgM).toBeUndefined(); expect(r.takeoffMassKg).toBeUndefined();
  });
  it('blocks stale revisions and preserves the legacy snapshot', () => {
    expect(evaluateAircraftMass({ ...m95Request(), currentModelRevision: 2 }).status).toBe('stale');
    expect(evaluateAircraftMass({ ...m95Request(), currentDesignRevision: 8 }).status).toBe('stale');
    const before = JSON.stringify(defaultDesign); const model = legacyAircraftMassSnapshot(defaultDesign, 'battery');
    const result = evaluateAircraftMass({ ...m95Request(model), currentDesignRevision: defaultDesign.revision, authoritativeMassKg: defaultDesign.massKg });
    expect(result.totalMassKg).toBe(1200); expect(result.centerOfGravityM?.[0]).toBeCloseTo(3.0275, 9); expect(JSON.stringify(defaultDesign)).toBe(before);
  });
  it('reuses the M9.4 ledger without double counting legacy-owned components', () => {
    const ledger = calculatePistonPropulsionMassAccounting(m94VerificationEngine, 10, [2, 0, 0]);
    expect(propulsionLedgerMassComponents(ledger, 'propulsion').reduce((sum, c) => sum + c.massKg, 0)).toBe(15);
    const included = calculatePistonPropulsionMassAccounting(m94VerificationEngine, 10, [2, 0, 0], 0, [0, 0, 0], true);
    expect(propulsionLedgerMassComponents(included, 'propulsion')).toEqual([]);
  });
});
