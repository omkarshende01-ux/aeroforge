// Run: npx vite-node src/validation/m7_3PerformanceAudit.ts
import { defaultDesign } from '../domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../engineering/analysisGeometry';
import { calculateWingReferenceProperties } from '../engineering/wingGeometry';
import { freestreamVelocityAircraftAxes } from '../engineering/vortexElements';
import { analyzeVlm } from '../engineering/vlmAnalysis';

for (const count of [4, 8]) {
  const design = structuredClone(defaultDesign); const wing = calculateWingReferenceProperties(design.wing);
  const mesh = generateAnalysisMesh(design, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: count, spanwisePanelsPerSection: count });
  const result = analyzeVlm(mesh, design, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, 4 * Math.PI / 180, 0)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] });
  console.log(JSON.stringify({ panels: mesh.panels.length, status: result.status, timingMs: result.timingMs, matrixBytes: result.matrixPerM?.byteLength, diagnostics: result.solverDiagnostics && { residual: result.solverDiagnostics.absoluteResidualInfinity, normalized: result.solverDiagnostics.normalizedResidualInfinity, backwardError: result.solverDiagnostics.relativeBackwardError, pivotProxy: result.solverDiagnostics.minimumRelativePivot, growth: result.solverDiagnostics.pivotGrowth }, coefficients: result.coefficients, warnings: result.warnings }));
}

const rectangle = structuredClone(defaultDesign);
rectangle.wing = { modelVersion: 2, symmetry: 'symmetric', verticalPositionM: 0, stations: [{ id: 'root', spanPositionM: 0, chordM: 2, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }, { id: 'tip', spanPositionM: 5, chordM: 2, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }], sections: [{ id: 'section', fromStationId: 'root', toStationId: 'tip', dihedralDeg: 0 }] };
const rectMesh = generateAnalysisMesh(rectangle, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 4, spanwisePanelsPerSection: 8, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform' });
const rectResult = analyzeVlm(rectMesh, rectangle, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(30, 0.05, 0)! }, { areaM2: 20, spanM: 10, meanChordM: 2, momentPointM: [0.5, 0, 0] });
console.log(JSON.stringify({ name: 'flat-rectangular-AR5', panels: rectMesh.panels.length, status: rectResult.status, coefficients: rectResult.coefficients, timingMs: rectResult.timingMs, diagnostics: rectResult.solverDiagnostics && { backwardError: rectResult.solverDiagnostics.relativeBackwardError, pivotProxy: rectResult.solverDiagnostics.minimumRelativePivot }, warnings: rectResult.warnings }));
