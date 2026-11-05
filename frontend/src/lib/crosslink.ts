import { randomSource } from './micro.ts'
import type { Bond, Site } from './micro.ts'

const kb=8.617333262145e-5,hc=6.62607015e-34*299792458
export type CrosslinkInput={kind:'OLA'|'EDT'|'FPA-S';diameter:number;shape:'cuboctahedron'|'sphere';slots:number;ligandsPerQd:number;temperature:number;depth:number;morseA:number;bondLength:number;maxStretch:number;chainLength:number;chainStiffness:number;attempt:number;uvWcm2:number;uvNm:number;crossSection:number;quantumYield:number;initialOpen:number;seconds:number;maxEvents:number;seed:number;coupling:number;decay:number;reorganization:number;bareTrap:number;boundTrap:number}
export const defaultCrosslink:CrosslinkInput={kind:'FPA-S',diameter:7,shape:'cuboctahedron',slots:6,ligandsPerQd:2,temperature:300,depth:.2,morseA:8,bondLength:.25,maxStretch:.4,chainLength:2,chainStiffness:.2,attempt:.05,uvWcm2:.01,uvNm:365,crossSection:1e-18,quantumYield:1,initialOpen:0,seconds:60,maxEvents:50000,seed:2026,coupling:.002,decay:1,reorganization:.2,bareTrap:1e15,boundTrap:1e13}
export function morseEnergy(distance:number,depth:number,a:number,r0:number){return depth*((1-Math.exp(-a*(distance-r0)))**2-1)}
export function surfaceRadius(direction:number[],diameter:number,shape:string){const norm=Math.hypot(...direction),n=direction.map(v=>Math.abs(v/norm)),r=diameter/(2*Math.SQRT2);return shape==='sphere'?diameter/2:Math.min(r/Math.max(...n),2*r/n.reduce((a,b)=>a+b,0))}
export function bridgeEnergy(gap:number,p:CrosslinkInput){
 let best={energy:Infinity,bond:p.bondLength,chainExtension:0}
 for(let i=0;i<=100;i++){const r=p.bondLength+i/100*p.maxStretch,extension=Math.max(0,gap-2*r-p.chainLength),energy=2*morseEnergy(r,p.depth,p.morseA,p.bondLength)+.5*p.chainStiffness*extension**2;if(energy<best.energy)best={energy,bond:r,chainExtension:extension}}
 return best
}
export function runCrosslink(sites:Site[],p:CrosslinkInput){
 if(!['OLA','EDT','FPA-S'].includes(p.kind)||!['sphere','cuboctahedron'].includes(p.shape)||sites.some(s=>![s.x,s.y,s.z].every(Number.isFinite)))throw new Error('Invalid ligand model or positions')
 for(const [key,v] of Object.entries(p))if(typeof v==='number'&&!Number.isFinite(v))throw new Error(`Invalid ligand parameter ${key}`)
 if(p.diameter<=0||p.depth<=0||p.morseA<=0||p.bondLength<=0||p.maxStretch<0||p.chainLength<=0||p.chainStiffness<0||p.attempt<=0||p.temperature<50||p.uvWcm2<0||p.uvNm<=0||p.crossSection<0||p.quantumYield<0||p.quantumYield>1||p.initialOpen<0||p.initialOpen>1||p.seconds<=0||p.coupling<0||p.decay<0||p.reorganization<=0||p.bareTrap<0||p.boundTrap<0)throw new Error('Invalid classical ligand parameters')
 if(!Number.isInteger(p.slots)||p.slots<1||p.slots>24||!Number.isInteger(p.ligandsPerQd)||p.ligandsPerQd<1||p.ligandsPerQd>12||!Number.isInteger(p.maxEvents)||p.maxEvents<1||p.maxEvents>1000000)throw new Error('Invalid ligand size/event limits')
 const qds=sites.map((s,index)=>({...s,index})).filter(s=>s.material===0)
 if(qds.length<1||qds.length>600)throw new Error('Classical network requires 1–600 QD sites')
 const rng=randomSource(p.seed),capacity=qds.map(()=>0),valency=p.kind==='OLA'?1:2
 const ligands=Array.from({length:qds.length*p.ligandsPerQd},()=>({open:p.kind!=='FPA-S'||rng()<p.initialOpen,a:-1,b:-1,energy:0}))
 const candidates:{a:number;b:number;gap:number;energy:number;bond:number;chainExtension:number}[]=[]
 for(let a=0;a<qds.length;a++)for(let b=a+1;b<qds.length;b++){
  const v=[qds[b].x-qds[a].x,qds[b].y-qds[a].y,qds[b].z-qds[a].z],distance=Math.hypot(...v),gap=distance-2*surfaceRadius(v,p.diameter,p.shape)
  if(gap<0)throw new Error('Overlapping QDs: adjust diameter/site geometry')
  if(gap>2*(p.bondLength+p.maxStretch)+p.chainLength+1)continue
  const energy=bridgeEnergy(gap,p);if(energy.energy>=-p.depth)continue
  candidates.push({a,b,gap,...energy})
 }
 const photonFlux=p.uvWcm2*p.uvNm*1e-9/hc,photo=p.kind==='FPA-S'?p.quantumYield*p.crossSection*photonFlux:0
 const totalSlots=qds.length*p.slots,history:{time:number;coverage:number;bridges:number;openFraction:number;energy:number}[]=[]
 const snapshot=(time:number)=>history.push({time,coverage:capacity.reduce((a,b)=>a+b,0)/totalSlots,bridges:ligands.filter(l=>l.b>=0).length,openFraction:ligands.filter(l=>l.open).length/ligands.length,energy:ligands.reduce((sum,l)=>sum+l.energy,0)})
 snapshot(0);let time=0,event=0,nextSample=p.seconds/200
 type Event={kind:'photo'|'first'|'off'|'bridge'|'break';rate:number;ligand:number;target:number;candidate:number}
 for(;event<p.maxEvents&&time<p.seconds;event++){
  const closed=ligands.map((l,i)=>!l.open?i:-1).filter(i=>i>=0),free=ligands.map((l,i)=>l.open&&l.a<0?i:-1).filter(i=>i>=0),slots=capacity.reduce((sum,n)=>sum+p.slots-n,0),events:Event[]=[]
  if(closed.length&&photo>0)events.push({kind:'photo',rate:closed.length*photo,ligand:-1,target:-1,candidate:-1})
  if(free.length&&slots)events.push({kind:'first',rate:p.attempt*free.length*slots,ligand:-1,target:-1,candidate:-1})
  ligands.forEach((l,i)=>{
   if(l.a<0)return
   if(l.b<0){events.push({kind:'off',rate:p.attempt*Math.exp(-p.depth/(kb*p.temperature)),ligand:i,target:-1,candidate:-1})
    if(valency===2)for(let c=0;c<candidates.length;c++){const e=candidates[c],target=e.a===l.a?e.b:e.b===l.a?e.a:-1;if(target<0||capacity[target]>=p.slots)continue;const delta=e.energy-l.energy;events.push({kind:'bridge',rate:p.attempt*(p.slots-capacity[target])*Math.exp(-Math.max(0,delta)/(kb*p.temperature)),ligand:i,target,candidate:c})}
   }else{const delta=-p.depth-l.energy;events.push({kind:'break',rate:2*p.attempt*Math.exp(-Math.max(0,delta)/(kb*p.temperature)),ligand:i,target:-1,candidate:-1})}
  })
  const total=events.reduce((sum,e)=>sum+e.rate,0);if(!total){time=p.seconds;break}
  const dt=-Math.log(Math.max(1e-15,1-rng()))/total;if(time+dt>p.seconds){time=p.seconds;break}time+=dt
  let t=rng()*total,e=events.at(-1)!;for(const v of events){t-=v.rate;if(t<=0){e=v;break}}
  if(e.kind==='photo')ligands[closed[Math.floor(rng()*closed.length)]].open=true
  else if(e.kind==='first'){const i=free[Math.floor(rng()*free.length)];let choose=Math.floor(rng()*slots),target=0;for(;target<capacity.length-1;target++){choose-=p.slots-capacity[target];if(choose<0)break}ligands[i].a=target;ligands[i].energy=-p.depth;capacity[target]++}
  else{const l=ligands[e.ligand];if(e.kind==='off'){capacity[l.a]--;l.a=-1;l.energy=0}else if(e.kind==='bridge'){l.b=e.target;l.energy=candidates[e.candidate].energy;capacity[l.b]++}else{if(rng()<.5){capacity[l.a]--;l.a=l.b}else capacity[l.b]--;l.b=-1;l.energy=-p.depth}}
  if(time>=nextSample){snapshot(time);nextSample=time+p.seconds/200}
 }
 snapshot(time)
 const bridges=ligands.flatMap(l=>{if(l.b<0)return[];const a=qds[l.a],b=qds[l.b],v=[b.x-a.x,b.y-a.y,b.z-a.z],gap=Math.hypot(...v)-2*surfaceRadius(v,p.diameter,p.shape),mechanical=bridgeEnergy(gap,p);return[{from:a.index,to:b.index,gap,...mechanical,couplingEv:p.coupling*Math.exp(-p.decay*Math.max(0,gap-p.chainLength)),reorganizationEv:p.reorganization}]})
 const byPair=new Map<string,Bond>()
 for(const b of bridges){const key=`${Math.min(b.from,b.to)},${Math.max(b.from,b.to)}`,old=byPair.get(key);byPair.set(key,{from:b.from,to:b.to,couplingEv:Math.sqrt((old?.couplingEv??0)**2+b.couplingEv**2),reorganizationEv:b.reorganizationEv})}
 const coverage=capacity.reduce((a,b)=>a+b,0)/totalSlots
 return{history,bridges,bonds:[...byPair.values()],coverage,capacity,ligandCount:ligands.length,boundLigands:ligands.filter(l=>l.a>=0).length,openFraction:ligands.filter(l=>l.open).length/ligands.length,energyEv:ligands.reduce((sum,l)=>sum+l.energy,0),effectiveTrapDensity:p.bareTrap*(1-coverage)+p.boundTrap*coverage,events:event,elapsedSeconds:time,limited:time<p.seconds,photonFlux,photoRate:photo,inputs:p,
  model:'Non-DFT coarse-grained Morse adsorption + flexible-chain energy and kinetic mono/bifunctional linking; FPA-S photo-opening is a user-parameterized first-order process. Trap-density endpoints and electronic coupling are inputs, not predicted electronic structure. No chemical reaction pathway or radical/protonation claim.'}
}
