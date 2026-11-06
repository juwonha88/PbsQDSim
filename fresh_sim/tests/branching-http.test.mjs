import test from 'node:test';import assert from 'node:assert/strict';import {fork} from 'node:child_process';import {once} from 'node:events';
import {ganBranchingFixture} from '../web/branching-presets.mjs';
test('real server serves guide/preset and computes branching through the worker API',async t=>{
 const child=fork(new URL('../server.mjs',import.meta.url),[],{env:{...process.env,PORT:'0'},stdio:['ignore','ignore','pipe','ipc'],windowsHide:true});
 t.after(()=>child.kill());const [{port}]=await once(child,'message',{signal:AbortSignal.timeout(20000)}),base='http://127.0.0.1:'+port;
 for(const path of ['/branching-guide','/branching-presets.mjs','/advanced.mjs','/structured-inputs.mjs']){const r=await fetch(base+path);assert.equal(r.status,200);assert.ok((await r.text()).length>100);}
 assert.ok((await(await fetch(base+'/api/models')).json()).branching);
 const input=ganBranchingFixture();input.gridPoints=5;const response=await fetch(base+'/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});assert.equal(response.status,200);const r=await response.json();assert.equal(r.model,'branching');assert.ok(Math.abs(r.probe.Me-2.566247074379)<1e-8);assert.equal(r.run.inputSHA256.length,64);assert.equal(r.run.implementationSHA256.length,64);
});
