import test from 'node:test';import assert from 'node:assert/strict';import {fork} from 'node:child_process';import {once} from 'node:events';
test('launcher ignores stale/fixed PORT and only announces its own ready server with fourth-workspace assets',async()=>{
 const child=fork(new URL('../launcher.mjs',import.meta.url),['--no-browser'],{env:{...process.env,PORT:'1'},stdio:['ignore','ignore','pipe','ipc'],windowsHide:true});
 try{const [m]=await once(child,'message',{signal:AbortSignal.timeout(20000)});assert.equal(m.type,'ready');assert.ok(m.port>1);for(const path of ['/advanced.mjs','/branching-presets.mjs','/branching-guide']){const r=await fetch(`http://127.0.0.1:${m.port}${path}`);assert.equal(r.status,200);if(path==='/advanced.mjs')assert.ok((await r.text()).includes('mountCalculationWorkspace({branching:true})'));}}
 finally{if(child.connected){const exited=once(child,'exit',{signal:AbortSignal.timeout(5000)});child.send({type:'stop'});await exited;}else child.kill();}
});
