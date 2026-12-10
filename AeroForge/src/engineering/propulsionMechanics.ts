import type { AircraftDesign } from '../domain/types';
import type {
  LegacyAggregatePropulsionInputs,
  PropulsionOperatingCondition,
  PropulsionResultContract,
  PropellerTipSpeedDiagnostics,
  Vector3,
} from '../domain/propulsion';
import { standardAtmosphere } from './atmosphere';

const TWO_PI = 2 * Math.PI;
const UNIT_TOLERANCE = 1e-10;

export type PowerAccounting = {
  inputPowerW: number;
  outputPowerW: number;
  lossPowerW: number;
  efficiency: number;
  modelVersion: 'm9.1-power-accounting-1.0.0';
};

export type PowerHistoryPoint = { timeS: number; powerW: number };
export type TorqueAvailability = { status: 'available' | 'zero-power' | 'unavailable'; torqueNm?: number; reason?: string };

export type ThrustWrench = {
  forceN: Vector3;
  momentNm: Vector3;
  positionM: Vector3;
  referencePointM: Vector3;
  thrustMagnitudeN: number;
};

export type LegacyPropulsionAudit = PropulsionResultContract & {
  aggregate: LegacyAggregatePropulsionInputs;
  boundaries: {
    installedMaximumShaftPowerW: number;
    continuousAvailableShaftPowerW: number;
    requiredOperatingPowerW: undefined;
    nominalStoredEnergyJ: number;
    usableStoredEnergyJ: number;
    effectiveShaftDeliverableEnergyJ: number;
  };
  limitations: string[];
};

function requireFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite.`);
}

function requireNonNegative(name: string, value: number): void {
  requireFinite(name, value);
  if (value < 0) throw new RangeError(`${name} must be nonnegative.`);
}

function requirePositive(name: string, value: number): void {
  requireFinite(name, value);
  if (value <= 0) throw new RangeError(`${name} must be positive.`);
}

export function rpmToRadiansPerSecond(rpm: number): number {
  requireNonNegative('RPM', rpm);
  return rpm * TWO_PI / 60;
}

export function shaftPowerFromTorque(torqueNm: number, angularVelocityRadS: number): number {
  requireNonNegative('Torque', torqueNm);
  requireNonNegative('Angular velocity', angularVelocityRadS);
  return torqueNm * angularVelocityRadS;
}

export function torqueFromShaftPower(shaftPowerW: number, angularVelocityRadS: number): number {
  requireNonNegative('Shaft power', shaftPowerW);
  requireNonNegative('Angular velocity', angularVelocityRadS);
  if (angularVelocityRadS === 0) {
    if (shaftPowerW === 0) return 0;
    throw new RangeError('Nonzero shaft power has no finite torque at zero rotational speed.');
  }
  return shaftPowerW / angularVelocityRadS;
}

export function torqueAvailabilityAtSpeed(shaftPowerW: number, angularVelocityRadS: number): TorqueAvailability {
  requireNonNegative('Shaft power', shaftPowerW);
  requireNonNegative('Angular velocity', angularVelocityRadS);
  if (angularVelocityRadS === 0) return shaftPowerW === 0
    ? { status: 'zero-power', torqueNm: 0, reason: 'Zero power at zero speed does not establish available torque.' }
    : { status: 'unavailable', reason: 'Nonzero power at zero speed has no finite torque.' };
  return { status: 'available', torqueNm: shaftPowerW / angularVelocityRadS };
}

export function electricalPowerFromVoltageCurrent(voltageV: number, currentA: number): number {
  requireNonNegative('Voltage', voltageV);
  requireNonNegative('Current', currentA);
  return voltageV * currentA;
}

export function validateEfficiency(efficiency: number, name = 'Efficiency'): number {
  requireFinite(name, efficiency);
  if (efficiency < 0 || efficiency > 1) throw new RangeError(`${name} must be between zero and one.`);
  return efficiency;
}

export function convertPowerWithEfficiency(inputPowerW: number, efficiency: number): PowerAccounting {
  requireNonNegative('Input power', inputPowerW);
  validateEfficiency(efficiency);
  const outputPowerW = inputPowerW * efficiency;
  return { inputPowerW, outputPowerW, lossPowerW: inputPowerW - outputPowerW, efficiency, modelVersion: 'm9.1-power-accounting-1.0.0' };
}

export function seriesEfficiency(efficiencies: readonly number[]): number {
  if (efficiencies.length === 0) throw new RangeError('At least one efficiency is required.');
  return efficiencies.reduce((product, efficiency) => product * validateEfficiency(efficiency), 1);
}

export function electricalToShaftPower(inputPowerW: number, motorEfficiency: number, controllerEfficiency: number, drivetrainEfficiency?: number): PowerAccounting {
  requireNonNegative('Electrical input power', inputPowerW);
  const efficiencies = [motorEfficiency, controllerEfficiency];
  if (drivetrainEfficiency !== undefined) efficiencies.push(drivetrainEfficiency);
  return convertPowerWithEfficiency(inputPowerW, seriesEfficiency(efficiencies));
}

export function constantPowerEnergy(powerW: number, durationS: number): number {
  requireNonNegative('Power', powerW);
  requireNonNegative('Duration', durationS);
  return powerW * durationS;
}

export function integratePowerHistory(history: readonly PowerHistoryPoint[]): number {
  if (history.length < 2) throw new RangeError('At least two power-history points are required.');
  let energyJ = 0;
  for (let index = 0; index < history.length; index += 1) {
    const point = history[index];
    requireFinite('History time', point.timeS);
    requireNonNegative('History power', point.powerW);
    if (index === 0) continue;
    const previous = history[index - 1];
    const durationS = point.timeS - previous.timeS;
    if (durationS <= 0) throw new RangeError('Power-history times must be strictly increasing.');
    energyJ += 0.5 * (previous.powerW + point.powerW) * durationS;
  }
  return energyJ;
}

function vectorSubtract(a: Vector3, b: Vector3): Vector3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: Vector3, b: Vector3): Vector3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(vector: Vector3): number { return Math.hypot(vector[0], vector[1], vector[2]); }
function scale(vector: Vector3, factor: number): Vector3 { return [vector[0] * factor, vector[1] * factor, vector[2] * factor]; }

export function validateUnitVector(vector: Vector3, name = 'Vector'): void {
  if (!vector.every(Number.isFinite)) throw new RangeError(`${name} must contain finite components.`);
  if (Math.abs(norm(vector) - 1) > UNIT_TOLERANCE) throw new RangeError(`${name} must be a unit vector.`);
}

export function thrustWrench(thrustMagnitudeN: number, thrustDirection: Vector3, thrustPositionM: Vector3, referencePointM: Vector3 = [0, 0, 0]): ThrustWrench {
  requireNonNegative('Thrust magnitude', thrustMagnitudeN);
  validateUnitVector(thrustDirection, 'Thrust direction');
  if (![...thrustPositionM, ...referencePointM].every(Number.isFinite)) throw new RangeError('Thrust position and reference point must be finite.');
  const forceN = scale(thrustDirection, thrustMagnitudeN);
  return { forceN, momentNm: cross(vectorSubtract(thrustPositionM, referencePointM), forceN), positionM: thrustPositionM, referencePointM, thrustMagnitudeN };
}

export function sumThrustWrenches(wrenches: readonly ThrustWrench[]): { forceN: Vector3; momentNm: Vector3 } {
  return wrenches.reduce((sum, wrench) => ({ forceN: [sum.forceN[0] + wrench.forceN[0], sum.forceN[1] + wrench.forceN[1], sum.forceN[2] + wrench.forceN[2]], momentNm: [sum.momentNm[0] + wrench.momentNm[0], sum.momentNm[1] + wrench.momentNm[1], sum.momentNm[2] + wrench.momentNm[2]] }), { forceN: [0, 0, 0] as Vector3, momentNm: [0, 0, 0] as Vector3 });
}

export function createPropulsionOperatingCondition(input: {
  altitudeM: number;
  trueAirspeedMs: number;
  axialInflowVelocityMs?: number;
  propellerRpm: number;
  throttleCommand?: number;
  componentOperatingStatus?: PropulsionOperatingCondition['componentOperatingStatus'];
}): PropulsionOperatingCondition {
  requireNonNegative('Altitude', input.altitudeM);
  requireNonNegative('True airspeed', input.trueAirspeedMs);
  const atmosphere = standardAtmosphere(input.altitudeM);
  const axialInflowVelocityMs = input.axialInflowVelocityMs ?? input.trueAirspeedMs;
  requireNonNegative('Axial inflow velocity', axialInflowVelocityMs);
  requireNonNegative('Propeller RPM', input.propellerRpm);
  if (input.throttleCommand !== undefined && (input.throttleCommand < 0 || input.throttleCommand > 1)) throw new RangeError('Throttle command must be between zero and one.');
  return {
    modelVersion: '1.0.0',
    trueAirspeedMs: input.trueAirspeedMs,
    axialInflowVelocityMs,
    densityKgM3: atmosphere.densityKgM3,
    temperatureK: atmosphere.temperatureK,
    pressurePa: atmosphere.pressurePa,
    speedOfSoundMs: atmosphere.speedOfSoundMs,
    altitudeM: input.altitudeM,
    propellerRpm: input.propellerRpm,
    throttleCommand: input.throttleCommand,
    componentOperatingStatus: input.componentOperatingStatus ?? 'operating',
    atmosphereModel: atmosphere.model,
  };
}

export function propellerTipSpeedDiagnostics(propellerRadiusM: number, propellerRpm: number, axialInflowVelocityMs: number, speedOfSoundMs: number): PropellerTipSpeedDiagnostics {
  requirePositive('Propeller radius', propellerRadiusM);
  requireNonNegative('Propeller RPM', propellerRpm);
  requireNonNegative('Axial inflow velocity', axialInflowVelocityMs);
  requirePositive('Speed of sound', speedOfSoundMs);
  const omega = rpmToRadiansPerSecond(propellerRpm);
  const rotationalTipSpeedMs = omega * propellerRadiusM;
  const helicalTipSpeedMs = Math.hypot(axialInflowVelocityMs, rotationalTipSpeedMs);
  return { rotationalTipSpeedMs, helicalTipSpeedMs, helicalTipMach: helicalTipSpeedMs / speedOfSoundMs, assumptions: ['Simplified helical tip-speed estimate; not a full blade-relative-flow solution.'] };
}

export function auditLegacyAggregatePropulsion(design: AircraftDesign): LegacyPropulsionAudit {
  const aggregate = design.propulsion;
  const warnings: string[] = [];
  if (!Number.isFinite(aggregate.shaftPowerW) || aggregate.shaftPowerW < 0) warnings.push('Legacy shaft power is invalid.');
  if (!Number.isFinite(aggregate.propulsiveEfficiency) || aggregate.propulsiveEfficiency <= 0 || aggregate.propulsiveEfficiency > 1) warnings.push('Legacy propulsive efficiency is invalid.');
  if (!Number.isFinite(aggregate.usableShaftEnergyJ) || aggregate.usableShaftEnergyJ < 0) warnings.push('Legacy usable shaft energy is invalid.');
  if (!Number.isFinite(aggregate.reserveFraction) || aggregate.reserveFraction < 0 || aggregate.reserveFraction >= 1) warnings.push('Legacy reserve fraction is invalid.');
  const status = warnings.length ? 'invalid' : 'partial';
  return {
    modelVersion: 'm9.1-legacy-aggregate-audit-1.0.0',
    designRevision: design.revision,
    status,
    warnings,
    aggregate,
    boundaries: {
      installedMaximumShaftPowerW: aggregate.shaftPowerW,
      continuousAvailableShaftPowerW: aggregate.shaftPowerW,
      requiredOperatingPowerW: undefined,
      nominalStoredEnergyJ: aggregate.usableShaftEnergyJ,
      usableStoredEnergyJ: aggregate.usableShaftEnergyJ * (1 - aggregate.reserveFraction),
      effectiveShaftDeliverableEnergyJ: aggregate.usableShaftEnergyJ,
    },
    limitations: [
      'Legacy inputs do not identify electrical input, chemical energy, motor/engine shaft power, propeller shaft power, or a component operating limit separately.',
      'The legacy effective shaft-specific-energy formulation remains authoritative for M4 sizing and is not multiplied by new component efficiencies.',
      'No motor, controller, propeller, engine or battery map is inferred from aggregate inputs.',
    ],
  };
}
