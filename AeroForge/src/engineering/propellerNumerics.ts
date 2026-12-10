import type { PropulsionOperatingCondition } from '../domain/propulsion';
import { propellerTipSpeedDiagnostics, rpmToRadiansPerSecond } from './propulsionMechanics';

function finite(name: string, value: number): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite.`);
}

function nonNegative(name: string, value: number): void {
  finite(name, value);
  if (value < 0) throw new RangeError(`${name} must be nonnegative.`);
}

function positive(name: string, value: number): void {
  finite(name, value);
  if (value <= 0) throw new RangeError(`${name} must be positive.`);
}

function validatePoweredPropellerInputs(densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): void {
  positive('Density', densityKgM3);
  positive('Rotational speed', rotationalSpeedRevS);
  positive('Diameter', diameterM);
}

export function rpmToRevolutionsPerSecond(rpm: number): number {
  nonNegative('RPM', rpm);
  return rpm / 60;
}

export function propellerAdvanceRatio(axialVelocityMs: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Axial velocity', axialVelocityMs);
  positive('Rotational speed', rotationalSpeedRevS);
  positive('Diameter', diameterM);
  return axialVelocityMs / (rotationalSpeedRevS * diameterM);
}

export function thrustCoefficient(thrustN: number, densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Thrust', thrustN);
  validatePoweredPropellerInputs(densityKgM3, rotationalSpeedRevS, diameterM);
  return thrustN / (densityKgM3 * rotationalSpeedRevS ** 2 * diameterM ** 4);
}

export function powerCoefficient(shaftPowerW: number, densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Shaft power', shaftPowerW);
  validatePoweredPropellerInputs(densityKgM3, rotationalSpeedRevS, diameterM);
  return shaftPowerW / (densityKgM3 * rotationalSpeedRevS ** 3 * diameterM ** 5);
}

export function torqueCoefficient(torqueNm: number, densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Torque', torqueNm);
  validatePoweredPropellerInputs(densityKgM3, rotationalSpeedRevS, diameterM);
  return torqueNm / (densityKgM3 * rotationalSpeedRevS ** 2 * diameterM ** 5);
}

export function powerCoefficientFromTorqueCoefficient(cq: number): number {
  nonNegative('Torque coefficient', cq);
  return 2 * Math.PI * cq;
}

export function thrustFromCoefficient(ct: number, densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Thrust coefficient', ct);
  validatePoweredPropellerInputs(densityKgM3, rotationalSpeedRevS, diameterM);
  return ct * densityKgM3 * rotationalSpeedRevS ** 2 * diameterM ** 4;
}

export function shaftPowerFromCoefficient(cp: number, densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Power coefficient', cp);
  validatePoweredPropellerInputs(densityKgM3, rotationalSpeedRevS, diameterM);
  return cp * densityKgM3 * rotationalSpeedRevS ** 3 * diameterM ** 5;
}

export function torqueFromCoefficient(cq: number, densityKgM3: number, rotationalSpeedRevS: number, diameterM: number): number {
  nonNegative('Torque coefficient', cq);
  validatePoweredPropellerInputs(densityKgM3, rotationalSpeedRevS, diameterM);
  return cq * densityKgM3 * rotationalSpeedRevS ** 2 * diameterM ** 5;
}

/** Conventional forward-flight propulsive efficiency; static and zero-power cases are not applicable. */
export function forwardFlightPropulsiveEfficiency(advanceRatio: number, ct: number, cp: number): number | undefined {
  nonNegative('Advance ratio', advanceRatio);
  nonNegative('Thrust coefficient', ct);
  nonNegative('Power coefficient', cp);
  if (advanceRatio === 0 || cp === 0) return undefined;
  const efficiency = advanceRatio * ct / cp;
  if (!Number.isFinite(efficiency) || efficiency < 0 || efficiency > 1) throw new RangeError('Forward-flight propulsive efficiency must be within [0, 1].');
  return efficiency;
}

export function propellerTipSpeedFromOperatingCondition(condition: PropulsionOperatingCondition, diameterM: number) {
  positive('Propeller diameter', diameterM);
  return propellerTipSpeedDiagnostics(diameterM / 2, condition.propellerRpm, condition.axialInflowVelocityMs, condition.speedOfSoundMs);
}

export type ActuatorDiskReference = {
  diskAreaM2: number;
  inducedVelocityMs: number;
  thrustN: number;
  idealPowerW: number;
  idealEfficiency?: number;
  assumptions: string[];
};

function diskArea(diameterM: number): number {
  positive('Propeller diameter', diameterM);
  return Math.PI * diameterM ** 2 / 4;
}

/** Positive induced-velocity branch of steady axial momentum theory. */
export function idealInducedVelocity(thrustN: number, densityKgM3: number, diameterM: number, axialVelocityMs: number): number {
  nonNegative('Thrust', thrustN);
  positive('Density', densityKgM3);
  nonNegative('Axial velocity', axialVelocityMs);
  const area = diskArea(diameterM);
  if (thrustN === 0) return 0;
  const discriminantRoot = Math.sqrt(axialVelocityMs ** 2 + 2 * thrustN / (densityKgM3 * area));
  return thrustN / (densityKgM3 * area * (discriminantRoot + axialVelocityMs));
}

export function idealActuatorDiskThrust(densityKgM3: number, diameterM: number, axialVelocityMs: number, inducedVelocityMs: number): number {
  positive('Density', densityKgM3);
  nonNegative('Axial velocity', axialVelocityMs);
  nonNegative('Induced velocity', inducedVelocityMs);
  return 2 * densityKgM3 * diskArea(diameterM) * inducedVelocityMs * (axialVelocityMs + inducedVelocityMs);
}

export function idealActuatorDiskPower(thrustN: number, axialVelocityMs: number, inducedVelocityMs: number): number {
  nonNegative('Thrust', thrustN);
  nonNegative('Axial velocity', axialVelocityMs);
  nonNegative('Induced velocity', inducedVelocityMs);
  return thrustN * (axialVelocityMs + inducedVelocityMs);
}

export function idealStaticPower(thrustN: number, densityKgM3: number, diameterM: number): number {
  nonNegative('Thrust', thrustN);
  positive('Density', densityKgM3);
  return thrustN ** 1.5 / Math.sqrt(2 * densityKgM3 * diskArea(diameterM));
}

export function idealStaticThrustFromPower(powerW: number, densityKgM3: number, diameterM: number): number {
  nonNegative('Ideal disk power', powerW);
  positive('Density', densityKgM3);
  return (2 * densityKgM3 * diskArea(diameterM) * powerW ** 2) ** (1 / 3);
}

export function idealActuatorDiskReference(input: { thrustN: number; densityKgM3: number; diameterM: number; axialVelocityMs: number }): ActuatorDiskReference {
  const inducedVelocityMs = idealInducedVelocity(input.thrustN, input.densityKgM3, input.diameterM, input.axialVelocityMs);
  const idealPowerW = idealActuatorDiskPower(input.thrustN, input.axialVelocityMs, inducedVelocityMs);
  return {
    diskAreaM2: diskArea(input.diameterM),
    inducedVelocityMs,
    thrustN: input.thrustN,
    idealPowerW,
    idealEfficiency: input.axialVelocityMs > 0 && idealPowerW > 0 ? input.thrustN * input.axialVelocityMs / idealPowerW : undefined,
    assumptions: ['Steady axial incompressible flow.', 'Uniform disk loading.', 'No swirl, tip, compressibility or installation-interference losses.', 'Idealized reference only; not a real propeller prediction.'],
  };
}

export { rpmToRadiansPerSecond };
