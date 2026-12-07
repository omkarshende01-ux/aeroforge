import type { AirfoilLibrary } from '../domain/airfoilData';
import type { AircraftDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel, StructuralStation, StructuralStringer } from '../domain/structures';
import { STRUCTURAL_GEOMETRY_MODEL_VERSION } from '../domain/structures';
import { airfoilPointAtChordFraction } from './airfoilData';
import { calculateClosedCellTorsion, calculateCompositeSectionProperties, type SectionInertia, type SectionPoint, type StructuralPrimitive, type StructuralSectionProperties, type ThinWallSegment } from './structuralSections';
import { materialMap, resolveIsotropicMaterial } from './structuralMaterials';
import type { ResolvedIsotropicMaterial } from './structuralMaterials';
import { validateWingGeometry, wingLocationAtSpan } from './wingGeometry';

export type StructuralModelValidation = { valid: boolean; stale: boolean; errors: string[]; warnings: string[] };
export type StructuralWingBoxMember = {
  id: string;
  kind: 'thin-wall' | 'boom';
  role: 'skin' | 'spar-web' | 'spar-cap' | 'stringer';
  centerM: SectionPoint;
  areaM2: number;
  materialId: string;
  centroidalInertiaM4: SectionInertia;
  startM?: SectionPoint;
  endM?: SectionPoint;
  thicknessM?: number;
};
export type StructuralWingBoxWall = ThinWallSegment;
type StructuralWingBoxPrimitive = Extract<StructuralPrimitive, { kind: 'thin-plate' | 'boom' }>;
export type WingBoxStationProperties = {
  valid: boolean;
  spanPositionM: number;
  structuralWidthM: number;
  structuralDepthM: number;
  enclosedMedianAreaM2: number;
  memberAreasM2: Record<string, number>;
  members?: StructuralWingBoxMember[];
  walls?: StructuralWingBoxWall[];
  section?: StructuralSectionProperties;
  warnings: string[];
  errors: string[];
};
export type WingBoxDistribution = { valid: boolean; stale: boolean; stations: WingBoxStationProperties[]; warnings: string[]; errors: string[] };

const tolerance = 1e-9;
const finite = (value: number): boolean => Number.isFinite(value);
const interpolation = (a: number, b: number, fraction: number): number => a + fraction * (b - a);

function validateStringers(station: StructuralStation, errors: string[]) {
  const ids = new Set<string>();
  station.stringers.forEach((stringer) => {
    if (!stringer.id.trim() || ids.has(stringer.id)) errors.push(`Structural station ${station.id} has duplicate or empty stringer id.`);
    ids.add(stringer.id);
    if (!finite(stringer.chordFraction) || stringer.chordFraction <= station.frontSparChordFraction || stringer.chordFraction >= station.rearSparChordFraction) errors.push(`Stringer ${stringer.id} must lie strictly between the spar chord fractions.`);
    if (!finite(stringer.areaM2) || stringer.areaM2 <= 0) errors.push(`Stringer ${stringer.id} area must be positive and finite.`);
    if (!stringer.materialId.trim()) errors.push(`Stringer ${stringer.id} requires a material reference.`);
  });
}

export function validateStructuralGeometry(model: StructuralGeometryModel, design: AircraftDesign, materials: Map<string, ResolvedIsotropicMaterial>, airfoilLibrary?: AirfoilLibrary): StructuralModelValidation {
  const errors: string[] = []; const warnings: string[] = []; const stale = model.parentGeometryRevision !== design.revision;
  if (model.modelVersion !== STRUCTURAL_GEOMETRY_MODEL_VERSION) errors.push(`Unsupported structural geometry model version ${String(model.modelVersion)}.`);
  if (model.parentSurfaceId !== 'wing') errors.push('Only the authoritative main wing is supported by the initial structural topology.');
  if (model.parentGeometryModelVersion !== design.wing.modelVersion) errors.push('Structural model parent geometry model version is incompatible with the wing.');
  if (model.spanSide !== 'starboard' && model.spanSide !== 'port') errors.push('Structural branch must be starboard or port.');
  if (model.localCoordinateFrame.chordAxis !== 'parent-local-chord' || model.localCoordinateFrame.spanAxis !== 'parent-span' || model.localCoordinateFrame.normalAxis !== 'parent-local-normal') errors.push('Structural local coordinate frame is incompatible with the authoritative wing frame.');
  if (!finite(model.rootSpanPositionM) || !finite(model.tipSpanPositionM) || model.tipSpanPositionM <= model.rootSpanPositionM) errors.push('Structural root and tip positions must be finite and strictly ordered.');
  if (!finite(model.referenceAxis.chordFraction) || model.referenceAxis.chordFraction < 0 || model.referenceAxis.chordFraction > 1) errors.push('Structural reference-axis chord fraction must lie within [0, 1].');
  const wingValidation = validateWingGeometry(design.wing, airfoilLibrary, false);
  if (!wingValidation.valid) errors.push(...wingValidation.errors.map((error) => `Parent wing: ${error}`));
  if (design.wing.symmetry !== 'symmetric') errors.push('The initial wing-box topology requires a symmetric parent wing.');
  if (model.stations.length < 2) errors.push('Structural geometry requires at least root and tip stations.');
  const wingStations = design.wing.stations;
  const wingMax = Math.max(...wingStations.map((station) => Math.abs(station.spanPositionM)));
  if (model.rootSpanPositionM < 0 || model.tipSpanPositionM > wingMax + tolerance) errors.push('Structural branch root/tip distances must lie within the authoritative wing half-span.');
  if (model.stations[0] && Math.abs(model.stations[0].spanPositionM - model.rootSpanPositionM) > tolerance) errors.push('The first structural station must equal the structural root position.');
  if (model.stations.at(-1) && Math.abs(model.stations.at(-1)!.spanPositionM - model.tipSpanPositionM) > tolerance) errors.push('The last structural station must equal the structural tip position.');
  const materialIds = new Set(materials.keys());
  model.stations.forEach((station, index) => {
    if (!station.id.trim()) errors.push(`Structural station ${index} requires a nonempty id.`);
    if (!finite(station.spanPositionM) || (index > 0 && station.spanPositionM <= model.stations[index - 1].spanPositionM)) errors.push('Structural stations must be finite and strictly ordered by span position.');
    if (![station.frontSparChordFraction, station.rearSparChordFraction].every((value) => finite(value) && value >= 0 && value <= 1) || station.frontSparChordFraction >= station.rearSparChordFraction) errors.push(`Structural station ${station.id} has invalid spar ordering or chord fractions.`);
    for (const [label, value] of [['spar web', station.sparWebThicknessM], ['upper skin', station.upperSkinThicknessM], ['lower skin', station.lowerSkinThicknessM], ['upper cap area', station.upperSparCapAreaM2], ['lower cap area', station.lowerSparCapAreaM2]] as const) if (!finite(value) || value <= 0) errors.push(`Structural station ${station.id} ${label} must be positive and finite.`);
    for (const [label, materialId] of Object.entries({ frontSparWeb: station.frontSparWebMaterialId, rearSparWeb: station.rearSparWebMaterialId, upperSkin: station.upperSkinMaterialId, lowerSkin: station.lowerSkinMaterialId, upperCap: station.upperSparCapMaterialId, lowerCap: station.lowerSparCapMaterialId })) if (!materialIds.has(materialId)) errors.push(`Structural station ${station.id} ${label} references unknown material "${materialId}".`);
    station.stringers.forEach((stringer) => { if (!materialIds.has(stringer.materialId)) errors.push(`Structural station ${station.id} stringer ${stringer.id} references unknown material "${stringer.materialId}".`); });
    validateStringers(station, errors);
  });
  if (stale) warnings.push('Structural geometry is stale because its parent wing revision differs from the current design revision.');
  return { valid: errors.length === 0, stale, errors, warnings };
}

function interpolateStringer(a: StructuralStringer, b: StructuralStringer, fraction: number): StructuralStringer {
  return { ...a, chordFraction: interpolation(a.chordFraction, b.chordFraction, fraction), areaM2: interpolation(a.areaM2, b.areaM2, fraction) };
}

function interpolateStation(a: StructuralStation, b: StructuralStation, spanPositionM: number): StructuralStation {
  const fraction = (spanPositionM - a.spanPositionM) / (b.spanPositionM - a.spanPositionM);
  const numeric = (key: 'frontSparChordFraction' | 'rearSparChordFraction' | 'sparWebThicknessM' | 'upperSkinThicknessM' | 'lowerSkinThicknessM' | 'upperSparCapAreaM2' | 'lowerSparCapAreaM2') => interpolation(a[key], b[key], fraction);
  const sameTopology = a.stringers.length === b.stringers.length && a.stringers.every((stringer, index) => stringer.id === b.stringers[index]?.id && stringer.surface === b.stringers[index]?.surface && stringer.materialId === b.stringers[index]?.materialId);
  if (!sameTopology) throw new RangeError(`Structural stations ${a.id} and ${b.id} have incompatible stringer topology or material assignments.`);
  for (const key of ['frontSparWebMaterialId', 'rearSparWebMaterialId', 'upperSkinMaterialId', 'lowerSkinMaterialId', 'upperSparCapMaterialId', 'lowerSparCapMaterialId'] as const) if (a[key] !== b[key]) throw new RangeError(`Structural stations ${a.id} and ${b.id} change material assignment for ${key}; material transitions are unsupported.`);
  return { ...a, spanPositionM, frontSparChordFraction: numeric('frontSparChordFraction'), rearSparChordFraction: numeric('rearSparChordFraction'), sparWebThicknessM: numeric('sparWebThicknessM'), upperSkinThicknessM: numeric('upperSkinThicknessM'), lowerSkinThicknessM: numeric('lowerSkinThicknessM'), upperSparCapAreaM2: numeric('upperSparCapAreaM2'), lowerSparCapAreaM2: numeric('lowerSparCapAreaM2'), stringers: a.stringers.map((stringer, index) => interpolateStringer(stringer, b.stringers[index], fraction)) };
}

function stationAt(model: StructuralGeometryModel, spanPositionM: number): StructuralStation {
  if (spanPositionM < model.stations[0].spanPositionM - tolerance || spanPositionM > model.stations.at(-1)!.spanPositionM + tolerance) throw new RangeError('Requested structural span position lies outside the structural stations.');
  const exact = model.stations.find((station) => Math.abs(station.spanPositionM - spanPositionM) <= tolerance); if (exact) return structuredClone(exact);
  const index = model.stations.findIndex((station) => station.spanPositionM > spanPositionM) - 1; return interpolateStation(model.stations[index], model.stations[index + 1], spanPositionM);
}

export function structuralBranchSign(model: StructuralGeometryModel): 1 | -1 { return model.spanSide === 'port' ? -1 : 1; }
export function parentWingSpanAtStructuralPosition(model: StructuralGeometryModel, spanPositionM: number): number { return structuralBranchSign(model) * spanPositionM; }

function pointAt(model: StructuralGeometryModel, design: AircraftDesign, spanPositionM: number, chordFraction: number, side: 'upper' | 'lower', airfoilLibrary?: AirfoilLibrary): SectionPoint {
  const location = wingLocationAtSpan(design.wing, parentWingSpanAtStructuralPosition(model, spanPositionM)); const normalized = airfoilPointAtChordFraction(location.airfoilId, chordFraction, side, airfoilLibrary);
  return [location.leadingEdgeXM + chordFraction * location.chordM, location.verticalPositionM + normalized[1] * location.chordM];
}

function evaluateInvalid(spanPositionM: number, error: string): WingBoxStationProperties { return { valid: false, spanPositionM, structuralWidthM: 0, structuralDepthM: 0, enclosedMedianAreaM2: 0, memberAreasM2: {}, warnings: [], errors: [error] }; }

function memberRole(id: string): StructuralWingBoxMember['role'] {
  if (id.includes('skin')) return 'skin';
  if (id.includes('web')) return 'spar-web';
  if (id.includes('cap')) return 'spar-cap';
  return 'stringer';
}

function detailedMember(member: StructuralWingBoxPrimitive): StructuralWingBoxMember {
  if (member.kind === 'boom') return { id: member.id, kind: 'boom', role: memberRole(member.id), centerM: member.centerM, areaM2: member.areaM2, materialId: member.materialId, centroidalInertiaM4: { IxxM4: 0, IzzM4: 0, IxzM4: 0 } };
  const lengthM = Math.hypot(member.endM[0] - member.startM[0], member.endM[1] - member.startM[1]);
  const cosine = (member.endM[0] - member.startM[0]) / lengthM;
  const sine = (member.endM[1] - member.startM[1]) / lengthM;
  const aboutUM4 = lengthM * member.thicknessM ** 3 / 12;
  const aboutVM4 = member.thicknessM * lengthM ** 3 / 12;
  return { id: member.id, kind: 'thin-wall', role: memberRole(member.id), centerM: [(member.startM[0] + member.endM[0]) / 2, (member.startM[1] + member.endM[1]) / 2], areaM2: lengthM * member.thicknessM, materialId: member.materialId, centroidalInertiaM4: { IxxM4: aboutVM4 * sine ** 2 + aboutUM4 * cosine ** 2, IzzM4: aboutVM4 * cosine ** 2 + aboutUM4 * sine ** 2, IxzM4: (aboutVM4 - aboutUM4) * sine * cosine }, startM: member.startM, endM: member.endM, thicknessM: member.thicknessM };
}

export function evaluateWingBoxStation(model: StructuralGeometryModel, design: AircraftDesign, materials: readonly IsotropicStructuralMaterial[], spanPositionM: number, airfoilLibrary?: AirfoilLibrary): WingBoxStationProperties {
  const resolved = new Map<string, ResolvedIsotropicMaterial>(); const materialWarnings: string[] = [];
  for (const material of materials) { const result = resolveIsotropicMaterial(material); materialWarnings.push(...result.validation.warnings); if (result.material) resolved.set(material.id, result.material); }
  if (new Set(materials.map((material) => material.id)).size !== materials.length) return evaluateInvalid(spanPositionM, 'Structural material ids must be unique.');
  const validation = validateStructuralGeometry(model, design, resolved, airfoilLibrary); if (!validation.valid) return { ...evaluateInvalid(spanPositionM, validation.errors.join(' ')), warnings: [...validation.warnings, ...materialWarnings] }; if (validation.stale) return { ...evaluateInvalid(spanPositionM, 'Structural geometry is stale relative to the parent wing revision.'), warnings: [...validation.warnings, ...materialWarnings] };
  try {
    const station = stationAt(model, spanPositionM); const frontUpper = pointAt(model, design, spanPositionM, station.frontSparChordFraction, 'upper', airfoilLibrary); const rearUpper = pointAt(model, design, spanPositionM, station.rearSparChordFraction, 'upper', airfoilLibrary); const frontLower = pointAt(model, design, spanPositionM, station.frontSparChordFraction, 'lower', airfoilLibrary); const rearLower = pointAt(model, design, spanPositionM, station.rearSparChordFraction, 'lower', airfoilLibrary);
    const frontTopMedian: SectionPoint = [frontUpper[0], frontUpper[1] - station.upperSkinThicknessM / 2]; const rearTopMedian: SectionPoint = [rearUpper[0], rearUpper[1] - station.upperSkinThicknessM / 2]; const frontBottomMedian: SectionPoint = [frontLower[0], frontLower[1] + station.lowerSkinThicknessM / 2]; const rearBottomMedian: SectionPoint = [rearLower[0], rearLower[1] + station.lowerSkinThicknessM / 2];
    if (frontTopMedian[1] <= frontBottomMedian[1] || rearTopMedian[1] <= rearBottomMedian[1]) return evaluateInvalid(spanPositionM, 'Skin thicknesses consume the available airfoil structural depth.');
    const members: Array<Extract<StructuralPrimitive, { kind: 'thin-plate' | 'boom' }>> = [
      { kind: 'thin-plate', id: 'upper-skin', startM: frontTopMedian, endM: rearTopMedian, thicknessM: station.upperSkinThicknessM, materialId: station.upperSkinMaterialId },
      { kind: 'thin-plate', id: 'lower-skin', startM: rearBottomMedian, endM: frontBottomMedian, thicknessM: station.lowerSkinThicknessM, materialId: station.lowerSkinMaterialId },
      { kind: 'thin-plate', id: 'front-spar-web', startM: frontBottomMedian, endM: frontTopMedian, thicknessM: station.sparWebThicknessM, materialId: station.frontSparWebMaterialId },
      { kind: 'thin-plate', id: 'rear-spar-web', startM: rearTopMedian, endM: rearBottomMedian, thicknessM: station.sparWebThicknessM, materialId: station.rearSparWebMaterialId },
      { kind: 'boom', id: 'upper-front-spar-cap', centerM: frontTopMedian, areaM2: station.upperSparCapAreaM2, materialId: station.upperSparCapMaterialId },
      { kind: 'boom', id: 'lower-front-spar-cap', centerM: frontBottomMedian, areaM2: station.lowerSparCapAreaM2, materialId: station.lowerSparCapMaterialId },
      { kind: 'boom', id: 'upper-rear-spar-cap', centerM: rearTopMedian, areaM2: station.upperSparCapAreaM2, materialId: station.upperSparCapMaterialId },
      { kind: 'boom', id: 'lower-rear-spar-cap', centerM: rearBottomMedian, areaM2: station.lowerSparCapAreaM2, materialId: station.lowerSparCapMaterialId },
    ];
    const memberAreasM2: Record<string, number> = {};
    for (const member of members) memberAreasM2[member.id] = member.kind === 'thin-plate' ? Math.hypot(member.endM[0] - member.startM[0], member.endM[1] - member.startM[1]) * member.thicknessM : member.kind === 'boom' ? member.areaM2 : 0;
    for (const stringer of station.stringers) {
      const point = pointAt(model, design, spanPositionM, stringer.chordFraction, stringer.surface, airfoilLibrary); const skinThickness = stringer.surface === 'upper' ? station.upperSkinThicknessM : station.lowerSkinThicknessM; const median: SectionPoint = [point[0], point[1] + (stringer.surface === 'upper' ? -skinThickness / 2 : skinThickness / 2)];
      const member = { kind: 'boom' as const, id: `stringer-${stringer.id}`, centerM: median, areaM2: stringer.areaM2, materialId: stringer.materialId }; members.push(member); memberAreasM2[member.id] = member.areaM2;
    }
    const walls: ThinWallSegment[] = [
      { id: 'upper-skin', startM: frontTopMedian, endM: rearTopMedian, thicknessM: station.upperSkinThicknessM, materialId: station.upperSkinMaterialId },
      { id: 'rear-spar-web', startM: rearTopMedian, endM: rearBottomMedian, thicknessM: station.sparWebThicknessM, materialId: station.rearSparWebMaterialId },
      { id: 'lower-skin', startM: rearBottomMedian, endM: frontBottomMedian, thicknessM: station.lowerSkinThicknessM, materialId: station.lowerSkinMaterialId },
      { id: 'front-spar-web', startM: frontBottomMedian, endM: frontTopMedian, thicknessM: station.sparWebThicknessM, materialId: station.frontSparWebMaterialId },
    ];
    const torsion = calculateClosedCellTorsion(walls, resolved); const section = calculateCompositeSectionProperties(members, resolved, { closedCellTorsion: torsion });
    const structuralWidthM = rearTopMedian[0] - frontTopMedian[0]; const structuralDepthM = Math.max(frontUpper[1], rearUpper[1]) - Math.min(frontLower[1], rearLower[1]);
    const warnings = [...validation.warnings, ...materialWarnings, ...section.warnings]; const errors = [...section.errors];
    return { valid: section.valid && torsion.valid && structuralWidthM > 0 && structuralDepthM > 0, spanPositionM, structuralWidthM, structuralDepthM, enclosedMedianAreaM2: torsion.enclosedMedianAreaM2, memberAreasM2, members: members.map(detailedMember), walls, section, warnings, errors: [...errors, ...torsion.errors] };
  } catch (error) { return evaluateInvalid(spanPositionM, error instanceof Error ? error.message : 'Structural section evaluation failed.'); }
}

export function generateWingBoxDistribution(model: StructuralGeometryModel, design: AircraftDesign, materials: readonly IsotropicStructuralMaterial[], requestedSpanPositionsM?: readonly number[], airfoilLibrary?: AirfoilLibrary): WingBoxDistribution {
  let resolved: Map<string, ResolvedIsotropicMaterial>;
  try { resolved = materialMap(materials); } catch (error) { return { valid: false, stale: false, stations: [], warnings: [], errors: [error instanceof Error ? error.message : 'Structural material map is invalid.'] }; }
  const validation = validateStructuralGeometry(model, design, resolved, airfoilLibrary); if (!validation.valid || validation.stale) return { valid: false, stale: validation.stale, stations: [], warnings: validation.warnings, errors: validation.errors.length ? validation.errors : ['Structural geometry is stale relative to the parent wing revision.'] };
  const positions = requestedSpanPositionsM ? [...requestedSpanPositionsM] : model.stations.map((station) => station.spanPositionM); if (!positions.length || positions.some((position) => !finite(position) || position < model.rootSpanPositionM - tolerance || position > model.tipSpanPositionM + tolerance) || positions.some((position, index) => index > 0 && position <= positions[index - 1])) return { valid: false, stale: false, stations: [], warnings: validation.warnings, errors: ['Requested structural positions must be finite, ordered, and within the structural root/tip interval.'] };
  const stations = positions.map((position) => evaluateWingBoxStation(model, design, materials, position, airfoilLibrary)); return { valid: stations.every((station) => station.valid), stale: false, stations, warnings: [...validation.warnings, ...stations.flatMap((station) => station.warnings)], errors: stations.flatMap((station) => station.errors) };
}
