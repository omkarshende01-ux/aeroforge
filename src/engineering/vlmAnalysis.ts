import type { AerodynamicMesh, AnalysisSurfaceId } from '../domain/analysisGeometry';
import type { AircraftDesign } from '../domain/types';
import { VLM_ANALYSIS_MODEL_VERSION, type VlmBoundLoad, type VlmForce, type VlmOperatingConditions, type VlmReference, type VlmResult, type VlmStripLoad } from '../domain/vlmAnalysis';
import { VORTEX_ELEMENT_MODEL_VERSION, type VortexVector3 } from '../domain/vortexElements';
import { assembleInfluenceSystem, latticeEdgeStrengths } from './vortexLattice';
import { finiteVortexSegmentInducedVelocity, semiInfiniteVortexFilamentInducedVelocity } from './vortexElements';
import { solveLinearSystem } from './linearSystem';
import { addVector3, crossVector3, dotVector3, isFiniteVector3, magnitudeVector3, normalizeVector3, scaleVector3, subtractVector3 } from './vector3';
import type { SectionalPolarCouplingOptions } from './sectionalPolarCoupling';
import { integrateSectionalProfileDrag } from './sectionalPolarCoupling';
import type { AirfoilLibrary } from '../domain/airfoilData';

const ZERO: VortexVector3 = [0, 0, 0];
const limitations = [
  'Steady, incompressible, inviscid, attached flow; no profile drag, stall, compressibility or body interference.',
  'Wake rays remain parallel to aircraft +x, not the freestream; elevated incidence or sideslip can degrade the approximation.',
  'Induced drag is a near-field surface-edge Kutta-Joukowski estimate, not a Trefftz-plane calculation or a validated total drag.',
  'Pointwise midpoint force recovery and ideal zero-core filaments are mesh-sensitive; aerodynamic convergence and published-case validation remain pending.',
  'The LU pivot ratio is a conditioning proxy, not a condition-number estimate; a small residual does not establish solution accuracy.',
];

export type WindAxes = { drag: VortexVector3; side: VortexVector3; lift: VortexVector3 };
export function windAxes(velocity: VortexVector3): WindAxes | undefined {
  if (!isFiniteVector3(velocity)) return undefined;
  const drag = normalizeVector3(velocity); const lift = normalizeVector3([-velocity[2], 0, velocity[0]]);
  if (!drag || !lift) return undefined;
  const side = normalizeVector3(crossVector3(lift, drag));
  return side ? { drag, side, lift } : undefined;
}

export function projectAerodynamicForce(forceN: VortexVector3, momentNm: VortexVector3, axes: WindAxes): VlmForce {
  return { forceN, momentNm, liftN: dotVector3(forceN, axes.lift), sideForceN: dotVector3(forceN, axes.side), inducedDragN: dotVector3(forceN, axes.drag) };
}

/** Force on a directed physical bound filament, evaluated with its own singular velocity excluded. */
export function kuttaJoukowskiForce(densityKgM3: number, circulationM2PerS: number, velocityMps: VortexVector3, edgeVectorM: VortexVector3): VortexVector3 {
  return scaleVector3(crossVector3(velocityMps, edgeVectorM), densityKgM3 * circulationM2PerS);
}

export function momentAboutReference(forceN: VortexVector3, positionM: VortexVector3, referenceM: VortexVector3): VortexVector3 {
  return crossVector3(subtractVector3(positionM, referenceM), forceN);
}

export function isNonphysicalInducedDrag(inducedDragN: number, dynamicPressureAreaN: number): boolean {
  return inducedDragN < -1e-10 * Math.max(dynamicPressureAreaN, 1);
}

export function isVlmResultStale(result: VlmResult, design: AircraftDesign, mesh?: AerodynamicMesh, library?: AirfoilLibrary): boolean {
  if (result.designSchemaVersion !== design.schemaVersion || result.designRevision !== design.revision) return true;
  if (!mesh) return false;
  const a = mesh.configuration; const b = result.meshConfiguration;
  const profileStale = Boolean(result.profileDrag && library && result.profileDrag.airfoilLibraryRevision !== library.revision);
  return profileStale || mesh.modelVersion !== result.meshModelVersion || mesh.designSchemaVersion !== result.designSchemaVersion
    || mesh.designRevision !== result.designRevision || !mesh.validation.valid
    || a.modelVersion !== b.modelVersion || a.chordwisePanels !== b.chordwisePanels
    || a.spanwisePanelsPerSection !== b.spanwisePanelsPerSection || a.chordwiseSpacing !== b.chordwiseSpacing
    || a.spanwiseSpacing !== b.spanwiseSpacing || a.maximumPanelAspectRatio !== b.maximumPanelAspectRatio
    || a.surfaceIds.length !== b.surfaceIds.length || a.surfaceIds.some((id, index) => id !== b.surfaceIds[index])
    || mesh.panels.length !== result.panelIds.length
    || mesh.panels.some((panel) => !result.panelIds.includes(panel.id));
}

export function analyzeVlm(mesh: AerodynamicMesh, design: AircraftDesign, conditions: VlmOperatingConditions, reference: VlmReference, sectionalPolar?: SectionalPolarCouplingOptions, airfoilLibrary?: AirfoilLibrary): VlmResult {
  const started = performance.now(); const timingMs = { assembly: 0, factorization: 0, solution: 0, forceRecovery: 0, total: 0 };
  const result: VlmResult = { modelVersion: VLM_ANALYSIS_MODEL_VERSION, formulation: 'fixed-x-ring-near-field-kutta-joukowski', status: 'invalid', designSchemaVersion: 3, designRevision: mesh.designRevision, meshModelVersion: 1, meshConfiguration: structuredClone(mesh.configuration), conditions: structuredClone(conditions), reference: structuredClone(reference), panelIds: [], timingMs, warnings: [], limitations: [...limitations] };
  const finish = (status: VlmResult['status'], message?: string): VlmResult => { result.status = status; if (message) result.warnings.push(message); timingMs.total = performance.now() - started; return result; };
  if (!Number.isFinite(conditions.densityKgM3) || conditions.densityKgM3 <= 0 || !isFiniteVector3(conditions.freestreamVelocityMps) || !windAxes(conditions.freestreamVelocityMps)) return finish('invalid', 'Density must be positive and finite; freestream must be finite, nonzero, and have a nonzero x-z component.');
  if (![reference.areaM2, reference.spanM, reference.meanChordM].every((v) => Number.isFinite(v) && v > 0) || !isFiniteVector3(reference.momentPointM)) return finish('invalid', 'Reference area, span, and chord must be positive finite SI values and moment reference must be finite.');
  const speed = magnitudeVector3(conditions.freestreamVelocityMps); const dynamicPressure = 0.5 * conditions.densityKgM3 * speed * speed;
  if (!Number.isFinite(dynamicPressure) || dynamicPressure <= 0) return finish('invalid', 'Dynamic pressure is outside the finite positive numerical range.');
  result.dynamicPressurePa = dynamicPressure;
  const axes = windAxes(conditions.freestreamVelocityMps)!;
  const alpha = Math.atan2(conditions.freestreamVelocityMps[2], conditions.freestreamVelocityMps[0]); const beta = Math.asin(-conditions.freestreamVelocityMps[1] / speed);
  if (conditions.freestreamVelocityMps[0] <= 0) return finish('invalid', 'The fixed +x wake requires positive downstream freestream x velocity.');
  if (Math.abs(alpha) > 10 * Math.PI / 180 || Math.abs(beta) > 10 * Math.PI / 180) result.warnings.push('Angle of attack or sideslip exceeds 10 degrees; the fixed aircraft-axis wake and attached-flow assumption may be inaccurate.');
  const assemblyStart = performance.now(); const system = assembleInfluenceSystem(mesh, design, conditions.freestreamVelocityMps); timingMs.assembly = performance.now() - assemblyStart;
  result.panelIds = system.columnPanelIds;
  result.warnings.push(...system.validation.warnings.map((w) => `${w.code}: ${w.message}`));
  if (!system.validation.valid || !system.coefficientsPerM || !system.boundaryVelocityMps) return finish('invalid', system.validation.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
  result.matrixPerM = system.coefficientsPerM; result.boundaryMps = system.boundaryVelocityMps;
  const solved = solveLinearSystem(system.coefficientsPerM, system.boundaryVelocityMps);
  result.warnings.push(...solved.messages);
  if (!solved.solution || !solved.diagnostics) return finish(solved.status === 'invalid' ? 'invalid' : 'failed');
  result.panelCirculationM2PerS = solved.solution; result.solverDiagnostics = solved.diagnostics;
  timingMs.factorization = solved.diagnostics.factorizationMs; timingMs.solution = solved.diagnostics.solutionMs;
  const circulation: Record<string, number> = Object.fromEntries(result.panelIds.map((id, index) => [id, solved.solution![index]]));
  const reconstructed = latticeEdgeStrengths(system.topology, circulation);
  if (!reconstructed.strengths) return finish('failed', reconstructed.errors.map((e) => e.message).join('; '));
  result.edgeCirculationM2PerS = reconstructed.strengths;
  const recoveryStart = performance.now(); const loads: VlmBoundLoad[] = [];
  for (const edge of system.topology.edges) {
    if (edge.kind === 'wake' || !edge.endM) continue;
    const strength = reconstructed.strengths[edge.id];
    const owner = edge.uses.find((use) => use.sign === 1) ?? edge.uses[0];
    if (!owner) return finish('failed', `Missing owner for surface edge ${edge.id}.`);
    const positionM = scaleVector3(addVector3(edge.startM, edge.endM), 0.5); const edgeVectorM = subtractVector3(edge.endM, edge.startM);
    let localVelocityMps: VortexVector3 = conditions.freestreamVelocityMps;
    // A zero physical bound strength contributes no force; no singular self-velocity is requested.
    if (strength !== 0) for (const source of system.topology.edges) {
      if (source.id === edge.id) continue;
      const sourceStrength = reconstructed.strengths[source.id]; if (sourceStrength === 0) continue;
      const base = { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, circulationM2PerS: sourceStrength };
      const induced = source.kind === 'wake'
        ? semiInfiniteVortexFilamentInducedVelocity({ ...base, kind: 'semi-infinite-filament', originM: source.startM, direction: [1, 0, 0] }, positionM)
        : finiteVortexSegmentInducedVelocity({ ...base, kind: 'finite-segment', startM: source.startM, endM: source.endM! }, positionM);
      if (induced.validity.status !== 'valid' || !induced.inducedVelocityMps) return finish('failed', `Force recovery at ${edge.id}, source ${source.id}: ${induced.validity.status}; ${induced.validity.limitations.at(-1)}`);
      localVelocityMps = addVector3(localVelocityMps, induced.inducedVelocityMps);
      for (const warning of induced.validity.warnings) if (!result.warnings.some((w) => w.startsWith(`Force recovery ${warning.code}:`))) result.warnings.push(`Force recovery ${warning.code}: target ${edge.id}, source ${source.id}: ${warning.message}`);
    }
    const forceN = kuttaJoukowskiForce(conditions.densityKgM3, strength, localVelocityMps, edgeVectorM);
    const momentNm = momentAboutReference(forceN, positionM, reference.momentPointM);
    if (!isFiniteVector3(forceN) || !isFiniteVector3(momentNm) || !isFiniteVector3(localVelocityMps)) return finish('failed', `Non-finite force recovery at ${edge.id}.`);
    loads.push({ ...projectAerodynamicForce(forceN, momentNm, axes), edgeId: edge.id, kind: edge.kind, panelId: owner.panelId, surfaceId: edge.surfaceId, positionM, edgeVectorM, circulationM2PerS: strength, localVelocityMps, allocationFraction: 1 });
  }
  const sumLoads = (items: readonly VlmForce[]): VlmForce => projectAerodynamicForce(items.reduce((sum, x) => addVector3(sum, x.forceN), ZERO), items.reduce((sum, x) => addVector3(sum, x.momentNm), ZERO), axes);
  const strips: VlmStripLoad[] = [];
  for (const strip of system.topology.strips) {
    const boundLoads = loads.filter((load) => load.kind === 'bound' && strip.panelIds.includes(load.panelId));
    const connectorLoads: VlmBoundLoad[] = [];
    for (const load of loads.filter((item) => item.kind === 'connector')) {
      const edge = system.topology.edges.find((item) => item.id === load.edgeId)!;
      const ownerStrips = system.topology.strips.filter((candidate) => edge.uses.some((use) => candidate.panelIds.includes(use.panelId)));
      if (!ownerStrips.some((candidate) => candidate.id === strip.id)) continue;
      const fraction = 1 / ownerStrips.length;
      connectorLoads.push({ ...load, ...projectAerodynamicForce(scaleVector3(load.forceN, fraction), scaleVector3(load.momentNm, fraction), axes), allocationFraction: fraction });
    }
    const first = boundLoads[0];
    if (!first) return finish('failed', `No bound segments found for ${strip.id}.`);
    const spanAxis = strip.surfaceId === 'vertical-tail' ? 2 : 1;
    const spanStartM = first.positionM[spanAxis] - first.edgeVectorM[spanAxis] / 2; const spanEndM = first.positionM[spanAxis] + first.edgeVectorM[spanAxis] / 2; const spanWidthM = spanEndM - spanStartM;
    if (!Number.isFinite(spanWidthM) || spanWidthM <= 0) return finish('failed', `Invalid projected strip width for ${strip.id}.`);
    const combined = sumLoads([...boundLoads, ...connectorLoads]);
    strips.push({ ...combined, stripId: strip.id, surfaceId: strip.surfaceId, spanIndex: strip.spanIndex, spanStartM, spanEndM, spanWidthM, circulationM2PerS: circulation[strip.trailingPanelId], liftPerSpanNPerM: combined.liftN / spanWidthM, boundLoads, connectorLoads });
  }
  const components: VlmResult['components'] = {};
  for (const id of ['wing', 'horizontal-tail', 'vertical-tail'] as AnalysisSurfaceId[]) { const selected = strips.filter((strip) => strip.surfaceId === id); if (selected.length) components[id] = sumLoads(selected); }
  const total = sumLoads(strips); const qS = dynamicPressure * reference.areaM2;
  const coefficients = { CL: total.liftN / qS, CDi: total.inducedDragN / qS, CY: total.sideForceN / qS, Cl: total.momentNm[0] / (qS * reference.spanM), Cm: total.momentNm[1] / (qS * reference.meanChordM), Cn: total.momentNm[2] / (qS * reference.spanM) };
  if (!Object.values(coefficients).every(Number.isFinite)) return finish('failed', 'Aerodynamic coefficient calculation overflowed.');
  result.strips = strips; result.components = components; result.total = total; result.coefficients = coefficients;
  if (sectionalPolar?.enabled) {
    const profileDrag = integrateSectionalProfileDrag(mesh, design, airfoilLibrary ?? { modelVersion: 1, revision: 0, geometries: [], polarDatasets: [] }, result, sectionalPolar);
    result.profileDrag = profileDrag;
    result.coefficients = { ...coefficients, CDp: profileDrag.profileDragCoefficient, CD: coefficients.CDi + profileDrag.profileDragCoefficient };
    if (profileDrag.coverage !== 'complete') result.warnings.push(`Sectional profile-drag coverage is ${profileDrag.coverage}; unsupported strips contribute no fabricated zero drag.`);
    result.warnings.push(...profileDrag.warnings);
    result.limitations.push(...profileDrag.limitations);
  }
  timingMs.forceRecovery = performance.now() - recoveryStart;
  if (isNonphysicalInducedDrag(total.inducedDragN, qS)) result.warnings.push(`Nonphysical negative net near-field induced drag (${total.inducedDragN} N); no clamping was applied.`);
  return finish(result.warnings.length || solved.status === 'warning' ? 'warning' : 'success');
}
