import type { AerodynamicMesh, AerodynamicPanel, AnalysisSurfaceId } from '../domain/analysisGeometry';
import type { AirfoilLibrary } from '../domain/airfoilData';
import type { AircraftDesign } from '../domain/types';
import type { SectionalPolarStripResult, VlmProfileDrag, VlmResult } from '../domain/vlmAnalysis';
import type { VortexVector3 } from '../domain/vortexElements';
import { invertAirfoilPolar } from './aerodynamicPolars';
import { calculateOperatingConditions } from './aerodynamicPolars';
import { addVector3, dotVector3, magnitudeVector3, normalizeVector3, scaleVector3, subtractVector3 } from './vector3';

export type SectionalPolarCouplingOptions = { enabled: boolean; datasetIds?: string[] };

const DEG = 180 / Math.PI;
const finite = (value: number): boolean => Number.isFinite(value);
const average = (values: number[]): number => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : Number.NaN;

function surfaceSection(design: AircraftDesign, surfaceId: AnalysisSurfaceId, parentSectionId: string) {
  const sourceId = parentSectionId.replace(/-(?:port|starboard)$/, '');
  if (surfaceId === 'wing') return design.wing.sections.find((section) => section.id === sourceId);
  if (surfaceId === 'horizontal-tail') return design.horizontalTail.sections.find((section) => section.id === sourceId);
  return design.verticalTail.sections.find((section) => section.id === sourceId);
}

function surfaceStations(design: AircraftDesign, surfaceId: AnalysisSurfaceId) {
  if (surfaceId === 'wing') return design.wing.stations;
  if (surfaceId === 'horizontal-tail') return design.horizontalTail.stations;
  return design.verticalTail.stations;
}

function geometryMetadata(design: AircraftDesign, panels: AerodynamicPanel[], surfaceId: AnalysisSurfaceId, spanCoordinateM: number): { airfoilId?: string; incidenceDeg?: number; twistDeg?: number; sweepDeg?: number; warning?: string } {
  const representative = panels[0];
  if (!representative) return { warning: 'No mesh panels identify this strip.' };
  const section = surfaceSection(design, surfaceId, representative.parentSectionId);
  const stations = surfaceStations(design, surfaceId);
  if (!section) return { warning: `Mesh section ${representative.parentSectionId} is not present in the current design.` };
  const from = stations.find((station) => station.id === section.fromStationId); const to = stations.find((station) => station.id === section.toStationId);
  if (!from || !to) return { warning: `Mesh section ${section.id} references a missing station.` };
  const stationCoordinateM = surfaceId === 'vertical-tail' ? spanCoordinateM : Math.abs(spanCoordinateM - (surfaceId === 'horizontal-tail' ? design.horizontalTail.lateralPositionM : 0));
  const fraction = Math.max(0, Math.min(1, (stationCoordinateM - from.spanPositionM) / Math.max(to.spanPositionM - from.spanPositionM, 1e-12)));
  const incidenceOffset = surfaceId === 'horizontal-tail' ? design.horizontalTail.incidenceDeg : 0;
  const incidenceDeg = incidenceOffset + from.geometricTwistDeg + fraction * (to.geometricTwistDeg - from.geometricTwistDeg);
  const airfoilId = from.airfoilId === to.airfoilId ? from.airfoilId : undefined;
  const airfoilWarning = airfoilId ? undefined : `Section ${section.id} changes airfoil from ${from.airfoilId} to ${to.airfoilId}; intermediate polar compatibility is not enabled.`;
  const leadingStart = representative.corners.leadingSpanStart; const leadingEnd = representative.corners.leadingSpanEnd;
  const spanAxis = surfaceId === 'vertical-tail' ? 2 : 1;
  const spanDelta = leadingEnd[spanAxis] - leadingStart[spanAxis];
  const sweepDelta = leadingEnd[0] - leadingStart[0];
  const sweepDeg = Math.atan2(sweepDelta, Math.abs(spanDelta)) * DEG;
  return { airfoilId, incidenceDeg, twistDeg: from.geometricTwistDeg + fraction * (to.geometricTwistDeg - from.geometricTwistDeg), sweepDeg, warning: airfoilWarning };
}

type StripLoad = NonNullable<VlmResult['strips']>[number];
function unsupportedStrip(strip: StripLoad, area: number, chord: number, reason: string, metadata: ReturnType<typeof geometryMetadata>, q: number): SectionalPolarStripResult {
  return {
    stripId: strip.stripId, surfaceId: strip.surfaceId, spanCoordinateM: (strip.spanStartM + strip.spanEndM) / 2, spanStartM: strip.spanStartM, spanEndM: strip.spanEndM,
    stripAreaM2: area, localChordM: chord, airfoilId: metadata.airfoilId, geometricIncidenceDeg: metadata.incidenceDeg, geometricTwistDeg: metadata.twistDeg,
    reynoldsNumber: undefined, machNumber: undefined, dynamicPressurePa: q, polarDatasetIds: [], provenance: [], status: 'unsupported',
    unsupportedReasons: [reason], warnings: [],
  };
}

/** One-way profile-drag post-processing; this function does not alter circulation. */
export function integrateSectionalProfileDrag(mesh: AerodynamicMesh, design: AircraftDesign, library: AirfoilLibrary, result: VlmResult, options: SectionalPolarCouplingOptions): VlmProfileDrag {
  const q = result.dynamicPressurePa ?? 0; const speed = magnitudeVector3(result.conditions.freestreamVelocityMps); const dragAxis = normalizeVector3(result.conditions.freestreamVelocityMps);
  const strips = result.strips ?? []; const allWarnings: string[] = []; const stripResults: SectionalPolarStripResult[] = [];
  const limitations = [
    'One-way coupling: the VLM circulation and induced drag are unchanged by profile drag.',
    'Sectional polar inversion uses the freestream operating condition and does not add induced velocity to the 2-D polar query.',
    'Only compatible, metadata-complete polar datasets are eligible; no extrapolation or synthetic fill is performed.',
    'Profile drag is a lifting-surface contribution only; fuselage, landing gear, interference and miscellaneous drag are excluded.',
  ];
  if (!options.enabled) return { modelVersion: 1, method: 'cl-inversion-unique-attached-branch', geometryRevision: design.revision, meshRevision: mesh.designRevision, airfoilLibraryRevision: library.revision, coverage: 'unavailable', stale: false, profileDragForceN: 0, profileDragCoefficient: 0, forceN: [0, 0, 0], momentNm: [0, 0, 0], strips: [], surfaces: {}, warnings: [], limitations };
  if (!finite(q) || q <= 0 || !dragAxis || !finite(speed) || speed <= 0) return { modelVersion: 1, method: 'cl-inversion-unique-attached-branch', geometryRevision: design.revision, meshRevision: mesh.designRevision, airfoilLibraryRevision: library.revision, coverage: 'invalid', stale: false, profileDragForceN: 0, profileDragCoefficient: 0, forceN: [0, 0, 0], momentNm: [0, 0, 0], strips: [], surfaces: {}, warnings: ['Profile-drag coupling requires a finite positive dynamic pressure and freestream speed.'], limitations };
  const betaDeg = Math.atan2(result.conditions.freestreamVelocityMps[1], Math.hypot(result.conditions.freestreamVelocityMps[0], result.conditions.freestreamVelocityMps[2])) * DEG;
  if (Math.abs(betaDeg) > 5) allWarnings.push(`Sectional polar coupling is unsupported above 5 deg sideslip; all strips are reported unsupported (requested ${betaDeg.toFixed(3)} deg).`);
  let totalForce: VortexVector3 = [0, 0, 0]; let totalMoment: VortexVector3 = [0, 0, 0];
  const surfaceIds: AnalysisSurfaceId[] = ['wing', 'horizontal-tail', 'vertical-tail'];
  for (const strip of strips) {
    const panels = mesh.panels.filter((panel) => panel.parentSurfaceId === strip.surfaceId && panel.spanIndex === strip.spanIndex);
    const area = panels.reduce((sum, panel) => sum + panel.areaM2, 0);
    const chordLengths = panels.flatMap((panel) => [magnitudeVector3(subtractVector3(panel.corners.trailingSpanStart, panel.corners.leadingSpanStart)), magnitudeVector3(subtractVector3(panel.corners.trailingSpanEnd, panel.corners.leadingSpanEnd))]);
    const chord = average(chordLengths); const spanCoordinateM = (strip.spanStartM + strip.spanEndM) / 2; const metadata = geometryMetadata(design, panels, strip.surfaceId, spanCoordinateM);
    let sectional = unsupportedStrip(strip, area, chord, '', metadata, q);
    sectional.unsupportedReasons = [];
    if (!finite(area) || area <= 0 || !finite(chord) || chord <= 0) sectional.unsupportedReasons.push('Strip has invalid or zero reference area/chord.');
    if (!metadata.airfoilId) sectional.unsupportedReasons.push(metadata.warning ?? 'No single airfoil assignment is available for the strip.');
    if (metadata.sweepDeg !== undefined && Math.abs(metadata.sweepDeg) > 20) sectional.unsupportedReasons.push(`Sweep ${metadata.sweepDeg.toFixed(2)} deg exceeds the 20 deg sectional applicability limit.`);
    if (Math.abs(betaDeg) > 5) sectional.unsupportedReasons.push('Crossflow from sideslip exceeds the sectional applicability limit.');
    const representative = panels[0];
    const normal = representative ? normalizeVector3(representative.unitNormal) : undefined;
    const localFlowVector = normal ? subtractVector3(result.conditions.freestreamVelocityMps, scaleVector3(normal, dotVector3(result.conditions.freestreamVelocityMps, normal))) : undefined;
    const localFlow = localFlowVector ? normalizeVector3(localFlowVector) : undefined;
    const localSpeed = localFlowVector ? magnitudeVector3(localFlowVector) : Number.NaN;
    const localDynamicPressure = finite(localSpeed) ? 0.5 * result.conditions.densityKgM3 * localSpeed ** 2 : Number.NaN;
    sectional.dynamicPressurePa = localDynamicPressure;
    const localLift = normal ? panels.reduce((sum, panel) => sum + dotVector3(strip.forceN, panel.unitNormal) * (panel.areaM2 / area), 0) : Number.NaN;
    const cl = localDynamicPressure > 0 && area > 0 ? localLift / (localDynamicPressure * area) : Number.NaN;
    sectional.localLiftCoefficient = cl;
    const atmosphere = calculateOperatingConditions(result.conditions.altitudeM ?? 0, Math.max(finite(localSpeed) ? localSpeed : 0, 0), Math.max(chord, 1e-12));
    sectional.reynoldsNumber = finite(chord) && chord > 0 && finite(localSpeed) ? result.conditions.densityKgM3 * localSpeed * chord / (result.conditions.dynamicViscosityPaS ?? atmosphere.dynamicViscosityPaS) : undefined;
    sectional.machNumber = finite(localSpeed) ? localSpeed / (result.conditions.speedOfSoundMs ?? atmosphere.speedOfSoundMs) : undefined;
    if (!sectional.unsupportedReasons.length && metadata.airfoilId && finite(cl) && sectional.reynoldsNumber !== undefined && sectional.machNumber !== undefined) {
      const inversion = invertAirfoilPolar(library, { airfoilId: metadata.airfoilId, liftCoefficient: cl, reynoldsNumber: sectional.reynoldsNumber, machNumber: sectional.machNumber, datasetIds: options.datasetIds });
      sectional.polarDatasetIds = inversion.datasetIds; sectional.provenance = inversion.provenance; sectional.inferredAngleOfAttackDeg = inversion.angleOfAttackDeg; sectional.warnings = inversion.warnings.map((warning) => warning.message);
      if (inversion.status === 'supported' && inversion.dragCoefficient !== undefined && inversion.angleOfAttackDeg !== undefined) {
        sectional.status = 'supported'; sectional.profileDragCoefficient = inversion.dragCoefficient; sectional.profileDragForceN = localDynamicPressure * inversion.dragCoefficient * area; sectional.profileDragForcePerSpanNPerM = sectional.profileDragForceN / Math.max(strip.spanWidthM, 1e-12);
        sectional.liftDiscrepancy = cl - (inversion.liftCoefficient ?? cl);
        if (localFlow) {
          const force = scaleVector3(localFlow, -sectional.profileDragForceN); sectional.profileDragForceVectorN = force;
          const position = panels.reduce((sum, panel) => addVector3(sum, scaleVector3(panel.centroidM, panel.areaM2)), [0, 0, 0] as VortexVector3); const centroid = scaleVector3(position, 1 / area);
          totalForce = addVector3(totalForce, force); totalMoment = addVector3(totalMoment, [
            (centroid[1] - result.reference.momentPointM[1]) * force[2] - (centroid[2] - result.reference.momentPointM[2]) * force[1],
            (centroid[2] - result.reference.momentPointM[2]) * force[0] - (centroid[0] - result.reference.momentPointM[0]) * force[2],
            (centroid[0] - result.reference.momentPointM[0]) * force[1] - (centroid[1] - result.reference.momentPointM[1]) * force[0],
          ]);
        } else sectional.unsupportedReasons.push('Local section flow projection is degenerate.');
      } else sectional.unsupportedReasons.push(inversion.reason ?? 'Polar inversion did not produce a unique supported operating point.');
    } else if (!sectional.unsupportedReasons.length) sectional.unsupportedReasons.push('Sectional lift coefficient or operating condition is not finite.');
    if (sectional.unsupportedReasons.length) { sectional.status = 'unsupported'; allWarnings.push(`${strip.stripId}: ${sectional.unsupportedReasons.join(' ')}`); }
    stripResults.push(sectional);
  }
  const surfaceResults = Object.fromEntries(surfaceIds.flatMap((surfaceId) => {
    const selected = stripResults.filter((strip) => strip.surfaceId === surfaceId); if (!selected.length) return [];
    const supported = selected.filter((strip) => strip.status === 'supported'); const surfaceForce = supported.reduce((sum, strip) => sum + (strip.profileDragForceN ?? 0), 0); const coverage = supported.length === selected.length ? 'complete' : supported.length ? 'partial' : 'unavailable';
    return [[surfaceId, { surfaceId, coverage, supportedStripCount: supported.length, totalStripCount: selected.length, profileDragForceN: surfaceForce, profileDragCoefficient: surfaceForce / (q * result.reference.areaM2), warnings: selected.flatMap((strip) => strip.unsupportedReasons) }]];
  })) as VlmProfileDrag['surfaces'];
  const supportedCount = stripResults.filter((strip) => strip.status === 'supported').length; const coverage = !stripResults.length || !supportedCount ? 'unavailable' : supportedCount === stripResults.length ? 'complete' : 'partial';
  // The force vector points opposite the freestream; report drag as a positive
  // scalar, consistent with the profile-drag coefficient convention.
  const projectedProfileDrag = -dotVector3(totalForce, dragAxis); const profileDragForceN = Object.is(projectedProfileDrag, -0) ? 0 : projectedProfileDrag; const profileDragCoefficient = profileDragForceN / (q * result.reference.areaM2);
  return { modelVersion: 1, method: 'cl-inversion-unique-attached-branch', geometryRevision: design.revision, meshRevision: mesh.designRevision, airfoilLibraryRevision: library.revision, coverage, stale: false, profileDragForceN, profileDragCoefficient, forceN: totalForce, momentNm: totalMoment, strips: stripResults, surfaces: surfaceResults, warnings: [...allWarnings, ...stripResults.flatMap((strip) => strip.warnings)], limitations };
}
