import {mkdir,writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {meanAndSEM} from '../core/bulk-transport.mjs';
import {wilson} from '../core/first-ionization.mjs';
import {bulkSweepExamples} from '../web/fullband-presets.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

const mode=process.argv[2],dir=new URL(process.argv[3]==='verify'?'../research/fig8-continuation/final-engine/':'../research/fig8-continuation/',import.meta.url);
await mkdir(dir,{recursive:true});
const bulk=bulkSweepExamples().find(e=>e.id==='bulk_s14_gamma_velocity').input;
const spad=spadExamples().find(e=>e.id==='dolgos_gamma_fb_55').input;
const cases=mode==='velocity'?[[2e5,8],[4e5,8],[6e5,8],[4e5,16]]:mode==='spad'?[[6.7,0]]:null;
if(!cases)throw Error('Use velocity or spad.');
for(const [field,ps] of cases){
  const blocks=[],seeds=[42,43,44,45];
  for(const seed of seeds){
    const p=mode==='velocity'?{...bulk,fieldVpm:field,trials:2,seed,maxTimeS:ps*1e-12,warmupS:5e-12,maxRuntimeMs:105000}:
      {...spad,biasesV:[field],trials:1,seed,maxRuntimeMs:105000};
    delete p.fieldValuesVpm;
    const r=await execute({operation:p.model,input:p},{persist:false});
    blocks.push({input:p,run:r.run,status:r.status,replicas:r.replicas,profile:r.profile,materialSHA256:r.diagnostics.materialSHA256});
    console.log(mode,field,ps,seed,r.status);
  }
  let summary;
  if(mode==='velocity'){
    const rows=blocks.flatMap(r=>r.replicas),complete=rows.filter(r=>r.complete);
    summary={completed:complete.length,requested:rows.length,velocity:meanAndSEM(rows.length===complete.length?complete.map(r=>r.driftSpeedMps):[])};
  }else{
    const rows=blocks.map(b=>b.profile[0]),hits=rows.reduce((s,r)=>s+r.hits,0),misses=rows.reduce((s,r)=>s+r.misses,0),n=rows.length;
    summary={hits,misses,censored:n-hits-misses,pb:hits+misses===n?hits/n:null,interval95:hits+misses===n?wilson(hits,n):null};
  }
  await writeFile(new URL([mode,field,ps].join('-')+'.json',dir),JSON.stringify({summary,blocks},null,2)+'\n');
}
