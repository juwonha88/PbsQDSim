import {runBulkPaths} from './bulk-paths.mjs';
import {fullBandValidationStatus} from './validation-status.mjs';
// Homogeneous infinite real space. Reciprocal-space periodicity remains intact.
import {createHash} from 'node:crypto';
import {transportTable} from './fullband.mjs';
import {loadMaterial,validateFullBandInput,rng,firstFlight} from './fullband.mjs';
import {number,integer} from './branching-kernel.mjs';
export function meanAndSEM(values){if(!values.length)return {mean:null,standardError:null};const mean=values.reduce((a,b)=>a+b,0)/values.length;return {mean,standardError:values.length<2?null:Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/(values.length-1)/values.length)};}
function validateBulkInput(input){
 for(const k of ['widthM','maxParticles','daughterDivisions','kernelTraining','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates','boundaryBirth'])if(input[k]!==undefined)throw Error(k+': incompatible bulk input');
 const {warmupS,...rest}=input,p={...rest,model:'fullband',boundaryBirth:'isotropic_shell'};validateFullBandInput(p,{singleFlight:true,bulk:true});integer(p.trials,'trials',1,512);number(warmupS,'warmupS');if(warmupS>=p.maxTimeS)throw Error('warmupS: must be less than maxTimeS');if(p.impactIonization)throw Error('impactIonization: bulk velocity/energy validation requires II off');if(!['electron','hole'].includes(p.injection.kind))throw Error('injection.kind: one bulk carrier required');
 return {p,warmupS};
}
export function runBulkTransport(input){
 if(input?.model!=='bulk_transport')throw Error('model: bulk_transport required');
 if(input.pathMeasurement!==undefined)return runBulkPaths(input);
 if(input.fieldValuesVpm!==undefined)return runBulkSweep(input);const {p,warmupS}=validateBulkInput(input);
 const deadlineMs=performance.now()+(p.maxRuntimeMs??90000);const material=loadMaterial(p.materialId),table=transportTable(material,p),random=rng(p.seed),replicas=[],failures={};let path=[];
 for(let i=0;i<p.trials;i++){
  const skipReason=table.checks>table.limit?'not_started_work_limit':performance.now()>deadlineMs?'not_started_runtime_limit':null;if(skipReason){replicas.push({replica:i,complete:0,reason:skipReason});failures[skipReason]=(failures[skipReason]??0)+1;continue;}
  try{const state={...table.sample(p.injection.kind,p.initialEnergyEv,random),x:0},flight=firstFlight(table,state,{...p,bulkObservation:true,warmupS,deadlineMs},random),ok=flight.reason==='time_limit'&&Math.abs(flight.moments.sampledTimeS/(p.maxTimeS-warmupS)-1)<1e-10;if(i===0)path=flight.path.map(({chargeOverQ,...row})=>row);
   if(!ok){replicas.push({replica:i,complete:0,reason:flight.reason});failures[flight.reason]=(failures[flight.reason]??0)+1;continue;}
   const m=flight.moments,T=m.sampledTimeS;replicas.push({replica:i,complete:1,sampledTimeS:T,meanVelocityXMps:m.displacementM/T,driftSpeedMps:(p.injection.kind==='electron'?1:-1)*m.displacementM/T,meanEnergyEv:m.energyTimeEvS/T,iiOffMeanHazardS:m.iiExposure/T,maxWorkResidualEv:flight.maxWorkResidualEv});
  }catch(e){replicas.push({replica:i,complete:0,reason:e.message});failures[e.message]=(failures[e.message]??0)+1;}
 }
 const complete=replicas.every(r=>r.complete),velocity=complete?meanAndSEM(replicas.map(r=>r.driftSpeedMps)):{mean:null,standardError:null},energy=complete?meanAndSEM(replicas.map(r=>r.meanEnergyEv)):{mean:null,standardError:null};
 return {model:'bulk_transport',status:complete?'computed_bulk_transport_unvalidated':'censored_bulk_transport',input:structuredClone(input),replicas,path,summary:{completed:replicas.filter(r=>r.complete).length,requested:p.trials,velocity,energy},diagnostics:{gamma:table.stats,validation:fullBandValidationStatus,runtimeBudgetMs:p.maxRuntimeMs??90000,geometryChecks:table.checks,fullScanEquivalentChecks:table.fullScanEquivalentChecks,failures,materialSHA256:createHash('sha256').update(JSON.stringify(material)).digest('hex'),materialValidated:false,graphReproduced:false,warmupConverged:false,uncertainty:'SEM across independent replicas; time correlation within replicas retained; no equilibrium assertion'},trace:[{label:'시간 가중 평균',formula:'v̄ = ∫v_x dt / T; Ē = ∫E dt / T',note:'평형화 시간 이전은 제외하고 스텝 수가 아닌 실제 체류 시간으로 가중합니다.'},{label:'통계 오차',formula:'SEM = sampleStd(replica averages)/sqrt(Nreplicas)',note:'단일 궤적의 서로 상관된 스텝들을 독립 표본으로 세지 않습니다.'}],assumptions:['실공간 무한 균질 bulk, k-space는 주기적입니다. 소자 경계나 gain 계산이 아닙니다.','II를 끈 수송 분포를 계산합니다. iiOffMeanHazardS는 그 분포에 대한 가상 II율이며 실제 II를 포함한 α나 1/평균 이온화 거리로 해석하지 않습니다.','정해진 warmup을 제외했어도 평형화가 입증된 것은 아닙니다. 시간·warmup·격자 수렴 검사가 별도로 필요합니다.','한 replica라도 잘리면 최종 평균을 보류합니다.']};
}
function runBulkSweep(input){
 if(input.fieldVpm!==undefined)throw Error('fieldVpm: fieldValuesVpm and fieldVpm cannot both be supplied');
 const {fieldValuesVpm,...base}=input;if(!Array.isArray(fieldValuesVpm)||fieldValuesVpm.length<2||fieldValuesVpm.length>21||fieldValuesVpm.some((v,i)=>!Number.isFinite(v)||v<0||v>1e9||(i&&v<=fieldValuesVpm[i-1])))throw Error('fieldValuesVpm: 2..21 strictly increasing fields, 0..1e9 V/m');
 validateBulkInput({...base,fieldVpm:fieldValuesVpm[0]});if(input.maxRuntimeMs!==undefined)integer(input.maxRuntimeMs,'maxRuntimeMs',100,110000);const deadlineMs=performance.now()+(input.maxRuntimeMs??90000),runs=[],profile=[];
 for(const fieldVpm of fieldValuesVpm){const remaining=Math.floor(deadlineMs-performance.now());
  const result=remaining<100?{status:'not_started_runtime_limit',summary:{completed:0,requested:base.trials,velocity:{mean:null,standardError:null},energy:{mean:null,standardError:null}},diagnostics:{failures:{not_started_runtime_limit:1}}}:runBulkTransport({...base,fieldVpm,maxRuntimeMs:remaining});
  runs.push(result);profile.push({fieldVpm,fieldVpcm:fieldVpm/100,driftSpeedMps:result.summary.velocity.mean,driftStandardErrorMps:result.summary.velocity.standardError,meanEnergyEv:result.summary.energy.mean,energyStandardErrorEv:result.summary.energy.standardError,completed:result.summary.completed,requested:result.summary.requested,status:result.status});
 }
 return {model:'bulk_transport',status:runs.every(r=>r.status==='computed_bulk_transport_unvalidated')?'computed_bulk_sweep_unvalidated':'censored_bulk_sweep',input:structuredClone(input),profile,runs,diagnostics:{gammaAngularDivisions:input.gammaAngularDivisions,validation:fullBandValidationStatus,materialValidated:false,graphReproduced:false,warmupConverged:false,sharedRuntimeBudgetMs:input.maxRuntimeMs??90000,commonSeedAcrossFields:true},trace:[{label:'같은 수송 코어로 전계별 반복',formula:'각 E에서 ∫v dt/T, ∫energy dt/T를 독립 조건으로 계산',note:'원문 y 데이터는 계산 입력에 사용하지 않습니다. 같은 seed를 전계마다 재사용하므로 서로 다른 전계의 통계 오차가 독립이라고 가정하지 않습니다.'}],assumptions:['잘린 조건의 평균을 보류하며, 완료된 다른 전계 조건과 구분해 표시합니다.','시간·격자·통계 수렴 및 원문 물성 보정이 미완료인 연구 곡선입니다.']};
}
