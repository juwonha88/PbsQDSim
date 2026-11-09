// Recompute every editable example. Source outputs are comparison-only.
import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {branchingExamples} from '../../web/branching-presets.mjs';import {compute} from '../../service.mjs';
const manifest=JSON.parse(await readFile(new URL('./source_extraction.json',import.meta.url),'utf8'));
for(const s of manifest.sources){const bytes=await readFile(new URL('../../../'+s.file,import.meta.url));if(createHash('sha256').update(bytes).digest('hex')!==s.sha256)throw Error('Source hash mismatch: '+s.file);}
const results=[];
for(const e of branchingExamples().filter(e=>e.available)){
 const result=compute(e.input),M=result.probe?.M??null,ref=e.reference?.M??null;
 results.push({id:e.id,title:e.title,category:e.category,status:result.status,M,Me:result.probe?.Me,Mh:result.probe?.Mh,iterations:result.diagnostics.iterations,normalizationError:result.diagnostics.normalizationError,directRelativeDifference:result.diagnostics.directRelativeDifference,gridPoints:result.diagnostics.gridPoints,gridRelativeChange:result.diagnostics.relativeGridChange,totalVoltage:result.totalVoltage,sourceReferenceM:ref,relativeDifference:ref!==null&&M!==null?M/ref-1:null,withinSourceOutputStroke:ref!==null&&M!==null?Math.abs(Math.log10(M/ref))<=e.reference.sourceLog10StrokeTolerance:null,scope:ref?'Conditional single-point recurrence comparison, not full-band or complete Figure reproduction':'Numerical fixture, not a source device Figure',inputSHA256:createHash('sha256').update(JSON.stringify(e.input)).digest('hex')});
}
const output={sourceRestriction:manifest.sourceRestriction,noParameterFitting:true,rawSourceOutputsUsedAsInput:false,results};
await writeFile(new URL('./validation.json',import.meta.url),JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(results.map(r=>({id:r.id,status:r.status,M:r.M,sourceReferenceM:r.sourceReferenceM,relativeDifference:r.relativeDifference})),null,2));
