import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

const examples=spadExamples(),fb=examples.find(e=>e.input.model==='spad_fb').input;
const rows=[];
for(const {input:scan} of examples.filter(e=>e.input.model==='spad_rpl')){
  for(const biasV of scan.biasesV){
    const input={...fb,widthM:scan.widthM,biasesV:[biasV],trials:10000,maxRuntimeMs:3000};
    const result=await execute({operation:input.model,input},{persist:false});
    const row=result.profile[0];
    assert.equal(row.hits+row.misses+row.censoredAfterStart,row.started);
    assert.equal(row.started+row.notStarted,10000);
    if(row.censored)assert.equal(row.pb,null);
    rows.push({input,profile:row,status:result.status,run:result.run,materialSHA256:result.diagnostics.materialSHA256});
  }
  console.log(Math.round(scan.widthM*1e9)+' nm checked');
}
assert.equal(rows.length,24);
await writeFile(new URL('../research/spad-fullband-attempt.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
console.log(Object.fromEntries(['trials','started','notStarted','censoredAfterStart','hits','misses'].map(k=>[k,rows.reduce((s,r)=>s+r.profile[k],0)])));
