// Same service as the editable form; reference ordinates never enter simulation.
import {readFile,writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {bulkTransportExamples} from '../web/fullband-presets.mjs';
const reference=JSON.parse(await readFile(new URL('../research/s16-fig1-source.json',import.meta.url),'utf8')),rows=[];
for(const species of ['electron','hole']){
 const points=reference.points.filter(p=>p.species===species),indices=[0,Math.floor((points.length-1)/3),Math.floor(2*(points.length-1)/3),points.length-1];
 for(const i of indices){const point=points[i],input={...bulkTransportExamples().find(e=>e.input.injection.kind===species).input,fieldVpm:point.fieldVpm,maxRuntimeMs:30000},result=await execute({operation:'bulk_transport',input});rows.push({species,input,source:point,run:result.run,runId:result.run.id,status:result.status,velocity:result.summary.velocity,energy:result.summary.energy,failures:result.diagnostics.failures,graphReproduced:false});console.log(species,i,result.status,result.summary.velocity);await writeFile(new URL('../research/s16-bulk-comparison.json',import.meta.url),JSON.stringify({status:'not_eligible_model_and_convergence_failed',intervalAssumption:'Student t df3 across 4 independent replica means; approximate normality and equilibrium unverified',source:reference.source,rows},null,2)+'\n');}
}
