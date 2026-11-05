// Nondegenerate uniform-band SG drift-diffusion / Poisson / single-trap closure.
// All material/solver parameters are explicit. See research/dd_contract.md.
import {evaluateConditionTable} from './conditions.mjs';
import {coefficientParameters,coefficient} from './local.mjs';
const Q=1.602176634e-19,EPS0=8.8541878128e-12,KB=1.380649e-23;
function number(v,name,min=-Infinity,positive=false){if(typeof v!=='number'||!Number.isFinite(v)||(positive?v<=min:v<min))throw Error(`${name}: finite ${positive?'greater than':'at least'} ${min} required`);return v;}
function vec(v,N,name,min=-Infinity,positive=false){if(!Array.isArray(v)||v.length!==N)throw Error(`${name}: ${N} explicit values required`);return v.map((x,i)=>number(x,`${name}[${i}]`,min,positive));}
function sum(a){return a.reduce((x,y)=>x+y,0);}
function maximum(a){return a.reduce((m,x)=>Math.max(m,Math.abs(x)),0);}
function rel(r,s){return s===0?(r===0?0:Infinity):Math.abs(r)/s;}
function finiteResult(v,name){if(!Number.isFinite(v))throw Error(`${name}: numerical range exceeded`);return v;}
function conditionTable(table,quantity,name){
 const units={mobility:'m2/(V*s)',ionizationCoefficient:'1/m'},axes={temperatureK:'K',fieldMagnitudeV_m:'V/m'};
 if(!table||table.quantity!==quantity||table.unit!==units[quantity])throw Error(`${name}: quantity=${quantity}, unit=${units[quantity]} required`);
 if(!Array.isArray(table.axes)||table.axes.length<1||table.axes.length>2)throw Error(`${name}: one or two temperatureK/fieldMagnitudeV_m axes required`);
 for(const axis of table.axes){if(!Object.hasOwn(axes,axis.name)||axis.unit!==axes[axis.name])throw Error(`${name}: only temperatureK [K] and fieldMagnitudeV_m [V/m] axes are supported`);if(!Array.isArray(axis.values)||axis.values.some(v=>!Number.isFinite(v)||(axis.name==='temperatureK'?v<=0:v<0)))throw Error(`${name}: positive temperature / nonnegative field-magnitude axis required`);}
 return table;
}
export function bernoulli(z){
 number(z,'Bernoulli argument');
 if(Math.abs(z)<1e-4)return 1-z/2+z*z/12-z**4/720+z**6/30240;
 if(z>50){const e=Math.exp(-z);return z*e/(1-e);}
 if(z< -50)return -z/(1-Math.exp(z));
 return z/Math.expm1(z);
}
function tri(lower,diagonal,upper,rhs){
 const b=diagonal.slice(),r=rhs.slice(),N=b.length;
 for(let i=1;i<N;i++){if(!(b[i-1]>0)||!Number.isFinite(b[i-1]))throw Error('singular or ill-conditioned transport/Poisson matrix');const f=lower[i]/b[i-1];b[i]-=f*upper[i-1];r[i]-=f*r[i-1];}
 const out=new Array(N);
 for(let i=N-1;i>=0;i--){if(!(b[i]>0)||!Number.isFinite(b[i]))throw Error('singular or ill-conditioned transport/Poisson matrix');out[i]=finiteResult((r[i]-(i<N-1?upper[i]*out[i+1]:0))/b[i],'linear solve');}
 return out;
}
function prepare(input,options){
 if(input?.model!=='dd')throw Error('model must be dd');
 if(input.closure!=='nondegenerate_uniform_band_sg')throw Error('closure must explicitly be nondegenerate_uniform_band_sg');
 if(!Array.isArray(input.x)||input.x.length<3||input.x.length>501)throw Error('x: 3–501 explicit nodes required');
 const x=input.x.map((v,i)=>number(v,`x[${i}]`)),N=x.length;
 const dx=x.slice(1).map((v,i)=>{const h=v-x[i];if(!(h>0)||!Number.isFinite(h))throw Error('x must strictly increase');return h;});
 const cv=x.map((_,i)=>i===0?dx[0]/2:i===N-1?dx[N-2]/2:(dx[i-1]+dx[i])/2);
 const er=vec(input.epsilonRelative,N-1,'epsilonRelative',0,true),eps=er.map(e=>e*EPS0);
 const fixed=vec(input.fixedCharge,N,'fixedCharge');
 const hasMobilityTables=Object.hasOwn(input,'mobilityTables'),hasMobilityArrays=Object.hasOwn(input,'mobilityElectron')||Object.hasOwn(input,'mobilityHole');
 if(hasMobilityTables===hasMobilityArrays)throw Error('supply either mobilityElectron/mobilityHole arrays or mobilityTables, exclusively');
 const muN=hasMobilityArrays?vec(input.mobilityElectron,N-1,'mobilityElectron',0,true):null,muP=hasMobilityArrays?vec(input.mobilityHole,N-1,'mobilityHole',0,true):null;
 const mobilityTables=hasMobilityTables?{electron:conditionTable(input.mobilityTables?.electron,'mobility','mobilityTables.electron'),hole:conditionTable(input.mobilityTables?.hole,'mobility','mobilityTables.hole')}:null;
 const T=number(input.temperatureK,'temperatureK',0,true),vt=KB*T/Q;
 const ni=vec(input.intrinsicDensity,N,'intrinsicDensity',0);
 if(ni.some(v=>v!==ni[0]))throw Error('uniform-band closure requires spatially constant intrinsicDensity at uniform temperature; heterointerface thermodynamics are not implemented');
 const G=vec(input.generation,N,'generation',0);
 if(typeof input.impactIonization!=='boolean')throw Error('impactIonization must be an explicit boolean');
 const hasIonizationArrays=Object.hasOwn(input,'alpha')||Object.hasOwn(input,'beta'),hasIonizationLaws=Object.hasOwn(input,'ionizationLaws'),hasIonizationTables=Object.hasOwn(input,'ionizationTables');
 if(Number(hasIonizationArrays)+Number(hasIonizationLaws)+Number(hasIonizationTables)!==1)throw Error('supply alpha/beta arrays, ionizationLaws, or ionizationTables exclusively');
 const suppliedA=hasIonizationArrays?vec(input.alpha,N-1,'alpha',0):null,suppliedB=hasIonizationArrays?vec(input.beta,N-1,'beta',0):null;
 const ionizationLaws=hasIonizationLaws?{electron:coefficientParameters(input.ionizationLaws?.electron,'ionizationLaws.electron'),hole:coefficientParameters(input.ionizationLaws?.hole,'ionizationLaws.hole')}:null;
 const ionizationTables=hasIonizationTables?{electron:conditionTable(input.ionizationTables?.electron,'ionizationCoefficient','ionizationTables.electron'),hole:conditionTable(input.ionizationTables?.hole,'ionizationCoefficient','ionizationTables.hole')}:null;
 const contacts={};
 for(const name of ['left','right']){const c=input.contacts?.[name];if(!c)throw Error(`contacts.${name} required`);contacts[name]={potential:number(c.potential,`${name}.potential`),nEq:number(c.nEq,`${name}.nEq`,0),pEq:number(c.pEq,`${name}.pEq`,0),sElectron:number(c.sElectron,`${name}.sElectron`,0),sHole:number(c.sHole,`${name}.sHole`,0)};}
 if(!Object.hasOwn(input,'traps'))throw Error('traps must explicitly be null or a complete trap object');
 let traps=null;
 if(input.traps!==null){const t=input.traps;if(!['acceptor','donor'].includes(t.type))throw Error('trap type must be acceptor or donor');traps={type:t.type,density:vec(t.density,N,'traps.density',0),captureElectron:number(t.captureElectron,'traps.captureElectron',0),captureHole:number(t.captureHole,'traps.captureHole',0),emissionElectron:number(t.emissionElectron,'traps.emissionElectron',0),emissionHole:number(t.emissionHole,'traps.emissionHole',0)};if(traps.captureElectron+traps.captureHole+traps.emissionElectron+traps.emissionHole===0)throw Error('trap occupancy is undefined when all capture/emission coefficients are zero');}
 if(!Object.hasOwn(input,'recombination'))throw Error('recombination must explicitly be null or complete coefficients');
 const recombination=input.recombination===null?null:{bimolecular:number(input.recombination.bimolecular,'recombination.bimolecular',0),augerElectron:number(input.recombination.augerElectron,'recombination.augerElectron',0),augerHole:number(input.recombination.augerHole,'recombination.augerHole',0)};
 const maxIterations=input.solver?.maxIterations;if(!Number.isInteger(maxIterations)||maxIterations<1||maxIterations>20000)throw Error('solver.maxIterations: integer 1–20000 required');
 const tolerance=number(input.solver?.tolerance,'solver.tolerance',0,true),damping=number(input.solver?.damping,'solver.damping',0,true);
 if(tolerance>=1||damping>1)throw Error('solver tolerance must be <1 and damping <=1');
 const hasPrevious=options.previousState!==undefined,hasDt=options.dt!==undefined;
 if(hasPrevious!==hasDt)throw Error('previousState and positive dt must be supplied together');
 const dt=hasDt?number(options.dt,'dt',0,true):null;
 function state(s,name){const n=vec(s?.n,N,`${name}.n`,0),p=vec(s?.p,N,`${name}.p`,0),potential=vec(s?.potential,N,`${name}.potential`);let f=null;if(traps){f=vec(s?.trapOccupancy,N,`${name}.trapOccupancy`,0);if(f.some(v=>v>1))throw Error('trap occupancy must be <=1');}else if(s?.trapOccupancy!==null)throw Error(`${name}.trapOccupancy must be null without traps`);return{n,p,potential,trapOccupancy:f};}
 const previous=hasPrevious?state(options.previousState,'previousState'):null;
 let initial;
 if(previous)initial=structuredClone(previous);
 else if(input.initialState!==undefined)initial=state(input.initialState,'initialState');
 else{
  const fraction=x.map(v=>(v-x[0])/(x[N-1]-x[0]));
  const interpolate=(a,b,t)=>a===b||t===0?a:t===1?b:a>0&&b>0?Math.exp(Math.log(a)*(1-t)+Math.log(b)*t):a*(1-t)+b*t;
  initial={n:fraction.map(t=>interpolate(contacts.left.nEq,contacts.right.nEq,t)),p:fraction.map(t=>interpolate(contacts.left.pEq,contacts.right.pEq,t)),potential:fraction.map(t=>contacts.left.potential*(1-t)+contacts.right.potential*t),trapOccupancy:null};
 }
 initial.potential[0]=contacts.left.potential;initial.potential[N-1]=contacts.right.potential;
 return{input,x,N,dx,cv,eps,fixed,muN,muP,mobilityTables,vt,T,ni,G,ionizationLaws,ionizationTables,suppliedA,suppliedB,contacts,traps,recombination,maxIterations,tolerance,damping,dt,previous,initial};
}
function occupancy(c,n,p){
 if(!c.traps)return null;
 const t=c.traps,inv=c.dt===null?0:1/c.dt;
 return n.map((v,i)=>{
  const a=t.captureElectron*v+t.emissionHole,b=t.captureHole*p[i]+t.emissionElectron;
  const denominator=inv+a+b;if(!(denominator>0)||!Number.isFinite(denominator))throw Error('undefined or overflowing trap occupancy');
  const f=(inv*(c.previous?.trapOccupancy[i]??0)+a)/denominator;
  if(!Number.isFinite(f)||f<0||f>1)throw Error('trap occupancy outside physical interval without clipping');return f;
 });
}
function charge(c,n,p,f){return n.map((v,i)=>finiteResult(c.fixed[i]+Q*(p[i]-v)+(c.traps?Q*c.traps.density[i]*(c.traps.type==='acceptor'?-f[i]:1-f[i]):0),'charge density'));}
function electrostatic(c,rho){
 const N=c.N,k=c.eps.map((e,i)=>e/c.dx[i]),lower=new Array(N-2).fill(0),diagonal=[],upper=new Array(N-2).fill(0),rhs=[];
 for(let j=0;j<N-2;j++){const i=j+1;diagonal[j]=k[i-1]+k[i];rhs[j]=rho[i]*c.cv[i];if(j>0)lower[j]=-k[i-1];else rhs[j]+=k[0]*c.contacts.left.potential;if(j<N-3)upper[j]=-k[i];else rhs[j]+=k[N-2]*c.contacts.right.potential;}
 return[c.contacts.left.potential,...tri(lower,diagonal,upper,rhs),c.contacts.right.potential];
}
function materialProperties(c,potential){
 const fieldMagnitude=c.dx.map((h,i)=>Math.abs((potential[i+1]-potential[i])/h));
 const cache=new Map();
 const tableAt=(table,field,name,positive)=>{let values=cache.get(table);if(!values){values=new Map();cache.set(table,values);}if(!values.has(field)){const r=evaluateConditionTable(table,{temperatureK:c.T,fieldMagnitudeV_m:field});number(r.value,name,0,positive);values.set(field,r.value);}return values.get(field);};
 const muN=c.mobilityTables?fieldMagnitude.map(F=>tableAt(c.mobilityTables.electron,F,'interpolated electron mobility',true)):c.muN;
 const muP=c.mobilityTables?fieldMagnitude.map(F=>tableAt(c.mobilityTables.hole,F,'interpolated hole mobility',true)):c.muP;
 const suppliedAlpha=c.ionizationLaws?fieldMagnitude.map(F=>coefficient(F,c.ionizationLaws.electron)):c.ionizationTables?fieldMagnitude.map(F=>tableAt(c.ionizationTables.electron,F,'interpolated alpha',false)):c.suppliedA;
 const suppliedBeta=c.ionizationLaws?fieldMagnitude.map(F=>coefficient(F,c.ionizationLaws.hole)):c.ionizationTables?fieldMagnitude.map(F=>tableAt(c.ionizationTables.hole,F,'interpolated beta',false)):c.suppliedB;
 const alpha=suppliedAlpha.map(v=>c.input.impactIonization?v:0),beta=suppliedBeta.map(v=>c.input.impactIonization?v:0);
 const coefficientUnderflow=c.ionizationLaws?fieldMagnitude.map((F,i)=>({electron:F>0&&c.ionizationLaws.electron.A>0&&suppliedAlpha[i]===0,hole:F>0&&c.ionizationLaws.hole.A>0&&suppliedBeta[i]===0})):null;
 return{fieldMagnitude,muN,muP,suppliedAlpha,suppliedBeta,alpha,beta,coefficientUnderflow};
}
function sg(c,potential){
 const materials=materialProperties(c,potential);
 const a=[],b=[],hA=[],hB=[];
 for(let i=0;i<c.N-1;i++){const z=(potential[i+1]-potential[i])/c.vt,bp=bernoulli(z),bm=bernoulli(-z);a.push(finiteResult(materials.muN[i]*c.vt/c.dx[i]*bm,'electron SG coefficient'));b.push(finiteResult(materials.muN[i]*c.vt/c.dx[i]*bp,'electron SG coefficient'));hA.push(finiteResult(materials.muP[i]*c.vt/c.dx[i]*bp,'hole SG coefficient'));hB.push(finiteResult(materials.muP[i]*c.vt/c.dx[i]*bm,'hole SG coefficient'));}
 return{a,b,hA,hB,materials};
}
function reactions(c,n,p,f){
 const t=c.traps,r=c.recombination,bulk=[],rn=[],rp=[],trapRate=[];
 for(let i=0;i<c.N;i++){
  const k=r?r.bimolecular+r.augerElectron*n[i]+r.augerHole*p[i]:0;
  bulk[i]=finiteResult(k*(n[i]*p[i]-c.ni[i]*c.ni[i]),'bulk recombination');
  rn[i]=t?t.density[i]*(t.captureElectron*n[i]*(1-f[i])-t.emissionElectron*f[i]):0;
  rp[i]=t?t.density[i]*(t.captureHole*p[i]*f[i]-t.emissionHole*(1-f[i])):0;
  trapRate[i]=t?t.captureElectron*n[i]*(1-f[i])+t.emissionHole*(1-f[i])-t.emissionElectron*f[i]-t.captureHole*p[i]*f[i]:0;
 }
 return{bulk,rn,rp,trapRate};
}
function fluxes(c,n,p,k){
 const electron=k.a.map((a,i)=>a*n[i]-k.b[i]*n[i+1]);
 const hole=k.hA.map((a,i)=>a*p[i]-k.hB[i]*p[i+1]);
 const eLeft=c.contacts.left.sElectron*(c.contacts.left.nEq-n[0]),eRight=c.contacts.right.sElectron*(n.at(-1)-c.contacts.right.nEq);
 const hLeft=c.contacts.left.sHole*(c.contacts.left.pEq-p[0]),hRight=c.contacts.right.sHole*(p.at(-1)-c.contacts.right.pEq);
 return{electron,hole,eLeft,eRight,hLeft,hRight};
}
function iiSource(c,flux,k){
 const edge=flux.electron.map((v,i)=>k.materials.alpha[i]*Math.abs(v)+k.materials.beta[i]*Math.abs(flux.hole[i]));
 const node=c.x.map((_,i)=>i===0?edge[0]:i===c.N-1?edge.at(-1):(edge[i-1]*c.dx[i-1]+edge[i]*c.dx[i])/(2*c.cv[i]));
 return{edge,node};
}
function carrierSolve(c,kind,k,n,p,f,Gii){
 const N=c.N,t=c.traps,r=c.recombination,a=kind==='n'?k.a:k.hA,b=kind==='n'?k.b:k.hB;
 const lower=new Array(N).fill(0),upper=new Array(N).fill(0),diagonal=new Array(N).fill(0),rhs=new Array(N).fill(0),inv=c.dt===null?0:1/c.dt;
 for(let i=0;i<N;i++){
  if(i>0){lower[i]=-a[i-1];diagonal[i]+=b[i-1];}
  if(i<N-1){upper[i]=-b[i];diagonal[i]+=a[i];}
  const kb=r?r.bimolecular+r.augerElectron*n[i]+r.augerHole*p[i]:0;
  const other=kind==='n'?p[i]:n[i];
  const sink=kb*other+(t?t.density[i]*(kind==='n'?t.captureElectron*(1-f[i]):t.captureHole*f[i]):0);
  const emission=t?t.density[i]*(kind==='n'?t.emissionElectron*f[i]:t.emissionHole*(1-f[i])):0;
  diagonal[i]+=c.cv[i]*(sink+inv);
  rhs[i]=c.cv[i]*(c.G[i]+Gii[i]+kb*c.ni[i]*c.ni[i]+emission+inv*(c.previous?(kind==='n'?c.previous.n[i]:c.previous.p[i]):0));
 }
 const sl=kind==='n'?c.contacts.left.sElectron:c.contacts.left.sHole,sr=kind==='n'?c.contacts.right.sElectron:c.contacts.right.sHole;
 diagonal[0]+=sl;rhs[0]+=sl*(kind==='n'?c.contacts.left.nEq:c.contacts.left.pEq);
 diagonal[N-1]+=sr;rhs[N-1]+=sr*(kind==='n'?c.contacts.right.nEq:c.contacts.right.pEq);
 const out=tri(lower,diagonal,upper,rhs);if(out.some(v=>v<0))throw Error('negative carrier density; no clipping was applied');return out;
}
function evaluate(c,state){
 const {n,p,potential,trapOccupancy:f}=state,rho=charge(c,n,p,f),k=sg(c,potential),flux=fluxes(c,n,p,k),ii=iiSource(c,flux,k),r=reactions(c,n,p,f);
 const E=c.dx.map((h,i)=>-(potential[i+1]-potential[i])/h),D=E.map((e,i)=>c.eps[i]*e);
 const boundaryD={left:D[0]-rho[0]*c.cv[0],right:D.at(-1)+rho.at(-1)*c.cv.at(-1)};
 const poisson=[],normPoisson=[],en=[],hp=[],normN=[],normP=[],trapResidual=[];
 const storageN=[],storageP=[];
 for(let i=0;i<c.N;i++){
  storageN[i]=c.dt===null?0:(n[i]-c.previous.n[i])/c.dt;
  storageP[i]=c.dt===null?0:(p[i]-c.previous.p[i])/c.dt;
  const leftN=i===0?flux.eLeft:flux.electron[i-1],rightN=i===c.N-1?flux.eRight:flux.electron[i];
  const leftP=i===0?flux.hLeft:flux.hole[i-1],rightP=i===c.N-1?flux.hRight:flux.hole[i];
  en[i]=rightN-leftN-c.cv[i]*(c.G[i]+ii.node[i]-r.bulk[i]-r.rn[i]-storageN[i]);
  hp[i]=rightP-leftP-c.cv[i]*(c.G[i]+ii.node[i]-r.bulk[i]-r.rp[i]-storageP[i]);
  let scaleN=c.cv[i]*(c.G[i]+ii.node[i]+Math.abs(r.bulk[i])+Math.abs(r.rn[i])+Math.abs(storageN[i]));
  let scaleP=c.cv[i]*(c.G[i]+ii.node[i]+Math.abs(r.bulk[i])+Math.abs(r.rp[i])+Math.abs(storageP[i]));
  if(i>0){scaleN+=k.a[i-1]*n[i-1]+k.b[i-1]*n[i];scaleP+=k.hA[i-1]*p[i-1]+k.hB[i-1]*p[i];}
  if(i<c.N-1){scaleN+=k.a[i]*n[i]+k.b[i]*n[i+1];scaleP+=k.hA[i]*p[i]+k.hB[i]*p[i+1];}
  if(i===0){scaleN+=c.contacts.left.sElectron*(n[i]+c.contacts.left.nEq);scaleP+=c.contacts.left.sHole*(p[i]+c.contacts.left.pEq);}
  if(i===c.N-1){scaleN+=c.contacts.right.sElectron*(n[i]+c.contacts.right.nEq);scaleP+=c.contacts.right.sHole*(p[i]+c.contacts.right.pEq);}
  normN[i]=rel(en[i],scaleN);normP[i]=rel(hp[i],scaleP);
  if(i>0&&i<c.N-1){const residual=D[i]-D[i-1]-rho[i]*c.cv[i];poisson.push(residual);normPoisson.push(rel(residual,Math.abs(D[i])+Math.abs(D[i-1])+Math.abs(rho[i]*c.cv[i])));}
  const ft=c.dt===null?0:(f?f[i]-c.previous.trapOccupancy[i]:0)/c.dt;
  trapResidual[i]=ft-r.trapRate[i];
 }
 const jEdge=flux.electron.map((v,i)=>Q*(flux.hole[i]-v)),jLeft=Q*(flux.hLeft-flux.eLeft),jRight=Q*(flux.hRight-flux.eRight);
 const chargeIntegral=sum(rho.map((v,i)=>v*c.cv[i]));
 let previousChargeIntegral=null,chargeStorage=null,previousBoundaryD=null;
 if(c.previous){const oldrho=charge(c,c.previous.n,c.previous.p,c.previous.trapOccupancy);previousChargeIntegral=sum(oldrho.map((v,i)=>v*c.cv[i]));chargeStorage=(chargeIntegral-previousChargeIntegral)/c.dt;
  const oldD=c.dx.map((h,i)=>-c.eps[i]*(c.previous.potential[i+1]-c.previous.potential[i])/h);
  previousBoundaryD={left:oldD[0]-oldrho[0]*c.cv[0],right:oldD.at(-1)+oldrho.at(-1)*c.cv.at(-1)};
 }
 const rawMax=Math.max(maximum(normPoisson),maximum(normN),maximum(normP));
 return{rho,k,flux,ii,reactions:r,E,D,boundaryD,previousBoundaryD,jEdge,jLeft,jRight,storageN,storageP,
  diagnostics:{maxRelativeResidual:rawMax,poissonRelativeResidual:maximum(normPoisson),electronRelativeResidual:maximum(normN),holeRelativeResidual:maximum(normP),
   poissonResidual_C_m2:poisson,electronResidual_m2_s:en,holeResidual_m2_s:hp,trapOccupancyResidual_s:trapResidual,
   maxPoissonResidual_C_m2:maximum(poisson),maxElectronResidual_m2_s:maximum(en),maxHoleResidual_m2_s:maximum(hp),
   chargeIntegral_C_m2:chargeIntegral,previousChargeIntegral_C_m2:previousChargeIntegral,chargeStorage_A_m2:chargeStorage,
   gaussBalanceError_C_m2:boundaryD.right-boundaryD.left-chargeIntegral,
   chargeContinuityError_A_m2:jRight-jLeft+(chargeStorage??0),
   electronGlobalBalance_m2_s:sum(en),holeGlobalBalance_m2_s:sum(hp),
   edgeCurrentSpread_A_m2:Math.max(...jEdge)-Math.min(...jEdge),
   residualNormalization:'local sum of non-cancelling SG flux terms, contact/source/storage terms; Poisson D and charge terms',
   carrierSpaceChargeIncluded:true,trapChargeIncluded:c.traps!==null,statistics:'nondegenerate uniform-band',diffusionIncluded:true},
 };
}
function packageResult(c,state,e,iterations,history,status,reason=null){
 const profile=c.x.map((x,i)=>({x,potential:state.potential[i],n:state.n[i],p:state.p[i],rho:e.rho[i],
  trapOccupancy:state.trapOccupancy?.[i]??null,generation:c.G[i],generationII:e.ii.node[i],
  recombinationBulk:e.reactions.bulk[i],electronTrapCaptureNet:e.reactions.rn[i],holeTrapCaptureNet:e.reactions.rp[i],
  storageElectron:e.storageN[i],storageHole:e.storageP[i]}));
 const fieldProfile=e.E.map((field,i)=>({x:(c.x[i]+c.x[i+1])/2,field,displacement:e.D[i],fieldMagnitude_V_m:e.k.materials.fieldMagnitude[i],
  mobilityElectron_m2_Vs:e.k.materials.muN[i],mobilityHole_m2_Vs:e.k.materials.muP[i],
  alpha_per_m:e.k.materials.alpha[i],beta_per_m:e.k.materials.beta[i],suppliedAlpha_per_m:e.k.materials.suppliedAlpha[i],suppliedBeta_per_m:e.k.materials.suppliedBeta[i],ionizationCoefficientUnderflow:e.k.materials.coefficientUnderflow?.[i]??null,
  electronParticleFlux:e.flux.electron[i],holeParticleFlux:e.flux.hole[i],currentDensity:e.jEdge[i],generationII:e.ii.edge[i]}));
 const boundaryFlux={left:{electron:e.flux.eLeft,hole:e.flux.hLeft,currentDensity:e.jLeft},right:{electron:e.flux.eRight,hole:e.flux.hRight,currentDensity:e.jRight}};
 const boundaryCurrents={};for(const side of ['left','right']){const conduction=side==='left'?e.jLeft:e.jRight,displacement=c.dt===null?0:(e.boundaryD[side]-e.previousBoundaryD[side])/c.dt;boundaryCurrents[side]={conduction,displacement,total:conduction+displacement};}
 const materialTrace=[],point={temperatureK:c.T,fieldMagnitudeV_m:e.k.materials.fieldMagnitude[0]};
 for(const [name,label,index] of [['electron','전자','muN'],['hole','정공','muP']]){
  if(c.mobilityTables){const t=evaluateConditionTable(c.mobilityTables[name],point);materialTrace.push(...t.trace.map(v=>({...v,label:`${label} 이동도 · 첫 edge`,substitution:`T=${c.T} K, |E|=${point.fieldMagnitudeV_m} V/m; ${v.substitution}`})));}
  else materialTrace.push({label:`${label} 이동도 · 첫 edge`,formula:'mu = supplied edge array',substitution:`edge 0: ${e.k.materials[index][0]} m²/(V·s)`,value:e.k.materials[index][0],unit:'m²/(V·s)'});
  const supplied=name==='electron'?e.k.materials.suppliedAlpha[0]:e.k.materials.suppliedBeta[0];
  if(c.ionizationLaws){const p=c.ionizationLaws[name];materialTrace.push({label:`${label} 이온화 계수 · 첫 edge`,formula:'coefficient = A exp[-(Ecrit/abs(E))^exponent]',substitution:`A=${p.A}, Ecrit=${p.Ecrit}, exponent=${p.exponent}; |E|=${point.fieldMagnitudeV_m}; II=${c.input.impactIonization}`,value:supplied,unit:'m⁻¹ supplied before II switch'});}
  else if(c.ionizationTables){const t=evaluateConditionTable(c.ionizationTables[name],point);materialTrace.push(...t.trace.map(v=>({...v,label:`${label} 이온화 계수 · 첫 edge`,substitution:`T=${c.T} K, |E|=${point.fieldMagnitudeV_m} V/m; II=${c.input.impactIonization}; ${v.substitution}`})));}
 }
 return{model:'dd',input:structuredClone(c.input),status:status==='converged'?'converged':'not_converged',converged:status==='converged',state:structuredClone(state),profile,fieldProfile,
  x:c.x.slice(),controlVolumeWidths_m:c.cv.slice(),rhoNode_C_m3:e.rho.slice(),edgeDisplacement_C_m2:e.D.slice(),
  boundaryDisplacement_C_m2:e.boundaryD,boundaryField_V_m:{left:e.boundaryD.left/c.eps[0],right:e.boundaryD.right/c.eps.at(-1)},boundaryParticleFlux_m2_s:boundaryFlux,boundaryCurrents_A_m2:boundaryCurrents,
  probe:{currentDensity:e.jRight,currentDensity_A_m2:e.jRight,currentDensityLeft_A_m2:e.jLeft,currentDensityRight_A_m2:e.jRight,chargeIntegral_C_m2:e.diagnostics.chargeIntegral_C_m2,
   generatedPairFlux_m2_s:sum(c.G.map((v,i)=>v*c.cv[i])),integratedIIGeneration_m2_s:sum(e.ii.node.map((v,i)=>v*c.cv[i])),
   integratedBulkRecombination_m2_s:sum(e.reactions.bulk.map((v,i)=>v*c.cv[i])),
   integratedElectronTrapSink_m2_s:sum(e.reactions.rn.map((v,i)=>v*c.cv[i])),integratedHoleTrapSink_m2_s:sum(e.reactions.rp.map((v,i)=>v*c.cv[i])),
   maxField_V_m:maximum(e.E),maxRelativeResidual:e.diagnostics.maxRelativeResidual,iterations},
  diagnostics:{...e.diagnostics,iterations,maxIterations:c.maxIterations,tolerance:c.tolerance,damping:c.damping,reason,termination:status,history,
   terminalTotalCurrentDifference_A_m2:boundaryCurrents.right.total-boundaryCurrents.left.total,
   transient:c.dt!==null,dt_s:c.dt,initialization:c.previous?'previous state':c.input.initialState?'explicit initial state':'contact reservoir interpolation (numerical initial guess only)',
   solver:'damped Gummel with positive SG M-matrices; exact local trap occupancy steady/BE update',
   mobilityModel:c.mobilityTables?'explicit condition tables':'explicit edge arrays',ionizationModel:c.ionizationLaws?'generalized field laws':c.ionizationTables?'explicit condition tables':'explicit edge arrays',
   materialFieldConvention:'condition/law coefficients evaluated at abs(signed electrostatic edge field); SG retains physical field sign',
   tableExtrapolation:false,ionizationLawUnderflowEdges:e.k.materials.coefficientUnderflow?.filter(v=>v.electron||v.hole).length??0},
  trace:[{label:'Self-consistent charge',formula:'rho = rho_fixed + q(p-n) + rho_trap',substitution:`${c.N} nodes; trap=${c.traps?.type??'none'}`,value:e.diagnostics.chargeIntegral_C_m2,unit:'C/m²'},
   {label:'Electron SG flux',formula:'Gamma_n = mu_n Vt/dx [n_i B(-dpsi)-n_(i+1) B(dpsi)]',substitution:`Vt=${c.vt} V; B(z)=z/expm1(z)`,value:e.flux.eRight,unit:'m⁻² s⁻¹'},
   {label:'Conventional terminal current',formula:'J = q(Gamma_p-Gamma_n)',substitution:`q=${Q}; right Robin boundary`,value:e.jRight,unit:'A/m²'},
   {label:'Actual nonlinear residual',formula:'max(normalized Poisson, electron continuity, hole continuity)',substitution:`iteration ${iterations}; tolerance=${c.tolerance}`,value:e.diagnostics.maxRelativeResidual,unit:'1'},...materialTrace],
  assumptions:['Single material with uniform band edges and uniform intrinsic density at the supplied temperature; nondegenerate Einstein D=mu*kT/q.',
   'Self-consistent mobile and single-species trap charge; finite supplied Robin reservoir exchange at both contacts; no hidden barrier/material constants.',
   'Stationary trap occupancy or backward-Euler trap storage uses explicit capture/emission rates. No instantaneous occupancy assumption is used during a BE step.',
   'Optional local II uses explicit edge coefficients, generalized field laws, or condition tables and actual absolute SG carrier currents. This is not a nonlocal energy-history model.',
   'Condition tables are evaluated at the current self-consistent edge field and temperature without extrapolation or clamping; supplied and II-effective coefficients are separately reported.',
   'Gummel convergence is checked using actual equations; iteration_limit/numerical_failure remains a failed solve. No density/potential clipping is applied.',
   'Boundary displacement includes endpoint half-control-volume charge, enabling terminal charge continuity with Robin particle currents.'],
 };
}
export function solveDd(input,options={}){
 const c=prepare(input,options),s=structuredClone(c.initial),history=[];
 s.trapOccupancy=occupancy(c,s.n,s.p);
 let e=evaluate(c,s);
 const record=iteration=>history.push({iteration,maxRelativeResidual:e.diagnostics.maxRelativeResidual,poisson:e.diagnostics.poissonRelativeResidual,electron:e.diagnostics.electronRelativeResidual,hole:e.diagnostics.holeRelativeResidual});
 record(0);
 if(e.diagnostics.maxRelativeResidual<=c.tolerance)return packageResult(c,s,e,0,history,'converged');
 for(let iteration=1;iteration<=c.maxIterations;iteration++){
  try{
   const f=occupancy(c,s.n,s.p),rho=charge(c,s.n,s.p,f),phi=electrostatic(c,rho);
   const mixedPhi=phi.map((v,i)=>s.potential[i]*(1-c.damping)+v*c.damping);
   mixedPhi[0]=c.contacts.left.potential;mixedPhi[c.N-1]=c.contacts.right.potential;
   const k=sg(c,mixedPhi),oldFlux=fluxes(c,s.n,s.p,k),ii=iiSource(c,oldFlux,k);
   const n=carrierSolve(c,'n',k,s.n,s.p,f,ii.node);
   const p=carrierSolve(c,'p',k,n,s.p,f,ii.node);
   const candidate={potential:mixedPhi,n:n.map((v,i)=>s.n[i]*(1-c.damping)+v*c.damping),p:p.map((v,i)=>s.p[i]*(1-c.damping)+v*c.damping),trapOccupancy:null};
   candidate.trapOccupancy=occupancy(c,candidate.n,candidate.p);const next=evaluate(c,candidate);
   s.potential=candidate.potential;s.n=candidate.n;s.p=candidate.p;s.trapOccupancy=candidate.trapOccupancy;e=next;record(iteration);
   if(!Number.isFinite(e.diagnostics.maxRelativeResidual))return packageResult(c,s,e,iteration,history,'numerical_failure','non-finite equation residual');
   if(e.diagnostics.maxRelativeResidual<=c.tolerance)return packageResult(c,s,e,iteration,history,'converged');
  }catch(error){return packageResult(c,s,e,iteration,history,'numerical_failure',error.message);}
 }
 return packageResult(c,s,e,c.maxIterations,history,'iteration_limit','actual nonlinear residual did not meet the requested tolerance');
}
export function runDd(input){return solveDd(input);}
