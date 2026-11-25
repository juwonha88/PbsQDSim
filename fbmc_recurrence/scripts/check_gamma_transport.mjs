import {writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {bulkSweepExamples} from '../web/fullband-presets.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

const id=process.argv[2];
const example=[...bulkSweepExamples(),...spadExamples()].find(e=>e.id===id);
if(!example?.input.gammaAngularDivisions)throw Error('Select an analytic Γ preset ID.');
const input=structuredClone(example.input);
const field=process.argv[3];
if(field!==undefined){
  if(!input.fieldValuesVpm?.includes(Number(field)))throw Error('Use a field from the bulk preset.');
  delete input.fieldValuesVpm;
  Object.assign(input,{fieldVpm:Number(field),warmupS:5e-12,maxTimeS:input.pathMeasurement?15e-12:8e-12,trials:input.pathMeasurement?1:16,maxSteps:30000,maxRuntimeMs:105000});
}
if(process.argv[4]==='blocks'){
  if(!field||input.pathMeasurement||input.model!=='bulk_transport')throw Error('Blocked run requires a velocity field.');
  const {meanAndSEM}=await import('../core/bulk-transport.mjs');
  const blocks=[];
  for(const seed of [42,43,44,45]){
    const r=await execute({operation:input.model,input:{...input,trials:4,seed}},{persist:false});
    blocks.push({input:r.input,run:r.run,replicas:r.replicas,status:r.status,diagnostics:r.diagnostics});
  }
  const replicas=blocks.flatMap(b=>b.replicas),complete=replicas.filter(r=>r.complete);
  const summary={completed:complete.length,requested:16,velocity:meanAndSEM(complete.length===16?complete.map(r=>r.driftSpeedMps):[])};
  await writeFile(new URL('../research/'+id+'_8ps_blocks_'+field+'.json',import.meta.url),JSON.stringify({id,blocks,summary},null,2)+'\n');
  console.log(summary);
  process.exit(0);
}
if(process.argv[4]==='replicas'){
  if(!input.pathMeasurement||!field)throw Error('Use a field from a Fig. 8 preset.');
  const records=[];
  for(const seed of [42,43,44,45]){
    const request={...input,seed};
    const r=await execute({operation:input.model,input:request},{persist:false});
    records.push({input:request,run:r.run,profile:r.profile[0],replica:r.runs[0].replicas[0]});
  }
  const completed=records.filter(r=>r.replica.complete).length;
  const intervals=records.reduce((s,r)=>s+(r.replica.count??0),0);
  const distance=records.reduce((s,r)=>s+(r.replica.chord??0),0);
  const coefficientPerCm=completed===records.length&&intervals&&distance>0?intervals/distance/100:null;
  const summary={completed,requested:records.length,intervals,coefficientPerCm};
  await writeFile(new URL('../research/'+id+'_15ps_replicas_'+field+'.json',import.meta.url),JSON.stringify({summary,records},null,2)+String.fromCharCode(10));
  console.log(summary);
  process.exit(0);
}
const result=await execute({operation:input.model,input},{persist:false});
const record={id,input,status:result.status,run:result.run,profile:result.profile,diagnostics:result.diagnostics};
if(result.summary)record.summary=result.summary;
if(result.runs)record.runs=result.runs.map(r=>({fieldVpm:r.fieldVpm??r.input.fieldVpm,replicas:r.replicas,gamma:r.gamma??r.diagnostics?.gamma}));
await writeFile(new URL('../research/'+id+(field?'_'+(input.pathMeasurement?'15ps':'8ps')+'_'+field:'')+'.json',import.meta.url),JSON.stringify(record,null,2)+'\n');
console.log(JSON.stringify(record.profile??record.summary));
