import type { AirfoilLibrary, AerodynamicPolarDataset, NormalizedAirfoilPoint, PolarPoint } from '../domain/airfoilData';
import { airfoilPointAtChordFraction, cosineSampledAirfoilCoordinates } from './airfoilData';
import { evaluateAirfoilPolar, type PolarEvaluationQuery, type PolarEvaluationResult } from './aerodynamicPolars';

export type AirfoilGeometryAnalysis = {
  upperSurface: NormalizedAirfoilPoint[];
  lowerSurface: NormalizedAirfoilPoint[];
  meanCamberLine: NormalizedAirfoilPoint[];
  chordLine: NormalizedAirfoilPoint[];
  maximumThickness: number;
  maximumThicknessLocation: number;
  maximumCamber: number;
  maximumCamberLocation: number;
};

export type PolarPlotPoint = { x: number; y: number; alphaDeg: number; datasetId: string; raw: true; converged: boolean };
export type PolarPlotSegment = PolarPlotPoint[];
export type PolarPlotData = { datasetId: string; xLabel: string; yLabel: string; segments: PolarPlotSegment[]; gaps: { fromAlphaDeg: number; toAlphaDeg: number; reason: string }[] };
export type PolarDatasetSummary = { datasetId: string; airfoilId: string; reynoldsNumber?: number; machNumber?: number; maximumObservedLift?: { value: number; angleOfAttackDeg: number }; minimumSampledDrag?: { value: number; angleOfAttackDeg: number }; maximumSampledLiftToDrag?: { value: number; angleOfAttackDeg: number }; zeroLiftAngleDeg?: number; liftCurveSlopePerRad?: number; fitIntervalDeg: [number, number]; warnings: string[] };
export type AirfoilComparison = { airfoilId: string; datasets: PolarDatasetSummary[]; evaluation?: PolarEvaluationResult };

const finite = (value: number): boolean => Number.isFinite(value);
const interpolate = (a: number, b: number, f: number): number => a + f * (b - a);

export function analyzeAirfoilGeometry(airfoilId: string, library?: AirfoilLibrary, intervals = 96): AirfoilGeometryAnalysis {
  if (!Number.isInteger(intervals) || intervals < 8) throw new RangeError('Geometry analysis requires at least eight cosine intervals.');
  const upperSurface: NormalizedAirfoilPoint[] = []; const lowerSurface: NormalizedAirfoilPoint[] = []; const meanCamberLine: NormalizedAirfoilPoint[] = [];
  let maximumThickness = -Infinity; let maximumThicknessLocation = 0; let maximumCamber = 0; let maximumCamberLocation = 0;
  for (let index = 0; index <= intervals; index += 1) { const x = (1 - Math.cos(Math.PI * index / intervals)) / 2; const upper = airfoilPointAtChordFraction(airfoilId, x, 'upper', library); const lower = airfoilPointAtChordFraction(airfoilId, x, 'lower', library); const thickness = upper[1] - lower[1]; const camber = (upper[1] + lower[1]) / 2; upperSurface.push(upper); lowerSurface.push(lower); meanCamberLine.push([x, camber]); if (thickness > maximumThickness) { maximumThickness = thickness; maximumThicknessLocation = x; } if (Math.abs(camber) > Math.abs(maximumCamber)) { maximumCamber = camber; maximumCamberLocation = x; } }
  return { upperSurface, lowerSurface, meanCamberLine, chordLine: [[0, 0], [1, 0]], maximumThickness, maximumThicknessLocation, maximumCamber, maximumCamberLocation };
}

function coefficientValue(point: PolarPoint, coefficient: 'cl' | 'cd' | 'cm'): number | undefined { const value = coefficient === 'cl' ? point.liftCoefficient : coefficient === 'cd' ? point.dragCoefficient : point.pitchingMomentCoefficient; return value !== undefined && finite(value) && point.converged !== false ? value : undefined; }
export function buildPolarPlotData(dataset: AerodynamicPolarDataset, coefficient: 'cl' | 'cd' | 'cm' | 'ld' | 'cl-cd'): PolarPlotData {
  const labels = { cl: ['Angle of attack (deg)', 'CL'], cd: ['Angle of attack (deg)', 'CD'], cm: ['Angle of attack (deg)', 'CM'], ld: ['Angle of attack (deg)', 'CL/CD'], 'cl-cd': ['CD', 'CL'] } as const; const sorted = dataset.points.slice().sort((a, b) => a.angleOfAttackDeg - b.angleOfAttackDeg); const segments: PolarPlotSegment[] = []; const gaps: PolarPlotData['gaps'] = []; let current: PolarPlotSegment = [];
  sorted.forEach((point) => { const cl = coefficientValue(point, 'cl'); const cd = coefficientValue(point, 'cd'); const value = coefficient === 'ld' ? (cl !== undefined && cd !== undefined && cd > 0 ? cl / cd : undefined) : coefficient === 'cl-cd' ? cl : coefficientValue(point, coefficient); const x = coefficient === 'cl-cd' ? cd : point.angleOfAttackDeg; if (value === undefined || x === undefined || !finite(x)) { if (current.length) segments.push(current); current = []; const previous = sorted[sorted.indexOf(point) - 1]; if (previous) gaps.push({ fromAlphaDeg: previous.angleOfAttackDeg, toAlphaDeg: point.angleOfAttackDeg, reason: point.converged === false ? 'non-converged point' : 'missing coefficient or invalid drag' }); return; } current.push({ x, y: value, alphaDeg: point.angleOfAttackDeg, datasetId: dataset.id, raw: true, converged: point.converged !== false }); }); if (current.length) segments.push(current);
  return { datasetId: dataset.id, xLabel: labels[coefficient][0], yLabel: labels[coefficient][1], segments, gaps };
}

export function buildOperatingConditionPlotData(library: AirfoilLibrary, airfoilId: string, alphaDeg: number, axis: 'reynolds' | 'mach'): PolarPlotData {
  const rows = library.polarDatasets.filter((dataset) => dataset.airfoilId === airfoilId).map((dataset) => { const point = dataset.points.find((item) => Math.abs(item.angleOfAttackDeg - alphaDeg) < 1e-10 && item.converged !== false && item.liftCoefficient !== undefined); const x = axis === 'reynolds' ? dataset.reynoldsNumber : dataset.machNumber; return point && x !== undefined ? { x, y: point.liftCoefficient!, alphaDeg, datasetId: dataset.id, raw: true as const, converged: true } : undefined; }).filter((point): point is PolarPlotPoint => Boolean(point)).sort((a, b) => a.x - b.x);
  return { datasetId: airfoilId, xLabel: axis === 'reynolds' ? 'Reynolds number' : 'Mach', yLabel: 'CL', segments: rows.length ? [rows] : [], gaps: rows.length ? [] : [{ fromAlphaDeg: alphaDeg, toAlphaDeg: alphaDeg, reason: 'No supported exact-alpha operating-condition data.' }] };
}

function linearSlope(points: { x: number; y: number }[]): number | undefined { if (points.length < 2) return undefined; const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length; const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length; const denominator = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0); return denominator > 0 ? points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0) / denominator : undefined; }
export function summarizePolarDataset(dataset: AerodynamicPolarDataset, fitIntervalDeg: [number, number] = [-5, 5]): PolarDatasetSummary {
  const warnings: string[] = []; const usable = dataset.points.filter((point) => point.converged !== false && point.liftCoefficient !== undefined && point.dragCoefficient !== undefined && finite(point.liftCoefficient) && finite(point.dragCoefficient));
  if (!usable.length) warnings.push('No converged points contain both CL and CD.');
  const maxLiftPoint = usable.reduce<PolarPoint | undefined>((best, point) => !best || point.liftCoefficient! > best.liftCoefficient! ? point : best, undefined); const minDragPoint = usable.reduce<PolarPoint | undefined>((best, point) => !best || point.dragCoefficient! < best.dragCoefficient! ? point : best, undefined); const maxEfficiencyPoint = usable.filter((point) => point.dragCoefficient! > 0).reduce<PolarPoint | undefined>((best, point) => !best || point.liftCoefficient! / point.dragCoefficient! > best.liftCoefficient! / best.dragCoefficient! ? point : best, undefined);
  const zeroCandidates = usable.slice().sort((a, b) => a.angleOfAttackDeg - b.angleOfAttackDeg).map((point, index, points) => ({ point, next: points[index + 1] })).find(({ point, next }) => next && point.liftCoefficient! <= 0 && next.liftCoefficient! >= 0); const zeroLiftAngleDeg = zeroCandidates ? interpolate(zeroCandidates.point.angleOfAttackDeg, zeroCandidates.next!.angleOfAttackDeg, -zeroCandidates.point.liftCoefficient! / (zeroCandidates.next!.liftCoefficient! - zeroCandidates.point.liftCoefficient!)) : undefined;
  const fit = usable.filter((point) => point.angleOfAttackDeg >= fitIntervalDeg[0] && point.angleOfAttackDeg <= fitIntervalDeg[1]).map((point) => ({ x: point.angleOfAttackDeg * Math.PI / 180, y: point.liftCoefficient! })); const liftCurveSlopePerRad = linearSlope(fit); if (liftCurveSlopePerRad === undefined) warnings.push('Insufficient supported points for the documented lift-curve fit interval.');
  return { datasetId: dataset.id, airfoilId: dataset.airfoilId, reynoldsNumber: dataset.reynoldsNumber, machNumber: dataset.machNumber, maximumObservedLift: maxLiftPoint ? { value: maxLiftPoint.liftCoefficient!, angleOfAttackDeg: maxLiftPoint.angleOfAttackDeg } : undefined, minimumSampledDrag: minDragPoint ? { value: minDragPoint.dragCoefficient!, angleOfAttackDeg: minDragPoint.angleOfAttackDeg } : undefined, maximumSampledLiftToDrag: maxEfficiencyPoint ? { value: maxEfficiencyPoint.liftCoefficient! / maxEfficiencyPoint.dragCoefficient!, angleOfAttackDeg: maxEfficiencyPoint.angleOfAttackDeg } : undefined, zeroLiftAngleDeg, liftCurveSlopePerRad, fitIntervalDeg, warnings };
}

export function compareAirfoils(library: AirfoilLibrary, airfoilIds: string[], query?: PolarEvaluationQuery): AirfoilComparison[] { return airfoilIds.map((airfoilId) => { const datasets = library.polarDatasets.filter((dataset) => dataset.airfoilId === airfoilId); const compatible = query ? datasets.filter((dataset) => dataset.reynoldsNumber !== undefined && dataset.machNumber !== undefined) : datasets; const evaluation = query && compatible.length ? evaluateAirfoilPolar(library, { ...query, airfoilId }) : undefined; return { airfoilId, datasets: compatible.map((dataset) => summarizePolarDataset(dataset)), evaluation }; }); }

export function exportAirfoilAnalysisCsv(datasets: AerodynamicPolarDataset[], evaluations: PolarEvaluationResult[] = []): string {
  const rows = ['record_type,dataset_id,airfoil_id,alpha_deg,reynolds,mach,cl,cd,cm,cl_cd,status,source_kind,source_name']; datasets.forEach((dataset) => dataset.points.forEach((point) => rows.push(['tabulated', dataset.id, dataset.airfoilId, point.angleOfAttackDeg, dataset.reynoldsNumber ?? '', dataset.machNumber ?? '', point.liftCoefficient ?? '', point.dragCoefficient ?? '', point.pitchingMomentCoefficient ?? '', point.liftCoefficient !== undefined && point.dragCoefficient !== undefined && point.dragCoefficient > 0 ? point.liftCoefficient / point.dragCoefficient : '', point.converged === false ? 'non-converged' : 'raw', dataset.provenance.sourceKind, dataset.provenance.sourceName ?? ''].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')))); evaluations.forEach((result) => rows.push(['evaluated', result.supportingDatasetIds.join('|'), result.requested.airfoilId, result.requested.angleOfAttackDeg, result.requested.reynoldsNumber, result.requested.machNumber, result.CL ?? '', result.CD ?? '', result.CM ?? '', result.liftToDragRatio ?? '', result.status, result.provenance[0]?.sourceKind ?? '', result.provenance[0]?.sourceName ?? ''].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))); return `${rows.join('\n')}\n`; }

export function sampledOperatingPoint(library: AirfoilLibrary, query: PolarEvaluationQuery): PolarEvaluationResult { return evaluateAirfoilPolar(library, query); }
