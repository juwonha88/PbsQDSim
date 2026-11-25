import {mkdir,writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {bulkSweepExamples} from '../web/fullband-presets.mjs';

const [species,field,seedText,duration='15']=process.argv.slice(2);
if(!['electron','hole'].includes(species)||!['50000000','80000000'].includes(field)||!['42','43','44','45'].includes(seedText)||!['15','30'].includes(duration))throw Error('Arguments: electron|hole 50000000|80000000 42..45 [15|30 ps]');
const example=bulkSweepExamples().find(e=>e.id==='bulk_s14_paths_'+species);
const input={...example.input,fieldVpm:Number(field),seed:Number(seedText),warmupS:5e-12,maxTimeS:duration==='15'?15e-12:30e-12,
  maxRuntimeMs:30000,maxSteps:30000};
delete input.fieldValuesVpm;
const slices=[];
let r;
for(let i=0;i<32;i++){
  r=await execute({operation:'bulk_transport',input,resumePath:true},{persist:false});
  const cp=r.diagnostics.checkpoint;
  slices.push({start:cp.startGeneration,end:cp.generation,resumedAtPs:cp.resumedAtPs,elapsedMs:r.run.elapsedMs,status:r.profile[0].status,reason:r.profile[0].censorReasons});
  console.log(species,field,seedText,i+1,cp.resumedAtPs.toFixed(2),r.profile[0].status);
  if(!cp.advanced||!['runtime_limit','surface_work_limit'].includes(r.profile[0].censorReasons))break;
}
const dir=new URL(process.argv[6]==='verify'?'../research/fig8-continuation/final-engine/':'../research/fig8-continuation/',import.meta.url);
await mkdir(dir,{recursive:true});
await writeFile(new URL([species,field,seedText,duration].join('-')+'.json',dir),JSON.stringify({input,slices,profile:r.profile[0],
  replica:r.runs[0].replicas[0],run:r.run,diagnostics:r.diagnostics},null,2)+'\n');
