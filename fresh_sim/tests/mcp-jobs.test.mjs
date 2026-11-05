import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {createInterface} from 'node:readline';import {fileURLToPath} from 'node:url';
import {syntheticExamples as examples} from './fixtures/synthetic-models.mjs';
test('MCP generalized model calls and async job results share the same executable contracts',async()=>{
 const child=spawn(process.execPath,[fileURLToPath(new URL('../mcp.mjs',import.meta.url))],{stdio:['pipe','pipe','pipe']});const reader=createInterface({input:child.stdout}),pending=new Map();let next=0;
 reader.on('line',line=>{const response=JSON.parse(line),p=pending.get(response.id);if(p){pending.delete(response.id);p.resolve(response);}});
 function send(method,params={}){const id=++next;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('MCP timeout'));},5000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);}});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});}
 try{
  assert.equal((await send('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'runtime-test',version:'1'}})).result.serverInfo.version,'0.2.0');
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const call=(name,args)=>send('tools/call',{name,arguments:args});const data=r=>{assert.equal(r.result.isError,false);return JSON.parse(r.result.content[0].text);};
  const input=examples().device;const direct=data(await call('simulation_run',{input}));assert.equal(direct.model,'device');assert.equal(direct.status,'solved');
  const job=data(await call('job_submit',{input}));assert.ok(job.id);
  let completed;for(let i=0;i<100;i++){const state=data(await call('job_status',{id:job.id,includeResult:true}));if(state.status==='completed'){completed=state;break;}await new Promise(r=>setTimeout(r,10));}
  assert.ok(completed);assert.deepEqual(completed.result.probe,direct.probe);
  const error=await call('simulation_run',{input:{model:'unknown'}});assert.equal(error.result.isError,true);
 }finally{child.stdin.end();child.kill();reader.close();}
});
