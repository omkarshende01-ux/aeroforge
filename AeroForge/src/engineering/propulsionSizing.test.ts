import { describe, expect, it } from 'vitest';
import type { PropulsionSizingRequest } from '../domain/propulsionSizing';
import { sizeIntegratedPropulsion, propulsionSizingCsv } from './propulsionSizing';
import { m96Request, m96WorkspaceCandidates } from '../validation/m9_6Fixtures';
import { solveCoupledElectricPropellerOperatingPoint } from './electricPropellerSolver';

const electricReference = () => {
  const omega = (Math.sqrt(5) - 1) / .002;
  const current = 1000 - omega;
  return { omega, current, rpm: omega * 60 / (2 * Math.PI), power: current * omega, source: current * 1000, loss: current ** 2 };
};

describe('M9.6 integrated propulsion sizing', () => {
  it('brackets the existing light-load compatibility fixture next to the no-load domain boundary', () => {
    const c = m96WorkspaceCandidates('electric', 'uiuc-apcsp-10x6', 20, [1])[0];
    if (c.kind !== 'electric') throw new Error('Expected electric fixture.');
    const r = solveCoupledElectricPropellerOperatingPoint({ motor: c.motor, esc: c.esc, battery: c.battery, propeller: c.propeller, altitudeM: 0, trueAirspeedMs: 0, effectiveControllerCommand: .4 });
    expect(r.status).toBe('converged-admissible'); expect(Math.abs(r.root!.torqueResidualNm)).toBeLessThan(1e-6);
  });
  it('matches independent analytical electric equilibrium, budget and full-chain energy conservation', () => {
    const r = sizeIntegratedPropulsion(m96Request()); const ref = electricReference(); const c = r.candidates[0];
    expect(r.status).toBe('complete'); expect(r.selectedCandidateId).toBe('electric-1');
    expect(c.points[0].budgetSample?.rpm).toBeCloseTo(ref.rpm, 2);
    expect(c.requiredChargeAh).toBeCloseTo(ref.current * 10 / 3600, 7);
    expect(c.availableChargeAh).toBe(4); expect(c.sourceEnergyJ).toBeCloseTo(ref.source * 10, 2);
    expect(c.shaftEnergyJ).toBeCloseTo(ref.power * 10, 2); expect(c.lossEnergyJ).toBeCloseTo(ref.loss * 10, 2);
    expect(c.energyResidualJ).toBeCloseTo(0, 6);
  });
  it('reuses M9.5 mass/CG/inertia and keeps battery installed mass unchanged', () => {
    const input = m96Request(); const before = JSON.stringify(input); const c = sizeIntegratedPropulsion(input).candidates[0];
    expect(c.startMass?.totalMassKg).toBeCloseTo(19.1, 10); expect(c.endMass?.totalMassKg).toBe(c.startMass?.totalMassKg);
    expect(c.startMass?.centerOfGravityM?.[0]).toBeCloseTo(28.1 / 19.1, 10);
    expect(c.endMass?.inertiaAtCgKgM2).toEqual(c.startMass?.inertiaAtCgKgM2);
    expect(c.massResidualKg).toBe(0); expect(JSON.stringify(input)).toBe(before);
  });
  it('sizes fuel using corrected BSFC and applies usable reserve only once', () => {
    const c = sizeIntegratedPropulsion(m96Request('piston')).candidates[0];
    const enginePower = .25 * 8000 * 2 * Math.PI / 60;
    const consumed = enginePower / 1000 * .25;
    expect(c.status).toBe('feasible'); expect(c.points[0].budgetSample?.rpm).toBeCloseTo(4000, 7);
    expect(c.requiredFuelKg).toBeCloseTo(consumed, 12); expect(c.reserveFuelKg).toBeCloseTo(consumed / 4, 12);
    expect(c.loadedFuelKg).toBeCloseTo(.05 + consumed / .8, 12);
    expect(c.startMass!.totalMassKg! - c.endMass!.totalMassKg!).toBeCloseTo(consumed, 12);
    expect(c.points[0].budgetSample?.shaftPowerW).toBeCloseTo(enginePower * .8, 8);
    expect(c.points[0].budgetSample?.gearboxLossW).toBeCloseTo(enginePower * .2, 8);
    expect(c.energyResidualJ).toBeCloseTo(0, 8); expect(c.massResidualKg).toBeCloseTo(0, 12);
  });
  it('rejects insufficient charge and chooses a larger feasible pack without scaling complete-pack mass', () => {
    const request = m96Request(); request.points[0].durationS = 50;
    const r = sizeIntegratedPropulsion(request);
    expect(r.candidates[0].status).toBe('infeasible'); expect(r.candidates[1].status).toBe('feasible'); expect(r.selectedCandidateId).toBe('electric-2');
  });
  it('rejects fuel loads beyond the declared capacity', () => {
    const request = m96Request('piston'); request.points[0].durationS = 86400;
    const r = sizeIntegratedPropulsion(request); expect(r.status).toBe('infeasible'); expect(r.selectedCandidateId).toBeUndefined();
  });
  it('does not extrapolate maps or certify absent equilibrium', () => {
    const request = m96Request('piston'); request.points[0].airspeedMs = 1000;
    const r = sizeIntegratedPropulsion(request); expect(r.status).not.toBe('complete'); expect(r.selectedCandidateId).toBeUndefined();
  });
  it('reports an unmet thrust requirement as infeasible, not numerical success', () => {
    const request = m96Request(); request.points[0].demand = { kind: 'thrust', thrustN: 1e9, source: 'independent stress case' };
    const r = sizeIntegratedPropulsion(request); expect(r.status).toBe('infeasible'); expect(r.candidates[0].points[0].minimumThrustMarginN).toBeLessThan(0);
  });
  it('keeps static thrust distinct from level-flight demand', () => {
    const request = m96Request(); request.points[0].demand = { kind: 'level-flight-or-climb', climbRateMs: 0 };
    expect(sizeIntegratedPropulsion(request).status).toBe('unsupported');
  });
  it('computes forward drag and climb demand from the proposed mass and current geometry', () => {
    const request = m96Request(); request.points[0].airspeedMs = 10; request.points[0].demand = { kind: 'level-flight-or-climb', climbRateMs: 1 };
    const r = sizeIntegratedPropulsion(request); const point = r.candidates[0].points[0];
    expect(point.requiredThrustN).toBeGreaterThan(0); expect(point.samples.length).toBe(3);
    expect(r.candidates[0].startMass?.totalMassKg).toBeCloseTo(19.1, 10);
  });
  it('blocks aliased ownership slots, missing component masses, conflicting load overrides and duplicate physical IDs', () => {
    const alias = m96Request(); alias.candidates[0].bindings.propeller = 'drive'; expect(sizeIntegratedPropulsion(alias).candidates[0].status).toBe('invalid');
    const missing = m96Request(); if (missing.candidates[0].kind === 'electric') missing.candidates[0].motor.massKg = undefined; expect(sizeIntegratedPropulsion(missing).candidates[0].status).toBe('invalid');
    const conflict = m96Request(); conflict.loadingCase.componentMassKg.storage = 0; expect(sizeIntegratedPropulsion(conflict).candidates[0].status).toBe('invalid');
    const duplicate = m96Request(); duplicate.massModel.nodes.push({ kind: 'component', id: 'duplicate', name: 'Duplicate motor ownership', physicalId: 'm96-analytic-motor', category: 'empty', massKg: 5, positionM: [1, 0, 0], provenance: { classification: 'entered', source: 'ownership test', confidence: 'unknown', limitations: [] } }); expect(sizeIntegratedPropulsion(duplicate).candidates[0].status).toBe('invalid');
  });
  it('blocks stale sizing, mass, aircraft, candidate and map revisions', () => {
    const request = m96Request(); expect(sizeIntegratedPropulsion({ ...request, currentRevision: 2 }).status).toBe('stale');
    expect(sizeIntegratedPropulsion({ ...request, currentMassRevision: 2 }).status).toBe('stale');
    request.massModel.sourceDesignRevision++; expect(sizeIntegratedPropulsion(request).status).toBe('stale');
    const candidate = m96Request(); candidate.candidates[0].currentRevision = 2; expect(sizeIntegratedPropulsion(candidate).candidates[0].status).toBe('stale');
    const map = m96Request(); map.candidates[0].requestedPropellerRevision = 2; expect(sizeIntegratedPropulsion(map).candidates[0].status).toBe('stale');
  });
  it('returns structured invalid state for malformed/missing JSON input', () => {
    expect(sizeIntegratedPropulsion({} as PropulsionSizingRequest).status).toBe('invalid');
    const request = m96Request(); request.candidates = [{} as PropulsionSizingRequest['candidates'][number]]; expect(sizeIntegratedPropulsion(request).status).toBe('invalid');
  });
  it('guards invalid reserve, conditions, durations, candidate lists and sampling bounds', () => {
    for (const reserve of [-1, 1, NaN]) expect(sizeIntegratedPropulsion({ ...m96Request(), reserveFraction: reserve }).status).toBe('invalid');
    expect(sizeIntegratedPropulsion({ ...m96Request(), socSampleCount: 1 }).status).toBe('invalid');
    expect(sizeIntegratedPropulsion({ ...m96Request(), candidates: [] }).status).toBe('invalid');
    const request = m96Request(); request.points[0].durationS = -1; expect(sizeIntegratedPropulsion(request).status).toBe('invalid');
    request.points[0].durationS = 1; request.points[0].altitudeM = 11001; expect(sizeIntegratedPropulsion(request).status).toBe('invalid');
  });
  it('retains unsupported fuel energy when LHV is absent instead of inventing it', () => {
    const request = m96Request('piston'); const c = request.candidates[0]; if (c.kind === 'piston') c.engine.fuel.lowerHeatingValueJPerKg = undefined;
    expect(sizeIntegratedPropulsion(request).status).toBe('unsupported');
  });
  it('is invariant to SOC refinement for the constant-OCV analytical fixture', () => {
    const request = m96Request(); const a = sizeIntegratedPropulsion(request).candidates[0]; request.socSampleCount = 7;
    const b = sizeIntegratedPropulsion(request).candidates[0]; expect(b.requiredChargeAh).toBe(a.requiredChargeAh); expect(b.sourceEnergyJ).toBe(a.sourceEnergyJ);
  });
  it('rejects missing SOC-map support rather than using the nominal fallback voltage', () => {
    const request = m96Request(); request.candidates = request.candidates.slice(0, 1); const c = request.candidates[0];
    if (c.kind === 'electric') c.battery.cell.openCircuitVoltageVsSoc = [{ coordinate: .5, value: 1000 }, { coordinate: 1, value: 1000 }];
    const r = sizeIntegratedPropulsion(request); expect(r.status).toBe('invalid'); expect(r.candidates[0].diagnostics.join(' ')).toContain('SOC map evaluation');
  });
  it('exposes compatible snapshots and unit-labelled CSV without modifying authoritative inputs', () => {
    const r = sizeIntegratedPropulsion(m96Request('piston')); const csv = propulsionSizingCsv(r);
    expect(csv).toContain('shaft_W,source_W,fuel_kg_h,current_A'); expect(csv).toContain('"piston",feasible,"static"');
    expect(r.candidates[0].proposalModel?.sourceDesignRevision).toBe(m96Request().design.revision);
  });
});
