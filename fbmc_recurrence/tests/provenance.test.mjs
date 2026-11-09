import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,cp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {fork} from 'node:child_process';import {once} from 'node:events';
const root=fileURLToPath(new URL('../',import.meta.url));
test('a loaded engine rejects later disk edits instead of attributing old execution to new source',async()=>{
 const temporary=await mkdtemp(path.join(tmpdir(),'fbmc-provenance-'));let child;
 try{
  await cp(root,temporary,{recursive:true,filter:p=>!p.split(path.sep).includes('artifacts')});
  const source="import {execute} from './service.mjs';process.send({loaded:true});process.on('message',async()=>{try{const r=await execute({operation:'components',input:{energyMinEv:3,energyMaxEv:7,points:3,probeEnergyEv:4,splitRandom:.5}},{persist:false});process.send({ok:true,run:r.run});}catch(e){process.send({ok:false,error:e.message});}});";
  await writeFile(path.join(temporary,'provenance-probe.mjs'),source);child=fork(path.join(temporary,'provenance-probe.mjs'),[],{cwd:temporary,stdio:['ignore','ignore','pipe','ipc'],windowsHide:true});await once(child,'message',{signal:AbortSignal.timeout(10000)});
  child.send({run:1});const [initial]=await once(child,'message',{signal:AbortSignal.timeout(10000)});assert.equal(initial.ok,true);assert.equal(initial.run.implementationSource,'module_startup_snapshot');assert.equal(initial.run.implementationArchive,null);
  const target=path.join(temporary,'core','source-components.mjs');await writeFile(target,(await readFile(target,'utf8'))+'\n// controlled test edit\n');child.send({run:2});const [edited]=await once(child,'message',{signal:AbortSignal.timeout(10000)});assert.equal(edited.ok,false);assert.match(edited.error,/restart/);
 }finally{
  if(child){const ended=once(child,'exit');child.kill();await ended;}
  if(path.dirname(path.resolve(temporary))!==path.resolve(tmpdir())||!path.basename(temporary).startsWith('fbmc-provenance-'))throw Error('Unsafe temporary cleanup target');await rm(temporary,{recursive:true,force:true,maxRetries:4,retryDelay:200});
 }
});
