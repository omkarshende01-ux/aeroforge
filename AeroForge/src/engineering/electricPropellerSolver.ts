import type {
  CoupledOperatingPointResult,
  CoupledOperatingPointRoot,
  ElectricPropellerOperatingPointRequest,
  OperatingPointIteration,
  PropellerPerformanceEvaluation,
  PropulsionInstallation,
  PropulsionResultContract,
  SharedCoupledOperatingPointResult,
} from '../domain/propulsion';
import { evaluateElectricMotorAtTerminalVoltage } from './electricPropulsion';
import { evaluateElectronicSpeedController, solveBatteryConstantPower } from './electricPropulsion';
import { evaluatePropellerPerformance } from './propellerPerformance';
import { scaleBatteryPack } from './electricPropulsion';
import { sumThrustWrenches, thrustWrench } from './propulsionMechanics';

const TWO_PI = 2 * Math.PI;
const DEFAULT_TOLERANCE_TORQUE = 1e-6;
const DEFAULT_TOLERANCE_POWER = 1e-3;
const DEFAULT_TOLERANCE_ELECTRICAL = 1e-3;
const MAX_INNER_ITERATIONS = 80;

type Candidate = { root?: CoupledOperatingPointRoot; iterations: OperatingPointIteration[]; valid: boolean; residualTorqueNm?: number };

function finite(value: number): boolean { return Number.isFinite(value); }
function positive(value: number): boolean { return finite(value) && value > 0; }
function nonNegative(value: number): boolean { return finite(value) && value >= 0; }
function unique(values: readonly string[]): string[] { return [...new Set(values)]; }
function solverContract(status: PropulsionResultContract['status'], warnings: string[], limitations: string[] = []): PropulsionResultContract { return { modelVersion: 'm9.3-coupled-electric-propeller-1.0.0', status, warnings: unique(warnings), limitations }; }

function componentCompatibility(request: ElectricPropellerOperatingPointRequest): string[] {
  const errors: string[] = [];
  if (request.motor.performanceMap) errors.push('Coupled voltage-command solving currently requires the analytical motor model; a motor map without an invertible voltage/current law is unsupported.');
  if (request.esc.efficiency === undefined && !request.esc.efficiencyMap) errors.push('Coupled solving requires an ESC efficiency or bounded efficiency map.');
  if (!nonNegative(request.effectiveControllerCommand) || request.effectiveControllerCommand > 1) errors.push('Effective controller command must be within [0, 1].');
  if (!nonNegative(request.trueAirspeedMs) || !nonNegative(request.axialInflowVelocityMs ?? request.trueAirspeedMs)) errors.push('Airspeed and axial inflow must be finite and nonnegative.');
  if (request.requestedDatasetRevision !== undefined && request.requestedDatasetRevision !== request.propeller.dataRevision) errors.push('Propeller performance data revision is stale relative to the requested revision.');
  return errors;
}

function speedIntervals(request: ElectricPropellerOperatingPointRequest): Array<[number, number]> {
  const diameterM = request.propeller.diameterM;
  const inflow = request.axialInflowVelocityMs ?? request.trueAirspeedMs;
  const clamp = (interval: [number, number]): [number, number] | undefined => {
    let lower = interval[0]; let upper = interval[1];
    if (request.motor.maximumRotationalSpeedRpm !== undefined) upper = Math.min(upper, request.motor.maximumRotationalSpeedRpm);
    if (request.motor.validityBounds.rpm) { lower = Math.max(lower, request.motor.validityBounds.rpm.minimum); upper = Math.min(upper, request.motor.validityBounds.rpm.maximum); }
    if (request.propeller.rpmLimits?.minimum !== undefined) lower = Math.max(lower, request.propeller.rpmLimits.minimum);
    if (request.propeller.rpmLimits?.maximum !== undefined) upper = Math.min(upper, request.propeller.rpmLimits.maximum);
    return upper >= lower && positive(lower) && positive(upper) ? [lower, upper] : undefined;
  };
  if (inflow === 0) {
    if (request.propeller.staticSweeps.length < 2) return [];
    const sorted = [...request.propeller.staticSweeps].sort((a, b) => a.rpm - b.rpm);
    return [clamp([sorted[0].rpm, sorted[sorted.length - 1].rpm])].filter((value): value is [number, number] => value !== undefined);
  }
  const sweeps = [...request.propeller.forwardSweeps].sort((a, b) => a.rpm - b.rpm);
  const intervals: Array<[number, number]> = [];
  for (let index = 0; index < sweeps.length - 1; index += 1) {
    const lower = sweeps[index]; const upper = sweeps[index + 1];
    const lowerJ = [lower.observations[0]?.advanceRatio ?? Number.NaN, lower.observations.at(-1)?.advanceRatio ?? Number.NaN];
    const upperJ = [upper.observations[0]?.advanceRatio ?? Number.NaN, upper.observations.at(-1)?.advanceRatio ?? Number.NaN];
    if (!finite(lowerJ[0]) || !finite(lowerJ[1]) || !finite(upperJ[0]) || !finite(upperJ[1])) continue;
    const lowerBound = Math.max(lower.rpm, inflow / (Math.min(lowerJ[1], upperJ[1]) * diameterM) * 60);
    const upperBound = Math.min(upper.rpm, inflow / (Math.max(lowerJ[0], upperJ[0]) * diameterM) * 60);
    const interval = clamp([lowerBound, upperBound]);
    if (interval) intervals.push(interval);
  }
  return intervals;
}

function mergeIntervals(intervals: readonly [number, number][]): Array<[number, number]> {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]); const merged: Array<[number, number]> = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1] + 1e-9) last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  return merged;
}

function evaluateCandidate(request: ElectricPropellerOperatingPointRequest, rpm: number, unitMultiplier = 1): Candidate {
  const iterations: OperatingPointIteration[] = [];
  const soc = request.batteryStateOfCharge ?? request.battery.cell.initialStateOfCharge;
  let busVoltageV: number;
  try { busVoltageV = scaleBatteryPack(request.battery, soc).openCircuitVoltageV; } catch { return { iterations, valid: false }; }
  let final: { motor: ReturnType<typeof evaluateElectricMotorAtTerminalVoltage>; esc: ReturnType<typeof evaluateElectronicSpeedController>; battery: ReturnType<typeof solveBatteryConstantPower>; propeller: PropellerPerformanceEvaluation } | undefined;
  for (let iteration = 0; iteration < MAX_INNER_ITERATIONS; iteration += 1) {
    const motorVoltageV = request.effectiveControllerCommand * busVoltageV;
    const motor = evaluateElectricMotorAtTerminalVoltage(request.motor, rpm, motorVoltageV);
    const propeller = evaluatePropellerPerformance({ dataset: request.propeller, condition: (request.axialInflowVelocityMs ?? request.trueAirspeedMs) === 0 ? 'static' : 'forward-flight', rpm, axialInflowVelocityMs: request.axialInflowVelocityMs ?? request.trueAirspeedMs, densityKgM3: request.densityKgM3 ?? 1.225, speedOfSoundMs: request.speedOfSoundMs ?? 340 });
    if (motor.contract.status === 'invalid' || propeller.contract.status === 'invalid' || motor.currentA === undefined || motor.terminalVoltageV === undefined || motor.electricalInputPowerW === undefined) {
      iterations.push({ rpm, valid: false });
      return { iterations, valid: false };
    }
    const esc = evaluateElectronicSpeedController(request.esc, motor.electricalInputPowerW, motor.currentA, motor.terminalVoltageV, busVoltageV);
    const battery = solveBatteryConstantPower(request.battery, soc, esc.inputPowerW * unitMultiplier);
    const nextBusVoltageV = battery.terminalVoltageV;
    const electricalResidualW = battery.terminalPowerW - esc.inputPowerW * unitMultiplier;
    const powerBalanceResidualW = motor.electricalInputPowerW + (esc.lossPowerW ?? 0) - esc.inputPowerW;
    const residualTorqueNm = (motor.shaftTorqueNm ?? Number.NaN) - propeller.absorbedTorqueNm;
    const valid = battery.status === 'valid' && esc.contract.status !== 'invalid' && finite(residualTorqueNm);
    iterations.push({ rpm, residualTorqueNm, batteryVoltageV: nextBusVoltageV, batteryCurrentA: battery.currentA, electricalResidualW, powerBalanceResidualW, valid });
    final = { motor, esc, battery, propeller };
    if (Math.abs(nextBusVoltageV - busVoltageV) <= DEFAULT_TOLERANCE_ELECTRICAL && Math.abs(electricalResidualW) <= DEFAULT_TOLERANCE_POWER) break;
    busVoltageV = 0.5 * busVoltageV + 0.5 * nextBusVoltageV;
  }
  if (!final || final.battery.status === 'invalid' || !finite(final.propeller.absorbedTorqueNm) || final.motor.shaftTorqueNm === undefined || final.motor.shaftPowerW === undefined) return { iterations, valid: false, residualTorqueNm: iterations.at(-1)?.residualTorqueNm };
  const motorLoss = final.motor.totalLossW ?? 0; const escLoss = final.esc.lossPowerW; const batteryLoss = final.battery.internalLossW;
  const root: CoupledOperatingPointRoot = { rpm, motorTorqueNm: final.motor.shaftTorqueNm, propellerAbsorbedTorqueNm: final.propeller.absorbedTorqueNm, shaftPowerW: final.motor.shaftPowerW, propeller: final.propeller, motor: final.motor, esc: final.esc, battery: final.battery, componentLossesW: { motor: motorLoss, esc: escLoss, battery: batteryLoss, total: motorLoss + escLoss + batteryLoss }, motorEfficiency: final.motor.efficiency, propellerEfficiency: final.propeller.propellerEfficiency, overallEfficiency: final.battery.terminalPowerW > 0 ? final.propeller.usefulThrustPowerW / final.battery.terminalPowerW : undefined, torqueResidualNm: final.motor.shaftTorqueNm - final.propeller.absorbedTorqueNm, electricalResidualW: final.battery.terminalPowerW - final.esc.inputPowerW * unitMultiplier, powerBalanceResidualW: final.motor.electricalInputPowerW! + final.esc.lossPowerW - final.esc.inputPowerW, limitViolations: [...final.motor.limitViolations, ...final.esc.limitViolations, ...final.battery.violations] };
  return { root, iterations, valid: final.battery.status === 'valid', residualTorqueNm: root.torqueResidualNm };
}

function rootBetween(request: ElectricPropellerOperatingPointRequest, lower: number, upper: number, multiplier: number, iterations: OperatingPointIteration[]): CoupledOperatingPointRoot | undefined {
  let a = lower; let b = upper; let left = evaluateCandidate(request, a, multiplier); let right = evaluateCandidate(request, b, multiplier); iterations.push(...left.iterations, ...right.iterations);
  if (!left.root || !right.root || !left.valid || !right.valid) return undefined;
  if (Math.abs(left.root.torqueResidualNm) <= DEFAULT_TOLERANCE_TORQUE) return left.root;
  if (Math.abs(right.root.torqueResidualNm) <= DEFAULT_TOLERANCE_TORQUE) return right.root;
  if (left.root!.torqueResidualNm * right.root!.torqueResidualNm > 0) return undefined;
  for (let count = 0; count < 60; count += 1) {
    const mid = 0.5 * (a + b); const result = evaluateCandidate(request, mid, multiplier); iterations.push(...result.iterations);
    if (!result.root || !result.valid) return undefined;
    if (Math.abs(result.root.torqueResidualNm) <= DEFAULT_TOLERANCE_TORQUE) return result.root;
    if (left.root!.torqueResidualNm * result.root.torqueResidualNm <= 0) { b = mid; right = result; } else { a = mid; left = result; }
  }
  const final = evaluateCandidate(request, 0.5 * (a + b), multiplier); iterations.push(...final.iterations); return final.root;
}

function tangentRootBetween(request: ElectricPropellerOperatingPointRequest, lower: number, upper: number, multiplier: number, iterations: OperatingPointIteration[]): CoupledOperatingPointRoot | undefined {
  let a = lower;
  let b = upper;
  let best: CoupledOperatingPointRoot | undefined;
  for (let count = 0; count < 48; count += 1) {
    const leftRpm = a + (b - a) / 3;
    const rightRpm = b - (b - a) / 3;
    const left = evaluateCandidate(request, leftRpm, multiplier);
    const right = evaluateCandidate(request, rightRpm, multiplier);
    iterations.push(...left.iterations, ...right.iterations);
    if (left.root && left.valid && (!best || Math.abs(left.root.torqueResidualNm) < Math.abs(best.torqueResidualNm))) best = left.root;
    if (right.root && right.valid && (!best || Math.abs(right.root.torqueResidualNm) < Math.abs(best.torqueResidualNm))) best = right.root;
    if (!left.root || !right.root || !left.valid || !right.valid) return undefined;
    if (Math.abs(left.root.torqueResidualNm) <= Math.abs(right.root.torqueResidualNm)) b = rightRpm;
    else a = leftRpm;
  }
  const midpoint = evaluateCandidate(request, 0.5 * (a + b), multiplier);
  iterations.push(...midpoint.iterations);
  if (midpoint.root && midpoint.valid && (!best || Math.abs(midpoint.root.torqueResidualNm) < Math.abs(best.torqueResidualNm))) best = midpoint.root;
  return best && Math.abs(best.torqueResidualNm) <= DEFAULT_TOLERANCE_TORQUE ? best : undefined;
}

function dedupeRoots(roots: readonly CoupledOperatingPointRoot[]): CoupledOperatingPointRoot[] { const output: CoupledOperatingPointRoot[] = []; for (const root of roots) if (!output.some((item) => Math.abs(item.rpm - root.rpm) < 1e-3)) output.push(root); return output.sort((a, b) => a.rpm - b.rpm); }

/** Refine a valid/invalid transition without extrapolating into the unsupported region.
 * A lightly loaded root can be closer to the no-load boundary than one coarse scan step.
 */
function supportedEdgeRoot(request: ElectricPropellerOperatingPointRequest, validRpm: number, invalidRpm: number, multiplier: number, iterations: OperatingPointIteration[]): CoupledOperatingPointRoot | undefined {
  let inside = validRpm; let outside = invalidRpm;
  for (let i = 0; i < 40; i++) {
    const rpm = (inside + outside) / 2; const candidate = evaluateCandidate(request, rpm, multiplier); iterations.push(...candidate.iterations);
    if (candidate.valid && candidate.root) inside = rpm; else outside = rpm;
  }
  return rootBetween(request, Math.min(validRpm, inside), Math.max(validRpm, inside), multiplier, iterations);
}

export function solveCoupledElectricPropellerOperatingPoint(request: ElectricPropellerOperatingPointRequest): CoupledOperatingPointResult {
  const errors = componentCompatibility(request);
  const invalidResult = (status: CoupledOperatingPointResult['status'], warnings: string[], intervals: Array<[number, number]> = []): CoupledOperatingPointResult => ({ contract: solverContract(status === 'stale' ? 'stale' : status === 'invalid-input' ? 'invalid' : 'unsupported', warnings), status, roots: [], admissibleRpmIntervals: intervals, iterations: [], convergence: { toleranceTorqueNm: DEFAULT_TOLERANCE_TORQUE, toleranceElectricalW: DEFAULT_TOLERANCE_ELECTRICAL, tolerancePowerW: DEFAULT_TOLERANCE_POWER, iterationCount: 0 }, warnings, limitations: ['Steady-state scalar equilibrium only; no transient motor dynamics, ESC switching, propeller structural model, slipstream, mission integration or takeoff model.'] });
  if (errors.some((message) => message.includes('stale'))) return invalidResult('stale', errors);
  if (errors.length) return invalidResult(errors.some((message) => message.includes('unsupported')) ? 'unsupported-map-coverage' : 'invalid-input', errors);
  if (request.effectiveControllerCommand === 0) return invalidResult('no-admissible-root', ['Zero effective controller command is supported as a stopped condition; it does not establish a positive-torque steady-state equilibrium.']);
  const intervals = mergeIntervals(speedIntervals(request));
  if (intervals.length === 0) return invalidResult('unsupported-map-coverage', ['No connected RPM interval satisfies the propeller, motor and operating-condition bounds.']);
  const iterations: OperatingPointIteration[] = []; const roots: CoupledOperatingPointRoot[] = [];
  for (const interval of intervals) {
    const samples = 80; let previousRpm: number | undefined; let previousResidual: number | undefined; let previousInvalidRpm: number | undefined; const validSamples: Array<{ rpm: number; residual: number }> = [];
    for (let index = 0; index <= samples; index += 1) {
      const rpm = interval[0] + (interval[1] - interval[0]) * index / samples; const candidate = evaluateCandidate(request, rpm); iterations.push(...candidate.iterations);
      if (candidate.root && candidate.valid) {
        if (previousInvalidRpm !== undefined) { const edgeRoot = supportedEdgeRoot(request, rpm, previousInvalidRpm, 1, iterations); if (edgeRoot) roots.push(edgeRoot); }
        previousInvalidRpm = undefined;
        if (Math.abs(candidate.root.torqueResidualNm) <= DEFAULT_TOLERANCE_TORQUE) roots.push(candidate.root);
        validSamples.push({ rpm, residual: candidate.root.torqueResidualNm });
        if (previousRpm !== undefined && previousResidual !== undefined && previousResidual * candidate.root.torqueResidualNm < 0) {
          const root = rootBetween(request, previousRpm, rpm, 1, iterations); if (root) roots.push(root);
        }
        previousRpm = rpm; previousResidual = candidate.root.torqueResidualNm;
      } else {
        if (previousRpm !== undefined) { const edgeRoot = supportedEdgeRoot(request, previousRpm, rpm, 1, iterations); if (edgeRoot) roots.push(edgeRoot); }
        previousRpm = undefined; previousResidual = undefined; previousInvalidRpm = rpm;
      }
    }
    for (let index = 1; index < validSamples.length - 1; index += 1) {
      const previous = validSamples[index - 1]; const current = validSamples[index]; const next = validSamples[index + 1];
      if (Math.abs(current.residual) <= Math.abs(previous.residual) && Math.abs(current.residual) <= Math.abs(next.residual)) {
        const root = tangentRootBetween(request, previous.rpm, next.rpm, 1, iterations); if (root) roots.push(root);
      }
    }
  }
  const uniqueRoots = dedupeRoots(roots);
  if (uniqueRoots.length === 0) return invalidResult('no-admissible-root', ['No admissible torque-equilibrium root was found without bridging an unsupported operating interval.'], intervals);
  const root = uniqueRoots[0]; const status: CoupledOperatingPointResult['status'] = uniqueRoots.length > 1 ? 'multiple-roots' : root.limitViolations.length ? 'converged-limit-violating' : 'converged-admissible';
  return { contract: solverContract(status === 'converged-admissible' ? 'supported' : status === 'multiple-roots' ? 'partial' : 'invalid', status === 'multiple-roots' ? ['Multiple admissible torque-equilibrium roots were found; no unique operating point is selected.'] : []), status, root: uniqueRoots.length === 1 ? root : undefined, roots: uniqueRoots, admissibleRpmIntervals: intervals, iterations, convergence: { toleranceTorqueNm: DEFAULT_TOLERANCE_TORQUE, toleranceElectricalW: DEFAULT_TOLERANCE_ELECTRICAL, tolerancePowerW: DEFAULT_TOLERANCE_POWER, iterationCount: iterations.length, finalTorqueResidualNm: root.torqueResidualNm, finalElectricalResidualW: root.electricalResidualW, finalPowerBalanceResidualW: root.powerBalanceResidualW }, warnings: uniqueRoots.flatMap((item) => item.propeller.warnings), limitations: ['Steady-state scalar equilibrium only; no transient motor dynamics, ESC switching, propeller structural model, slipstream, mission integration or takeoff model.'] };
}

export function solveSharedCoupledElectricPropellerOperatingPoints(requests: readonly ElectricPropellerOperatingPointRequest[]): SharedCoupledOperatingPointResult {
  if (requests.length === 0) return { contract: solverContract('invalid', ['At least one propulsion unit is required.']), status: 'invalid-input', units: [], totalThrustN: 0, totalShaftPowerW: 0, totalBatteryPowerW: 0, totalComponentLossW: 0, warnings: [] };
  const first = requests[0];
  const signature = (request: ElectricPropellerOperatingPointRequest) => JSON.stringify({ motor: { ...request.motor, id: '' }, esc: { ...request.esc, id: '' }, battery: request.battery, batteryStateOfCharge: request.batteryStateOfCharge ?? request.battery.cell.initialStateOfCharge, propeller: request.propeller, requestedDatasetRevision: request.requestedDatasetRevision ?? request.propeller.dataRevision, command: request.effectiveControllerCommand, inflow: request.axialInflowVelocityMs ?? request.trueAirspeedMs, altitudeM: request.altitudeM, densityKgM3: request.densityKgM3 ?? 1.225, speedOfSoundMs: request.speedOfSoundMs ?? 340 });
  const identical = requests.every((request) => signature(request) === signature(first));
  if (!identical) return { contract: solverContract('unsupported', ['Shared coupled solving requires identical units, one matching physical battery/SOC, propeller dataset/revision and atmosphere; use separate explicit evaluations for incompatible requests.']), status: 'unsupported-map-coverage', units: [], totalThrustN: 0, totalShaftPowerW: 0, totalBatteryPowerW: 0, totalComponentLossW: 0, warnings: ['Heterogeneous or incompatible shared-supply coupling remains explicitly unsupported.'] };
  const single = solveCoupledElectricPropellerOperatingPoint(first);
  if (!single.root || single.status === 'multiple-roots') return { contract: single.contract, status: single.status, units: requests.map(() => single), totalThrustN: 0, totalShaftPowerW: 0, totalBatteryPowerW: 0, totalComponentLossW: 0, warnings: single.warnings };
  const multiplierRequest = solveWithMultiplier(first, requests.length);
  if (!multiplierRequest.root) return { contract: multiplierRequest.contract, status: multiplierRequest.status, units: requests.map(() => multiplierRequest), totalThrustN: 0, totalShaftPowerW: 0, totalBatteryPowerW: 0, totalComponentLossW: 0, warnings: multiplierRequest.warnings };
  const root = multiplierRequest.root; const totalThrustN = root.propeller.thrustN * requests.length; const totalShaftPowerW = root.shaftPowerW * requests.length; const totalBatteryPowerW = root.battery.terminalPowerW; const totalComponentLossW = root.componentLossesW.motor * requests.length + root.componentLossesW.esc * requests.length + root.componentLossesW.battery;
  return { contract: multiplierRequest.contract, status: multiplierRequest.status, units: requests.map(() => multiplierRequest), commonBattery: root.battery, totalThrustN, totalShaftPowerW, totalBatteryPowerW, totalComponentLossW, warnings: multiplierRequest.warnings };
}

function solveWithMultiplier(request: ElectricPropellerOperatingPointRequest, multiplier: number): CoupledOperatingPointResult {
  const intervals = mergeIntervals(speedIntervals(request)); const iterations: OperatingPointIteration[] = []; const roots: CoupledOperatingPointRoot[] = [];
  for (const interval of intervals) {
    const samples = 80; let previousRpm: number | undefined; let previousResidual: number | undefined; let previousInvalidRpm: number | undefined; const validSamples: Array<{ rpm: number; residual: number }> = [];
    for (let index = 0; index <= samples; index += 1) {
      const rpm = interval[0] + (interval[1] - interval[0]) * index / samples; const candidate = evaluateCandidate(request, rpm, multiplier); iterations.push(...candidate.iterations);
      if (candidate.root && candidate.valid) {
        if (previousInvalidRpm !== undefined) { const edge = supportedEdgeRoot(request, rpm, previousInvalidRpm, multiplier, iterations); if (edge) roots.push(edge); }
        previousInvalidRpm = undefined;
        if (Math.abs(candidate.root.torqueResidualNm) <= DEFAULT_TOLERANCE_TORQUE) roots.push(candidate.root);
        validSamples.push({ rpm, residual: candidate.root.torqueResidualNm });
        if (previousRpm !== undefined && previousResidual !== undefined && previousResidual * candidate.root.torqueResidualNm < 0) { const root = rootBetween(request, previousRpm, rpm, multiplier, iterations); if (root) roots.push(root); }
        previousRpm = rpm; previousResidual = candidate.root.torqueResidualNm;
      } else {
        if (previousRpm !== undefined) { const edge = supportedEdgeRoot(request, previousRpm, rpm, multiplier, iterations); if (edge) roots.push(edge); }
        previousRpm = undefined; previousResidual = undefined; previousInvalidRpm = rpm;
      }
    }
    for (let index = 1; index < validSamples.length - 1; index += 1) { const previous = validSamples[index - 1]; const current = validSamples[index]; const next = validSamples[index + 1]; if (Math.abs(current.residual) <= Math.abs(previous.residual) && Math.abs(current.residual) <= Math.abs(next.residual)) { const root = tangentRootBetween(request, previous.rpm, next.rpm, multiplier, iterations); if (root) roots.push(root); } }
  }
  const uniqueRoots = dedupeRoots(roots); if (!uniqueRoots.length) return { contract: solverContract('invalid', ['No shared-battery torque-equilibrium root was found.']), status: 'no-admissible-root', roots: [], admissibleRpmIntervals: intervals, iterations, convergence: { toleranceTorqueNm: DEFAULT_TOLERANCE_TORQUE, toleranceElectricalW: DEFAULT_TOLERANCE_ELECTRICAL, tolerancePowerW: DEFAULT_TOLERANCE_POWER, iterationCount: iterations.length }, warnings: [], limitations: ['Identical-unit shared-battery solve only.'] };
  const root = uniqueRoots[0]; const status: CoupledOperatingPointResult['status'] = uniqueRoots.length > 1 ? 'multiple-roots' : root.limitViolations.length ? 'converged-limit-violating' : 'converged-admissible'; return { contract: solverContract(status === 'converged-admissible' ? 'supported' : 'partial', []), status, root, roots: uniqueRoots, admissibleRpmIntervals: intervals, iterations, convergence: { toleranceTorqueNm: DEFAULT_TOLERANCE_TORQUE, toleranceElectricalW: DEFAULT_TOLERANCE_ELECTRICAL, tolerancePowerW: DEFAULT_TOLERANCE_POWER, iterationCount: iterations.length, finalTorqueResidualNm: root.torqueResidualNm, finalElectricalResidualW: root.electricalResidualW, finalPowerBalanceResidualW: root.powerBalanceResidualW }, warnings: [], limitations: ['Identical-unit shared-battery solve only.'] };
}

export function calculateInstalledPropulsionLoad(root: CoupledOperatingPointRoot, installation: PropulsionInstallation, referencePointM: [number, number, number] = [0, 0, 0]) { return thrustWrench(root.propeller.thrustN, installation.thrustDirection, installation.positionM, referencePointM); }

export function sumInstalledPropulsionLoads(loads: readonly ReturnType<typeof calculateInstalledPropulsionLoad>[]) { return sumThrustWrenches(loads); }
