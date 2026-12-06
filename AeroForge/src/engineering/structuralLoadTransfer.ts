import type { AirfoilLibrary } from '../domain/airfoilData';
import type { AerodynamicMesh } from '../domain/analysisGeometry';
import type {
  StructuralBranchId, StructuralBranchLoad, StructuralConservationDiagnostics, StructuralFrame, StructuralIntervalLoad,
  StructuralLoadCase, StructuralLoadSelection, StructuralLoadSource, StructuralLoadTransferRequest, StructuralStationLoad,
  StructuralWrenchTotals,
} from '../domain/structuralLoads';
import type { StructuralGeometryModel } from '../domain/structures';
import type { VlmResult } from '../domain/vlmAnalysis';
import type { VortexVector3 } from '../domain/vortexElements';
import { addVector3, crossVector3, dotVector3, magnitudeVector3, normalizeVector3, scaleVector3, subtractVector3 } from './vector3';
import { isVlmResultStale } from './vlmAnalysis';
import { parentWingSpanAtStructuralPosition, structuralBranchSign, validateStructuralGeometry } from './structuralWingBox';
import { materialMap, type ResolvedIsotropicMaterial } from './structuralMaterials';
import { physicalWingStations, wingLocationAtSpan } from './wingGeometry';
import { transformWingAirfoilPoint } from './wingLoft';

const tolerance = 1e-9;
const conservationTolerance = 1e-10;
const finite = (value: number): boolean => Number.isFinite(value);
const zero: VortexVector3 = [0, 0, 0];
const sum = (values: readonly VortexVector3[]): VortexVector3 => values.reduce<VortexVector3>((total, value) => addVector3(total, value), zero);
const scale = (value: VortexVector3, factor: number): VortexVector3 => scaleVector3(value, factor);
const vectorFinite = (value: VortexVector3): boolean => value.every(finite);
const vectorNorm = (value: VortexVector3): number => magnitudeVector3(value);
const provenanceKey = (item: { sourceKind: string; sourceName?: string; sourceUrl?: string; citation?: string }): string => JSON.stringify([item.sourceKind, item.sourceName, item.sourceUrl, item.citation]);

type RawSource = Omit<StructuralLoadSource, 'branchId' | 'branchSpanCoordinateM' | 'allocationFraction'>;
type BranchContribution = StructuralLoadSource;

function emptyTotals(): StructuralWrenchTotals { return { forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0] }; }
function emptyBranch(branchId: StructuralBranchId, model: StructuralGeometryModel): StructuralBranchLoad { return { branchId, structuralModelId: model.id, stationLoads: [], intervalLoads: [], sourceLoads: [] }; }
function addTotals(a: StructuralWrenchTotals, b: StructuralWrenchTotals): StructuralWrenchTotals { return { forceN: addVector3(a.forceN, b.forceN), momentNmAboutReference: addVector3(a.momentNmAboutReference, b.momentNmAboutReference) }; }
function totalsOfSources(sources: readonly { forceN: VortexVector3; momentNmAboutReference: VortexVector3 }[]): StructuralWrenchTotals { return { forceN: sum(sources.map((source) => source.forceN)), momentNmAboutReference: sum(sources.map((source) => source.momentNmAboutReference)) }; }
function totalsOfStationLoads(loads: readonly StructuralStationLoad[]): StructuralWrenchTotals { return { forceN: sum(loads.map((load) => load.forceN)), momentNmAboutReference: sum(loads.map((load) => load.momentNmAboutReference)) }; }

function frameAt(design: StructuralLoadTransferRequest['design'], model: StructuralGeometryModel, spanPositionM: number): { positionM: [number, number, number]; frame: StructuralFrame } {
  const parentSpanM = parentWingSpanAtStructuralPosition(model, spanPositionM);
  const location = wingLocationAtSpan(design.wing, parentSpanM);
  const station = { ...location, id: `structural:${model.id}:${spanPositionM}` };
  const referencePoint = transformWingAirfoilPoint(station, [model.referenceAxis.chordFraction, 0]);
  const chordAngleRad = location.geometricTwistDeg * Math.PI / 180;
  const chordAxis = normalizeVector3([Math.cos(chordAngleRad), 0, -Math.sin(chordAngleRad)]);
  if (!chordAxis) throw new RangeError('Structural chord axis is degenerate.');
  const physicalStations = physicalWingStations(design.wing, undefined, true);
  const minimumSpanM = physicalStations[0].spanPositionM; const maximumSpanM = physicalStations.at(-1)!.spanPositionM;
  const delta = Math.max(1e-7, Math.min(1e-4, (maximumSpanM - minimumSpanM) * 1e-5));
  const lowerSpanM = parentSpanM - delta >= minimumSpanM ? parentSpanM - delta : parentSpanM;
  const upperSpanM = parentSpanM + delta <= maximumSpanM ? parentSpanM + delta : parentSpanM;
  if (Math.abs(upperSpanM - lowerSpanM) <= tolerance) throw new RangeError('Structural span axis cannot be established at the requested position.');
  const lower = wingLocationAtSpan(design.wing, lowerSpanM); const upper = wingLocationAtSpan(design.wing, upperSpanM);
  const lowerPoint = transformWingAirfoilPoint({ ...lower, id: `frame-lower:${spanPositionM}` }, [model.referenceAxis.chordFraction, 0]);
  const upperPoint = transformWingAirfoilPoint({ ...upper, id: `frame-upper:${spanPositionM}` }, [model.referenceAxis.chordFraction, 0]);
  const rawSpan = normalizeVector3(subtractVector3(upperPoint, lowerPoint));
  if (!rawSpan) throw new RangeError('Structural span axis is degenerate.');
  const orthogonalSpan = normalizeVector3(subtractVector3(rawSpan, scaleVector3(chordAxis, dotVector3(rawSpan, chordAxis))));
  if (!orthogonalSpan) throw new RangeError('Structural chord/span frame is degenerate.');
  const normal = normalizeVector3(crossVector3(chordAxis, orthogonalSpan));
  if (!normal) throw new RangeError('Structural normal axis is degenerate.');
  const branchSpan = scaleVector3(orthogonalSpan, structuralBranchSign(model));
  return { positionM: [...referencePoint] as [number, number, number], frame: { chordAxisGlobal: chordAxis, geometricSpanAxisGlobal: orthogonalSpan, branchSpanAxisGlobal: branchSpan, normalAxisGlobal: normal, handedness: 'right-handed-geometric-frame' } };
}

function sourcePositionForStrip(mesh: AerodynamicMesh, spanIndex: number): VortexVector3 | undefined {
  const panels = mesh.panels.filter((panel) => panel.parentSurfaceId === 'wing' && panel.spanIndex === spanIndex);
  const area = panels.reduce((total, panel) => total + panel.areaM2, 0);
  if (!panels.length || !finite(area) || area <= 0) return undefined;
  return scale(panels.reduce<VortexVector3>((total, panel) => addVector3(total, scale(panel.centroidM, panel.areaM2)), zero), 1 / area);
}

function aggregateInviscidLoads(result: VlmResult): { loads: RawSource[]; warnings: string[]; errors: string[] } {
  const warnings: string[] = []; const errors: string[] = []; const edgeLoads = new Map<string, RawSource>();
  for (const strip of result.strips ?? []) {
    if (strip.surfaceId !== 'wing') continue;
    for (const load of [...strip.boundLoads, ...strip.connectorLoads]) {
      const existing = edgeLoads.get(load.edgeId);
      const raw: RawSource = existing ?? { id: `inviscid:${load.edgeId}`, kind: 'inviscid-physical-edge', sourcePositionM: load.positionM, sourceReferencePointM: result.reference.momentPointM, forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0], edgeId: load.edgeId, polarDatasetIds: [], provenance: [] };
      raw.forceN = addVector3(raw.forceN, load.forceN); raw.momentNmAboutReference = addVector3(raw.momentNmAboutReference, load.momentNm); edgeLoads.set(load.edgeId, raw);
    }
  }
  if (!(result.strips?.some((strip) => strip.surfaceId === 'wing') ?? false)) errors.push('Aerodynamic result has no main-wing strip loads.');
  if (!edgeLoads.size) errors.push('Aerodynamic result has no physical main-wing edge loads.');
  if (result.warnings.length) warnings.push(...result.warnings.map((warning) => `Aerodynamic source warning: ${warning}`));
  return { loads: [...edgeLoads.values()], warnings, errors };
}

function profileLoads(request: StructuralLoadTransferRequest): { loads: RawSource[]; warnings: string[]; errors: string[]; partial: boolean; provenance: StructuralLoadSource['provenance'] } {
  const result = request.aerodynamicResult; const profile = result.profileDrag; const warnings: string[] = []; const errors: string[] = []; const provenance: StructuralLoadSource['provenance'] = [];
  if (!profile) return { loads: [], warnings, errors: ['Profile-drag load selection requires an aerodynamic result containing sectional profile drag.'], partial: false, provenance };
  if (request.airfoilLibraryRevision === undefined || request.airfoilLibraryRevision !== profile.airfoilLibraryRevision) errors.push('Current airfoil-library revision is required and must match the sectional profile-drag result.');
  if (profile.stale || profile.geometryRevision !== request.design.revision || profile.meshRevision !== request.aerodynamicMesh.designRevision) errors.push('Sectional profile-drag result is stale relative to the current design or aerodynamic mesh.');
  const partial = profile.coverage !== 'complete';
  if (partial) warnings.push(`Sectional profile-drag coverage is ${profile.coverage}; the transferred load case is explicitly partial.`);
  const loads: RawSource[] = [];
  for (const strip of profile.strips.filter((item) => item.surfaceId === 'wing')) {
    if (strip.status !== 'supported' || !strip.profileDragForceVectorN) { if (strip.status !== 'supported') warnings.push(`Profile-drag strip ${strip.stripId} was not transferred: ${strip.unsupportedReasons.join('; ') || 'unsupported'}.`); continue; }
    const aeroStrip = result.strips?.find((item) => item.stripId === strip.stripId); const position = aeroStrip && sourcePositionForStrip(request.aerodynamicMesh, aeroStrip.spanIndex);
    if (!position) { errors.push(`Profile-drag strip ${strip.stripId} cannot recover an aerodynamic application position from the current mesh.`); continue; }
    const source = { id: `profile:${strip.stripId}`, kind: 'sectional-profile-drag' as const, sourcePositionM: position, sourceReferencePointM: result.reference.momentPointM, forceN: strip.profileDragForceVectorN, momentNmAboutReference: crossVector3(subtractVector3(position, result.reference.momentPointM), strip.profileDragForceVectorN), stripId: strip.stripId, polarDatasetIds: [...strip.polarDatasetIds], provenance: [...strip.provenance] };
    loads.push(source); provenance.push(...strip.provenance);
  }
  const unique = new Map<string, StructuralLoadSource['provenance'][number]>(); for (const item of provenance) unique.set(provenanceKey(item), item);
  return { loads, warnings, errors, partial, provenance: [...unique.values()] };
}

function sourceBranches(raw: readonly RawSource[]): BranchContribution[] {
  const result: BranchContribution[] = [];
  for (const source of raw) {
    const y = source.sourcePositionM[1]; const branchFractions: [StructuralBranchId, number][] = Math.abs(y) <= tolerance ? [['port', 0.5], ['starboard', 0.5]] : y < 0 ? [['port', 1]] : [['starboard', 1]];
    for (const [branchId, branchFraction] of branchFractions) result.push({ ...source, branchId, branchSpanCoordinateM: Math.abs(y), allocationFraction: branchFraction });
  }
  return result;
}

function localComponents(vector: VortexVector3, frame: StructuralFrame): { chordwise: number; spanwise: number; normal: number } {
  return { chordwise: dotVector3(vector, frame.chordAxisGlobal), spanwise: dotVector3(vector, frame.branchSpanAxisGlobal), normal: dotVector3(vector, frame.normalAxisGlobal) };
}

function emptyStation(branchId: StructuralBranchId, stationId: string, spanPositionM: number, positionM: [number, number, number], frame: StructuralFrame): StructuralStationLoad {
  return { branchId, stationId, spanPositionM, applicationPositionM: positionM, frame, forceN: [0, 0, 0], equivalentCoupleNm: [0, 0, 0], momentNmAboutReference: [0, 0, 0], localForceN: { chordwise: 0, spanwise: 0, normal: 0 }, localMomentNm: { chordwise: 0, spanwise: 0, normal: 0 }, sourceContributionCount: 0 };
}

function mapBranchSources(branchId: StructuralBranchId, model: StructuralGeometryModel, design: StructuralLoadTransferRequest['design'], sources: readonly BranchContribution[], referencePointM: VortexVector3): { branch: StructuralBranchLoad; unmapped: number; rejected: number; warnings: string[] } {
  const warnings: string[] = []; const stationResults = model.stations.map((station) => { const frame = frameAt(design, model, station.spanPositionM); return emptyStation(branchId, station.id, station.spanPositionM, frame.positionM, frame.frame); });
  const stationById = new Map(stationResults.map((station) => [station.stationId, station])); const intervalMap = new Map<string, StructuralIntervalLoad>(); let unmapped = 0; let rejected = 0;
  const addInterval = (index: number, source: BranchContribution) => {
    const lower = model.stations[index]; const upper = model.stations[Math.min(index + 1, model.stations.length - 1)]; const lengthM = Math.abs(upper.spanPositionM - lower.spanPositionM); if (!finite(lengthM) || lengthM <= tolerance) { rejected += 1; warnings.push(`Structural interval ${lower.id}:${upper.id} is degenerate.`); return; }
    const intervalId = `${lower.id}->${upper.id}`; const existing = intervalMap.get(intervalId); const force = scale(source.forceN, source.allocationFraction); const moment = scale(source.momentNmAboutReference, source.allocationFraction);
    const weights = source.branchSpanCoordinateM <= lower.spanPositionM + tolerance ? [[lower.id, 1]] as [string, number][] : [[lower.id, 1 - (source.branchSpanCoordinateM - lower.spanPositionM) / lengthM], [upper.id, (source.branchSpanCoordinateM - lower.spanPositionM) / lengthM]] as [string, number][];
    const nodalMoment = weights.reduce<VortexVector3>((total, [stationId, weight]) => addVector3(total, scaleVector3(crossVector3(subtractVector3(stationById.get(stationId)!.applicationPositionM, referencePointM), force), weight)), zero);
    const equivalentCouple = subtractVector3(moment, nodalMoment);
    for (const [stationId, weight] of weights) { const target = stationById.get(stationId)!; const forceAtStation = scale(force, weight); const coupleAtStation = scale(equivalentCouple, weight); target.forceN = addVector3(target.forceN, forceAtStation); target.equivalentCoupleNm = addVector3(target.equivalentCoupleNm, coupleAtStation); target.momentNmAboutReference = addVector3(target.momentNmAboutReference, addVector3(crossVector3(subtractVector3(target.applicationPositionM, referencePointM), forceAtStation), coupleAtStation)); target.localForceN = localComponents(target.forceN, target.frame); target.localMomentNm = localComponents(target.momentNmAboutReference, target.frame); target.sourceContributionCount += 1; }
    const interval: StructuralIntervalLoad = existing ?? { branchId, intervalId, spanStartM: lower.spanPositionM, spanEndM: upper.spanPositionM, forceN: [0, 0, 0], equivalentCoupleNm: [0, 0, 0], momentNmAboutReference: [0, 0, 0], forceDensityNPerM: [0, 0, 0], coupleDensityNmPerM: [0, 0, 0], sourceContributionCount: 0 };
    interval.forceN = addVector3(interval.forceN, force); interval.equivalentCoupleNm = addVector3(interval.equivalentCoupleNm, equivalentCouple); interval.momentNmAboutReference = addVector3(interval.momentNmAboutReference, moment); interval.forceDensityNPerM = scale(interval.forceN, 1 / lengthM); interval.coupleDensityNmPerM = scale(interval.equivalentCoupleNm, 1 / lengthM); interval.sourceContributionCount += 1; intervalMap.set(intervalId, interval);
  };
  for (const source of sources) {
    const coordinate = source.branchSpanCoordinateM; const first = model.stations[0]; const last = model.stations.at(-1)!;
    if (coordinate < first.spanPositionM - tolerance || coordinate > last.spanPositionM + tolerance) { unmapped += 1; warnings.push(`Source load ${source.id} lies outside ${branchId} structural span and was not dropped silently.`); continue; }
    const upperIndex = model.stations.findIndex((station) => station.spanPositionM >= coordinate - tolerance); const intervalIndex = upperIndex <= 0 ? 0 : upperIndex >= model.stations.length ? model.stations.length - 2 : upperIndex - 1;
    addInterval(intervalIndex, source);
  }
  const branch: StructuralBranchLoad = { branchId, structuralModelId: model.id, stationLoads: stationResults, intervalLoads: [...intervalMap.values()], sourceLoads: [...sources] };
  return { branch, unmapped, rejected, warnings };
}

function diagnostics(source: readonly { forceN: VortexVector3; momentNmAboutReference: VortexVector3 }[], branches: Record<StructuralBranchId, StructuralBranchLoad>, unmapped: number, rejected: number, unsupportedCoverage: boolean, referencePointM: VortexVector3): StructuralConservationDiagnostics {
  const sourceTotals = totalsOfSources(source); const port = totalsOfStationLoads(branches.port.stationLoads); const starboard = totalsOfStationLoads(branches.starboard.stationLoads); const target = addTotals(port, starboard); const residualForceN = subtractVector3(target.forceN, sourceTotals.forceN); const residualMomentNm = subtractVector3(target.momentNmAboutReference, sourceTotals.momentNmAboutReference); const forceScaleN = Math.max(1, ...source.map((item) => vectorNorm(item.forceN))); const momentScaleNm = Math.max(1, ...source.map((item) => vectorNorm(item.momentNmAboutReference)), Math.abs(referencePointM[0]) + Math.abs(referencePointM[1]) + Math.abs(referencePointM[2]));
  return { source: sourceTotals, target, residualForceN, residualMomentNm, forceResidualNormN: vectorNorm(residualForceN), momentResidualNormNm: vectorNorm(residualMomentNm), forceScaleN, momentScaleNm, normalizedForceResidual: vectorNorm(residualForceN) / forceScaleN, normalizedMomentResidual: vectorNorm(residualMomentNm) / momentScaleNm, sourceContributionCount: source.length, transferredContributionCount: branches.port.sourceLoads.length + branches.starboard.sourceLoads.length - unmapped - rejected, unmappedContributionCount: unmapped, rejectedContributionCount: rejected, unsupportedCoverage, mappingValid: unmapped === 0 && rejected === 0 && vectorNorm(residualForceN) <= conservationTolerance * forceScaleN && vectorNorm(residualMomentNm) <= conservationTolerance * momentScaleNm, port, starboard };
}

function invalidCase(request: StructuralLoadTransferRequest, status: 'invalid' | 'stale', warnings: string[], errors: string[]): StructuralLoadCase {
  const branches = { port: emptyBranch('port', request.structuralModels.port), starboard: emptyBranch('starboard', request.structuralModels.starboard) };
  return { modelVersion: 1, loadCaseId: request.loadCaseId, sourceResultId: request.sourceResultId, loadSelection: request.loadSelection, status, sourceGeometryRevision: request.aerodynamicResult.designRevision, sourceMeshRevision: request.aerodynamicMesh.designRevision, structuralRevision: request.structuralRevision, airfoilLibraryRevision: request.airfoilLibraryRevision, conditions: structuredClone(request.aerodynamicResult.conditions), referencePointM: [...request.aerodynamicResult.reference.momentPointM], sourceProvenance: { aerodynamicModel: request.aerodynamicResult.formulation, aerodynamicModelVersion: request.aerodynamicResult.modelVersion, profileDragProvenance: [] }, branches, diagnostics: diagnostics([], branches, 0, 0, false, request.aerodynamicResult.reference.momentPointM), warnings: [...warnings, ...errors], limitations: ['No structural load case is available from invalid or stale inputs.'], assumptions: ['M8.2 transfers aerodynamic loads only; no gravity, inertial, maneuver or certification loads are included.'] };
}

export function transferAerodynamicLoadsToStructure(request: StructuralLoadTransferRequest): StructuralLoadCase {
  const warnings: string[] = []; const errors: string[] = [];
  if (!request.loadCaseId.trim() || !request.sourceResultId.trim()) errors.push('Load-case and aerodynamic source identifiers must be nonempty.');
  if (!Number.isInteger(request.structuralRevision) || request.structuralRevision < 0) errors.push('Structural revision must be a nonnegative integer.');
  const library = request.airfoilLibrary;
  if (request.aerodynamicResult.designSchemaVersion !== request.design.schemaVersion || request.aerodynamicResult.designRevision !== request.design.revision || request.aerodynamicMesh.designRevision !== request.design.revision || !request.aerodynamicMesh.validation.valid) errors.push('Aerodynamic result or mesh is stale/invalid relative to the current authoritative design.');
  if (isVlmResultStale(request.aerodynamicResult, request.design, request.aerodynamicMesh, request.loadSelection === 'inviscid-plus-profile-drag' ? library : undefined)) errors.push('Aerodynamic source result is stale relative to the supplied design, mesh or airfoil library.');
  if (request.loadSelection === 'inviscid-plus-profile-drag' && request.airfoilLibraryRevision === undefined) errors.push('Profile-drag transfer requires an airfoil-library revision.');
  let materials: Map<string, ResolvedIsotropicMaterial>;
  try { materials = materialMap(request.structuralMaterials); } catch (error) { errors.push(error instanceof Error ? error.message : 'Structural materials are invalid.'); materials = new Map(); }
  for (const branchId of ['port', 'starboard'] as const) {
    const model = request.structuralModels[branchId];
    if (!model || model.spanSide !== branchId) errors.push(`Structural model for ${branchId} is missing or has the wrong branch orientation.`);
    else {
      const validation = validateStructuralGeometry(model, request.design, materials, library); errors.push(...validation.errors.map((error) => `${branchId}: ${error}`)); warnings.push(...validation.warnings.map((warning) => `${branchId}: ${warning}`));
    }
  }
  if (errors.length) { const stale = errors.some((error) => /stale|revision/i.test(error)); return invalidCase(request, stale ? 'stale' : 'invalid', warnings, errors); }
  const inviscid = aggregateInviscidLoads(request.aerodynamicResult); warnings.push(...inviscid.warnings); errors.push(...inviscid.errors); if (errors.length) return invalidCase(request, 'invalid', warnings, errors);
  let rawLoads = [...inviscid.loads]; let partial = false; let profileProvenance: StructuralLoadSource['provenance'] = [];
  if (request.loadSelection === 'inviscid-plus-profile-drag') { const profile = profileLoads(request); rawLoads = [...rawLoads, ...profile.loads]; warnings.push(...profile.warnings); errors.push(...profile.errors); partial = profile.partial; profileProvenance = profile.provenance; if (errors.length) return invalidCase(request, 'invalid', warnings, errors); }
  if (!rawLoads.every((load) => vectorFinite(load.forceN) && vectorFinite(load.momentNmAboutReference) && vectorFinite(load.sourcePositionM))) return invalidCase(request, 'invalid', warnings, ['A source load contains a non-finite force, moment or application position.']);
  const branched = sourceBranches(rawLoads); const portSources = branched.filter((source) => source.branchId === 'port'); const starboardSources = branched.filter((source) => source.branchId === 'starboard');
  const port = mapBranchSources('port', request.structuralModels.port, request.design, portSources, [...request.aerodynamicResult.reference.momentPointM]); const starboard = mapBranchSources('starboard', request.structuralModels.starboard, request.design, starboardSources, [...request.aerodynamicResult.reference.momentPointM]);
  warnings.push(...port.warnings, ...starboard.warnings); const branches = { port: port.branch, starboard: starboard.branch }; const diagnostic = diagnostics(rawLoads, branches, port.unmapped + starboard.unmapped, port.rejected + starboard.rejected, partial, [...request.aerodynamicResult.reference.momentPointM]);
  if (!diagnostic.mappingValid) warnings.push('Structural load-transfer conservation residual exceeds the scale-aware tolerance or includes unmapped/rejected source contributions.');
  const sourceProfileProvenance = new Map<string, StructuralLoadSource['provenance'][number]>(); for (const item of profileProvenance) sourceProfileProvenance.set(provenanceKey(item), item);
  return { modelVersion: 1, loadCaseId: request.loadCaseId, sourceResultId: request.sourceResultId, loadSelection: request.loadSelection, status: diagnostic.mappingValid ? partial ? 'partial' : 'valid' : 'invalid', sourceGeometryRevision: request.aerodynamicResult.designRevision, sourceMeshRevision: request.aerodynamicMesh.designRevision, structuralRevision: request.structuralRevision, airfoilLibraryRevision: request.airfoilLibraryRevision, conditions: structuredClone(request.aerodynamicResult.conditions), referencePointM: [...request.aerodynamicResult.reference.momentPointM], sourceProvenance: { aerodynamicModel: request.aerodynamicResult.formulation, aerodynamicModelVersion: request.aerodynamicResult.modelVersion, profileDragProvenance: [...sourceProfileProvenance.values()] }, branches, diagnostics: diagnostic, warnings, limitations: ['Aerodynamic-only lifting-surface load case; aircraft equilibrium is not assumed.', 'No gravity, self-weight, fuel, propulsion inertia, gust, maneuver scaling, certification factor, beam response, stress or deflection is included.', 'Profile drag, when enabled, remains the M7.6 one-way lifting-surface contribution and is not total-aircraft drag.'], assumptions: ['M7 physical edge force allocation is preserved and selected once per unique physical edge.', 'Loads are transferred to the declared structural reference axis with equivalent nodal couples that preserve the six-component global wrench.', 'Branch root loads at y=0 are split equally between port and starboard structural branches.'] };
}

export function translateStructuralWrench(wrench: StructuralWrenchTotals, fromReferenceM: [number, number, number], toReferenceM: [number, number, number]): StructuralWrenchTotals { return { forceN: [...wrench.forceN], momentNmAboutReference: addVector3(wrench.momentNmAboutReference, crossVector3(subtractVector3(fromReferenceM, toReferenceM), wrench.forceN)) }; }
