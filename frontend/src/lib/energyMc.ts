import { randomSource } from './micro.ts'
import {generationDistribution} from './generation.ts'
import type {GenerationPoint} from './generation.ts'

const q=1.602176634e-19,m0=9.1093837139e-31,kb=8.617333262145e-5
type Particle={x:number;v:number[];electron:boolean;time:number}
export type EnergyInput={width:number;voltage:number;temperature:number;massN:number;massP:number;gap:number;thresholdN:number;thresholdP:number;phononEv:number;phononRate:number;elasticRate:number;ionizationN:number;ionizationP:number;ionizationPower:number;initialEv:number;injection:'electron'|'hole'|'pair';position:number;trials:number;seed:number;maxEvents:number;maxParticles:number;maxTimePs:number;field?:{x:number;field:number}[];generationProfile?:GenerationPoint[]}
export const defaultEnergy:EnergyInput={width:800,voltage:1,temperature:300,massN:.1,massP:.2,gap:.8,thresholdN:1.2,thresholdP:1.5,phononEv:.03,phononRate:1e12,elasticRate:1e13,ionizationN:2e12,ionizationP:2e11,ionizationPower:2,initialEv:.04,injection:'electron',position:400,trials:300,seed:2026,maxEvents:1000000,maxParticles:20000,maxTimePs:1000}
function kinetic(v:number[],mass:number){return .5*mass*v.reduce((s,x)=>s+x*x,0)/q}
export function phononOccupation(energy:number,temperature:number){return 1/Math.expm1(energy/(kb*temperature))}
export function phononRates(energy:number,phonon:number,temperature:number,prefactor:number){const n=phononOccupation(phonon,temperature),initial=Math.sqrt(energy/phonon),down=Math.sqrt(Math.max(0,energy-phonon)/phonon),up=Math.sqrt((energy+phonon)/phonon);return{emission:prefactor*(n+1)*down/(1+initial+down),absorption:prefactor*n*up/(1+initial+up)}}
export function ionizationRate(energy:number,threshold:number,prefactor:number,power:number){return energy>threshold?prefactor*(1-threshold/energy)**power:0}
export function splitEnergy(energy:number,gap:number,a:number,b:number){if(energy<gap)throw new Error('Insufficient pair energy');const u=Math.min(a,b),v=Math.max(a,b),available=energy-gap;return[available*u,available*(v-u),available*(1-v)]}
export function runEnergyMc(p:EnergyInput){
 if(!['electron','hole','pair'].includes(p.injection))throw new Error('Invalid injection mode')
 for(const [key,v] of Object.entries(p))if(typeof v==='number'&&!Number.isFinite(v))throw new Error(`Nonfinite ${key}`)
 if(p.width<=0||p.temperature<50||p.massN<=0||p.massP<=0||p.gap<=0||p.thresholdN<p.gap||p.thresholdP<p.gap||p.phononEv<=0||p.phononRate<0||p.elasticRate<0||p.ionizationN<0||p.ionizationP<0||p.ionizationPower<0||p.initialEv<0||p.maxTimePs<=0||p.position<0||p.position>p.width)throw new Error('Invalid energy transport parameters; ionization thresholds must exceed the pair gap')
 if(!Number.isInteger(p.trials)||p.trials<1||p.trials>10000||!Number.isInteger(p.maxEvents)||p.maxEvents<1||p.maxEvents>5000000||!Number.isInteger(p.maxParticles)||p.maxParticles<1||p.maxParticles>100000)throw new Error('Invalid MC limits')
 const W=p.width*1e-9,rng=randomSource(p.seed),nph=phononOccupation(p.phononEv,p.temperature),emission=p.phononRate*(nph+1),absorption=p.phononRate*nph
 const rateMax=p.elasticRate+emission+absorption+Math.max(p.ionizationN,p.ionizationP)
 const field=p.field??[{x:0,field:-p.voltage/(p.width*1e-9)},{x:p.width,field:-p.voltage/(p.width*1e-9)}]
 if(field.length<2||field.some((v,i)=>!Number.isFinite(v.x)||!Number.isFinite(v.field)||(i>0&&v.x<=field[i-1].x))||Math.abs(field[0].x)>1e-6||Math.abs(field.at(-1)!.x-p.width)>1e-6)throw new Error('Signed field must span the device')
 // Left-held cell fields: entry i applies on [x_i,x_(i+1)); final field is a sentinel.
 const cells=field.slice(0,-1).map((v,i)=>({left:v.x*1e-9,right:field[i+1].x*1e-9,E:v.field}))
 const vector=(energy:number,mass:number,forward?:number)=>{const cos=forward===undefined?2*rng()-1:(forward>0?rng():-rng()),az=2*Math.PI*rng(),speed=Math.sqrt(2*q*energy/mass),sin=Math.sqrt(1-cos*cos);return[speed*cos,speed*sin*Math.cos(az),speed*sin*Math.sin(az)]}
 const counts={elastic:0,emitted:0,absorbed:0,ionized:0,null:0,eLeft:0,eRight:0,hLeft:0,hRight:0}
 const gains:number[]=[],energySamples:{trial:number;carrier:number;timePs:number;xNm:number;energyEv:number;electron:boolean}[]=[]
 const source=p.generationProfile?generationDistribution(p.width,p.generationProfile):null,initialPositions:number[]=[]
 let events=0,censored=0,totalWork=0,totalHeat=0,totalInitial=0,totalExit=0,totalGap=0,maxBalance=0
 for(let trial=0;trial<p.trials;trial++){
  const create=(electron:boolean,x:number,time:number,energy:number,forward?:number):Particle=>({x,time,electron,v:vector(energy,(electron?p.massN:p.massP)*m0,forward)})
  const position=p.injection==='pair'?(source?source.sample(rng()):p.position):p.injection==='electron'?0:p.width;initialPositions.push(position)
  const queue:Particle[]=p.injection==='pair'?[create(true,position*1e-9,0,p.initialEv),create(false,position*1e-9,0,p.initialEv)]:[create(p.injection==='electron',p.injection==='electron'?0:W,0,p.initialEv,p.injection==='electron'?1:-1)]
  let initial=queue.length*p.initialEv,work=0,heat=0,exit=0,gap=0,charge=0,cut=false
  for(let cursor=0;cursor<queue.length&&!cut;cursor++){
   const particle=queue[cursor],mass=(particle.electron?p.massN:p.massP)*m0,sign=particle.electron?-1:1
   let alive=true
   while(alive){
    if((particle.x<=0&&particle.v[0]<0)||(particle.x>=W&&particle.v[0]>0)){exit+=kinetic(particle.v,mass);if(particle.electron){if(particle.x<W/2)counts.eLeft++;else counts.eRight++}else{if(particle.x<W/2)counts.hLeft++;else counts.hRight++}break}
    if(events>=p.maxEvents||queue.length>p.maxParticles||particle.time>p.maxTimePs*1e-12){cut=true;break}
    let flight=rateMax>0?-Math.log(Math.max(1e-15,1-rng()))/rateMax:Infinity
    for(let segments=0;segments<10000&&flight>1e-24;segments++){
     if(particle.time>p.maxTimePs*1e-12){cut=true;break}
     const direction=particle.v[0]>=0?1:-1
     const probe=particle.x+direction*1e-19
     let cell=cells.find(c=>probe>=c.left&&probe<=c.right)??(probe<=0?cells[0]:cells.at(-1)!)
     const acceleration=sign*q*cell.E/mass
     const hit=(bound:number)=>{const dx=particle.x-bound,v=particle.v[0];if(Math.abs(acceleration)<1e-30)return Math.abs(v)>1e-30?(-dx/v>1e-24?-dx/v:Infinity):Infinity;const D=v*v-2*acceleration*dx;if(D<0)return Infinity;const root=Math.sqrt(D),a=(-v-root)/acceleration,b=(-v+root)/acceleration;return Math.min(a>1e-24?a:Infinity,b>1e-24?b:Infinity)}
     const tl=hit(cell.left),tr=hit(cell.right),cross=Math.min(tl,tr)
     let dt=Math.min(flight,cross,p.maxTimePs*1e-12-particle.time)
     if(!Number.isFinite(dt)){cut=true;break}
     if(dt<=1e-24){cut=true;break}
     const old=particle.x,newX=old+particle.v[0]*dt+.5*acceleration*dt*dt
     particle.v[0]+=acceleration*dt;particle.x=newX;particle.time+=dt
     work+=sign*cell.E*(newX-old);charge-=sign*(newX-old)/W
     if(Number.isFinite(flight))flight-=dt
     if(dt===cross){particle.x=tl<tr?cell.left:cell.right
      if(particle.x<=1e-19||particle.x>=W-1e-19){exit+=kinetic(particle.v,mass);if(particle.electron){if(particle.x<W/2)counts.eLeft++;else counts.eRight++}else{if(particle.x<W/2)counts.hLeft++;else counts.hRight++}alive=false;break}
     }
     if(particle.time>=p.maxTimePs*1e-12){cut=true;break}
     if(segments===9999)cut=true
    }
    if(cut||!alive)break
    const energy=kinetic(particle.v,mass),ii=ionizationRate(energy,particle.electron?p.thresholdN:p.thresholdP,particle.electron?p.ionizationN:p.ionizationP,p.ionizationPower),phonons=phononRates(energy,p.phononEv,p.temperature,p.phononRate),emit=phonons.emission,absorb=phonons.absorption
    let target=rng()*rateMax;events++
    if(energySamples.length<4000)energySamples.push({trial,carrier:cursor,timePs:particle.time*1e12,xNm:particle.x*1e9,energyEv:energy,electron:particle.electron})
    if(target<p.elasticRate){particle.v=vector(energy,mass);counts.elastic++}
    else if((target-=p.elasticRate)<emit){particle.v=vector(Math.max(0,energy-p.phononEv),mass);heat+=p.phononEv;counts.emitted++}
    else if((target-=emit)<absorb){particle.v=vector(energy+p.phononEv,mass);heat-=p.phononEv;counts.absorbed++}
    else if((target-=absorb)<ii){
     const split=splitEnergy(energy,p.gap,rng(),rng());particle.v=vector(split[0],mass);queue.push(create(particle.electron,particle.x,particle.time,split[1]),create(!particle.electron,particle.x,particle.time,split[2]));gap+=p.gap;counts.ionized++
    }else counts.null++
   }
  }
  if(cut){censored++;if(events>=p.maxEvents)break;continue}
  const balance=initial+work-heat-gap-exit;maxBalance=Math.max(maxBalance,Math.abs(balance)/Math.max(1,Math.abs(initial)+Math.abs(work)+Math.abs(heat)+gap+exit))
  gains.push(charge);totalWork+=work;totalHeat+=heat;totalInitial+=initial;totalExit+=exit;totalGap+=gap
 }
 const valid=censored===0&&gains.length===p.trials,mean=gains.length?gains.reduce((a,b)=>a+b,0)/gains.length:NaN,second=gains.length?gains.reduce((a,b)=>a+b*b,0)/gains.length:NaN
 return{valid,mean:valid?mean:null,excessNoise:valid&&mean!==0?second/mean**2:null,completed:gains.length,censored,notStarted:p.trials-gains.length-censored,events,counts,energySamples,initialPositions,energyBalanceRelative:maxBalance,budgetEv:{initial:totalInitial,fieldWork:totalWork,phononHeat:totalHeat,pairGap:totalGap,collectedKinetic:totalExit},inputs:p,
  model:'Effective parabolic-band event-driven null-collision MC: signed field work, elastic momentum scattering, optical-phonon emission/absorption, energy-conserving impact branching. User-defined effective rates; not a first-principles PbS band/scattering calculation.'}
}
