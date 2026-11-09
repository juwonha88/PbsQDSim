// Effective parabolic-band transport MC; see research/energy_contract.md.
// All material parameters and energy-dependent rates are explicit user inputs.
const Q=1.602176634e-19, KB_EV=8.617333262145e-5;
const KEYS=['elastic','emission','absorption','ionization'];
function finite(x,name,min=0,strict=false){if(typeof x!=='number'||!Number.isFinite(x)||(strict?x<=min:x<min))throw Error(`${name}: 유한한 ${strict?'초과':'이상'} ${min} 값이 필요합니다.`);return x}
function integer(x,name,min,max){if(!Number.isInteger(x)||x<min||x>max)throw Error(`${name}: ${min}..${max} 정수 필요`);return x}
function rng(seed){let state=seed>>>0;return()=>{state=(state+0x6d2b79f5)>>>0;let x=state;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return(((x^(x>>>14))>>>0)+.5)/4294967296}}
function norm(v){return Math.hypot(...v)}
function kinetic(v,m){return m*v.reduce((s,x)=>s+x*x,0)/(2*Q)}
function direction(energy,m,random){const speed=Math.sqrt(2*energy*Q/m),mu=2*random()-1,phi=2*Math.PI*random(),r=Math.sqrt(Math.max(0,1-mu*mu));return[speed*mu,speed*r*Math.cos(phi),speed*r*Math.sin(phi)]}
export function phononOccupation(energyEv,temperatureK){finite(energyEv,'phononEnergyEv',0,true);finite(temperatureK,'temperatureK');return temperatureK===0?0:1/Math.expm1(energyEv/(KB_EV*temperatureK))}
export function interpolateRates(table,energy){
  if(energy<table[0].energyEv||energy>table.at(-1).energyEv)return null;
  let low=0,high=table.length-1;while(high-low>1){const mid=(low+high)>>1;if(table[mid].energyEv>energy)high=mid;else low=mid}
  const a=table[low],b=table[high],t=(energy-a.energyEv)/(b.energyEv-a.energyEv),out={};for(const key of KEYS)out[key]=a[key]+t*(b[key]-a[key]);return out;
}
function fieldModel(value,width){
  if(typeof value==='number'){if(!Number.isFinite(value))throw Error('field must be finite');return{at:()=>value,work:(a,b,charge)=>charge*value*(b-a),uniform:true}}
  if(!Array.isArray(value)||value.length<2||value.length>500)throw Error('field: signed number 또는 2..500개 {x,field}');
  const points=value.map((p,i)=>{finite(p.x,`field[${i}].x`);if(!Number.isFinite(p.field))throw Error('field value must be finite');if(i&&p.x<=value[i-1].x)throw Error('field x must increase');return{x:p.x,field:p.field}});
  if(points[0].x!==0||points.at(-1).x!==width)throw Error('field array must span x=0..width');
  const at=x=>{x=Math.max(0,Math.min(width,x));let i=0;while(i<points.length-2&&points[i+1].x<x)i++;const a=points[i],b=points[i+1];return a.field+(b.field-a.field)*(x-a.x)/(b.x-a.x)};
  const integral=(a,b)=>{if(a===b)return 0;if(a>b)return-integral(b,a);const breaks=[a,...points.filter(p=>p.x>a&&p.x<b).map(p=>p.x),b];let sum=0;for(let i=1;i<breaks.length;i++)sum+=(at(breaks[i-1])+at(breaks[i]))/2*(breaks[i]-breaks[i-1]);return sum};
  return{at,work:(a,b,charge)=>charge*integral(a,b),uniform:false};
}
function prepare(input){
  if(!input||input.model!=='energy')throw Error('model must be energy');
  const p={...input};for(const key of ['width','phononEnergyEv','bandgapEv','maxTime','maxStep','energyMaxEv'])finite(p[key],key,0,true);
  finite(p.temperatureK,'temperatureK');integer(p.trials,'trials',1,2000);integer(p.seed,'seed',0,4294967295);integer(p.maxEvents,'maxEvents',1,10000);integer(p.maxSteps,'maxSteps',1,100000);integer(p.bins,'bins',2,400);
  if(p.trials*p.maxSteps>2e6||p.trials*p.maxEvents>2e6)throw Error('trials × maxSteps/maxEvents ≤ 2000000 required');
  if(!['tabulated','boseScaled'].includes(p.phononMode))throw Error('phononMode must be tabulated or boseScaled');
  if(!['stopAtFirst','equalSplitCascade'].includes(p.ionizationMode))throw Error('ionizationMode must be stopAtFirst or equalSplitCascade');
  if(p.ionizationMode==='equalSplitCascade')integer(p.maxParticles,'maxParticles',3,10000);
  p.occupation=phononOccupation(p.phononEnergyEv,p.temperatureK);p.fieldModel=fieldModel(p.field,p.width);
  for(const name of ['electron','hole']){
    const c=p[name];if(!c)throw Error(`${name} parameters required`);finite(c.massKg,`${name}.massKg`,0,true);finite(c.initialEnergyEv,`${name}.initialEnergyEv`);finite(c.thresholdEv,`${name}.thresholdEv`);finite(c.injectionX,`${name}.injectionX`);
    if(!Number.isFinite(2*c.initialEnergyEv*Q/c.massKg))throw Error(`${name}: initial velocity exceeds numerical range`);
    if(c.injectionX>p.width||c.thresholdEv<p.bandgapEv)throw Error(`${name}: injectionX<=W, thresholdEv>=Eg required`);
    if(!['alongForce','positiveX','negativeX','isotropic'].includes(c.initialDirection))throw Error(`${name}.initialDirection required`);
    if(!Array.isArray(c.rates)||c.rates.length<2||c.rates.length>1000)throw Error(`${name}.rates: 2..1000 rows required`);
    const rates=c.rates.map((r,i)=>{finite(r.energyEv,`${name}.rates[${i}].energyEv`);if(i&&r.energyEv<=c.rates[i-1].energyEv)throw Error('rate energies must strictly increase');const out={energyEv:r.energyEv};for(const key of KEYS)out[key]=finite(r[key],`${name}.${key}`);if(p.phononMode==='boseScaled'){out.emission*=p.occupation+1;out.absorption*=p.occupation}return out});
    if(rates[0].energyEv!==0||rates.at(-1).energyEv<p.energyMaxEv||c.initialEnergyEv>rates.at(-1).energyEv)throw Error(`${name}: rate table must start at 0 and cover histogram/initial energy`);
    const majorant=Math.max(...rates.map(r=>KEYS.reduce((s,key)=>s+r[key],0)));if(!Number.isFinite(majorant))throw Error('rate majorant overflow');
    p[name]={...c,rates,majorant};
  }
  return p;
}
function ratesAt(c,energy,p){const rates=interpolateRates(c.rates,energy);if(!rates)return null;if(energy<p.phononEnergyEv)rates.emission=0;if(energy<c.thresholdEv)rates.ionization=0;return rates}
function positiveRoot(x,v,a,boundary){const c=x-boundary;if(Math.abs(a)<1e-40){const t=-c/v;return t>0?t:Infinity}const discriminant=v*v-2*a*c;if(discriminant<0)return Infinity;const root=Math.sqrt(discriminant),qterm=-v-Math.sign(v||1)*root,ts=[qterm/a,qterm===0?Infinity:2*c/qterm].filter(t=>t>0&&Number.isFinite(t));return ts.length?Math.min(...ts):Infinity}
function initialParticle(name,p,random){const c=p[name],charge=name==='electron'?-1:1,force=charge*p.fieldModel.at(c.injectionX);let v;
  if(c.initialDirection==='isotropic')v=direction(c.initialEnergyEv,c.massKg,random);
  else{let sign=c.initialDirection==='positiveX'?1:c.initialDirection==='negativeX'?-1:Math.sign(force);if(!sign&&c.initialEnergyEv>0)throw Error(`${name}: E=0에서 alongForce 방향이 정의되지 않습니다.`);v=[sign*Math.sqrt(2*c.initialEnergyEv*Q/c.massKg),0,0]}
  return{name,x:c.injectionX,startX:c.injectionX,v,t:0,path:0,primary:true};
}
function blankBudget(){return{initialEv:0,fieldWorkEv:0,phononAbsorbedEv:0,phononEmittedEv:0,ionizationGapEv:0,escapedEv:0,stoppedEv:0,storedEv:0,residualEv:0}}
function oneTrial(injection,p,random){
  const primary=initialParticle(injection,p,random),pending=[primary],hist=Array(p.bins).fill(0),budget=blankBudget();budget.initialEv=p[injection].initialEnergyEv;
  const species={electron:{time:0,displacement:0},hole:{time:0,displacement:0}},counts={elastic:0,emission:0,absorption:0,ionization:0,self:0},exposure={elastic:0,emission:0,absorption:0,ionization:0};
  let steps=0,events=0,particles=1,firstII=null,primaryTransit=null,primaryExited=false,totalTime=0,totalDisplacement=0,exitCount=0,why=null;
  while(pending.length&&!why){
    const particle=pending.pop(),c=p[particle.name],charge=particle.name==='electron'?-1:1;let done=false,nextCandidate=c.majorant>0?particle.t-Math.log(random())/c.majorant:Infinity;
    while(!done&&!why){
      const energy=kinetic(particle.v,c.massKg);if(!Number.isFinite(energy)){why='numeric_overflow';break}const rates=ratesAt(c,energy,p);if(!rates){why='rate_table_out_of_range';break}
      const efield=p.fieldModel.at(particle.x),accel=charge*Q*efield/c.massKg;
      if(!Number.isFinite(accel)){why='numeric_overflow';break}
      const outward=(particle.x<=0&&(particle.v[0]<0||(particle.v[0]===0&&accel<0)))||(particle.x>=p.width&&(particle.v[0]>0||(particle.v[0]===0&&accel>0)));
      if(outward){budget.escapedEv+=energy;exitCount++;if(particle.primary){primaryExited=true;primaryTransit=particle.t}done=true;break}
      if(particle.t>=p.maxTime){why='time_limit';break}
      if(steps>=p.maxSteps){why='step_limit';break}
      const boundaryTime=Math.min(positiveRoot(particle.x,particle.v[0],accel,0),positiveRoot(particle.x,particle.v[0],accel,p.width));
      const dt=Math.min(p.maxStep,nextCandidate-particle.t,p.maxTime-particle.t,boundaryTime);
      if(dt>0){
        const oldX=particle.x,oldV=[...particle.v],proposed=oldX+oldV[0]*dt+.5*accel*dt*dt,newX=Math.max(0,Math.min(p.width,proposed));
        const newField=p.fieldModel.at(newX),newAccel=charge*Q*newField/c.massKg,newV=[oldV[0]+.5*(accel+newAccel)*dt,oldV[1],oldV[2]],newEnergy=kinetic(newV,c.massKg);
        if(!Number.isFinite(newX)||!Number.isFinite(newEnergy)){why='numeric_overflow';break}
        const midEnergy=kinetic(oldV.map((v,i)=>(v+newV[i])/2),c.massKg),midRates=ratesAt(c,midEnergy,p);
        if(!midRates||newEnergy>c.rates.at(-1).energyEv){why='rate_table_out_of_range';break}
        if(midEnergy>=p.energyMaxEv){why='energy_histogram_out_of_range';break}
        hist[Math.min(p.bins-1,Math.floor(midEnergy/p.energyMaxEv*p.bins))]+=dt;
        for(const key of KEYS)exposure[key]+=midRates[key]*dt;
        budget.fieldWorkEv+=p.fieldModel.work(oldX,newX,charge);const dx=newX-oldX;
        particle.x=newX;particle.v=newV;particle.t+=dt;particle.path+=norm(oldV.map((v,i)=>(v+newV[i])/2))*dt;
        totalTime+=dt;totalDisplacement+=dx;species[particle.name].time+=dt;species[particle.name].displacement+=dx;steps++;
        if(dt===boundaryTime||proposed<=0||proposed>=p.width){budget.escapedEv+=newEnergy;exitCount++;if(particle.primary){primaryExited=true;primaryTransit=particle.t}done=true;break}
      }
      if(particle.t>=nextCandidate){
        if(events>=p.maxEvents){why='event_limit';break}events++;
        const current=kinetic(particle.v,c.massKg),r=ratesAt(c,current,p);if(!r){why='rate_table_out_of_range';break}
        let selection=random()*c.majorant,chosen='self';for(const key of KEYS){selection-=r[key];if(selection<0){chosen=key;break}}counts[chosen]++;
        if(chosen==='ionization'){
          budget.ionizationGapEv+=p.bandgapEv;
          if(particle.primary&&firstII===null)firstII={time:particle.t,path:particle.path,projectedDistance:Math.abs(particle.x-particle.startX),energyEv:current};
          const excess=Math.max(0,current-p.bandgapEv);
          if(p.ionizationMode==='stopAtFirst'){budget.stoppedEv+=excess;done=true;break}
          const share=excess/3;
          if(particles+2>p.maxParticles){budget.storedEv+=excess;why='particle_limit';done=true;break}
          particles+=2;particle.v=direction(share,c.massKg,random);particle.primary=false;
          for(const name of ['electron','hole'])pending.push({name,x:particle.x,startX:particle.x,v:direction(share,p[name].massKg,random),t:particle.t,path:0,primary:false});
        }else if(chosen==='emission'){budget.phononEmittedEv+=p.phononEnergyEv;particle.v=direction(Math.max(0,current-p.phononEnergyEv),c.massKg,random)}
        else if(chosen==='absorption'){budget.phononAbsorbedEv+=p.phononEnergyEv;particle.v=direction(current+p.phononEnergyEv,c.massKg,random)}
        else if(chosen==='elastic')particle.v=direction(current,c.massKg,random);
        nextCandidate=c.majorant>0?particle.t-Math.log(random())/c.majorant:Infinity;
      }
    }
    if(why&&!done)budget.storedEv+=kinetic(particle.v,c.massKg);
  }
  for(const particle of pending)budget.storedEv+=kinetic(particle.v,p[particle.name].massKg);
  budget.residualEv=budget.initialEv+budget.fieldWorkEv+budget.phononAbsorbedEv-budget.phononEmittedEv-budget.ionizationGapEv-budget.escapedEv-budget.stoppedEv-budget.storedEv;
  return{status:why??'ok',hist,budget,counts,exposure,steps,events,particles,firstII,primaryTransit,primaryExited,totalTime,totalDisplacement,species,exitCount};
}
function stats(values){if(!values.length)return{mean:null,standardError:null,count:0};const mean=values.reduce((s,x)=>s+x,0)/values.length,variance=values.length>1?values.reduce((s,x)=>s+(x-mean)**2,0)/(values.length-1):null;return{mean,standardError:variance===null?null:Math.sqrt(variance/values.length),count:values.length}}
function injectionRun(name,p){
  const random=rng((p.seed+(name==='hole'?0x9e3779b9:0))>>>0),trials=[];for(let i=0;i<p.trials;i++)trials.push(oneTrial(name,p,random));
  const censored=trials.filter(r=>r.status!=='ok').length,complete=censored===0,carrierTime=trials.reduce((s,r)=>s+r.totalTime,0),displacement=trials.reduce((s,r)=>s+r.totalDisplacement,0),binWidth=p.energyMaxEv/p.bins;
  const histogram=Array.from({length:p.bins},(_,i)=>{const time=trials.reduce((s,r)=>s+r.hist[i],0);return{energyEv:(i+.5)*binWidth,time,pdfPerEv:carrierTime>0?time/carrierTime/binWidth:null}});
  const eventCounts=Object.fromEntries([...KEYS,'self'].map(key=>[key,trials.reduce((s,r)=>s+r.counts[key],0)]));
  const rateExposure=Object.fromEntries(KEYS.map(key=>[key,trials.reduce((s,r)=>s+r.exposure[key],0)]));
  const energyBudget=Object.fromEntries(Object.keys(blankBudget()).map(key=>[key,trials.reduce((s,r)=>s+r.budget[key],0)]));
  const first=trials.filter(r=>r.firstII).map(r=>r.firstII),statusCounts={};for(const row of trials)statusCounts[row.status]=(statusCounts[row.status]??0)+1;
  const conditionalSummary=key=>({...stats(first.map(r=>r[key])),conditioning:'primary first-ionization events observed; censored paths not treated as no-II'});
  const noIIExit=trials.filter(r=>r.primaryExited&&!r.firstII).length;
  return{injection:name,trials:p.trials,completed:p.trials-censored,censored,status:complete?'ok':'censored',statusCounts,histogram,histogramStatus:complete?'finite_device_occupancy':'partial_censored_occupancy',carrierTime,driftVelocity:complete&&carrierTime>0?displacement/carrierTime:null,driftVelocityTrialStatistics:complete?stats(trials.filter(r=>r.totalTime>0).map(r=>r.totalDisplacement/r.totalTime)):{mean:null,standardError:null,count:0},species:Object.fromEntries(['electron','hole'].map(key=>{const time=trials.reduce((s,r)=>s+r.species[key].time,0),dx=trials.reduce((s,r)=>s+r.species[key].displacement,0);return[key,{carrierTime:time,displacement:dx,driftVelocity:complete&&time>0?dx/time:null}]})),firstIonization:{observed:first.length,path:conditionalSummary('path'),projectedDistance:conditionalSummary('projectedDistance'),time:conditionalSummary('time'),energyEv:conditionalSummary('energyEv'),probability:complete?first.length/p.trials:null,probabilityStandardError:complete?Math.sqrt((first.length/p.trials)*(1-first.length/p.trials)/p.trials):null},noIonizationExit:{count:noIIExit,probability:complete?noIIExit/p.trials:null},primaryTransit:{...stats(trials.filter(r=>r.primaryTransit!==null).map(r=>r.primaryTransit)),conditioning:'primary paths reaching a contact before first II; conditional, not all-carrier response time'},eventCounts,rateExposure,meanRates:complete&&carrierTime>0?Object.fromEntries(KEYS.map(key=>[key,rateExposure[key]/carrierTime])):null,coolingPowerEvPerSecond:complete&&carrierTime>0?(energyBudget.phononEmittedEv-energyBudget.phononAbsorbedEv)/carrierTime:null,energyBudget,energyResidualPerTrial:stats(trials.map(r=>r.budget.residualEv)),meanPairCount:complete?stats(trials.map(r=>r.counts.ionization)):{mean:null,standardError:null,count:0},work:{steps:trials.reduce((s,r)=>s+r.steps,0),candidateEvents:trials.reduce((s,r)=>s+r.events,0),particles:trials.reduce((s,r)=>s+r.particles,0)}};
}
export function runEnergy(input){
  const p=prepare(input),electron=injectionRun('electron',p),hole=injectionRun('hole',p);
  return{model:'energy',version:'fresh-energy-0.1.0',input:structuredClone(input),electron,hole,phononOccupation:p.occupation,trace:[
    {label:'포물선 운동 에너지',formula:'ε[eV] = m(vx²+vy²+vz²)/(2q)',substitution:`me=${p.electron.massKg} kg; mh=${p.hole.massKg} kg`,value:null,unit:'eV'},
    {label:'광학 포논 점유수',formula:'N = 1/[exp(ħω/(kBT))−1]',substitution:`ħω=${p.phononEnergyEv} eV, T=${p.temperatureK} K`,value:p.occupation,unit:'1'},
    {label:'포논 rate 계약',formula:p.phononMode==='boseScaled'?'νem=(N+1)νem,base; νabs=Nνabs,base':'νem,νabs = 사용자 table의 해당 온도 전체 rate',substitution:'표 안에서 에너지 선형 보간; 표 밖 외삽 금지',value:p.phononMode,unit:''},
    {label:'이온화 사건',formula:p.ionizationMode==='stopAtFirst'?'first II에서 종료; kinetic excess = ε−Eg':'각 final carrier kinetic energy = (ε−Eg)/3',substitution:`Eg=${p.bandgapEv} eV; 문턱 e=${p.electron.thresholdEv}, h=${p.hole.thresholdEv} eV`,value:p.ionizationMode,unit:''},
    {label:'전자 주입 에너지 잔차',formula:'εinitial + Wfield + Qabs − Qem − Eg NII − εexit − εstop − εstored',substitution:'모든 tracked carrier 합산',value:electron.energyBudget.residualEv,unit:'eV'},
    {label:'정공 주입 에너지 잔차',formula:'εinitial + Wfield + Qabs − Qem − Eg NII − εexit − εstop − εstored',substitution:'모든 tracked carrier 합산',value:hole.energyBudget.residualEv,unit:'eV'}],assumptions:[
    '사용자 rate tables에 따른 effective 3D parabolic-band / 1D device transport입니다. full-band 또는 실제 PbS 물성 예측이 아닙니다.',
    'field는 signed physical E입니다. E>0일 때 전자는 −x, 정공은 +x로 가속합니다. 초기 위치와 방향은 입력값입니다.',
    '광학포논 ±ħω 및 elastic 사건 후 운동량 방향은 isotropic입니다. InAs polar forward scattering/다중밴드를 자동 표현하지 않습니다.',
    'time-weighted P(ε)는 유한 소자 내 종료 전 carrier-time 조건부 occupancy입니다. bulk steady-state energy distribution 또는 논문 Fig.13 재현이 아닙니다.',
    p.ionizationMode==='stopAtFirst'?'최초 이온화에서 종료합니다. daughter spectrum·전체 증배·광응답은 계산하지 않습니다.':'GaAs fullband 논문의 excess/3 선택을 유효 포물선 모델로 사용합니다. fullband DOS·결정운동량 보존을 풀지 않습니다.',
    'rate table 범위/시간/사건/입자/step 한도에서 잘린 시행을 no-II 탈출로 세지 않습니다. 잘림이 있으면 무조건 전체 평균은 null입니다.',
    '구간 선형 field에는 velocity-Verlet 근사가 사용됩니다. maxStep 변화와 energy residual로 수치 수렴을 확인해야 합니다.'
  ]};
}
