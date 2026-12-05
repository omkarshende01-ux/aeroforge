// Run: npx vite-node scripts/m7_5AvlSlopes.ts
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
const executable=join(process.env.TEMP!,'aeroforge-avl-validation','avl352.exe'),design=structuredClone(defaultDesign);
design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:2,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:5,chordM:2,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:0}]};
const rows=[];
for(const [chordwise,halfSpan] of [[2,4],[4,8],[8,16]])for(const angle of [-2,0,2,4]){
 const stem=`docs/validation/avl_matrix/ar5_c${chordwise}_s${2*halfSpan}`, command=`load ${stem}.avl\noper\na a ${angle}\nx\nft\n\n\nquit\n`;
 const avl=spawnSync(executable,[],{input:command,encoding:'utf8',timeout:30000});if(avl.status!==0)throw new Error(avl.stderr);const match=avl.stdout.match(/\bCLtot\s*=\s*([-+0-9.Ee]+)/);if(!match)throw new Error('Missing AVL CL');
 const raw=`${stem}_alpha${angle}.txt`;writeFileSync(raw,avl.stdout);
 const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:['wing'] as 'wing'[],chordwisePanels:chordwise,spanwisePanelsPerSection:halfSpan,chordwiseSpacing:'uniform' as const,spanwiseSpacing:'uniform' as const},mesh=generateAnalysisMesh(design,configuration);
 const result=analyzeVlm(mesh,design,{densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(30,angle*Math.PI/180,0)!},{areaM2:20,spanM:10,meanChordM:2,momentPointM:[0.5,0,0]});if(!result.coefficients)throw new Error(result.warnings.join('; '));
 rows.push({panels:mesh.panels.length,angleDeg:angle,CL:result.coefficients.CL,avlCL:Number(match[1]),raw});
}
const slopes=[16,64,256].map(panels=>{const cases=rows.filter(r=>r.panels===panels),negative=cases.find(r=>r.angleDeg===-2)!,positive=cases.find(r=>r.angleDeg===2)!;return {panels,aeroforgePerRad:(positive.CL-negative.CL)/(4*Math.PI/180),avlPerRad:(positive.avlCL-negative.avlCL)/(4*Math.PI/180)};});
writeFileSync('docs/validation/m7_5_avl_slopes.json',JSON.stringify({rows,slopes},null,2)+'\n');console.log(JSON.stringify(slopes));
