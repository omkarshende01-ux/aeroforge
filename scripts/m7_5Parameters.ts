// Reproduce: npx vite-node scripts/m7_5Parameters.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';

const rows = [];
for (const aspectRatio of [2, 5, 8, 12]) for (const alphaRad of [-0.05, 0, 0.05]) {
  const chord = 2, span = chord * aspectRatio; const design = structuredClone(defaultDesign);
  design.wing = { modelVersion: 2, symmetry: 'symmetric', verticalPositionM: 0, stations: [{ id: 'root', spanPositionM: 0, chordM: chord, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }, { id: 'tip', spanPositionM: span / 2, chordM: chord, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }], sections: [{ id: 'section', fromStationId: 'root', toStationId: 'tip', dihedralDeg: 0 }] };
  const config = { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'] as ('wing')[], chordwisePanels: 4, spanwisePanelsPerSection: 8, chordwiseSpacing: 'uniform' as const, spanwiseSpacing: 'uniform' as const };
  const mesh = generateAnalysisMesh(design, config); const reference = { areaM2: span * chord, spanM: span, meanChordM: chord, momentPointM: [0.5, 0, 0] as const };
  const conditions = { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(30, alphaRad, 0)! };
  const result = analyzeVlm(mesh, design, conditions, reference);
  if (!result.coefficients || !result.solverDiagnostics) throw new Error(`${aspectRatio}/${alphaRad}: ${result.warnings.join('; ')}`);
  rows.push({ aspectRatio, alphaRad, geometry: design.wing, reference, conditions, configuration: config, panels: mesh.panels.length, coefficients: result.coefficients, residual: result.solverDiagnostics.absoluteResidualInfinity, backwardError: result.solverDiagnostics.relativeBackwardError, status: result.status, warnings: result.warnings, ellipticLiftingLineCL: 2 * Math.PI * aspectRatio / (aspectRatio + 2) * alphaRad });
  console.log(JSON.stringify({ aspectRatio, alphaRad, panels: mesh.panels.length, coefficients: result.coefficients }));
}
mkdirSync('docs/validation', { recursive: true });
writeFileSync('docs/validation/m7_5_parameters.json', JSON.stringify({ cases: rows }, null, 2) + '\n');
