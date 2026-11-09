// Effective parabolic-band, uniform-field transport. NOT a full-band solver.
import {createHash} from 'node:crypto';
import {solveKernel} from './kernel.mjs';
import {interpolateRates} from './energy.mjs';
import {number,integer,iterate,expectedSystem,reachable,moments,relative} from './branching-kernel.mjs';
const Q=1.602176634e-19,channels=['elastic','emission','absorption','ionization'];
export function randomStream(seed){let s=seed>>>0;return()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return (((t^(t>>>14))>>>0)+.5)/4294967296;};}
function nodes(v,path,min,max){if(!Array.isArray(v)||v.length<2||v.length>17)throw Error(path+': 2..17 nodes required');v.forEach((x,i)=>{if(!Number.isFinite(x)||x<min||x>max||(i&&x<=v[i-1]))throw Error(path+': strictly increasing finite nodes required');});return v;}
function root(x,v,a,b){const c=x-b;if(a===0){const t=-c/v;return t>0?t:Infinity;}const d=v*v-2*a*c;if(d<0)return Infinity;const t=(-v-Math.sign(v||1)*Math.sqrt(d))/a,u=t===0?Infinity:2*c/(a*t);return Math.min(...[t,u].filter(t=>t>1e-30),Infinity);}
function isotropic(energy,random){return {energyEv:energy,mu:2*random()-1};}
function prepare(p){
 if(p.backend!=='effective_mc')throw Error('backend: effective_mc만 지원합니다. full-band로 자동 대체 계산하지 않습니다.');
 for(const k of ['electron','hole','refine','relativeTolerance','generationProfile','provenance'])if(p[k]!==undefined)throw Error(k+': effective_mc 경로와 중복 작성 불가합니다.');
 const t=p.transport;if(!t||typeof t.source!=='string'||!t.source.trim())throw Error('transport.source: material/rate provenance required');
 number(t.bandgapEv,'transport.bandgapEv',0,true);number(t.phononEnergyEv,'transport.phononEnergyEv',0,true);number(t.temperatureK,'transport.temperatureK');
 if(t.daughterMode!=='equal_split')throw Error('transport.daughterMode: only explicit effective equal_split supported; not full-band daughter physics');
 if(!Array.isArray(p.fieldProfile)||p.fieldProfile.length<2||p.fieldProfile[0].x!==0)throw Error('fieldProfile: 0..W required');
 const W=number(p.fieldProfile.at(-1).x,'fieldProfile.width',0,true),F=number(p.fieldProfile[0].field,'fieldProfile.field');
 if(!Number.isFinite(W*F))throw Error('fieldProfile: 전계 적분이 수치 범위를 넘습니다.');
 p.fieldProfile.forEach((r,i)=>{number(r.x,'fieldProfile.x');if(r.field!==F||(i&&r.x<=p.fieldProfile[i-1].x))throw Error('fieldProfile: effective MC currently requires uniform field, increasing coordinates');});
 integer(p.gridPoints,'gridPoints',2,17);nodes(p.energyNodesEv,'energyNodesEv',0,Infinity);nodes(p.directionCosines,'directionCosines',-1,1);
 if(p.energyNodesEv[0]!==0||p.directionCosines[0]!==-1||p.directionCosines.at(-1)!==1)throw Error('energyNodesEv must start at 0; directionCosines must span -1..1');
 integer(p.samplesPerState,'samplesPerState',2,256);integer(p.directTrials,'directTrials',2,2000);integer(p.seed,'seed',0,4294967295);
 integer(p.maxFlightSteps,'maxFlightSteps',1,10000);integer(p.maxParticles,'maxParticles',3,10000);number(p.maxFlightTimeS,'maxFlightTimeS',0,true);
 if(p.maxParticles*p.directTrials>1000000)throw Error('maxParticles * directTrials must be <= 1000000');
 const species={};for(const name of ['electron','hole']){const c=t[name];if(!c)throw Error('transport.'+name+': required');number(c.massKg,name+'.massKg',0,true);number(c.thresholdEv,name+'.thresholdEv',t.bandgapEv);
 if(!Array.isArray(c.rates)||c.rates.length<2||c.rates.length>1000)throw Error(name+'.rates: 2..1000 rows required');
 c.rates.forEach((r,i)=>{number(r.energyEv,name+'.rates.energyEv');if(i&&r.energyEv<=c.rates[i-1].energyEv)throw Error(name+'.rates: increasing energies required');for(const k of channels)number(r[k],name+'.rates.'+k);});
 if(c.rates[0].energyEv!==0||c.rates.at(-1).energyEv<p.energyNodesEv.at(-1))throw Error(name+'.rates: must cover state energy nodes from zero');
 if(!Number.isFinite(2*Q*c.rates.at(-1).energyEv/c.massKg)||!Number.isFinite(Q*F/c.massKg))throw Error('transport.'+name+'.massKg: 속도 또는 가속도가 수치 범위를 넘습니다.');
 const majorant=Math.max(...c.rates.map(r=>channels.reduce((s,k)=>s+r[k],0)));if(!Number.isFinite(majorant))throw Error(name+'.rates: overflow');species[name]={...c,majorant};}
 if(!['electron','hole','pair'].includes(p.injection?.kind))throw Error('injection.kind: effective MC supports electron, hole, pair; generation distribution is not implemented');
 if(p.injection.kind==='pair')number(p.injection.position,'injection.position');else if(p.injection.position!==undefined)throw Error('injection.position: pair only');
 if(p.injection.position>W)throw Error('injection.position: outside device');
 for(const name of ['electron','hole']){number(p.birth?.[name]?.energyEv,'birth.'+name+'.energyEv');const mu=p.birth?.[name]?.mu;if(!Number.isFinite(mu)||Math.abs(mu)>1)throw Error('birth.'+name+'.mu: -1..1 required');}
 return {p,t,W,F,species,work:0};
}
export function firstFlight(start,c,random){
 const {p,t,W,F,species}=c,s=species[start.species],sign=start.species==='electron'?1:-1,a=sign*Q*F/s.massKg;
 let x=start.x,energy=start.energyEv,vx=Math.sqrt(2*Q*energy/s.massKg)*start.mu,transverse=2*Q*energy/s.massKg-vx*vx,time=0,maxEnergyResidualEv=0;
 const finish=(status,children=[])=>({status,x,time,energyEv:energy,reward:sign*(x-start.x)/W,children,maxEnergyResidualEv});
 for(let step=0;step<p.maxFlightSteps;step++){
  if(++c.work>3000000)return finish('work_limit');
  if(!interpolateRates(s.rates,energy))return finish('rate_table_out_of_range');
  if((x<=0&&(vx<0||(vx===0&&a<0)))||(x>=W&&(vx>0||(vx===0&&a>0))))return finish('exit');
  const exitTime=Math.min(root(x,vx,a,0),root(x,vx,a,W)),candidate=s.majorant>0?-Math.log(random())/s.majorant:Infinity,dt=Math.min(exitTime,candidate,p.maxFlightTimeS-time);
  if(!(dt>=0)||!Number.isFinite(dt))return finish('time_limit');
  const oldEnergy=energy,oldX=x;x=Math.max(0,Math.min(W,x+vx*dt+.5*a*dt*dt));vx+=a*dt;time+=dt;energy=s.massKg*(vx*vx+transverse)/(2*Q);
  maxEnergyResidualEv=Math.max(maxEnergyResidualEv,Math.abs(energy-oldEnergy-sign*F*(x-oldX)));
  if(!Number.isFinite(energy)||!interpolateRates(s.rates,energy))return finish('rate_table_out_of_range');
  if(dt===exitTime)return finish('exit');if(time>=p.maxFlightTimeS)return finish('time_limit');
  const rates=interpolateRates(s.rates,energy);if(energy<t.phononEnergyEv)rates.emission=0;if(energy<s.thresholdEv)rates.ionization=0;
  let u=random()*s.majorant,chosen='self';for(const k of channels){u-=rates[k];if(u<0){chosen=k;break;}}
  if(chosen==='ionization'){
   const share=(energy-t.bandgapEv)/3,names=[start.species,'electron','hole'];
   return finish('ionization',names.map(species=>({species,x,...isotropic(share,random)})));
  }
  if(chosen!=='self'){
   if(chosen==='emission')energy-=t.phononEnergyEv;else if(chosen==='absorption')energy+=t.phononEnergyEv;
   const mu=2*random()-1,speed2=2*Q*energy/s.massKg;vx=Math.sqrt(speed2)*mu;transverse=speed2*(1-mu*mu);
  }
 }
 return finish('step_limit');
}
function bracket(v,x){if(x<v[0]||x>v.at(-1))return null;let i=0;while(i<v.length-2&&v[i+1]<x)i++;const u=(x-v[i])/(v[i+1]-v[i]);return [[i,1-u],[i+1,u]].filter(([,w])=>w>0);}
export function buildTransport(p){
 const c=prepare(p),nx=p.gridPoints,ee=p.energyNodesEv,mm=p.directionCosines,xx=Array.from({length:nx},(_,i)=>c.W*i/(nx-1)),states=[];
 const id=(s,x,e,m)=>(((s*nx+x)*ee.length+e)*mm.length+m);
 for(const species of ['electron','hole'])for(const x of xx)for(const energyEv of ee)for(const mu of mm)states.push({species,x,energyEv,mu});
 if(states.length>256||states.length*p.samplesPerState>16000)throw Error('state grid: <=256 states and <=16000 training flights required');
 function project(s){const bx=bracket(xx,s.x),be=bracket(ee,s.energyEv),bm=bracket(mm,s.energyEv===0?0:s.mu);if(!bx||!be||!bm)return null;const out=[];for(const[x,wx]of bx)for(const[e,we]of be)for(const[m,wm]of bm)out.push({to:id(s.species==='electron'?0:1,x,e,m),weight:wx*we*wm});return out;}
 const initial=[];for(const species of p.injection.kind==='pair'?['electron','hole']:[p.injection.kind])initial.push({species,x:p.injection.kind==='pair'?p.injection.position:species==='electron'?0:c.W,...p.birth[species]});
 const source=initial.flatMap(s=>{const v=project(s);if(!v)throw Error('birth: initial state outside state grid');return v;});
 const rows=[],rhs=[],countRhs=[],kernel=[],samples=[];
 for(let i=0;i<states.length;i++){
  const random=randomStream((p.seed+Math.imul(i+1,0x9e3779b9))>>>0),map=new Map(),rewards=[];let exit=0,ii=0,observedII=0,censored=0,maxEnergyResidualEv=0;const reasons={};
  for(let n=0;n<p.samplesPerState;n++){
   const r=firstFlight(states[i],c,random);maxEnergyResidualEv=Math.max(maxEnergyResidualEv,r.maxEnergyResidualEv);rewards.push(r.reward);
   if(n===0)samples.push({state:i,sample:n,status:r.status,x:r.x,time:r.time,energyEv:r.energyEv,reward:r.reward,children:r.children});
   if(r.status==='exit')exit++;else if(r.status==='ionization'){
    observedII++;
    const projected=r.children.map(project);if(projected.some(v=>v===null)){censored++;reasons.state_grid_out_of_range=(reasons.state_grid_out_of_range??0)+1;continue;}ii++;
    for(const v of projected)for(const a of v)map.set(a.to,(map.get(a.to)??0)+a.weight/p.samplesPerState);
   }else{censored++;reasons[r.status]=(reasons[r.status]??0)+1;}
  }
  rows.push([...map].map(([to,weight])=>({to,weight})));rhs.push(moments(rewards).mean);countRhs.push(exit/p.samplesPerState);
  kernel.push({state:i,...states[i],exitProbability:exit/p.samplesPerState,firstIIProbability:ii/p.samplesPerState,observedFirstIIProbability:observedII/p.samplesPerState,censoredProbability:censored/p.samplesPerState,probabilitySum:(exit+ii+censored)/p.samplesPerState,offspringRowSum:rows[i].reduce((s,a)=>s+a.weight,0),flightChargeOverQ:rhs[i],rewardStandardError:moments(rewards).standardError,maxEnergyResidualEv,reasons});
 }
 const selected=reachable(rows,source),invalid=selected.filter(i=>kernel[i].censoredProbability>0);
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 const kernelBundle={schema:'offspring-reward/v1',unit:'charge_over_q',materialId:p.transport.materialId??p.transport.source,calibrationId:hash(p.transport),fieldId:hash(p.fieldProfile),boundaryId:'absorbing-0-W:'+c.W,evidence:'effective parabolic transport MC; not full-band or material validation',states,rows,reward:rhs,exitProbability:countRhs,iiProbability:kernel.map(r=>r.firstIIProbability),censoredProbability:kernel.map(r=>r.censoredProbability),initial:source,producer:{version:'standalone-1.0.0',seed:p.seed,samplesPerState:p.samplesPerState}};
 const directRandom=randomStream((p.seed^0xd1b54a35)>>>0),values=[],statusCounts={};let censored=0;
 for(let trial=0;trial<p.directTrials;trial++){
  const stack=initial.map(s=>({...s}));let total=0,particles=stack.length,reason='complete';
  while(stack.length){const particle=stack.pop(),r=firstFlight(particle,c,directRandom);total+=r.reward;if(r.status==='ionization'){particles+=3;if(particles>p.maxParticles){reason='particle_limit';break;}stack.push(...r.children);}else if(r.status!=='exit'){reason=r.status;break;}}
  statusCounts[reason]=(statusCounts[reason]??0)+1;if(reason==='complete')values.push(total);else censored++;
 }
 const direct=censored?{status:'censored',trials:p.directTrials,censored,mean:null,standardError:null,statusCounts}:{status:'complete',...moments(values),statusCounts};
 return {model:'transport',status:invalid.length?'sampled_censored_kernel':censored?'censored_direct':'sampled_effective_mc_unvalidated',evidenceState:kernelBundle.evidence,input:structuredClone(p),kernelBundle,kernel,samples,direct,width:c.W,totalVoltage:c.W*c.F,diagnostics:{stateCount:states.length,reachableStates:selected.length,censoredReachableStates:invalid.length,trainingFlights:states.length*p.samplesPerState,totalFlightSteps:c.work,sourceWeight:source.reduce((s,a)=>s+a.weight,0),gridConvergenceChecked:false,kernelStatisticalUncertaintyIncluded:false,experimentalValidation:false},trace:[{label:'Uniform-field free flight',formula:'m dvx/dt = sign q F; energy = m |v|^2/(2q)'},{label:'First-event probabilities',formula:'P(exit) + P(II) + P(censored) = 1; sum T = 3 P(II)'},{label:'Independent complete cascade',formula:'Q/q = sum sign (x_end - x_birth)/W',value:direct.mean,unit:'1'}],assumptions:['Effective parabolic band, uniform prescribed field; not full-band.','Tabulated rates already include the supplied temperature. Isotropic scattering, equal excess-energy split.','Raw events include joint daughters and failed/censored outcomes. One representative sample per state is shown.','State projection introduces approximation; material, state-grid and kernel statistical validation remain open.','Transport generates data without invoking the recurrence solver.']};
}
export function runTransportBridge(p){
 const transport=buildTransport(p),recurrence=solveKernel(transport.kernelBundle,p);
 const closure=recurrence.probe&&transport.direct.mean!==null?{difference:recurrence.probe.M-transport.direct.mean,relativeDifference:relative(recurrence.probe.M,transport.direct.mean),directOnly95HalfWidth:1.96*transport.direct.standardError,kernelUncertaintyIncluded:false,validated:false}:null;
 const k=transport.kernelBundle,selected=reachable(k.rows,k.initial),index=new Map(selected.map((v,i)=>[v,i]));let expectedExitCarriers=null;
 if(recurrence.probe){const rows=selected.map(i=>k.rows[i].map(a=>({to:index.get(a.to),weight:a.weight}))),counts=iterate(rows,selected.map(i=>k.exitProbability[i]),selected.map(()=>1),p);if(counts.values)expectedExitCarriers=k.initial.reduce((s,a)=>s+a.weight*counts.values[index.get(a.to)],0);}
 return {...transport,model:'branching',backend:'effective_mc',status:!recurrence.probe?recurrence.status:transport.direct.mean===null?'censored_direct':'computed_effective_mc_unvalidated',iterations:recurrence.iterations,profile:recurrence.profile,probe:recurrence.probe?{...recurrence.probe,expectedExitCarriers}:null,recurrence,closure,diagnostics:{...transport.diagnostics,...recurrence.diagnostics,directLinearRelativeDifference:recurrence.diagnostics.directRelativeDifference}};
}
