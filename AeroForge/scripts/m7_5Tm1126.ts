// Reproduce: npx vite-node scripts/m7_5Tm1126.ts
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { calculateWingReferenceProperties } from '../src/engineering/wingGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';

const cases=[{wing:'No.5',quarterSweepDeg:0,points:[[5.7,0.42],[11.4,0.83]]},{wing:'No.9',quarterSweepDeg:35,points:[[5.8,0.39],[11.6,0.74]]}] as const;
const rows=[];
for(const test of cases){
 const semiSpan=0.75,root=0.4,tip=0.2;
 // x_LE,tip + c_tip/4 = x_LE,root + c_root/4 + semispan*tan(sweep_c/4)
 const xTip=semiSpan*Math.tan(test.quarterSweepDeg*Math.PI/180)+(root-tip)/4;
 const leadSweepDeg=Math.atan2(xTip,semiSpan)*180/Math.PI;
 const design=structuredClone(defaultDesign);design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:root,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:semiSpan,chordM:tip,leadingEdgeXM:xTip,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:0}]};
 const wing=calculateWingReferenceProperties(design.wing); if(Math.abs(wing.projectedAreaM2-.45)>1e-12||Math.abs(wing.totalSpanM-1.5)>1e-12)throw new Error('Reference geometry mismatch');
 const reference={areaM2:.45,spanM:1.5,meanChordM:wing.meanAerodynamicChordM,momentPointM:[0,0,0] as const};
 for(const [alphaDeg,measured] of test.points)for(const [chordwise,halfSpan] of [[2,4],[4,8],[8,16]]){
  const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:['wing'] as 'wing'[],chordwisePanels:chordwise,spanwisePanelsPerSection:halfSpan,chordwiseSpacing:'uniform' as const,spanwiseSpacing:'uniform' as const};
  const mesh=generateAnalysisMesh(design,configuration),conditions={densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(50,alphaDeg*Math.PI/180,0)!};
  const result=analyzeVlm(mesh,design,conditions,reference);if(!result.total||!result.coefficients||!result.solverDiagnostics)throw new Error(result.warnings.join('; '));
  const normal=result.total.forceN[2]/(0.5*conditions.densityKgM3*50**2*reference.areaM2),absoluteError=Math.abs(normal-measured),tolerance=.15*measured+.005;
  const row={wing:test.wing,quarterSweepDeg:test.quarterSweepDeg,leadSweepDeg,xTip,geometry:design.wing,reference,conditions,configuration,panels:mesh.panels.length,alphaDeg,measuredNormal:measured,normal,CL:result.coefficients.CL,absoluteError,relativeError:absoluteError/measured,screeningTolerance:tolerance,status:alphaDeg<10?(absoluteError<=tolerance?'pass':'fail'):'applicability-only',diagnostics:result.solverDiagnostics,warnings:result.warnings,timingMs:result.timingMs};
  rows.push(row);console.log(JSON.stringify({wing:row.wing,alphaDeg,panels:row.panels,normal,CL:row.CL,measured,error:absoluteError,status:row.status}));
 }
}
writeFileSync('docs/validation/m7_5_tm1126.json',JSON.stringify({source:'https://ntrs.nasa.gov/citations/20050019620',printedPages:'2–3',measurement:'pressure-integrated normal-force coefficient',reportedReynoldsApprox:1000000,notes:'Two geometries from one publication; ±0.005 is rounding only, not measurement uncertainty.',rows},null,2)+'\n');
const chosen=rows.filter(r=>r.panels===256),marks=chosen.map((r,i)=>{const x=80+i*110,yMeasured=210-180*r.measuredNormal,yComputed=210-180*r.normal;return `<circle cx="${x}" cy="${yMeasured}" r="5" fill="#c43c31"/><circle cx="${x+12}" cy="${yComputed}" r="5" fill="#235aa6"/><text x="${x-25}" y="230">${r.wing} ${r.alphaDeg}°</text>`;}).join('');
writeFileSync('docs/validation/m7_5_tm1126.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="540" height="250"><rect width="100%" height="100%" fill="white"/><text x="20" y="20">TM 1126 normal coefficient: measured (red), 256 panels (blue)</text><path d="M55 30 V210 H520" stroke="black" fill="none"/><text x="10" y="35">1.0</text><text x="18" y="210">0</text>${marks}</svg>`);
