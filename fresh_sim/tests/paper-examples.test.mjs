import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {examples,exampleInfo} from '../examples.mjs';
import {compute,modelDescriptions} from '../service.mjs';
import {manufacturedDd,manufacturedOptics,manufacturedTransient} from './fixtures/semiconductor.mjs';
const manifest=JSON.parse(await readFile(new URL('../research/paper_example_manifest.json',import.meta.url),'utf8'));
test('public examples retain audited source physical values and never supply missing geometry',()=>{
 const p=examples(),info=exampleInfo();assert.deepEqual(Object.keys(p).sort(),['coefficients','path','sweep']);
 for(const source of manifest.available.filter(s=>s.status==='available_default')){
  const payload=source.payload,actual=p[payload.model];
  for(const [key,value] of Object.entries(payload))if(key!=='points')assert.deepEqual(actual[key],value,key);
 }
 for(const key of ['width','trials','velocityElectron','velocityHole'])assert.equal(p.path[key],undefined);
 for(const name of Object.keys(modelDescriptions))if(!p[name]){assert.equal(info[name].available,false,name);assert.ok(info[name].reason);}
 for(const input of Object.values(p)){const r=compute(input);assert.ok(r.trace.length);assert.equal(r.model,input.model);}
});
test('source manifest hashes still identify the actual permitted logic papers',async()=>{
 for(const source of Object.values(manifest.sources)){
  const bytes=await readFile(new URL('../../'+source.file,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);
 }
});
test('new semiconductor models execute through the shared service with explicit manufactured test inputs',()=>{
 const dd=manufacturedDd(),optics=manufacturedOptics();
 for(const input of [dd,optics,{model:'photodiode',dd,optics,normalization:{primarySource:'none',convention:'magnitude'}},manufacturedTransient()]){
  const r=compute(input);assert.equal(r.model,input.model);assert.ok(['converged','computed_explicit_optical_closure','completed'].includes(r.status));assert.ok(r.trace.length);
 }
});
test('a nonconverged DD iterate is unavailable as a sweep observation',()=>{
 const dd=manufacturedDd();dd.solver.maxIterations=1;
 const r=compute({model:'sweep',base:dd,cases:[{label:'limited',overrides:{}}],metrics:['probe.currentDensity_A_m2']});
 assert.equal(r.rows[0].status,'not_converged');assert.equal(r.rows[0]['probe.currentDensity_A_m2'],null);
});
