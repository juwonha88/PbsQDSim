// Versioned portable expected-offspring/reward contract, independent of any MC.
import {number,integer,reachable,iterate,expectedSystem,relative} from './branching-kernel.mjs';
export function validateKernel(k){
 if(k?.schema!=='offspring-reward/v1')throw Error('kernel.schema: offspring-reward/v1 파일이 필요합니다.');
 if(k.unit!=='charge_over_q')throw Error('kernel.unit: charge_over_q이어야 합니다.');
 for(const key of ['materialId','calibrationId','fieldId','boundaryId','evidence'])if(typeof k[key]!=='string'||!k[key].trim())throw Error('kernel.'+key+': 필수입니다.');
 if(!Array.isArray(k.states)||k.states.length<1||k.states.length>256)throw Error('kernel.states: 1..256개가 필요합니다.');
 const n=k.states.length;
 for(const key of ['rows','reward','exitProbability','iiProbability','censoredProbability'])if(!Array.isArray(k[key])||k[key].length!==n)throw Error('kernel.'+key+': 상태 수와 같아야 합니다.');
 for(let i=0;i<n;i++){
  if(!Number.isFinite(k.reward[i]))throw Error(`kernel.reward[${i}]: 유한한 전하 기여가 필요합니다.`);
  for(const name of ['exitProbability','iiProbability','censoredProbability']){number(k[name][i],`kernel.${name}[${i}]`);if(k[name][i]>1)throw Error(`kernel.${name}[${i}]: 확률은 1 이하여야 합니다.`);}
  if(Math.abs(k.exitProbability[i]+k.iiProbability[i]+k.censoredProbability[i]-1)>1e-10)throw Error(`kernel.rows[${i}]: 탈출+이온화+잘림 확률 합이 1이 아닙니다.`);
  if(!Array.isArray(k.rows[i])||k.rows[i].length>2*n)throw Error(`kernel.rows[${i}]: 자손 가중치 배열이 필요합니다.`);
  for(const a of k.rows[i]){integer(a.to,'kernel.rows.to',0,n-1);number(a.weight,'kernel.rows.weight');}
  const sum=k.rows[i].reduce((s,a)=>s+a.weight,0);
  if(Math.abs(sum-3*k.iiProbability[i])>1e-10)throw Error(`kernel.rows[${i}]: 기대 자손 수는 3 × 첫 이온화 확률이어야 합니다.`);
 }
 if(!Array.isArray(k.initial)||!k.initial.length||k.initial.length>2*n)throw Error('kernel.initial: 초기 상태의 가중치가 필요합니다.');
 for(const a of k.initial){integer(a.to,'kernel.initial.to',0,n-1);number(a.weight,'kernel.initial.weight');}
 const mass=k.initial.reduce((s,a)=>s+a.weight,0);if(!(mass>0)||mass>2+1e-10)throw Error('kernel.initial: 총 초기 전하 수는 0 초과 2 이하여야 합니다.');
 return k;
}
export function validateSolverOptions(options){
 if(!options||typeof options!=='object')throw Error('options: recurrence settings required');integer(options.maxIterations,'maxIterations',1,20000);for(const name of ['iterationTolerance','residualTolerance']){number(options[name],name,0,true);if(options[name]>=1)throw Error(name+': 1 미만이어야 합니다.');}return options;
}
export function solveKernel(k,options){
 validateKernel(k);validateSolverOptions(options);
 if(options.expectedCalibrationId&&options.expectedCalibrationId!==k.calibrationId)throw Error('expectedCalibrationId: 다른 보정 모델의 커널입니다.');
 const selected=reachable(k.rows,k.initial),index=new Map(selected.map((v,i)=>[v,i])),bad=selected.filter(i=>k.censoredProbability[i]>0);
 const base={model:'kernel_recurrence',schema:k.schema,evidence:k.evidence,materialId:k.materialId,calibrationId:k.calibrationId,fieldId:k.fieldId,boundaryId:k.boundaryId,diagnostics:{states:k.states.length,reachableStates:selected.length,censoredReachableStates:bad.length,kernelStatisticalUncertaintyIncluded:false,stateGridValidated:false},assumptions:['입력된 기대 자손 커널의 평균 전하를 계산합니다. 실제 재료의 물리 검증과 구별합니다.','잘림이 있는 도달 가능 상태는 최종 평균에서 제외하거나 재정규화하지 않습니다.','반복 번호는 분기 깊이이며 실제 시간이 아닙니다.']};
 if(bad.length)return {...base,status:'censored_kernel',iterations:[],profile:[],probe:null};
 const rows=selected.map(i=>k.rows[i].map(a=>({to:index.get(a.to),weight:a.weight}))),rhs=selected.map(i=>k.reward[i]),select=v=>k.initial.reduce((s,a)=>s+a.weight*v[index.get(a.to)],0),iterations=[];
 const solved=iterate(rows,rhs,selected.map(()=>0),options,{onStep(step,v,d){iterations.push({step,M:select(v),...d});}});
 base.diagnostics.iterationResidual=solved.residual;
 if(!solved.values)return {...base,status:solved.status,iterations,profile:[],probe:null};
 // Signed charge can cancel to zero even for a non-extinguishing cascade.
 // Require a finite positive first moment for total progeny before publishing charge.
 const progeny=iterate(rows,selected.map(()=>1),selected.map(()=>0),options);
 base.diagnostics.progenyStatus=progeny.status;base.diagnostics.progenyResidual=progeny.residual;
 if(!progeny.values)return {...base,status:'branching_mean_not_converged',iterations,profile:[],probe:null};
 const direct=expectedSystem(rows,rhs),difference=direct.values?Math.max(...solved.values.map((v,i)=>relative(v,direct.values[i]))):null;base.diagnostics.directRelativeDifference=difference;
 if(difference===null||difference>1e-9)return {...base,status:'direct_crosscheck_failed',iterations,profile:[],probe:null};
 return {...base,status:'computed_kernel_unvalidated',iterations,profile:selected.map((id,i)=>({state:id,...k.states[id],chargeOverQ:solved.values[i]})),probe:{M:select(solved.values)},trace:[{label:'첫 비행 전하 + 자손의 기여',formula:'g(r+1) = reward + T g(r)'},{label:'동일 커널 직접해 비교',formula:'(I − T)g = reward',value:difference,unit:'1'}]};
}
