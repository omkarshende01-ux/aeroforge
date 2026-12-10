import type { PropulsionArchitecture, PropulsionArchitectureValidation, PropulsionInstallation, PropulsionResultContract, PropulsionUnit, Vector3 } from '../domain/propulsion';
import { validateUnitVector } from './propulsionMechanics';

const supportedKinds = new Set(['electric-motor-propeller', 'piston-engine-propeller']);

function duplicateIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  return [...duplicates];
}

function finiteVector(vector: Vector3): boolean { return vector.every(Number.isFinite); }

function validateInstallation(installation: PropulsionInstallation, units: readonly PropulsionUnit[]): string[] {
  const errors: string[] = [];
  if (!finiteVector(installation.positionM) || !finiteVector(installation.thrustDirection)) errors.push(`${installation.id}: installation vectors must be finite.`);
  else {
    try { validateUnitVector(installation.thrustDirection, `${installation.id} thrust direction`); }
    catch (error) { errors.push(error instanceof Error ? error.message : `${installation.id}: invalid thrust direction.`); }
  }
  if (!units.some((unit) => unit.id === installation.unitId)) errors.push(`${installation.id}: unit ${installation.unitId} is not defined.`);
  return errors;
}

export function validatePropulsionArchitecture(architecture: PropulsionArchitecture): PropulsionArchitectureValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const allIds = [
    ...architecture.units.map((item) => item.id),
    ...architecture.installations.map((item) => item.id),
    ...architecture.motors.map((item) => item.id),
    ...architecture.engines.map((item) => item.id),
    ...architecture.controllers.map((item) => item.id),
    ...architecture.propellers.map((item) => item.id),
    ...architecture.energyStorage.map((item) => item.id),
    ...architecture.drivetrains.map((item) => item.id),
  ];
  for (const id of duplicateIds(allIds)) errors.push(`Duplicate propulsion component identifier "${id}".`);
  if (!Number.isInteger(architecture.revision) || architecture.revision < 0) errors.push('Propulsion architecture revision must be a nonnegative integer.');
  if (architecture.units.length === 0) errors.push('At least one explicitly identified propulsion unit is required.');
  if (architecture.installations.length !== architecture.units.length) warnings.push('Every supported unit should have exactly one installation before force integration.');

  for (const unit of architecture.units) {
    if (!supportedKinds.has(unit.kind)) warnings.push(`${unit.id}: propulsion kind ${unit.kind} is unsupported by M9.1.`);
    if (unit.kind === 'electric-motor-propeller') {
      if (!architecture.motors.some((motor) => motor.id === unit.motorId)) errors.push(`${unit.id}: motor ${unit.motorId} is not defined.`);
      if (unit.controllerId && !architecture.controllers.some((controller) => controller.id === unit.controllerId)) errors.push(`${unit.id}: controller ${unit.controllerId} is not defined.`);
      if (!architecture.energyStorage.some((storage) => storage.id === unit.energySourceId && storage.kind === 'battery')) errors.push(`${unit.id}: battery ${unit.energySourceId} is not defined.`);
    } else {
      if (!architecture.engines.some((engine) => engine.id === unit.engineId)) errors.push(`${unit.id}: engine ${unit.engineId} is not defined.`);
      if (!architecture.energyStorage.some((storage) => storage.id === unit.energySourceId && storage.kind === 'fuel')) errors.push(`${unit.id}: fuel source ${unit.energySourceId} is not defined.`);
    }
    if (!architecture.propellers.some((propeller) => propeller.id === unit.propellerId)) errors.push(`${unit.id}: propeller ${unit.propellerId} is not defined.`);
    if (unit.drivetrainId && !architecture.drivetrains.some((drivetrain) => drivetrain.id === unit.drivetrainId)) errors.push(`${unit.id}: drivetrain ${unit.drivetrainId} is not defined.`);
  }
  for (const installation of architecture.installations) errors.push(...validateInstallation(installation, architecture.units));
  for (const drivetrain of architecture.drivetrains) {
    if (!Number.isFinite(drivetrain.gearRatio) || drivetrain.gearRatio <= 0) errors.push(`${drivetrain.id}: gear ratio must be positive and finite.`);
    if (!Number.isFinite(drivetrain.efficiency) || drivetrain.efficiency <= 0 || drivetrain.efficiency > 1) errors.push(`${drivetrain.id}: drivetrain efficiency must be in (0, 1].`);
  }
  for (const propeller of architecture.propellers) {
    if (!Number.isFinite(propeller.diameterM) || propeller.diameterM <= 0) errors.push(`${propeller.id}: propeller diameter must be positive and finite.`);
    if (!Number.isInteger(propeller.bladeCount) || propeller.bladeCount < 1) errors.push(`${propeller.id}: blade count must be a positive integer.`);
  }
  const unsupportedKinds = [...new Set(architecture.reservedKinds ?? [])];
  if (unsupportedKinds.length > 0) warnings.push(`Reserved but unsupported propulsion types remain architectural only: ${unsupportedKinds.join(', ')}.`);
  const status = errors.length > 0 ? 'invalid' : unsupportedKinds.length > 0 ? 'partial' : 'supported';
  return { modelVersion: '1.0.0', architectureRevision: architecture.revision, status, validity: errors.length > 0 ? 'invalid' : status === 'supported' ? 'valid' : 'partial', errors, warnings, unsupportedKinds };
}

export function propulsionArchitectureResultContract(architecture: PropulsionArchitecture, validation = validatePropulsionArchitecture(architecture)): PropulsionResultContract {
  return {
    modelVersion: 'm9.1-propulsion-architecture-1.0.0',
    architectureRevision: architecture.revision,
    status: validation.status,
    warnings: validation.warnings,
    limitations: ['No shaft-reaction torque is generated without an explicit rotational convention.', 'Propeller interference, slipstream, governor dynamics and distributed-propulsion interactions are outside M9.1.'],
  };
}

export function isPropulsionResultStale(result: PropulsionResultContract, currentDesignRevision: number, currentArchitectureRevision: number): boolean {
  return result.status === 'stale' ||
    (result.designRevision !== undefined && result.designRevision !== currentDesignRevision) ||
    (result.architectureRevision !== undefined && result.architectureRevision !== currentArchitectureRevision);
}
