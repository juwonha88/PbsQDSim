import {createHash,randomUUID} from 'node:crypto';import {writeFile,mkdir} from 'node:fs/promises';
import {readdirSync,readFileSync} from 'node:fs';
import {runBranching} from './core/branching.mjs';import {buildTransport} from './core/branching-transport.mjs';import {solveKernel,validateSolverOptions} from './core/kernel.mjs';import {runSourceComponents} from './core/source-components.mjs';
import {relative} from './core/branching-kernel.mjs';
import {runFullBand,buildFullBandKernel} from './core/fullband.mjs';
import {runFirstIonization} from './core/first-ionization.mjs';
import {eqeRatio,linearGain} from './core/linear-response.mjs';
import {runSpad} from './core/spad.mjs';
import {fileURLToPath} from 'node:url';
import {checkpointedPaths} from './core/path-checkpoint.mjs';
import {runStudy} from './core/study.mjs';
import {runStudyProject} from './core/study-project.mjs';
import {runBulkTransport} from './core/bulk-transport.mjs';
import {fullBandValidationStatus} from './core/validation-status.mjs';
function implementationSnapshot(){const hash=createHash('sha256'),files=[];for(const name of [...readdirSync(new URL('./core/',import.meta.url)).filter(n=>n.endsWith('.mjs')).sort(),'service.mjs']){const path=name==='service.mjs'?name:'core/'+name,bytes=readFileSync(new URL('./'+path,import.meta.url));hash.update(name);hash.update(bytes);files.push({path,sha256:createHash('sha256').update(bytes).digest('hex'),source:bytes.toString('utf8')});}return {sha256:hash.digest('hex'),files};}
// Functions are bound when the module loads. Do not hash a later edited file
// after a long calculation and mistake it for the implementation that ran.
const loadedImplementation=implementationSnapshot();
export const capabilities={version:'1.2.0',independentRuntime:true,sourceLawRecurrence:true,effectiveParabolicMC:true,transportKernelExport:true,kernelRecurrence:true,sourceFormulaAudit:true,fullBandTransport:true,fullBandMaterialValidated:false,fullBandKernelExport:true,firstIonizationProfiles:true,bulkTransportDiagnostics:true,spadChronology:true,internalGainDistribution:true,measuredEqeRatio:true,pbsStudy:true,fullBandValidation:fullBandValidationStatus,validatedPbSModel:false,reason:'Known low-energy Gamma mesh validation failure. Research diagnostics only; source SOC/nonlocal model unmatched; no PbS calibration.'};
export function compute(request){
 if(implementationSnapshot().sha256!==loadedImplementation.sha256)throw Error('implementation: source files changed after load; restart the server/worker before running');
 if(!request||typeof request!=='object')throw Error('계산 요청이 필요합니다.');
 switch(request.operation){
  case 'pbs_study':return request.input?.project?runStudyProject(request.input):runStudy(request.input);
  case 'recurrence':if(request.input?.backend!=='law')throw Error('원문 재귀는 backend=law이어야 합니다.');return runBranching(request.input);
  case 'transport':return buildTransport(request.input);
  case 'kernel':return solveKernel(request.kernel,request.options);
  case 'bridge':{validateSolverOptions(request.options);
   const transport=buildTransport(request.input),recurrence=solveKernel(transport.kernelBundle,request.options),a=recurrence.probe?.M,b=transport.direct.mean;
   return {model:'bridge',status:!recurrence.probe?recurrence.status:b===null?'censored_direct':'computed_bridge_unvalidated',transport,recurrence,kernelBundle:transport.kernelBundle,probe:recurrence.probe,comparison:a!==undefined&&b!==null?{recurrenceM:a,directMCMean:b,relativeDifference:relative(a,b),directStandardError:transport.direct.standardError,kernelUncertaintyIncluded:false,validated:false}:null,assumptions:['같은 물리 모델의 독립 난수 직접 MC와 커널 재귀를 비교합니다.','커널 학습 불확실성과 상태 격자 오차를 포함한 동등성 인증은 아직 수행하지 않습니다.']};
  }
  case 'components':return runSourceComponents(request.input);
  case 'first_ionization':return runFirstIonization(request.input);
  case 'linear_gain':return linearGain(request.input);
  case 'eqe_ratio':return eqeRatio(request.input);
  case 'spad_rpl':case 'spad_fb':if(request.operation!==request.input?.model)throw Error('model: operation mismatch');return runSpad(request.input);
  case 'bulk_transport':{
   if(request.resumePath===true)return checkpointedPaths(request.input,{
     root:fileURLToPath(new URL('./artifacts/path-checkpoints/',import.meta.url)),implementation:loadedImplementation.sha256
   });
   return runBulkTransport(request.input);
  }
  case 'fullband':{
   if(request.input?.kernelTraining)validateSolverOptions(request.options);const started=performance.now(),result=runFullBand(request.input);
   if(request.input.kernelTraining){const remaining=Math.floor((request.input.maxRuntimeMs??90000)-(performance.now()-started));
    if(remaining<100)result.recurrence={model:'kernel_recurrence',status:'not_started_runtime_limit',probe:null,iterations:[],profile:[]};
    else{result.kernelBundle=buildFullBandKernel({...request.input,maxRuntimeMs:remaining});result.recurrence=solveKernel(result.kernelBundle,request.options);}
    const a=result.recurrence.probe?.M,b=result.direct.mean;result.comparison={directMCMean:b,recurrenceM:a??null,relativeDifference:a!==undefined&&b!==null?relative(a,b):null,validated:false};if(!result.recurrence.probe)result.status='fullband_'+result.recurrence.status;result.diagnostics.runtimeBudgetSharedWithKernel=true;
   }return result;
  }
  default:throw Error('operation: recurrence / transport / kernel / bridge / components / fullband / first_ionization / bulk_transport / spad_rpl / spad_fb 중 선택하세요.');
 }
}
export async function execute(input,{persist=true}={}){
 const start=performance.now(),request=structuredClone(input),result=compute(input),id=randomUUID();
 result.run={id,created:new Date().toISOString(),elapsedMs:performance.now()-start,version:capabilities.version,nodeVersion:process.version,inputSHA256:createHash('sha256').update(JSON.stringify(request)).digest('hex'),implementationSHA256:loadedImplementation.sha256,implementationSource:'module_startup_snapshot',implementationArchive:persist?id+'.implementation.json':null,experimentalValidation:false};
 if(persist){const dir=new URL('./artifacts/runs/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL(id+'.implementation.json',dir),JSON.stringify(loadedImplementation,null,2),{flag:'wx'});await writeFile(new URL(id+'.json',dir),JSON.stringify({request,result},null,2));}
 return result;
}
