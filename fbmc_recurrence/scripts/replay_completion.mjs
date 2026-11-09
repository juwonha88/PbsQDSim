// Final-code replay: actual requests sent to the same public compute service.
import {writeFile} from 'node:fs/promises';
import {execute} from '../service.mjs';
import {fullbandExamples,firstIonizationExamples} from '../web/fullband-presets.mjs';
const runs={};
for(const [label,request]of [
 ['old_2ps',{operation:'fullband',input:{...fullbandExamples()[0].input,maxTimeS:2e-12}}],
 ['completed_4ps',{operation:'fullband',input:fullbandExamples()[0].input}],
 ['completed_8ps',{operation:'fullband',input:{...fullbandExamples()[0].input,maxTimeS:8e-12}}],
 ['first_II_4trials',{operation:'first_ionization',input:firstIonizationExamples()[0].input}]
]){
 const result=await execute(request),record={request,result};await writeFile(new URL('../research/completion-'+label+'.json',import.meta.url),JSON.stringify(record,null,2)+'\n');runs[label]={request,status:result.status,elapsedMs:result.run.elapsedMs,direct:result.direct,summary:result.summary,geometryChecks:result.diagnostics.geometryChecks,failures:result.diagnostics.failures,implementationSHA256:result.run.implementationSHA256};await writeFile(new URL('../research/completion-run-summary.json',import.meta.url),JSON.stringify(runs,null,2)+'\n');console.log(label,result.status,result.run.elapsedMs,result.direct??result.summary);
}
if(JSON.stringify(runs.completed_4ps.direct)!==JSON.stringify(runs.completed_8ps.direct))throw Error('4ps and 8ps observation-guard results differ; do not accept completion');
