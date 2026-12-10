import { describe, expect, it } from 'vitest';
import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification, MotorPerformanceMap } from '../domain/propulsion';
import {
  batteryStateAtCurrent,
  constantCurrentEndurance,
  constantPowerEndurance,
  deriveMotorConstants,
  electricPropulsionMassSummary,
  evaluateElectricMotor,
  evaluateElectricPowertrain,
  evaluateElectronicSpeedController,
  evaluateSharedElectricPowertrain,
  scaleBatteryPack,
  simulateBatteryDischarge,
  solveBatteryConstantPower,
  validateElectricMotorSpecification,
} from './electricPropulsion';

const provenance = (sourceName: string, classification: 'measured' | 'manufacturer-supplied' | 'estimated' | 'user-entered' | 'manufactured-verification' | 'calculated' = 'manufactured-verification') => ({ classification, sourceName, limitations: ['M9.2 test fixture; not a physical qualification dataset.'] });

const motor = (overrides: Partial<ElectricMotorSpecification> = {}): ElectricMotorSpecification => ({
  modelVersion: '1.0.0', id: 'motor-test', manufacturerOrModel: 'M9.2 test motor', provenance: provenance('M9.2 test fixture'), ratedVoltageV: 80,
  kvRpmPerV: 100, effectiveWindingResistanceOhm: 0.05, noLoadCurrentA: 2, maximumCurrentA: 100, maximumRotationalSpeedRpm: 8000,
  continuousPowerW: 5000, peakPowerW: 7000, maximumTorqueNm: 12, continuousOperatingDurationS: 30, peakOperatingDurationS: 30,
  massKg: 8, installationPositionM: [1, 2, 3], convention: { kvDefinition: 'mechanical-rpm-per-volt', currentDefinition: 'compatible-effective-motor-current', resistanceDefinition: 'compatible-effective-winding', compatibility: 'compatible-si', notes: [] }, validityBounds: { rpm: { minimum: 0, maximum: 8000, unit: 'rpm' } }, ...overrides,
});

const esc = (overrides: Partial<ElectronicSpeedControllerSpecification> = {}): ElectronicSpeedControllerSpecification => ({
  modelVersion: '1.0.0', id: 'esc-test', manufacturerOrModel: 'M9.2 test ESC', provenance: provenance('M9.2 test fixture'), minimumInputVoltageV: 20,
  maximumInputVoltageV: 80, maximumContinuousInputCurrentA: 120, maximumPeakInputCurrentA: 150, motorSideCurrentLimitA: 110, continuousPowerW: 6000,
  peakPowerW: 7000, efficiency: 0.95, massKg: 0.8, installationPositionM: [0, 0, 0], ...overrides,
});

const battery = (overrides: Partial<BatteryPackSpecification> = {}): BatteryPackSpecification => ({
  modelVersion: '1.0.0', id: 'battery-test', cell: {
    modelVersion: '1.0.0', chemistry: 'lithium-ion', manufacturerOrModel: 'M9.2 test cell', provenance: provenance('M9.2 test fixture'), nominalVoltageV: 3.6,
    ratedCapacityAh: 4.2, cellMassKg: 0.07, internalResistanceOhm: 0.016, maximumChargingVoltageV: 4.2, minimumDischargeVoltageV: 2.5,
    continuousDischargeCurrentA: 45, peakDischargeCurrentA: 60, initialStateOfCharge: 1, minimumStateOfCharge: 0.2,
  }, seriesCellCount: 20, parallelCellCount: 2, packMass: { mode: 'cells-plus-additions', enclosureMassKg: 0.2, wiringMassKg: 0.1, connectorsMassKg: 0.1, coolingMassKg: 0.1, batteryManagementSystemMassKg: 0.1 },
  packResistanceAdditionOhm: 0.02, installationPositionM: [0, 0, 0], provenance: provenance('M9.2 test fixture'), ...overrides,
});

describe('M9.2 electric motor and ESC models', () => {
  it('converts compatible KV to SI back-EMF and torque constants', () => {
    const constants = deriveMotorConstants(motor());
    const expected = 60 / (2 * Math.PI * 100);
    expect(constants.keVPerRadS).toBeCloseTo(expected, 12);
    expect(constants.ktNmPerA).toBeCloseTo(expected, 12);
  });

  it('rejects ambiguous motor conventions and inconsistent constants', () => {
    expect(validateElectricMotorSpecification(motor({ convention: { ...motor().convention, compatibility: 'ambiguous' } })).errors.join(' ')).toMatch(/incompatible|ambiguous/i);
    expect(() => deriveMotorConstants(motor({ kvRpmPerV: 100, torqueConstantNmPerA: 0.2 }))).toThrow(/inconsistent/i);
  });

  it('evaluates a non-ideal equivalent-circuit point with losses and efficiency', () => {
    const result = evaluateElectricMotor(motor(), { rpm: 6000, shaftTorqueNm: 5, method: 'analytical-equivalent-circuit' });
    const ke = 60 / (2 * Math.PI * 100);
    const omega = 6000 * 2 * Math.PI / 60;
    const current = 5 / ke + 2;
    const voltage = ke * omega + current * 0.05;
    expect(result.contract.status).toBe('supported');
    expect(result.currentA).toBeCloseTo(current, 8);
    expect(result.terminalVoltageV).toBeCloseTo(voltage, 8);
    expect(result.shaftPowerW).toBeCloseTo(6000 * 2 * Math.PI / 60 * 5, 8);
    expect(result.copperLossW).toBeCloseTo(current * current * 0.05, 8);
    expect(result.efficiency).toBeCloseTo((result.shaftPowerW ?? 0) / (result.electricalInputPowerW ?? 1), 10);
  });

  it('reports motor operating limits and zero-speed edge cases', () => {
    const limited = evaluateElectricMotor(motor({ maximumCurrentA: 10 }), { rpm: 9000, shaftTorqueNm: 6, method: 'analytical-equivalent-circuit', durationS: 40 });
    expect(limited.limitViolations.map((item) => item.id)).toEqual(expect.arrayContaining(['current', 'rpm', 'duration']));
    expect(evaluateElectricMotor(motor(), { rpm: 0, shaftPowerW: 100, method: 'analytical-equivalent-circuit' }).contract.status).toBe('invalid');
  });

  it('uses an exact bounded performance-map value and rejects extrapolation', () => {
    const map: MotorPerformanceMap = {
      modelVersion: '1.0.0', motorId: 'motor-map', rpmAxis: [1000, 2000], torqueAxisNm: [1, 2],
      fields: { efficiency: { xAxis: [1000, 2000], yAxis: [1, 2], values: [[0.8, 0.82], [0.84, 0.86]], xUnit: 'rpm', yUnit: 'N m', valueUnit: 'fraction', provenance: { modelVersion: '1.0.0', id: 'eff-map', componentIdentity: 'motor-map', dataClassification: 'manufacturer-supplied', manufacturerOrPublication: 'M9.2 map fixture', independentVariables: [{ name: 'RPM', unit: 'rpm' }], dependentVariables: [{ name: 'efficiency', unit: 'fraction' }], operatingConditions: {}, validityBounds: {}, rawSourceData: [[1000, 1, 0.8], [2000, 2, 0.86]], interpolationAssumptions: ['Bounded bilinear interpolation.'], uncertaintyOrLimitations: ['fixture'], revision: 1 } } },
      limitations: ['fixture'],
    };
    const mapped = evaluateElectricMotor(motor({ id: 'motor-map', performanceMap: map }), { rpm: 1500, shaftTorqueNm: 1.5, method: 'performance-map' });
    expect(mapped.contract.status).toBe('partial');
    expect(mapped.efficiency).toBeCloseTo(0.83, 10);
    expect(mapped.mapProvenance?.mapIds).toContain('eff-map');
    expect(evaluateElectricMotor(motor({ id: 'motor-map', performanceMap: map }), { rpm: 2500, shaftTorqueNm: 1.5, method: 'performance-map' }).contract.status).toBe('invalid');
  });

  it('keeps ESC motor current distinct from battery-side current', () => {
    const result = evaluateElectronicSpeedController(esc(), 3000, 50, 65, 40);
    expect(result.outputPowerW).toBe(3000);
    expect(result.inputPowerW).toBeCloseTo(3000 / 0.95, 10);
    expect(result.batterySideCurrentA).toBeCloseTo(result.inputPowerW / 40, 10);
    expect(result.motorSideCurrentA).toBe(50);
    expect(result.lossPowerW).toBeCloseTo(result.inputPowerW - 3000, 10);
  });
});

describe('M9.2 battery and endurance models', () => {
  it('scales cells into an explicit pack without double-counting complete-pack mass', () => {
    const scaled = scaleBatteryPack(battery());
    expect(scaled.nominalVoltageV).toBeCloseTo(72, 10);
    expect(scaled.capacityAh).toBeCloseTo(8.4, 10);
    expect(scaled.resistanceOhm).toBeCloseTo(0.18, 10);
    expect(scaled.cellMassKg).toBeCloseTo(2.8, 10);
    expect(scaled.totalMassKg).toBeCloseTo(3.4, 10);
    expect(scaled.nominalEnergyWh).toBeCloseTo(604.8, 10);
    expect(scaleBatteryPack(battery({ packMass: { mode: 'complete-pack-mass', completePackMassKg: 4.25 } })).totalMassKg).toBeCloseTo(4.25, 10);
  });

  it('models open-circuit voltage, sag, stored power and internal loss', () => {
    const result = batteryStateAtCurrent(battery({ seriesCellCount: 10, parallelCellCount: 1, packResistanceAdditionOhm: 0 }), 1, 10);
    expect(result.openCircuitVoltageV).toBeCloseTo(36, 10);
    expect(result.terminalVoltageV).toBeCloseTo(34.4, 10);
    expect(result.terminalPowerW).toBeCloseTo(344, 10);
    expect(result.internalLossW).toBeCloseTo(16, 10);
  });

  it('solves the stable constant-power branch and rejects infeasible power', () => {
    const pack = battery({ seriesCellCount: 10, parallelCellCount: 1, packResistanceAdditionOhm: 0 });
    const state = solveBatteryConstantPower(pack, 1, 344);
    expect(state.status).toBe('valid');
    expect(state.currentA).toBeCloseTo(10, 8);
    expect(state.terminalVoltageV).toBeCloseTo(34.4, 8);
    expect(solveBatteryConstantPower(pack, 1, 2100).status).toBe('infeasible');
  });

  it('integrates SOC and terminates exactly at the reserve', () => {
    const pack = battery({ seriesCellCount: 10, parallelCellCount: 1, packResistanceAdditionOhm: 0, cell: { ...battery().cell, initialStateOfCharge: 0.5, minimumStateOfCharge: 0.25 } });
    const result = constantCurrentEndurance(pack, 4, 7);
    const expected = (0.5 - 0.25) * 4.2 * 3600 / 4;
    expect(result.status).toBe('terminated-limit');
    expect(result.finalStateOfCharge).toBeCloseTo(0.25, 10);
    expect(result.durationS).toBeCloseTo(expected, 10);
    expect(result.dischargedCapacityAh).toBeCloseTo((0.5 - 0.25) * 4.2, 10);
  });

  it('produces timestep-convergent constant-power endurance results', () => {
    const pack = battery({ seriesCellCount: 10, parallelCellCount: 1, packResistanceAdditionOhm: 0 });
    const coarse = constantPowerEndurance(pack, 200, 10);
    const fine = constantPowerEndurance(pack, 200, 1);
    expect(coarse.finalStateOfCharge).toBeCloseTo(fine.finalStateOfCharge, 3);
    expect(coarse.terminalEnergyDeliveredJ).toBeCloseTo(fine.terminalEnergyDeliveredJ, -1);
  });

  it('rejects invalid discharge histories', () => {
    expect(simulateBatteryDischarge(battery(), [{ durationS: 0, mode: 'constant-current', value: 1 }]).status).toBe('invalid');
  });
});

describe('M9.2 integrated and shared powertrain', () => {
  it('conserves component power through the single-unit chain', () => {
    const result = evaluateElectricPowertrain({ motor: motor(), esc: esc(), battery: battery(), operatingPoint: { rpm: 5000, shaftTorqueNm: 4, method: 'analytical-equivalent-circuit' } });
    expect(result.contract.status).toBe('supported');
    expect(result.battery.terminalPowerW).toBeCloseTo(result.esc.inputPowerW, 8);
    expect(result.totalComponentLossW).toBeCloseTo((result.motor.totalLossW ?? 0) + result.esc.lossPowerW + result.battery.internalLossW, 8);
    expect(result.overallEfficiency).toBeCloseTo((result.shaftPowerW ?? 0) / result.batteryStoredPowerW, 10);
  });

  it('solves a shared battery once for multiple propulsion units', () => {
    const requests = [
      { motor: motor({ id: 'motor-1' }), esc: esc({ id: 'esc-1' }), operatingPoint: { rpm: 4500, shaftTorqueNm: 3, method: 'analytical-equivalent-circuit' as const } },
      { motor: motor({ id: 'motor-2' }), esc: esc({ id: 'esc-2' }), operatingPoint: { rpm: 4500, shaftTorqueNm: 3, method: 'analytical-equivalent-circuit' as const } },
    ];
    const result = evaluateSharedElectricPowertrain(requests, battery());
    expect(result.units).toHaveLength(2);
    expect(result.battery.status).toBe('valid');
    expect(result.units.reduce((sum, unit) => sum + unit.esc.inputPowerW, 0)).toBeCloseTo(result.battery.terminalPowerW, 8);
    expect(result.totalShaftPowerW).toBeCloseTo(result.units.reduce((sum, unit) => sum + (unit.motor.shaftPowerW ?? 0), 0), 8);
  });

  it('accounts for motor, controller and battery mass once', () => {
    const result = electricPropulsionMassSummary(motor(), esc(), battery());
    expect(result.ownedMassKg).toBeCloseTo(12.2, 10);
    expect(result.components).toHaveLength(3);
    expect(result.components.filter((component) => component.kind === 'battery-system')).toHaveLength(1);
  });
});
