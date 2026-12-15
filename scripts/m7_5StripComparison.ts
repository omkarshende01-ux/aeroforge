// Run: npx vite-node scripts/m7_5StripComparison.ts
import { readFileSync, writeFileSync } from 'node:fs';
const data=JSON.parse(readFileSync('docs/validation/avl_matrix/comparisons.json','utf8'));
const row=data.cases.find((c:{name:string;panels:number})=>c.name==='ar5'&&c.panels===64);
const raw=readFileSync(row.raw,'utf8');
const avl=raw.split(/\r?\n/).map(line=>line.trim().split(/\s+/)).filter(fields=>fields.length===15&&/^\d+$/.test(fields[0])&&fields.slice(1).every(x=>Number.isFinite(Number(x)))).map(fields=>({y:Number(fields[2]),chord:Number(fields[4]),cl:Number(fields[9])}));
if(avl.length!==16)throw new Error('Expected 16 AVL strip rows, found '+avl.length);
const q=.5*1.225*30**2;
const pairs=row.aeroforgeStrips.map((s:{start:number;end:number;liftPerSpan:number})=>{const y=(s.start+s.end)/2;const a=avl.find(x=>Math.abs(x.y-y)<1e-6);if(!a)throw new Error('Unmatched AVL strip '+y);const avlNPerM=q*a.chord*a.cl;return {y,width:s.end-s.start,aeroNPerM:s.liftPerSpan,avlNPerM,difference:s.liftPerSpan-avlNPerM,normalisedDifference:(s.liftPerSpan-avlNPerM)/q};});
const rms=Math.sqrt(pairs.reduce((sum:number,p:{difference:number})=>sum+p.difference**2,0)/pairs.length),maximum=Math.max(...pairs.map((p:{difference:number})=>Math.abs(p.difference))),integrated=pairs.reduce((sum:number,p:{difference:number;width:number})=>sum+p.difference*p.width,0);
writeFileSync('docs/validation/m7_5_strip_comparison.json',JSON.stringify({case:'AR5 4x16 alpha=0.05 rad',method:'AVL local cl times chord times dynamic pressure; nearest exact strip center; AVL cl rounded to 4 decimal places. AeroForge allocated strip forces include connector contributions.',dynamicPressurePa:q,rmsNPerM:rms,maximumNPerM:maximum,integratedDifferenceN:integrated,pairs},null,2)+'\n');
console.log(JSON.stringify({strips:pairs.length,rmsNPerM:rms,maximumNPerM:maximum,integratedDifferenceN:integrated}));
