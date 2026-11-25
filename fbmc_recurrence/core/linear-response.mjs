import {runNonlocalMc} from './nonlocal.mjs';
import {integer,number} from './branching-kernel.mjs';
import {wilson} from './first-ionization.mjs';

function signedBias(value){
  if(!Number.isFinite(value))throw Error('biasV: 유한한 부호 있는 전압이 필요합니다.');
  return value;
}
function distinct(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('conditions: 1..100개 전압 조건을 입력하세요.');
  const voltages=rows.map(r=>signedBias(r?.biasV));
  if(new Set(voltages).size!==rows.length)throw Error('conditions: 같은 전압을 중복 입력할 수 없습니다.');
}

export function eqeRatio(p){
  if(p?.model!=='eqe_ratio')throw Error('model: eqe_ratio');
  if(typeof p.sample!=='string'||!p.sample.trim())throw Error('sample: 시료·패널 이름이 필요합니다.');
  number(p.wavelengthNm,'wavelengthNm',0,true);signedBias(p.referenceV);distinct(p.conditions);
  const ref=p.conditions.find(r=>r.biasV===p.referenceV);
  if(!ref)throw Error('referenceV: 입력한 전압 중에서 선택하세요.');
  number(ref.eqePercent,'referenceV',0,true);
  const profile=p.conditions.map(r=>({biasV:r.biasV,eqeRatio:number(r.eqePercent,'conditions.eqePercent')/ref.eqePercent,eqePercent:r.eqePercent})).sort((a,b)=>a.biasV-b.biasV);
  return {model:p.model,status:'computed_measured_eqe_ratio',input:structuredClone(p),profile,
    trace:[{label:'동일 시료·동일 파장 응답비',formula:'R(V) = EQE_net(V) / EQE_net(Vref)',note:'분모는 선택한 기준 전압에서의 암전류 차감 EQE입니다.'}],
    assumptions:['같은 시료와 파장, 같은 교정 방식의 값만 비교합니다. 기준 전압의 비증배 여부와 전압별 수집 효율은 별도 확인이 필요합니다.']};
}

export function linearGain(p){
  if(p?.model!=='linear_gain')throw Error('model: linear_gain');
  distinct(p.conditions);integer(p.tailThreshold,'tailThreshold',1,1000000);
  integer(p.trials,'trials',2,20000);integer(p.seed,'seed',0,4294967295);
  const profile=[],distributions={},details=[];
  for(const row of p.conditions){
    if(!Array.isArray(row.fieldProfile)||!Array.isArray(row.generationProfile))throw Error('conditions: 전계와 생성 분포가 필요합니다.');
    const input={model:'nonlocal',electron:p.electron,hole:p.hole,injection:{kind:'generation'},fieldProfile:row.fieldProfile,generationProfile:row.generationProfile,gridPoints:p.gridPoints,mc:{trials:p.trials,seed:p.seed,maxEvents:p.maxEvents,maxParticles:p.maxParticles,maxTotalParticles:p.maxTotalParticles}};
    const r=runNonlocalMc(input);
    let tail=null,lo=null,hi=null;
    if(r.gainDistribution){
      const hits=r.gainDistribution.reduce((s,b)=>s+(b.gain>=p.tailThreshold?b.count:0),0);
      tail=hits/p.trials;[lo,hi]=wilson(hits,p.trials);
      distributions[row.biasV+' V']=r.gainDistribution;
    }
    let fieldDropV=0;
    for(let i=1;i<row.fieldProfile.length;i++){
      const a=row.fieldProfile[i-1],b=row.fieldProfile[i];fieldDropV+=(b.x-a.x)*(a.field+b.field)/2;
    }
    profile.push({biasV:row.biasV,M:r.statistics?.M??null,meanSE:r.statistics?.MStandardError??null,tailProbability:tail,tailLower95:lo,tailUpper95:hi,fieldDropV,trials:p.trials,censored:r.diagnostics.truncatedTrials});
    details.push({biasV:row.biasV,...r.diagnostics});
  }
  profile.sort((a,b)=>a.biasV-b.biasV);
  return {model:p.model,status:profile.some(r=>r.censored)?'censored_linear_gain':'computed_linear_gain_unvalidated',input:structuredClone(p),profile,distributions,
    diagnostics:{conditions:details,materialValidated:false,graphReproduced:false},
    trace:[{label:'자유 전하 출생',formula:'p(x|V) = Gfree(x,V) / ∫Gfree dx',note:'생성 분포에서 위치 하나를 뽑아 전자와 정공을 함께 출발시킵니다.'},
      {label:'수집 전하',formula:'m = 1 + 전체 충격이온화 횟수, M = 〈m〉',note:'각 경로의 유도 전하 합도 별도로 검사합니다.'},
      {label:'큰 증배 사건',formula:'P(m ≥ m*) = 기준 이상 시행 수 / 전체 시행 수',note:'같은 난수 seed를 각 전압에 사용합니다.'}],
    assumptions:['1D 완전 수집, 입력한 비음수 전계에서 단방향 이동, 이온화 후 에너지 초기화, 트랩·접촉 주입 생략.','바이어스 부호는 시료 측정 관례를 보존합니다. 두께 방향 전계 크기의 적분은 fieldDropV에서 확인하세요.','분포와 평균은 해당 조건에서 모든 시행이 종료되었을 때 표시합니다.']};
}
