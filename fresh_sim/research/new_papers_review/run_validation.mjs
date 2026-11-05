import {readFile,writeFile} from 'node:fs/promises';import{createHash}from'node:crypto';
import {coefficient,multiplication,noiseFromGains} from '../../core/local.mjs';import {runAvalanche} from '../../core/path.mjs';import {bulkToEnabled} from '../../core/nonlocal.mjs';
const here=new URL('./',import.meta.url),c=JSON.parse(await readFile(new URL('cases.json',here),'utf8')),ref=JSON.parse(await readFile(new URL('reference_points.json',here),'utf8'));
const result=[];
for(const r of ref.cases){
 const rows=r.points.map(p=>{
  let predicted,pixelError,tolerance;
  if(r.paper==='high_gain'){predicted=noiseFromGains(p.M,1+r.k*(p.M-1)).Fe;pixelError=(predicted-p.reference)*r.axisHeight/r.ySpan;tolerance=p.pixelHalfWidth+3;}
  else {const params=r.paper==='mqw'?c.mqw[r.sample][r.carrier]:c.lowNoise[p.fieldV_m<5e7?'low':'high'][r.carrier];predicted=coefficient(p.fieldV_m,params)/100;pixelError=Math.log10(predicted/p.referenceCm)*r.axisHeight/r.logDecades;tolerance=p.pixelHalfWidth+3;}
  const reference=p.reference??p.referenceCm;return{...p,predicted,relativeError:predicted/reference-1,pixelError,pixelTolerance:tolerance,withinEnvelope:Math.abs(pixelError)<=tolerance};
 });
 result.push({...r,points:rows,metrics:{count:rows.length,passCount:rows.filter(p=>p.withinEnvelope).length,maxRelativeError:Math.max(...rows.map(p=>Math.abs(p.relativeError))),meanRelativeError:rows.reduce((s,p)=>s+Math.abs(p.relativeError),0)/rows.length},status:rows.length>0&&rows.every(p=>p.withinEnvelope)?'within_graphical_envelope':'not_reproduced_or_insufficient_reference'});
}
// Published QW40 threshold energies: test the existing equal-reset shifted-exponential RPL.
// These are source-parameter checks, not a new MQW band-structure model or a fit.
const q=c.mqw.QW40,rpl=[];
for(const field of [2.8e7,3.0e7,3.2e7,3.4e7,3.6e7,3.75e7,3.85e7,3.95e7,4e7]){
 const alpha=coefficient(field,q.electron),beta=coefficient(field,q.hole),de=2.5/field,dh=3/field;
 const branches=[];
 for(const interpretation of ['bulk_to_enabled','direct_enabled_sensitivity']){
  let ae,bh;try{ae=interpretation==='bulk_to_enabled'?bulkToEnabled(alpha,de):alpha;bh=interpretation==='bulk_to_enabled'?bulkToEnabled(beta,dh):beta;}catch(e){branches.push({interpretation,error:e.message});continue;}
  const seeds=[];for(let i=0;i<8;i++){
   const out=runAvalanche({rateElectron:ae,rateHole:bh,deadElectron:de,deadHole:dh,width:q.widthM,trials:1000,seed:20261104+i,maxEvents:2000},'electron');seeds.push(out);
  }
  branches.push({interpretation,rateElectron:ae,rateHole:bh,seeds,M:seeds.some(s=>s.mean===null)?null:seeds.reduce((s,r)=>s+r.mean,0)/seeds.length,F:seeds.some(s=>s.F===null)?null:seeds.reduce((s,r)=>s+r.F,0)/seeds.length});
 }
 rpl.push({fieldV_m:field,alpha,beta,deadElectron:de,deadHole:dh,local:multiplication(alpha,beta,q.widthM),branches});
}
const ledger=JSON.parse(await readFile(new URL('mqw_core_changes.json',here),'utf8')),intact=[];
for(const[name,hash]of Object.entries(c.coreBaseline)){const actual=createHash('sha256').update(await readFile(new URL('../../core/'+name,here))).digest('hex'),change=ledger.changes[name];if(actual!==hash&&!(change?.before===hash&&change?.after===actual))throw Error('Unrecorded scientific core change: '+name);if(actual===hash)intact.push(name);}
const output={date:new Date().toISOString(),fittingPerformed:false,coreFilesUnchanged:intact.length,approvedCoreChanges:ledger,comparisons:result,mqw40Rpl:rpl,lowNoiseLocalBound:{M:20,minimumForNonnegativeK:noiseFromGains(20,1).Fe,reportedMeasuredUpperBound:1.3,verdict:'local_model_cannot_reproduce_measurement_for_any_nonnegative_k'}};
await writeFile(new URL('comparison.json',here),JSON.stringify(output,null,2));
console.log(JSON.stringify(result.map(r=>({id:r.id,...r.metrics,status:r.status})),null,2));console.log('RPL:',JSON.stringify(rpl.map(r=>({field:r.fieldV_m,branches:r.branches.map(b=>({mode:b.interpretation,M:b.M,F:b.F}))})),null,2));
