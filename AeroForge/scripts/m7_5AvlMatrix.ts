// Run from project root: npx vite-node scripts/m7_5AvlMatrix.ts
// Requires the official AVL 3.52 executable in %TEMP%/aeroforge-avl-validation/avl352.exe.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
import { calculateWingReferenceProperties } from '../src/engineering/wingGeometry';
import { planarWakeDrag } from '../src/validation/trefftzReference';

const executable = join(process.env.TEMP!, 'aeroforge-avl-validation', 'avl352.exe');
if (!existsSync(executable)) throw new Error('Download the official MIT AVL 3.52 Windows executable to ' + executable);
const folder = 'docs/validation/avl_matrix'; mkdirSync(folder, { recursive: true });
const rows = [];
for (const [name, ar, taper] of [['ar2',2,1],['ar5',5,1],['ar8',8,1],['ar12',12,1],['taper05',5,0.5]] as const) for (const [chordwise, halfSpan] of [[2,4],[4,8],[8,16]]) {
  const root=2, tip=root*taper, span=ar*(root+tip)/2, area=span*(root+tip)/2;
  const design=structuredClone(defaultDesign); design.wing={modelVersion:2,symmetry:'symmetric',verticalPositionM:0,stations:[{id:'root',spanPositionM:0,chordM:root,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'},{id:'tip',spanPositionM:span/2,chordM:tip,leadingEdgeXM:0,geometricTwistDeg:0,airfoilId:'NACA 0012'}],sections:[{id:'section',fromStationId:'root',toStationId:'tip',dihedralDeg:0}]};
  const wing=calculateWingReferenceProperties(design.wing), reference={areaM2:area,spanM:span,meanChordM:wing.meanAerodynamicChordM,momentPointM:[0.5,0,0] as const};
  const configuration={...DEFAULT_ANALYSIS_MESH_CONFIGURATION,surfaceIds:['wing'] as 'wing'[],chordwisePanels:chordwise,spanwisePanelsPerSection:halfSpan,chordwiseSpacing:'uniform' as const,spanwiseSpacing:'uniform' as const};
  const mesh=generateAnalysisMesh(design,configuration), result=analyzeVlm(mesh,design,{densityKgM3:1.225,freestreamVelocityMps:freestreamVelocityAircraftAxes(30,0.05,0)!},reference);
  if(!result.coefficients || !result.strips) throw new Error(result.warnings.join('; '));
  const stem=`${folder}/${name}_c${chordwise}_s${2*halfSpan}`, avl=`${name}\n0.0\n0 0 0.0\n${area} ${reference.meanChordM} ${span}\n0.5 0 0\n0.0\nSURFACE\nWing\n${chordwise} 0.0 ${halfSpan} 0.0\nYDUPLICATE\n0.0\nSECTION\n0 0 0 ${root} 0\nSECTION\n0 ${span/2} 0 ${tip} 0\n`;
  writeFileSync(stem+'.avl',avl);
  // Capture screen output to avoid AVL overwrite prompts on repeat runs.
  const command=`load ${stem}.avl\noper\na a 2.864788975654116\nx\nft\n\nfs\n\n\nquit\n`;
  const processResult=spawnSync(executable,[],{input:command,encoding:'utf8',timeout:30000});
  if(processResult.status!==0) throw new Error(`AVL execution failed ${stem}: ${processResult.stderr}`);
  writeFileSync(stem+'.txt',processResult.stdout);
  const extract=(label:string)=>{const m=processResult.stdout.match(new RegExp(`\\b${label}\\s*=\\s*([-+0-9.Ee]+)`));if(!m) throw new Error(`Missing ${label} in ${stem}`);return Number(m[1]);};
  const avlValues={CL:extract('CLtot'),CDi:extract('CDind'),CDff:extract('CDff'),Cm:extract('Cmtot')};
  rows.push({name,aspectRatio:ar,taper,chordwise,fullSpan:2*halfSpan,panels:mesh.panels.length,geometry:design.wing,reference,configuration,alphaRad:0.05,aeroforge:result.coefficients,aeroforgeStrips:result.strips.map(s=>({start:s.spanStartM,end:s.spanEndM,gamma:s.circulationM2PerS,liftPerSpan:s.liftPerSpanNPerM})),aeroforgeFarCDi:planarWakeDrag(result.strips,1.225)/(0.5*1.225*30**2*area),avl:avlValues,raw:stem+'.txt',input:stem+'.avl',warnings:result.warnings});
  console.log(JSON.stringify({name,panels:mesh.panels.length,aeroforge:result.coefficients,avl:avlValues}));
}
writeFileSync(folder+'/comparisons.json',JSON.stringify({avlVersion:'3.52',avlSHA256:'443520d255408491222a8df9060bd000f78da95a68845a2f6efdbc67e203f07a',cases:rows},null,2)+'\n');
