// Reproduce: npx vite-node scripts/m7_5SpanExtension.ts
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
import { planarWakeDrag } from '../src/validation/trefftzReference';
const design = structuredClone(defaultDesign);
design.wing = { modelVersion: 2, symmetry: 'symmetric', verticalPositionM: 0, stations: [{ id:'root', spanPositionM:0, chordM:2, leadingEdgeXM:0, geometricTwistDeg:0, airfoilId:'NACA 0012' }, { id:'tip', spanPositionM:5, chordM:2, leadingEdgeXM:0, geometricTwistDeg:0, airfoilId:'NACA 0012' }], sections: [{ id:'section', fromStationId:'root', toStationId:'tip', dihedralDeg:0 }] };
const reference = { areaM2:20, spanM:10, meanChordM:2, momentPointM:[0.5,0,0] as const };
const results = [];
for (const spacing of ['uniform', 'cosine'] as const) for (const halfSpan of (spacing === 'uniform' ? [64,80] : [16,32,64,80])) {
  const configuration = { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds:['wing'] as 'wing'[], chordwisePanels:4, spanwisePanelsPerSection:halfSpan, chordwiseSpacing:'uniform' as const, spanwiseSpacing:spacing };
  const mesh = generateAnalysisMesh(design, configuration);
  const result = analyzeVlm(mesh, design, { densityKgM3:1.225, freestreamVelocityMps:freestreamVelocityAircraftAxes(30,0.05,0)! }, reference);
  if (!result.coefficients || !result.strips || !result.solverDiagnostics) throw new Error(result.warnings.join('; '));
  const row = { configuration, panels:mesh.panels.length, coefficients:result.coefficients, CDiTrefftz:planarWakeDrag(result.strips,1.225)/(0.5*1.225*30**2*20), spanEfficiency:result.coefficients.CL**2/(Math.PI*5*result.coefficients.CDi), residual:result.solverDiagnostics.absoluteResidualInfinity, backwardError:result.solverDiagnostics.relativeBackwardError, pivotProxy:result.solverDiagnostics.minimumRelativePivot, timingMs:result.timingMs, warnings:result.warnings, strips:result.strips.map(s=>({start:s.spanStartM,end:s.spanEndM,gamma:s.circulationM2PerS,liftPerSpan:s.liftPerSpanNPerM})) };
  results.push(row); console.log(JSON.stringify({spacing,fullSpan:2*halfSpan,panels:row.panels,CL:row.coefficients.CL,CDi:row.coefficients.CDi,CDiTrefftz:row.CDiTrefftz,elapsed:row.timingMs.total}));
}
writeFileSync('docs/validation/m7_5_span_extension.json',JSON.stringify({design:design.wing,reference,densityKgM3:1.225,speedMps:30,alphaRad:0.05,results},null,2)+'\n');
