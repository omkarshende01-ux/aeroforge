// Run: npx vite-node scripts/m7_5JonesRefine.ts
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
const rows=[];
for(const ar of [2,3]){const span=.508,chord=span/ar,design=structuredClone(defaultDesign);design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:chord,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:span/2,chordM:chord,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:0}]};
 const angles=ar===2?[-2,2,2.1,4.3,6.4]:[-2,2,2.1,4.2,6.3];
 for(const [chordwise,halfSpan] of [[4,16],[4,32],[4,64],[4,80],[2,32],[8,32],[16,32]]){
  const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:['wing'] as 'wing'[],chordwisePanels:chordwise,spanwisePanelsPerSection:halfSpan,chordwiseSpacing:'uniform' as const,spanwiseSpacing:'uniform' as const},mesh=generateAnalysisMesh(design,configuration),reference={areaM2:span*chord,spanM:span,meanChordM:chord,momentPointM:[chord/4,0,0] as const};
  for(const alphaDeg of angles){const result=analyzeVlm(mesh,design,{densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(50,alphaDeg*Math.PI/180,0)!},reference);if(!result.coefficients||!result.solverDiagnostics)throw Error(result.warnings.join('; '));const row={ar,alphaDeg,panels:mesh.panels.length,chordwise,fullSpan:halfSpan*2,configuration,reference,coefficients:result.coefficients,residual:result.solverDiagnostics.absoluteResidualInfinity,backwardError:result.solverDiagnostics.relativeBackwardError,pivotProxy:result.solverDiagnostics.minimumRelativePivot,timingMs:result.timingMs,warnings:result.warnings};rows.push(row);console.log(JSON.stringify({ar,alphaDeg,panels:row.panels,chordwise,fullSpan:row.fullSpan,CL:row.coefficients.CL,Cm:row.coefficients.Cm,CDi:row.coefficients.CDi,elapsed:row.timingMs.total}));}
 }
}
writeFileSync('docs/validation/m7_5_jones_refinement.json',JSON.stringify({method:'neutral NACA 0012 mean surface; uniform spacing; V=50 m/s, rho=1.225 kg/m³; fixed +x wake; quarter-chord reference',rows},null,2)+'\n');
