import type {
  PistonEngineEvaluation,
  PistonEngineEvaluationRequest,
  PistonEngineGrid3D,
  PistonEngineImportRequest,
  PistonEngineLimitViolation,
  PistonEngineMapValidation,
  PistonEnginePerformanceMap,
  PistonEngineSpecification,
  PistonFuelConsumptionResult,
  PistonFuelFlowUnit,
  PistonFuelEnduranceResult,
  PistonOperatingPointIteration,
  PistonOperatingPointRoot,
  PistonPropellerOperatingPointRequest,
  PistonPropellerOperatingPointResult,
  PropellerPerformanceDataset,
  PropulsionMassAccountingResult,
  PropulsionMassComponent,
  PropulsionResultContract,
  PropulsionSupportState,
} from '../domain/propulsion';
import { standardAtmosphere } from './atmosphere';
import { evaluatePropellerPerformance } from './propellerPerformance';
import { calculatePropulsionMassAccounting } from './propulsionMass';

const MODEL_ID = 'm9.4-piston-engine-propulsion-1.0.0';
const MAP_MODEL_ID = 'm9.4-piston-engine-map-1.0.0';
const TOLERANCE_TORQUE_NM = 1e-5;
const TOLERANCE_POWER_W = 1e-3;

function finite(value: number): boolean { return Number.isFinite(value); }
function positive(value: number): boolean { return finite(value) && value > 0; }
function nonNegative(value: number): boolean { return finite(value) && value >= 0; }
function unique(values: readonly string[]): string[] { return [...new Set(values)]; }
function contract(status: PropulsionResultContract['status'], warnings: string[] = [], limitations: string[] = []): PropulsionResultContract { return { modelVersion: MODEL_ID, status, warnings: unique(warnings), limitations }; }
function axisValid(axis: readonly number[], name: string, errors: string[]): void { if (axis.length === 0 || axis.some((value) => !finite(value)) || axis.some((value, index) => index > 0 && value <= axis[index - 1])) errors.push(`${name} must be finite and strictly increasing.`); }
function bracket(axis: readonly number[], value: number): { lower: number; upper: number; fraction: number } | undefined {
  if (!axis.length || value < axis[0] || value > axis[axis.length - 1]) return undefined;
  if (axis.length === 1) return { lower: 0, upper: 0, fraction: 0 };
  for (let index = 0; index < axis.length - 1; index += 1) if (value <= axis[index + 1]) { const span = axis[index + 1] - axis[index]; return { lower: index, upper: index + 1, fraction: span > 0 ? (value - axis[index]) / span : 0 }; }
  return { lower: axis.length - 1, upper: axis.length - 1, fraction: 0 };
}
function cell(grid: PistonEngineGrid3D, altitude: number, throttle: number, rpm: number): number | undefined { return grid[altitude]?.[throttle]?.[rpm]; }
function trilinear(grid: PistonEngineGrid3D, altitude: number, throttle: number, rpm: number, altitudeAxis: readonly number[], throttleAxis: readonly number[], rpmAxis: readonly number[]): { value?: number; bounds?: { altitude: [number, number]; throttle: [number, number]; rpm: [number, number] } } {
  const a = bracket(altitudeAxis, altitude); const t = bracket(throttleAxis, throttle); const r = bracket(rpmAxis, rpm);
  if (!a || !t || !r) return {};
  const values = [
    cell(grid, a.lower, t.lower, r.lower), cell(grid, a.lower, t.lower, r.upper), cell(grid, a.lower, t.upper, r.lower), cell(grid, a.lower, t.upper, r.upper),
    cell(grid, a.upper, t.lower, r.lower), cell(grid, a.upper, t.lower, r.upper), cell(grid, a.upper, t.upper, r.lower), cell(grid, a.upper, t.upper, r.upper),
  ];
  if (values.some((value) => value === undefined || !finite(value))) return {};
  const lerp = (x0: number, x1: number, f: number) => x0 + (x1 - x0) * f;
  const low = lerp(lerp(values[0]!, values[1]!, r.fraction), lerp(values[2]!, values[3]!, r.fraction), t.fraction);
  const high = lerp(lerp(values[4]!, values[5]!, r.fraction), lerp(values[6]!, values[7]!, r.fraction), t.fraction);
  return { value: lerp(low, high, a.fraction), bounds: { altitude: [altitudeAxis[a.lower], altitudeAxis[a.upper]], throttle: [throttleAxis[t.lower], throttleAxis[t.upper]], rpm: [rpmAxis[r.lower], rpmAxis[r.upper]] } };
}

function validateGrid(grid: PistonEngineGrid3D, altitudeCount: number, throttleCount: number, rpmCount: number, label: string, errors: string[]): number {
  if (grid.length !== altitudeCount) { errors.push(`${label} altitude dimension does not match the map axis.`); return 0; }
  let checked = 0;
  for (const altitudeRow of grid) { if (altitudeRow.length !== throttleCount) errors.push(`${label} throttle dimension does not match the map axis.`); for (const throttleRow of altitudeRow) { if (throttleRow.length !== rpmCount) errors.push(`${label} RPM dimension does not match the map axis.`); for (const value of throttleRow) { if (value === undefined) errors.push(`${label} contains an incomplete cell; bounded interpolation requires a complete grid.`); else if (!finite(value) || value < 0) errors.push(`${label} contains a nonnegative finite-value violation.`); else checked += 1; } } }
  return checked;
}

export function validatePistonEnginePerformanceMap(map: PistonEnginePerformanceMap): PistonEngineMapValidation {
  const errors: string[] = []; const warnings: string[] = [];
  if (map.modelVersion !== '1.0.0') errors.push('Unsupported piston-engine map version.');
  if (!map.id || !map.engineId) errors.push('Piston-engine map identity is required.');
  axisValid(map.rpmAxis, 'RPM axis', errors); axisValid(map.throttleAxis, 'Throttle axis', errors); axisValid(map.altitudeAxisM, 'Altitude axis', errors);
  let checkedCells = validateGrid(map.shaftPowerW, map.altitudeAxisM.length, map.throttleAxis.length, map.rpmAxis.length, 'Shaft-power map', errors);
  if (map.bsfcGPerKWh) checkedCells += validateGrid(map.bsfcGPerKWh, map.altitudeAxisM.length, map.throttleAxis.length, map.rpmAxis.length, 'BSFC map', errors);
  if (map.fuelFlowKgPerH) checkedCells += validateGrid(map.fuelFlowKgPerH, map.altitudeAxisM.length, map.throttleAxis.length, map.rpmAxis.length, 'Fuel-flow map', errors);
  if (map.provenance.limitations.length === 0) warnings.push('Piston-engine map provenance has no limitations recorded.');
  if (!map.bsfcGPerKWh && !map.fuelFlowKgPerH) warnings.push('No BSFC or direct fuel-flow field is supplied; fuel accounting will be unavailable.');
  return { status: errors.length ? 'invalid' : 'supported', errors, warnings, checkedCells };
}

function validateEngine(engine: PistonEngineSpecification): string[] {
  const errors: string[] = [];
  if (engine.modelVersion !== '1.0.0') errors.push('Unsupported piston-engine specification version.');
  if (!engine.id || !engine.manufacturerOrModel) errors.push('Piston-engine identity is required.');
  if (!positive(engine.ratedShaftPowerW) || !positive(engine.ratedRpm)) errors.push('Rated shaft power and RPM must be positive.');
  if (engine.installationPositionM.some((value) => !finite(value))) errors.push('Engine installation position must be finite.');
  if (!engine.operatingLimits || !positive(engine.operatingLimits.minimumRpm) || !positive(engine.operatingLimits.maximumRpm) || engine.operatingLimits.maximumRpm < engine.operatingLimits.minimumRpm) errors.push('Engine RPM operating limits are invalid.');
  if (!nonNegative(engine.operatingLimits.minimumThrottle) || engine.operatingLimits.maximumThrottle > 1 || engine.operatingLimits.minimumThrottle > engine.operatingLimits.maximumThrottle) errors.push('Engine throttle operating limits must be within [0, 1].');
  if (!positive(engine.fuel.densityKgPerL)) errors.push('Fuel density must be positive.');
  if (engine.gearbox && (!positive(engine.gearbox.engineToPropellerRatio) || engine.gearbox.efficiency <= 0 || engine.gearbox.efficiency > 1)) errors.push('Gearbox ratio and efficiency are invalid.');
  if (engine.performanceMap) { if (engine.performanceMap.engineId !== engine.id) errors.push('Piston-engine map identity does not match the engine.'); const validation = validatePistonEnginePerformanceMap(engine.performanceMap); errors.push(...validation.errors); }
  return errors;
}

export function evaluatePistonEngine(request: PistonEngineEvaluationRequest): PistonEngineEvaluation {
  const { engine, engineRpm, throttle, altitudeM } = request; const errors = validateEngine(engine);
  const limits = engine.operatingLimits; const violations: PistonEngineLimitViolation[] = [];
  if (!finite(engineRpm) || engineRpm < limits.minimumRpm || engineRpm > limits.maximumRpm) violations.push({ id: 'rpm', severity: 'invalid', message: 'Engine RPM is outside the declared operating limits.', actual: engineRpm, limit: limits.maximumRpm, unit: 'rpm' });
  if (!finite(throttle) || throttle < limits.minimumThrottle || throttle > limits.maximumThrottle) violations.push({ id: 'throttle', severity: 'invalid', message: 'Throttle is outside the declared operating limits.', actual: throttle, limit: limits.maximumThrottle, unit: 'fraction' });
  if (!finite(altitudeM) || altitudeM < 0 || (limits.maximumAltitudeM !== undefined && altitudeM > limits.maximumAltitudeM)) violations.push({ id: 'altitude', severity: 'invalid', message: 'Altitude is outside the declared engine operating limits.', actual: altitudeM, limit: limits.maximumAltitudeM, unit: 'm' });
  if (errors.length || violations.some((item) => item.severity === 'invalid')) return { contract: contract('invalid', [...errors, ...violations.map((item) => item.message)]), engineId: engine.id, engineRpm, propellerRpm: Number.NaN, throttle, altitudeM, limitViolations: violations, warnings: [] };
  let shaftPowerW: number | undefined; let bsfc: number | undefined; let fuelFlowKgPerH: number | undefined; let altitudeDerateFactor = 1; let mapProvenance: PistonEngineEvaluation['mapProvenance']; const warnings: string[] = [];
  if (engine.performanceMap) {
    const map = engine.performanceMap; const power = trilinear(map.shaftPowerW, altitudeM, throttle, engineRpm, map.altitudeAxisM, map.throttleAxis, map.rpmAxis);
    if (power.value === undefined || !power.bounds) return { contract: contract('unsupported', ['Requested RPM, throttle and altitude are outside complete piston-engine map coverage.']), engineId: engine.id, engineRpm, propellerRpm: Number.NaN, throttle, altitudeM, limitViolations: violations, warnings: ['No extrapolation is applied to piston-engine maps.'] };
    shaftPowerW = power.value; mapProvenance = { mapId: map.id, revision: map.revision, rpmBounds: power.bounds.rpm, throttleBounds: power.bounds.throttle, altitudeBounds: power.bounds.altitude };
    if (map.bsfcGPerKWh) { const value = trilinear(map.bsfcGPerKWh, altitudeM, throttle, engineRpm, map.altitudeAxisM, map.throttleAxis, map.rpmAxis); bsfc = value.value; }
    if (map.fuelFlowKgPerH) { const value = trilinear(map.fuelFlowKgPerH, altitudeM, throttle, engineRpm, map.altitudeAxisM, map.throttleAxis, map.rpmAxis); fuelFlowKgPerH = value.value; }
  } else if (engine.altitudeModel) {
    if (!engine.naturallyAspirated) return { contract: contract('unsupported', ['Altitude proxy is only available for a declared naturally aspirated engine.']), engineId: engine.id, engineRpm, propellerRpm: Number.NaN, throttle, altitudeM, limitViolations: violations, warnings: [] };
    altitudeDerateFactor = Math.max(0, (standardAtmosphere(altitudeM).densityKgM3 / standardAtmosphere(engine.altitudeModel.referenceAltitudeM).densityKgM3) ** engine.altitudeModel.densityExponent);
    shaftPowerW = engine.ratedShaftPowerW * throttle * Math.min(1, engineRpm / engine.ratedRpm) * altitudeDerateFactor;
    warnings.push('Naturally aspirated altitude behavior is an analytical density-power proxy, not a physical engine validation.');
  } else return { contract: contract('unsupported', ['No piston-engine performance map or explicitly declared altitude/power model is available.']), engineId: engine.id, engineRpm, propellerRpm: Number.NaN, throttle, altitudeM, limitViolations: violations, warnings: [] };
  if (!shaftPowerW || !finite(shaftPowerW) || shaftPowerW < 0) return { contract: contract('invalid', ['Piston-engine map produced an invalid shaft-power value.']), engineId: engine.id, engineRpm, propellerRpm: Number.NaN, throttle, altitudeM, limitViolations: violations, warnings };
  if (limits.maximumPowerW !== undefined && shaftPowerW > limits.maximumPowerW + 1e-9) violations.push({ id: 'power', severity: 'invalid', message: 'Available engine power exceeds the declared maximum.', actual: shaftPowerW, limit: limits.maximumPowerW, unit: 'W' });
  if (limits.continuousPowerW !== undefined && shaftPowerW > limits.continuousPowerW + 1e-9) violations.push({ id: 'power', severity: 'warning', message: 'Available engine power exceeds the declared continuous rating.', actual: shaftPowerW, limit: limits.continuousPowerW, unit: 'W' });
  const ratio = engine.gearbox?.engineToPropellerRatio ?? 1; const gearboxEfficiency = engine.gearbox?.efficiency ?? 1; const omegaEngine = engineRpm * 2 * Math.PI / 60; const propellerRpm = engineRpm / ratio; const propellerPowerW = shaftPowerW * gearboxEfficiency; const engineTorqueNm = omegaEngine > 0 ? shaftPowerW / omegaEngine : 0; const propellerTorqueNm = propellerRpm > 0 ? propellerPowerW / (propellerRpm * 2 * Math.PI / 60) : 0;
  if (engine.maximumTorqueNm !== undefined && engineTorqueNm > engine.maximumTorqueNm + 1e-9) violations.push({ id: 'torque', severity: 'invalid', message: 'Engine torque exceeds the declared maximum.', actual: engineTorqueNm, limit: engine.maximumTorqueNm, unit: 'N m' });
  if (bsfc !== undefined && !positive(bsfc)) warnings.push('BSFC is not positive; fuel flow is unavailable.');
  if (fuelFlowKgPerH === undefined && bsfc !== undefined && positive(bsfc)) fuelFlowKgPerH = bsfc * shaftPowerW / 1000;
  const fuelFlowLPerH = fuelFlowKgPerH !== undefined ? fuelFlowKgPerH / engine.fuel.densityKgPerL : undefined;
  const fuelEnergyRateW = fuelFlowKgPerH !== undefined && engine.fuel.lowerHeatingValueJPerKg !== undefined ? fuelFlowKgPerH / 3600 * engine.fuel.lowerHeatingValueJPerKg : undefined;
  const status: PropulsionSupportState = violations.some((item) => item.severity === 'invalid') ? 'partial' : 'supported';
  return { contract: contract(status, warnings, ['No combustion-cycle, thermal, mixture, detonation, governor, turbocharger or transient model is implemented.']), engineId: engine.id, engineRpm, propellerRpm, throttle, altitudeM, availableEngineShaftPowerW: shaftPowerW, availablePropellerShaftPowerW: propellerPowerW, engineTorqueNm, propellerTorqueNm, gearboxLossW: shaftPowerW - propellerPowerW, bsfcGPerKWh: bsfc, fuelFlowKgPerH, fuelFlowLPerH, fuelEnergyRateW, altitudeDerateFactor, mapProvenance, limitViolations: violations, warnings };
}

function parseRows(text: string): { headers: string[]; rows: number[][]; errors: string[] } {
  const errors: string[] = []; const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean); if (lines.length < 2) return { headers: [], rows: [], errors: ['At least one header and one numeric row are required.'] };
  const split = (line: string) => line.split(/[,\t;]/).map((value) => value.trim()); const headers = split(lines[0]).map((value) => value.toLowerCase().replace(/[^a-z0-9]/g, '')); const rows = lines.slice(1).map((line, index) => split(line).map(Number));
  rows.forEach((row, index) => { if (row.length !== headers.length || row.some((value) => !finite(value))) errors.push(`Row ${index + 2} contains invalid numeric fields.`); }); return { headers, rows, errors };
}
function headerIndex(headers: readonly string[], names: readonly string[]): number | undefined { return headers.findIndex((header) => names.includes(header)) >= 0 ? headers.findIndex((header) => names.includes(header)) : undefined; }

export function importPistonEnginePerformanceMap(request: PistonEngineImportRequest): { map?: PistonEnginePerformanceMap; validation: PistonEngineMapValidation; errors: string[] } {
  const parsed = parseRows(request.text); const errors = [...parsed.errors]; const rpmIndex = headerIndex(parsed.headers, ['rpm', 'enginerpm', 'enginespeed']); const throttleIndex = headerIndex(parsed.headers, ['throttle', 'throttlefraction', 'command']); const altitudeIndex = headerIndex(parsed.headers, ['altitudem', 'altitude', 'heightm']); const powerIndex = headerIndex(parsed.headers, ['powerw', 'shaftpowerw', 'shaftpower']); const bsfcIndex = headerIndex(parsed.headers, ['bsfcgperkwh', 'bsfc', 'specificfuelconsumption']); const flowIndex = headerIndex(parsed.headers, ['fuelflowkgperh', 'fuelflow', 'fuelmassflowkgperh']);
  if ([rpmIndex, throttleIndex, altitudeIndex, powerIndex].some((value) => value === undefined)) errors.push('CSV must contain RPM, throttle, altitude, and shaft-power columns.'); if (bsfcIndex === undefined && flowIndex === undefined) errors.push('CSV must contain BSFC or direct fuel-flow data.');
  if (errors.length) return { validation: { status: 'invalid', errors, warnings: [], checkedCells: 0 }, errors };
  const rpmAxis = [...new Set(parsed.rows.map((row) => row[rpmIndex!]))].sort((a, b) => a - b); const throttleAxis = [...new Set(parsed.rows.map((row) => row[throttleIndex!]))].sort((a, b) => a - b); const altitudeAxisM = [...new Set(parsed.rows.map((row) => row[altitudeIndex!]))].sort((a, b) => a - b); const power: (number | undefined)[][][] = altitudeAxisM.map(() => throttleAxis.map(() => rpmAxis.map(() => undefined as number | undefined))); const bsfc: (number | undefined)[][][] = altitudeAxisM.map(() => throttleAxis.map(() => rpmAxis.map(() => undefined as number | undefined))); const flow: (number | undefined)[][][] = altitudeAxisM.map(() => throttleAxis.map(() => rpmAxis.map(() => undefined as number | undefined)));
  const indexOf = (axis: readonly number[], value: number) => axis.indexOf(value); parsed.rows.forEach((row) => { const a = indexOf(altitudeAxisM, row[altitudeIndex!]); const t = indexOf(throttleAxis, row[throttleIndex!]); const r = indexOf(rpmAxis, row[rpmIndex!]); if (power[a][t][r] !== undefined) errors.push('Duplicate engine-map coordinate.'); power[a][t][r] = row[powerIndex!]; if (bsfcIndex !== undefined) bsfc[a][t][r] = row[bsfcIndex]; if (flowIndex !== undefined) flow[a][t][r] = row[flowIndex]; });
  const map: PistonEnginePerformanceMap = { modelVersion: '1.0.0', id: request.mapId, engineId: request.engineId, rpmAxis, throttleAxis, altitudeAxisM, shaftPowerW: power, bsfcGPerKWh: bsfcIndex !== undefined ? bsfc : undefined, fuelFlowKgPerH: flowIndex !== undefined ? flow : undefined, revision: 1, provenance: { ...request.provenance, sourceFiles: [request.sourceFile] }, limitations: ['Imported grid is bounded and is not extrapolated.'] };
  const validation = validatePistonEnginePerformanceMap(map); const allErrors = [...errors, ...validation.errors]; return { map: allErrors.length === 0 ? map : undefined, validation: { ...validation, errors: allErrors, status: allErrors.length ? 'invalid' : validation.status }, errors: allErrors };
}

function propellerRpmBounds(dataset: PropellerPerformanceDataset, forward: boolean): Array<[number, number]> { const sweeps = forward ? dataset.forwardSweeps : dataset.staticSweeps; if (!sweeps.length) return []; const sorted = [...sweeps].sort((a, b) => a.rpm - b.rpm); return [[sorted[0].rpm, sorted[sorted.length - 1].rpm]]; }
function rootBetween(request: PistonPropellerOperatingPointRequest, lower: number, upper: number, iterations: PistonOperatingPointIteration[]): PistonOperatingPointRoot | undefined {
  let a = lower; let b = upper; let left = evaluatePistonCandidate(request, a); let right = evaluatePistonCandidate(request, b); iterations.push(left.iteration, right.iteration); if (!left.root || !right.root || !left.valid || !right.valid) return undefined; if (Math.abs(left.root.torqueResidualNm) <= TOLERANCE_TORQUE_NM) return left.root; if (Math.abs(right.root.torqueResidualNm) <= TOLERANCE_TORQUE_NM) return right.root; if (left.root.torqueResidualNm * right.root.torqueResidualNm > 0) return undefined;
  for (let count = 0; count < 64; count += 1) { const mid = (a + b) / 2; const result = evaluatePistonCandidate(request, mid); iterations.push(result.iteration); if (!result.root || !result.valid) return undefined; if (Math.abs(result.root.torqueResidualNm) <= TOLERANCE_TORQUE_NM) return result.root; if (left.root!.torqueResidualNm * result.root.torqueResidualNm <= 0) { b = mid; right = result; } else { a = mid; left = result; } }
  return evaluatePistonCandidate(request, (a + b) / 2).root;
}
function evaluatePistonCandidate(request: PistonPropellerOperatingPointRequest, propellerRpm: number): { root?: PistonOperatingPointRoot; iteration: PistonOperatingPointIteration; valid: boolean } {
  const inflow = request.axialInflowVelocityMs ?? request.trueAirspeedMs; const condition = inflow === 0 ? 'static' : 'forward-flight'; const atmosphere = standardAtmosphere(request.altitudeM); const engineRpm = propellerRpm * (request.engine.gearbox?.engineToPropellerRatio ?? 1); const engine = evaluatePistonEngine({ engine: request.engine, engineRpm, throttle: request.throttle, altitudeM: request.altitudeM }); const propeller = evaluatePropellerPerformance({ dataset: request.propeller, condition, rpm: propellerRpm, axialInflowVelocityMs: inflow, densityKgM3: request.densityKgM3 ?? atmosphere.densityKgM3, speedOfSoundMs: request.speedOfSoundMs ?? atmosphere.speedOfSoundMs });
  const valid = engine.contract.status !== 'invalid' && engine.contract.status !== 'unsupported' && propeller.contract.status !== 'invalid' && engine.availablePropellerShaftPowerW !== undefined && engine.propellerTorqueNm !== undefined; const residual = valid ? engine.propellerTorqueNm! - propeller.absorbedTorqueNm : undefined; const iteration: PistonOperatingPointIteration = { propellerRpm, engineRpm, residualTorqueNm: residual, valid };
  if (!valid || residual === undefined) return { iteration, valid: false };
  const root: PistonOperatingPointRoot = { propellerRpm, engineRpm, engineTorqueNm: engine.engineTorqueNm!, propellerAbsorbedTorqueNm: propeller.absorbedTorqueNm, shaftPowerW: propeller.absorbedPowerW, engine, propeller, torqueResidualNm: residual, powerResidualW: engine.availablePropellerShaftPowerW! - propeller.absorbedPowerW, fuelFlowKgPerH: engine.fuelFlowKgPerH, fuelFlowLPerH: engine.fuelFlowLPerH, limitViolations: engine.limitViolations };
  return { root, iteration, valid: true };
}

export function solvePistonEnginePropellerOperatingPoint(request: PistonPropellerOperatingPointRequest): PistonPropellerOperatingPointResult {
  const warnings: string[] = []; if (request.requestedDatasetRevision !== undefined && request.requestedDatasetRevision !== request.propeller.dataRevision) return { contract: contract('stale', ['Propeller dataset revision is stale.']), status: 'stale', roots: [], admissibleRpmIntervals: [], iterations: [], convergence: { toleranceTorqueNm: TOLERANCE_TORQUE_NM, tolerancePowerW: TOLERANCE_POWER_W, iterationCount: 0 }, warnings: ['Requested propeller revision does not match the supplied dataset.'], limitations: [] };
  if (!nonNegative(request.altitudeM) || !nonNegative(request.trueAirspeedMs) || !nonNegative(request.axialInflowVelocityMs ?? request.trueAirspeedMs) || !nonNegative(request.throttle) || request.throttle > 1) return { contract: contract('invalid', ['Altitude, airspeed, inflow and throttle must be finite and nonnegative; throttle must be within [0, 1].']), status: 'invalid-input', roots: [], admissibleRpmIntervals: [], iterations: [], convergence: { toleranceTorqueNm: TOLERANCE_TORQUE_NM, tolerancePowerW: TOLERANCE_POWER_W, iterationCount: 0 }, warnings: [], limitations: [] };
  const intervals = propellerRpmBounds(request.propeller, (request.axialInflowVelocityMs ?? request.trueAirspeedMs) > 0); if (!intervals.length) return { contract: contract('unsupported', ['The selected propeller has no map coverage for the requested static/forward condition.']), status: 'unsupported-map-coverage', roots: [], admissibleRpmIntervals: [], iterations: [], convergence: { toleranceTorqueNm: TOLERANCE_TORQUE_NM, tolerancePowerW: TOLERANCE_POWER_W, iterationCount: 0 }, warnings: [], limitations: [] };
  const roots: PistonOperatingPointRoot[] = []; const iterations: PistonOperatingPointIteration[] = [];
  for (const interval of intervals) { const samples = interval[0] === interval[1] ? 0 : 80; let previousRpm: number | undefined; let previousResidual: number | undefined; const validSamples: Array<{ rpm: number; residual: number }> = []; for (let index = 0; index <= samples; index += 1) { const rpm = samples === 0 ? interval[0] : interval[0] + (interval[1] - interval[0]) * index / samples; const candidate = evaluatePistonCandidate(request, rpm); iterations.push(candidate.iteration); if (candidate.root && candidate.valid) { if (Math.abs(candidate.root.torqueResidualNm) <= TOLERANCE_TORQUE_NM) roots.push(candidate.root); validSamples.push({ rpm, residual: candidate.root.torqueResidualNm }); if (previousRpm !== undefined && previousResidual !== undefined && previousResidual * candidate.root.torqueResidualNm < 0) { const root = rootBetween(request, previousRpm, rpm, iterations); if (root) roots.push(root); } previousRpm = rpm; previousResidual = candidate.root.torqueResidualNm; } else { previousRpm = undefined; previousResidual = undefined; } } }
  const uniqueRoots = roots.filter((root, index) => roots.findIndex((item) => Math.abs(item.propellerRpm - root.propellerRpm) < 1e-3) === index).sort((a, b) => a.propellerRpm - b.propellerRpm); if (!uniqueRoots.length) return { contract: contract('unsupported', ['No admissible engine-propeller torque-equilibrium root was found within connected supported coverage.']), status: 'no-admissible-root', roots: [], admissibleRpmIntervals: intervals, iterations, convergence: { toleranceTorqueNm: TOLERANCE_TORQUE_NM, tolerancePowerW: TOLERANCE_POWER_W, iterationCount: iterations.length }, warnings, limitations: ['Steady-state scalar equilibrium only; no combustion-cycle, thermal, governor, transient, mission or takeoff model.'] };
  const root = uniqueRoots[0]; const status = uniqueRoots.length > 1 ? 'multiple-roots' : root.limitViolations.some((item) => item.severity === 'invalid') ? 'converged-limit-violating' : 'converged-admissible'; return { contract: contract(status === 'converged-admissible' ? 'supported' : status === 'multiple-roots' ? 'partial' : 'invalid', status === 'multiple-roots' ? ['Multiple admissible engine-propeller roots were found; no unique point is selected.'] : []), status, root: uniqueRoots.length === 1 ? root : undefined, roots: uniqueRoots, admissibleRpmIntervals: intervals, iterations, convergence: { toleranceTorqueNm: TOLERANCE_TORQUE_NM, tolerancePowerW: TOLERANCE_POWER_W, iterationCount: iterations.length, finalTorqueResidualNm: root.torqueResidualNm, finalPowerResidualW: root.powerResidualW }, warnings: uniqueRoots.flatMap((item) => item.engine.warnings), limitations: ['Steady-state scalar equilibrium only; no combustion-cycle, thermal, governor, transient, mission or takeoff model.'] };
}

export function calculatePistonFuelConsumption(evaluation: PistonEngineEvaluation, durationS: number): PistonFuelConsumptionResult {
  if (!finite(durationS) || durationS < 0) return { contract: contract('invalid', ['Duration must be finite and nonnegative.']), status: 'invalid', durationS, warnings: [] }; if (evaluation.fuelFlowKgPerH === undefined || evaluation.fuelFlowLPerH === undefined) return { contract: contract('unsupported', ['Fuel flow is unavailable because the engine map has no BSFC or direct fuel-flow field.']), status: 'unavailable', durationS, warnings: ['Fuel consumption cannot be inferred from shaft power without BSFC or direct fuel-flow data.'] };
  const fuelConsumedKg = evaluation.fuelFlowKgPerH * durationS / 3600; const fuelConsumedL = evaluation.fuelFlowLPerH * durationS / 3600; const fuelEnergyConsumedJ = evaluation.fuelEnergyRateW === undefined ? undefined : evaluation.fuelEnergyRateW * durationS; return { contract: contract('supported'), status: 'valid', durationS, fuelFlowKgPerH: evaluation.fuelFlowKgPerH, fuelFlowLPerH: evaluation.fuelFlowLPerH, fuelConsumedKg, fuelConsumedL, fuelEnergyConsumedJ, warnings: [] };
}

export function convertPistonFuelFlow(evaluation: PistonEngineEvaluation, unit: PistonFuelFlowUnit): number | undefined {
  if (evaluation.fuelFlowKgPerH === undefined || evaluation.fuelFlowLPerH === undefined) return undefined;
  if (unit === 'kg/h') return evaluation.fuelFlowKgPerH;
  if (unit === 'L/h') return evaluation.fuelFlowLPerH;
  if (unit === 'lb/h') return evaluation.fuelFlowKgPerH * 2.2046226218487757;
  return evaluation.fuelFlowLPerH * 0.2641720523581484;
}

export function estimatePistonFuelEndurance(evaluation: PistonEngineEvaluation, fuelMassKg: number, reserveFraction: number): PistonFuelEnduranceResult {
  if (!positive(fuelMassKg) || !nonNegative(reserveFraction) || reserveFraction >= 1) return { contract: contract('invalid', ['Fuel mass must be positive and reserve fraction must be within [0, 1).']), status: 'invalid', warnings: [] }; if (evaluation.fuelFlowKgPerH === undefined || evaluation.fuelFlowKgPerH <= 0) return { contract: contract('unsupported', ['Fuel flow is unavailable or nonpositive.']), status: 'unavailable', warnings: [] }; const reserveFuelMassKg = fuelMassKg * reserveFraction; const usableFuelMassKg = fuelMassKg - reserveFuelMassKg; const enduranceS = usableFuelMassKg / evaluation.fuelFlowKgPerH * 3600; return { contract: contract('supported', [], ['Constant operating-point endurance only; this is not a changing-mass mission or range prediction.']), status: 'valid', usableFuelMassKg, enduranceS, enduranceH: enduranceS / 3600, reserveFuelMassKg, warnings: [] };
}

export function calculatePistonPropulsionMassAccounting(engine: PistonEngineSpecification, fuelMassKg: number, fuelPositionM: readonly [number, number, number], fuelSystemMassKg = 0, fuelSystemPositionM: readonly [number, number, number] = engine.installationPositionM, alreadyIncludedInLegacyMassModel = false): PropulsionMassAccountingResult {
  const components: PropulsionMassComponent[] = []; if (engine.massKg !== undefined) components.push({ id: `${engine.id}-engine`, kind: 'engine', massKg: engine.massKg, positionM: engine.installationPositionM, source: engine.provenance.classification === 'manufacturer-supplied' ? 'entered' : engine.provenance.classification === 'manufactured-verification' ? 'manufactured-verification' : 'estimated', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel }); if (fuelSystemMassKg > 0) components.push({ id: `${engine.id}-fuel-system`, kind: 'fuel-system', massKg: fuelSystemMassKg, positionM: fuelSystemPositionM, source: 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel }); components.push({ id: `${engine.id}-fuel`, kind: 'fuel', massKg: fuelMassKg, positionM: fuelPositionM, source: 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel }); return calculatePropulsionMassAccounting(components);
}
