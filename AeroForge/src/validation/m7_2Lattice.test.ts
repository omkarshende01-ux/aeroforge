import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import { ANALYSIS_GEOMETRY_MODEL_VERSION, type AerodynamicMesh, type AerodynamicPanel, type AnalysisPoint3 } from '../domain/analysisGeometry';
import { generateAnalysisMesh, DEFAULT_ANALYSIS_MESH_CONFIGURATION } from '../engineering/analysisGeometry';
import { assembleInfluenceSystem, buildVortexLattice, evaluateLatticeBasis, latticeEdgeStrengths } from '../engineering/vortexLattice';
import { freestreamVelocityAircraftAxes } from '../engineering/vortexElements';

const design = structuredClone(defaultDesign);
const point = (x: number, y: number): AnalysisPoint3 => [x, y, 0];
/** Independent flat rectangular fixture: chord 1 m, span 2 m, one strip. */
function flatMesh(chordCount: number): AerodynamicMesh {
  const panels: AerodynamicPanel[] = Array.from({ length: chordCount }, (_, c) => {
    const lead = c / chordCount; const trail = (c + 1) / chordCount; const quarter = lead + 0.25 / chordCount; const threeQuarter = lead + 0.75 / chordCount;
    return { id: `p${c}`, parentSurfaceId: 'wing', parentSectionId: 'section', spanIndex: 0, chordIndex: c, trailingEdge: c === chordCount - 1, corners: { leadingSpanStart: point(lead, -1), leadingSpanEnd: point(lead, 1), trailingSpanStart: point(trail, -1), trailingSpanEnd: point(trail, 1) }, centroidM: point((lead + trail) / 2, 0), collocationPointM: point(threeQuarter, 0), areaM2: 2 / chordCount, unitNormal: [0, 0, 1], localChordDirection: [1, 0, 0], localSpanDirection: [0, 1, 0], boundVortexStartM: point(quarter, -1), boundVortexEndM: point(quarter, 1) };
  });
  return { modelVersion: ANALYSIS_GEOMETRY_MODEL_VERSION, designSchemaVersion: 3, designRevision: design.revision, geometryState: 'neutral', configuration: { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: chordCount, spanwisePanelsPerSection: 1 }, surfaces: [{ id: 'wing', name: 'fixture', geometryState: 'neutral', stationBoundaryCoordinatesM: [-1, 1], spanBreakCoordinatesM: [-1, 1], chordBreakFractions: Array.from({ length: chordCount + 1 }, (_, i) => i / chordCount), panelIds: panels.map((p) => p.id) }], panels, validation: { valid: true, errors: [], warnings: [] }, assumptions: [] };
}
const horse = (d: number) => -(2 / (d * Math.sqrt(d * d + 1)) + 2 * (1 + d / Math.sqrt(d * d + 1))) / (4 * Math.PI);
const ring = (f: number, r: number) => (-2 / (f * Math.sqrt(f * f + 1)) + 2 / (r * Math.sqrt(r * r + 1)) - 2 * (f / Math.sqrt(f * f + 1) - r / Math.sqrt(r * r + 1))) / (4 * Math.PI);

describe('M7.2 fixed-wake lattice and influence assembly', () => {
  it('matches the independently integrated single-panel horseshoe and zero-angle boundary', () => {
    const result = assembleInfluenceSystem(flatMesh(1), design, [10, 0, 0]);
    expect(result.validation.errors).toEqual([]);
    expect(result.rowPanelIds).toEqual(['p0']); expect(result.columnPanelIds).toEqual(['p0']);
    expect(result.coefficientsPerM?.[0]).toBeCloseTo(horse(0.5), 13);
    expect(result.boundaryVelocityMps?.[0]).toBeCloseTo(0, 14);
    expect(result.topology.edges.filter((e) => e.kind === 'wake')).toHaveLength(2);
    expect(evaluateLatticeBasis(result.topology, 'p0', [0.75, 0, 0]).velocityMps?.[2]).toBeCloseTo(horse(0.5), 13);
  });

  it('matches a manually integrated two-chordwise-panel matrix', () => {
    const result = assembleInfluenceSystem(flatMesh(2), design, [10, 0, 1]);
    expect(result.validation.errors).toEqual([]);
    const expected = [ring(0.25, -0.25), horse(-0.25), ring(0.75, 0.25), horse(0.25)];
    expected.forEach((value, index) => expect(result.coefficientsPerM?.[index]).toBeCloseTo(value, 12));
    expect(Array.from(result.boundaryVelocityMps!)).toEqual([-1, -1]);
    expect(result.rowPanelIds).toEqual(['p0', 'p1']);
    expect(result.topology.panels[0].neighbors.chordAfter).toBe('p1');
    expect(result.topology.edges.filter((e) => e.kind === 'wake')).toHaveLength(2);
    expect(result.topology.edges.filter((e) => e.kind === 'wake').every((e) => e.uses.every((u) => u.panelId === 'p1'))).toBe(true);
    const shared = result.topology.edges.find((e) => e.id === 'wing:bound:0:1')!;
    expect(shared.uses).toEqual([{ panelId: 'p0', sign: -1 }, { panelId: 'p1', sign: 1 }]);
    expect(latticeEdgeStrengths(result.topology, { p0: 2, p1: 2 }).strengths?.[shared.id]).toBe(0);
    expect(latticeEdgeStrengths(result.topology, { p0: 2, p1: 5 }).strengths?.[shared.id]).toBe(3);
    expect(latticeEdgeStrengths(result.topology, { p0: 2, p1: 5 }).strengths?.['wing:wake:1']).toBe(5);
  });

  it('uses geometry-only coefficients and speed-scaled boundary conditions', () => {
    const mesh = flatMesh(2); const v = freestreamVelocityAircraftAxes(20, 0.1, 0.2)!;
    const a = assembleInfluenceSystem(mesh, design, v); const b = assembleInfluenceSystem(mesh, design, v.map((x) => x * 3) as [number, number, number]);
    expect(a.coefficientsPerM).toEqual(b.coefficientsPerM);
    expect(a.boundaryVelocityMps?.[0]).toBeCloseTo(-20 * Math.sin(0.1) * Math.cos(0.2), 12);
    expect(b.boundaryVelocityMps?.[0]).toBeCloseTo(3 * a.boundaryVelocityMps![0], 12);
  });

  it('constructs deterministic mirrored wing and horizontal/vertical tail topology', () => {
    const mesh = generateAnalysisMesh(design, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: 2, spanwisePanelsPerSection: 2 });
    const a = buildVortexLattice(mesh, design); const b = buildVortexLattice(mesh, design);
    expect(a.validation.errors).toEqual([]); expect(a).toEqual(b);
    for (const surface of mesh.surfaces) {
      const panels = a.panels.filter((p) => p.surfaceId === surface.id);
      expect(panels.length).toBe(surface.panelIds.length);
      expect(a.strips.filter((s) => s.surfaceId === surface.id)).toHaveLength(surface.spanBreakCoordinatesM.length - 1);
      expect(a.edges.filter((e) => e.kind === 'wake' && e.surfaceId === surface.id)).toHaveLength(surface.spanBreakCoordinatesM.length);
      for (const p of mesh.panels.filter((p) => p.parentSurfaceId === surface.id)) expect(p.boundVortexEndM[surface.id === 'vertical-tail' ? 2 : 1]).toBeGreaterThan(p.boundVortexStartM[surface.id === 'vertical-tail' ? 2 : 1]);
    }
    const vertical = a.panels.find((p) => p.surfaceId === 'vertical-tail')!;
    expect(vertical.unitNormal[1]).toBeGreaterThan(0);
    const sideslip = assembleInfluenceSystem(mesh, design, freestreamVelocityAircraftAxes(10, 0, 0.1)!);
    expect(sideslip.validation.errors).toEqual([]);
    expect(sideslip.boundaryVelocityMps![sideslip.rowPanelIds.indexOf(vertical.panelId)]).toBeCloseTo(10 * Math.sin(0.1) * vertical.unitNormal[1], 10);
  });

  it('preserves mirror symmetry of the wing influence matrix', () => {
    const mesh = generateAnalysisMesh(design, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 2 });
    const result = assembleInfluenceSystem(mesh, design, [20, 0, 0]);
    expect(result.validation.errors).toEqual([]);
    const n = result.rowPanelIds.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) expect(result.coefficientsPerM![i * n + j]).toBeCloseTo(result.coefficientsPerM![(n - 1 - i) * n + n - 1 - j], 11);
  });

  it('handles asymmetric and swept/tapered/twisted/dihedral conventional geometry', () => {
    const changed = structuredClone(design);
    changed.wing.symmetry = 'asymmetric';
    const source = changed.wing.stations;
    changed.wing.stations = [{ ...source[1], id: 'port', spanPositionM: -source[1].spanPositionM, chordM: source[1].chordM * 0.8 }, { ...source[0], id: 'root' }, { ...source[1], id: 'starboard', geometricTwistDeg: -3 }];
    changed.wing.sections = [{ ...changed.wing.sections[0], id: 'port-section', fromStationId: 'port', toStationId: 'root' }, { ...changed.wing.sections[0], id: 'starboard-section', fromStationId: 'root', toStationId: 'starboard' }];
    const mesh = generateAnalysisMesh(changed, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 2, spanwisePanelsPerSection: 2 });
    expect(mesh.validation.errors).toEqual([]);
    const result = assembleInfluenceSystem(mesh, changed, [30, 0, 2]);
    expect(result.validation.errors).toEqual([]); expect(result.coefficientsPerM?.length).toBe(mesh.panels.length ** 2);
  });

  it('is translationally invariant with unchanged fixed-x wake', () => {
    const original = flatMesh(2); const translated = structuredClone(original); const offset = [12, -3, 4];
    const move = (v: AnalysisPoint3): AnalysisPoint3 => [v[0] + offset[0], v[1] + offset[1], v[2] + offset[2]];
    for (const p of translated.panels) { p.corners = { leadingSpanStart: move(p.corners.leadingSpanStart), leadingSpanEnd: move(p.corners.leadingSpanEnd), trailingSpanStart: move(p.corners.trailingSpanStart), trailingSpanEnd: move(p.corners.trailingSpanEnd) }; p.boundVortexStartM = move(p.boundVortexStartM); p.boundVortexEndM = move(p.boundVortexEndM); p.collocationPointM = move(p.collocationPointM); }
    const a = assembleInfluenceSystem(original, design, [10, 0, 1]); const b = assembleInfluenceSystem(translated, design, [10, 0, 1]);
    Array.from(a.coefficientsPerM!).forEach((value, i) => expect(b.coefficientsPerM?.[i]).toBeCloseTo(value, 12));
  });

  it('is covariant under rotation about the fixed wake axis', () => {
    const original = flatMesh(2); const rotated = structuredClone(original); const angle = 0.3;
    const rotate = (v: AnalysisPoint3): AnalysisPoint3 => [v[0], Math.cos(angle) * v[1] - Math.sin(angle) * v[2], Math.sin(angle) * v[1] + Math.cos(angle) * v[2]];
    for (const p of rotated.panels) { p.corners = { leadingSpanStart: rotate(p.corners.leadingSpanStart), leadingSpanEnd: rotate(p.corners.leadingSpanEnd), trailingSpanStart: rotate(p.corners.trailingSpanStart), trailingSpanEnd: rotate(p.corners.trailingSpanEnd) }; p.boundVortexStartM = rotate(p.boundVortexStartM); p.boundVortexEndM = rotate(p.boundVortexEndM); p.collocationPointM = rotate(p.collocationPointM); p.unitNormal = rotate(p.unitNormal); p.localSpanDirection = rotate(p.localSpanDirection); }
    const a = assembleInfluenceSystem(original, design, [10, 1, 2]); const b = assembleInfluenceSystem(rotated, design, rotate([10, 1, 2]));
    expect(b.validation.errors).toEqual([]);
    Array.from(a.coefficientsPerM!).forEach((value, i) => expect(b.coefficientsPerM?.[i]).toBeCloseTo(value, 12));
    Array.from(a.boundaryVelocityMps!).forEach((value, i) => expect(b.boundaryVelocityMps?.[i]).toBeCloseTo(value, 12));
  });

  it('rejects stale, invalid, singular, oversized, deflected and inconsistent inputs', () => {
    const stale = structuredClone(design); stale.revision++;
    expect(assembleInfluenceSystem(flatMesh(1), stale, [1, 0, 0]).validation.errors.some((e) => e.code === 'stale-mesh')).toBe(true);
    expect(buildVortexLattice(flatMesh(1), stale).validation.valid).toBe(false);
    expect(assembleInfluenceSystem(flatMesh(1), design, [0, 0, 0]).validation.errors.some((e) => e.code === 'invalid-freestream')).toBe(true);
    expect(assembleInfluenceSystem(flatMesh(1), design, [NaN, 0, 0]).validation.valid).toBe(false);
    const badNormal = flatMesh(1); badNormal.panels[0].unitNormal = [0, 0, 2]; expect(buildVortexLattice(badNormal, design).validation.errors.some((e) => e.code === 'invalid-normal')).toBe(true);
    const badWake = flatMesh(2); badWake.panels[0].trailingEdge = true; expect(buildVortexLattice(badWake, design).validation.errors.some((e) => e.code === 'invalid-trailing-edge')).toBe(true);
    const badConnection = flatMesh(2); badConnection.panels[1].corners.leadingSpanStart = [0.51, -1, 0]; expect(buildVortexLattice(badConnection, design).validation.errors.some((e) => e.code === 'invalid-connectivity')).toBe(true);
    const singular = flatMesh(1); singular.panels[0].collocationPointM = [0.25, 0, 0]; expect(assembleInfluenceSystem(singular, design, [1, 0, 0]).validation.errors.some((e) => e.code === 'vortex-singular')).toBe(true);
    const near = flatMesh(1); near.panels[0].collocationPointM = [0.25 + 1e-7, 0, 0]; const nearResult = assembleInfluenceSystem(near, design, [1, 0, 0]); expect(nearResult.validation.valid).toBe(true); expect(nearResult.validation.warnings.some((w) => w.code === 'near-singular')).toBe(true);
    const duplicate = flatMesh(1); duplicate.panels.push({ ...duplicate.panels[0], id: 'copy' }); expect(buildVortexLattice(duplicate, design).validation.errors.some((e) => e.code === 'overlapping-panel')).toBe(true);
    const overlap = flatMesh(2); overlap.panels[1].corners.leadingSpanStart = [0.4, -1, 0]; overlap.panels[1].corners.leadingSpanEnd = [0.4, 1, 0]; expect(buildVortexLattice(overlap, design).validation.errors.some((e) => e.code === 'overlapping-panel')).toBe(true);
    const oversized = flatMesh(1); oversized.panels = Array.from({ length: 1025 }, (_, i) => ({ ...oversized.panels[0], id: `large${i}` })); expect(buildVortexLattice(oversized, design).validation.errors.some((e) => e.code === 'matrix-size-limit')).toBe(true);
    expect(latticeEdgeStrengths(buildVortexLattice(flatMesh(1), design), { p0: NaN }).errors[0].code).toBe('invalid-circulation');
    const unsupported = flatMesh(1); unsupported.validation.warnings.push({ severity: 'warning', code: 'unsupported-configuration', message: 'deflected control' }); expect(buildVortexLattice(unsupported, design).validation.errors.some((e) => e.code === 'unsupported-configuration')).toBe(true);
  });
});
