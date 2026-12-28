import { describe, expect, it } from 'vitest';
import type { PropellerPerformanceDataset } from '../domain/propulsion';
import {
  calculatePistonFuelConsumption,
  calculatePistonPropulsionMassAccounting,
  convertPistonFuelFlow,
  estimatePistonFuelEndurance,
  evaluatePistonEngine,
  importPistonEnginePerformanceMap,
  solvePistonEnginePropellerOperatingPoint,
} from './pistonPropulsion';
import { m94VerificationEngine, rotax912iSReference } from '../validation/m9_4PistonFixtures';
import { uiucApc10x6 } from '../validation/m9_3PropellerFixtures';

function multiRootPropeller(): PropellerPerformanceDataset {
  return {
    ...uiucApc10x6,
    id: 'm9.4-multiple-root-propeller',
    staticSweeps: [2000, 3000, 4000, 5000, 6000].map((rpm, index) => ({
      ...uiucApc10x6.staticSweeps[0],
      id: `m9.4-static-${rpm}`,
      rpm,
      observations: [{ advanceRatio: 0, thrustCoefficient: .05, powerCoefficient: index % 2 ? .001 : .05, rawValues: [0, .05, index % 2 ? .001 : .05] }],
    })),
    forwardSweeps: [],
  };
}

describe('M9.4 piston-engine propulsion contracts', () => {
  it('enforces the power-torque-RPM relationship and gearbox energy accounting', () => {
    const result = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 0 });
    expect(result.contract.status).toBe('supported');
    expect(result.availableEngineShaftPowerW).toBeCloseTo(500 * .5 * 4000 / 5800, 10);
    expect(result.engineTorqueNm).toBeCloseTo(result.availableEngineShaftPowerW! / (4000 * 2 * Math.PI / 60), 10);
    expect(result.availablePropellerShaftPowerW).toBeCloseTo(result.availableEngineShaftPowerW! * .97, 10);
    expect(result.gearboxLossW).toBeCloseTo(result.availableEngineShaftPowerW! * .03, 10);
  });

  it('recovers the documented Rotax reference points without extending their validity', () => {
    const result = evaluatePistonEngine({ engine: rotax912iSReference, engineRpm: 5800, throttle: 1, altitudeM: 0 });
    expect(result.contract.status).toBe('supported');
    expect(result.availableEngineShaftPowerW).toBe(73500);
    expect(result.fuelFlowLPerH).toBeCloseTo(26.1, 10);
    expect(result.propellerRpm).toBeCloseTo(5800 / 2.43, 10);
    expect(evaluatePistonEngine({ engine: rotax912iSReference, engineRpm: 5800, throttle: 1, altitudeM: 100 }).contract.status).toBe('invalid');
  });

  it('converts BSFC to fuel flow, integrates duration, and estimates constant-point endurance', () => {
    const evaluation = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 0 });
    const fuel = calculatePistonFuelConsumption(evaluation, 7200);
    expect(evaluation.fuelFlowKgPerH).toBeCloseTo(.04698275862068966, 12);
    expect(fuel.status).toBe('valid');
    expect(fuel.fuelConsumedKg).toBeCloseTo(evaluation.fuelFlowKgPerH! * 2, 10);
    expect(fuel.fuelEnergyConsumedJ).toBeCloseTo(evaluation.fuelEnergyRateW! * 7200, 10);
    const endurance = estimatePistonFuelEndurance(evaluation, 10, .2);
    expect(endurance.enduranceH).toBeCloseTo(8 / evaluation.fuelFlowKgPerH!, 10);
    expect(convertPistonFuelFlow(evaluation, 'lb/h')).toBeCloseTo(evaluation.fuelFlowKgPerH! * 2.2046226218487757, 10);
    expect(convertPistonFuelFlow(evaluation, 'US gal/h')).toBeCloseTo(evaluation.fuelFlowLPerH! * .2641720523581484, 10);
  });

  it('supports an explicitly user-defined naturally aspirated altitude proxy without treating it as a map', () => {
    const proxy = { ...m94VerificationEngine, id: 'm9.4-altitude-proxy', performanceMap: undefined, altitudeModel: { kind: 'naturally-aspirated-density-power-proxy' as const, referenceAltitudeM: 0, densityExponent: 1, assumptions: ['verification-only'] } };
    const result = evaluatePistonEngine({ engine: proxy, engineRpm: 4000, throttle: .5, altitudeM: 1000 });
    expect(result.contract.status).toBe('supported');
    expect(result.warnings.join(' ')).toContain('analytical density-power proxy');
    expect(result.altitudeDerateFactor).toBeLessThan(1);
  });

  it('interpolates a bounded altitude map and rejects unsupported coordinates', () => {
    const result = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 1000 });
    expect(result.contract.status).toBe('supported');
    expect(result.availableEngineShaftPowerW).toBeCloseTo(500 * .5 * 4000 / 5800 * .9, 10);
    const unsupported = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 2500 });
    expect(unsupported.contract.status).toBe('invalid');
  });

  it('imports complete generic CSV maps and reports incomplete maps', () => {
    const source = { id: 'csv', url: 'manufactured://m9.4', sha256: 'fixture', bytes: 1, sourceRevision: 'fixture', acquisitionInstructions: 'fixture', rawFileRetained: false };
    const request = { format: 'generic-csv' as const, engineId: 'csv-engine', mapId: 'csv-map', sourceFile: source, provenance: { classification: 'user-entered' as const, sourceName: 'test import', operatingConditions: {}, limitations: ['test'] }, text: 'rpm,throttle,altitude,powerw,bsfc\n2000,0.5,0,100,250' };
    expect(importPistonEnginePerformanceMap(request).validation.status).toBe('supported');
    const incomplete = importPistonEnginePerformanceMap({ ...request, text: 'rpm,throttle,altitude,powerw,bsfc\n2000,0.5,0,100,250\n3000,0.5,0,150,250\n2000,1,0,200,250' });
    expect(incomplete.validation.status).toBe('invalid');
  });

  it('finds static equilibrium, multiple roots, and missing roots', () => {
    const single = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: uiucApc10x6, altitudeM: 0, trueAirspeedMs: 0, throttle: .1 });
    expect(single.status).toBe('converged-admissible');
    expect(single.root?.torqueResidualNm).toBeCloseTo(0, 4);
    const multiple = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: multiRootPropeller(), altitudeM: 0, trueAirspeedMs: 0, throttle: .05 });
    expect(multiple.status).toBe('multiple-roots');
    expect(multiple.roots.length).toBeGreaterThan(1);
    const missing = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: uiucApc10x6, altitudeM: 0, trueAirspeedMs: 0, throttle: .5 });
    expect(missing.status).toBe('no-admissible-root');
    const forward = solvePistonEnginePropellerOperatingPoint({ engine: m94VerificationEngine, propeller: uiucApc10x6, altitudeM: 0, trueAirspeedMs: 10, throttle: .1 });
    expect(forward.status).toBe('no-admissible-root');
  });

  it('keeps engine, fuel-system, and fuel mass from being double counted', () => {
    const accounted = calculatePistonPropulsionMassAccounting(m94VerificationEngine, 10, [2, 0, 0], 1, [0, 0, 0]);
    expect(accounted.ownedMassKg).toBeCloseTo(16, 10);
    expect(accounted.centerOfMassM?.[0]).toBeCloseTo((5 + 2 * 10) / 16, 10);
    const legacyIncluded = calculatePistonPropulsionMassAccounting(m94VerificationEngine, 10, [2, 0, 0], 1, [0, 0, 0], true);
    expect(legacyIncluded.ownedMassKg).toBe(0);
  });
});
