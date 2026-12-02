import { ANALYSIS_GEOMETRY_MODEL_VERSION, type AerodynamicMesh, type AerodynamicPanel, type AnalysisSurfaceId } from '../domain/analysisGeometry';
import type { AircraftDesign } from '../domain/types';
import { MAX_INFLUENCE_PANELS, VORTEX_LATTICE_MODEL_VERSION, type EdgeUse, type InfluenceSystem, type LatticeEdge, type LatticeIssue, type LatticePanel, type LatticeStrip, type LatticeValidation, type VortexLattice } from '../domain/vortexLattice';
import { VORTEX_ELEMENT_MODEL_VERSION, type VortexVector3 } from '../domain/vortexElements';
import { finiteVortexSegmentInducedVelocity, semiInfiniteVortexFilamentInducedVelocity } from './vortexElements';
import { addVector3, crossVector3, dotVector3, isFiniteVector3, magnitudeVector3, subtractVector3 } from './vector3';

const WAKE_DIRECTION = [1, 0, 0] as const;
const SURFACES: AnalysisSurfaceId[] = ['wing', 'horizontal-tail', 'vertical-tail'];
const close = (a: VortexVector3, b: VortexVector3, scale: number) => magnitudeVector3(subtractVector3(a, b)) <= 1e-9 * scale;
const vectorKey = (v: VortexVector3) => v.map((x) => x === 0 ? '0' : x.toPrecision(15)).join(',');
const validation = (errors: LatticeIssue[], warnings: LatticeIssue[]): LatticeValidation => ({ valid: errors.length === 0, errors, warnings });

/** Positive-area overlap of two convex panel projections in the surface reference plane. */
function panelsOverlap(a: AerodynamicPanel, b: AerodynamicPanel): boolean {
  const axes = a.parentSurfaceId === 'vertical-tail' ? [0, 2] : [0, 1];
  const polygon = (p: AerodynamicPanel) => [p.corners.leadingSpanStart, p.corners.trailingSpanStart, p.corners.trailingSpanEnd, p.corners.leadingSpanEnd].map((v) => [v[axes[0]], v[axes[1]]]);
  const p = polygon(a); const q = polygon(b);
  for (const poly of [p, q]) for (let i = 0; i < 4; i++) {
    const dx = poly[(i + 1) % 4][0] - poly[i][0]; const dy = poly[(i + 1) % 4][1] - poly[i][1]; const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length === 0) return true;
    const nx = -dy / length; const ny = dx / length;
    const ap = p.map((v) => v[0] * nx + v[1] * ny); const bp = q.map((v) => v[0] * nx + v[1] * ny);
    const amin = Math.min(...ap); const amax = Math.max(...ap); const bmin = Math.min(...bp); const bmax = Math.max(...bp);
    const tolerance = 1e-10 * Math.max(amax - amin, bmax - bmin);
    if (Math.min(amax, bmax) - Math.max(amin, bmin) <= tolerance) return false;
  }
  return true;
}

/** Builds a lattice only for a current, neutral, validated conventional mesh. */
export function buildVortexLattice(mesh: AerodynamicMesh, design: AircraftDesign): VortexLattice {
  const errors: LatticeIssue[] = []; const warnings: LatticeIssue[] = [];
  const issue = (code: string, message: string, panelId?: string) => errors.push({ code, message, panelId });
  const result: VortexLattice = { modelVersion: VORTEX_LATTICE_MODEL_VERSION, meshModelVersion: ANALYSIS_GEOMETRY_MODEL_VERSION, designSchemaVersion: 3, designRevision: mesh.designRevision, meshConfiguration: structuredClone(mesh.configuration), wake: { model: 'fixed-aircraft-x', direction: WAKE_DIRECTION }, panels: [], strips: [], edges: [], validation: validation(errors, warnings) };
  if (mesh.modelVersion !== ANALYSIS_GEOMETRY_MODEL_VERSION || mesh.designSchemaVersion !== 3 || design.schemaVersion !== 3 || mesh.geometryState !== 'neutral') issue('unsupported-mesh', 'Only analysis geometry model 1, schema 3, and neutral geometry are supported.');
  if (mesh.designRevision !== design.revision) issue('stale-mesh', 'The computational mesh does not match the current design revision.');
  if (!mesh.validation.valid || mesh.validation.errors.length) issue('invalid-mesh', 'The computational mesh has validation errors.');
  if (mesh.panels.length === 0) issue('empty-mesh', 'At least one panel is required.');
  if (mesh.panels.length > MAX_INFLUENCE_PANELS) issue('matrix-size-limit', `The dense matrix is limited to ${MAX_INFLUENCE_PANELS} panels.`);
  else if (mesh.panels.length > 512) warnings.push({ code: 'dense-matrix-cost', message: `A ${mesh.panels.length}-panel dense system requires ${mesh.panels.length ** 2 * 8} matrix bytes and quadratic work.` });
  for (const warning of mesh.validation.warnings) warnings.push({ code: `mesh-${warning.code}`, message: warning.message, panelId: warning.panelId });
  if (mesh.validation.warnings.some((w) => w.code === 'unsupported-configuration')) issue('unsupported-configuration', 'Mesh warnings indicate an unsupported configuration, including non-neutral controls.');
  for (const control of design.controlSurfaces.surfaces) if (control.enabled && mesh.configuration.surfaceIds.includes(control.parentSurface) && (!Number.isFinite(control.currentDeflectionDeg) || Math.abs(control.currentDeflectionDeg) > 1e-9)) issue('deflected-control', 'Control deflections must be finite and neutral.');
  if (new Set(mesh.surfaces.map((s) => s.id)).size !== mesh.surfaces.length || mesh.surfaces.some((s) => !SURFACES.includes(s.id) || s.geometryState !== 'neutral')) issue('invalid-surfaces', 'Surface identifiers must be unique, conventional, and neutral.');
  if (new Set(mesh.configuration.surfaceIds).size !== mesh.configuration.surfaceIds.length || mesh.configuration.surfaceIds.length !== mesh.surfaces.length || mesh.configuration.surfaceIds.some((id) => !mesh.surfaces.some((s) => s.id === id))) issue('invalid-surfaces', 'Mesh configuration and surface identifiers must agree.');
  if (errors.length) { result.validation = validation(errors, warnings); return result; }
  const ids = new Set<string>(); const signatures = new Set<string>();
  for (const p of mesh.panels) {
    if (ids.has(p.id)) issue('duplicate-panel-id', 'Panel identifiers must be unique.', p.id); ids.add(p.id);
    if (!SURFACES.includes(p.parentSurfaceId) || !mesh.surfaces.some((s) => s.id === p.parentSurfaceId)) issue('invalid-parent', 'Panel parent surface is not present.', p.id);
    const points = [...Object.values(p.corners), p.boundVortexStartM, p.boundVortexEndM, p.collocationPointM, p.unitNormal, p.localChordDirection, p.localSpanDirection];
    if (!points.every(isFiniteVector3)) { issue('non-finite-geometry', 'Panel coordinates and vectors must be finite.', p.id); continue; }
    const corner = p.corners;
    const cross1 = crossVector3(subtractVector3(corner.trailingSpanStart, corner.leadingSpanStart), subtractVector3(corner.leadingSpanEnd, corner.leadingSpanStart));
    const cross2 = crossVector3(subtractVector3(corner.trailingSpanEnd, corner.trailingSpanStart), subtractVector3(corner.leadingSpanEnd, corner.trailingSpanStart));
    if (!Number.isFinite(p.areaM2) || p.areaM2 <= 0 || magnitudeVector3(cross1) === 0 || magnitudeVector3(cross2) === 0 || magnitudeVector3(subtractVector3(p.boundVortexEndM, p.boundVortexStartM)) === 0) issue('degenerate-panel', 'Panel and bound segment must have positive geometry.', p.id);
    if (Math.abs(magnitudeVector3(p.unitNormal) - 1) > 1e-8) issue('invalid-normal', 'Panel normal must be a finite unit vector.', p.id);
    const expectedAxis: VortexVector3 = p.parentSurfaceId === 'vertical-tail' ? [0, 1, 0] : [0, 0, 1];
    const spanAxis: VortexVector3 = p.parentSurfaceId === 'vertical-tail' ? [0, 0, 1] : [0, 1, 0];
    if (dotVector3(p.unitNormal, expectedAxis) <= 0 || dotVector3(subtractVector3(p.boundVortexEndM, p.boundVortexStartM), spanAxis) <= 0) issue('invalid-orientation', 'Panel normal or bound orientation violates the conventional geometry contract.', p.id);
    const signature = Object.values(corner).map(vectorKey).sort().join('|');
    if (signatures.has(signature)) issue('overlapping-panel', 'Duplicate panel geometry is not supported.', p.id); signatures.add(signature);
  }
  if (!errors.length) for (let i = 0; i < mesh.panels.length; i++) for (let j = i + 1; j < mesh.panels.length; j++) {
    const a = mesh.panels[i]; const b = mesh.panels[j];
    if (a.parentSurfaceId === b.parentSurfaceId && panelsOverlap(a, b)) { errors.push({ code: 'overlapping-panel', message: 'Panels overlap in their conventional surface reference projection.', panelId: a.id, otherPanelId: b.id }); }
  }
  if (errors.length) { result.validation = validation(errors, warnings); return result; }

  const panelByGrid = new Map<string, AerodynamicPanel>();
  const key = (surface: AnalysisSurfaceId, span: number, chord: number) => `${surface}:${span}:${chord}`;
  for (const p of mesh.panels) {
    const k = key(p.parentSurfaceId, p.spanIndex, p.chordIndex);
    if (!Number.isInteger(p.spanIndex) || !Number.isInteger(p.chordIndex) || p.spanIndex < 0 || p.chordIndex < 0 || panelByGrid.has(k)) issue('invalid-connectivity', 'Panel indices must be unique nonnegative integers.', p.id);
    panelByGrid.set(k, p);
  }
  if (errors.length) { result.validation = validation(errors, warnings); return result; }
  const edgeMap = new Map<string, LatticeEdge>();
  const addEdge = (id: string, surfaceId: AnalysisSurfaceId, kind: LatticeEdge['kind'], startM: VortexVector3, endM: VortexVector3 | undefined, panelId: string, sign: 1 | -1, scale: number): void => {
    let edge = edgeMap.get(id);
    if (!edge) { edge = { id, surfaceId, kind, startM, endM, direction: kind === 'wake' ? WAKE_DIRECTION : undefined, uses: [] }; edgeMap.set(id, edge); }
    else if (!close(edge.startM, startM, scale) || (endM && (!edge.endM || !close(edge.endM, endM, scale)))) issue('invalid-connectivity', 'Shared vortex nodes do not coincide.', panelId);
    edge.uses.push({ panelId, sign });
  };
  const sorted = [...mesh.panels].sort((a, b) => SURFACES.indexOf(a.parentSurfaceId) - SURFACES.indexOf(b.parentSurfaceId) || a.spanIndex - b.spanIndex || a.chordIndex - b.chordIndex);
  for (const surface of [...mesh.surfaces].sort((a, b) => SURFACES.indexOf(a.id) - SURFACES.indexOf(b.id))) {
    const surfacePanels = sorted.filter((p) => p.parentSurfaceId === surface.id);
    const spanCount = surface.spanBreakCoordinatesM.length - 1; const chordCount = surface.chordBreakFractions.length - 1;
    if (spanCount < 1 || chordCount < 1 || surfacePanels.length !== spanCount * chordCount || surface.panelIds.length !== surfacePanels.length || new Set(surface.panelIds).size !== surface.panelIds.length || surface.panelIds.some((id) => !surfacePanels.some((p) => p.id === id))) { issue('invalid-connectivity', `Surface ${surface.id} does not describe a complete rectangular panel grid.`); continue; }
    for (let s = 0; s < spanCount; s++) {
      const stripPanels: string[] = [];
      for (let c = 0; c < chordCount; c++) {
        const p = panelByGrid.get(key(surface.id, s, c));
        if (!p) { issue('invalid-connectivity', `Missing grid panel ${surface.id}:${s}:${c}.`); continue; }
        const next = panelByGrid.get(key(surface.id, s, c + 1));
        const spanNext = panelByGrid.get(key(surface.id, s + 1, c));
        if (p.trailingEdge !== (c === chordCount - 1)) issue('invalid-trailing-edge', 'Exactly the final chordwise row must be marked trailing edge.', p.id);
        const length = Math.max(magnitudeVector3(subtractVector3(p.boundVortexEndM, p.boundVortexStartM)), magnitudeVector3(subtractVector3(p.corners.trailingSpanStart, p.corners.leadingSpanStart)));
        if (next && (!close(p.corners.trailingSpanStart, next.corners.leadingSpanStart, length) || !close(p.corners.trailingSpanEnd, next.corners.leadingSpanEnd, length))) issue('invalid-connectivity', 'Adjacent chordwise panel corners do not coincide.', p.id);
        if (spanNext && (!close(p.corners.leadingSpanEnd, spanNext.corners.leadingSpanStart, length) || !close(p.corners.trailingSpanEnd, spanNext.corners.trailingSpanStart, length))) issue('invalid-connectivity', 'Adjacent spanwise panel corners do not coincide.', p.id);
        const a = p.boundVortexStartM; const b = p.boundVortexEndM;
        const rearA = next ? next.boundVortexStartM : p.corners.trailingSpanStart;
        const rearB = next ? next.boundVortexEndM : p.corners.trailingSpanEnd;
        const prefix = surface.id;
        const uses: LatticePanel['edgeUses'] = [
          { edgeId: `${prefix}:bound:${s}:${c}`, sign: 1 },
          { edgeId: `${prefix}:connector:${s + 1}:${c}`, sign: 1 },
          { edgeId: `${prefix}:connector:${s}:${c}`, sign: -1 },
        ];
        addEdge(uses[0].edgeId, surface.id, 'bound', a, b, p.id, 1, length);
        addEdge(uses[1].edgeId, surface.id, 'connector', b, rearB, p.id, 1, length);
        addEdge(uses[2].edgeId, surface.id, 'connector', a, rearA, p.id, -1, length);
        if (next) {
          const id = `${prefix}:bound:${s}:${c + 1}`; uses.push({ edgeId: id, sign: -1 });
          addEdge(id, surface.id, 'bound', rearA, rearB, p.id, -1, length);
        } else {
          const endId = `${prefix}:wake:${s + 1}`; const startId = `${prefix}:wake:${s}`;
          uses.push({ edgeId: endId, sign: 1 }, { edgeId: startId, sign: -1 });
          addEdge(endId, surface.id, 'wake', rearB, undefined, p.id, 1, length);
          addEdge(startId, surface.id, 'wake', rearA, undefined, p.id, -1, length);
        }
        const neighbor = (span: number, chord: number) => panelByGrid.get(key(surface.id, span, chord))?.id;
        result.panels.push({ panelId: p.id, surfaceId: surface.id, spanIndex: s, chordIndex: c, collocationPointM: p.collocationPointM, unitNormal: p.unitNormal, trailingEdge: p.trailingEdge, edgeUses: uses, neighbors: { chordBefore: neighbor(s, c - 1), chordAfter: neighbor(s, c + 1), spanBefore: neighbor(s - 1, c), spanAfter: neighbor(s + 1, c) } });
        stripPanels.push(p.id);
      }
      if (stripPanels.length === chordCount) result.strips.push({ id: `${surface.id}:strip:${s}`, surfaceId: surface.id, spanIndex: s, panelIds: stripPanels, trailingPanelId: stripPanels[chordCount - 1] });
    }
  }
  result.edges = [...edgeMap.values()];
  for (const edge of result.edges) {
    if (edge.uses.length > 2 || (edge.uses.length === 2 && edge.uses[0].sign === edge.uses[1].sign)) issue('invalid-connectivity', `Edge ${edge.id} has invalid ownership/orientation.`);
    if (edge.kind !== 'wake' && (!edge.endM || !isFiniteVector3(edge.endM) || magnitudeVector3(subtractVector3(edge.endM, edge.startM)) === 0)) issue('invalid-connectivity', `Edge ${edge.id} is degenerate.`);
  }
  result.validation = validation(errors, warnings);
  return result;
}

/** Signed physical strength on each unique edge; no circulation is solved here. */
export function latticeEdgeStrengths(lattice: VortexLattice, circulationByPanel: Readonly<Record<string, number>>): { strengths?: Record<string, number>; errors: LatticeIssue[] } {
  const errors: LatticeIssue[] = [];
  if (!lattice.validation.valid) errors.push({ code: 'invalid-topology', message: 'Cannot evaluate strengths for invalid topology.' });
  for (const p of lattice.panels) if (!Number.isFinite(circulationByPanel[p.panelId])) errors.push({ code: 'invalid-circulation', message: 'Every panel requires a finite supplied circulation.', panelId: p.panelId });
  if (errors.length) return { errors };
  const strengths: Record<string, number> = {};
  for (const edge of lattice.edges) strengths[edge.id] = edge.uses.reduce((sum: number, use: EdgeUse) => sum + use.sign * circulationByPanel[use.panelId], 0);
  return { strengths, errors };
}

/** Unit-circulation contribution of one basis panel at a point. */
export function evaluateLatticeBasis(lattice: VortexLattice, panelId: string, positionM: VortexVector3): { velocityMps?: VortexVector3; errors: LatticeIssue[]; warnings: LatticeIssue[] } {
  const panel = lattice.panels.find((p) => p.panelId === panelId);
  if (!lattice.validation.valid || !panel || !isFiniteVector3(positionM)) return { errors: [{ code: 'invalid-basis', message: 'A valid topology, panel, and finite position are required.', panelId }], warnings: [] };
  const byId = new Map(lattice.edges.map((edge) => [edge.id, edge]));
  let velocity: VortexVector3 = [0, 0, 0]; const errors: LatticeIssue[] = []; const warnings: LatticeIssue[] = [];
  for (const use of panel.edgeUses) {
    const edge = byId.get(use.edgeId);
    if (!edge || (edge.kind !== 'wake' && !edge.endM)) { errors.push({ code: 'invalid-connectivity', message: `Missing edge ${use.edgeId}.`, panelId }); continue; }
    const base = { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, circulationM2PerS: use.sign };
    const evaluation = edge.kind === 'wake' ? semiInfiniteVortexFilamentInducedVelocity({ ...base, kind: 'semi-infinite-filament', originM: edge.startM, direction: WAKE_DIRECTION }, positionM) : finiteVortexSegmentInducedVelocity({ ...base, kind: 'finite-segment', startM: edge.startM, endM: edge.endM! }, positionM);
    if (evaluation.validity.status !== 'valid' || !evaluation.inducedVelocityMps) errors.push({ code: `vortex-${evaluation.validity.status}`, message: `Basis ${panelId}, edge ${edge.id}: ${evaluation.validity.limitations.at(-1)}`, panelId });
    else velocity = addVector3(velocity, evaluation.inducedVelocityMps);
    for (const warning of evaluation.validity.warnings) warnings.push({ code: warning.code, message: warning.message, panelId });
  }
  if (!isFiniteVector3(velocity)) errors.push({ code: 'non-finite-influence', message: 'Basis contribution overflowed.', panelId });
  return { velocityMps: errors.length ? undefined : velocity, errors, warnings };
}

/** Assemble A Gamma = b, row-major; no linear solve or regularization. */
export function assembleInfluenceSystem(mesh: AerodynamicMesh, design: AircraftDesign, freestreamVelocityMps: VortexVector3): InfluenceSystem {
  const topology = buildVortexLattice(mesh, design);
  const errors = [...topology.validation.errors]; const warnings = [...topology.validation.warnings];
  const panelIds = topology.panels.map((p) => p.panelId);
  const output: InfluenceSystem = { modelVersion: VORTEX_LATTICE_MODEL_VERSION, topology, rowPanelIds: panelIds, columnPanelIds: [...panelIds], freestreamVelocityMps, units: { influence: '1/m', circulation: 'm^2/s', boundary: 'm/s' }, validation: validation(errors, warnings) };
  if (!isFiniteVector3(freestreamVelocityMps) || !Number.isFinite(magnitudeVector3(freestreamVelocityMps)) || magnitudeVector3(freestreamVelocityMps) <= 0) errors.push({ code: 'invalid-freestream', message: 'Freestream must be a finite, nonzero velocity vector.' });
  if (errors.length) { output.validation = validation(errors, warnings); return output; }
  const n = panelIds.length; const coefficients = new Float64Array(n * n); const boundary = new Float64Array(n);
  const columnById = new Map(panelIds.map((id, index) => [id, index]));
  for (let row = 0; row < n; row++) {
    const target = topology.panels[row];
    boundary[row] = -dotVector3(target.unitNormal, freestreamVelocityMps);
    if (!Number.isFinite(boundary[row])) { errors.push({ code: 'non-finite-boundary', message: 'Boundary condition overflowed.', panelId: target.panelId }); break; }
    // Each unique edge is evaluated once per target; all basis columns use its signed contribution.
    for (const edge of topology.edges) {
      const base = { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, circulationM2PerS: 1 };
      const evaluation = edge.kind === 'wake' ? semiInfiniteVortexFilamentInducedVelocity({ ...base, kind: 'semi-infinite-filament', originM: edge.startM, direction: WAKE_DIRECTION }, target.collocationPointM) : finiteVortexSegmentInducedVelocity({ ...base, kind: 'finite-segment', startM: edge.startM, endM: edge.endM! }, target.collocationPointM);
      if (evaluation.validity.status !== 'valid' || !evaluation.inducedVelocityMps) { errors.push({ code: `vortex-${evaluation.validity.status}`, message: `Collocation ${target.panelId}, edge ${edge.id}: ${evaluation.validity.limitations.at(-1)}`, panelId: target.panelId }); break; }
      const projected = dotVector3(target.unitNormal, evaluation.inducedVelocityMps);
      if (!Number.isFinite(projected)) { errors.push({ code: 'non-finite-influence', message: `Non-finite influence from ${edge.id}.`, panelId: target.panelId }); break; }
      for (const use of edge.uses) {
        const col = columnById.get(use.panelId);
        if (col === undefined) { errors.push({ code: 'invalid-connectivity', message: `Unknown edge owner ${use.panelId}.` }); break; }
        coefficients[row * n + col] += use.sign * projected;
      }
      for (const warning of evaluation.validity.warnings) if (!warnings.some((w) => w.code === warning.code && w.panelId === target.panelId)) warnings.push({ code: warning.code, message: warning.message, panelId: target.panelId, otherPanelId: edge.uses[0]?.panelId });
    }
    if (errors.length) break;
  }
  if (!errors.length && coefficients.every(Number.isFinite)) { output.coefficientsPerM = coefficients; output.boundaryVelocityMps = boundary; }
  else if (!errors.length) errors.push({ code: 'non-finite-influence', message: 'Influence assembly produced a non-finite matrix entry.' });
  output.validation = validation(errors, warnings);
  return output;
}
