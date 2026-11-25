import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {runBatch,pool} from '../scripts/run_spad_batch.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

test('conditional moments pool by hit count, including between-block variance',()=>{
  const row={biasV:5,trials:5,notStarted:0,censored:0};
  const result=pool([{...row,hits:2,misses:3,meanTimePs:2,jitterPs:1},{...row,hits:1,misses:4,meanTimePs:8,jitterPs:null}]);
  assert.equal(result.meanTimePs,4);assert.ok(Math.abs(result.jitterPs-Math.sqrt(26/3))<1e-12);
  assert.equal(result.pb,.3);
});
test('interrupted batch resumes without counting or resampling completed blocks twice',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'spad-batch-'));
  try{
    const p={...spadExamples()[0].input,trials:7,biasesV:[4,5],impactIonization:false};
    await assert.rejects(runBatch(p,dir,3,{onBlock:()=>{throw Error('intentional pause');}}),/intentional pause/);
    let created=0;const result=await runBatch(p,dir,3,{onBlock:()=>created++});
    assert.equal(created,5);assert.ok(result.profile.every(r=>r.trials===7&&r.misses===7));
    assert.deepEqual(await runBatch(p,dir,3,{onBlock:()=>assert.fail('duplicate block')}),result);
    assert.deepEqual(JSON.parse(await readFile(path.join(result.directory,'summary.json'),'utf8')),result);
  }finally{await rm(dir,{recursive:true,force:true});}
});
