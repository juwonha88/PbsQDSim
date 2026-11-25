import {dosIonization} from './dolgos-dos.mjs';
import {createHash} from 'node:crypto';
import {integer,number} from './branching-kernel.mjs';
import {coefficient,coefficientParameters} from './local.mjs';
import {wilson} from './first-ionization.mjs';
import {rng,firstFlight,daughters,loadMaterial,validateFullBandInput} from './fullband.mjs';
import {transportTable} from './fullband.mjs';

// Only the new pair receives a generation tag. Child zero continues the parent.
export function thresholdTrial(initial,flight,{windowS,threshold,maxEvents}){
  const queue=[];
  const priority={exit:0,censored:1,ionization:2};
  function schedule(state,tag,birth){
    if(birth>=windowS)return;
    const f=flight(state,windowS-birth);
    if(f.status==='window')return;
    if(!(f.status in priority)||!Number.isFinite(f.time)||f.time<0)throw Error('invalid_flight');
    const time=birth+f.time;
    if(time>windowS)return;
    const event={...f,time,tag};
    let i=queue.length;
    while(i>0){
      const prior=queue[i-1];
      if(prior.time>time||(prior.time===time&&priority[prior.status]>=priority[event.status]))break;
      i--;
    }
    queue.splice(i,0,event);
  }
  schedule(initial,false,0);
  let live=0,events=0;
  while(queue.length){
    const event=queue.pop();
    if(++events>maxEvents)return {status:'censored',reason:'event_limit'};
    if(event.status==='censored')return {status:'censored',reason:event.reason};
    if(event.status==='exit'){if(event.tag)live--;continue;}
    live+=2;
    if(live>threshold)return {status:'hit',time:event.time};
    const children=typeof event.children==='function'?event.children():event.children;
    if(children?.length!==3)throw Error('invalid_daughters');
    for(let j=0;j<3;j++)schedule(children[j],j!==0||event.tag,event.time);
  }
  return {status:'miss'};
}

function rplRunner(p,field,random){
  const laws={};
  for(const species of ['electron','hole']){
    const law=p[species];
    const rate=p.impactIonization?coefficient(field,law):0;
    laws[species]={rate,dead:field>0?law.thresholdEv/field:Infinity,velocity:law.speedMps};
  }
  return {
    birth:()=>({x:0,species:'electron'}),
    flight:({x,species})=>{
      const e=species==='electron',{rate,dead,velocity}=laws[species],edge=e?p.widthM-x:x;
      const length=rate?dead-Math.log(1-random())/rate:Infinity;
      if(length>=edge)return {status:'exit',time:edge/velocity};
      const pos=e?x+length:x-length;
      const same={x:pos,species};
      return {status:'ionization',time:length/velocity,children:[same,same,{x:pos,species:e?'hole':'electron'}]};
    }
  };
}

// Monotone flight through a measured piecewise-constant field. Work is in eV
// for a unit charge and hazard is dimensionless. Edges are relative to the left boundary.
function cellRplRunner(p,edges,fields,random){
  const last=fields.length-1;
  const rates=Object.fromEntries(['electron','hole'].map(s=>[s,fields.map(f=>p.impactIonization?coefficient(f,p[s]):0)]));
  return {birth:()=>({x:0,species:'electron',cell:0}),flight:({x,species,cell})=>{
    const direction=species==='electron'?1:-1, speed=p[species].speedMps;
    let work=p[species].thresholdEv,hazard=-Math.log(1-random()),distance=0;
    for(let i=cell;i>=0&&i<=last;i+=direction){
      const edge=direction>0?edges[i+1]:edges[i],length=Math.abs(edge-x),F=fields[i];
      const dead=work<=0?0:F>0?Math.min(length,work/F):length;
      work=Math.max(0,work-dead*F);
      const rate=rates[species][i],mass=(length-dead)*rate;
      if(rate>0&&hazard<mass){
        const flight=dead+hazard/rate,at=x+direction*flight,same={x:at,species,cell:i};
        return {status:'ionization',time:(distance+flight)/speed,children:[same,same,{x:at,species:direction>0?'hole':'electron',cell:i}]};
      }
      hazard-=mass;distance+=length;x=edge;
    }
    return {status:'exit',time:distance/speed};
  }};
}

function scanConditions(p){
  if(p.fieldCases===undefined){
    number(p.widthM,'widthM',0,true);
    if(!Array.isArray(p.biasesV))throw Error('biasesV: 전압 목록이 필요합니다.');
    return p.biasesV.map(biasV=>({biasV,widthM:p.widthM,fieldDropV:biasV,leftM:0}));
  }
  if(p.widthM!==undefined||p.biasesV!==undefined)throw Error('fieldCases: 균일전계 입력과 중복 작성 불가합니다.');
  if(!Array.isArray(p.fieldCases))throw Error('fieldCases: 전압별 전계 표가 필요합니다.');
  return p.fieldCases.map(({biasV,edgesM,fieldsVpm},i)=>{
    const path='fieldCases.'+i;
    if(!Array.isArray(fieldsVpm)||fieldsVpm.length<1||fieldsVpm.length>1000||!Array.isArray(edgesM)||edgesM.length!==fieldsVpm.length+1)throw Error(path+': 경계 수 = 셀 전계 수 + 1');
    for(let j=0;j<edgesM.length;j++)if(!Number.isFinite(edgesM[j])||(j&&edgesM[j]<=edgesM[j-1]))throw Error(path+'.edgesM: 증가하는 좌표가 필요합니다.');
    fieldsVpm.forEach(f=>{number(f,path+'.fieldsVpm');if(p.model==='spad_fb'&&f>1e9)throw Error(path+'.fieldsVpm: <= 1e9');});
    const edges=edgesM.map(x=>x-edgesM[0]),fieldDropV=fieldsVpm.reduce((s,f,j)=>s+f*(edges[j+1]-edges[j]),0);
    number(fieldDropV,path);return {biasV,widthM:edges.at(-1),fieldDropV,leftM:edgesM[0],edges,fields:fieldsVpm};
  });
}

function fullBandConfig(p,fieldVpm){
  const {materialId,initialEnergyEv,phonons,impactIonization,maxStepS,maxEnergyStepEv,maxSteps,maxGeometryChecks,daughterDivisions,widthM,seed,windowS}=p;
  return validateFullBandInput({model:'fullband',materialId,widthM,fieldVpm,seed,trials:1,injection:{kind:'electron'},boundaryBirth:'inward_flux',initialEnergyEv,phonons,impactIonization,maxTimeS:windowS,maxStepS,maxEnergyStepEv,maxSteps,maxParticles:1,maxGeometryChecks,gammaAngularDivisions:p.gammaAngularDivisions,daughterDivisions:p.dosKernel?.divisions??daughterDivisions});
}
function fullBandRunner(table,config,random,deadlineMs){
  return {
    birth:()=>({...table.sampleFlux('electron',config.initialEnergyEv,random,1),x:0}),
    flight:(start,remaining)=>{
      const f=firstFlight(table,start,{...config,maxTimeS:remaining,deadlineMs,firstIonizationOnly:true,recordPath:false},random);
      if(f.reason==='time_limit')return {status:'window'};
      if(f.status==='ionization')return {status:f.status,time:f.time,children:()=>{
        const E=table.locate(f.state.band,f.state.u).energy;
        return config.iiPhysics?config.iiPhysics.children(f.state,E,random):daughters(table,f.state,E,random,config.daughterDivisions);
      }};
      return {status:f.status,time:f.time,reason:f.reason};
    }
  };
}

export function estimateVb(rows,target=.001){
  const hits=[];
  for(let i=0;i<rows.length;i++){
    const a=rows[i],b=rows[i+1];
    if(a.pb===target)hits.push(a.biasV);
    if(!b||a.pb===null||b.pb===null)continue;
    if((a.pb-target)*(b.pb-target)<0)hits.push(a.biasV+(target-a.pb)*(b.biasV-a.biasV)/(b.pb-a.pb));
  }
  if(rows.some(r=>r.pb===null)||hits.length!==1)return null;
  const v=hits[0];
  if(rows.some(r=>(r.biasV<v&&r.pb>target)||(r.biasV>v&&r.pb<target)))return null;
  return v;
}

const common=['model','widthM','biasesV','threshold','windowS','trials','seed','maxEvents','impactIonization','maxRuntimeMs','fieldCases'];
const fullFields=['initialEnergyEv','materialId','phonons','maxStepS','maxEnergyStepEv','maxSteps','maxGeometryChecks','daughterDivisions','dosKernel','gammaAngularDivisions'];
function validate(p){
  if(!['spad_rpl','spad_fb'].includes(p?.model))throw Error('model: spad_rpl / spad_fb');
  const rpl=p.model==='spad_rpl',allowed=new Set([...common,...(rpl?['electron','hole']:fullFields)]);
  for(const k of Object.keys(p))if(!allowed.has(k))throw Error(k+': incompatible input');
  integer(p.threshold,'threshold',0,1000);integer(p.maxEvents,'maxEvents',1,100000);
  integer(p.trials,'trials',1,100000);integer(p.seed,'seed',0,4294967295);
  number(p.windowS,'windowS',0,true);
  integer(p.maxRuntimeMs??90000,'maxRuntimeMs',100,110000);
  if(typeof p.impactIonization!=='boolean')throw Error('impactIonization: boolean required');
  if(!rpl&&p.dosKernel!==undefined){
    const d=p.dosKernel;
    if(!d||typeof d!=='object')throw Error('dosKernel: 설정이 필요합니다.');
    number(d.dosStepEv,'dosKernel.dosStepEv',.005);if(d.dosStepEv>.25)throw Error('dosKernel.dosStepEv: <=0.25 eV');
    integer(d.divisions,'dosKernel.divisions',2,32);
    number(d.prefactorElectron,'dosKernel.prefactorElectron',0,true);number(d.prefactorHole,'dosKernel.prefactorHole',0,true);
    if(p.daughterDivisions!==undefined)throw Error('daughterDivisions: DOS 분배 모드에서는 중복 입력할 수 없습니다.');
  }
  const scans=scanConditions(p),path=p.fieldCases?'fieldCases':'biasesV';
  if(!scans.length||scans.length>100)throw Error(path+': 1..100 voltage points required');
  scans.forEach(({biasV,widthM,fieldDropV},i)=>{
    number(biasV,path);if(i&&biasV<=scans[i-1].biasV)throw Error(path+': 증가하는 고유 전압을 입력하세요.');
    number(fieldDropV/widthM,path);if(!rpl)fullBandConfig({...p,widthM},fieldDropV/widthM);
  });
  if(rpl)for(const k of ['electron','hole']){
    coefficientParameters(p[k],k);number(p[k].thresholdEv,k+'.thresholdEv');number(p[k].speedMps,k+'.speedMps',0,true);
    for(const field of Object.keys(p[k]))if(!['A','Ecrit','exponent','thresholdEv','speedMps'].includes(field))throw Error(k+'.'+field+': incompatible input');
  }
  return scans;
}

export function runSpad(p,{offlineRuntimeMs}={}){
  const scans=validate(p);
  if(offlineRuntimeMs!==undefined)integer(offlineRuntimeMs,'offlineRuntimeMs',100,3600000);
  const runtimeBudgetMs=offlineRuntimeMs??p.maxRuntimeMs??90000;
  const rpl=p.model==='spad_rpl',deadline=performance.now()+runtimeBudgetMs;
  const material=rpl?null:loadMaterial(p.materialId);
  const table=rpl?null:transportTable(material,p);
  const iiPhysics=p.dosKernel?dosIonization(table,{...p.dosKernel,deadline}):null;
  const random=rng(p.seed),profile=[];
  for(const {biasV,widthM,leftM,fieldDropV,edges,fields} of scans){
    const field=fieldDropV/widthM;
    let runner;
    if(rpl)runner=edges?cellRplRunner(p,edges,fields,random):rplRunner(p,field,random);
    else{
      const config=fullBandConfig({...p,widthM},field);
      if(iiPhysics)config.iiPhysics=iiPhysics;
      if(edges)config.fieldCells={edges,fields};
      runner=fullBandRunner(table,config,random,deadline);
    }
    let hits=0,misses=0,censored=0,notStarted=0,mean=0,m2=0;
    const reasons={};
    for(let i=0;i<p.trials;i++){
      if(performance.now()>deadline||(table&&table.checks>p.maxGeometryChecks)){
        const remaining=p.trials-i,reason=performance.now()>deadline?'runtime_limit':'geometry_limit';
        notStarted=remaining;censored+=remaining;reasons[reason]=(reasons[reason]??0)+remaining;break;
      }
      let trial;
      try{trial=thresholdTrial(runner.birth(),runner.flight,p);}catch(error){
        if(rpl)throw error;
        trial={status:'censored',reason:error.message};
      }
      if(trial.status==='miss'){misses++;continue;}
      if(trial.status==='censored'){censored++;reasons[trial.reason]=(reasons[trial.reason]??0)+1;continue;}
      hits++;
      const timePs=trial.time*1e12,delta=timePs-mean;
      mean+=delta/hits;m2+=delta*(timePs-mean);
    }
    const [lower95,upper95]=censored?[null,null]:wilson(hits,p.trials);
    profile.push({biasV,pb:censored?null:hits/p.trials,lower95,upper95,meanTimePs:!censored&&hits?mean:null,jitterPs:!censored&&hits>1?Math.sqrt(m2/hits):null,hits,misses,censored,started:p.trials-notStarted,notStarted,censoredAfterStart:censored-notStarted,trials:p.trials,minFraction:hits/p.trials,maxFraction:(hits+censored)/p.trials,meanFieldVpm:field,fieldDropV,leftM,widthM,censorReasons:Object.entries(reasons).map(([k,n])=>k+'='+n).join(', ')});
  }
  const vb=estimateVb(profile);
  for(const row of profile)row.excessBiasV=vb===null?null:row.biasV-vb;
  const censored=profile.reduce((n,r)=>n+r.censored,0);
  return {model:p.model,status:censored?'censored_spad':'computed_spad_unvalidated',input:structuredClone(p),profile,summary:{vb,censored,trials:p.trials*profile.length},
    ionizationNodes:iiPhysics?Object.fromEntries(['electron','hole'].map(s=>[s,iiPhysics.nodes().filter(n=>n.species===s)])):{},diagnostics:{runtimeBudgetMs,gamma:table?.stats,ionizationModel:rpl?'enabled_RPL':iiPhysics?'2011_RKA_CMA_band_grouped':'2012_empirical_rate_joint_DOS_split',graphReproduced:false,materialValidated:false,materialSHA256:material?createHash('sha256').update(JSON.stringify(material)).digest('hex'):null,geometryChecks:table?.checks??null},
    trace:[{label:'인가 역전압의 크기',formula:p.fieldCases?'Δφ = Σ Fᵢ Δxᵢ':'F = Vr / W',note:p.fieldCases?'입력한 양끝 좌표를 흡수 공핍 경계로 사용합니다.':'활성층 전체가 공핍되고 인가 전압이 전부 이 층에 걸린다고 가정합니다.'},
      {label:'비행',formula:rpl&&p.fieldCases?'Σ F Δx = Eth 이후 Σ αenabled Δx = −ln(U), Δt = 거리/v':rpl?'L = Eth/F − ln(U)/αenabled(F), Δt = min(L, 경계거리)/v':'3차원 k와 밴드 속도로 전파 → 포논 산란, 탈출 또는 첫 이온화',note:'전자 한 개를 왼쪽에서 주입합니다.'},
      {label:'판정',formula:'tb = 최초 N생존,II(t) > 문턱 시각',note:'이온화마다 새 쌍만 두 개 더하고, 그 전하가 빠져나가면 한 개 뺍니다.'},
      {label:'확률·시간',formula:'Pb = 성공 수 / 전체 시행 수, jitter = √〈(tb − 평균 tb)²〉',note:'시간 통계는 성공한 시행에 한합니다. 미확정 시행이 있으면 해당 조건의 추정치를 보류합니다.'}],
    assumptions:['0..W 전 구간이 공핍층이며 양쪽은 흡수 경계입니다. 공간전하와 회로 피드백은 생략했습니다.',rpl?'RPL은 이온화 뒤 모든 후속 전하를 cold 상태로 재시작하고 종별 일정 속도를 사용합니다.':(p.gammaAngularDivisions?'첫 전도대 Γ의 0.4 eV 이하에 해석식을 적용했습니다. 상위 밴드와 소자 모델의 정량 재현은 미검증입니다.':'기본 local-EPM GaAs의 저에너지 Γ 속도 검증은 실패 상태입니다.')+' 초기 상태는 지정 에너지에서 소자 안으로 들어오는 전자 플럭스로 표집합니다.', ...(iiPhysics?['RKA/CMA 계산에 스핀 2를 포함한 밴드별 local-EPM DOS를 사용했습니다. 원문의 valley 분할·보정과 일치 여부는 미확인입니다. ionizationNodes는 이번 궤적에서 조회한 에너지 격자점입니다.']:[]),'Vb는 Pb=0.001의 유일한 표본 교차에서 선형 보간한 값입니다. 95% 구간은 전압별 이항 표본 오차만 나타냅니다.']};
}
