import {createHash,randomUUID} from 'node:crypto';import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {runBranching} from './core/branching.mjs';import {buildTransport} from './core/branching-transport.mjs';import {solveKernel} from './core/kernel.mjs';import {runSourceComponents} from './core/source-components.mjs';
import {relative} from './core/branching-kernel.mjs';
import {runFullBand,buildFullBandKernel} from './core/fullband.mjs';
export const capabilities={version:'1.1.0',independentRuntime:true,sourceLawRecurrence:true,effectiveParabolicMC:true,transportKernelExport:true,kernelRecurrence:true,sourceFormulaAudit:true,fullBandTransport:true,fullBandMaterialValidated:false,fullBandKernelExport:true,validatedPbSModel:false,reason:'Full-band local-EPM engine available; hybrid GaAs material and graph reproduction unvalidated; no PbS calibration.'};
export function compute(request){
 if(!request||typeof request!=='object')throw Error('계산 요청이 필요합니다.');
 switch(request.operation){
  case 'recurrence':if(request.input?.backend!=='law')throw Error('원문 재귀는 backend=law이어야 합니다.');return runBranching(request.input);
  case 'transport':return buildTransport(request.input);
  case 'kernel':return solveKernel(request.kernel,request.options);
  case 'bridge':{
   const transport=buildTransport(request.input),recurrence=solveKernel(transport.kernelBundle,request.options),a=recurrence.probe?.M,b=transport.direct.mean;
   return {model:'bridge',status:!recurrence.probe?recurrence.status:b===null?'censored_direct':'computed_bridge_unvalidated',transport,recurrence,kernelBundle:transport.kernelBundle,probe:recurrence.probe,comparison:a!==undefined&&b!==null?{recurrenceM:a,directMCMean:b,relativeDifference:relative(a,b),directStandardError:transport.direct.standardError,kernelUncertaintyIncluded:false,validated:false}:null,assumptions:['같은 물리 모델의 독립 난수 직접 MC와 커널 재귀를 비교합니다.','커널 학습 불확실성과 상태 격자 오차를 포함한 동등성 인증은 아직 수행하지 않습니다.']};
  }
  case 'components':return runSourceComponents(request.input);
  case 'fullband':{if(request.input?.kernelTraining&&!request.options)throw Error('options: kernelTraining requires recurrence settings');const result=runFullBand(request.input);if(request.input.kernelTraining){result.kernelBundle=buildFullBandKernel(request.input);result.recurrence=solveKernel(result.kernelBundle,request.options);const a=result.recurrence.probe?.M,b=result.direct.mean;result.comparison={directMCMean:b,recurrenceM:a??null,relativeDifference:a!==undefined&&b!==null?relative(a,b):null,validated:false};if(!result.recurrence.probe)result.status='fullband_'+result.recurrence.status;}return result;}
  default:throw Error('operation: recurrence / transport / kernel / bridge / components 중 선택하세요.');
 }
}
export async function execute(input,{persist=true}={}){
 const start=performance.now(),result=compute(input),hash=createHash('sha256');
 for(const name of (await readdir(new URL('./core/',import.meta.url))).filter(n=>n.endsWith('.mjs')).sort()){hash.update(name);hash.update(await readFile(new URL('./core/'+name,import.meta.url)));}
 hash.update('service.mjs');hash.update(await readFile(new URL('./service.mjs',import.meta.url)));
 result.run={id:randomUUID(),created:new Date().toISOString(),elapsedMs:performance.now()-start,version:capabilities.version,inputSHA256:createHash('sha256').update(JSON.stringify(input)).digest('hex'),implementationSHA256:hash.digest('hex'),experimentalValidation:false};
 if(persist){const dir=new URL('./artifacts/runs/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL(result.run.id+'.json',dir),JSON.stringify({request:input,result},null,2));}
 return result;
}
