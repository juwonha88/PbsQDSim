import {fullBandValidationStatus} from './validation-status.mjs';
// Spatial 1D / reciprocal 3D full-band research transport, not a mass approximation.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {FullBandTable,Q,HBAR,KB,EPS0,mat,add,scale,norm} from './fullband-table.mjs';
import {GammaTable,gammaCutEv} from './gamma-table.mjs';
import {curvedSegment} from './curved-flight.mjs';
import {number,integer} from './branching-kernel.mjs';
export function transportTable(material,p,options={}){
 const Table=p.gammaAngularDivisions!==undefined?GammaTable:FullBandTable;
 return new Table(material,{...options,angularDivisions:p.gammaAngularDivisions,maxGeometryChecks:p.maxGeometryChecks});
}
export const materialIds=['gaas_n7','gaas_n9','gaas_n13'];
export function loadMaterial(id){if(!materialIds.includes(id))throw Error('materialId: '+materialIds.join(' / '));return JSON.parse(readFileSync(new URL('../materials/'+id+'.json',import.meta.url),'utf8'));}
export function ionizationRate(E,species){if(E<=1.42)return 0;const p={electron:[[5.53e-4,3.94],[.0262,8.15],[2.31,4.17]],hole:[[.402,3.93],[4.72,6.61],[66.8,4.26]]}[species];const [K,c]=p[E<=1.82?0:E<=4.5?1:2];return K*(E-1.42)**c*1e12;}
export function rng(seed){let a=seed>>>0;const next=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};next.state=()=>a;return next;}
const pick=(items,weight,random)=>{const sum=items.reduce((a,b)=>a+weight(b),0);if(!(sum>0))throw Error('final_state_unavailable');let r=random()*sum;for(const a of items){r-=weight(a);if(r<=0)return a;}return items.at(-1);};
function birthState(table,species,p,random){const boundary=p.injection.kind!=='pair',s=boundary&&p.boundaryBirth==='inward_flux'?table.sampleFlux(species,p.initialEnergyEv,random,species==='electron'?1:-1):table.sample(species,p.initialEnergyEv,random);return {...s,x:boundary?(species==='electron'?0:p.widthM):p.injection.positionM};}
export function scatteringChannels(table,state,E,{impactIonization,phonons,ionizationCarriers='both',iiPhysics,analyticGamma=false}){
 const p=table.data.scattering,s=p[state.species],channels=[];
 if(phonons){const hw=p.phononEnergyEv,omega=hw*Q/HBAR,N=1/Math.expm1(hw*Q/(KB*p.temperatureK));
  channels.push({kind:'acoustic',rate:2*Math.PI/HBAR*((analyticGamma?7:s.acousticEv)*Q)**2*KB*p.temperatureK/(p.densityKgM3*p.soundVelocityMps**2)*(analyticGamma?table.gammaWeight(E)*table.volume/(2*Math.PI)**3:table.density(state.species,E))/Q,delta:0});
  for(const sign of [-1,1]){const target=E+sign*hw;if(target<=0)continue;const occupancy=sign<0?N+1:N;
   if(!analyticGamma)channels.push({kind:'nonpolar',rate:Math.PI*(s.nonpolarEvPerNm*Q*1e9)**2/(p.densityKgM3*omega)*occupancy*table.density(state.species,target)/Q,delta:sign*hw});
   const polar=table.polar(state.species,state.band,state.u,target,{collectPoints:false}),C=Math.PI*Q**2*omega/EPS0*(1/p.epsilonHigh-1/p.epsilonStatic);
   channels.push({kind:'polar',rate:C*occupancy*polar.integralJ,delta:sign*hw});
  }
 }
 if(impactIonization&&(ionizationCarriers==='both'||ionizationCarriers===state.species))channels.push({kind:'ionization',rate:iiPhysics?iiPhysics.evaluate(state.species,E).rateS:ionizationRate(E,state.species),delta:0});
 if(channels.some(c=>!Number.isFinite(c.rate)||c.rate<0))throw Error('invalid_scattering_rate');return channels;
}
export function daughters(table,state,E,random,divisions){
 const available=E-table.data.bandgapEv;if(!(available>0))throw Error('ionization_below_gap');const opposite=state.species==='electron'?'hole':'electron',candidates=[];
 // Triangular midpoint quadrature: joint DOS product; all three energies sum exactly.
 for(let i=0;i<divisions;i++)for(let j=0;j<divisions-i;j++)for(const offset of [1/3,2/3]){const a=(i+offset)/divisions,b=(j+offset)/divisions,c=1-a-b;if(c<=0)continue;const energies=[a*available,b*available,c*available];const weight=table.density(state.species,energies[0])*table.density(state.species,energies[1])*table.density(opposite,energies[2]);candidates.push({energies,weight});}
 const chosen=pick(candidates,x=>x.weight,random);return chosen.energies.map((e,i)=>({...table.sample(i<2?state.species:opposite,e,random),x:state.x,energyEv:e}));
}
// At an interior mesh face choose the cell in the direction of travel.
function fieldCellAt(edges,x,v){
 let lo=0,hi=edges.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(x>edges[mid]||(x===edges[mid]&&v>=0))lo=mid;else hi=mid;}
 return lo;
}
export function firstFlight(table,start,p,random,continuation){
 const saved=continuation?.saved;
 let state=structuredClone(saved?.state??start),time=saved?.time??0,reward=0,maxWorkResidualEv=saved?.maxWorkResidualEv??0,steps=saved?.steps??0;const path=[],events=saved?{...saved.events}:{acoustic:0,nonpolar:0,polar:0,ionization:0},sign=state.species==='electron'?-1:1;
 let physicalField=-p.fieldVpm,du=scale(mat(table.inv,[physicalField,0,0]),sign*Q/HBAR);
 const moments=saved?{...saved.moments}:{sampledTimeS:0,displacementM:0,energyTimeEvS:0,iiExposure:0};
 const finish=(status,reason,children=[])=>({status,reason,children,state,time,reward,maxWorkResidualEv,steps,path,events,moments});
 try{for(;steps<p.maxSteps;steps++){
   if(continuation&&steps%continuation.every===0&&steps!==saved?.steps){
     continuation.save({state,time,steps,maxWorkResidualEv,moments,events});
   }
   if(p.deadlineMs!==undefined&&performance.now()>p.deadlineMs)return finish('censored','runtime_limit');
   let here=table.locate(state.band,state.u,du),cellFace=null;
   let left=p.bulkObservation?-Infinity:0,right=p.bulkObservation?Infinity:p.widthM;
   if(p.fieldCells){
     const {edges,fields}=p.fieldCells;
     const i=fieldCellAt(edges,state.x,here.velocity[0]);
     left=edges[i];right=edges[i+1];
     physicalField=-fields[i];du=scale(mat(table.inv,[physicalField,0,0]),sign*Q/HBAR);
     here=table.locate(state.band,state.u,du);
     if(here.velocity[0]>0&&i+1<fields.length)cellFace=edges[i+1];
     if(here.velocity[0]<0&&i>0)cellFace=edges[i];
   }
   const E=here.energy,v=here.velocity[0];
   if(E>7)return finish('censored','ionization_fit_energy_range_exceeded');
   if(!p.bulkObservation&&((state.x<=0&&v<0)||(state.x>=p.widthM&&v>0)))return finish('exit','absorbing_boundary');
   const tx=p.bulkObservation?Infinity:v>0?(p.widthM-state.x)/v:v<0?-state.x/v:Infinity;
   const workRate=sign*physicalField*v,energyStep=workRate? p.maxEnergyStepEv/Math.abs(workRate):Infinity;
   // Never drift through material/empirical rate boundaries in a single frozen-rate step.
   let thresholdTime=Infinity;for(const threshold of [table.data.scattering.phononEnergyEv,1.42,1.82,4.5,7]){if(Math.abs(threshold-E)<1e-10)continue;const t=(threshold-E)/workRate;if(t>1e-28)thresholdTime=Math.min(thresholdTime,t);}
   const cellTime=cellFace===null?Infinity:(cellFace-state.x)/v;
   const curved=here.curved?curvedSegment(table,state,here,du,sign*physicalField,Math.min(p.maxStepS,here.faceTime,p.maxTimeS-time),left,right,p.maxEnergyStepEv,[table.data.scattering.phononEnergyEv,gammaCutEv,1.42,1.82,4.5,7]):null;
   const dt=curved?curved.dt:Math.min(p.maxStepS,energyStep,here.faceTime,tx,cellTime,p.maxTimeS-time,thresholdTime);
   if(!(dt>1e-30))return finish('censored',time>=p.maxTimeS*(1-1e-12)?'time_limit':'tetrahedron_stall');
   const channels=scatteringChannels(table,state,E,here.analyticGamma?{...p,analyticGamma:true}:p),total=channels.reduce((s,c)=>s+c.rate,0),eventTime=total? -Math.log(Math.max(Number.MIN_VALUE,1-random()))/total:Infinity,event=eventTime<dt,actual=event?eventTime:dt;
   if(p.bulkObservation){const left=Math.max(0,p.warmupS-time),tau=Math.max(0,actual-left);if(tau>0){moments.sampledTimeS+=tau;moments.displacementM+=curved?curved.distance(actual)-curved.distance(left):v*tau;moments.energyTimeEvS+=curved?(curved.at(left).energy+4*curved.at((left+actual)/2).energy+curved.at(actual).energy)*tau/6:(E+workRate*(left+actual)/2)*tau;moments.iiExposure+=ionizationRate(E,state.species)*tau;}}
   if(p.trackPathLength){const speed=curved?(norm(here.velocity)+4*norm(curved.at(actual/2).velocity)+norm(curved.at(actual*(1-1e-10)).velocity))/6:norm(here.velocity);moments.arcLengthM=(moments.arcLengthM??0)+speed*actual;}
   const dx=curved?curved.distance(actual):v*actual;state.u=add(state.u,scale(du,actual));state.x+=dx;time+=actual;if(!p.bulkObservation)reward+=-sign*dx/p.widthM;
   const endEnergy=table.locate(state.band,state.u,du).energy;maxWorkResidualEv=Math.max(maxWorkResidualEv,Math.abs(endEnergy-E-sign*physicalField*dx));
   if(maxWorkResidualEv>1e-10)return finish('censored','energy_work_residual');
   if(p.recordPath!==false&&path.length<512)path.push({step:steps,timeS:time,xM:state.x,energyEv:endEnergy,velocityMps:v,chargeOverQ:reward});
   if(!event){if(curved?.face!=null)state.x=curved.face;else if(!curved&&cellTime===dt)state.x=cellFace;if(curved?(!p.bulkObservation&&curved.face!==null&&(curved.face===0||curved.face===p.widthM)):(p.fieldCells?tx===dt:tx<=dt*(1+1e-12)))return finish('exit','absorbing_boundary');if(time>=p.maxTimeS*(1-1e-12))return finish('censored','time_limit');continue;}
   const channel=pick(channels,c=>c.rate,random);events[channel.kind]++;
   if(channel.kind==='ionization')return finish('ionization','first_II',p.firstIonizationOnly?[]:daughters(table,state,endEnergy,random,p.daughterDivisions));
   const target=endEnergy+channel.delta;if(target<=0)return finish('censored','frozen_rate_threshold_crossing');
   const next=channel.kind==='polar'?pick(table.polar(state.species,state.band,state.u,target,{random}).points,c=>c.weight,random):
     here.analyticGamma&&channel.kind==='acoustic'&&target<=gammaCutEv?table.isotropicGamma(target,random):table.sample(state.species,target,random);
   state={species:state.species,band:next.band,u:next.u,x:state.x};
  }return finish('censored','step_limit');
 }catch(e){return finish('censored',e.message);}
}
export function validateFullBandInput(p,{singleFlight=false,bulk=false}={}){
 if(p?.model!=='fullband')throw Error('model: fullband required');
 const allowed=new Set(['model','materialId','widthM','fieldVpm','boundaryBirth','injection','initialEnergyEv','phonons','impactIonization','ionizationCarriers','trials','seed','maxTimeS','maxStepS','maxEnergyStepEv','maxSteps','maxParticles','maxGeometryChecks','daughterDivisions','kernelTraining','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates','maxRuntimeMs','gammaAngularDivisions']);for(const key of Object.keys(p))if(!allowed.has(key))throw Error(key+': incompatible full-band input');
 if(p.gammaAngularDivisions!==undefined){integer(p.gammaAngularDivisions,'gammaAngularDivisions',1,32);if(p.kernelTraining)throw Error('kernelTraining: Γ 해석 모델의 상태 투영은 지원되지 않습니다.');}
 if(p.maxRuntimeMs!==undefined)integer(p.maxRuntimeMs,'maxRuntimeMs',100,110000);
 if(p.ionizationCarriers!==undefined&&!['both','electron','hole'].includes(p.ionizationCarriers))throw Error('ionizationCarriers: both / electron / hole');
 if(p.sourceMode!==undefined&&!['continuous_first_flight','vertex_projection'].includes(p.sourceMode))throw Error('sourceMode: continuous_first_flight / vertex_projection');
 if(p.kernelTraining!==undefined&&typeof p.kernelTraining!=='boolean')throw Error('kernelTraining: boolean required');
 if(p.kernelTraining){integer(p.kernelSpacePoints,'kernelSpacePoints',2,9);integer(p.samplesPerState,'samplesPerState',1,32);integer(p.sourceSamples??1,'sourceSamples',1,512);integer(p.maxKernelStates,'maxKernelStates',16,256);}
 else for(const k of ['kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates'])if(p[k]!==undefined)throw Error(k+': kernelTraining must be enabled');
 for(const k of [...(bulk?[]:['widthM']),'initialEnergyEv','maxTimeS','maxStepS','maxEnergyStepEv'])number(p[k],k,0,true);
 number(p.fieldVpm,'fieldVpm');if(p.fieldVpm>1e9)throw Error('fieldVpm: <= 1e9 V/m');
 integer(p.trials,'trials',1,singleFlight?100000:200);integer(p.seed,'seed',0,4294967295);integer(p.maxSteps,'maxSteps',1,100000);if(!singleFlight){integer(p.maxParticles,'maxParticles',1,10000);integer(p.daughterDivisions,'daughterDivisions',2,32);}integer(p.maxGeometryChecks,'maxGeometryChecks',10000,100000000);
 if(p.initialEnergyEv>=7)throw Error('initialEnergyEv: <7 eV');if(p.maxStepS>p.maxTimeS)throw Error('maxStepS: <= maxTimeS');
 for(const k of ['impactIonization','phonons'])if(typeof p[k]!=='boolean')throw Error(k+': boolean required');
 if(!['electron','hole','pair'].includes(p.injection?.kind))throw Error('injection.kind: electron / hole / pair');
 for(const key of Object.keys(p.injection))if(key!=='kind'&&(key!=='positionM'||p.injection.kind!=='pair'))throw Error('injection.'+key+': incompatible injection input');
 if(p.injection.kind!=='pair'&&!['inward_flux','isotropic_shell'].includes(p.boundaryBirth))throw Error('boundaryBirth: inward_flux / isotropic_shell required');
 if(p.injection.kind==='pair'&&p.boundaryBirth!==undefined)throw Error('boundaryBirth: only boundary injection');
 if(p.injection.kind==='pair'){number(p.injection.positionM,'injection.positionM');if(p.injection.positionM>p.widthM)throw Error('injection.positionM: outside device');}
 return p;
}
export function runFullBand(p,engineOptions={}){
 validateFullBandInput(p);
 const deadlineMs=performance.now()+(p.maxRuntimeMs??90000);
 const material=loadMaterial(p.materialId),table=transportTable(material,p,engineOptions),random=rng(p.seed),trials=[],failures={},flights=[],path=[];
 let maxWorkResidualEv=0;const eventCounts={acoustic:0,nonpolar:0,polar:0,ionization:0};
 for(let trial=0;trial<p.trials;trial++){
  let charge=0,complete=true,particles=0;const queue=[];
  try{for(const species of p.injection.kind==='pair'?['electron','hole']:[p.injection.kind])queue.push(birthState(table,species,p,random));}catch(e){failures[e.message]=(failures[e.message]??0)+1;complete=false;}
  while(complete&&queue.length){if(particles>=p.maxParticles){complete=false;failures.particle_limit=(failures.particle_limit??0)+1;break;}particles++;const start=queue.pop(),f=firstFlight(table,start,{...p,deadlineMs},random);charge+=f.reward;maxWorkResidualEv=Math.max(maxWorkResidualEv,f.maxWorkResidualEv);for(const k of Object.keys(eventCounts))eventCounts[k]+=f.events[k];if(trial===0&&particles===1)path.push(...f.path);
   if(flights.length<256)flights.push({trial,particle:particles,species:start.species,xStartM:start.x,xEndM:f.state.x,timeS:f.time,chargeOverQ:f.reward,firstII:f.status==='ionization'?1:0,exit:f.status==='exit'?1:0,censored:f.status==='censored'?1:0,reason:f.reason,endEnergyEv:table.locate(f.state.band,f.state.u).energy});
   if(f.status==='censored'){complete=false;failures[f.reason]=(failures[f.reason]??0)+1;}else if(f.status==='ionization')queue.push(...f.children);
  }
  trials.push({trial,complete:complete?1:0,chargeOverQ:complete?charge:null,particles});
  if(table.checks>table.limit){for(let j=trial+1;j<p.trials;j++)trials.push({trial:j,complete:0,chargeOverQ:null,particles:0});break;}
 }
 const complete=trials.every(t=>t.complete),mean=complete?trials.reduce((s,t)=>s+t.chargeOverQ,0)/trials.length:null,standardError=complete&&trials.length>1?Math.sqrt(trials.reduce((s,t)=>s+(t.chargeOverQ-mean)**2,0)/(trials.length-1)/trials.length):null;
 return {model:'fullband',status:complete?'computed_fullband_unvalidated':'censored_fullband',input:structuredClone(p),direct:{mean,standardError,completed:trials.filter(t=>t.complete).length,requested:p.trials},trials,path,flights,diagnostics:{validation:fullBandValidationStatus,engine:table.stats?'analytic_gamma_star_collar':'periodic_3D_Ek_tetrahedra',gamma:table.stats,spatialDimensions:1,reciprocalDimensions:3,materialSHA256:createHash('sha256').update(JSON.stringify(material)).digest('hex'),geometryChecks:table.checks,fullScanEquivalentChecks:table.fullScanEquivalentChecks,surfaceQueries:table.surfaceQueries,runtimeBudgetMs:p.maxRuntimeMs??90000,maxWorkResidualEv,eventCounts,failures,materialValidated:false,gridValidated:false,graphReproduced:false,rateIntegrator:'piecewise_frozen_hazard_first_order',kernelExport:false,material:material.diagnostics},trace:[{label:'밴드 속도',formula:'v = (1/ℏ) ∇k E(k)'},{label:'전기장에 의한 k 이동',formula:'ℏ dk/dt = q E'},{label:'전극에 유도된 전하',formula:'Q/q = Σ (−qcarrier/q) Δx / W'},{label:'충격이온화의 자손',formula:'E1 + E2 + E3 + Eg = Eparent; 자손 세 개를 각각 다시 추적'}],assumptions:['GaAs local EPM (Cohen–Bergstresser 1966); 7개 spinless 밴드, SOC 없음. Dolgos 원문의 보정된 full-band 모델과 동일하지 않습니다.','Dolgos 2011 산란 파라미터와 Dolgos 2012 이온화율의 조합은 검증 전 연구 모델입니다.','삼각형 DOS 배분은 random-k 근사의 수치 구적법입니다. 에너지 보존을 확인하되 결정운동량 보존을 강제하지 않습니다.','포논을 끄면 무산란 수치 진단입니다. 논문 소자의 실험 gain으로 해석하지 않습니다.','격자/시간 스텝/통계 수렴 및 논문 그래프 재현은 미완료입니다. 제한에 걸린 시행을 제외한 평균을 보고하지 않습니다.','직접 분기 MC와 선택적 상태 커널→평균 재귀를 제공합니다. 투영·출발 분포·통계 검증은 미완료입니다.']};
}

// Dynamic phase-state projection: space-linear × tetrahedral-k barycentric.
// Limits censor an entire trial; no discarded probability is renormalized.
export function buildFullBandKernel(p){
 if(p.gammaAngularDivisions!==undefined)throw Error('kernelTraining: Γ 해석 모델의 상태 투영은 지원되지 않습니다.');
 const deadlineMs=performance.now()+(p.maxRuntimeMs??90000);
 integer(p.kernelSpacePoints,'kernelSpacePoints',2,9);integer(p.samplesPerState,'samplesPerState',1,32);integer(p.maxKernelStates,'maxKernelStates',16,256);
 const material=loadMaterial(p.materialId),table=new FullBandTable(material,{maxGeometryChecks:p.maxGeometryChecks}),random=rng((p.seed^0xA591B3CD)>>>0),states=[],ids=new Map(),rows=[],reward=[],exitProbability=[],iiProbability=[],censoredProbability=[],reasons={};
 const project=s=>{if(s.x< -1e-12*p.widthM||s.x>p.widthM*(1+1e-12))throw Error('kernel_projection_outside');const x=Math.max(0,Math.min(p.widthM,s.x)),z=x/p.widthM*(p.kernelSpacePoints-1),lo=Math.min(p.kernelSpacePoints-2,Math.floor(z)),f=z-lo,vertices=table.locate(s.band,s.u).vertices,result=[];
  for(const [ix,wx]of [[lo,1-f],[lo+1,f]])for(const v of vertices){const weight=wx*v.weight;if(weight<=0)continue;const key=[s.species,s.band,...v.ijk,ix].join(':');result.push({key,weight,state:{species:s.species,band:s.band,u:v.u,x:ix*p.widthM/(p.kernelSpacePoints-1)}});}const sum=result.reduce((a,b)=>a+b.weight,0);if(Math.abs(sum-1)>1e-10)throw Error('kernel_projection_mass');return result;};
 const commit=(projected,sourcePhase=false)=>{const newKeys=new Set(projected.filter(v=>!ids.has(v.key)).map(v=>v.key));if(states.length+newKeys.size>p.maxKernelStates)throw Error(sourcePhase?'maxKernelStates: source distribution requires '+(states.length+newKeys.size)+' states, limit '+p.maxKernelStates:'kernel_state_limit');for(const v of projected)if(!ids.has(v.key)){ids.set(v.key,states.length);states.push(v.state);}return projected.map(v=>({to:ids.get(v.key),weight:v.weight}));};
 const sourceSamples=p.sourceSamples??1,sourceMode=p.sourceMode??'continuous_first_flight',initial=[];
 if(sourceMode==='vertex_projection'){
  const source=[];for(let sample=0;sample<sourceSamples;sample++)for(const species of p.injection.kind==='pair'?['electron','hole']:[p.injection.kind])source.push(...project(birthState(table,species,p,random)).map(v=>({...v,weight:v.weight/sourceSamples})));
  const initialMap=new Map();for(const v of commit(source,true))initialMap.set(v.to,(initialMap.get(v.to)??0)+v.weight);initial.push(...[...initialMap].map(([to,weight])=>({to,weight})));
 }else{
  // A source-distribution row is an initial-only mixture, never a descendant
  // state. Integrate its first flight before projecting children. This avoids
  // replacing a monoenergetic birth by artificial cold/hot vertex energies.
  for(const species of p.injection.kind==='pair'?['electron','hole']:[p.injection.kind]){initial.push({to:states.length,weight:1});states.push({kind:'source_distribution',species,x:p.injection.kind==='pair'?p.injection.positionM:species==='electron'?0:p.widthM,birthEnergyEv:p.initialEnergyEv});}
 }
 for(let i=0;i<states.length;i++){
  const row=new Map(),trials=states[i].kind==='source_distribution'?sourceSamples:p.samplesPerState;let r=0,ex=0,ii=0,censored=0;
  for(let j=0;j<trials;j++){
   const skipReason=table.checks>table.limit?'surface_work_limit':performance.now()>deadlineMs?'runtime_limit':null;if(skipReason){censored++;reasons[skipReason]=(reasons[skipReason]??0)+1;continue;}
   const start=states[i].kind==='source_distribution'?birthState(table,states[i].species,p,random):states[i],flight=firstFlight(table,start,{...p,deadlineMs},random);r+=flight.reward;
   if(flight.status==='exit'){ex++;continue;}
   if(flight.status==='censored'){censored++;reasons[flight.reason]=(reasons[flight.reason]??0)+1;continue;}
   try{const children=commit(flight.children.flatMap(project));for(const c of children)row.set(c.to,(row.get(c.to)??0)+c.weight/trials);ii++;}catch(e){censored++;reasons[e.message]=(reasons[e.message]??0)+1;}
  }
  rows.push([...row].map(([to,weight])=>({to,weight})));reward.push(r/trials);exitProbability.push(ex/trials);iiProbability.push(ii/trials);censoredProbability.push(censored/trials);
 }
 const hash=createHash('sha256').update(JSON.stringify(material)).digest('hex'),transportConfiguration={materialSHA256:hash,sourceMode,phonons:p.phonons,impactIonization:p.impactIonization,ionizationCarriers:p.ionizationCarriers??'both',daughterMode:'joint_dos_triangle',daughterDivisions:p.daughterDivisions,integrator:'piecewise_frozen_hazard',maxStepS:p.maxStepS,maxEnergyStepEv:p.maxEnergyStepEv,kernelSpacePoints:p.kernelSpacePoints},configurationHash=createHash('sha256').update(JSON.stringify(transportConfiguration)).digest('hex');
 return {schema:'offspring-reward/v1',unit:'charge_over_q',materialId:material.id,calibrationId:'unvalidated-local-epm-'+configurationHash.slice(0,16),transportConfiguration,initialCondition:{injection:p.injection,boundaryBirth:p.boundaryBirth??null,initialEnergyEv:p.initialEnergyEv,sourceSamples},fieldId:'uniform-negative-x-'+p.fieldVpm,boundaryId:'absorbing-0-'+p.widthM,evidence:material.source+'; tetrahedral/space projection; no material, grid or statistical validation',states,rows,reward,exitProbability,iiProbability,censoredProbability,initial,diagnostics:{reasons,geometryChecks:table.checks,trainingSeed:(p.seed^0xA591B3CD)>>>0,directSeed:p.seed,sourceSamples,sourceMode,sourceProjection:sourceMode==='continuous_first_flight'?'source first-flight integrated before child projection':'initial shells projected onto vertices (legacy comparison)',sourceDistributionConverged:false,stateGridValidated:false,samplesPerState:p.samplesPerState},assumptions:['출발 k 분포의 적분도 표본 추정입니다. 직접 MC와 초기 분포 표본이 다릅니다.','공간 선형·k 사면체 보간으로 상태에 투영합니다. 에너지의 1차 모멘트는 보존하지만 산란율 보존은 별도 검증이 필요합니다.','잘린 상태를 제외하거나 확률을 재정규화하지 않습니다.']};
}
