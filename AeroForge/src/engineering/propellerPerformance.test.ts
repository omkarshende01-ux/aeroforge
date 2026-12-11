import { describe, expect, it } from 'vitest';
import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification, PropellerImportRequest } from '../domain/propulsion';
import { evaluatePropellerPerformance, importPropellerDataset, validatePropellerDataset } from './propellerPerformance';
import { solveCoupledElectricPropellerOperatingPoint } from './electricPropellerSolver';
import { m93PropellerLibrary, uiucApcE12x6 } from '../validation/m9_3PropellerFixtures';

const provenance = { classification: 'manufactured-verification' as const, sourceName: 'M9.3 test fixture', limitations: ['Test fixture only.'] };
const source = { id: 'test-source', url: 'https://example.invalid/test.txt', rawFileRetained: false };

describe('M9.3 propeller import and bounded map evaluation', () => {
  it('imports UIUC static coefficient files without smoothing or coordinate completion', () => {
    const request: PropellerImportRequest = { format: 'uiuc-static', text: 'RPM CT CP\n2000 0.1 0.05\n3000 0.11 0.051', datasetIdentity: { id: 'imported', manufacturer: 'APC', model: '10x6', diameterM: 0.254, bladeCount: 2 }, sourceFile: source, provenance: { dataClassification: 'experimental', sourceName: 'UIUC fixture', sourceUrlOrDocumentReference: 'https://example.invalid', operatingConditions: {}, uncertaintiesOrLimitations: ['fixture'], extractionProcedure: ['plain-text parse'] } };
    const result = importPropellerDataset(request);
    expect(result.errors).toEqual([]);
    expect(result.dataset?.staticSweeps.map((sweep) => sweep.rpm)).toEqual([2000, 3000]);
    expect(result.dataset?.staticSweeps[0].observations[0].thrustCoefficient).toBe(0.1);
  });

  it('imports UIUC forward-flight columns and preserves supplied efficiency discrepancies', () => {
    const request: PropellerImportRequest = { format: 'uiuc-forward-flight', rpm: 4000, text: 'J CT CP eta\n0.2 0.1 0.05 0.2\n0.4 0.08 0.04 0.8', datasetIdentity: { id: 'imported-forward', manufacturer: 'APC', model: '10x6', diameterM: 0.254, bladeCount: 2 }, sourceFile: source, provenance: { dataClassification: 'experimental', sourceName: 'UIUC fixture', sourceUrlOrDocumentReference: 'https://example.invalid', operatingConditions: {}, uncertaintiesOrLimitations: ['fixture'], extractionProcedure: ['plain-text parse'] } };
    const result = importPropellerDataset(request);
    expect(result.errors).toEqual([]);
    expect(result.dataset?.forwardSweeps[0].observations).toHaveLength(2);
    expect(validatePropellerDataset(result.dataset!).warnings.join(' ')).toMatch(/efficiency/i);
  });

  it('supports the documented generic CSV format with an explicit condition', () => {
    const request: PropellerImportRequest = { format: 'generic-csv', condition: 'forward-flight', text: 'J,CT,CP,eta\n0.1,0.08,0.03,0.267\n0.2,0.07,0.028,0.5', datasetIdentity: { id: 'generic', manufacturer: 'Test', model: 'fixed-pitch', diameterM: 0.2, bladeCount: 2 }, rpm: 4000, sourceFile: source, provenance: { dataClassification: 'user-entered', sourceName: 'Generic CSV fixture', sourceUrlOrDocumentReference: 'user-entered://m9.3', operatingConditions: {}, uncertaintiesOrLimitations: ['fixture'], extractionProcedure: ['documented generic CSV parse'] } };
    expect(importPropellerDataset(request).dataset?.forwardSweeps[0].observations).toHaveLength(2);
  });

  it('recovers exact source-point values and dimensional static performance', () => {
    const result = evaluatePropellerPerformance({ dataset: uiucApcE12x6, condition: 'static', rpm: 3960, axialInflowVelocityMs: 0, densityKgM3: 1.225, speedOfSoundMs: 340 });
    expect(result.contract.status).toBe('supported');
    expect(result.thrustCoefficient).toBeCloseTo(0.099843, 12);
    expect(result.powerCoefficient).toBeCloseTo(0.031623, 12);
    expect(result.advanceRatio).toBe(0);
    expect(result.usefulThrustPowerW).toBe(0);
    expect(result.propellerEfficiency).toBeUndefined();
    expect(result.absorbedTorqueNm).toBeCloseTo(result.absorbedPowerW / (2 * Math.PI * (3960 / 60)), 12);
  });

  it('interpolates irregular RPM and advance-ratio sweeps only within shared coverage', () => {
    const result = evaluatePropellerPerformance({ dataset: uiucApcE12x6, condition: 'forward-flight', rpm: 4500, axialInflowVelocityMs: 10, densityKgM3: 1.225, speedOfSoundMs: 340 });
    expect(result.contract.status).toBe('supported');
    expect(result.interpolation.sweepIds).toHaveLength(2);
    expect(result.interpolation.rpmBounds).toEqual([4030, 5042]);
    expect(result.propellerEfficiency).toBeGreaterThan(0);
    expect(result.thrustN).toBeGreaterThan(0);
    expect(evaluatePropellerPerformance({ dataset: uiucApcE12x6, condition: 'forward-flight', rpm: 4500, axialInflowVelocityMs: 40, densityKgM3: 1.225, speedOfSoundMs: 340 }).contract.status).toBe('invalid');
  });

  it('rejects incomplete, duplicate and incompatible observations without repairing them', () => {
    const invalid = { ...uiucApcE12x6, forwardSweeps: [{ ...uiucApcE12x6.forwardSweeps[0], observations: [uiucApcE12x6.forwardSweeps[0].observations[0], uiucApcE12x6.forwardSweeps[0].observations[0]] }] };
    expect(validatePropellerDataset(invalid).status).toBe('invalid');
    expect(evaluatePropellerPerformance({ dataset: invalid, condition: 'forward-flight', rpm: 4500, axialInflowVelocityMs: 10, densityKgM3: 1.225, speedOfSoundMs: 340 }).contract.status).toBe('invalid');
  });

  it('keeps static and forward-flight maps separate and rejects zero-RPM conversion', () => {
    expect(evaluatePropellerPerformance({ dataset: m93PropellerLibrary[0], condition: 'forward-flight', rpm: 4006, axialInflowVelocityMs: 0, densityKgM3: 1.225, speedOfSoundMs: 340 }).contract.status).toBe('invalid');
    expect(evaluatePropellerPerformance({ dataset: m93PropellerLibrary[0], condition: 'static', rpm: 0, axialInflowVelocityMs: 0, densityKgM3: 1.225, speedOfSoundMs: 340 }).contract.status).toBe('invalid');
  });
});

const motor: ElectricMotorSpecification = { modelVersion: '1.0.0', id: 'solver-motor', manufacturerOrModel: 'M9.3 solver motor', provenance, ratedVoltageV: 80, kvRpmPerV: 100, effectiveWindingResistanceOhm: 0.15, noLoadCurrentA: 2, maximumCurrentA: 200, maximumRotationalSpeedRpm: 8000, continuousPowerW: 5000, peakPowerW: 7000, continuousOperatingDurationS: 30, peakOperatingDurationS: 30, convention: { kvDefinition: 'mechanical-rpm-per-volt', currentDefinition: 'compatible-effective-motor-current', resistanceDefinition: 'compatible-effective-winding', compatibility: 'compatible-si', notes: [] }, validityBounds: { rpm: { minimum: 1, maximum: 8000, unit: 'rpm' } } };
const esc: ElectronicSpeedControllerSpecification = { modelVersion: '1.0.0', id: 'solver-esc', manufacturerOrModel: 'M9.3 solver ESC', provenance, minimumInputVoltageV: 20, maximumInputVoltageV: 80, maximumContinuousInputCurrentA: 120, maximumPeakInputCurrentA: 150, motorSideCurrentLimitA: 200, continuousPowerW: 6000, peakPowerW: 7000, efficiency: 0.95 };
const battery: BatteryPackSpecification = { modelVersion: '1.0.0', id: 'solver-battery', cell: { modelVersion: '1.0.0', chemistry: 'lithium-ion', manufacturerOrModel: 'solver cell', provenance, nominalVoltageV: 3.6, ratedCapacityAh: 4.2, cellMassKg: .07, internalResistanceOhm: .016, minimumDischargeVoltageV: 2.5, continuousDischargeCurrentA: 45, peakDischargeCurrentA: 60, initialStateOfCharge: 1, minimumStateOfCharge: .2 }, seriesCellCount: 20, parallelCellCount: 2, packMass: { mode: 'complete-pack-mass', completePackMassKg: 3 }, packResistanceAdditionOhm: .02, installationPositionM: [0, 0, 0], provenance };

describe('M9.3 coupled electric-propeller solver', () => {
  it('recovers a manufactured idealized motor/propeller equilibrium independently', () => {
    const a = 0.9; const b = 0.00004; const k = 0.000004; const expectedOmega = 2 * a / (b + Math.sqrt(b * b + 4 * k * a));
    const expectedRpm = expectedOmega * 60 / (2 * Math.PI);
    const dataset = { ...uiucApcE12x6, id: 'manufactured-static', manufacturer: 'Manufactured', model: 'Q=k omega^2', dataRevision: 1, staticSweeps: [4000, 6000].map((rpm) => ({ id: `s-${rpm}`, condition: 'static' as const, rpm, sourceFileId: uiucApcE12x6.provenance.sourceFiles[0].id, operatingConditions: {}, observations: [{ advanceRatio: 0, thrustCoefficient: (k * (rpm * 2 * Math.PI / 60) ** 2) / (1.225 * (rpm / 60) ** 2 * uiucApcE12x6.diameterM ** 4), powerCoefficient: (k * (rpm * 2 * Math.PI / 60) ** 2) * (rpm * 2 * Math.PI / 60) / (1.225 * (rpm / 60) ** 3 * uiucApcE12x6.diameterM ** 5), rawValues: [] }] })) };
    const resistance = (0.0954929658551372 ** 2) / b; const voltage = a * resistance / 0.0954929658551372;
    const request = { motor: { ...motor, ratedVoltageV: 3000, kvRpmPerV: 100, effectiveWindingResistanceOhm: resistance, noLoadCurrentA: 0, maximumCurrentA: 200, continuousPowerW: 30000, peakPowerW: 30000 }, esc: { ...esc, maximumInputVoltageV: 3000, efficiency: 1, continuousPowerW: 30000, peakPowerW: 30000 }, battery: { ...battery, cell: { ...battery.cell, nominalVoltageV: 2200, internalResistanceOhm: 0, minimumDischargeVoltageV: 1 }, seriesCellCount: 1, parallelCellCount: 1, packResistanceAdditionOhm: 0 }, propeller: dataset, altitudeM: 0, trueAirspeedMs: 0, effectiveControllerCommand: voltage / 2200 };
    const result = solveCoupledElectricPropellerOperatingPoint(request);
    expect(result.status).toBe('converged-admissible');
    expect(result.root?.rpm).toBeCloseTo(expectedRpm, 2);
    expect(result.root?.torqueResidualNm).toBeLessThan(1e-5);
  });

  it('couples battery sag and ESC conversion at one common operating point', async () => {
    const result = solveCoupledElectricPropellerOperatingPoint({ motor, esc, battery, propeller: uiucApcE12x6, altitudeM: 0, trueAirspeedMs: 10, effectiveControllerCommand: .68 });
    expect(result.root).toBeDefined();
    expect(result.root!.battery.terminalVoltageV).toBeLessThan(result.root!.battery.openCircuitVoltageV);
    expect(result.root!.battery.currentA).toBeGreaterThan(0);
    expect(Math.abs(result.root!.electricalResidualW)).toBeLessThan(1e-2);
    expect(Math.abs(result.root!.powerBalanceResidualW)).toBeLessThan(1e-8);
  });

  it('reports no-root, stale and unsupported states explicitly', async () => {
    const noRoot = solveCoupledElectricPropellerOperatingPoint({ motor: { ...motor, maximumRotationalSpeedRpm: 100 }, esc, battery, propeller: uiucApcE12x6, altitudeM: 0, trueAirspeedMs: 10, effectiveControllerCommand: .68 });
    expect(['unsupported-map-coverage', 'no-admissible-root']).toContain(noRoot.status);
    expect(solveCoupledElectricPropellerOperatingPoint({ motor, esc, battery, propeller: { ...uiucApcE12x6, dataRevision: 2 }, altitudeM: 0, trueAirspeedMs: 10, effectiveControllerCommand: .68, requestedDatasetRevision: 1 }).status).toBe('stale');
    expect(solveCoupledElectricPropellerOperatingPoint({ motor: { ...motor, performanceMap: {} as never }, esc, battery, propeller: uiucApcE12x6, altitudeM: 0, trueAirspeedMs: 10, effectiveControllerCommand: .68 }).status).toBe('unsupported-map-coverage');
    expect(solveCoupledElectricPropellerOperatingPoint({ motor, esc, battery, propeller: uiucApcE12x6, altitudeM: 0, trueAirspeedMs: 10, effectiveControllerCommand: 0 }).status).toBe('no-admissible-root');
  });

});
