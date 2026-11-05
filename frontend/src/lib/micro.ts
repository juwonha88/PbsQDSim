const kb=8.617333262145e-5,hbar=6.582119569e-16,coulomb=1.4399645478
import {generationDistribution} from './generation.ts'
import type {GenerationPoint} from './generation.ts'
export function randomSource(seed:number){if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw new Error('uint32 seed required');let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
export function millerRate(delta:number,distanceNm:number,attempt:number,localizationNm:number,temperature:number){return attempt*Math.exp(-2*distanceNm/localizationNm-Math.max(0,delta)/(kb*temperature))}
export function marcusRate(delta:number,coupling:number,reorganization:number,temperature:number){const kt=kb*temperature;return 2*Math.PI/hbar*coupling**2/Math.sqrt(4*Math.PI*reorganization*kt)*Math.exp(-((delta+reorganization)**2)/(4*reorganization*kt))}
type Material=0|1|2
export type Site={x:number;y:number;z:number;material:Material;electron:number;hole:number;trap:boolean}
export type Bond={from:number;to:number;couplingEv:number;reorganizationEv:number}
export type KmcInput={width:number;spacing:number;ny:number;nz:number;fractions:number[];electron:number[];hole:number[];disorder:number;temperature:number;epsilon:number;voltage:number;attempt:number;localization:number;trapFraction:number;trapDepth:number;recombinationRate:number;initialPairs:number;generationRate:number;endNs:number;maxEvents:number;seed:number;contacts:boolean;barrierLeft:number;barrierRight:number;coulomb:boolean;rate:'miller'|'marcus';coupling:number;reorganization:number;customSites?:Site[];bonds?:Bond[];potential?:{x:number;potential:number}[];generationProfile?:GenerationPoint[]}
export const defaultKmc:KmcInput={width:800,spacing:8,ny:2,nz:2,fractions:[.2,.4,.4],electron:[.2,.5,.1],hole:[.25,.1,.5],disorder:.04,temperature:300,epsilon:10,voltage:1,attempt:1e12,localization:3,trapFraction:.02,trapDepth:.15,recombinationRate:1e8,initialPairs:1,generationRate:0,endNs:5000,maxEvents:100000,seed:2026,contacts:false,barrierLeft:.2,barrierRight:.2,coulomb:true,rate:'miller',coupling:.01,reorganization:.2}
export function generateSites(p:KmcInput,rng=randomSource(p.seed)){
 const normal=()=>Math.sqrt(-2*Math.log(Math.max(1e-15,rng())))*Math.cos(2*Math.PI*rng()),nx=Math.ceil(p.width/p.spacing)+1,sites:Site[]=[],adjacency:number[][]=[]
 for(let x=0;x<nx;x++)for(let y=0;y<p.ny;y++)for(let z=0;z<p.nz;z++){
  const u=rng(),material:Material=u<p.fractions[0]?0:u<p.fractions[0]+p.fractions[1]?1:2
  sites.push({x:x/(nx-1)*p.width,y:y*p.spacing,z:z*p.spacing,material,electron:p.electron[material]+p.disorder*normal(),hole:p.hole[material]+p.disorder*normal(),trap:rng()<p.trapFraction});adjacency.push([])
 }
 const index=(x:number,y:number,z:number)=>(x*p.ny+y)*p.nz+z
 for(let x=0;x<nx;x++)for(let y=0;y<p.ny;y++)for(let z=0;z<p.nz;z++){const i=index(x,y,z);for(const [a,b,c] of [[x-1,y,z],[x+1,y,z],[x,y-1,z],[x,y+1,z],[x,y,z-1],[x,y,z+1]])if(a>=0&&a<nx&&b>=0&&b<p.ny&&c>=0&&c<p.nz)adjacency[i].push(index(a,b,c))}
 return{sites,adjacency}
}
export function runKmc(p:KmcInput){
 if(!['miller','marcus'].includes(p.rate)||typeof p.contacts!=='boolean'||typeof p.coulomb!=='boolean')throw new Error('Invalid KMC model selection')
 for(const [k,v] of Object.entries(p))if(typeof v==='number'&&!Number.isFinite(v))throw new Error(`Invalid ${k}`)
 if(p.width<=0||p.spacing<=0||p.temperature<50||p.epsilon<=0||p.attempt<=0||p.localization<=0||p.endNs<=0||p.disorder<0||p.trapFraction<0||p.trapFraction>1||p.trapDepth<0||p.recombinationRate<0||p.generationRate<0||p.barrierLeft<0||p.barrierRight<0||p.coupling<0||p.reorganization<=0)throw new Error('Invalid kinetic parameters')
 if(!Number.isInteger(p.ny)||!Number.isInteger(p.nz)||p.ny<1||p.nz<1||p.ny>8||p.nz>8||!Number.isInteger(p.initialPairs)||p.initialPairs<0||p.initialPairs>100||!Number.isInteger(p.maxEvents)||p.maxEvents<1||p.maxEvents>1000000)throw new Error('KMC size/event limits exceeded')
 if([p.fractions,p.electron,p.hole].some(a=>a.length!==3||a.some(v=>!Number.isFinite(v)))||p.fractions.some(v=>v<0)||Math.abs(p.fractions.reduce((a,b)=>a+b,0)-1)>1e-8)throw new Error('Three material fractions summing to one and three energy values required')
 if(!p.customSites&&(Math.ceil(p.width/p.spacing)+1)*p.ny*p.nz>3000)throw new Error('Generated lattice exceeds 3000 sites');const rng=randomSource(p.seed),generated=p.customSites?{sites:p.customSites,adjacency:p.customSites.map(()=>[] as number[])}:generateSites(p,rng),sites=generated.sites
 if(new Set(sites.map(s=>`${s.x},${s.y},${s.z}`)).size!==sites.length)throw new Error('Duplicate microscopic site');if(sites.length<2||sites.length>3000)throw new Error('KMC requires 2–3000 sites')
 if(sites.some(s=>![s.x,s.y,s.z,s.electron,s.hole].every(Number.isFinite)||s.x<0||s.x>p.width||![0,1,2].includes(s.material)||typeof s.trap!=='boolean'))throw new Error('Invalid custom site')
 const adjacency=p.customSites?sites.map(()=>[] as number[]):generated.adjacency
 const bonds=new Map<string,Bond>()
 for(const b of p.bonds??[]){if(!Number.isInteger(b.from)||!Number.isInteger(b.to)||!sites[b.from]||!sites[b.to]||b.from===b.to||!Number.isFinite(b.couplingEv)||b.couplingEv<0||!Number.isFinite(b.reorganizationEv)||b.reorganizationEv<=0)throw new Error('Invalid microscopic bond');bonds.set(`${b.from},${b.to}`,b);bonds.set(`${b.to},${b.from}`,b);if(!adjacency[b.from].includes(b.to))adjacency[b.from].push(b.to);if(!adjacency[b.to].includes(b.from))adjacency[b.to].push(b.from)}
 if(p.customSites&&!p.bonds?.length)throw new Error('Custom sites require explicit bonds')
 const potential=p.potential
 if(potential&&(potential.length<2||potential[0].x!==0||Math.abs(potential.at(-1)!.x-p.width)>1e-6||potential.some((v,i)=>!Number.isFinite(v.x)||!Number.isFinite(v.potential)||(i>0&&v.x<=potential[i-1].x))))throw new Error('Potential must span 0..W with increasing coordinates')
 const phi=(x:number)=>{if(!potential)return p.voltage*x/p.width;let i=0;while(i<potential.length-2&&potential[i+1].x<x)i++;const a=potential[i],b=potential[i+1];return a.potential+(b.potential-a.potential)*(x-a.x)/(b.x-a.x)}
 const occ=Array(sites.length).fill(0) as number[],ids=Array(sites.length).fill(-1),paths:{from:number;to:number;carrier:number;charge:number;timeNs:number}[]=[]
 const counts={pairs:0,blockedPairs:0,injectedE:0,injectedH:0,extractedE:0,extractedH:0,recombined:0,hops:0},matrixE=Array.from({length:3},()=>Array(3).fill(0)),matrixH=Array.from({length:3},()=>Array(3).fill(0))
 const source=p.generationProfile?generationDistribution(p.width,p.generationProfile):null
 let nextId=0,induced=0,time=0,eventCount=0
 const newPair=()=>{const candidates=sites.map((s,i)=>s.material===0&&!occ[i]&&adjacency[i].some(j=>!occ[j])?i:-1).filter(i=>i>=0);if(!candidates.length){counts.blockedPairs++;return}const weights=candidates.map(i=>source?source.weightAt(sites[i].x):1),total=weights.reduce((a,b)=>a+b,0);if(total<=0){counts.blockedPairs++;return}let target=rng()*total,k=0;for(;k<weights.length-1;k++){target-=weights[k];if(target<0)break}const i=candidates[k],next=adjacency[i].filter(j=>!occ[j]),j=next[Math.floor(rng()*next.length)];occ[i]=-1;occ[j]=1;ids[i]=nextId++;ids[j]=nextId++;induced+=(sites[i].x-sites[j].x)/p.width;counts.pairs++}
 for(let i=0;i<p.initialPairs;i++)newPair()
 const distance=(i:number,j:number)=>Math.hypot(sites[i].x-sites[j].x,sites[i].y-sites[j].y,sites[i].z-sites[j].z)
 let active=occ.map((v,i)=>v?i:-1).filter(i=>i>=0);const boundary=sites.map((s,i)=>s.x<1e-8||Math.abs(s.x-p.width)<1e-8?i:-1).filter(i=>i>=0)
 const interaction=(i:number,charge:number,exclude:number)=>{if(!p.coulomb)return 0;let u=0;for(const j of active)if(j!==exclude&&j!==i&&occ[j])u+=coulomb*charge*occ[j]/(p.epsilon*Math.max(.1,distance(i,j)));return u}
 const siteEnergy=(i:number,charge:number)=>{const s=sites[i];return(charge<0?s.electron-(s.trap?p.trapDepth:0):s.hole)+charge*phi(s.x)}
 type Event={rate:number;kind:'hop'|'recombine'|'inject'|'extract'|'photo';i:number;j:number;charge:number}
 const end=p.endNs*1e-9,history:{timeNs:number;currentCharge:number;electrons:number;holes:number;trapped:number}[]=[]
 const snapshot=()=>history.push({timeNs:time*1e9,currentCharge:induced,electrons:occ.filter(v=>v<0).length,holes:occ.filter(v=>v>0).length,trapped:occ.filter((v,i)=>v<0&&sites[i].trap).length})
 snapshot();let nextSample=end/200
 for(;eventCount<p.maxEvents&&time<end;eventCount++){
  const events:Event[]=[];const push=(e:Event)=>{if(Number.isFinite(e.rate)&&e.rate>0)events.push(e)}
  active=occ.map((v,i)=>v?i:-1).filter(i=>i>=0);const candidates=p.contacts?[...new Set([...active,...boundary])]:active
  for(const i of candidates){
   const charge=occ[i]
   if(charge)for(const j of adjacency[i]){
    if(occ[j]===-charge){if(i<j)push({kind:'recombine',rate:p.recombinationRate,i,j,charge});continue}
    if(occ[j])continue
    const delta=siteEnergy(j,charge)-siteEnergy(i,charge)+interaction(j,charge,i)-interaction(i,charge,i),d=distance(i,j),bond=bonds.get(`${i},${j}`)
    const rate=bond?marcusRate(delta,bond.couplingEv,bond.reorganizationEv,p.temperature):p.rate==='marcus'?marcusRate(delta,p.coupling*Math.exp(-d/p.localization),p.reorganization,p.temperature):millerRate(delta,d,p.attempt,p.localization,p.temperature)
    push({kind:'hop',rate,i,j,charge})
   }
   if(!p.contacts&&charge&&boundary.includes(i))push({kind:'extract',rate:p.attempt,i,j:-1,charge})
   if(p.contacts&&(sites[i].x<1e-8||Math.abs(sites[i].x-p.width)<1e-8))for(const type of [-1,1]){
    const left=sites[i].x<1e-8,barrier=left?p.barrierLeft:p.barrierRight,delta=siteEnergy(i,type)-type*phi(left?0:p.width)+interaction(i,type,i),f=1/(1+Math.exp(Math.max(-700,Math.min(700,delta/(kb*p.temperature))))),attempt=p.attempt*Math.exp(-barrier/(kb*p.temperature))
    if(!charge)push({kind:'inject',rate:attempt*f,i,j:-1,charge:type})
    else if(charge===type)push({kind:'extract',rate:attempt*(1-f),i,j:-1,charge:type})
   }
  }
  if(p.generationRate>0)push({kind:'photo',rate:p.generationRate,i:-1,j:-1,charge:0})
  const total=events.reduce((a,e)=>a+e.rate,0);if(!total){time=end;break}
  const dt=-Math.log(Math.max(1e-15,1-rng()))/total
  if(time+dt>end){time=end;break}time+=dt
  let target=rng()*total,chosen=events.at(-1)!
  for(const e of events){target-=e.rate;if(target<=0){chosen=e;break}}
  const {i,j,charge,kind}=chosen
  if(kind==='photo')newPair()
  else if(kind==='hop'){occ[j]=charge;occ[i]=0;ids[j]=ids[i];ids[i]=-1;counts.hops++;induced-=charge*(sites[j].x-sites[i].x)/p.width;const matrix=charge<0?matrixE:matrixH;matrix[sites[i].material][sites[j].material]++;if(paths.length<4000)paths.push({from:i,to:j,carrier:ids[j],charge,timeNs:time*1e9})}
  else if(kind==='recombine'){induced-=charge*(sites[j].x-sites[i].x)/p.width;occ[i]=occ[j]=0;ids[i]=ids[j]=-1;counts.recombined++}
  else if(kind==='inject'){occ[i]=charge;ids[i]=nextId++;if(charge<0)counts.injectedE++;else counts.injectedH++}
  else{occ[i]=0;ids[i]=-1;if(charge<0)counts.extractedE++;else counts.extractedH++}
  if(time>=nextSample){snapshot();nextSample=time+end/200}
 }
 snapshot();const remainingE=occ.filter(v=>v<0).length,remainingH=occ.filter(v=>v>0).length
 const balanceE=counts.pairs+counts.injectedE-counts.extractedE-counts.recombined-remainingE,balanceH=counts.pairs+counts.injectedH-counts.extractedH-counts.recombined-remainingH
 return{sites,paths,history,counts,materialHopsE:matrixE,materialHopsH:matrixH,remainingE,remainingH,balanceE,balanceH,inducedChargeElectrons:induced,elapsedNs:time*1e9,events:eventCount,limited:time<end,materialCounts:[0,1,2].map(k=>sites.filter(s=>s.material===k).length),inputs:p,
  model:'Explicit QD/P3HT/N2200 lattice; Miller-Abrahams or Marcus hopping, site traps and thermal release, recombination and reversible finite-rate contacts; fixed external potential, optional pair Coulomb; no hot-carrier energy accumulation in thermal hopping.'}
}
