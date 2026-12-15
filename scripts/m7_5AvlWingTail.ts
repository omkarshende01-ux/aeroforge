// Run: npx vite-node scripts/m7_5AvlWingTail.ts; requires official AVL 3.52 in the documented temporary directory.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
const executable=join(process.env.TEMP!,'aeroforge-avl-validation','avl352.exe'),design=structuredClone(defaultDesign);
design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:2,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:5,chordM:2,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:0}]};
design.horizontalTail={modelVersion:1,lateralPositionM:0,verticalPositionM:0.4,incidenceDeg:0,stations:[{id:'tr',spanPositionM:0,chordM:1,leadingEdgeXM:5,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tt',spanPositionM:2,chordM:1,leadingEdgeXM:5,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'ts',fromStationId:'tr',toStationId:'tt',dihedralDeg:0}]};
const reference={areaM2:20,spanM:10,meanChordM:2,momentPointM:[.5,0,0] as const},rows=[];
for(const [chordwise,halfSpan] of [[2,4],[4,8],[8,16]]){
 const stem=`docs/validation/avl_matrix/wingtail_c${chordwise}_s${halfSpan}`,text=`Wing and horizontal tail\n0\n0 0 0\n20 2 10\n0.5 0 0\n0\nSURFACE\nWing\n${chordwise} 0 ${halfSpan} 0\nYDUPLICATE\n0\nSECTION\n0 0 0 2 0\nSECTION\n0 5 0 2 0\nSURFACE\nTail\n${chordwise} 0 ${halfSpan} 0\nYDUPLICATE\n0\nSECTION\n5 0 0.4 1 0\nSECTION\n5 2 0.4 1 0\n`;
 writeFileSync(stem+'.avl',text);
 for(const alphaDeg of [-2,0,2,4]){
  const command=`load ${stem}.avl\noper\na a ${alphaDeg}\nx\nft\n\nfs\n\n\nquit\n`,avl=spawnSync(executable,[],{input:command,encoding:'utf8',timeout:30000});if(avl.status!==0)throw new Error(avl.stderr);
  const raw=`${stem}_alpha${alphaDeg}.txt`;writeFileSync(raw,avl.stdout);
  const extract=(name:string)=>{const m=avl.stdout.match(new RegExp(`\\b${name}\\s*=\\s*([-+0-9.Ee]+)`));if(!m)throw new Error(`Missing ${name}`);return Number(m[1]);};
  const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:['wing','horizontal-tail'] as ('wing'|'horizontal-tail')[],chordwisePanels:chordwise,spanwisePanelsPerSection:halfSpan,chordwiseSpacing:'uniform' as const,spanwiseSpacing:'uniform' as const};
  const mesh=generateAnalysisMesh(design,configuration),result=analyzeVlm(mesh,design,{densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(30,alphaDeg*Math.PI/180,0)!},reference);if(!result.coefficients)throw new Error(result.warnings.join('; '));
  rows.push({alphaDeg,panels:mesh.panels.length,chordwise,fullSpan:2*halfSpan,reference,geometry:{wing:design.wing,tail:design.horizontalTail},aeroforge:result.coefficients,components:result.components,avl:{CL:extract('CLtot'),CDi:extract('CDind'),CDff:extract('CDff'),Cm:extract('Cmtot'),CY:extract('CYtot'),Cl:extract('Cltot'),Cn:extract('Cntot')},raw,input:stem+'.avl',warnings:result.warnings});
 }
}
const slopes=[32,128,512].map(panels=>{const cases=rows.filter(r=>r.panels===panels),negative=cases.find(r=>r.alphaDeg===-2)!,positive=cases.find(r=>r.alphaDeg===2)!;return {panels,aeroforgePerRad:(positive.aeroforge.CL-negative.aeroforge.CL)/(4*Math.PI/180),avlPerRad:(positive.avl.CL-negative.avl.CL)/(4*Math.PI/180)};});
writeFileSync('docs/validation/m7_5_avl_wingtail.json',JSON.stringify({rows,slopes},null,2)+'\n');console.log(JSON.stringify(slopes));
