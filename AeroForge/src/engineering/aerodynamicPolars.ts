import type { AirfoilLibrary, AerodynamicPolarDataset, DataProvenance, ImportMessage, PolarPoint } from '../domain/airfoilData';
import { standardAtmosphere } from './atmosphere';

export type PolarEvaluationQuery = { airfoilId: string; angleOfAttackDeg: number; reynoldsNumber: number; machNumber: number };
export type PolarEvaluationStatus = 'exact-match' | 'interpolated' | 'unsupported' | 'invalid';
export type PolarInterpolationMethod = 'exact' | 'alpha-linear' | 'reynolds-log-linear' | 'mach-linear' | 'bilinear-log-reynolds-linear-mach';
export type PolarCoefficient = { value?: number; status: PolarEvaluationStatus; method?: PolarInterpolationMethod; datasetIds: string[]; alphaBounds?: [number, number]; reynoldsBounds?: [number, number]; machBounds?: [number, number] };
export type PolarEvaluationResult = {
  requested: PolarEvaluationQuery;
  status: PolarEvaluationStatus;
  liftCoefficient?: number;
  dragCoefficient?: number;
  pitchingMomentCoefficient?: number;
  liftToDragRatio?: number;
  CL?: number;
  CD?: number;
  CM?: number;
  coefficients: { cl: PolarCoefficient; cd: PolarCoefficient; cm: PolarCoefficient };
  supportingDatasetIds: string[];
  interpolationMethods: PolarInterpolationMethod[];
  interpolationBounds: { alpha?: [number, number]; reynolds?: [number, number]; mach?: [number, number] };
  provenance: DataProvenance[];
  warnings: ImportMessage[];
  assumptions: string[];
  libraryRevision: number;
};

export type OperatingConditions = {
  altitudeM: number; trueAirspeedMs: number; localChordM: number; temperatureK: number; pressurePa: number; densityKgM3: number;
  speedOfSoundMs: number; machNumber: number; dynamicViscosityPaS: number; reynoldsNumber: number; dynamicPressurePa: number;
  viscosityModel: 'sutherland-air'; validity: string;
};

const message = (code: string, text: string, severity: ImportMessage['severity'] = 'warning'): ImportMessage => ({ severity, code, message: text });
const finite = (value: number): boolean => Number.isFinite(value);
const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-10 * Math.max(1, Math.abs(a), Math.abs(b));
const lerp = (a: number, b: number, fraction: number): number => a + (b - a) * fraction;

function compatibilityKey(dataset: AerodynamicPolarDataset): string {
  const moment = dataset.momentReference;
  return [dataset.airfoilId, dataset.generationMethod, dataset.transitionModel ?? 'unknown', dataset.nCrit ?? 'unknown', dataset.forcedUpperTransitionXOverChord ?? 'unknown', dataset.forcedLowerTransitionXOverChord ?? 'unknown', moment.axis, moment.chordFraction ?? 'unknown', moment.signConvention].join('|');
}

function alphaValue(dataset: AerodynamicPolarDataset, alpha: number, coefficient: keyof Pick<PolarPoint, 'liftCoefficient' | 'dragCoefficient' | 'pitchingMomentCoefficient'>): { value?: number; method?: PolarInterpolationMethod; bounds?: [number, number]; warning?: ImportMessage } {
  const points = dataset.points.slice().sort((a, b) => a.angleOfAttackDeg - b.angleOfAttackDeg);
  if (!points.length || alpha < points[0].angleOfAttackDeg || alpha > points[points.length - 1].angleOfAttackDeg) return { warning: message('alpha-out-of-range', `Angle of attack ${alpha} deg is outside dataset ${dataset.id}.`) };
  const index = points.findIndex((point) => close(point.angleOfAttackDeg, alpha));
  if (index >= 0) {
    const point = points[index]; if (point.converged === false) return { warning: message('non-converged-point', `Dataset ${dataset.id} marks alpha ${alpha} deg as non-converged.`) };
    const value = point[coefficient]; return value === undefined ? { warning: message('missing-coefficient', `Dataset ${dataset.id} has no ${coefficient} at alpha ${alpha} deg.`) } : { value, method: 'exact', bounds: [point.angleOfAttackDeg, point.angleOfAttackDeg] };
  }
  const upperIndex = points.findIndex((point) => point.angleOfAttackDeg > alpha); const lower = points[upperIndex - 1]; const upper = points[upperIndex];
  if (!lower || !upper || lower.converged === false || upper.converged === false) return { warning: message('non-converged-gap', `Dataset ${dataset.id} has a non-converged gap around alpha ${alpha} deg.`) };
  const lowerValue = lower[coefficient]; const upperValue = upper[coefficient];
  if (lowerValue === undefined || upperValue === undefined) return { warning: message('missing-coefficient', `Dataset ${dataset.id} cannot interpolate ${coefficient} across a missing value.`) };
  return { value: lerp(lowerValue, upperValue, (alpha - lower.angleOfAttackDeg) / (upper.angleOfAttackDeg - lower.angleOfAttackDeg)), method: 'alpha-linear', bounds: [lower.angleOfAttackDeg, upper.angleOfAttackDeg] };
}

type Sample = { dataset: AerodynamicPolarDataset; value: number; alphaBounds: [number, number]; alphaMethod: PolarInterpolationMethod };
function sameCondition(a: number | undefined, b: number): boolean { return a !== undefined && finite(a) && close(a, b); }
function interpolateSamples(samples: Sample[], query: PolarEvaluationQuery): { value?: number; method?: PolarInterpolationMethod; datasetIds: string[]; alphaBounds?: [number, number]; reynoldsBounds?: [number, number]; machBounds?: [number, number]; status: PolarEvaluationStatus; warning?: ImportMessage } {
  const exact = samples.find((sample) => sameCondition(sample.dataset.reynoldsNumber, query.reynoldsNumber) && sameCondition(sample.dataset.machNumber, query.machNumber));
  if (exact) return { value: exact.value, method: exact.alphaMethod === 'exact' ? 'exact' : 'alpha-linear', datasetIds: [exact.dataset.id], alphaBounds: exact.alphaBounds, reynoldsBounds: [query.reynoldsNumber, query.reynoldsNumber], machBounds: [query.machNumber, query.machNumber], status: exact.alphaMethod === 'exact' ? 'exact-match' : 'interpolated' };
  const byMach = new Map<number, Sample[]>(); samples.forEach((sample) => { if (sample.dataset.machNumber !== undefined) { const key = sample.dataset.machNumber; byMach.set(key, [...(byMach.get(key) ?? []), sample]); } });
  const layerValues: { mach: number; value: number; ids: string[]; reBounds: [number, number]; alphaBounds: [number, number]; method: PolarInterpolationMethod }[] = [];
  for (const [mach, layer] of byMach) {
    const ordered = layer.filter((sample) => sample.dataset.reynoldsNumber !== undefined).sort((a, b) => a.dataset.reynoldsNumber! - b.dataset.reynoldsNumber!);
    const exactRe = ordered.find((sample) => close(sample.dataset.reynoldsNumber!, query.reynoldsNumber));
    if (exactRe) layerValues.push({ mach, value: exactRe.value, ids: [exactRe.dataset.id], reBounds: [query.reynoldsNumber, query.reynoldsNumber], alphaBounds: exactRe.alphaBounds, method: exactRe.alphaMethod });
    else { const highIndex = ordered.findIndex((sample) => sample.dataset.reynoldsNumber! > query.reynoldsNumber); const low = ordered[highIndex - 1]; const high = ordered[highIndex]; if (low && high) { const fraction = (Math.log(query.reynoldsNumber) - Math.log(low.dataset.reynoldsNumber!)) / (Math.log(high.dataset.reynoldsNumber!) - Math.log(low.dataset.reynoldsNumber!)); layerValues.push({ mach, value: lerp(low.value, high.value, fraction), ids: [low.dataset.id, high.dataset.id], reBounds: [low.dataset.reynoldsNumber!, high.dataset.reynoldsNumber!], alphaBounds: [Math.min(...low.alphaBounds, ...high.alphaBounds), Math.max(...low.alphaBounds, ...high.alphaBounds)], method: 'reynolds-log-linear' }); } }
  }
  const exactMach = layerValues.find((layer) => close(layer.mach, query.machNumber));
  if (exactMach) return { value: exactMach.value, method: exactMach.method, datasetIds: exactMach.ids, alphaBounds: exactMach.alphaBounds, reynoldsBounds: exactMach.reBounds, machBounds: [query.machNumber, query.machNumber], status: 'interpolated' };
  const highIndex = layerValues.findIndex((layer) => layer.mach > query.machNumber); const low = layerValues[highIndex - 1]; const high = layerValues[highIndex];
  if (!low || !high) return { datasetIds: [], status: 'unsupported', warning: message('insufficient-interpolation-support', 'No compatible bracketing Reynolds/Mach datasets cover the requested operating point.') };
  const fraction = (query.machNumber - low.mach) / (high.mach - low.mach);
  return { value: lerp(low.value, high.value, fraction), method: low.method === 'reynolds-log-linear' || high.method === 'reynolds-log-linear' ? 'bilinear-log-reynolds-linear-mach' : 'mach-linear', datasetIds: [...new Set([...low.ids, ...high.ids])], alphaBounds: [Math.min(...low.alphaBounds, ...high.alphaBounds), Math.max(...low.alphaBounds, ...high.alphaBounds)], reynoldsBounds: [Math.min(low.reBounds[0], high.reBounds[0]), Math.max(low.reBounds[1], high.reBounds[1])], machBounds: [low.mach, high.mach], status: 'interpolated' };
}

export function evaluateAirfoilPolar(library: AirfoilLibrary, query: PolarEvaluationQuery): PolarEvaluationResult {
  const warnings: ImportMessage[] = []; const assumptions = ['Piecewise-linear interpolation is used in angle of attack and Mach number.', 'Reynolds-number interpolation is linear in ln(Re), appropriate for an order-of-magnitude operating variable.', 'No extrapolation, stall prediction, or 2-D-to-3-D coefficient substitution is performed.'];
  if (!finite(query.angleOfAttackDeg) || !finite(query.reynoldsNumber) || query.reynoldsNumber <= 0 || !finite(query.machNumber) || query.machNumber < 0) { warnings.push(message('invalid-query', 'Angle of attack, Reynolds number and Mach number must be finite; Reynolds must be positive and Mach nonnegative.', 'error')); const empty: PolarCoefficient = { status: 'invalid', datasetIds: [] }; return { requested: query, status: 'invalid', coefficients: { cl: empty, cd: empty, cm: empty }, supportingDatasetIds: [], interpolationMethods: [], interpolationBounds: {}, provenance: [], warnings, assumptions, libraryRevision: library.revision }; }
  const candidates = library.polarDatasets.filter((dataset) => dataset.airfoilId === query.airfoilId); const known = candidates.filter((dataset) => dataset.reynoldsNumber !== undefined && dataset.machNumber !== undefined);
  if (candidates.some((dataset) => dataset.reynoldsNumber === undefined || dataset.machNumber === undefined)) warnings.push(message('missing-operating-condition', 'Datasets with unknown Reynolds or Mach are not eligible for interpolation; unknown Mach is never treated as zero.'));
  if (!known.length) { warnings.push(message('no-compatible-dataset', `No complete operating-condition polar data is available for ${query.airfoilId}.`)); const unsupported: PolarCoefficient = { status: 'unsupported', datasetIds: [] }; return { requested: query, status: 'unsupported', coefficients: { cl: unsupported, cd: unsupported, cm: unsupported }, supportingDatasetIds: [], interpolationMethods: [], interpolationBounds: {}, provenance: [], warnings, assumptions, libraryRevision: library.revision }; }
  const groups = new Map<string, AerodynamicPolarDataset[]>(); known.forEach((dataset) => groups.set(compatibilityKey(dataset), [...(groups.get(compatibilityKey(dataset)) ?? []), dataset]));
  if (groups.size > 1) warnings.push(message('incompatible-dataset-conditions', 'Compatible interpolation is restricted to one coefficient convention, methodology and transition-condition group; incompatible groups were not combined.'));
  const group = [...groups.values()].sort((a, b) => b.length - a.length)[0]; const evaluate = (coefficient: keyof Pick<PolarPoint, 'liftCoefficient' | 'dragCoefficient' | 'pitchingMomentCoefficient'>): PolarCoefficient => {
    const samples: Sample[] = []; for (const dataset of group) { const alpha = alphaValue(dataset, query.angleOfAttackDeg, coefficient); if (alpha.value !== undefined) samples.push({ dataset, value: alpha.value, alphaBounds: alpha.bounds!, alphaMethod: alpha.method! }); else if (alpha.warning) warnings.push(alpha.warning); }
    const result = interpolateSamples(samples, query); if (result.warning) warnings.push(result.warning); return { value: result.value, status: result.status, method: result.method, datasetIds: result.datasetIds, alphaBounds: result.alphaBounds, reynoldsBounds: result.reynoldsBounds, machBounds: result.machBounds };
  };
  const cl = evaluate('liftCoefficient'); const cd = evaluate('dragCoefficient'); const cm = evaluate('pitchingMomentCoefficient'); const coefficients = { cl, cd, cm }; const supportingDatasetIds = [...new Set([...cl.datasetIds, ...cd.datasetIds, ...cm.datasetIds])]; const methods = [...new Set([cl.method, cd.method, cm.method].filter((method): method is PolarInterpolationMethod => Boolean(method)))];
  if (cm.status === 'unsupported') warnings.push(message('missing-coefficient', 'Pitching moment is unavailable for the selected compatible datasets.'));
  const values = [cl, cd].filter((item) => item.value !== undefined); const status: PolarEvaluationStatus = values.length === 0 ? 'unsupported' : values.some((item) => item.status === 'invalid') ? 'invalid' : values.every((item) => item.status === 'exact-match') ? 'exact-match' : 'interpolated';
  const provenance = group.filter((dataset) => supportingDatasetIds.includes(dataset.id)).map((dataset) => dataset.provenance); const bounds = { alpha: cl.alphaBounds ?? cd.alphaBounds ?? cm.alphaBounds, reynolds: cl.reynoldsBounds ?? cd.reynoldsBounds ?? cm.reynoldsBounds, mach: cl.machBounds ?? cd.machBounds ?? cm.machBounds };
  const result: PolarEvaluationResult = { requested: query, status, liftCoefficient: cl.value, dragCoefficient: cd.value, pitchingMomentCoefficient: cm.value, liftToDragRatio: cl.value !== undefined && cd.value !== undefined && cd.value > 0 ? cl.value / cd.value : undefined, CL: cl.value, CD: cd.value, CM: cm.value, coefficients, supportingDatasetIds, interpolationMethods: methods, interpolationBounds: bounds, provenance, warnings, assumptions, libraryRevision: library.revision };
  return result;
}

export function dynamicViscosityAir(temperatureK: number): number {
  if (!finite(temperatureK) || temperatureK < 180 || temperatureK > 2000) throw new RangeError('Sutherland air viscosity is valid for 180–2000 K.');
  const mu0 = 1.716e-5; const T0 = 273.15; const S = 110.4; return mu0 * (temperatureK / T0) ** 1.5 * (T0 + S) / (temperatureK + S);
}
export function dynamicPressure(densityKgM3: number, trueAirspeedMs: number): number { if (!finite(densityKgM3) || densityKgM3 < 0 || !finite(trueAirspeedMs)) throw new RangeError('Density must be nonnegative and true airspeed finite.'); return 0.5 * densityKgM3 * trueAirspeedMs ** 2; }
export function localChordReynoldsNumber(densityKgM3: number, trueAirspeedMs: number, localChordM: number, dynamicViscosityPaS: number): number { if (![densityKgM3, trueAirspeedMs, localChordM, dynamicViscosityPaS].every(finite) || localChordM <= 0 || dynamicViscosityPaS <= 0) throw new RangeError('Reynolds inputs must be finite with positive chord and viscosity.'); return densityKgM3 * Math.abs(trueAirspeedMs) * localChordM / dynamicViscosityPaS; }
export function machNumberFromTrueAirspeed(trueAirspeedMs: number, speedOfSoundMs: number): number { if (!finite(trueAirspeedMs) || !finite(speedOfSoundMs) || speedOfSoundMs <= 0) throw new RangeError('True airspeed must be finite and speed of sound positive.'); return Math.abs(trueAirspeedMs) / speedOfSoundMs; }
export function calculateOperatingConditions(altitudeM: number, trueAirspeedMs: number, localChordM: number): OperatingConditions {
  if (!finite(trueAirspeedMs) || trueAirspeedMs < 0 || !finite(localChordM) || localChordM <= 0) throw new RangeError('True airspeed must be nonnegative and local chord positive.');
  const atmosphere = standardAtmosphere(altitudeM); const dynamicViscosityPaS = dynamicViscosityAir(atmosphere.temperatureK); return { altitudeM, trueAirspeedMs, localChordM, temperatureK: atmosphere.temperatureK, pressurePa: atmosphere.pressurePa, densityKgM3: atmosphere.densityKgM3, speedOfSoundMs: atmosphere.speedOfSoundMs, machNumber: machNumberFromTrueAirspeed(trueAirspeedMs, atmosphere.speedOfSoundMs), dynamicViscosityPaS, reynoldsNumber: localChordReynoldsNumber(atmosphere.densityKgM3, trueAirspeedMs, localChordM, dynamicViscosityPaS), dynamicPressurePa: dynamicPressure(atmosphere.densityKgM3, trueAirspeedMs), viscosityModel: 'sutherland-air', validity: 'ISA-1976 troposphere (0–11,000 m), Sutherland air viscosity (180–2000 K)' };
}

export function isPolarEvaluationStale(result: PolarEvaluationResult, library: AirfoilLibrary, query: PolarEvaluationQuery): boolean {
  return result.libraryRevision !== library.revision || JSON.stringify(result.requested) !== JSON.stringify(query);
}
