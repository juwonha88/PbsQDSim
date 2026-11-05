import {fork,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import readline from 'node:readline';
const root=path.dirname(fileURLToPath(import.meta.url));
const app=path.join(root,'app');
const noBrowser=process.argv.includes('--no-browser');
const child=fork(path.join(app,'server.mjs'),[],{
  cwd:app,execPath:process.execPath,env:{...process.env,PORT:'0'},
  stdio:['ignore','inherit','inherit','ipc'],windowsHide:true
});
let stopping=false,ready=false;
const timer=setTimeout(()=>{console.error('The simulator could not start. Please extract the ZIP completely and try again.');stop(1);},15000);
function stop(code=0){if(stopping)return;stopping=true;clearTimeout(timer);child.kill();if(process.connected)process.disconnect();setTimeout(()=>process.exit(code),100).unref();}
child.once('error',error=>{console.error(error.message);stop(1);});
child.once('exit',code=>{clearTimeout(timer);if(!stopping){console.error('Simulator stopped.');process.exit(code??1);}});
child.once('message',message=>{
  if(message.type!=='ready'||!Number.isInteger(message.port))return;
  ready=true;clearTimeout(timer);
  const url=`http://127.0.0.1:${message.port}`;
  console.log(`\nREADY ${url}\n`);
  console.log('Keep this window open while using the simulator.');
  console.log('Press Enter here, or close this window, to stop.\n');
  if(!noBrowser){
    const browser=spawn('cmd.exe',['/d','/c','start','""',url],{windowsHide:true,stdio:'ignore'});
    browser.on('error',()=>console.log(`Open this address in your browser: ${url}`));
  }
  const input=readline.createInterface({input:process.stdin});
  input.once('line',()=>{input.close();stop();});
});
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
process.on('exit',()=>{if(!child.killed)child.kill();});
