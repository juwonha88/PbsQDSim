import {loadMaterial,transportTable,firstFlight,validateFullBandInput,rng} from './fullband.mjs';
import {number,integer} from './branching-kernel.mjs';
import {dosIonization} from './dolgos-dos.mjs';

// S22 p.91; S23 PDF p.117 §6.1.1. Only intervals with two observed II endpoints.
export function taggedPaths(initial,flight,follow,p,saved){
  let state=initial,{t=0,last=null,drift=0,chord=0,arc=0,count=0,events=0}=saved??{};
  const samples=saved?[...saved.samples]:[];
  while(t<p.maxTimeS){
    const f=flight(state,p.maxTimeS-t,()=>({t,last,drift,chord,arc,count,events,samples}));
    if(f.status==='censored'&&f.reason==='time_limit')return {complete:true,events,count,drift,chord,arc,samples};
    if(f.status!=='ionization')return {complete:false,reason:f.reason,events,count,drift,chord,arc,samples};
    if(!(f.time>0)||t+f.time<=t)throw Error('bulk_interval_time_stall');
    t+=f.time;
    if(t>=p.warmupS){
      events++;
      if(last!==null){
        const dx=(f.state.x-last)*(initial.species==='electron'?1:-1);
        count++;drift+=dx;chord+=Math.abs(dx);arc+=f.moments.arcLengthM;
        if(samples.length<200)samples.push({eventTimePs:t*1e12,driftDistanceM:dx,axialDistanceM:Math.abs(dx),travelDistanceM:f.moments.arcLengthM});
      }
      last=f.state.x;
    }
    if(t>=p.maxTimeS)break;
    try{state=follow(f);}catch(e){return {complete:false,reason:e.message,events,count,drift,chord,arc,samples};}
  }
  return {complete:true,events,count,drift,chord,arc,samples};
}

export function runBulkPaths(input,continuation){
  if(continuation&&(input.trials!==1||input.fieldValuesVpm!==undefined))throw Error('trials: 이어 계산은 단일 전계, 궤적 1개를 선택하세요.');
  const {fieldValuesVpm,warmupS,pathMeasurement,...rest}=input;
  if(input.model!=='bulk_transport'||!input.impactIonization)throw Error('impactIonization: 연속 II 거리 모드는 충격이온화를 켜야 합니다.');
  if(!['electron','hole'].includes(input.injection?.kind))throw Error('injection.kind: 단일 종이 필요합니다.');
  if(input.ionizationCarriers!=='both'&&input.ionizationCarriers!==undefined&&input.ionizationCarriers!==input.injection.kind)throw Error('ionizationCarriers: 추적할 종의 II를 켜세요.');
  for(const k of ['widthM','boundaryBirth','maxParticles','kernelTraining','daughterDivisions','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates'])if(input[k]!==undefined)throw Error(k+': incompatible bulk input');
  if(!pathMeasurement||!['axial_separation','drift_projection','trajectory_length'].includes(pathMeasurement.lengthDefinition))throw Error('pathMeasurement.lengthDefinition: 거리 규약을 선택하세요.');
  for(const key of Object.keys(pathMeasurement))if(!['lengthDefinition','dosStepEv','divisions'].includes(key))throw Error('pathMeasurement.'+key+': 알 수 없는 거리 설정입니다.');
  integer(pathMeasurement.divisions,'pathMeasurement.divisions',2,32);
  number(pathMeasurement.dosStepEv,'pathMeasurement.dosStepEv',.005);if(pathMeasurement.dosStepEv>.25)throw Error('pathMeasurement.dosStepEv: <=0.25 eV');
  number(warmupS,'warmupS');if(warmupS>=input.maxTimeS)throw Error('warmupS: 관찰 시간보다 작아야 합니다.');
  if(fieldValuesVpm!==undefined&&input.fieldVpm!==undefined)throw Error('fieldValuesVpm: 전계 입력 중복');
  const fields=fieldValuesVpm??[input.fieldVpm];
  if(!Array.isArray(fields)||!fields.length||fields.length>21||fields.some((x,i)=>!Number.isFinite(x)||!(x>0)||x>1e9||(i&&x<=fields[i-1])))throw Error('fieldVpm: 양의 오름차순 전계가 필요합니다.');
  const p={...rest,model:'fullband',boundaryBirth:'isotropic_shell',fieldVpm:fields[0]};
  validateFullBandInput(p,{bulk:true,singleFlight:true});integer(p.trials,'trials',1,512);
  const species=p.injection.kind,material=loadMaterial(p.materialId),deadline=performance.now()+(p.maxRuntimeMs??90000);
  const profile=[],runs=[];
  for(const fieldVpm of fields){
    const table=transportTable(material,p),random=rng(continuation?.saved?.randomState??p.seed);
    const physics=dosIonization(table,{dosStepEv:pathMeasurement.dosStepEv,divisions:pathMeasurement.divisions,prefactorElectron:.03,prefactorHole:1000,deadline});
    const rows=[];
    for(let j=0;j<p.trials;j++){
      try{
        if(performance.now()>deadline)throw Error('not_started_runtime_limit');
        let saved=continuation?.saved;
        const start=saved?.flight.state??{...table.sample(species,p.initialEnergyEv,random),x:0};
        const flight=(s,remaining,progress)=>{
          const controls=continuation&&{saved:saved?.flight,every:continuation.every,save:flightState=>continuation.save({flight:flightState,lineage:progress(),randomState:random.state()})};
          saved=null;
          return firstFlight(table,s,{...p,bulkObservation:true,trackPathLength:true,warmupS:0,fieldVpm,iiPhysics:physics,firstIonizationOnly:true,recordPath:false,maxTimeS:remaining,deadlineMs:deadline},random,controls);
        };
        const follow=f=>{
          const E=table.locate(f.state.band,f.state.u).energy;
          return physics.children(f.state,E,random)[random()<.5?0:1];
        };
        rows.push(taggedPaths(start,flight,follow,{warmupS,maxTimeS:p.maxTimeS},saved?.lineage));
      }catch(e){rows.push({complete:false,reason:e.message});}
    }
    const sum=k=>rows.reduce((s,r)=>s+(r[k]??0),0),n=sum('count'),complete=rows.filter(r=>r.complete).length;
    const distances={axial_separation:sum('chord'),drift_projection:sum('drift'),trajectory_length:sum('arc')};
    const length=distances[pathMeasurement.lengthDefinition];
    const coefficient=complete===rows.length&&n&&length>0?n/length/100:null;
    profile.push({inverseFieldCmPerV:100/fieldVpm,coefficientPerCm:coefficient,fieldVpm,events:sum('events'),intervals:n,completed:complete,requested:p.trials,
      meanSeparationM:coefficient===null?null:length/n,censorReasons:[...new Set(rows.filter(r=>!r.complete).map(r=>r.reason))].join(', '),status:complete<rows.length?'censored':coefficient===null?'insufficient_intervals':'sample_estimate_unvalidated'});
    runs.push({fieldVpm,replicas:rows,gamma:table.stats});
  }
  const status=profile.some(r=>r.status==='censored')?'censored_bulk_paths':profile.some(r=>r.coefficientPerCm===null)?'insufficient_bulk_intervals':'computed_bulk_paths_unvalidated';
  return {model:'bulk_transport',status,input:structuredClone(input),profile,runs,diagnostics:{graphReproduced:false,materialValidated:false,warmupConverged:false,lengthDefinition:pathMeasurement.lengthDefinition,reference:'S22 PDF p.91; S23 PDF p.117 §6.1.1; S14 Eqs.13–17 for II rate and daughters'},
    trace:[{label:'같은 종의 전하 한 개를 추적',formula:'II 이후 같은 종 자손 둘 중 하나를 확률 ½로 선택',note:'warmup 이후 두 II 시점이 모두 관측된 구간만 셉니다.'},{label:'평균 거리의 역수',formula:'계수 [cm⁻¹] = 구간 수 / 거리 합 [m] / 100'}],
    assumptions:['축 거리, 부호 있는 전계 방향 변위, 3차원 이동 경로 길이 중 선택한 규약을 기록합니다. 원문의 세부 거리 규약과 일치 여부는 미확인입니다.','짧은 관측창은 긴 구간을 덜 표집할 수 있습니다. 한 궤적 안의 연속 구간은 독립 표본으로 가정하지 않습니다.','동일 종 후속 입자 선택은 S23을 따르고, 에너지·밴드 표본은 현재 RKA/CMA 경로를 사용합니다. 초기 valley 유지 및 원문 포논 보정은 미완료입니다.']};
}
