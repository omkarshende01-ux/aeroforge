// Run after m7_5JonesRefine.ts: npx vite-node scripts/m7_5JonesRefineSummary.ts
import { readFileSync, writeFileSync } from 'node:fs';
const input=JSON.parse(readFileSync('docs/validation/m7_5_jones_refinement.json','utf8'));
const result=[];
for(const ar of [2,3])for(const alphaDeg of (ar===2?[2.1,4.3,6.4]:[2.1,4.2,6.3]))for(const sequence of ['span','chord']){
 const rows=input.rows.filter((r:{ar:number;alphaDeg:number;chordwise:number;fullSpan:number})=>r.ar===ar&&r.alphaDeg===alphaDeg&&(sequence==='span'?r.chordwise===4:r.fullSpan===64)).sort((a:{panels:number},b:{panels:number})=>a.panels-b.panels);
 if(rows.length!==4)throw Error(`Missing ${ar}/${alphaDeg}/${sequence} cases`);
 const values=rows.map((r:{panels:number;coefficients:{CL:number;CDi:number;Cm:number}},i:number)=>({panels:r.panels,...r.coefficients,changes:i===0?null:Object.fromEntries((['CL','CDi','Cm'] as const).map(key=>[key,{absolute:r.coefficients[key]-rows[i-1].coefficients[key],relative:Math.abs((r.coefficients[key]-rows[i-1].coefficients[key])/rows[i-1].coefficients[key])}]))}));
 const last=values.slice(-2);result.push({ar,alphaDeg,sequence,values,CLcriterion:last.every((v:{changes:{CL:{relative:number}}})=>v.changes.CL.relative<.01),CDicriterion:last.every((v:{changes:{CDi:{relative:number}}})=>v.changes.CDi.relative<.03)});
}
const slopes=[];for(const ar of [2,3])for(const configuration of [[4,32],[4,64],[4,128],[4,160],[2,64],[8,64],[16,64]]){const [chordwise,fullSpan]=configuration,cases=input.rows.filter((r:{ar:number;chordwise:number;fullSpan:number;alphaDeg:number})=>r.ar===ar&&r.chordwise===chordwise&&r.fullSpan===fullSpan&&Math.abs(r.alphaDeg)===2),pos=cases.find((r:{alphaDeg:number})=>r.alphaDeg===2),neg=cases.find((r:{alphaDeg:number})=>r.alphaDeg===-2);if(!pos||!neg)throw Error('Missing slope points');slopes.push({ar,chordwise,fullSpan,slopePerRad:(pos.coefficients.CL-neg.coefficients.CL)/(4*Math.PI/180)});}
writeFileSync('docs/validation/m7_5_jones_refinement_summary.json',JSON.stringify({result,slopes},null,2)+'\n');console.log(JSON.stringify(result.map(r=>({ar:r.ar,alpha:r.alphaDeg,sequence:r.sequence,CL:r.CLcriterion,CDi:r.CDicriterion,last:r.values.at(-1)}))));
