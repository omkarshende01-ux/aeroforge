import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import type { PropulsionArchitecture, PropulsionMapRecord, RectilinearScalarMap } from '../domain/propulsion';
import { validatePropulsionArchitecture, isPropulsionResultStale, propulsionArchitectureResultContract } from './propulsionArchitecture';
import { calculatePropulsionMassAccounting } from './propulsionMass';
import { interpolateBoundedBilinear, interpolateBoundedLinear, validateRectilinearScalarMap } from './propulsionMaps';
import {
  auditLegacyAggregatePropulsion,
  constantPowerEnergy,
  convertPowerWithEfficiency,
  createPropulsionOperatingCondition,
  electricalPowerFromVoltageCurrent,
  electricalToShaftPower,
  integratePowerHistory,
  propellerTipSpeedDiagnostics,
  rpmToRadiansPerSecond,
  shaftPowerFromTorque,
  sumThrustWrenches,
  thrustWrench,
  torqueAvailabilityAtSpeed,
  torqueFromShaftPower,
} from './propulsionMechanics';
import {
  forwardFlightPropulsiveEfficiency,
  idealActuatorDiskPower,
  idealActuatorDiskReference,
  idealActuatorDiskThrust,
  idealInducedVelocity,
  idealStaticPower,
  idealStaticThrustFromPower,
  powerCoefficient,
  powerCoefficientFromTorqueCoefficient,
  propellerAdvanceRatio,
  rpmToRevolutionsPerSecond,
  shaftPowerFromCoefficient,
  thrustCoefficient,
  thrustFromCoefficient,
  torqueCoefficient,
  torqueFromCoefficient,
} from './propellerNumerics';

describe('M9.1 propulsion numerical foundation', () => {
  it('converts RPM and conserves shaft power/torque', () => {
    const omega = rpmToRadiansPerSecond(2400);
    expect(omega).toBeCloseTo(2400 * 2 * Math.PI / 60, 12);
    expect(shaftPowerFromTorque(120, omega)).toBeCloseTo(120 * omega, 12);
    expect(torqueFromShaftPower(120 * omega, omega)).toBeCloseTo(120, 12);
  });

  it('distinguishes zero power from unavailable torque at zero speed', () => {
    expect(torqueFromShaftPower(0, 0)).toBe(0);
    expect(torqueAvailabilityAtSpeed(0, 0).status).toBe('zero-power');
    expect(torqueAvailabilityAtSpeed(100, 0).status).toBe('unavailable');
    expect(() => torqueFromShaftPower(100, 0)).toThrow(/zero rotational speed/i);
  });

  it('accounts for electrical power and series efficiency without exceeding unity', () => {
    expect(electricalPowerFromVoltageCurrent(400, 50)).toBe(20_000);
    const conversion = electricalToShaftPower(20_000, 0.9, 0.95);
    expect(conversion.outputPowerW).toBeCloseTo(17_100, 12);
    expect(conversion.lossPowerW).toBeCloseTo(2_900, 12);
    expect(convertPowerWithEfficiency(1000, 1).outputPowerW).toBe(1000);
    expect(() => convertPowerWithEfficiency(1000, 1.01)).toThrow(/between zero and one/i);
  });

  it('integrates constant and independently supplied power histories', () => {
    expect(constantPowerEnergy(5000, 120)).toBe(600_000);
    expect(integratePowerHistory([{ timeS: 0, powerW: 1000 }, { timeS: 10, powerW: 2000 }])).toBe(15_000);
    expect(integratePowerHistory([{ timeS: 0, powerW: 1000 }, { timeS: 5, powerW: 1000 }, { timeS: 10, powerW: 1000 }])).toBe(10_000);
    expect(() => integratePowerHistory([{ timeS: 0, powerW: 1 }, { timeS: 0, powerW: 1 }])).toThrow(/increasing/i);
  });

  it('recovers propeller nondimensional coefficients and dimensions', () => {
    const rho = 1.2; const n = 20; const diameter = 2; const thrust = 1000; const shaftPower = 50_000;
    const torque = shaftPower / (2 * Math.PI * n);
    const ctExpected = thrust / (rho * n ** 2 * diameter ** 4);
    const cpExpected = shaftPower / (rho * n ** 3 * diameter ** 5);
    const cqExpected = torque / (rho * n ** 2 * diameter ** 5);
    expect(propellerAdvanceRatio(40, n, diameter)).toBe(1);
    expect(thrustCoefficient(thrust, rho, n, diameter)).toBeCloseTo(ctExpected, 12);
    expect(powerCoefficient(shaftPower, rho, n, diameter)).toBeCloseTo(cpExpected, 12);
    expect(torqueCoefficient(torque, rho, n, diameter)).toBeCloseTo(cqExpected, 12);
    expect(powerCoefficientFromTorqueCoefficient(cqExpected)).toBeCloseTo(cpExpected, 12);
    expect(thrustFromCoefficient(ctExpected, rho, n, diameter)).toBeCloseTo(thrust, 10);
    expect(shaftPowerFromCoefficient(cpExpected, rho, n, diameter)).toBeCloseTo(shaftPower, 10);
    expect(torqueFromCoefficient(cqExpected, rho, n, diameter)).toBeCloseTo(torque, 10);
    expect(forwardFlightPropulsiveEfficiency(1, ctExpected, cpExpected)).toBeCloseTo(ctExpected / cpExpected, 12);
    expect(forwardFlightPropulsiveEfficiency(0, ctExpected, cpExpected)).toBeUndefined();
    expect(() => forwardFlightPropulsiveEfficiency(1, 2, 1)).toThrow(/within \[0, 1\]/i);
    expect(() => propellerAdvanceRatio(10, 0, diameter)).toThrow(/positive/i);
  });

  it('handles ideal actuator-disk static and forward-flight references', () => {
    const rho = 1.2; const diameter = 2; const area = Math.PI * diameter ** 2 / 4; const thrust = 1000;
    const staticInduced = Math.sqrt(thrust / (2 * rho * area));
    const staticPower = thrust ** 1.5 / Math.sqrt(2 * rho * area);
    expect(idealInducedVelocity(thrust, rho, diameter, 0)).toBeCloseTo(staticInduced, 12);
    expect(idealStaticPower(thrust, rho, diameter)).toBeCloseTo(staticPower, 10);
    expect(idealStaticThrustFromPower(staticPower, rho, diameter)).toBeCloseTo(thrust, 10);
    const forwardInduced = (Math.sqrt(40 ** 2 + 2 * thrust / (rho * area)) - 40) / 2;
    const forwardPower = thrust * (40 + forwardInduced);
    expect(idealInducedVelocity(thrust, rho, diameter, 40)).toBeCloseTo(forwardInduced, 12);
    expect(idealActuatorDiskThrust(rho, diameter, 40, forwardInduced)).toBeCloseTo(thrust, 10);
    expect(idealActuatorDiskPower(thrust, 40, forwardInduced)).toBeCloseTo(forwardPower, 10);
    expect(idealActuatorDiskReference({ thrustN: thrust, densityKgM3: rho, diameterM: diameter, axialVelocityMs: 0 }).idealEfficiency).toBeUndefined();
    expect(idealActuatorDiskReference({ thrustN: thrust, densityKgM3: rho, diameterM: diameter, axialVelocityMs: 40 }).idealEfficiency).toBeCloseTo(thrust * 40 / forwardPower, 10);
  });

  it('creates atmosphere-bound operating conditions and tip diagnostics', () => {
    const condition = createPropulsionOperatingCondition({ altitudeM: 3000, trueAirspeedMs: 50, axialInflowVelocityMs: 48, propellerRpm: 2400, throttleCommand: 0.8 });
    expect(condition.densityKgM3).toBeCloseTo(0.909121861, 6);
    expect(condition.axialInflowVelocityMs).toBe(48);
    const diagnostics = propellerTipSpeedDiagnostics(1, 2400, 48, condition.speedOfSoundMs);
    expect(diagnostics.rotationalTipSpeedMs).toBeCloseTo(251.327412287, 9);
    expect(diagnostics.helicalTipMach).toBeGreaterThan(0);
  });

  it('integrates eccentric and asymmetric thrust installations using the declared frame', () => {
    const forward = thrustWrench(1000, [-1, 0, 0], [0, 2, 1]);
    const aft = thrustWrench(500, [-1, 0, 0], [2, -2, 1]);
    expect(forward.forceN).toEqual([-1000, 0, 0]);
    expect(forward.momentNm).toEqual([0, -1000, 2000]);
    const total = sumThrustWrenches([forward, aft]);
    expect(total.forceN).toEqual([-1500, 0, 0]);
    expect(total.momentNm).toEqual([0, -1500, 1000]);
  });

  it('validates supported architecture, explicit references and unsupported reservations', () => {
    const architecture: PropulsionArchitecture = {
      modelVersion: '1.0.0', revision: 3, id: 'fixture-electric',
      units: [{ id: 'unit-1', kind: 'electric-motor-propeller', motorId: 'motor-1', controllerId: 'controller-1', propellerId: 'prop-1', energySourceId: 'battery-1', support: 'supported' }],
      installations: [{ id: 'install-1', unitId: 'unit-1', positionM: [1, 2, 0], thrustDirection: [-1, 0, 0], componentIds: ['motor-1', 'controller-1', 'prop-1'], energySourceId: 'battery-1' }],
      motors: [{ id: 'motor-1', ratedPowerW: 100_000, dataSource: 'entered' }], engines: [], controllers: [{ id: 'controller-1', maximumInputPowerW: 110_000, dataSource: 'entered' }],
      propellers: [{ id: 'prop-1', diameterM: 2, bladeCount: 2, dataSource: 'entered' }], energyStorage: [{ id: 'battery-1', kind: 'battery', dataSource: 'entered' }], drivetrains: [], reservedKinds: ['turbofan'],
    };
    const validation = validatePropulsionArchitecture(architecture);
    expect(validation.status).toBe('partial');
    expect(validation.errors).toEqual([]);
    expect(validation.unsupportedKinds).toEqual(['turbofan']);
    const contract = propulsionArchitectureResultContract(architecture, validation);
    expect(isPropulsionResultStale({ ...contract, designRevision: 1 }, 2, 3)).toBe(true);
    expect(isPropulsionResultStale({ ...contract, designRevision: 2 }, 2, 3)).toBe(false);
  });

  it('keeps legacy aggregate propulsion explicit and does not apply component efficiency twice', () => {
    const audit = auditLegacyAggregatePropulsion(defaultDesign);
    expect(audit.status).toBe('partial');
    expect(audit.boundaries.installedMaximumShaftPowerW).toBe(defaultDesign.propulsion.shaftPowerW);
    expect(audit.boundaries.effectiveShaftDeliverableEnergyJ).toBe(defaultDesign.propulsion.usableShaftEnergyJ);
    expect(audit.limitations.join(' ')).toMatch(/not multiplied/i);
  });

  it('validates bounded linear and bilinear maps and retains provenance', () => {
    const record: PropulsionMapRecord = {
      modelVersion: '1.0.0', id: 'fixture-map', componentIdentity: 'fixture-propeller', dataClassification: 'manufactured-verification',
      independentVariables: [{ name: 'J', unit: '1' }, { name: 'advance', unit: 'm/s' }], dependentVariables: [{ name: 'CT', unit: '1' }], operatingConditions: {}, validityBounds: { J: { minimum: 0, maximum: 1, unit: '1' } }, rawSourceData: [[0, 0], [1, 1]], interpolationAssumptions: ['Bounded linear interpolation only.'], uncertaintyOrLimitations: ['Manufactured fixture.'], revision: 1,
    };
    const linear = interpolateBoundedLinear([{ coordinate: 0, value: 0 }, { coordinate: 1, value: 10 }], 0.25, record);
    expect(linear.value).toBe(2.5); expect(linear.provenance.mapId).toBe('fixture-map');
    expect(interpolateBoundedLinear([{ coordinate: 0, value: 0 }, { coordinate: 1, value: 10 }], 2, record).status).toBe('out-of-range');
    const map: RectilinearScalarMap = { xAxis: [0, 1], yAxis: [0, 2], values: [[0, 10], [20, 30]], xUnit: '1', yUnit: 'm/s', valueUnit: '1', provenance: record };
    expect(validateRectilinearScalarMap(map).status).toBe('valid');
    const bilinear = interpolateBoundedBilinear(map, 0.25, 1);
    expect(bilinear.value).toBe(12.5); expect(bilinear.provenance.xBounds).toEqual([0, 1]);
    expect(interpolateBoundedBilinear({ ...map, values: [[0, undefined], [20, 30]] }, 0.25, 1).status).toBe('incomplete-cell');
    expect(interpolateBoundedBilinear(map, 2, 1).status).toBe('out-of-range');
    expect(validateRectilinearScalarMap({ ...map, xAxis: [0, 0] }).status).toBe('invalid');
    expect(validateRectilinearScalarMap({ ...map, values: [[0, 10]] }).status).toBe('invalid');
  });

  it('accounts for owned component mass without silently double-counting legacy entries', () => {
    const result = calculatePropulsionMassAccounting([
      { id: 'motor', kind: 'motor', massKg: 50, positionM: [1, 0, 0], source: 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false },
      { id: 'prop', kind: 'propeller', massKg: 10, positionM: [1, 0, 0], source: 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false },
      { id: 'battery', kind: 'battery-system', massKg: 100, positionM: [3, 0, 0], source: 'estimated', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: true },
    ]);
    expect(result.status).toBe('partial');
    expect(result.ownedMassKg).toBe(60);
    expect(result.centerOfMassM?.[0]).toBeCloseTo(1, 12);
    expect(result.warnings.join(' ')).toMatch(/already included/i);
    expect(result.complete).toBe(false);
  });
});
