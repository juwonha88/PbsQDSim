// UI registry checks only. These mock numbers are test fixtures, never public examples.
import test from 'node:test';
import assert from 'node:assert/strict';
let caseId=0;
async function registryWith(examples,info,callback){
 const previous=globalThis.fetch,requests=[];
 globalThis.fetch=async url=>{requests.push(url);return{ok:true,json:async()=>url==='/api/examples'?examples:info}};
 try{const module=await import(`../web/paper-examples.mjs?test=${caseId++}`);return await callback(module,requests)}finally{globalThis.fetch=previous}
}
test('paper metadata must authorize a payload before the UI offers it',async()=>{
 await registryWith({local:{model:'local',unreviewedTestValue:123}},{local:{available:false,reason:'Original device width is absent.'}},async(module)=>{
  const entry=await module.paperExampleFor('local');assert.equal(entry.available,false);assert.equal(entry.input,null);assert.match(entry.reason,/width/);
 });
});
test('a missing model never receives another model or a fabricated fallback',async()=>{
 await registryWith({coefficients:{model:'coefficients',value:9}},{coefficients:{available:true}},async(module)=>{
  const entry=await module.paperExampleFor('device');assert.equal(entry.available,false);assert.equal(entry.input,null);assert.equal(entry.info.available,false);
 });
});
test('available metadata cannot authorize a mismatched or missing payload',async()=>{
 await registryWith({local:{model:'device'}},{local:{available:true},path:{available:true}},async(module)=>{
  assert.equal((await module.paperExampleFor('local')).input,null);assert.equal((await module.paperExampleFor('path')).info.available,false);
 });
});
test('source physical values and numerical settings are kept distinct, and loading clones the payload',async()=>{
 const examples={coefficients:{model:'coefficients',electron:{A:4}}},info={coefficients:{available:true,sources:[{file:'test-only.pdf',page:1}],physicalParameters:{A:4},numericalSettings:{points:3},scope:'equation check'}};
 await registryWith(examples,info,async(module,requests)=>{
  const entry=await module.paperExampleFor('coefficients');assert.equal(entry.available,true);assert.deepEqual(entry.info.physicalParameters,{A:4});assert.deepEqual(entry.info.numericalSettings,{points:3});entry.input.electron.A=999;assert.equal(examples.coefficients.electron.A,4);assert.equal((await module.paperExampleFor('coefficients')).input.electron.A,4);assert.equal(requests.length,2);
 });
});
test('unavailable provenance API fails closed without a local numerical fallback',async()=>{
 const previous=globalThis.fetch;globalThis.fetch=async url=>({ok:url==='/api/examples',json:async()=>({})});
 try{const module=await import(`../web/paper-examples.mjs?test=${caseId++}`);await assert.rejects(()=>module.paperExampleFor('local'),/출처/)}finally{globalThis.fetch=previous}
});
