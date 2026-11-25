import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {runSpad} from '../core/spad.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

const seed=Number(process.argv[2]);
if(![42,43,44,45].includes(seed))throw Error('Select a predeclared seed, 42..45.');
const example=spadExamples().find(e=>e.id==='dolgos_gamma_fb_55');
const input={...example.input,biasesV:[6.7],trials:1,seed,maxGeometryChecks:100000000};
const core=new URL('../core/',import.meta.url),hash=createHash('sha256');
for(const f of readdirSync(core).filter(f=>f.endsWith('.mjs')).sort())hash.update(f).update(readFileSync(new URL(f,core)));
const offlineRuntimeMs=Number(process.argv[4]??360000);
const started=performance.now(),r=runSpad(input,{offlineRuntimeMs});
const record={input,node:process.version,coreSHA256:hash.digest('hex'),elapsedMs:performance.now()-started,
  profile:r.profile[0],diagnostics:r.diagnostics};
writeFileSync(process.argv[3]??new URL('../research/fig8-continuation/spad-long-'+seed+(offlineRuntimeMs===360000?'':'-'+offlineRuntimeMs)+'.json',import.meta.url),JSON.stringify(record,null,2)+'\n');
console.log(seed,record.profile);
