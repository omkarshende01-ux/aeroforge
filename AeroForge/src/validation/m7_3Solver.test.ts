import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import { ANALYSIS_GEOMETRY_MODEL_VERSION, type AerodynamicMesh } from '../domain/analysisGeometry';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../engineering/analysisGeometry';
import { solveLinearSystem } from '../engineering/linearSystem';
import { analyzeVlm, isNonphysicalInducedDrag, isVlmResultStale, kuttaJoukowskiForce, momentAboutReference, projectAerodynamicForce, windAxes } from '../engineering/vlmAnalysis';
import { freestreamVelocityAircraftAxes } from '../engineering/vortexElements';
import { addVector3, crossVector3, subtractVector3 } from '../engineering/vector3';

const design = structuredClone(defaultDesign);
const reference = { areaM2: 2, spanM: 2, meanChordM: 1, momentPointM: [0, 0, 0] as const };
const onePanel = (): AerodynamicMesh => ({
  modelVersion: ANALYSIS_GEOMETRY_MODEL_VERSION, designSchemaVersion: 3, designRevision: design.revision, geometryState: 'neutral', configuration: { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 1 },
  surfaces: [{ id: 'wing', name: 'flat wing', geometryState: 'neutral', stationBoundaryCoordinatesM: [-1, 1], spanBreakCoordinatesM: [-1, 1], chordBreakFractions: [0, 1], panelIds: ['p'] }],
  panels: [{ id: 'p', parentSurfaceId: 'wing', parentSectionId: 's', spanIndex: 0, chordIndex: 0, trailingEdge: true, corners: { leadingSpanStart: [0, -1, 0], leadingSpanEnd: [0, 1, 0], trailingSpanStart: [1, -1, 0], trailingSpanEnd: [1, 1, 0] }, centroidM: [0.5, 0, 0], collocationPointM: [0.75, 0, 0], areaM2: 2, unitNormal: [0, 0, 1], localChordDirection: [1, 0, 0], localSpanDirection: [0, 1, 0], boundVortexStartM: [0.25, -1, 0], boundVortexEndM: [0.25, 1, 0] }], validation: { valid: true, errors: [], warnings: [] }, assumptions: [],
});
const rectangular = () => {
  const d = structuredClone(defaultDesign);
  d.wing = { modelVersion: 2, symmetry: 'symmetric', verticalPositionM: 0, stations: [{ id: 'root', spanPositionM: 0, chordM: 2, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }, { id: 'tip', spanPositionM: 5, chordM: 2, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }], sections: [{ id: 'wing-section', fromStationId: 'root', toStationId: 'tip', dihedralDeg: 0 }] };
  return d;
};
const rectReference = { areaM2: 20, spanM: 10, meanChordM: 2, momentPointM: [0, 0, 0] as const };

describe('M7.3 circulation solver', () => {
  it('solves independent systems, pivots rows, and preserves inputs', () => {
    const matrix = new Float64Array([0, 2, 1, 3]); const rhs = new Float64Array([4, 7]);
    const before = matrix.slice(); const solution = solveLinearSystem(matrix, rhs);
    expect(solution.status).toBe('success'); expect(solution.solution?.[0]).toBeCloseTo(1, 13); expect(solution.solution?.[1]).toBeCloseTo(2, 13);
    expect(matrix).toEqual(before); expect(rhs).toEqual(new Float64Array([4, 7]));
    expect(solution.diagnostics?.absoluteResidualInfinity).toBe(0); expect(solution.diagnostics?.relativeBackwardError).toBe(0);
  });

  it('recovers manufactured circulation and independently audits residuals and backward error', () => {
    const matrix = new Float64Array([3, 2, -1, 2, -2, 4, -1, 0.5, -1]); const rhs = new Float64Array([1, -2, 0]);
    const solved = solveLinearSystem(matrix, rhs); const x = solved.solution!;
    expect(x[0]).toBeCloseTo(1, 12); expect(x[1]).toBeCloseTo(-2, 12); expect(x[2]).toBeCloseTo(-2, 12);
    const residual = [3 * x[0] + 2 * x[1] - x[2] - 1, 2 * x[0] - 2 * x[1] + 4 * x[2] + 2, -x[0] + 0.5 * x[1] - x[2]];
    const norm = Math.max(...residual.map(Math.abs)); const xnorm = Math.max(...Array.from(x, Math.abs));
    expect(solved.diagnostics!.absoluteResidualInfinity).toBeCloseTo(norm, 15);
    expect(solved.diagnostics!.normalizedResidualInfinity).toBeCloseTo(norm / 2, 15);
    expect(solved.diagnostics!.relativeBackwardError).toBeCloseTo(norm / (8 * xnorm + 2), 15);
  });

  it('detects singular, near-singular, and invalid systems without regularization', () => {
    expect(solveLinearSystem(new Float64Array([1, 1, 2, 2]), new Float64Array([2, 4])).status).toBe('failed');
    const near = solveLinearSystem(new Float64Array([1, 1, 1, 1 + 1e-12]), new Float64Array([2, 2 + 1e-12]));
    expect(near.status).toBe('warning'); expect(near.diagnostics!.minimumRelativePivot).toBeLessThan(1e-10);
    expect(solveLinearSystem(new Float64Array([NaN]), new Float64Array([1])).status).toBe('invalid');
    expect(solveLinearSystem(new Float64Array([1]), new Float64Array([1, 2])).status).toBe('invalid');
    expect(solveLinearSystem(new Float64Array([1, 0, 0, 1]), new Float64Array([0, 0])).diagnostics?.normalizedResidualInfinity).toBe(0);
  });
});

describe('M7.3 aerodynamic force recovery', () => {
  it('matches an independently calculated single-panel circulation and near-field force', () => {
    const rho = 1.2; const speed = 10; const alpha = 0.05; const velocity = freestreamVelocityAircraftAxes(speed, alpha, 0)!;
    const result = analyzeVlm(onePanel(), design, { densityKgM3: rho, freestreamVelocityMps: velocity }, reference);
    const influence = -0.5150362148004839; const gamma = -speed * Math.sin(alpha) / influence;
    const downwash = -gamma / (2 * Math.PI);
    const forceX = -2 * rho * gamma * (speed * Math.sin(alpha) + downwash);
    const forceZ = 2 * rho * gamma * speed * Math.cos(alpha);
    expect(result.status).toBe('success'); expect(result.panelCirculationM2PerS?.[0]).toBeCloseTo(gamma, 12);
    expect(result.total!.forceN[0]).toBeCloseTo(forceX, 12); expect(result.total!.forceN[2]).toBeCloseTo(forceZ, 12);
    expect(result.total!.inducedDragN).toBeCloseTo(forceX * Math.cos(alpha) + forceZ * Math.sin(alpha), 12);
    expect(result.total!.inducedDragN).toBeGreaterThan(0); expect(result.strips![0].circulationM2PerS).toBeCloseTo(gamma, 12);
    expect(result.solverDiagnostics!.absoluteResidualInfinity).toBeLessThan(1e-13);
  });

  it('has zero load at zero incidence and reverses circulation and lift with angle', () => {
    const conditions = (a: number) => ({ densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(20, a, 0)! });
    const zero = analyzeVlm(onePanel(), design, conditions(0), reference); const pos = analyzeVlm(onePanel(), design, conditions(0.05), reference); const neg = analyzeVlm(onePanel(), design, conditions(-0.05), reference);
    expect(zero.total!.forceN).toEqual([0, 0, 0]); expect(zero.coefficients!.CL).toBe(0);
    expect(pos.panelCirculationM2PerS![0]).toBeCloseTo(-neg.panelCirculationM2PerS![0], 12);
    expect(pos.total!.liftN).toBeCloseTo(-neg.total!.liftN, 12); expect(pos.total!.inducedDragN).toBeCloseTo(neg.total!.inducedDragN, 12);
  });

  it('scales circulation with speed and forces with density and speed squared', () => {
    const run = (speed: number, densityKgM3: number) => analyzeVlm(onePanel(), design, { densityKgM3, freestreamVelocityMps: freestreamVelocityAircraftAxes(speed, 0.05, 0)! }, reference);
    const a = run(10, 1); const b = run(20, 1); const c = run(10, 2);
    expect(b.panelCirculationM2PerS![0]).toBeCloseTo(2 * a.panelCirculationM2PerS![0], 12);
    expect(b.total!.liftN).toBeCloseTo(4 * a.total!.liftN, 11); expect(b.total!.inducedDragN).toBeCloseTo(4 * a.total!.inducedDragN, 11);
    expect(c.total!.liftN).toBeCloseTo(2 * a.total!.liftN, 11); expect(b.coefficients!.CL).toBeCloseTo(a.coefficients!.CL, 12);
    expect(b.dynamicPressurePa).toBeCloseTo(4 * a.dynamicPressurePa!, 12);
  });

  it('reconstructs symmetric spanwise loads and conserves strip and component totals', () => {
    const d = rectangular(); const mesh = generateAnalysisMesh(d, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 2, spanwisePanelsPerSection: 4, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform' });
    const result = analyzeVlm(mesh, d, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(30, 0.05, 0)! }, rectReference);
    expect(['success', 'warning']).toContain(result.status); expect(result.strips).toHaveLength(8);
    for (let i = 0; i < 4; i++) { expect(result.strips![i].circulationM2PerS).toBeCloseTo(result.strips![7 - i].circulationM2PerS, 10); expect(result.strips![i].liftN).toBeCloseTo(result.strips![7 - i].liftN, 8); }
    expect(result.strips!.reduce((sum, s) => sum + s.liftN, 0)).toBeCloseTo(result.components!.wing!.liftN, 10);
    expect(result.components!.wing!.liftN).toBeCloseTo(result.total!.liftN, 10);
    for (let axis = 0; axis < 3; axis++) {
      expect(result.strips!.reduce((sum, strip) => sum + strip.forceN[axis], 0)).toBeCloseTo(result.total!.forceN[axis], 9);
      expect(result.strips!.reduce((sum, strip) => sum + strip.momentNm[axis], 0)).toBeCloseTo(result.total!.momentNm[axis], 9);
    }
    const allocations = new Map<string, number>();
    for (const strip of result.strips!) {
      expect(strip.boundLoads.reduce((sum, load) => sum + load.circulationM2PerS, 0)).toBeCloseTo(strip.circulationM2PerS, 11);
      expect(strip.liftPerSpanNPerM * strip.spanWidthM).toBeCloseTo(strip.liftN, 11);
      for (const load of strip.boundLoads) {
        const panel = mesh.panels.find((p) => p.id === load.panelId)!;
        const previous = mesh.panels.find((p) => p.parentSurfaceId === panel.parentSurfaceId && p.spanIndex === panel.spanIndex && p.chordIndex === panel.chordIndex - 1);
        const gamma = result.panelCirculationM2PerS![result.panelIds.indexOf(panel.id)];
        const previousGamma = previous ? result.panelCirculationM2PerS![result.panelIds.indexOf(previous.id)] : 0;
        expect(load.circulationM2PerS).toBeCloseTo(gamma - previousGamma, 12);
      }
      for (const load of strip.connectorLoads) allocations.set(load.edgeId, (allocations.get(load.edgeId) ?? 0) + load.allocationFraction);
    }
    expect([...allocations.values()].every((fraction) => fraction === 1)).toBe(true);
  });

  it('uses vector force and moment signs and supports reference translation', () => {
    expect(kuttaJoukowskiForce(2, 3, [4, 0, 0], [0, 5, 0])).toEqual([0, 0, 120]);
    const force = [10, 20, 30] as const; const position = [2, 3, 4] as const; const r1 = [0, 0, 0] as const; const r2 = [1, -2, 0.5] as const;
    const m1 = momentAboutReference(force, position, r1); const m2 = momentAboutReference(force, position, r2);
    expect(m2).toEqual(addVector3(m1, crossVector3(subtractVector3(r1, r2), force)));
    const axes = windAxes([1, 0, 0])!; const projected = projectAerodynamicForce(force, m1, axes);
    expect([projected.inducedDragN, projected.sideForceN, projected.liftN]).toEqual([10, 20, 30]);
    expect(isNonphysicalInducedDrag(-5, 100)).toBe(true); expect(isNonphysicalInducedDrag(5, 100)).toBe(false);
    const conditions = { densityKgM3: 1, freestreamVelocityMps: [10, 0, 1] as const };
    const a = analyzeVlm(onePanel(), design, conditions, reference);
    const b = analyzeVlm(onePanel(), design, conditions, { ...reference, momentPointM: r2 });
    const expectedMoment = addVector3(a.total!.momentNm, crossVector3(subtractVector3(r1, r2), a.total!.forceN));
    expectedMoment.forEach((value, index) => expect(b.total!.momentNm[index]).toBeCloseTo(value, 12));
    expect(a.coefficients!.Cm).toBeCloseTo(a.total!.momentNm[1] / (a.dynamicPressurePa! * reference.areaM2 * reference.meanChordM), 12);
    expect(b.coefficients!.Cm).toBeCloseTo(expectedMoment[1] / (b.dynamicPressurePa! * reference.areaM2 * reference.meanChordM), 12);
  });

  it('gives conventional fin side-force sign under positive sideslip', () => {
    const d = structuredClone(design); const mesh = generateAnalysisMesh(d, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['vertical-tail'], chordwisePanels: 1, spanwisePanelsPerSection: 2 });
    const conditions = { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(30, 0, 0.05)! };
    const result = analyzeVlm(mesh, d, conditions, reference);
    expect(['success', 'warning']).toContain(result.status);
    expect(result.panelCirculationM2PerS!.every((value) => value > 0)).toBe(true);
    expect(result.components!['vertical-tail']!.sideForceN).toBeLessThan(0);
    expect(result.strips!.reduce((sum, strip) => sum + strip.sideForceN, 0)).toBeCloseTo(result.total!.sideForceN, 10);
  });

  it('conserves complete-aircraft component force and moment sums', () => {
    const d = structuredClone(design);
    const mesh = generateAnalysisMesh(d, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: 4, spanwisePanelsPerSection: 4 });
    const result = analyzeVlm(mesh, d, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, 4 * Math.PI / 180, 0)! }, { areaM2: 18, spanM: 12, meanChordM: 1.5, momentPointM: [0, 0, 0] });
    expect(['success', 'warning']).toContain(result.status);
    expect(Object.keys(result.components!)).toEqual(['wing', 'horizontal-tail', 'vertical-tail']);
    for (let axis = 0; axis < 3; axis++) {
      expect(Object.values(result.components!).reduce((sum, component) => sum + component!.forceN[axis], 0)).toBeCloseTo(result.total!.forceN[axis], 8);
      expect(Object.values(result.components!).reduce((sum, component) => sum + component!.momentNm[axis], 0)).toBeCloseTo(result.total!.momentNm[axis], 8);
    }
    expect(result.solverDiagnostics!.relativeBackwardError).toBeLessThan(1e-12);
    expect(result.solverDiagnostics!.residual.length).toBe(mesh.panels.length);
    expect(result.matrixPerM!.length).toBe(mesh.panels.length ** 2);
  });

  it('is in preliminary agreement with a simple finite-wing lifting-line estimate', () => {
    const d = rectangular(); const mesh = generateAnalysisMesh(d, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 4, spanwisePanelsPerSection: 8, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform' });
    const alpha = 0.05; const result = analyzeVlm(mesh, d, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(30, alpha, 0)! }, rectReference);
    const liftingLineCL = (2 * Math.PI * 5 / (5 + 2)) * alpha;
    const ellipticalCDi = result.coefficients!.CL ** 2 / (Math.PI * 5);
    expect(result.coefficients!.CL).toBeGreaterThan(0); expect(result.coefficients!.CDi).toBeGreaterThan(0);
    expect(Math.abs(result.coefficients!.CL - liftingLineCL) / liftingLineCL).toBeLessThan(0.15);
    expect(Math.abs(result.coefficients!.CDi - ellipticalCDi) / ellipticalCDi).toBeLessThan(0.2);
  });

  it('rejects invalid inputs, deflected/stale mesh, and detects stale results', () => {
    const cond = { densityKgM3: 1, freestreamVelocityMps: [10, 0, 1] as const };
    const stale = structuredClone(design); stale.revision++;
    expect(analyzeVlm(onePanel(), stale, cond, reference).status).toBe('invalid');
    expect(isVlmResultStale(analyzeVlm(onePanel(), design, cond, reference), stale)).toBe(true);
    const current = analyzeVlm(onePanel(), design, cond, reference); const reconfigured = onePanel(); reconfigured.configuration.chordwisePanels = 2;
    expect(isVlmResultStale(current, design, onePanel())).toBe(false); expect(isVlmResultStale(current, design, reconfigured)).toBe(true);
    expect(analyzeVlm(onePanel(), design, { ...cond, densityKgM3: 0 }, reference).status).toBe('invalid');
    expect(analyzeVlm(onePanel(), design, { ...cond, freestreamVelocityMps: [NaN, 0, 0] }, reference).status).toBe('invalid');
    expect(analyzeVlm(onePanel(), design, cond, { ...reference, areaM2: 0 }).status).toBe('invalid');
    const singular = onePanel(); singular.panels[0].collocationPointM = [0.25, 0, 0]; expect(analyzeVlm(singular, design, cond, reference).status).toBe('invalid');
  });
});
