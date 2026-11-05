import {finite,grid,VERSION} from './local.mjs';
// Nonlocal review Eq.(7): shifted exponential, not a full-band carrier model.
export function pathAt(z,rate,dead) {
  finite(z,'distance');finite(rate,'enabled coefficient',0,false);finite(dead,'dead space');
  if(z<dead)return {pdf:0,cdf:0};
  return {pdf:rate*Math.exp(-rate*(z-dead)),cdf:-Math.expm1(-rate*(z-dead))};
}
export function seeded(seed) {
  let state=seed>>>0;
  return ()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
}
export function samplePath(rate,dead,random) {
  return dead-Math.log1p(-random())/rate;
}
export function avalancheTrial(p,injection,random) {
  // x=0 -> W electron motion; W -> 0 hole motion. Gain = 1 + ionization count.
  const pending=[{x:injection==='electron'?0:p.width,e:injection==='electron'}];
  let events=0;
  while(pending.length) {
    const particle=pending.pop(),rate=particle.e?p.rateElectron:p.rateHole,dead=particle.e?p.deadElectron:p.deadHole;
    const distance=samplePath(rate,dead,random),available=particle.e?p.width-particle.x:particle.x;
    if(distance>=available) continue;
    if(events>=p.maxEvents) return null;
    events++;
    const x=particle.x+(particle.e?distance:-distance);
    // Reset incident carrier plus an electron/hole daughter pair at each event.
    pending.push({x,e:particle.e},{x,e:true},{x,e:false});
  }
  return 1+events;
}
export function runAvalanche(p,injection) {
  const random=seeded((p.seed+(injection==='hole'?0x9e3779b9:0))>>>0);
  let completed=0,censored=0,mean=0,m2=0;
  for(let i=0;i<p.trials;i++) {
    const m=avalancheTrial(p,injection,random);
    if(m===null){censored++;continue;}
    completed++;const delta=m-mean;mean+=delta/completed;m2+=delta*(m-mean);
  }
  // Do not condition statistics on completed paths: any censored trial invalidates estimates.
  return {trials:p.trials,completed,censored,mean:censored?null:mean,standardError:censored||completed<2?null:Math.sqrt(m2/(completed-1)/completed),F:censored?null:1+(m2/completed)/(mean*mean),status:censored?'censored':'ok'};
}
export function runPath(input) {
  if(!input||input.model!=='path')throw new Error('model은 path이어야 합니다.');
  const p={rateElectron:finite(input.rateElectron,'rateElectron',0,false),rateHole:finite(input.rateHole,'rateHole',0,false),deadElectron:finite(input.deadElectron,'deadElectron'),deadHole:finite(input.deadHole,'deadHole')};
  if(input.width!==undefined&&input.width!==null&&input.width!=='')p.width=finite(input.width,'width',0,false);
  const probeDistance=finite(input.probeDistance,'probeDistance');
  const path=grid(0,input.pathMax,input.points).map(distance=>{const e=pathAt(distance,p.rateElectron,p.deadElectron),h=pathAt(distance,p.rateHole,p.deadHole);return {distance,pdfElectron:e.pdf,pdfHole:h.pdf,cdfElectron:e.cdf,cdfHole:h.cdf};});
  const e=pathAt(probeDistance,p.rateElectron,p.deadElectron),h=pathAt(probeDistance,p.rateHole,p.deadHole);
  const meanElectron=p.deadElectron+1/p.rateElectron,meanHole=p.deadHole+1/p.rateHole;
  const probe={meanElectron,meanHole,inverseMeanElectron:1/meanElectron,inverseMeanHole:1/meanHole,pdfElectron:e.pdf,pdfHole:h.pdf,cdfElectron:e.cdf,cdfHole:h.cdf};
  const trace=[];
  for(const [name,rate,dead,mean] of [['전자',p.rateElectron,p.deadElectron,meanElectron],['정공',p.rateHole,p.deadHole,meanHole]]) {
    trace.push({label:`${name} 경로 PDF`,formula:'h(z)=0 (z<d); λ exp[−λ(z−d)] (z≥d)',substitution:`λ=${rate} m⁻¹, d=${dead} m, z=${probeDistance} m`,value:name==='전자'?e.pdf:h.pdf,unit:'m⁻¹'});
    trace.push({label:`${name} 경로 CDF`,formula:'H(z)=0 (z<d); 1−exp[−λ(z−d)] (z≥d)',substitution:`λ=${rate}, z−d=${probeDistance-dead}`,value:name==='전자'?e.cdf:h.cdf,unit:'1'});
    trace.push({label:`${name} 평균 경로`,formula:'⟨L⟩ = d + 1/λ',substitution:`${dead} + 1/${rate}`,value:mean,unit:'m'});
    trace.push({label:`${name} 역평균 경로 계수`,formula:'αasymptotic = 1/⟨L⟩ = λ/(1+λd)',substitution:`1/${mean}`,value:1/mean,unit:'m⁻¹'});
  }
  let mc;
  if(input.trials!==null&&input.trials!==undefined&&input.trials!=='') {
    finite(p.width,'MC device width',0,false);
    if(!Number.isInteger(input.trials)||input.trials<2||input.trials>5000)throw new Error('trials: 2–5000 정수가 필요합니다.');
    if(!Number.isInteger(input.seed)||input.seed<0||input.seed>4294967295)throw new Error('seed: 0–4294967295 정수가 필요합니다.');
    if(!Number.isInteger(input.maxEvents)||input.maxEvents<1||input.maxEvents>10000||input.trials*input.maxEvents>2000000)throw new Error('maxEvents: 1–10000 정수, trials × maxEvents ≤ 2000000이어야 합니다.');
    Object.assign(p,{trials:input.trials,seed:input.seed,maxEvents:input.maxEvents});
    mc={electron:runAvalanche(p,'electron'),hole:runAvalanche(p,'hole')};
    trace.push({label:'MC 이득과 초과잡음',formula:'M = ⟨m⟩; F = ⟨m²⟩/⟨m⟩²; m=1+Nionization',substitution:`trials=${p.trials}, seed=${p.seed}, maxEvents=${p.maxEvents}`,value:mc.electron.mean,unit:'1'});
  }
  return {version:VERSION,model:'path',input:structuredClone(input),path,probe,trace,...(mc?{mc}:{}),assumptions:[
    '균일 전계의 shifted-exponential 경로 모형: nonlocal review Eq.(7). λ는 dead space 이후 enabled coefficient입니다.',
    'λ와 d는 독립 입력입니다. λ를 국소 이온화 계수 또는 1/평균 경로와 자동 동일시하지 않습니다.',
    'dead space를 임계 에너지로부터 자동 생성하지 않습니다. 산란 없는 d≈Eth/(qE)는 조잡한 하한 추정이며 실제 경로의 독립 예측이 아닙니다.',
    'MC는 순수 주입·고정 균일 전계·독립 경로·모든 이온화 후 동일 PDF로 reset하는 hard-threshold 시나리오입니다.',
    '실제 primary/secondary의 에너지·경로 분포 차이, 공간전하, 에너지 냉각, PbS full-band 수송은 포함하지 않습니다.',
    'MC의 한 경로라도 이벤트 한도에 걸리면 평균·F 추정은 무효 처리합니다. 완료된 경로만 선택해 평균내지 않습니다.',
    '유한 경로 그래프의 CDF 끝이 1보다 작으면 표시 범위 밖 tail이 남아 있습니다. 임의 재정규화하지 않습니다.'
  ]};
}
