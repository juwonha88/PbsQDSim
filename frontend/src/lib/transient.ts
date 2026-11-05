import { bernoulli, simplex } from './device.ts'
import type { Coeff, JvRow } from './device.ts'
import { chynoweth } from './physics.ts'
import {generationDistribution} from './generation.ts'
import type {GenerationPoint} from './generation.ts'

const q=1.602176634e-19,eps0=8.8541878128e-12,kb=8.617333262145e-5
export type ContactTransport={
 width:number;nodes:number;voltage:number;temperature:number;epsilon:number
 mun:number;mup:number;pfN:number;pfP:number;nc:number;nv:number;gap:number
 nt:number;cn:number;cp:number;trapEnergy:number;trapFrom:number;trapTo:number;neutralTrap:number
 doping:number;recombination:number;generation:number
 barrierLeft:number;barrierRight:number;surfaceN:number;surfaceP:number;imageForce:boolean
 ii:boolean;coeff:Coeff;maxIterations:number;tolerance:number
 generationProfile?:GenerationPoint[]
 activationN?:number;activationP?:number;referenceTemperature?:number
}
export const defaultContact:ContactTransport={width:800,nodes:31,voltage:1,temperature:300,epsilon:10,
 mun:.01,mup:.001,pfN:0,pfP:0,nc:1e15,nv:1e15,gap:.8,
 nt:1e13,cn:1e-8,cp:1e-8,trapEnergy:0,trapFrom:0,trapTo:.2,neutralTrap:0,
 doping:0,recombination:0,generation:1e18,barrierLeft:.35,barrierRight:.45,
 surfaceN:100,surfaceP:100,imageForce:true,ii:false,coeff:{aa:3e6,ba:2e7,ab:3e5,bb:2e7},maxIterations:800,tolerance:1e-7,activationN:0,activationP:0,referenceTemperature:300}
export type Circuit={areaCm2:number;seriesOhm:number;capacitanceF:number;bandwidthHz:number}
export type TransientInput={device:ContactTransport;onUs:number;offUs:number;endUs:number;stepUs:number;circuit?:Circuit}
export const defaultTransient:TransientInput={device:defaultContact,onUs:10,offUs:40,endUs:100,stepUs:1}
type State={phi:number[];n:number[];p:number[];f:number[]}
type Edge={fn:number[];fp:number[];jn:number[];jp:number[];field:number[];imageN:number[];imageP:number[]}
function solveTri(lo:number[],di:number[],up:number[],b:number[]){const d=[...di],r=[...b];for(let i=1;i<d.length;i++){const m=lo[i]/d[i-1];d[i]-=m*up[i-1];r[i]-=m*r[i-1]}const x=Array(d.length).fill(0);x[x.length-1]=r[r.length-1]/d[d.length-1];for(let i=x.length-2;i>=0;i--)x[i]=(r[i]-up[i]*x[i+1])/d[i];if(x.some(v=>!Number.isFinite(v)))throw new Error('Transport linear solve failed');return x}
export function validateContact(p:ContactTransport){
 if(typeof p.ii!=='boolean'||typeof p.imageForce!=='boolean')throw new Error('Invalid transport switches')
 for(const [key,v] of Object.entries(p))if(typeof v==='number'&&!Number.isFinite(v))throw new Error(`Nonfinite ${key}`)
 for(const key of ['width','temperature','epsilon','mun','mup','nc','nv','gap','cn','cp','surfaceN','surfaceP','tolerance'] as const)if(p[key]<=0)throw new Error(`Positive ${key} required`)
 if(!Number.isInteger(p.nodes)||p.nodes<5||p.nodes>151||p.temperature<50||Math.abs(p.voltage)>100||p.width>10000||!Number.isInteger(p.maxIterations)||p.maxIterations<1||p.maxIterations>4000)throw new Error('Contact solver size/iteration limits exceeded')
 if(p.nt<0||p.generation<0||p.recombination<0||p.pfN<0||p.pfP<0||p.trapFrom<0||p.trapTo>1||p.trapFrom>p.trapTo||![0,1].includes(p.neutralTrap))throw new Error('Invalid trap/generation parameters')
 if(p.barrierLeft<0||p.barrierRight<0||p.barrierLeft>p.gap||p.barrierRight>p.gap)throw new Error('Electron barriers must be within the bandgap; hole barriers are Eg minus electron barriers')
 if(Object.values(p.coeff).some(v=>!Number.isFinite(v)||v<0))throw new Error('Invalid ionization coefficients')
}
function environment(p:ContactTransport){
 const N=p.nodes,W=p.width*1e-9,h=W/N,vt=kb*p.temperature,eps=eps0*p.epsilon,nc=p.nc*1e6,nv=p.nv*1e6,ni=Math.sqrt(nc*nv)*Math.exp(-p.gap/(2*vt)),cn=p.cn*1e-6,cp=p.cp*1e-6
 const n1=ni*Math.exp(p.trapEnergy/vt),p1=ni*Math.exp(-p.trapEnergy/vt)
 if(!Number.isFinite(n1)||!Number.isFinite(p1))throw new Error('Trap energy exceeds numeric range')
 const nt=Array.from({length:N},(_,i)=>{const f=(i+.5)/N;return f>=p.trapFrom&&f<=p.trapTo?p.nt*1e6:0})
 const right=p.barrierLeft-p.barrierRight+p.voltage
 const generationWeights=generationDistribution(p.width,p.generationProfile).cellWeights(N)
 return{N,W,h,vt,eps,ni,cn,cp,n1,p1,nt,right,nc,nv,generationWeights}
}
export function imageLowering(field:number,charge:-1|1,inward:-1|1,epsilon:number){return Math.sqrt(q*Math.max(0,charge*field*inward)/(4*Math.PI*eps0*epsilon))}
function context(p:ContactTransport,s:State){
 const e=environment(p),{N,h,vt}=e
 const field=Array.from({length:N+1},(_,i)=>i===0?-s.phi[0]/(h/2):i===N?-(e.right-s.phi[N-1])/(h/2):-(s.phi[i]-s.phi[i-1])/h)
 const mu=(electron:boolean,E:number)=>{const ea=(electron?p.activationN:p.activationP)??0,ref=p.referenceTemperature??300,z=(electron?p.pfN:p.pfP)*Math.sqrt(Math.abs(E))-ea/kb*(1/p.temperature-1/ref);if(Math.abs(z)>40||ref<50)throw new Error('Mobility thermal/field factor exceeds supported range');return(electron?p.mun:p.mup)*1e-4*Math.exp(z)}
 const contact=(electron:boolean,left:boolean)=>{
  const charge=electron?-1:1,edge=left?0:N,into=left?1:-1
  const lowering=p.imageForce?imageLowering(field[edge],charge,into,p.epsilon):0
  if(lowering/vt>40)throw new Error('Image-force contact rate exceeds supported range')
  // Lowering multiplies forward AND reverse exchange, preserving detailed balance.
  const surface=(electron?p.surfaceN:p.surfaceP)*Math.exp(lowering/vt)
  const barrier=left?p.barrierLeft:p.barrierRight
  const eq=(electron?e.nc:e.nv)*Math.exp(-(electron?barrier:p.gap-barrier)/vt)
  const delta=left?s.phi[0]/vt:(e.right-s.phi[N-1])/vt,z=charge*delta,k=mu(electron,field[edge])*vt/(h/2)
  const bp=bernoulli(z),bm=bernoulli(-z),den=surface+k*(left?bp:bm)
  const a=surface*k*(left?bm:bp)/den,b=surface*k*(left?bp:bm)/den
  return{a,b,eq,lowering,surface,barrier:electron?barrier:p.gap-barrier,k,z,bp,bm}
 }
 const face=(electron:boolean,i:number)=>{const charge=electron?-1:1,z=charge*(s.phi[i]-s.phi[i-1])/vt,k=mu(electron,field[i])*vt/h;return{a:k*bernoulli(z),b:k*bernoulli(-z)}}
 return{...e,field,contact,face}
}
function edges(p:ContactTransport,s:State):Edge{
 const c=context(p,s),{N}=c
 const flux=(electron:boolean)=>{const a=electron?s.n:s.p,L=c.contact(electron,true),R=c.contact(electron,false);return Array.from({length:N+1},(_,i)=>{if(i===0)return L.b*L.eq-L.a*a[0];if(i===N)return R.a*a[N-1]-R.b*R.eq;const f=c.face(electron,i);return f.a*a[i-1]-f.b*a[i]})}
 const fn=flux(true),fp=flux(false)
 return{fn,fp,jn:fn.map(v=>-q*v),jp:fp.map(v=>q*v),field:c.field,imageN:[c.contact(true,true).lowering,c.contact(true,false).lowering],imageP:[c.contact(false,true).lowering,c.contact(false,false).lowering]}
}
/** Inspect a saved solved state with the same kernels used by the solver; not a new solve. */
export function inspectContactState(p:ContactTransport,s:State,index:number){
 const c=context(p,s),ed=edges(p,s),i=Math.max(0,Math.min(c.N-1,index)),face=Math.min(i+1,c.N-1),a=face-1,b=face,psi=(s.phi[b]-s.phi[a])/c.vt
 const mu=(electron:boolean,E:number)=>(electron?p.mun:p.mup)*1e-4*Math.exp((electron?p.pfN:p.pfP)*Math.sqrt(Math.abs(E))-((electron?p.activationN:p.activationP)??0)/kb*(1/p.temperature-1/(p.referenceTemperature??300)))
 const n=s.n[i],holes=s.p[i],f=s.f[i],localE=(ed.field[i]+ed.field[i+1])/2,alpha=chynoweth(Math.abs(localE),p.coeff.aa,p.coeff.ba),beta=chynoweth(Math.abs(localE),p.coeff.ab,p.coeff.bb)
 const rn=c.nt[i]*c.cn*(n*(1-f)-c.n1*f),rp=c.nt[i]*c.cp*(holes*f-c.p1*(1-f)),rb=p.recombination*1e-6*(n*holes-c.ni**2),rho=q*(holes-n+p.doping*1e6+c.nt[i]*(p.neutralTrap-f)),gii=p.ii?(alpha*(Math.abs(ed.jn[i])+Math.abs(ed.jn[i+1]))/2+beta*(Math.abs(ed.jp[i])+Math.abs(ed.jp[i+1]))/2)/q:0
 return{index:i,face,a,b,xNm:(i+.5)*c.h*1e9,h:c.h,W:c.W,vt:c.vt,epsilon:c.eps,n,p:holes,f,nt:c.nt[i],ni:c.ni,n1:c.n1,p1:c.p1,cn:c.cn,cp:c.cp,localE,alpha,beta,rn,rp,rb,rho,gaussDivergence:c.eps*(ed.field[i+1]-ed.field[i])/c.h,ftSteady:(c.cn*n+c.cp*c.p1)/(c.cn*(n+c.n1)+c.cp*(holes+c.p1)),gii,generation:p.generation*1e6*c.generationWeights[i],generationWeight:c.generationWeights[i],phiA:s.phi[a],phiB:s.phi[b],psi,nA:s.n[a],nB:s.n[b],pA:s.p[a],pB:s.p[b],muN:mu(true,ed.field[face]),muP:mu(false,ed.field[face]),fieldFace:ed.field[face],fn:ed.fn[face],fp:ed.fp[face],jn:ed.jn[face],jp:ed.jp[face],meanAbsJn:(Math.abs(ed.jn[i])+Math.abs(ed.jn[i+1]))/2,meanAbsJp:(Math.abs(ed.jp[i])+Math.abs(ed.jp[i+1]))/2,
  contacts:[{side:'left',electron:c.contact(true,true),hole:c.contact(false,true),field:ed.field[0]},{side:'right',electron:c.contact(true,false),hole:c.contact(false,false),field:ed.field[c.N]}]}
}
function charge(p:ContactTransport,s:State){const e=environment(p);return q*e.h*s.n.reduce((sum,n,i)=>sum+s.p[i]-n+e.nt[i]*(p.neutralTrap-s.f[i])+p.doping*1e6,0)}
function step(p:ContactTransport,old:State,dt:number,generation:number,oldVoltage=p.voltage){
 const e=environment(p),{N,h,vt,nt,cn,cp,n1,p1}=e,inv=Number.isFinite(dt)?1/dt:0
 let s:State={phi:[...old.phi],n:[...old.n],p:[...old.p],f:[...old.f]},update=Infinity,iterations=0
 for(;iterations<p.maxIterations;iterations++){
  const previous=structuredClone(s),lo=Array(N).fill(-1),di=Array(N).fill(2),up=Array(N).fill(-1),rhs=Array(N).fill(0)
  lo[0]=0;up[N-1]=0;di[0]=di[N-1]=3
  for(let i=0;i<N;i++)rhs[i]=q/e.eps*h*h*(p.doping*1e6+s.p[i]-s.n[i]+nt[i]*(p.neutralTrap-s.f[i]))
  rhs[N-1]+=2*e.right
  const target=solveTri(lo,di,up,rhs)
  s.phi=s.phi.map((v,i)=>v+Math.max(-vt,Math.min(vt,.3*(target[i]-v))))
  const c=context(p,s),ed=edges(p,s)
  const gii=Array.from({length:N},(_,i)=>p.ii?(chynoweth(Math.abs((ed.field[i]+ed.field[i+1])/2),p.coeff.aa,p.coeff.ba)*(Math.abs(ed.jn[i])+Math.abs(ed.jn[i+1]))/2+chynoweth(Math.abs((ed.field[i]+ed.field[i+1])/2),p.coeff.ab,p.coeff.bb)*(Math.abs(ed.jp[i])+Math.abs(ed.jp[i+1]))/2)/q:0)
  for(let i=0;i<N;i++){const a=cn*s.n[i]+cp*p1,b=cn*n1+cp*s.p[i];s.f[i]=inv?(old.f[i]*inv+a)/(inv+a+b):a/(a+b)}
  for(const electron of [true,false]){
   lo.fill(0);di.fill(0);up.fill(0);rhs.fill(0)
   const L=c.contact(electron,true),R=c.contact(electron,false),density=electron?s.n:s.p
   for(let i=0;i<N;i++){
    di[i]=inv+nt[i]*(electron?cn*(1-s.f[i]):cp*s.f[i])+p.recombination*1e-6*(electron?s.p[i]:s.n[i])
    rhs[i]=inv*(electron?old.n[i]:old.p[i])+generation*1e6*e.generationWeights[i]+gii[i]+nt[i]*(electron?cn*n1*s.f[i]:cp*p1*(1-s.f[i]))+p.recombination*1e-6*e.ni**2
    if(i===0){di[i]+=L.a/h;rhs[i]+=L.b*L.eq/h}else{const f=c.face(electron,i);lo[i]=-f.a/h;di[i]+=f.b/h}
    if(i===N-1){di[i]+=R.a/h;rhs[i]+=R.b*R.eq/h}else{const f=c.face(electron,i+1);up[i]=-f.b/h;di[i]+=f.a/h}
   }
   const solved=solveTri(lo,di,up,rhs)
   if(solved.some(v=>v<=0||v>1e31))throw new Error('Invalid density or avalanche runaway')
   const next=density.map((v,i)=>.4*v+.6*solved[i]);if(electron)s.n=next;else s.p=next
  }
  update=Math.max(...s.phi.map((v,i)=>Math.abs(v-previous.phi[i])/vt),...s.n.map((v,i)=>Math.abs(Math.log(v/previous.n[i]))),...s.p.map((v,i)=>Math.abs(Math.log(v/previous.p[i]))),...s.f.map((v,i)=>Math.abs(v-previous.f[i])))
  if(update<p.tolerance)break
 }
 // Evaluate ft with the final densities; the same implicit rates enter charge diagnostics.
 for(let i=0;i<N;i++){const a=cn*s.n[i]+cp*p1,b=cn*n1+cp*s.p[i];s.f[i]=inv?(old.f[i]*inv+a)/(inv+a+b):a/(a+b)}
 const ed=edges(p,s),oldEd=edges({...p,voltage:oldVoltage},old),total=ed.jn.map((v,i)=>v+ed.jp[i]+(inv?e.eps*(ed.field[i]-oldEd.field[i])*inv:0))
 const mean=total.reduce((sum,v)=>sum+v,0)/total.length,scale=Math.max(Math.abs(mean),q*generation*1e6*e.W,q*e.ni*Math.max(p.mun,p.mup)*1e-4*vt/e.W,1e-15)
 const currentError=(Math.max(...total)-Math.min(...total))/scale
 const conductionL=ed.jn[0]+ed.jp[0],conductionR=ed.jn[N]+ed.jp[N]
 const conservation=Math.abs((inv?(charge(p,s)-charge(p,old))*inv:0)+conductionR-conductionL)/scale
 const residual=equationResiduals(p,old,s,dt,generation)
 return{state:s,edges:ed,total,current:mean,currentError,conservation,residual,iterations:iterations+1,update,converged:update<p.tolerance&&currentError<.02&&conservation<.02&&Math.max(residual.poisson,residual.electron,residual.hole,residual.trap)<1e-4}
}
function equationResiduals(p:ContactTransport,old:State,s:State,dt:number,generation:number){
 const e=environment(p),ed=edges(p,s),inv=Number.isFinite(dt)?1/dt:0
 let poisson=0,electron=0,hole=0,trap=0,electronAbsolute=0,holeAbsolute=0
 for(let i=0;i<e.N;i++){
  const rho=q*(s.p[i]-s.n[i]+p.doping*1e6+e.nt[i]*(p.neutralTrap-s.f[i]))
  const lhs=(i===0||i===e.N-1?3:2)*s.phi[i]-(i>0?s.phi[i-1]:0)-(i<e.N-1?s.phi[i+1]:0)-(i===e.N-1?2*e.right:0)-rho*e.h**2/e.eps
  poisson=Math.max(poisson,Math.abs(lhs)/e.vt)
  const G=generation*1e6*e.generationWeights[i],E=Math.abs((ed.field[i]+ed.field[i+1])/2),gii=p.ii?(chynoweth(E,p.coeff.aa,p.coeff.ba)*(Math.abs(ed.jn[i])+Math.abs(ed.jn[i+1]))/2+chynoweth(E,p.coeff.ab,p.coeff.bb)*(Math.abs(ed.jp[i])+Math.abs(ed.jp[i+1]))/2)/q:0
  const rn=e.nt[i]*e.cn*(s.n[i]*(1-s.f[i])-e.n1*s.f[i]),rp=e.nt[i]*e.cp*(s.p[i]*s.f[i]-e.p1*(1-s.f[i])),rb=p.recombination*1e-6*(s.n[i]*s.p[i]-e.ni**2)
  const a=(s.n[i]-old.n[i])*inv+(ed.fn[i+1]-ed.fn[i])/e.h-G-gii+rn+rb,b=(s.p[i]-old.p[i])*inv+(ed.fp[i+1]-ed.fp[i])/e.h-G-gii+rp+rb
  const sn=Math.max(s.n[i]*inv,s.n[i]*p.mun*1e-4*e.vt/e.h**2,G,gii,Math.abs(rn),Math.abs(rb),1e-30),sp=Math.max(s.p[i]*inv,s.p[i]*p.mup*1e-4*e.vt/e.h**2,G,gii,Math.abs(rp),Math.abs(rb),1e-30)
  electron=Math.max(electron,Math.abs(a)/sn);hole=Math.max(hole,Math.abs(b)/sp);electronAbsolute=Math.max(electronAbsolute,Math.abs(a));holeAbsolute=Math.max(holeAbsolute,Math.abs(b))
  const forward=e.cn*s.n[i]+e.cp*e.p1,back=e.cn*e.n1+e.cp*s.p[i],r=(s.f[i]-old.f[i])*inv-forward*(1-s.f[i])+back*s.f[i]
  if(e.nt[i]>0)trap=Math.max(trap,Math.abs(r)/Math.max(inv,forward+back,1e-30))
 }
 return{poisson,electron,hole,trap,electronAbsolute,holeAbsolute}
}
function voltageRoot<T extends {current:number}>(evaluate:(v:number)=>T,source:number,initial:number,c:Circuit,dt=Infinity,oldVoltage=initial){
 const inv=Number.isFinite(dt)?1/dt:0,area=c.areaCm2*1e-4
 if(c.seriesOhm===0){const result=evaluate(source);return{voltage:source,result,seriesA:-result.current*area+c.capacitanceF*(source-oldVoltage)*inv,residualV:0}}
 const f=(v:number)=>{const result=evaluate(v),seriesA=-result.current*area+c.capacitanceF*(v-oldVoltage)*inv;return{voltage:v,result,seriesA,residualV:v-source+c.seriesOhm*seriesA}}
 let a=f(initial),b=f(Math.max(-99.999,Math.min(99.999,initial+.001)))
 for(let i=0;i<24;i++){
  if(Math.abs(b.residualV)<1e-9*Math.max(1,Math.abs(source)))return b
  const derivative=(b.residualV-a.residualV)/(b.voltage-a.voltage)
  if(!Number.isFinite(derivative)||Math.abs(derivative)<1e-12)throw new Error('Circuit differential conductance is singular')
  const dv=Math.max(-2,Math.min(2,-b.residualV/derivative)),next=Math.max(-99.999,Math.min(99.999,b.voltage+dv));a=b;b=f(next)
 }
 throw new Error('Circuit KCL did not converge')
}
function initialState(p:ContactTransport):State{const e=environment(p);return{phi:Array.from({length:e.N},(_,i)=>e.right*(i+.5)/e.N),n:Array(e.N).fill(e.ni),p:Array(e.N).fill(e.ni),f:Array(e.N).fill(.5)}}
function profile(p:ContactTransport,s:State){const e=environment(p),ed=edges(p,s);return s.phi.map((v,i)=>({x:(i+.5)*e.h*1e9,potential:v,n:s.n[i]/1e6,p:s.p[i]/1e6,ft:s.f[i],nt:e.nt[i]/1e6,field:(ed.field[i]+ed.field[i+1])/2}))}
function meanTrap(p:ContactTransport,s:State){const nt=environment(p).nt,total=nt.reduce((a,b)=>a+b,0);return total?nt.reduce((sum,v,i)=>sum+v*s.f[i],0)/total:0}
export function solveContactSteady(p:ContactTransport){validateContact(p);const result=step(p,initialState(p),Infinity,p.generation);return{...result,profile:profile(p,result.state),inputs:p}}
export function runTransient(p:TransientInput){
 validateContact(p.device)
 if(![p.onUs,p.offUs,p.endUs,p.stepUs].every(Number.isFinite)||p.onUs<0||p.offUs<=p.onUs||p.endUs<=p.offUs||p.stepUs<=0||p.endUs/p.stepUs>1000)throw new Error('Ordered pulse times and at most 1000 output steps required')
 const device=p.device,c=p.circuit??{areaCm2:1,seriesOhm:0,capacitanceF:0,bandwidthHz:0}
 if(!Object.values(c).every(Number.isFinite)||c.areaCm2<=0||c.seriesOhm<0||c.capacitanceF<0||c.bandwidthHz<0)throw new Error('Invalid measurement circuit')
 const equilibrium=voltageRoot(v=>solveContactSteady({...device,voltage:v,generation:0}),device.voltage,device.voltage,c),base=equilibrium.result
 if(!base.converged)throw new Error(`Dark initialization did not converge (current error ${base.currentError})`)
 let state=base.state,time=0,integrated=0,photoPairs=0,worst=0,worstCharge=0,substeps=0,voltage=equilibrium.voltage,measuredA=equilibrium.seriesA,worstCircuit=0,worstResidual=0
 const rows=[{timeUs:0,generation:0,current:base.current/1e4,conduction:base.current/1e4,trap:meanTrap(device,state),voltage,seriesA:measuredA,measuredA}]
 const snapshots=[{timeUs:0,profile:base.profile}]
 const timeSteps:{timeUs:number;dtSeconds:number;generation:number;oldVoltage:number;voltage:number;node:number;xNm:number;n:number;p:number;oldF:number;f:number;cn:number;cp:number;n1:number;p1:number;deviceCurrentAm2:number;seriesA:number;oldMeasuredA:number;measuredA:number}[]=[]
 const times=Array.from({length:Math.ceil(p.endUs/p.stepUs)},(_,i)=>Math.min(p.endUs,(i+1)*p.stepUs))
 for(const targetUs of times){
  const target=targetUs*1e-6
  while(time<target-1e-18){
   const nextEdge=time<p.onUs*1e-6-1e-18?p.onUs*1e-6:time<p.offUs*1e-6-1e-18?p.offUs*1e-6:target
   let dt=Math.min(target-time,nextEdge-time),accepted:ReturnType<typeof step>|null=null,acceptedCircuit:ReturnType<typeof voltageRoot<ReturnType<typeof step>>>|null=null
   const G=time>=p.onUs*1e-6-1e-18&&time<p.offUs*1e-6-1e-18?device.generation:0
   for(let retry=0;retry<15;retry++){
    try{const solution=voltageRoot(v=>step({...device,voltage:v},state,dt,G,voltage),device.voltage,voltage,c,dt,voltage);if(solution.result.converged){accepted=solution.result;acceptedCircuit=solution;break}}catch{ /* Retry the coupled device/circuit step at a smaller dt. */ }
    dt/=2
   }
   if(!accepted)throw new Error('Transient nonlinear solve failed after timestep refinement')
   const circuit=acceptedCircuit!,terminal=-circuit.seriesA/c.areaCm2*1e4,oldVoltage=voltage,oldState=state,oldMeasuredA=measuredA,oldTime=time
   voltage=circuit.voltage;state=accepted.state;time+=dt;substeps++;if(substeps>10000)throw new Error('Adaptive timestep limit reached')
   const rate=c.bandwidthHz>0?2*Math.PI*c.bandwidthHz:Infinity;measuredA=Number.isFinite(rate)?(measuredA+dt*rate*circuit.seriesA)/(1+dt*rate):circuit.seriesA
   if(timeSteps.length<2||Math.abs(oldTime-p.onUs*1e-6)<1e-15||Math.abs(oldTime-p.offUs*1e-6)<1e-15||Math.abs(time-p.endUs*1e-6)<1e-15){const e=environment(device),node=Math.max(0,e.nt.findIndex(v=>v>0));timeSteps.push({timeUs:time*1e6,dtSeconds:dt,generation:G,oldVoltage,voltage,node,xNm:(node+.5)*e.h*1e9,n:state.n[node],p:state.p[node],oldF:oldState.f[node],f:state.f[node],cn:e.cn,cp:e.cp,n1:e.n1,p1:e.p1,deviceCurrentAm2:accepted.current,seriesA:circuit.seriesA,oldMeasuredA,measuredA})}
   integrated+=(terminal-base.current)*dt;photoPairs+=G*1e6*device.width*1e-9*dt
   worstCircuit=Math.max(worstCircuit,Math.abs(circuit.residualV));worstResidual=Math.max(worstResidual,...Object.entries(accepted.residual).filter(([k])=>!k.includes('Absolute')).map(([,v])=>v))
   worst=Math.max(worst,accepted.currentError);worstCharge=Math.max(worstCharge,accepted.conservation)
   if(time>=target-1e-18){const ed=accepted.edges;rows.push({timeUs:targetUs,generation:G,current:terminal/1e4,conduction:(ed.jn[0]+ed.jp[0])/1e4,trap:meanTrap(device,state),voltage,seriesA:circuit.seriesA,measuredA})}
  }
  if(snapshots.length<5&&targetUs>=snapshots.length*p.endUs/4)snapshots.push({timeUs:targetUs,profile:profile({...device,voltage},state)})
 }
 return{rows,snapshots,timeSteps,finalProfile:profile({...device,voltage},state),darkCurrent:base.current/1e4,windowGain:photoPairs>0?-integrated/(q*photoPairs):null,integratedPhotoChargeCcm2:integrated/1e4,currentConservationError:worst,chargeConservationError:worstCharge,equationResidual:worstResidual,circuitResidualV:worstCircuit,substeps,inputs:p,valid:true,
  model:'Implicit transient Poisson + electron/hole continuity + trap kinetics; finite thermionic Robin contacts with detailed-balance image-force exchange; fixed effective medium; gain is signed and finite-window.'}
}
export function compareContactJv(rows:JvRow[],base:ContactTransport,noise:number,ntRange:[number,number],aRange:[number,number]){
 validateContact(base)
 for(const r of rows)if(![r.v,r.dark,r.light].every(Number.isFinite)||(r.holdout!==undefined&&![0,1].includes(r.holdout))||[r.width,r.temperature,r.generation].some(v=>v!==undefined&&(!Number.isFinite(v)||v<=0)))throw new Error('Invalid JV row or holdout flag')
 if(rows.length<4||rows.filter(r=>!r.holdout).length<3||!Number.isFinite(noise)||noise<=0||base.generation<=0)throw new Error('Four JV rows, three training rows, known generation and positive error floor required')
 for(const range of [ntRange,aRange])if(range.some(v=>!Number.isFinite(v)||v<=0)||range[0]>=range[1])throw new Error('Positive ordered bounds required')
 const fit=(ii:boolean)=>{const range=ii?aRange:ntRange,evaluate=(value:number,list:JvRow[])=>list.map(r=>{const p={...base,ii,width:r.width??base.width,temperature:r.temperature??base.temperature,voltage:Math.abs(r.v),nt:ii?base.nt:value,coeff:{...base.coeff,aa:ii?value:base.coeff.aa}},dark=solveContactSteady({...p,generation:0}),light=solveContactSteady({...p,generation:r.generation??base.generation});if(!dark.converged||!light.converged)throw new Error('Contact PDD did not converge');return{...r,predDark:dark.current/1e4,predLight:light.current/1e4}})
  const score=(table:ReturnType<typeof evaluate>)=>table.reduce((sum,r)=>sum+((r.predDark-r.dark)/Math.max(Math.abs(r.dark),noise))**2+((r.predLight-r.light)/Math.max(Math.abs(r.light),noise))**2,0)
  const loss=(x:number[])=>{const v=Math.exp(x[0]);if(v<range[0]||v>range[1])return 1e90;try{return score(evaluate(v,rows.filter(r=>!r.holdout)))}catch{return 1e90}}
  let start=Math.log(range[0]),best=Infinity;for(let i=0;i<7;i++){const x=Math.log(range[0])+i/6*Math.log(range[1]/range[0]),f=loss([x]);if(f<best){start=x;best=f}}
  const result=simplex(loss,[start],100),value=Math.exp(result.x[0]);if(result.f>=1e80)return{model:ii?'II + contact/trap':'contact/trap PM',valid:false,value:null,trainScore:null,validationScore:null,table:[]}
  const table=evaluate(value,rows);return{model:ii?'II + contact/trap':'contact/trap PM',valid:true,value,trainScore:result.f,validationScore:table.some(r=>r.holdout)?score(table.filter(r=>r.holdout)):null,table}
 }
 return{withoutII:fit(false),withII:fit(true),inputs:base,rows,noise,ntRange,aRange,notes:'Both models retain finite contacts and charged traps. One parameter per model. Contacts and microphysics remain input assumptions, not inferred uniquely.'}
}
