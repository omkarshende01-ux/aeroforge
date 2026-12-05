// Reproduce: npx vite-node scripts/m7_5Benchmarks.ts
// Output is written to docs/validation/m7_5_results.json and m7_5_convergence.svg.
import { mkdirSync, writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { calculateWingReferenceProperties } from '../src/engineering/wingGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
import { planarWakeDrag } from '../src/validation/trefftzReference';

const density = 1.225, speed = 30, alpha = 0.05;
const design = structuredClone(defaultDesign);
design.wing = { modelVersion: 2, symmetry: 'symmetric', verticalPositionM: 0, stations: [{ id: 'root', spanPositionM: 0, chordM: 2, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }, { id: 'tip', spanPositionM: 5, chordM: 2, leadingEdgeXM: 0, geometricTwistDeg: 0, airfoilId: 'NACA 0012' }], sections: [{ id: 'section', fromStationId: 'root', toStationId: 'tip', dihedralDeg: 0 }] };
const wing = calculateWingReferenceProperties(design.wing);
const reference = { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0.5, 0, 0] as const };
const velocity = freestreamVelocityAircraftAxes(speed, alpha, 0)!;
const cases = [[1,8],[2,8],[4,8],[8,8],[4,4],[4,16],[4,32],[8,32],[16,32]];
const results = [];
for (const [chordwise, halfSpan] of cases) {
  const configuration = { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'] as const, chordwisePanels: chordwise, spanwisePanelsPerSection: halfSpan, chordwiseSpacing: 'uniform' as const, spanwiseSpacing: 'uniform' as const };
  const mesh = generateAnalysisMesh(design, { ...configuration, surfaceIds: [...configuration.surfaceIds] });
  const result = analyzeVlm(mesh, design, { densityKgM3: density, freestreamVelocityMps: velocity }, reference);
  if (!result.coefficients || !result.strips || !result.total || !result.solverDiagnostics) throw new Error(`Case ${chordwise}/${halfSpan}: ${result.status}: ${result.warnings.join('; ')}`);
  // Planar lifting-line Trefftz estimate: signed wake vortex sheet induces twice
  // the semi-infinite wake velocity in the far plane. Midpoint quadrature uses
  // strip trailing circulation and signed jumps at boundaries, with tip values zero.
  const strips = result.strips;
  const drag = planarWakeDrag(strips, density);
  const CDiTrefftz = drag / (0.5 * density * speed ** 2 * reference.areaM2);
  const record = { chordwise, fullSpan: 2 * halfSpan, panels: mesh.panels.length, spacing: 'uniform', coefficients: result.coefficients, total: result.total, CDiTrefftz, spanEfficiencyNear: result.coefficients.CL ** 2 / (Math.PI * 5 * result.coefficients.CDi), residual: result.solverDiagnostics.absoluteResidualInfinity, backwardError: result.solverDiagnostics.relativeBackwardError, pivotProxy: result.solverDiagnostics.minimumRelativePivot, timingMs: result.timingMs, matrixBytes: result.matrixPerM?.byteLength, status: result.status, warnings: result.warnings, strips: strips.map((s) => ({ y: (s.spanStartM + s.spanEndM) / 2, width: s.spanWidthM, gamma: s.circulationM2PerS, liftPerSpan: s.liftPerSpanNPerM })) };
  results.push(record); console.log(JSON.stringify({ panels: record.panels, chordwise, fullSpan: record.fullSpan, CL: record.coefficients.CL, CDi: record.coefficients.CDi, CDiTrefftz, elapsedMs: record.timingMs.total }));
}
const aircraft = structuredClone(defaultDesign); const aircraftWing = calculateWingReferenceProperties(aircraft.wing);
const aircraftReference = { areaM2: aircraftWing.projectedAreaM2, spanM: aircraftWing.totalSpanM, meanChordM: aircraftWing.meanAerodynamicChordM, momentPointM: [0, 0, 0] as const };
const aircraftResults = [];
for (const [chordwise, perSection] of [[4, 4], [8, 4], [4, 8], [8, 8]]) {
  const configuration = { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: chordwise, spanwisePanelsPerSection: perSection };
  const mesh = generateAnalysisMesh(aircraft, configuration);
  const result = analyzeVlm(mesh, aircraft, { densityKgM3: density, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, 4 * Math.PI / 180, 0)! }, aircraftReference);
  if (!result.coefficients || !result.solverDiagnostics) throw new Error(`Default aircraft: ${result.status} ${result.warnings.join('; ')}`);
  const row = { configuration, panels: mesh.panels.length, coefficients: result.coefficients, total: result.total, residual: result.solverDiagnostics.absoluteResidualInfinity, backwardError: result.solverDiagnostics.relativeBackwardError, pivotProxy: result.solverDiagnostics.minimumRelativePivot, timingMs: result.timingMs, matrixBytes: result.matrixPerM?.byteLength, status: result.status, warnings: result.warnings };
  aircraftResults.push(row); console.log(JSON.stringify({ aircraft: true, chordwise, perSection, panels: row.panels, CL: row.coefficients.CL, CDi: row.coefficients.CDi }));
}
const payload = { model: 'fixed-x-ring-near-field-kutta-joukowski v1', geometry: design.wing, densityKgM3: density, speedMps: speed, alphaRad: alpha, velocityMps: velocity, reference, liftingLineEllipticCL: 2 * Math.PI * 5 / 7 * alpha, method: 'Piecewise constant strip circulation; far-wake straight filaments, midpoint quadrature; valid only for this planar zero-sideslip case; fixed x wake is not exactly freestream aligned.', results, defaultAircraft: { design: aircraft, densityKgM3: density, speedMps: 50, alphaDeg: 4, betaDeg: 0, reference: aircraftReference, results: aircraftResults } };
mkdirSync('docs/validation', { recursive: true });
writeFileSync('docs/validation/m7_5_results.json', JSON.stringify(payload, null, 2) + '\n');
const plotCases = results.filter((r) => r.chordwise === 4).sort((a, b) => a.panels - b.panels);
const points = plotCases.map((r, i) => `${70 + i * 100},${200 - 150 * (r.coefficients.CDi - 0.00245) / 0.0002}`).join(' ');
const pointsFar = plotCases.map((r, i) => `${70 + i * 100},${200 - 150 * (r.CDiTrefftz - 0.00245) / 0.0002}`).join(' ');
writeFileSync('docs/validation/m7_5_convergence.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="250" viewBox="0 0 520 250"><rect width="100%" height="100%" fill="white"/><text x="20" y="20">AR 5: CDi vs panel count, 4 chordwise</text><path d="M50 50 V200 H500" fill="none" stroke="black"/><polyline points="${points}" fill="none" stroke="blue"/><polyline points="${pointsFar}" fill="none" stroke="red"/>${plotCases.map((r, i) => `<text x="${60+i*100}" y="220">${r.panels}</text>`).join('')}<text x="70" y="38" fill="blue">near field</text><text x="180" y="38" fill="red">Trefftz estimate</text><text x="2" y="55">0.00265</text><text x="2" y="200">0.00245</text><text x="210" y="242">panels (nonlinear spacing)</text></svg>`);
