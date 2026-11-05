import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {syntheticExamples as examples} from './fixtures/synthetic-models.mjs';
import {compute} from '../service.mjs';
import {executeWorker,submitJob,waitJob,getJob,cancelJob} from '../jobs.mjs';
test('manufactured regression cases execute through the core without mutating their inputs',()=>{
  for(const [model,input]of Object.entries(examples())){const before=structuredClone(input),result=compute(input);assert.equal(result.model,model);assert.deepEqual(input,before);assert.deepEqual(result.input,input);assert.ok(Array.isArray(result.trace));}
});
test('worker result agrees with direct core without blocking job metadata and preserves engine provenance',async()=>{
  const input=examples().nonlocal,result=await executeWorker(input),expected=compute(input);
  assert.deepEqual(result.probe,expected.probe);assert.deepEqual(result.mc.statistics,expected.mc.statistics);assert.equal(result.engineVersion,'fresh-0.2.0');assert.match(result.run.implementationSHA256,/^[a-f0-9]{64}$/);
});
test('queued and running tasks can be cancelled without creating a success result',async()=>{
  const input=examples().energy;const a=submitJob(input),b=submitJob(input),c=submitJob(input);
  assert.equal(getJob(c.id).status,'queued');assert.equal(cancelJob(c.id).status,'cancelled');
  cancelJob(a.id);cancelJob(b.id);
  for(const job of [a,b,c]){const result=await waitJob(job.id);assert.equal(result.status,'cancelled');assert.ok(!result.result);}
});
test('worker model errors remain failed jobs instead of zero-valued successful results',async()=>{
  const job=submitJob({model:'energy'}),result=await waitJob(job.id);assert.equal(result.status,'failed');assert.ok(result.error);assert.ok(!result.result);
});
test('coupled RPL receives the same mobility-derived speeds instead of an unrelated drift time',()=>{
  const p=examples().coupled,r=compute(p);assert.equal(r.diagnostics.velocityCoupling,'device-mobility');
  const mc=r.avalanche.mc;assert.equal(mc.diagnostics.velocityModel,'piecewise_linear_midpoint');
  const profile=r.avalanche.input.mc.velocityProfile;
  for(let i=0;i<r.device.profile.length;i++){assert.equal(profile[i+1].velocityElectron,r.device.profile[i].electronSpeed);assert.equal(profile[i+1].velocityHole,r.device.profile[i].holeSpeed);}
  assert.ok(!Object.hasOwn(r.avalanche.input.mc,'velocityElectron'));assert.ok(mc.impulse.integratedChargeOverQ>0);
});
test('HTTP exposes model contracts/examples and async jobs for the integrated advanced models',async()=>{
  const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe','ipc']});
  try{
    const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup timeout')),8000);child.once('error',reject);child.once('message',m=>{clearTimeout(timer);resolve(m.port);});});const base=`http://127.0.0.1:${port}`;
    for(const route of ['/advanced.mjs','/advanced.css'])assert.equal((await fetch(base+route)).status,200);
    const demo=await(await fetch(base+'/api/examples')).json();assert.ok(demo.coefficients);assert.ok(demo.path);assert.equal(demo.device,undefined);const info=await(await fetch(base+'/api/example-info')).json();assert.equal(info.dd.available,false);
    const contracts=await(await fetch(base+'/api/models')).json();assert.ok(contracts.device.constraints.includes('no diffusion'));
    const response=await fetch(base+'/api/jobs',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(examples().device)});assert.equal(response.status,202);const {id}=await response.json();
    let final;for(let i=0;i<100;i++){const state=await(await fetch(base+'/api/jobs/'+id+'?result=1')).json();if(state.status==='completed'){final=state;break;}await new Promise(r=>setTimeout(r,20));}
    assert.ok(final);assert.equal(final.result.model,'device');assert.equal(final.result.status,'solved');
  }finally{child.kill();}
});
