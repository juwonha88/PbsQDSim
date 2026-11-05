import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const exec=promisify(execFile),root=fileURLToPath(new URL('..',import.meta.url));
const appVersion=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const zip=JSON.parse(await readFile(path.join(root,'distribution','latest-package.json'),'utf8')).zip;
const unpack=path.join(root,'distribution','전달 검증 공백 경로 '+Date.now());
await mkdir(unpack,{recursive:true});
const quote=s=>"'"+s.replaceAll("'","''")+"'";
await exec('powershell.exe',['-NoProfile','-Command',`Expand-Archive -LiteralPath ${quote(zip)} -DestinationPath ${quote(unpack)}`],{windowsHide:true});
const dir=path.join(unpack,'PbS-QD-Simulator-Windows-x64');
const manifest=JSON.parse(await readFile(path.join(dir,'PACKAGE-MANIFEST.json'),'utf8'));
for(const f of manifest.files){const bytes=await readFile(path.join(dir,f.path));assert.equal(bytes.length,f.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);}
assert.equal((await readdir(path.join(dir,'app'))).includes('artifacts'),false);
for(const forbidden of ['로직참고용','검증용 논문과 데이터','fixtures','node_modules'])assert.equal((await readdir(dir)).includes(forbidden),false);
const env={...process.env,PATH:path.join(process.env.SystemRoot,'System32')};
const child=spawn(path.join(dir,'runtime','node.exe'),[path.join(dir,'launcher.mjs'),'--no-browser'],{cwd:unpack,env,stdio:['pipe','pipe','pipe'],windowsHide:true});
let output='',stderr='';child.stderr.on('data',b=>stderr+=b);
const exited=new Promise(resolve=>child.once('close',resolve));
const ready=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Portable startup timeout: '+output+stderr)),20000);child.once('error',error=>{clearTimeout(timer);reject(error);});child.stdout.on('data',b=>{output+=b;const match=output.match(/READY (http:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timer);resolve(match[1]);}});});
const checks=[];let url;
try {
  url=await ready;checks.push('Starts from extracted folder with Korean and spaces; no Node on PATH');
  for(const route of ['/','/style.css','/app.mjs','/path.mjs','/advanced.mjs','/advanced.css','/native-figures.mjs','/figure-chart.mjs'])assert.equal((await fetch(url+route)).status,200);
  assert.equal((await fetch(url+'/')).status,200);assert.ok(!(await(await fetch(url+'/')).text()).includes('/figures.mjs'));
  checks.push('All frontend files served by included runtime');
  const local={model:'local',electron:{A:2e6,Ecrit:2e7,exponent:1.4},hole:{A:2e5,Ecrit:3e7,exponent:1.6},width:5e-7,fieldMin:1e7,fieldMax:4e7,voltageMin:0,voltageMax:20,points:30,probeField:2e7};
  const nonlocal={model:'path',rateElectron:1e6,rateHole:3e5,deadElectron:5e-8,deadHole:8e-8,width:5e-7,pathMax:5e-6,probeDistance:5e-7,points:30,trials:100,seed:12,maxEvents:1000};
  for(const input of [local,nonlocal]) {
    const response=await fetch(url+'/api/run',{method:'POST',headers:{'Content-Type':'application/json',Origin:url},body:JSON.stringify(input)});
    assert.equal(response.status,200);const result=await response.json();assert.equal(result.model,input.model);assert.deepEqual(result.input,input);assert.ok(result.trace.length>0);
    if(input.model==='local'){assert.ok(result.probe.alpha>0);assert.ok(result.probe.Me>=1);}
    else {assert.equal(result.mc.electron.trials,100);assert.ok(result.path.at(-1).cdfElectron>0);}
    const saved=JSON.parse(await readFile(path.join(dir,'app','artifacts','runs',result.run.id+'.json'),'utf8'));assert.deepEqual(saved,result);
  }
  checks.push('Local and nonlocal/MC calculations succeed without original workspace or source papers');
  const expanded=await(await fetch(url+'/api/examples')).json();
  for(const [model,input]of Object.entries(expanded)){
    const response=await fetch(url+'/api/run',{method:'POST',headers:{'Content-Type':'application/json',Origin:url},body:JSON.stringify(input)});
    assert.equal(response.status,200,model);const result=await response.json();assert.equal(result.model,model);assert.deepEqual(result.input,input);assert.ok(result.run.implementationSHA256);
  }
  checks.push('All public source-only legacy examples execute using bundled files');
  const figures=await(await fetch(url+'/api/paper-figures')).json();assert.equal(figures.length,55);assert.equal(figures.filter(f=>f.available).length,8);
  for(const f of figures){assert.equal((await fetch(url+'/api/paper-figure-source/'+f.id)).status,200,f.id);if(!f.available)continue;const r=await fetch(url+'/api/run',{method:'POST',headers:{'Content-Type':'application/json',Origin:url},body:JSON.stringify(f.input)});assert.equal(r.status,200,f.id);const out=await r.json();assert.deepEqual(out.input,f.input);assert.ok(out.series.length);if(f.id==='ganII_fig7'){assert.equal(out.details[2].result.status,'converged');assert.ok(Math.abs(out.series[0].rows[2].y-18.13065490660879)<1e-10);}}
  checks.push('All 8 native-workspace Figure presets execute; all 55 source-image routes work without original PDFs');
  checks.push('Run artifacts are saved inside extracted package');
  const mcp=spawn(path.join(dir,'runtime','node.exe'),[path.join(dir,'app','mcp.mjs')],{cwd:unpack,env,stdio:['pipe','pipe','pipe'],windowsHide:true});
  let mcpOutput='';mcp.stdout.on('data',b=>mcpOutput+=b);
  mcp.stdin.end([{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'portable-smoke',version:'1'}}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'sources_index',arguments:{}}}].map(m=>JSON.stringify(m)).join('\n')+'\n');
  assert.equal(await new Promise(resolve=>mcp.once('close',resolve)),0);const replies=mcpOutput.trim().split('\n').map(s=>JSON.parse(s));assert.equal(replies[0].result.serverInfo.version,'0.2.0');assert.equal(replies[1].result.isError,false);assert.equal(JSON.parse(replies[1].result.content[0].text).length,5);
  checks.push('Bundled MCP entrypoint runs from Korean and space-containing paths without system Node');
  const verification=await exec(path.join(dir,'runtime','node.exe'),[path.join(dir,'app','research','graph_validation','run_all.mjs')],{cwd:unpack,env,windowsHide:true,timeout:120000,maxBuffer:4*1024*1024});assert.ok(verification.stdout.includes('Portable reference mode'));assert.ok(verification.stdout.includes('Comparison report updated'));
  assert.ok((await stat(path.join(dir,'app','research','graph_validation','원문그래프_비교검증.html'))).size>1000);checks.push('Bundled offline comparison runner regenerates MD/HTML/SVG using verified fixed references and no Python/PDF originals');
  child.stdin.end('\n');
  assert.equal(await Promise.race([exited,new Promise((_,reject)=>setTimeout(()=>reject(Error('Shutdown timeout')),5000).unref())]),0,stderr);
  await assert.rejects(()=>fetch(url));checks.push('Enter stops launcher and its server; local port is released');
}finally {if(child.exitCode===null)child.kill();}
const report={checkedAt:new Date().toISOString(),zip,zipBytes:(await stat(zip)).size,runtime:manifest.runtime.version,verifiedFiles:manifest.files.length,checks,passed:true,visualBrowserQA:'Not performed; packaging smoke used --no-browser',unpackedTestDirectory:unpack};
await writeFile(path.join(root,'distribution','portable-smoke-report.json'),JSON.stringify(report,null,2),'utf8');
console.log(JSON.stringify(report,null,2));
