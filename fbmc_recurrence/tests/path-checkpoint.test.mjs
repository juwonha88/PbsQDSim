import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bulkSweepExamples} from '../web/fullband-presets.mjs';
import {runBulkPaths} from '../core/bulk-paths.mjs';
import {checkpointedPaths} from '../core/path-checkpoint.mjs';

const base=bulkSweepExamples().find(e=>e.id==='bulk_s14_hole_15ps').input;
// Numerical replay fixture; high initial energy makes multiple II events cheap.
const input={...base,phonons:false,initialEnergyEv:4,fieldVpm:2e7,maxTimeS:1e-12,warmupS:0,seed:43};
test('interrupt in the middle of a flight after a measured interval; resume preserves every event distance and time',()=>{
  const full=runBulkPaths(input),births=[];
  const eventBirth=value=>({time:value.lineage.t,x:value.flight.state.x,random:value.randomState});
  runBulkPaths(input,{every:13,save:value=>{if(value.flight.steps===0)births.push(eventBirth(value));}});
  let saved;
  const replayBirths=[];
  const stop=runBulkPaths(input,{every:13,save:value=>{
    if(value.flight.steps===0)replayBirths.push(eventBirth(value));
    if(value.lineage.count>=1&&value.flight.steps>=13){
      saved=JSON.parse(JSON.stringify(value));throw Error('test_interrupt');
    }
  }});
  assert.equal(stop.profile[0].coefficientPerCm,null);
  assert.equal(stop.profile[0].censorReasons,'test_interrupt');
  const resumed=runBulkPaths(input,{saved,every:13,save:value=>{if(value.flight.steps===0)replayBirths.push(eventBirth(value));}});
  assert.equal(births.length,1+full.profile[0].events);
  assert.deepEqual(replayBirths,births);
  assert.ok(resumed.profile[0].intervals>=2);
  assert.deepEqual(resumed.profile,full.profile);
  assert.deepEqual(resumed.runs[0].replicas,full.runs[0].replicas);
});
test('disk checkpoints survive reload; input or implementation changes isolate the chain; corrupt state is refused',()=>{
  const root=mkdtempSync(join(tmpdir(),'fig8-checkpoint-'));
  try{
    const p={...input,maxTimeS:40e-15};
    const opts={root,implementation:'fixture',every:3};
    const a=checkpointedPaths(p,opts),b=checkpointedPaths(p,opts);
    assert.deepEqual(a.runs[0].replicas,b.runs[0].replicas);
    assert.ok(b.diagnostics.checkpoint.resumedAtPs>0);
    for(const [v,o] of [[{...p,seed:11},opts],[p,{...opts,implementation:'changed'}]]){
      const r=checkpointedPaths(v,o);
      assert.notEqual(r.diagnostics.checkpoint.key,a.diagnostics.checkpoint.key);
      assert.equal(r.diagnostics.checkpoint.startGeneration,0);
    }
    const dir=join(root,a.diagnostics.checkpoint.key);
    writeFileSync(join(dir,readdirSync(dir).sort().at(-1)),'{}');
    assert.throws(()=>checkpointedPaths(p,opts),/checkpoint/);
    assert.throws(()=>checkpointedPaths({...p,trials:2},opts),/단일 전계/);
  }finally{rmSync(root,{recursive:true,force:true});}
});
