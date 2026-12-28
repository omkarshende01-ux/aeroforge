import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification } from '../domain/propulsion';

const provenance = { classification: 'manufactured-verification' as const, sourceName: 'M9.2 manufactured compatibility fixture', limitations: ['Demonstration fixture only; not a physical qualification dataset.'] };
export const motor: ElectricMotorSpecification = {
  modelVersion: '1.0.0', id: 'm9.2-demo-motor', manufacturerOrModel: 'M9.2 equivalent-circuit fixture', provenance, ratedVoltageV: 80, kvRpmPerV: 100,
  effectiveWindingResistanceOhm: .05, noLoadCurrentA: 2, maximumCurrentA: 100, maximumRotationalSpeedRpm: 8000, continuousPowerW: 5000,
  peakPowerW: 7000, maximumTorqueNm: 12, continuousOperatingDurationS: 30, peakOperatingDurationS: 30, massKg: 8, installationPositionM: [1, 2, 3],
  convention: { kvDefinition: 'mechanical-rpm-per-volt', currentDefinition: 'compatible-effective-motor-current', resistanceDefinition: 'compatible-effective-winding', compatibility: 'compatible-si', notes: [] }, validityBounds: { rpm: { minimum: 0, maximum: 8000, unit: 'rpm' } },
};
export const esc: ElectronicSpeedControllerSpecification = { modelVersion: '1.0.0', id: 'm9.2-demo-esc', manufacturerOrModel: 'M9.2 ESC fixture', provenance, minimumInputVoltageV: 20, maximumInputVoltageV: 80, maximumContinuousInputCurrentA: 120, maximumPeakInputCurrentA: 150, motorSideCurrentLimitA: 110, continuousPowerW: 6000, peakPowerW: 7000, efficiency: .95, massKg: .8, installationPositionM: [0, 0, 0] };
export function makeBattery(seriesCellCount: number, parallelCellCount: number): BatteryPackSpecification {
  return { modelVersion: '1.0.0', id: 'm9.2-demo-battery', cell: { modelVersion: '1.0.0', chemistry: 'lithium-ion', manufacturerOrModel: 'M9.2 cell fixture', provenance, nominalVoltageV: 3.6, ratedCapacityAh: 4.2, cellMassKg: .07, internalResistanceOhm: .016, maximumChargingVoltageV: 4.2, minimumDischargeVoltageV: 2.5, continuousDischargeCurrentA: 45, peakDischargeCurrentA: 60, initialStateOfCharge: 1, minimumStateOfCharge: .2 }, seriesCellCount, parallelCellCount, packMass: { mode: 'cells-plus-additions', enclosureMassKg: .2, wiringMassKg: .1, connectorsMassKg: .1, coolingMassKg: .1, batteryManagementSystemMassKg: .1 }, packResistanceAdditionOhm: .02, installationPositionM: [0, 0, 0], provenance };
}
