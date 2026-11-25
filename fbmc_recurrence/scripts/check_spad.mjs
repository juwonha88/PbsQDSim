import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

const records=[];
for(const example of spadExamples()){
  const input=example.input;
  const result=await execute({operation:input.model,input},{persist:false});
  for(const row of result.profile){
    assert.equal(row.hits+row.misses+row.censored,input.trials);
    if(input.model==='spad_rpl')assert.equal(row.censored,0);
  }
  console.log(example.id,result.status,result.summary, result.profile.map(r=>r.hits));
  records.push({id:example.id,input,summary:result.summary,profile:result.profile,diagnostics:result.diagnostics,run:result.run});
}
assert.equal(records.filter(r=>r.input.model==='spad_rpl').reduce((s,r)=>s+r.summary.trials,0),240000);
await writeFile(new URL('../research/spad-runs.json',import.meta.url),JSON.stringify(records,null,2)+'\n');
