import { defaultDesign } from '../domain/types';
import type { PropulsionMapRecord, RectilinearScalarMap } from '../domain/propulsion';
import { calculatePropulsionMassAccounting } from '../engineering/propulsionMass';
import { interpolateBoundedBilinear } from '../engineering/propulsionMaps';
import { convertPowerWithEfficiency, auditLegacyAggregatePropulsion, sumThrustWrenches, thrustWrench, shaftPowerFromTorque, rpmToRadiansPerSecond } from '../engineering/propulsionMechanics';
import { idealInducedVelocity, idealStaticPower, powerCoefficient, thrustCoefficient } from '../engineering/propellerNumerics';

export type M91BenchmarkCase = {
  id: string;
  exactInputs: Record<string, number | string | boolean>;
  independentEquation: string;
  expectedOutputs: Record<string, number>;
  aeroforgeOutputs: Record<string, number>;
  absoluteDifferences: Record<string, number>;
  relativeDifferences: Record<string, number>;
  acceptanceThreshold: number;
  validity: 'valid' | 'invalid';
  limitations: string[];
};

function compare(id: string, inputs: Record<string, number | string | boolean>, equation: string, expected: Record<string, number>, actual: Record<string, number>, threshold: number, limitations: string[]): M91BenchmarkCase {
  const absoluteDifferences: Record<string, number> = {};
  const relativeDifferences: Record<string, number> = {};
  let valid = true;
  for (const key of Object.keys(expected)) {
    const difference = Math.abs(actual[key] - expected[key]);
    absoluteDifferences[key] = difference;
    relativeDifferences[key] = expected[key] === 0 ? difference : difference / Math.abs(expected[key]);
    if (difference > threshold && relativeDifferences[key] > threshold) valid = false;
  }
  return { id, exactInputs: inputs, independentEquation: equation, expectedOutputs: expected, aeroforgeOutputs: actual, absoluteDifferences, relativeDifferences, acceptanceThreshold: threshold, validity: valid ? 'valid' : 'invalid', limitations };
}

const mapRecord: PropulsionMapRecord = {
  modelVersion: '1.0.0', id: 'm9.1-manufactured-bilinear', componentIdentity: 'manufactured-propeller', dataClassification: 'manufactured-verification',
  independentVariables: [{ name: 'x', unit: '1' }, { name: 'y', unit: '1' }], dependentVariables: [{ name: 'value', unit: '1' }], operatingConditions: {}, validityBounds: {}, rawSourceData: [[0, 0, 0], [1, 0, 10], [0, 1, 20], [1, 1, 30]], interpolationAssumptions: ['Bounded rectilinear bilinear interpolation only.'], uncertaintyOrLimitations: ['Manufactured numerical fixture; not physical propeller data.'], revision: 1,
};

export function runM91Benchmarks(): M91BenchmarkCase[] {
  const rho = 1.2; const diameterM = 2; const rotationalSpeedRevS = 20; const thrustN = 1000; const shaftPowerW = 50_000;
  const torqueNm = shaftPowerW / (2 * Math.PI * rotationalSpeedRevS);
  const areaM2 = Math.PI * diameterM ** 2 / 4;
  const staticInducedMs = Math.sqrt(thrustN / (2 * rho * areaM2));
  const forwardSpeedMs = 40;
  const forwardInducedMs = (Math.sqrt(forwardSpeedMs ** 2 + 2 * thrustN / (rho * areaM2)) - forwardSpeedMs) / 2;
  const map: RectilinearScalarMap = { xAxis: [0, 1], yAxis: [0, 1], values: [[0, 10], [20, 30]], xUnit: '1', yUnit: '1', valueUnit: '1', provenance: mapRecord };
  const mapResult = interpolateBoundedBilinear(map, 0.25, 0.5);
  const cases: M91BenchmarkCase[] = [
    compare('A-electric-to-shaft', { voltageV: 400, currentA: 50, motorEfficiency: 0.9, controllerEfficiency: 0.95 }, 'Pshaft = V I eta_motor eta_controller', { shaftPowerW: 20_000 * 0.9 * 0.95 }, { shaftPowerW: convertPowerWithEfficiency(20_000, 0.9 * 0.95).outputPowerW }, 1e-12, ['Manufactured electrical conversion case; no motor map or battery electrochemistry.']),
    compare('B-shaft-torque-speed', { rpm: 2400, torqueNm: 120 }, 'omega = 2 pi RPM / 60; P = Q omega', { omegaRadS: 2400 * 2 * Math.PI / 60, shaftPowerW: 120 * (2400 * 2 * Math.PI / 60) }, { omegaRadS: rpmToRadiansPerSecond(2400), shaftPowerW: shaftPowerFromTorque(120, rpmToRadiansPerSecond(2400)) }, 1e-12, ['Manufactured shaft-mechanics case; capability maps are not inferred.']),
    compare('C-propeller-coefficients', { rhoKgM3: rho, nRevS: rotationalSpeedRevS, diameterM, thrustN, shaftPowerW }, 'CT=T/(rho n^2 D^4); CP=P/(rho n^3 D^5)', { ct: thrustN / (rho * rotationalSpeedRevS ** 2 * diameterM ** 4), cp: shaftPowerW / (rho * rotationalSpeedRevS ** 3 * diameterM ** 5) }, { ct: thrustCoefficient(thrustN, rho, rotationalSpeedRevS, diameterM), cp: powerCoefficient(shaftPowerW, rho, rotationalSpeedRevS, diameterM) }, 1e-12, ['Manufactured coefficient conversion; no CT/CP data map is claimed.']),
    compare('D-static-actuator-disk', { rhoKgM3: rho, diameterM, thrustN, axialVelocityMs: 0 }, 'vi=sqrt(T/(2 rho A)); P=T vi', { inducedVelocityMs: staticInducedMs, idealPowerW: thrustN * staticInducedMs }, { inducedVelocityMs: idealInducedVelocity(thrustN, rho, diameterM, 0), idealPowerW: idealStaticPower(thrustN, rho, diameterM) }, 1e-12, ['Ideal actuator-disk reference only; not a real propeller prediction.']),
    compare('E-forward-actuator-disk', { rhoKgM3: rho, diameterM, thrustN, axialVelocityMs: forwardSpeedMs }, 'vi=(sqrt(V^2+2T/(rho A))-V)/2; P=T(V+vi)', { inducedVelocityMs: forwardInducedMs, idealPowerW: thrustN * (forwardSpeedMs + forwardInducedMs) }, { inducedVelocityMs: idealInducedVelocity(thrustN, rho, diameterM, forwardSpeedMs), idealPowerW: thrustN * (forwardSpeedMs + idealInducedVelocity(thrustN, rho, diameterM, forwardSpeedMs)) }, 1e-12, ['Steady axial incompressible idealization; no swirl, tip, compressibility or interference losses.']),
    compare('F-multi-unit-thrust-moment', { forwardThrustN: 1000, aftThrustN: 500 }, 'F=T e; M=(r-r0) cross F', { forceX_N: -1500, momentY_Nm: -1500, momentZ_Nm: 1000 }, (() => { const result = sumThrustWrenches([thrustWrench(1000, [-1, 0, 0], [0, 2, 1]), thrustWrench(500, [-1, 0, 0], [2, -2, 1])]); return { forceX_N: result.forceN[0], momentY_Nm: result.momentNm[1], momentZ_Nm: result.momentNm[2] }; })(), 1e-12, ['Installation forces and moments only; no shaft-reaction torque or aerodynamic interference.']),
    compare('G-bilinear-map', { x: 0.25, y: 0.5 }, 'f=(1-x)(1-y)f00+x(1-y)f10+(1-x)y f01+xy f11', { value: 12.5 }, { value: mapResult.value ?? Number.NaN }, 1e-12, ['Manufactured interpolation fixture; extrapolation and incomplete cells are rejected.']),
    compare('H-legacy-aggregate-regression', { shaftPowerW: defaultDesign.propulsion.shaftPowerW, propulsiveEfficiency: defaultDesign.propulsion.propulsiveEfficiency, usableShaftEnergyJ: defaultDesign.propulsion.usableShaftEnergyJ, reserveFraction: defaultDesign.propulsion.reserveFraction }, 'Legacy aggregate values remain unchanged and are audited without applying new component efficiencies.', { shaftPowerW: defaultDesign.propulsion.shaftPowerW, effectiveShaftEnergyJ: defaultDesign.propulsion.usableShaftEnergyJ }, (() => { const audit = auditLegacyAggregatePropulsion(defaultDesign); return { shaftPowerW: audit.boundaries.installedMaximumShaftPowerW, effectiveShaftEnergyJ: audit.boundaries.effectiveShaftDeliverableEnergyJ }; })(), 0, ['Regression scope is legacy aggregate bookkeeping only; takeoff remains unevaluated.']),
  ];
  return cases;
}

export function summarizeM91Benchmarks(cases = runM91Benchmarks()): { caseCount: number; validCount: number; maximumAbsoluteDifference: number; maximumRelativeDifference: number; cases: M91BenchmarkCase[] } {
  return {
    caseCount: cases.length,
    validCount: cases.filter((item) => item.validity === 'valid').length,
    maximumAbsoluteDifference: Math.max(...cases.flatMap((item) => Object.values(item.absoluteDifferences))),
    maximumRelativeDifference: Math.max(...cases.flatMap((item) => Object.values(item.relativeDifferences))),
    cases,
  };
}

export function calculateM91OwnedMassFixture(): number {
  return calculatePropulsionMassAccounting([
    { id: 'motor', kind: 'motor', massKg: 50, positionM: [1, 0, 0], source: 'manufactured-verification', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false },
    { id: 'propeller', kind: 'propeller', massKg: 10, positionM: [1, 0, 0], source: 'manufactured-verification', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false },
  ]).ownedMassKg;
}
