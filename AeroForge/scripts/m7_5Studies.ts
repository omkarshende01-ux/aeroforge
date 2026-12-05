// Run: npx vite-node scripts/m7_5Studies.ts
import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { calculateWingReferenceProperties } from '../src/engineering/wingGeometry';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';

const rows=[];
const cases=[...['taper:1','taper:0.75','taper:0.5','taper:0.25','sweep:0','sweep:15','sweep:30','dihedral:0','dihedral:5','dihedral:10','twist:0','twist:-2','twist:-4','tail:-2','tail:0','tail:2','beta:-4','beta:-2','beta:0','beta:2','beta:4']];
for(const item of cases){
 const [parameter, raw]=item.split(':'); const value=Number(raw), design=structuredClone(defaultDesign); const full=parameter==='tail'||parameter==='beta';
 if(!full){const taper=parameter==='taper'?value:1;const root=4/(1+taper),tip=root*taper;design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:root,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:5,chordM:tip,leadingEdgeXM:parameter==='sweep'?5*Math.tan(value*Math.PI/180):0,geometricTwistDeg:parameter==='twist'?value:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:parameter==='dihedral'?value:0}]};}
 if(parameter==='tail')design.horizontalTail.incidenceDeg=value;
 const wing=calculateWingReferenceProperties(design.wing),reference={areaM2:wing.projectedAreaM2,spanM:wing.totalSpanM,meanChordM:wing.meanAerodynamicChordM,momentPointM:[0,0,0] as const};
 const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:full?['wing','horizontal-tail','vertical-tail'] as ('wing'|'horizontal-tail'|'vertical-tail')[]:['wing'] as 'wing'[],chordwisePanels:4,spanwisePanelsPerSection:4};
 const mesh=generateAnalysisMesh(design,configuration),conditions={densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(50,4*Math.PI/180,(parameter==='beta'?value:0)*Math.PI/180)!};
 const result=analyzeVlm(mesh,design,conditions,reference);if(!result.coefficients)throw new Error(item+': '+result.warnings.join('; '));
 rows.push({parameter,value,geometry:design,reference,conditions,configuration,panels:mesh.panels.length,coefficients:result.coefficients,components:result.components,strips:result.strips?.map(s=>({surface:s.surfaceId,y:(s.spanStartM+s.spanEndM)/2,gamma:s.circulationM2PerS,liftPerSpan:s.liftPerSpanNPerM})),warnings:result.warnings});
 console.log(JSON.stringify({parameter,value,panels:mesh.panels.length,coefficients:result.coefficients}));
}
writeFileSync('docs/validation/m7_5_studies.json',JSON.stringify({cases:rows},null,2)+'\n');
const chart=(parameter:string,index:number)=>{const points=rows.filter(r=>r.parameter===parameter);const xs=points.map(r=>r.value), ys=points.map(r=>r.coefficients.CL);const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);const line=points.map(r=>`${45+index*250+180*(r.value-xmin)/(xmax-xmin||1)},${180-120*(r.coefficients.CL-ymin)/(ymax-ymin||1)}`).join(' ');return `<text x="${45+index*250}" y="30">${parameter}: CL ${ymin.toFixed(3)}–${ymax.toFixed(3)}</text><polyline points="${line}" fill="none" stroke="#135b99"/><text x="${45+index*250}" y="210">${xmin} to ${xmax} (input units)</text>`};
writeFileSync('docs/validation/m7_5_studies.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="1020" height="240"><rect width="100%" height="100%" fill="white"/>${['taper','sweep','dihedral','twist'].map(chart).join('')}</svg>`);
