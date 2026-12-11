import type {
  PropellerCoefficientObservation,
  PropellerDatasetValidation,
  PropellerEvaluationRequest,
  PropellerImportRequest,
  PropellerPerformanceCondition,
  PropellerPerformanceDataset,
  PropellerPerformanceEvaluation,
  PropellerPerformanceSweep,
  PropulsionResultContract,
} from '../domain/propulsion';
import { rpmToRevolutionsPerSecond } from './propellerNumerics';
import { propellerTipSpeedDiagnostics as tipSpeedDiagnostics } from './propulsionMechanics';

const MODEL_VERSION = '1.0.0';
const TWO_PI = 2 * Math.PI;

type ParsedRow = { values: number[]; raw: number[] };

function finite(value: number): boolean { return Number.isFinite(value); }
function positive(value: number): boolean { return finite(value) && value > 0; }
function nonNegative(value: number): boolean { return finite(value) && value >= 0; }
function contract(status: PropulsionResultContract['status'], warnings: string[] = [], limitations: string[] = []): PropulsionResultContract { return { modelVersion: `m9.3-propeller-performance-${MODEL_VERSION}`, status, warnings, limitations }; }
function unique(values: readonly string[]): string[] { return [...new Set(values)]; }

function parseNumericRows(text: string): { header: string[]; rows: ParsedRow[]; errors: string[] } {
  const errors: string[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('//'));
  if (lines.length < 2) return { header: [], rows: [], errors: ['A coefficient file requires a header and at least one data row.'] };
  const header = lines[0].split(/[;,\s]+/).map((value) => value.trim().toLowerCase());
  const rows: ParsedRow[] = [];
  for (let index = 1; index < lines.length; index += 1) {
    const tokens = lines[index].split(/[;,\s]+/).filter(Boolean);
    const values = tokens.map(Number);
    if (values.some((value) => !finite(value))) errors.push(`Line ${index + 1} contains a nonfinite numeric value.`);
    else rows.push({ values, raw: values });
  }
  return { header, rows, errors };
}

function column(header: readonly string[], aliases: readonly string[]): number | undefined {
  const index = header.findIndex((item) => aliases.includes(item.replace(/[^a-z0-9]/g, '')));
  return index < 0 ? undefined : index;
}

function coefficientColumns(header: readonly string[]): { rpm?: number; advanceRatio?: number; ct?: number; cp?: number; cq?: number; eta?: number } {
  return {
    rpm: column(header, ['rpm', 'revolutionsperminute']),
    advanceRatio: column(header, ['j', 'advanceratio']),
    ct: column(header, ['ct', 'thrustcoefficient']),
    cp: column(header, ['cp', 'powercoefficient']),
    cq: column(header, ['cq', 'torquecoefficient']),
    eta: column(header, ['eta', 'efficiency', 'propellerefficiency']),
  };
}

function validateObservation(point: PropellerCoefficientObservation, label: string, errors: string[], warnings: string[]): void {
  if (!nonNegative(point.advanceRatio)) errors.push(`${label}: advance ratio must be finite and nonnegative.`);
  if (!finite(point.thrustCoefficient) || !finite(point.powerCoefficient)) errors.push(`${label}: CT and CP must be finite.`);
  if (point.torqueCoefficient !== undefined && !finite(point.torqueCoefficient)) errors.push(`${label}: CQ must be finite.`);
  if (point.torqueCoefficient !== undefined && Math.abs(point.powerCoefficient - TWO_PI * point.torqueCoefficient) > Math.max(1e-8, Math.abs(point.powerCoefficient) * 1e-3)) warnings.push(`${label}: supplied CP and CQ differ from CP = 2*pi*CQ.`);
  if (point.suppliedEfficiency !== undefined && point.powerCoefficient !== 0) {
    const calculated = point.advanceRatio * point.thrustCoefficient / point.powerCoefficient;
    if (Math.abs(calculated - point.suppliedEfficiency) > Math.max(1e-5, Math.abs(point.suppliedEfficiency) * 5e-3)) warnings.push(`${label}: supplied efficiency differs from eta = J*CT/CP.`);
  }
}

export function validatePropellerDataset(dataset: PropellerPerformanceDataset): PropellerDatasetValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (dataset.modelVersion !== MODEL_VERSION) errors.push('Unsupported propeller performance model version.');
  if (!dataset.id || !dataset.manufacturer || !dataset.model) errors.push('Propeller identity requires id, manufacturer and model.');
  if (!positive(dataset.diameterM)) errors.push('Propeller diameter must be positive and finite.');
  if (!Number.isInteger(dataset.bladeCount) || dataset.bladeCount < 1) errors.push('Blade count must be a positive integer.');
  if (!Number.isInteger(dataset.dataRevision) || dataset.dataRevision < 0) errors.push('Propeller data revision must be a nonnegative integer.');
  if (dataset.provenance.sourceFiles.length === 0) errors.push('At least one source file is required for propeller provenance.');
  if (dataset.provenance.uncertaintiesOrLimitations.length === 0) warnings.push('Propeller provenance has no limitations recorded.');
  let checkedObservations = 0;
  const checkSweep = (sweep: PropellerPerformanceSweep, condition: PropellerPerformanceCondition) => {
    if (sweep.condition !== condition || !positive(sweep.rpm)) errors.push(`${sweep.id}: sweep condition or RPM is invalid.`);
    if (sweep.observations.length === 0) errors.push(`${sweep.id}: sweep has no observations.`);
    for (let index = 0; index < sweep.observations.length; index += 1) {
      const observation = sweep.observations[index];
      validateObservation(observation, `${sweep.id}[${index}]`, errors, warnings);
      if (condition === 'static' && observation.advanceRatio !== 0) errors.push(`${sweep.id}: static observations must have J=0.`);
      if (index > 0 && observation.advanceRatio <= sweep.observations[index - 1].advanceRatio) errors.push(`${sweep.id}: advance-ratio coordinates must be strictly increasing.`);
      checkedObservations += 1;
    }
  };
  dataset.staticSweeps.forEach((sweep) => checkSweep(sweep, 'static'));
  dataset.forwardSweeps.forEach((sweep) => checkSweep(sweep, 'forward-flight'));
  const allSweeps = [...dataset.staticSweeps, ...dataset.forwardSweeps];
  if (allSweeps.some((sweep) => !dataset.provenance.sourceFiles.some((source) => source.id === sweep.sourceFileId))) errors.push('Every sweep must reference a declared source file.');
  if (dataset.rpmLimits?.minimum !== undefined && dataset.rpmLimits?.maximum !== undefined && dataset.rpmLimits.minimum > dataset.rpmLimits.maximum) errors.push('Propeller RPM limits are reversed.');
  return { status: errors.length ? 'invalid' : checkedObservations ? 'supported' : 'partial', errors: unique(errors), warnings: unique(warnings), checkedObservations };
}

function observationFromRow(row: ParsedRow, columns: ReturnType<typeof coefficientColumns>, condition: PropellerPerformanceCondition, rpm?: number): PropellerCoefficientObservation | undefined {
  const get = (index: number | undefined) => index === undefined ? undefined : row.values[index];
  const rowRpm = get(columns.rpm) ?? rpm;
  const j = condition === 'static' ? 0 : get(columns.advanceRatio);
  const ct = get(columns.ct); const cp = get(columns.cp);
  if (rowRpm !== undefined && condition === 'static') return j !== undefined && ct !== undefined && cp !== undefined ? { advanceRatio: j, thrustCoefficient: ct, powerCoefficient: cp, torqueCoefficient: get(columns.cq), suppliedEfficiency: get(columns.eta), rawValues: row.raw } : undefined;
  return j !== undefined && ct !== undefined && cp !== undefined ? { advanceRatio: j, thrustCoefficient: ct, powerCoefficient: cp, torqueCoefficient: get(columns.cq), suppliedEfficiency: get(columns.eta), rawValues: row.raw } : undefined;
}

export function importPropellerDataset(request: PropellerImportRequest): { dataset?: PropellerPerformanceDataset; validation: PropellerDatasetValidation; errors: string[] } {
  const parsed = parseNumericRows(request.text);
  const columns = coefficientColumns(parsed.header);
  const condition: PropellerPerformanceCondition = request.format === 'uiuc-static' || (request.format === 'generic-csv' && request.condition === 'static') ? 'static' : 'forward-flight';
  const errors = [...parsed.errors];
  if (columns.ct === undefined || columns.cp === undefined) errors.push('Import requires CT and CP columns.');
  if (condition === 'forward-flight' && columns.advanceRatio === undefined) errors.push('Forward-flight import requires J/advance-ratio column.');
  if (condition === 'static' && columns.rpm === undefined && request.rpm === undefined) errors.push('Static import requires an RPM column or explicit RPM metadata.');
  const observations = parsed.rows.map((row) => observationFromRow(row, columns, condition, request.rpm)).filter((value): value is PropellerCoefficientObservation => value !== undefined);
  if (observations.length !== parsed.rows.length) errors.push('One or more rows do not contain the required coefficient columns.');
  const rpmValues = parsed.rows.map((row) => columns.rpm === undefined ? request.rpm : row.values[columns.rpm]).filter((value): value is number => value !== undefined);
  const uniqueRpm = [...new Set(rpmValues)];
  const sweeps = uniqueRpm.map((rpm) => ({ id: `${request.datasetIdentity.id}-${condition}-${rpm}`, condition, rpm, observations: condition === 'static' ? observations.filter((_, index) => rpmValues[index] === rpm) : observations, sourceFileId: request.sourceFile.id, operatingConditions: request.provenance.operatingConditions }));
  const dataset: PropellerPerformanceDataset = { modelVersion: MODEL_VERSION, ...request.datasetIdentity, dataRevision: 1, provenance: { ...request.provenance, sourceFiles: [request.sourceFile] }, staticSweeps: condition === 'static' ? sweeps : [], forwardSweeps: condition === 'forward-flight' ? sweeps : [] };
  const validation = validatePropellerDataset(dataset);
  return { dataset: errors.length ? undefined : dataset, validation, errors: [...errors, ...validation.errors] };
}

function interpolate(values: readonly { coordinate: number; value: number }[], coordinate: number): { value?: number; bounds?: [number, number] } {
  if (values.length === 0 || coordinate < values[0].coordinate || coordinate > values[values.length - 1].coordinate) return {};
  const upper = values.findIndex((point) => point.coordinate >= coordinate);
  if (upper === 0) return { value: values[0].value, bounds: [values[0].coordinate, values[0].coordinate] };
  const lower = values[upper - 1]; const high = values[upper]; const fraction = (coordinate - lower.coordinate) / (high.coordinate - lower.coordinate);
  return { value: lower.value + fraction * (high.value - lower.value), bounds: [lower.coordinate, high.coordinate] };
}

function interpolateSweep(sweep: PropellerPerformanceSweep, advanceRatio: number): { observation?: PropellerCoefficientObservation; bounds?: [number, number] } {
  const ct = interpolate(sweep.observations.map((point) => ({ coordinate: point.advanceRatio, value: point.thrustCoefficient })), advanceRatio);
  const cp = interpolate(sweep.observations.map((point) => ({ coordinate: point.advanceRatio, value: point.powerCoefficient })), advanceRatio);
  if (ct.value === undefined || cp.value === undefined) return {};
  const cq = interpolate(sweep.observations.filter((point) => point.torqueCoefficient !== undefined).map((point) => ({ coordinate: point.advanceRatio, value: point.torqueCoefficient! })), advanceRatio);
  const eta = interpolate(sweep.observations.filter((point) => point.suppliedEfficiency !== undefined).map((point) => ({ coordinate: point.advanceRatio, value: point.suppliedEfficiency! })), advanceRatio);
  return { observation: { advanceRatio, thrustCoefficient: ct.value, powerCoefficient: cp.value, torqueCoefficient: cq.value, suppliedEfficiency: eta.value, rawValues: [] }, bounds: ct.bounds };
}

function mapContract(dataset: PropellerPerformanceDataset, validation: PropellerDatasetValidation): PropulsionResultContract {
  return contract(validation.status, validation.warnings, ['Coefficients are bounded to the declared source sweeps.', 'RPM and advance-ratio coverage are not universal Reynolds-number or Mach-number scaling laws.', 'Propeller geometry, structural safety and blade-angle distributions are not inferred.']);
}

export function evaluatePropellerPerformance(request: PropellerEvaluationRequest): PropellerPerformanceEvaluation {
  const validation = validatePropellerDataset(request.dataset);
  const invalid = (message: string): PropellerPerformanceEvaluation => ({ contract: contract('invalid', [...validation.errors, message]), datasetId: request.dataset.id, condition: request.condition, rpm: request.rpm, rotationalSpeedRevS: Number.NaN, advanceRatio: Number.NaN, thrustCoefficient: Number.NaN, powerCoefficient: Number.NaN, torqueCoefficient: Number.NaN, thrustN: Number.NaN, absorbedPowerW: Number.NaN, absorbedTorqueNm: Number.NaN, usefulThrustPowerW: Number.NaN, diskLoadingPa: Number.NaN, tipSpeedMs: Number.NaN, helicalTipMach: Number.NaN, interpolation: { sweepIds: [], rpmBounds: [Number.NaN, Number.NaN], advanceRatioBounds: [Number.NaN, Number.NaN] }, sourceObservations: 0, warnings: validation.warnings });
  if (validation.errors.length || !positive(request.rpm) || !nonNegative(request.axialInflowVelocityMs) || !positive(request.densityKgM3) || !positive(request.speedOfSoundMs)) return invalid('RPM, inflow, density and speed of sound must be within supported finite ranges.');
  const n = rpmToRevolutionsPerSecond(request.rpm);
  const advanceRatio = request.axialInflowVelocityMs / (n * request.dataset.diameterM);
  let coefficients: PropellerCoefficientObservation | undefined;
  let sweepIds: string[] = []; let rpmBounds: [number, number] = [request.rpm, request.rpm]; let advanceRatioBounds: [number, number] = [advanceRatio, advanceRatio];
  if (request.condition === 'static') {
    if (request.axialInflowVelocityMs !== 0) return invalid('Static evaluation requires zero axial inflow.');
    const sweeps = [...request.dataset.staticSweeps].sort((a, b) => a.rpm - b.rpm);
    const lowerCandidates = sweeps.filter((sweep) => sweep.rpm <= request.rpm); const lower = lowerCandidates[lowerCandidates.length - 1]; const upper = sweeps.find((sweep) => sweep.rpm >= request.rpm);
    if (!lower || !upper || lower.observations[0]?.advanceRatio !== 0 || upper.observations[0]?.advanceRatio !== 0) return invalid('Requested static RPM is outside measured static coverage.');
    const lowerPoint = lower.observations[0]; const upperPoint = upper.observations[0]; const fraction = lower.rpm === upper.rpm ? 0 : (request.rpm - lower.rpm) / (upper.rpm - lower.rpm);
    coefficients = { advanceRatio: 0, thrustCoefficient: lowerPoint.thrustCoefficient + fraction * (upperPoint.thrustCoefficient - lowerPoint.thrustCoefficient), powerCoefficient: lowerPoint.powerCoefficient + fraction * (upperPoint.powerCoefficient - lowerPoint.powerCoefficient), rawValues: [] };
    sweepIds = unique([lower.id, upper.id]); rpmBounds = [lower.rpm, upper.rpm];
  } else {
    const sweeps = [...request.dataset.forwardSweeps].sort((a, b) => a.rpm - b.rpm);
    const exact = sweeps.find((sweep) => sweep.rpm === request.rpm);
    if (exact) { const interpolated = interpolateSweep(exact, advanceRatio); coefficients = interpolated.observation; sweepIds = [exact.id]; advanceRatioBounds = interpolated.bounds ?? [advanceRatio, advanceRatio]; }
    if (!coefficients) {
      for (let index = 0; index < sweeps.length - 1; index += 1) {
        const lower = sweeps[index]; const upper = sweeps[index + 1];
        if (request.rpm < lower.rpm || request.rpm > upper.rpm) continue;
        const lowerPoint = interpolateSweep(lower, advanceRatio); const upperPoint = interpolateSweep(upper, advanceRatio);
        if (!lowerPoint.observation || !upperPoint.observation) continue;
        const fraction = (request.rpm - lower.rpm) / (upper.rpm - lower.rpm);
        coefficients = { advanceRatio, thrustCoefficient: lowerPoint.observation.thrustCoefficient + fraction * (upperPoint.observation.thrustCoefficient - lowerPoint.observation.thrustCoefficient), powerCoefficient: lowerPoint.observation.powerCoefficient + fraction * (upperPoint.observation.powerCoefficient - lowerPoint.observation.powerCoefficient), rawValues: [] };
        sweepIds = [lower.id, upper.id]; rpmBounds = [lower.rpm, upper.rpm]; advanceRatioBounds = [lowerPoint.bounds?.[0] ?? advanceRatio, lowerPoint.bounds?.[1] ?? advanceRatio];
        break;
      }
    }
    if (!coefficients) return invalid('Requested RPM and advance ratio do not lie within a compatible measured sweep interval.');
  }
  if (!coefficients || !finite(coefficients.powerCoefficient) || coefficients.powerCoefficient <= 0) return invalid('Propeller CP must be positive for powered shaft performance evaluation.');
  const torqueCoefficient = coefficients.torqueCoefficient ?? coefficients.powerCoefficient / TWO_PI;
  const thrustN = coefficients.thrustCoefficient * request.densityKgM3 * n ** 2 * request.dataset.diameterM ** 4;
  const absorbedPowerW = coefficients.powerCoefficient * request.densityKgM3 * n ** 3 * request.dataset.diameterM ** 5;
  const absorbedTorqueNm = absorbedPowerW / (TWO_PI * n);
  const areaM2 = Math.PI * request.dataset.diameterM ** 2 / 4;
  const efficiency = request.condition === 'forward-flight' && advanceRatio > 0 ? advanceRatio * coefficients.thrustCoefficient / coefficients.powerCoefficient : undefined;
  const warnings = [...validation.warnings];
  if (coefficients.suppliedEfficiency !== undefined && efficiency !== undefined && Math.abs(coefficients.suppliedEfficiency - efficiency) > Math.max(1e-5, Math.abs(coefficients.suppliedEfficiency) * 5e-3)) warnings.push('Supplied source efficiency differs from the independently calculated J*CT/CP value.');
  if (efficiency !== undefined && (efficiency < 0 || efficiency > 1)) warnings.push('Calculated propeller efficiency is outside [0, 1] for this source point; retain as a source limitation.');
  const tip = tipSpeedDiagnostics(request.dataset.diameterM / 2, request.rpm, request.axialInflowVelocityMs, request.speedOfSoundMs);
  return { contract: mapContract(request.dataset, validation), datasetId: request.dataset.id, condition: request.condition, rpm: request.rpm, rotationalSpeedRevS: n, advanceRatio, thrustCoefficient: coefficients.thrustCoefficient, powerCoefficient: coefficients.powerCoefficient, torqueCoefficient, thrustN, absorbedPowerW, absorbedTorqueNm, propellerEfficiency: efficiency, usefulThrustPowerW: thrustN * request.axialInflowVelocityMs, diskLoadingPa: thrustN / areaM2, tipSpeedMs: tip.rotationalTipSpeedMs, helicalTipMach: tip.helicalTipMach, interpolation: { sweepIds, rpmBounds, advanceRatioBounds }, sourceObservations: coefficients.rawValues.length ? 1 : sweepIds.length, warnings };
}

export function mergePropellerPerformanceDatasets(base: PropellerPerformanceDataset, addition: PropellerPerformanceDataset): PropellerPerformanceDataset {
  if (base.id !== addition.id || base.diameterM !== addition.diameterM || base.bladeCount !== addition.bladeCount) throw new RangeError('Only identical propeller identities and geometry may be merged.');
  return { ...base, dataRevision: Math.max(base.dataRevision, addition.dataRevision) + 1, provenance: { ...base.provenance, sourceFiles: [...base.provenance.sourceFiles, ...addition.provenance.sourceFiles], uncertaintiesOrLimitations: unique([...base.provenance.uncertaintiesOrLimitations, ...addition.provenance.uncertaintiesOrLimitations]), extractionProcedure: unique([...base.provenance.extractionProcedure, ...addition.provenance.extractionProcedure]) }, staticSweeps: [...base.staticSweeps, ...addition.staticSweeps], forwardSweeps: [...base.forwardSweeps, ...addition.forwardSweeps] };
}
