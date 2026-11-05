import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {execute,sources} from '../service.mjs';
import {multiplication,runLocal} from '../core/local.mjs';
const input={model:'local',electron:{A:2e6,Ecrit:2e7,exponent:1.4},hole:{A:2e5,Ecrit:3e7,exponent:1.6},width:5e-7,fieldMin:1e7,fieldMax:4e7,voltageMin:0,voltageMax:20,points:30,probeField:2e7};
test('service preserves exact inputs, writes run artifact, and distinguishes evidence from calculation',async()=>{
  const r=await execute(input);
  assert.deepEqual(r.input,input);assert.ok(r.run.inputSHA256);assert.equal(r.run.implementationSHA256.length,64);
  const saved=JSON.parse(await readFile(new URL(`../artifacts/runs/${r.run.id}.json`,import.meta.url),'utf8'));
  assert.deepEqual(saved,r);assert.match(r.run.evidenceState,/not established/);
});
test('source index sees only authorized folders and complete original hashes',async()=>{
  const s=await sources();assert.ok(s.length>=11);
  for(const f of s){assert.ok(['로직참고용','검증용 논문과 데이터'].includes(f.folder));assert.match(f.sha256,/^[a-f0-9]{64}$/);}
});
test('extreme ratio does not discard finite pure-injection noise',()=>{
  const r=multiplication(1e-320,1,.1);assert.equal(r.status,'ok');assert.equal(r.Me,1);assert.equal(r.Fe,1);assert.ok(Number.isFinite(r.Fh));
});
test('missing exponents, invalid units as strings, invalid ranges reject',()=>{
  for(const bad of [{...input,electron:{A:1,Ecrit:1}},{...input,width:'500 nm'},{...input,points:2.5},{...input,fieldMax:0}])assert.throws(()=>runLocal(bad));
});
test('MCP stdio handshake, discovery, shared computation, errors and notifications',async()=>{
  const child=spawn(process.execPath,[fileURLToPath(new URL('../mcp.mjs',import.meta.url))],{stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
  const {model,...args}=input;
  const requests=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'integration',version:'1'}}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/list'},{jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'simulation_local',arguments:args}},{jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'simulation_local',arguments:{}}},{jsonrpc:'2.0',id:5,method:'unknown'}];
  child.stdin.end(requests.map(r=>JSON.stringify(r)).join('\n')+'\n{bad json}\n');
  const exit=await new Promise(resolve=>child.once('close',resolve));
  assert.equal(exit,0,stderr);const lines=stdout.trim().split('\n').map(JSON.parse);assert.equal(lines.length,6);
  assert.equal(lines[0].result.protocolVersion,'2025-06-18');assert.ok(lines[1].result.tools.some(t=>t.name==='simulation_run'));assert.ok(lines[1].result.tools.some(t=>t.name==='job_cancel'));
  const actual=JSON.parse(lines[2].result.content[0].text),expected=runLocal(input);assert.deepEqual(actual.coefficients,expected.coefficients);assert.deepEqual(actual.trace,expected.trace);
  assert.equal(lines[3].result.isError,true);assert.equal(lines[4].error.code,-32601);assert.equal(lines[5].error.code,-32700);
});
test('HTTP serves both modules and enforces input errors with same core',async()=>{
  const port=14317;
  const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
  try {
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('server startup timeout')),5000);child.stdout.once('data',()=>{clearTimeout(timer);resolve();});child.once('error',reject);});
    const base=`http://127.0.0.1:${port}`;
    for(const route of ['/','/app.mjs','/path.mjs','/style.css'])assert.equal((await fetch(base+route)).status,200);
    const response=await fetch(base+'/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    const result=await response.json();assert.equal(response.status,200);assert.deepEqual(result.probe,runLocal(input).probe);
    assert.equal((await fetch(base+'/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,400);
    assert.equal((await fetch(base+'/api/run',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.com'},body:JSON.stringify(input)})).status,403);
    assert.equal((await fetch(base+'/core/local.mjs')).status,404);
  }finally{child.kill();}
});
