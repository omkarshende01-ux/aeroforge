// Reproduce: npx vite-node scripts/m7_5Jones.ts
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
const rows=[];
for(const [ar,span,measuredPerDeg,theoreticalPerDeg,mach] of [[1,.3556,.029,.024,.11],[2,.508,.044,.042,.08],[3,.508,.057,.054,.07]] as const){
 const chord=span/ar,design=structuredClone(defaultDesign);design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:chord,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:span/2,chordM:chord,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:0}]};
 for(const [chordwise,halfSpan] of [[2,4],[4,8],[8,16]]){
  const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:['wing'] as 'wing'[],chordwisePanels:chordwise,spanwisePanelsPerSection:halfSpan,chordwiseSpacing:'uniform' as const,spanwiseSpacing:'uniform' as const},mesh=generateAnalysisMesh(design,configuration),reference={areaM2:span*chord,spanM:span,meanChordM:chord,momentPointM:[chord/4,0,0] as const},points=[];
  for(const alphaDeg of [-2,-1,0,1,2]){const conditions={densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(50,alphaDeg*Math.PI/180,0)!},r=analyzeVlm(mesh,design,conditions,reference);if(!r.coefficients||!r.solverDiagnostics)throw Error(r.warnings.join('; '));points.push({alphaDeg,CL:r.coefficients.CL,residual:r.solverDiagnostics.absoluteResidualInfinity,backwardError:r.solverDiagnostics.relativeBackwardError,pivotProxy:r.solverDiagnostics.minimumRelativePivot,warnings:r.warnings});}
  const slopePerDeg=points.reduce((s,p)=>s+p.alphaDeg*p.CL,0)/10,measured=measuredPerDeg*180/Math.PI,theoretical=theoreticalPerDeg*180/Math.PI,slope=slopePerDeg*180/Math.PI,error=Math.abs(slope-measured),tolerance=.15*measured+.0005*180/Math.PI;
  const row={ar,spanM:span,chordM:chord,geometry:design.wing,reference,configuration,panels:mesh.panels.length,machExperimental:mach,reynoldsExperimental:3000000,speedModelMps:50,densityModelKgM3:1.225,measuredPerDeg,theoreticalPerDeg,measuredPerRad:measured,theoreticalPerRad:theoretical,slopePerDeg,slopePerRad:slope,error,relativeError:error/measured,tolerance,status:ar===1?'applicability-only':error<=tolerance?'pass':'fail',points};rows.push(row);console.log(JSON.stringify({ar,panels:row.panels,slope,measured,error,relativeError:row.relativeError,status:row.status}));
 }
}
writeFileSync('docs/validation/m7_5_jones.json',JSON.stringify({source:'https://ntrs.nasa.gov/citations/19930087204',report:'NACA RM L52G18',printedPage:4,referenceValuesSource:'Owner visually inspected the original scan; the original PDF table was independently checked against the web-rendered text.',notes:'Smooth NACA 0012 rectangular wings, square tips, Reynolds 3 million; wall corrections applied; support-fairing interference uncorrected. Measurements rounded ±0.0005 per degree, not full uncertainty.',rows},null,2)+'\n');
