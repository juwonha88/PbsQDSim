import {fullBandValidationStatus} from './validation-status.mjs';
// Pilotto SISPAD 2020 p.3 Eqs.(3),(6): spatial first-II coefficient.
// Escape events stay in the source population; earlier II events are removed.
import {createHash} from 'node:crypto';
import {FullBandTable} from './fullband-table.mjs';
import {validateFullBandInput,loadMaterial,rng,firstFlight} from './fullband.mjs';
import {integer,number} from './branching-kernel.mjs';
export function wilson(success,total){if(total<=0)return [null,null];const z=1.959963984540054,a=z*z,p=success/total,center=(p+a/(2*total))/(1+a/total),half=z*Math.sqrt(p*(1-p)/total+a/(4*total*total))/(1+a/total);return [success===0?0:Math.max(0,center-half),success===total?1:Math.min(1,center+half)];}
export function firstIonizationProfile(events,{widthM,bins,species}){
 number(widthM,'widthM',0,true);integer(bins,'positionBins',2,200);if(!['electron','hole'].includes(species))throw Error('injection.kind: electron / hole');if(!Array.isArray(events)||!events.length)throw Error('events: nonempty observations required');
 const counts=Array(bins).fill(0),dx=widthM/bins;let left=0,right=0,censored=0;
 for(const e of events){if(e.status==='censored'){censored++;continue;}if(e.status==='exit'){if(e.side==='left')left++;else if(e.side==='right')right++;else throw Error('events.side: left / right');continue;}if(e.status!=='ionization'||!Number.isFinite(e.x)||e.x<0||e.x>widthM)throw Error('events: invalid first-II location');counts[Math.min(bins-1,Math.floor(e.x/dx))]++;}
 const n=events.length,ii=counts.reduce((a,b)=>a+b,0),profile=Array(bins),ordered=Array.from({length:bins},(_,i)=>species==='electron'?i:bins-1-i);let prior=0;
 for(const i of ordered){const atRisk=n-prior,count=counts[i],alpha=censored||!atRisk?null:count/(dx*atRisk),[lo,hi]=censored?[null,null]:wilson(count,atRisk);profile[i]={xM:(i+.5)*dx,xNm:(i+.5)*dx*1e9,count,atRisk,priorII:prior,probabilityMass:censored?null:count/n,alphaMInverse:alpha,alphaPerCm:alpha===null?null:alpha/100,lower95MInverse:lo===null?null:lo/dx,upper95MInverse:hi===null?null:hi/dx};prior+=count;}
 return {profile,summary:{requested:n,firstII:ii,escapeLeft:left,escapeRight:right,censored,firstIIProbability:censored?null:ii/n,escapeProbability:censored?null:(left+right)/n,probabilityMassResidual:(ii+left+right+censored)/n-1,uncertainty:'binwise Wilson 95%; not simultaneous bands; no model/grid uncertainty'},status:censored?'censored_first_ionization':'computed_first_ionization_unvalidated'};
}
export function runFirstIonization(input){
 if(input?.model!=='first_ionization')throw Error('model: first_ionization required');
 for(const k of ['kernelTraining','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates','maxParticles','daughterDivisions','boundaryBirth'])if(input[k]!==undefined)throw Error(k+': incompatible first-ionization input');
 const {positionBins,probePositionM,birthConvention,...rest}=input,p={...rest,model:'fullband',boundaryBirth:birthConvention};
 validateFullBandInput(p,{singleFlight:true});if(!['electron','hole'].includes(p.injection.kind))throw Error('injection.kind: choose one species');integer(positionBins,'positionBins',2,200);number(probePositionM,'probePositionM');if(probePositionM>p.widthM)throw Error('probePositionM: outside device');
 if(birthConvention==='inward_flux'&&probePositionM!==(p.injection.kind==='electron'?0:p.widthM))throw Error('birthConvention: inward_flux requires the injecting boundary');
 const deadlineMs=performance.now()+(p.maxRuntimeMs??90000);const material=loadMaterial(p.materialId),table=new FullBandTable(material,{maxGeometryChecks:p.maxGeometryChecks}),random=rng(p.seed),events=[],failures={};let path=[],maxWorkResidualEv=0;
 for(let i=0;i<p.trials;i++){
  const skipReason=table.checks>table.limit?'not_started_work_limit':performance.now()>deadlineMs?'not_started_runtime_limit':null;if(skipReason){events.push({status:'censored',reason:skipReason});failures[skipReason]=(failures[skipReason]??0)+1;continue;}
  try{const species=p.injection.kind,state=birthConvention==='inward_flux'?table.sampleFlux(species,p.initialEnergyEv,random,species==='electron'?1:-1):table.sample(species,p.initialEnergyEv,random),flight=firstFlight(table,{...state,x:probePositionM},{...p,firstIonizationOnly:true,deadlineMs},random);maxWorkResidualEv=Math.max(maxWorkResidualEv,flight.maxWorkResidualEv);if(i===0)path=flight.path;
   if(flight.status==='ionization'&&(flight.state.x< -1e-12*p.widthM||flight.state.x>p.widthM*(1+1e-12)))throw Error('first_II_outside_device');const event=flight.status==='ionization'?{status:'ionization',x:Math.max(0,Math.min(p.widthM,flight.state.x))}:flight.status==='exit'?{status:'exit',side:flight.state.x<=p.widthM/2?'left':'right'}:{status:'censored',reason:flight.reason};if(event.status==='censored')failures[event.reason]=(failures[event.reason]??0)+1;events.push(event);
  }catch(e){events.push({status:'censored',reason:e.message});failures[e.message]=(failures[e.message]??0)+1;}
 }
 const result=firstIonizationProfile(events,{widthM:p.widthM,bins:positionBins,species:p.injection.kind});
 return {...result,model:'first_ionization',input:structuredClone(input),path,diagnostics:{validation:fullBandValidationStatus,runtimeBudgetMs:p.maxRuntimeMs??90000,geometryChecks:table.checks,fullScanEquivalentChecks:table.fullScanEquivalentChecks,maxWorkResidualEv,failures,materialSHA256:createHash('sha256').update(JSON.stringify(material)).digest('hex'),graphReproduced:false,materialValidated:false},trace:[{label:'원문 위치별 첫 이온화 계수',formula:'α(x|x′) = N_II(bin) / [Δx (N_generated − N_II(before bin))]',note:'S16 PDF p.3 Eqs.(3),(6). 전자는 왼쪽부터, 정공은 오른쪽부터 누적합니다. 탈출을 위험집단에서 임의로 제거하지 않습니다.'},{label:'생성 위치 뒤쪽의 이온화',formula:'전자: 적분 시작 0, 정공: 적분 시작 W',note:'원문대로 출생 위치 이전에서 일어난 첫 II도 포함합니다.'}],assumptions:['평균 gain이나 bulk α와 다른 물리량입니다.','일차 출생 상태의 첫 비행만 추적하며, II 후 자손을 생성하지 않습니다.','잘린 시행이 하나라도 있으면 확률·계수의 최종 추정치를 보류합니다.','표본의 Wilson 구간은 물성 모델·시간·격자 오차를 포함하지 않습니다.','현재 local-EPM 혼합 물성이므로 원문 Fig.10 재현은 아직 미검증입니다.']};
}
