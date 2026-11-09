// Start a fresh server on an available port; never open a stale server first.
import {fork,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const child=fork(new URL('./server.mjs',import.meta.url),[],{cwd:root,env:{...process.env,PORT:'0'},stdio:['ignore','inherit','inherit','ipc'],windowsHide:true});
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;clearTimeout(timer);child.kill();process.exitCode=code;}
const timer=setTimeout(()=>{console.error('Server startup timed out. No browser was opened.');stop(1);},15000);
child.once('error',e=>{console.error(e.message);stop(1);});
child.once('exit',code=>{clearTimeout(timer);if(!stopping)process.exitCode=code??1;if(process.connected)process.disconnect();});
child.once('message',m=>{
 if(m.type!=='ready'||!Number.isInteger(m.port))return;
 clearTimeout(timer);const url=`http://127.0.0.1:${m.port}`;
 console.log(`READY ${url}\nKeep this window open. Press Ctrl+C to stop.`);
 if(process.send)process.send({type:'ready',port:m.port});
 if(!process.argv.includes('--no-browser')){
  const browser=process.platform==='win32'?spawn('cmd.exe',['/d','/c','start','""',url],{windowsHide:true,stdio:'ignore'}):null;
  browser?.once('error',()=>console.error(`Open ${url} in your browser.`));
 }
});
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
process.on('message',m=>{if(m?.type==='stop')stop();});
process.on('exit',()=>child.kill());
