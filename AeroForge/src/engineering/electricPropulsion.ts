import type {
  BatteryCellSpecification,
  BatteryDischargeResult,
  BatteryDischargeSegment,
  BatteryElectricalState,
  BatteryPackScaling,
  BatteryPackSpecification,
  ElectricLimitViolation,
  ElectricMotorEvaluation,
  ElectricMotorSpecification,
  ElectricPowertrainRequest,
  ElectricPowertrainResult,
  ElectronicSpeedControllerEvaluation,
  ElectronicSpeedControllerSpecification,
  MotorPerformanceMap,
  MotorEvaluationMethod,
  MotorOperatingPoint,
  PropulsionMapRecord,
  PropulsionMassComponent,
  PropulsionResultContract,
  SharedElectricPowertrainRequest,
  SharedElectricPowertrainResult,
  ScalarMapPoint,
  Vector3,
} from '../domain/propulsion';
import { interpolateBoundedBilinear, interpolateBoundedLinear, validateLinearMap, validateRectilinearScalarMap } from './propulsionMaps';
import { calculatePropulsionMassAccounting } from './propulsionMass';

const MOTOR_MODEL_ID = 'm9.2-electric-motor-equivalent-circuit';
const ESC_MODEL_ID = 'm9.2-electronic-speed-controller';
const BATTERY_MODEL_ID = 'm9.2-battery-pack-internal-resistance';
const POWERTRAIN_MODEL_ID = 'm9.2-integrated-electric-powertrain';
const EPSILON = 1e-10;

type Validation = { errors: string[]; warnings: string[] };
type MotorConstants = { keVPerRadS: number; ktNmPerA: number; warnings: string[] };

function finite(value: number): boolean { return Number.isFinite(value); }
function positive(value: number): boolean { return finite(value) && value > 0; }
function nonNegative(value: number): boolean { return finite(value) && value >= 0; }
function approximatelyEqual(a: number, b: number, relative = 1e-6): boolean { return Math.abs(a - b) <= relative * Math.max(1, Math.abs(a), Math.abs(b)); }
function unique<T>(values: readonly T[]): T[] { return [...new Set(values)]; }
function sameNumbers(a: readonly number[], b: readonly number[]): boolean { return a.length === b.length && a.every((value, index) => value === b[index]); }

function contract(modelId: string, status: PropulsionResultContract['status'], warnings: string[], limitations: string[], designRevision?: number): PropulsionResultContract {
  return { modelVersion: modelId, status, warnings, limitations, designRevision };
}

function violation(id: ElectricLimitViolation['id'], severity: ElectricLimitViolation['severity'], message: string, actual?: number, limit?: number, unit?: string): ElectricLimitViolation {
  return { id, severity, message, actual, limit, unit };
}

function invalidMotor(spec: ElectricMotorSpecification, method: MotorEvaluationMethod, warnings: string[], errors: string[]): ElectricMotorEvaluation {
  return {
    contract: contract(MOTOR_MODEL_ID, 'invalid', [...warnings, ...errors], ['No motor output is produced from invalid or incompatible parameters.']),
    method, motorId: spec.id, rpm: 0, angularVelocityRadS: 0, limitViolations: errors.map((message) => violation('current', 'invalid', message)),
  };
}

export function validateElectricMotorSpecification(spec: ElectricMotorSpecification): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!spec.id || !spec.manufacturerOrModel) errors.push('Motor identity is required.');
  if (spec.modelVersion !== '1.0.0') errors.push('Unsupported motor specification version.');
  if (spec.convention.compatibility !== 'compatible-si') errors.push('Motor electrical parameter conventions are incompatible or ambiguous for the equivalent-circuit model.');
  if (spec.convention.kvDefinition === 'mechanical-rpm-per-volt' && spec.kvRpmPerV !== undefined && !positive(spec.kvRpmPerV)) errors.push('KV must be positive and finite.');
  if (spec.convention.kvDefinition === 'mechanical-rad-per-sec-per-volt' && spec.kvRpmPerV !== undefined) errors.push('Rad/s per volt KV requires an explicit compatible field; rpm/V is the only accepted M9.2 KV input.');
  if (spec.kvRpmPerV === undefined && spec.torqueConstantNmPerA === undefined) errors.push('Either compatible KV or torque constant is required.');
  if (spec.torqueConstantNmPerA !== undefined && !positive(spec.torqueConstantNmPerA)) errors.push('Torque constant must be positive and finite.');
  for (const [label, value] of [
    ['rated voltage', spec.ratedVoltageV], ['winding resistance', spec.effectiveWindingResistanceOhm], ['no-load current', spec.noLoadCurrentA],
    ['maximum current', spec.maximumCurrentA], ['maximum RPM', spec.maximumRotationalSpeedRpm], ['continuous power', spec.continuousPowerW], ['peak power', spec.peakPowerW],
    ['maximum torque', spec.maximumTorqueNm], ['continuous duration', spec.continuousOperatingDurationS], ['peak duration', spec.peakOperatingDurationS], ['mass', spec.massKg],
  ] as const) if (value !== undefined && !nonNegative(value)) errors.push(`${label} must be finite and nonnegative.`);
  if (spec.effectiveWindingResistanceOhm !== undefined && spec.effectiveWindingResistanceOhm <= 0) errors.push('Effective winding resistance must be positive when supplied.');
  if (spec.maximumCurrentA !== undefined && spec.noLoadCurrentA !== undefined && spec.noLoadCurrentA > spec.maximumCurrentA) errors.push('No-load current cannot exceed the maximum current.');
  if (spec.continuousPowerW !== undefined && spec.peakPowerW !== undefined && spec.peakPowerW < spec.continuousPowerW) errors.push('Peak power cannot be below continuous power.');
  if (spec.continuousOperatingDurationS !== undefined && spec.peakOperatingDurationS !== undefined && spec.peakOperatingDurationS < spec.continuousOperatingDurationS) errors.push('Peak duration cannot be below continuous duration.');
  if (spec.performanceMap) {
    if (spec.performanceMap.motorId !== spec.id) errors.push('Motor map identity does not match the motor specification.');
    for (const map of Object.values(spec.performanceMap.fields)) if (map && validateRectilinearScalarMap(map).status === 'invalid') errors.push('Motor performance map contains invalid axes, dimensions, provenance or values.');
  }
  if (spec.provenance.limitations.length === 0) warnings.push('Motor provenance has no limitations recorded.');
  if (spec.peakPowerW !== undefined && spec.peakOperatingDurationS === undefined) warnings.push('Peak power is declared without a peak duration; thermal sustainability is not established.');
  if (spec.performanceMap && spec.effectiveWindingResistanceOhm !== undefined) warnings.push('Analytical equivalent-circuit and measured-map results remain selectable methods; they must not be combined for the same losses.');
  return { errors, warnings };
}

export function deriveMotorConstants(spec: ElectricMotorSpecification): MotorConstants {
  const validation = validateElectricMotorSpecification(spec);
  if (validation.errors.length > 0) throw new RangeError(validation.errors.join(' '));
  const keVPerRadS = spec.kvRpmPerV !== undefined ? 60 / (2 * Math.PI * spec.kvRpmPerV) : spec.torqueConstantNmPerA!;
  const derivedKt = keVPerRadS;
  if (spec.torqueConstantNmPerA !== undefined && !approximatelyEqual(spec.torqueConstantNmPerA, derivedKt)) throw new RangeError('Supplied KV and KT are inconsistent under the compatible SI convention.');
  return { keVPerRadS, ktNmPerA: spec.torqueConstantNmPerA ?? derivedKt, warnings: validation.warnings };
}

function operatingPointValues(point: MotorOperatingPoint): { rpm: number; omega: number; torqueNm: number; shaftPowerW: number } | { error: string } {
  if (!nonNegative(point.rpm)) return { error: 'Motor RPM must be finite and nonnegative.' };
  const omega = point.rpm * 2 * Math.PI / 60;
  if (point.shaftTorqueNm !== undefined && !nonNegative(point.shaftTorqueNm)) return { error: 'Motor shaft torque must be finite and nonnegative.' };
  if (point.shaftPowerW !== undefined && !nonNegative(point.shaftPowerW)) return { error: 'Motor shaft power must be finite and nonnegative.' };
  if (point.shaftTorqueNm === undefined && point.shaftPowerW === undefined) return { error: 'Supply shaft torque or shaft power.' };
  if (point.shaftPowerW !== undefined && point.shaftPowerW > 0 && omega === 0) return { error: 'Nonzero shaft power is invalid at zero RPM.' };
  const torqueNm = point.shaftTorqueNm ?? (omega > 0 ? point.shaftPowerW! / omega : 0);
  const shaftPowerW = point.shaftPowerW ?? torqueNm * omega;
  if (point.shaftTorqueNm !== undefined && point.shaftPowerW !== undefined && !approximatelyEqual(point.shaftPowerW, point.shaftTorqueNm * omega, 1e-8)) return { error: 'Supplied shaft torque and shaft power are inconsistent at the requested RPM.' };
  return { rpm: point.rpm, omega, torqueNm, shaftPowerW };
}

function motorLimitViolations(spec: ElectricMotorSpecification, rpm: number, torqueNm: number, shaftPowerW: number, currentA: number | undefined, terminalVoltageV: number | undefined, durationS: number | undefined): ElectricLimitViolation[] {
  const violations: ElectricLimitViolation[] = [];
  const check = (id: ElectricLimitViolation['id'], actual: number | undefined, limit: number | undefined, unit: string, label: string) => {
    if (actual !== undefined && limit !== undefined && actual > limit + EPSILON) violations.push(violation(id, 'invalid', `${label} exceeds supplied limit.`, actual, limit, unit));
  };
  check('rpm', rpm, spec.maximumRotationalSpeedRpm, 'rpm', 'RPM');
  check('torque', torqueNm, spec.maximumTorqueNm, 'N m', 'Shaft torque');
  check('current', currentA, spec.maximumCurrentA, 'A', 'Motor current');
  check('continuous-power', shaftPowerW, spec.continuousPowerW, 'W', 'Continuous power');
  if (spec.peakPowerW !== undefined && shaftPowerW > spec.peakPowerW + EPSILON) violations.push(violation('peak-power', 'invalid', 'Peak power exceeds supplied limit.', shaftPowerW, spec.peakPowerW, 'W'));
  if (spec.peakPowerW !== undefined && spec.continuousPowerW !== undefined && shaftPowerW > spec.continuousPowerW + EPSILON && durationS === undefined) violations.push(violation('duration', 'warning', 'Power is above continuous rating but no operating duration was supplied.', shaftPowerW, spec.continuousPowerW, 'W'));
  if (durationS !== undefined && spec.peakOperatingDurationS !== undefined && shaftPowerW > (spec.continuousPowerW ?? 0) + EPSILON && durationS > spec.peakOperatingDurationS + EPSILON) violations.push(violation('duration', 'invalid', 'Peak operating duration exceeds supplied limit.', durationS, spec.peakOperatingDurationS, 's'));
  if (terminalVoltageV !== undefined && spec.ratedVoltageV !== undefined && terminalVoltageV > spec.ratedVoltageV + EPSILON) violations.push(violation('voltage', 'warning', 'Calculated effective terminal voltage exceeds the rated voltage; no maximum voltage was supplied.', terminalVoltageV, spec.ratedVoltageV, 'V'));
  return violations;
}

function mapFieldsAtPoint(map: MotorPerformanceMap, rpm: number, torqueNm: number): { values: Partial<Record<'efficiency' | 'electricalInputPowerW' | 'currentA' | 'voltageV', number>>; mapProvenance?: ElectricMotorEvaluation['mapProvenance']; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const values: Partial<Record<'efficiency' | 'electricalInputPowerW' | 'currentA' | 'voltageV', number>> = {};
  const mapIds: string[] = [];
  const revisions: number[] = [];
  const bounds: Array<{ x: [number, number]; y: [number, number] }> = [];
  for (const [field, scalarMap] of Object.entries(map.fields)) {
    if (!scalarMap) continue;
    if (!sameNumbers(scalarMap.xAxis, map.rpmAxis) || !sameNumbers(scalarMap.yAxis, map.torqueAxisNm)) { errors.push(`${field} motor map axes do not match the shared RPM/torque grid.`); continue; }
    const evaluation = interpolateBoundedBilinear(scalarMap, rpm, torqueNm);
    if (evaluation.status !== 'valid' || evaluation.value === undefined) { errors.push(`${field} motor map evaluation is ${evaluation.status}.`); continue; }
    if (field === 'efficiency') values.efficiency = evaluation.value;
    if (field === 'electrical-input-power') values.electricalInputPowerW = evaluation.value;
    if (field === 'current') values.currentA = evaluation.value;
    if (field === 'voltage') values.voltageV = evaluation.value;
    mapIds.push(scalarMap.provenance.id); revisions.push(scalarMap.provenance.revision); if (evaluation.provenance.xBounds && evaluation.provenance.yBounds) bounds.push({ x: evaluation.provenance.xBounds, y: evaluation.provenance.yBounds });
    warnings.push(...evaluation.warnings);
  }
  return { values, mapProvenance: mapIds.length ? { mapIds, revisions, bounds } : undefined, errors, warnings };
}

export function evaluateElectricMotor(spec: ElectricMotorSpecification, point: MotorOperatingPoint): ElectricMotorEvaluation {
  const validation = validateElectricMotorSpecification(spec);
  const values = operatingPointValues(point);
  if (validation.errors.length > 0 || 'error' in values) return invalidMotor(spec, point.method, validation.warnings, [...validation.errors, ...('error' in values ? [values.error] : [])]);
  const { rpm, omega, torqueNm, shaftPowerW } = values;
  if (point.method === 'performance-map') {
    if (!spec.performanceMap) return invalidMotor(spec, point.method, validation.warnings, ['A performance-map method was requested but no motor map is supplied.']);
    const mapped = mapFieldsAtPoint(spec.performanceMap, rpm, torqueNm);
    const mapViolations = motorLimitViolations(spec, rpm, torqueNm, shaftPowerW, mapped.values.currentA, mapped.values.voltageV, point.durationS);
    const electricalInputPowerW = mapped.values.electricalInputPowerW ?? (mapped.values.efficiency !== undefined && mapped.values.efficiency > 0 ? shaftPowerW / mapped.values.efficiency : undefined);
    const totalLossW = electricalInputPowerW !== undefined ? electricalInputPowerW - shaftPowerW : undefined;
    const invalid = [...mapped.errors, ...mapViolations.filter((item) => item.severity === 'invalid').map((item) => item.message)];
    return {
      contract: contract(MOTOR_MODEL_ID, invalid.length ? 'invalid' : mapped.values.efficiency === undefined || mapped.values.currentA === undefined || mapped.values.voltageV === undefined ? 'partial' : 'supported', [...validation.warnings, ...mapped.warnings, ...mapped.errors], ['Measured-map fields are not corrected with the analytical equivalent circuit.', 'Map values are not extrapolated.']),
      method: point.method, motorId: spec.id, rpm, angularVelocityRadS: omega, shaftTorqueNm: torqueNm, shaftPowerW, terminalVoltageV: mapped.values.voltageV, currentA: mapped.values.currentA, electricalInputPowerW, totalLossW, efficiency: mapped.values.efficiency, limitViolations: mapViolations, mapProvenance: mapped.mapProvenance,
    };
  }
  let constants: MotorConstants;
  try { constants = deriveMotorConstants(spec); } catch (error) { return invalidMotor(spec, point.method, validation.warnings, [error instanceof Error ? error.message : 'Motor constants are incompatible.']); }
  const resistance = spec.effectiveWindingResistanceOhm ?? 0;
  const noLoadCurrent = spec.noLoadCurrentA ?? 0;
  const currentA = torqueNm / constants.ktNmPerA + noLoadCurrent;
  const backEmfV = constants.keVPerRadS * omega;
  const terminalVoltageV = backEmfV + currentA * resistance;
  const electricalInputPowerW = terminalVoltageV * currentA;
  const copperLossW = currentA ** 2 * resistance;
  const totalLossW = electricalInputPowerW - shaftPowerW;
  const efficiency = electricalInputPowerW > 0 ? shaftPowerW / electricalInputPowerW : undefined;
  const limitViolations = motorLimitViolations(spec, rpm, torqueNm, shaftPowerW, currentA, terminalVoltageV, point.durationS);
  if (point.requestedTerminalVoltageV !== undefined && !approximatelyEqual(point.requestedTerminalVoltageV, terminalVoltageV, 1e-5)) limitViolations.push(violation('voltage', 'warning', 'Requested effective terminal voltage differs from the equivalent-circuit voltage.', terminalVoltageV, point.requestedTerminalVoltageV, 'V'));
  const invalid = limitViolations.filter((item) => item.severity === 'invalid').length > 0;
  return {
    contract: contract(MOTOR_MODEL_ID, invalid ? 'invalid' : limitViolations.length ? 'partial' : 'supported', [...validation.warnings, ...constants.warnings], ['Steady-state ideal SI equivalent circuit.', 'KV and KT are accepted only under compatible mechanical/electrical conventions.', 'No electromagnetic, commutation, switching, thermal or phase-current model is implemented.']),
    method: point.method, motorId: spec.id, rpm, angularVelocityRadS: omega, shaftTorqueNm: torqueNm, shaftPowerW, terminalVoltageV, currentA, electricalInputPowerW, backEmfV, copperLossW, totalLossW, efficiency, limitViolations,
  };
}

/**
 * Evaluates the compatible analytical motor model when an effective motor-side
 * terminal voltage is prescribed. This is intentionally separate from the
 * prescribed shaft-torque workflow and is not a universal ESC throttle law.
 */
export function evaluateElectricMotorAtTerminalVoltage(spec: ElectricMotorSpecification, rpm: number, terminalVoltageV: number): ElectricMotorEvaluation {
  if (!finite(rpm) || rpm < 0 || !finite(terminalVoltageV) || terminalVoltageV < 0) return invalidMotor(spec, 'analytical-equivalent-circuit', [], ['Motor RPM and effective terminal voltage must be finite and nonnegative.']);
  if (spec.effectiveWindingResistanceOhm === undefined || spec.effectiveWindingResistanceOhm <= 0) return invalidMotor(spec, 'analytical-equivalent-circuit', [], ['Coupled voltage-command evaluation requires a positive compatible effective winding resistance.']);
  try {
    const constants = deriveMotorConstants(spec);
    const backEmfV = constants.keVPerRadS * rpm * 2 * Math.PI / 60;
    const currentA = (terminalVoltageV - backEmfV) / spec.effectiveWindingResistanceOhm;
    if (currentA < (spec.noLoadCurrentA ?? 0) - EPSILON) return invalidMotor(spec, 'analytical-equivalent-circuit', constants.warnings, ['Effective voltage cannot sustain the supplied no-load current at this RPM.']);
    const torqueNm = constants.ktNmPerA * (currentA - (spec.noLoadCurrentA ?? 0));
    const result = evaluateElectricMotor(spec, { rpm, shaftTorqueNm: torqueNm, method: 'analytical-equivalent-circuit', requestedTerminalVoltageV: terminalVoltageV });
    if (Math.abs((result.terminalVoltageV ?? Number.NaN) - terminalVoltageV) > 1e-7) result.limitViolations.push(violation('voltage', 'invalid', 'Coupled motor voltage recovery did not match the prescribed effective terminal voltage.', result.terminalVoltageV, terminalVoltageV, 'V'));
    return result;
  } catch (error) {
    return invalidMotor(spec, 'analytical-equivalent-circuit', [], [error instanceof Error ? error.message : 'Coupled motor voltage evaluation failed.']);
  }
}

function escEfficiency(spec: ElectronicSpeedControllerSpecification, busVoltageV: number, motorCurrentA: number): { efficiency: number; provenance?: ElectronicSpeedControllerEvaluation['mapProvenance']; warnings: string[]; errors: string[] } {
  if (spec.efficiency !== undefined) return { efficiency: spec.efficiency, warnings: [], errors: [] };
  if (!spec.efficiencyMap) return { efficiency: Number.NaN, warnings: [], errors: ['ESC efficiency is missing.'] };
  const evaluation = interpolateBoundedBilinear(spec.efficiencyMap, busVoltageV, motorCurrentA);
  if (evaluation.status !== 'valid' || evaluation.value === undefined) return { efficiency: Number.NaN, warnings: evaluation.warnings, errors: [`ESC efficiency map evaluation is ${evaluation.status}.`] };
  return { efficiency: evaluation.value, provenance: { mapId: spec.efficiencyMap.provenance.id, revision: spec.efficiencyMap.provenance.revision, bounds: evaluation.provenance.xBounds && evaluation.provenance.yBounds ? { x: evaluation.provenance.xBounds, y: evaluation.provenance.yBounds } : undefined }, warnings: evaluation.warnings, errors: [] };
}

export function validateElectronicSpeedControllerSpecification(spec: ElectronicSpeedControllerSpecification): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!spec.id || !spec.manufacturerOrModel) errors.push('ESC identity is required.');
  if (spec.modelVersion !== '1.0.0') errors.push('Unsupported ESC specification version.');
  for (const [label, value] of [['minimum input voltage', spec.minimumInputVoltageV], ['maximum input voltage', spec.maximumInputVoltageV], ['continuous current', spec.maximumContinuousInputCurrentA], ['peak current', spec.maximumPeakInputCurrentA], ['motor-side current', spec.motorSideCurrentLimitA], ['continuous power', spec.continuousPowerW], ['peak power', spec.peakPowerW], ['efficiency', spec.efficiency], ['mass', spec.massKg]] as const) if (value !== undefined && !nonNegative(value)) errors.push(`${label} must be finite and nonnegative.`);
  if (spec.efficiency !== undefined && (spec.efficiency <= 0 || spec.efficiency > 1)) errors.push('ESC efficiency must be in (0, 1].');
  if (spec.minimumInputVoltageV !== undefined && spec.maximumInputVoltageV !== undefined && spec.minimumInputVoltageV > spec.maximumInputVoltageV) errors.push('ESC input-voltage bounds are reversed.');
  if (spec.maximumContinuousInputCurrentA !== undefined && spec.maximumPeakInputCurrentA !== undefined && spec.maximumPeakInputCurrentA < spec.maximumContinuousInputCurrentA) errors.push('ESC peak current cannot be below continuous current.');
  if (spec.continuousPowerW !== undefined && spec.peakPowerW !== undefined && spec.peakPowerW < spec.continuousPowerW) errors.push('ESC peak power cannot be below continuous power.');
  if (spec.efficiencyMap && validateRectilinearScalarMap(spec.efficiencyMap).status === 'invalid') errors.push('ESC efficiency map is invalid.');
  if (spec.efficiencyMap && spec.efficiency !== undefined) warnings.push('Scalar ESC efficiency is selected; the supplied map is retained but not combined.');
  return { errors, warnings };
}

export function evaluateElectronicSpeedController(spec: ElectronicSpeedControllerSpecification, motorElectricalPowerW: number, motorCurrentA: number, motorVoltageV: number, availableBusVoltageV: number): ElectronicSpeedControllerEvaluation {
  const validation = validateElectronicSpeedControllerSpecification(spec);
  const errors = [...validation.errors];
  const warnings = [...validation.warnings];
  if (!nonNegative(motorElectricalPowerW) || !nonNegative(motorCurrentA) || !nonNegative(motorVoltageV) || !positive(availableBusVoltageV)) errors.push('ESC power, currents, motor voltage and bus voltage must be finite and physically valid.');
  const selected = escEfficiency(spec, availableBusVoltageV, motorCurrentA);
  errors.push(...selected.errors); warnings.push(...selected.warnings);
  if (!positive(selected.efficiency) || selected.efficiency > 1) errors.push('ESC efficiency is missing or outside (0, 1].');
  const inputPowerW = errors.length ? 0 : motorElectricalPowerW / selected.efficiency;
  const lossPowerW = Math.max(0, inputPowerW - motorElectricalPowerW);
  const batterySideCurrentA = positive(availableBusVoltageV) ? inputPowerW / availableBusVoltageV : Number.NaN;
  const limitViolations: ElectricLimitViolation[] = [];
  const check = (id: ElectricLimitViolation['id'], actual: number, limit: number | undefined, unit: string, label: string) => { if (limit !== undefined && actual > limit + EPSILON) limitViolations.push(violation(id, 'invalid', `${label} exceeds supplied limit.`, actual, limit, unit)); };
  if (spec.minimumInputVoltageV !== undefined && availableBusVoltageV < spec.minimumInputVoltageV - EPSILON) limitViolations.push(violation('voltage', 'invalid', 'Battery-side voltage is below ESC minimum input voltage.', availableBusVoltageV, spec.minimumInputVoltageV, 'V'));
  if (spec.maximumInputVoltageV !== undefined && availableBusVoltageV > spec.maximumInputVoltageV + EPSILON) limitViolations.push(violation('voltage', 'invalid', 'Battery-side voltage exceeds ESC maximum input voltage.', availableBusVoltageV, spec.maximumInputVoltageV, 'V'));
  if (motorVoltageV > availableBusVoltageV + EPSILON) limitViolations.push(violation('voltage', 'invalid', 'Required effective motor voltage exceeds available DC bus voltage.', motorVoltageV, availableBusVoltageV, 'V'));
  check('battery-current', batterySideCurrentA, spec.maximumContinuousInputCurrentA, 'A', 'ESC battery-side current');
  check('current', motorCurrentA, spec.motorSideCurrentLimitA, 'A', 'ESC motor-side current');
  check('continuous-power', inputPowerW, spec.continuousPowerW, 'W', 'ESC continuous input power');
  if (spec.peakPowerW !== undefined && inputPowerW > spec.peakPowerW + EPSILON) limitViolations.push(violation('peak-power', 'invalid', 'ESC peak power exceeds supplied limit.', inputPowerW, spec.peakPowerW, 'W'));
  const status = errors.length || limitViolations.some((item) => item.severity === 'invalid') ? 'invalid' : limitViolations.length ? 'partial' : 'supported';
  return { contract: contract(ESC_MODEL_ID, status, [...warnings, ...errors], ['Aggregate ESC efficiency may represent switching and commutation losses; switching transients and thermal behavior are not modeled.']), escId: spec.id, outputPowerW: motorElectricalPowerW, inputPowerW, lossPowerW, efficiency: selected.efficiency, availableBusVoltageV, batterySideCurrentA, motorSideCurrentA: motorCurrentA, motorVoltageV, limitViolations, mapProvenance: selected.provenance };
}

function validateBatteryCell(cell: BatteryCellSpecification): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (cell.modelVersion !== '1.0.0') errors.push('Unsupported battery-cell specification version.');
  if (!positive(cell.nominalVoltageV) || !positive(cell.ratedCapacityAh) || !positive(cell.cellMassKg) || !nonNegative(cell.internalResistanceOhm)) errors.push('Cell voltage, capacity, mass and resistance must be finite and physically valid.');
  if (cell.internalResistanceOhm === 0) warnings.push('Zero cell resistance is accepted as an idealized limit; no voltage sag or internal loss will be produced.');
  if (!finite(cell.initialStateOfCharge) || cell.initialStateOfCharge < 0 || cell.initialStateOfCharge > 1) errors.push('Initial SOC must be within [0, 1].');
  if (!finite(cell.minimumStateOfCharge) || cell.minimumStateOfCharge < 0 || cell.minimumStateOfCharge > 1 || cell.minimumStateOfCharge > cell.initialStateOfCharge) errors.push('Minimum SOC must be within [0, initial SOC].');
  for (const [label, value] of [['maximum charging voltage', cell.maximumChargingVoltageV], ['minimum discharge voltage', cell.minimumDischargeVoltageV], ['continuous current', cell.continuousDischargeCurrentA], ['peak current', cell.peakDischargeCurrentA], ['maximum C-rate', cell.maximumDischargeCRate]] as const) if (value !== undefined && !nonNegative(value)) errors.push(`${label} must be finite and nonnegative.`);
  if (cell.continuousDischargeCurrentA !== undefined && cell.peakDischargeCurrentA !== undefined && cell.peakDischargeCurrentA < cell.continuousDischargeCurrentA) errors.push('Peak discharge current cannot be below continuous current.');
  if (cell.openCircuitVoltageVsSoc && validateLinearMap(cell.openCircuitVoltageVsSoc).status === 'invalid') errors.push('Open-circuit-voltage versus SOC data are invalid.');
  if (cell.resistanceVsSoc && validateLinearMap(cell.resistanceVsSoc).status === 'invalid') errors.push('Resistance versus SOC data are invalid.');
  if (!cell.maximumChargingVoltageV && !cell.minimumDischargeVoltageV) warnings.push('No manufacturer-defined voltage bounds were supplied; no universal chemistry voltage limit is imposed.');
  return { errors, warnings };
}

function validateBatteryPack(pack: BatteryPackSpecification): Validation {
  const cell = validateBatteryCell(pack.cell);
  const errors = [...cell.errors]; const warnings = [...cell.warnings];
  if (pack.modelVersion !== '1.0.0') errors.push('Unsupported battery-pack specification version.');
  if (!Number.isInteger(pack.seriesCellCount) || pack.seriesCellCount < 1 || !Number.isInteger(pack.parallelCellCount) || pack.parallelCellCount < 1) errors.push('Battery series and parallel counts must be positive integers.');
  if (!nonNegative(pack.packResistanceAdditionOhm)) errors.push('Pack resistance addition must be finite and nonnegative.');
  const mass = pack.packMass;
  if (mass.mode === 'complete-pack-mass') { if (!positive(mass.completePackMassKg)) errors.push('Complete pack mass must be positive.'); warnings.push('Complete pack mass is used; cell mass is retained as provenance but not added again.'); }
  else for (const [label, value] of Object.entries(mass)) if (label !== 'mode' && typeof value === 'number' && !nonNegative(value)) errors.push(`${label} must be finite and nonnegative.`);
  return { errors, warnings };
}

function mapValueAtSoc(points: readonly ScalarMapPoint[] | undefined, soc: number, fallback: number, label: string): { value: number; warnings: string[]; error?: string } {
  if (!points) return { value: fallback, warnings: [] };
  const provenance: PropulsionMapRecord = { modelVersion: '1.0.0', id: `battery-${label}-soc`, componentIdentity: `battery-${label}`, dataClassification: 'manufacturer-supplied', independentVariables: [{ name: 'SOC', unit: 'fraction' }], dependentVariables: [{ name: label, unit: 'SI' }], operatingConditions: {}, validityBounds: { SOC: { minimum: 0, maximum: 1, unit: 'fraction' } }, rawSourceData: points.map((point) => [point.coordinate, point.value]), interpolationAssumptions: ['Bounded linear interpolation only.'], uncertaintyOrLimitations: ['SOC-dependent source data are supplied by the caller.'], revision: 1 };
  const evaluation = interpolateBoundedLinear(points, soc, provenance);
  if (evaluation.status !== 'valid' || evaluation.value === undefined) return { value: fallback, warnings: evaluation.warnings, error: `${label} SOC map evaluation is ${evaluation.status}.` };
  return { value: evaluation.value, warnings: evaluation.warnings };
}

export function scaleBatteryPack(pack: BatteryPackSpecification, stateOfCharge = pack.cell.initialStateOfCharge): BatteryPackScaling {
  const validation = validateBatteryPack(pack);
  if (validation.errors.length) throw new RangeError(validation.errors.join(' '));
  if (!finite(stateOfCharge) || stateOfCharge < pack.cell.minimumStateOfCharge || stateOfCharge > 1) throw new RangeError('Battery SOC is outside the supplied operating range.');
  const ocvCell = mapValueAtSoc(pack.cell.openCircuitVoltageVsSoc, stateOfCharge, pack.cell.nominalVoltageV, 'ocv');
  const resistanceCell = mapValueAtSoc(pack.cell.resistanceVsSoc, stateOfCharge, pack.cell.internalResistanceOhm, 'resistance');
  if (ocvCell.error || resistanceCell.error) throw new RangeError([ocvCell.error, resistanceCell.error].filter(Boolean).join(' '));
  const ns = pack.seriesCellCount; const np = pack.parallelCellCount;
  const cellMassKg = ns * np * pack.cell.cellMassKg;
  const totalMassKg = pack.packMass.mode === 'complete-pack-mass' ? pack.packMass.completePackMassKg : cellMassKg + pack.packMass.enclosureMassKg + pack.packMass.wiringMassKg + pack.packMass.connectorsMassKg + pack.packMass.coolingMassKg + pack.packMass.batteryManagementSystemMassKg;
  const resistanceOhm = ns * resistanceCell.value / np + pack.packResistanceAdditionOhm;
  const nominalVoltageV = ns * pack.cell.nominalVoltageV;
  const capacityAh = np * pack.cell.ratedCapacityAh;
  const nominalEnergyWh = nominalVoltageV * capacityAh;
  return { packId: pack.id, openCircuitVoltageV: ns * ocvCell.value, nominalVoltageV, capacityAh, resistanceOhm, cellMassKg, totalMassKg, nominalEnergyWh, nominalEnergyJ: nominalEnergyWh * 3600, minimumTerminalVoltageV: pack.cell.minimumDischargeVoltageV === undefined ? undefined : ns * pack.cell.minimumDischargeVoltageV, maximumTerminalVoltageV: pack.cell.maximumChargingVoltageV === undefined ? undefined : ns * pack.cell.maximumChargingVoltageV, warnings: [...validation.warnings, ...ocvCell.warnings, ...resistanceCell.warnings, 'Nominal energy uses nominal voltage and rated capacity; it is not an integral of usable terminal energy.'] };
}

function batteryState(pack: BatteryPackSpecification, stateOfCharge: number, currentA: number): BatteryElectricalState {
  const scaling = scaleBatteryPack(pack, stateOfCharge);
  const terminalVoltageV = scaling.openCircuitVoltageV - currentA * scaling.resistanceOhm;
  const terminalPowerW = terminalVoltageV * currentA;
  const internalLossW = currentA ** 2 * scaling.resistanceOhm;
  const violations: ElectricLimitViolation[] = [];
  const cell = pack.cell;
  const parallelCount = pack.parallelCellCount;
  if (cell.continuousDischargeCurrentA !== undefined && currentA > parallelCount * cell.continuousDischargeCurrentA + EPSILON) violations.push(violation('battery-current', 'invalid', 'Battery current exceeds the pack continuous discharge current.', currentA, parallelCount * cell.continuousDischargeCurrentA, 'A'));
  if (cell.peakDischargeCurrentA !== undefined && currentA > parallelCount * cell.peakDischargeCurrentA + EPSILON) violations.push(violation('battery-current', 'invalid', 'Battery current exceeds the pack peak discharge current.', currentA, parallelCount * cell.peakDischargeCurrentA, 'A'));
  if (cell.maximumDischargeCRate !== undefined && currentA / scaling.capacityAh > cell.maximumDischargeCRate + EPSILON) violations.push(violation('battery-c-rate', 'invalid', 'Battery discharge C-rate exceeds supplied limit.', currentA / scaling.capacityAh, cell.maximumDischargeCRate, 'C'));
  if (scaling.minimumTerminalVoltageV !== undefined && terminalVoltageV < scaling.minimumTerminalVoltageV - EPSILON) violations.push(violation('battery-terminal-voltage', 'invalid', 'Battery terminal voltage is below supplied minimum discharge voltage.', terminalVoltageV, scaling.minimumTerminalVoltageV, 'V'));
  if (stateOfCharge < cell.minimumStateOfCharge - EPSILON) violations.push(violation('battery-soc', 'invalid', 'Battery SOC is below the supplied reserve.', stateOfCharge, cell.minimumStateOfCharge, 'fraction'));
  if (terminalVoltageV < 0) violations.push(violation('battery-terminal-voltage', 'invalid', 'Battery terminal voltage is negative.', terminalVoltageV, 0, 'V'));
  return { status: violations.some((item) => item.severity === 'invalid') ? 'infeasible' : 'valid', stateOfCharge, openCircuitVoltageV: scaling.openCircuitVoltageV, terminalVoltageV, currentA, terminalPowerW, storedElectricalPowerW: scaling.openCircuitVoltageV * currentA, internalLossW, violations, warnings: scaling.warnings };
}

export function batteryStateAtCurrent(pack: BatteryPackSpecification, stateOfCharge: number, currentA: number): BatteryElectricalState {
  if (!nonNegative(currentA)) return { status: 'invalid', stateOfCharge, openCircuitVoltageV: Number.NaN, terminalVoltageV: Number.NaN, currentA, terminalPowerW: Number.NaN, storedElectricalPowerW: Number.NaN, internalLossW: Number.NaN, violations: [violation('battery-current', 'invalid', 'Battery current must be finite and nonnegative.')], warnings: [] };
  try { return batteryState(pack, stateOfCharge, currentA); } catch (error) { return { status: 'invalid', stateOfCharge, openCircuitVoltageV: Number.NaN, terminalVoltageV: Number.NaN, currentA, terminalPowerW: Number.NaN, storedElectricalPowerW: Number.NaN, internalLossW: Number.NaN, violations: [violation('battery-terminal-voltage', 'invalid', error instanceof Error ? error.message : 'Battery state evaluation failed.')], warnings: [] }; }
}

export function solveBatteryConstantPower(pack: BatteryPackSpecification, stateOfCharge: number, terminalPowerW: number): BatteryElectricalState {
  if (!nonNegative(terminalPowerW)) return batteryStateAtCurrent(pack, stateOfCharge, Number.NaN);
  try {
    const scaling = scaleBatteryPack(pack, stateOfCharge);
    if (terminalPowerW === 0) return batteryState(pack, stateOfCharge, 0);
    let currentA: number;
    if (scaling.resistanceOhm === 0) currentA = terminalPowerW / scaling.openCircuitVoltageV;
    else {
      const discriminant = scaling.openCircuitVoltageV ** 2 - 4 * scaling.resistanceOhm * terminalPowerW;
      if (discriminant < 0) return { ...batteryState(pack, stateOfCharge, 0), status: 'infeasible', violations: [violation('battery-terminal-voltage', 'invalid', 'Requested terminal power exceeds the mathematical maximum-power condition of the internal-resistance model.', terminalPowerW, scaling.openCircuitVoltageV ** 2 / (4 * scaling.resistanceOhm), 'W')] };
      currentA = 2 * terminalPowerW / (scaling.openCircuitVoltageV + Math.sqrt(discriminant));
    }
    const result = batteryState(pack, stateOfCharge, currentA);
    if (Math.abs(result.terminalPowerW - terminalPowerW) > Math.max(1e-8, terminalPowerW * 1e-9)) result.violations.push(violation('battery-terminal-voltage', 'invalid', 'Stable constant-power current solution did not recover the requested terminal power.', result.terminalPowerW, terminalPowerW, 'W'));
    if (result.violations.length) result.status = 'infeasible';
    return result;
  } catch (error) {
    return { status: 'invalid', stateOfCharge, openCircuitVoltageV: Number.NaN, terminalVoltageV: Number.NaN, currentA: Number.NaN, terminalPowerW, storedElectricalPowerW: Number.NaN, internalLossW: Number.NaN, violations: [violation('battery-terminal-voltage', 'invalid', error instanceof Error ? error.message : 'Battery constant-power evaluation failed.')], warnings: [] };
  }
}

export function simulateBatteryDischarge(pack: BatteryPackSpecification, segments: readonly BatteryDischargeSegment[], timeStepS = 1): BatteryDischargeResult {
  const validation = validateBatteryPack(pack);
  if (validation.errors.length || !positive(timeStepS) || segments.some((segment) => !positive(segment.durationS) || !nonNegative(segment.value))) return { contract: contract(BATTERY_MODEL_ID, 'invalid', [...validation.warnings, ...validation.errors], ['Invalid discharge history or timestep.']), status: 'invalid', initialStateOfCharge: pack.cell.initialStateOfCharge, finalStateOfCharge: pack.cell.initialStateOfCharge, durationS: 0, dischargedCapacityAh: 0, remainingCapacityAh: 0, terminalEnergyDeliveredJ: 0, internalResistiveLossEnergyJ: 0, samples: [] };
  const initialSoc = pack.cell.initialStateOfCharge;
  let soc = initialSoc; let timeS = 0; let dischargedCapacityAh = 0; let terminalEnergyDeliveredJ = 0; let internalResistiveLossEnergyJ = 0;
  const samples: Array<BatteryElectricalState & { timeS: number }> = [];
  let firstViolation: ElectricLimitViolation | undefined;
  outer: for (const segment of segments) {
    const steps = Math.ceil(segment.durationS / timeStepS);
    for (let step = 0; step < steps; step += 1) {
      const dt = Math.min(timeStepS, segment.durationS - step * timeStepS);
      const state = segment.mode === 'constant-current' ? batteryStateAtCurrent(pack, soc, segment.value) : solveBatteryConstantPower(pack, soc, segment.value);
      if (state.status !== 'valid') { firstViolation = state.violations[0]; break outer; }
      const scaling = scaleBatteryPack(pack, soc);
      const nextSoc = soc - state.currentA * dt / (3600 * scaling.capacityAh);
      const allowedDt = nextSoc < pack.cell.minimumStateOfCharge && state.currentA > 0 ? Math.max(0, (soc - pack.cell.minimumStateOfCharge) * 3600 * scaling.capacityAh / state.currentA) : dt;
      const appliedDt = Math.min(dt, allowedDt);
      terminalEnergyDeliveredJ += state.terminalPowerW * appliedDt;
      internalResistiveLossEnergyJ += state.internalLossW * appliedDt;
      dischargedCapacityAh += state.currentA * appliedDt / 3600;
      timeS += appliedDt;
      soc = Math.max(pack.cell.minimumStateOfCharge, soc - state.currentA * appliedDt / (3600 * scaling.capacityAh));
      samples.push({ ...state, timeS, stateOfCharge: soc, terminalPowerW: state.terminalPowerW * (appliedDt / Math.max(appliedDt, EPSILON)) });
      if (appliedDt < dt || soc <= pack.cell.minimumStateOfCharge + EPSILON) { firstViolation = violation('battery-soc', 'invalid', 'Battery discharge reached the supplied minimum SOC reserve.', soc, pack.cell.minimumStateOfCharge, 'fraction'); break outer; }
    }
  }
  const status = firstViolation ? 'terminated-limit' : 'complete';
  return { contract: contract(BATTERY_MODEL_ID, firstViolation ? 'partial' : 'supported', [...validation.warnings, ...(firstViolation ? [firstViolation.message] : [])], ['Discharge-only coulomb counting; no charging, regeneration, aging, temperature, balancing or electrochemical model.']), status, initialStateOfCharge: initialSoc, finalStateOfCharge: soc, durationS: timeS, dischargedCapacityAh, remainingCapacityAh: Math.max(0, scaleBatteryPack(pack, soc).capacityAh * soc), terminalEnergyDeliveredJ, internalResistiveLossEnergyJ, samples, firstViolation };
}

export function constantCurrentEndurance(pack: BatteryPackSpecification, currentA: number, timeStepS = 1): BatteryDischargeResult {
  const scaling = scaleBatteryPack(pack);
  const durationS = currentA > 0 ? (pack.cell.initialStateOfCharge - pack.cell.minimumStateOfCharge) * scaling.capacityAh * 3600 / currentA : 0;
  return simulateBatteryDischarge(pack, durationS > 0 ? [{ durationS, mode: 'constant-current', value: currentA }] : [], timeStepS);
}

export function constantPowerEndurance(pack: BatteryPackSpecification, powerW: number, timeStepS = 1): BatteryDischargeResult {
  const initial = solveBatteryConstantPower(pack, pack.cell.initialStateOfCharge, powerW);
  const estimatedDurationS = initial.currentA > 0 ? (pack.cell.initialStateOfCharge - pack.cell.minimumStateOfCharge) * scaleBatteryPack(pack).capacityAh * 3600 / initial.currentA * 2 : 0;
  return simulateBatteryDischarge(pack, estimatedDurationS > 0 ? [{ durationS: estimatedDurationS, mode: 'constant-power', value: powerW }] : [], timeStepS);
}

function powertrainLimitStatus(...contracts: PropulsionResultContract[]): PropulsionResultContract['status'] {
  if (contracts.some((item) => item.status === 'invalid')) return 'invalid';
  if (contracts.some((item) => item.status === 'partial' || item.status === 'stale')) return 'partial';
  return 'supported';
}

export function evaluateElectricPowertrain(request: ElectricPowertrainRequest): ElectricPowertrainResult {
  const motor = evaluateElectricMotor(request.motor, request.operatingPoint);
  if (motor.electricalInputPowerW === undefined || motor.currentA === undefined || motor.terminalVoltageV === undefined) {
    const invalidBattery = batteryStateAtCurrent(request.battery, request.batteryStateOfCharge ?? request.battery.cell.initialStateOfCharge, Number.NaN);
    const invalidEsc = evaluateElectronicSpeedController(request.esc, Number.NaN, Number.NaN, Number.NaN, Number.NaN);
    return { contract: contract(POWERTRAIN_MODEL_ID, 'invalid', ['Motor result does not contain the electrical voltage/current/power required for integrated evaluation.'], ['Map-based motor evaluation requires compatible voltage, current and electrical-input-power fields.']), motor, esc: invalidEsc, battery: invalidBattery, shaftPowerW: motor.shaftPowerW, batteryStoredPowerW: Number.NaN, totalComponentLossW: Number.NaN, limitViolations: [...motor.limitViolations] };
  }
  const soc = request.batteryStateOfCharge ?? request.battery.cell.initialStateOfCharge;
  let scaling: BatteryPackScaling;
  try { scaling = scaleBatteryPack(request.battery, soc); } catch (error) {
    const battery = batteryStateAtCurrent(request.battery, soc, Number.NaN); const esc = evaluateElectronicSpeedController(request.esc, motor.electricalInputPowerW, motor.currentA, motor.terminalVoltageV, Number.NaN);
    return { contract: contract(POWERTRAIN_MODEL_ID, 'invalid', [error instanceof Error ? error.message : 'Battery scaling failed.'], []), motor, esc, battery, shaftPowerW: motor.shaftPowerW, batteryStoredPowerW: Number.NaN, totalComponentLossW: Number.NaN, limitViolations: [...motor.limitViolations, ...esc.limitViolations] };
  }
  const firstEsc = evaluateElectronicSpeedController(request.esc, motor.electricalInputPowerW, motor.currentA, motor.terminalVoltageV, scaling.openCircuitVoltageV);
  const battery = solveBatteryConstantPower(request.battery, soc, firstEsc.inputPowerW);
  const esc = evaluateElectronicSpeedController(request.esc, motor.electricalInputPowerW, motor.currentA, motor.terminalVoltageV, battery.terminalVoltageV);
  const violations = [...motor.limitViolations, ...esc.limitViolations, ...battery.violations];
  const status = powertrainLimitStatus(motor.contract, esc.contract, battery.status === 'valid' ? contract(BATTERY_MODEL_ID, 'supported', [], []) : contract(BATTERY_MODEL_ID, 'invalid', [], []));
  return { contract: contract(POWERTRAIN_MODEL_ID, status, unique([...motor.contract.warnings, ...esc.contract.warnings, ...battery.warnings]), ['Battery pack is solved as one steady-state DC source.', 'The supplied shaft point is evaluated; motor-propeller operating-point matching is not performed.', 'A converged electrical result may still be physically infeasible when a limit violation is present.']), motor, esc, battery, shaftPowerW: motor.shaftPowerW, batteryStoredPowerW: battery.storedElectricalPowerW, totalComponentLossW: (motor.totalLossW ?? 0) + esc.lossPowerW + battery.internalLossW, overallEfficiency: battery.storedElectricalPowerW > 0 && motor.shaftPowerW !== undefined ? motor.shaftPowerW / battery.storedElectricalPowerW : undefined, limitViolations: violations };
}

export function evaluateSharedElectricPowertrain(motors: SharedElectricPowertrainRequest, battery: BatteryPackSpecification, batteryStateOfCharge = battery.cell.initialStateOfCharge): SharedElectricPowertrainResult {
  if (motors.length === 0) {
    const emptyBattery = batteryStateAtCurrent(battery, batteryStateOfCharge, 0);
    return { contract: contract(POWERTRAIN_MODEL_ID, 'invalid', ['At least one electric propulsion unit is required.'], []), units: [], battery: emptyBattery, totalShaftPowerW: 0, totalBatteryStoredPowerW: 0, totalComponentLossW: 0, limitViolations: [] };
  }
  const motorResults = motors.map((request) => evaluateElectricMotor(request.motor, request.operatingPoint));
  const scaling = scaleBatteryPack(battery, batteryStateOfCharge);
  const preliminaryEsc = motorResults.map((motor, index) => evaluateElectronicSpeedController(motors[index].esc, motor.electricalInputPowerW ?? Number.NaN, motor.currentA ?? Number.NaN, motor.terminalVoltageV ?? Number.NaN, scaling.openCircuitVoltageV));
  const totalRequestedPowerW = preliminaryEsc.reduce((sum, esc) => sum + esc.inputPowerW, 0);
  const batteryState = solveBatteryConstantPower(battery, batteryStateOfCharge, totalRequestedPowerW);
  const units = motorResults.map((motor, index) => ({ motor, esc: evaluateElectronicSpeedController(motors[index].esc, motor.electricalInputPowerW ?? Number.NaN, motor.currentA ?? Number.NaN, motor.terminalVoltageV ?? Number.NaN, batteryState.terminalVoltageV) }));
  const totalShaftPowerW = motorResults.reduce((sum, motor) => sum + (motor.shaftPowerW ?? 0), 0);
  const totalComponentLossW = motorResults.reduce((sum, motor) => sum + (motor.totalLossW ?? 0), 0) + units.reduce((sum, unit) => sum + unit.esc.lossPowerW, 0) + batteryState.internalLossW;
  const limitViolations = [...motorResults.flatMap((motor) => motor.limitViolations), ...units.flatMap((unit) => unit.esc.limitViolations), ...batteryState.violations];
  const statuses = [...motorResults.map((motor) => motor.contract), ...units.map((unit) => unit.esc.contract), contract(BATTERY_MODEL_ID, batteryState.status === 'valid' ? 'supported' : 'invalid', [], [])];
  return { contract: contract(POWERTRAIN_MODEL_ID, powertrainLimitStatus(...statuses), unique(statuses.flatMap((item) => item.warnings)), ['All units share one battery solution; battery-side demands are summed before solving voltage sag.', 'Independent batteries require explicit energy-source ownership and are not inferred.']), units, battery: batteryState, totalShaftPowerW, totalBatteryStoredPowerW: batteryState.storedElectricalPowerW, totalComponentLossW, overallEfficiency: batteryState.storedElectricalPowerW > 0 ? totalShaftPowerW / batteryState.storedElectricalPowerW : undefined, limitViolations };
}

export function electricPropulsionMassComponents(motor: ElectricMotorSpecification, esc: ElectronicSpeedControllerSpecification, battery: BatteryPackSpecification): PropulsionMassComponent[] {
  const components: PropulsionMassComponent[] = [];
  if (motor.massKg !== undefined && motor.installationPositionM) components.push({ id: motor.id, kind: 'motor', massKg: motor.massKg, positionM: motor.installationPositionM, source: motor.provenance.classification === 'calculated' ? 'calculated' : motor.provenance.classification === 'estimated' ? 'estimated' : motor.provenance.classification === 'manufactured-verification' ? 'manufactured-verification' : 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false });
  if (esc.massKg !== undefined && esc.installationPositionM) components.push({ id: esc.id, kind: 'controller', massKg: esc.massKg, positionM: esc.installationPositionM, source: esc.provenance.classification === 'estimated' ? 'estimated' : 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false });
  const scaling = scaleBatteryPack(battery);
  components.push({ id: battery.id, kind: 'battery-system', massKg: scaling.totalMassKg, positionM: battery.installationPositionM, source: battery.provenance.classification === 'estimated' ? 'estimated' : battery.provenance.classification === 'manufactured-verification' ? 'manufactured-verification' : 'entered', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false });
  return components;
}

export function electricPropulsionMassSummary(motor: ElectricMotorSpecification, esc: ElectronicSpeedControllerSpecification, battery: BatteryPackSpecification) {
  return calculatePropulsionMassAccounting(electricPropulsionMassComponents(motor, esc, battery));
}
