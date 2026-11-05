import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultContact,defaultTransient,solveContactSteady,runTransient,imageLowering,compareContactJv} from '../frontend/src/lib/transient.ts'
import {defaultKmc,runKmc,millerRate,marcusRate,generateSites} from '../frontend/src/lib/micro.ts'
import {defaultEnergy,runEnergyMc,phononRates,splitEnergy,ionizationRate} from '../frontend/src/lib/energyMc.ts'
import {defaultCrosslink,runCrosslink,morseEnergy,surfaceRadius,bridgeEnergy} from '../frontend/src/lib/crosslink.ts'
const close=(a,b,rel=1e-8)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1e-30,Math.abs(a),Math.abs(b)),`${a} != ${b}`)
const kb=8.617333262145e-5
const sites=[0,8].map(x=>({x,y:0,z:0,material:0,electron:.2,hole:.2,trap:false}))

test('finite Robin contacts preserve zero-bias dark equilibrium with unequal electrode barriers',()=>{
 for(const imageForce of [false,true]){const r=solveContactSteady({...defaultContact,voltage:0,generation:0,imageForce});assert.ok(r.converged);assert.ok(Math.abs(r.current)<1e-10);assert.ok(r.conservation<1e-4)}
 assert.equal(imageLowering(-1e7,1,1,10),0)
 assert.ok(imageLowering(-1e7,-1,1,10)>0)
 close(imageLowering(-1e7,-1,1,10),imageLowering(1e7,-1,-1,10))
})
test('implicit trap pulse conserves total free+trapped charge and refines in time/space',()=>{
 const a=runTransient({...defaultTransient,stepUs:2}),b=runTransient({...defaultTransient,stepUs:1}),c=runTransient({...defaultTransient,device:{...defaultContact,nodes:61},stepUs:1})
 for(const r of [a,b,c]){assert.ok(r.valid);assert.ok(r.currentConservationError<.02);assert.ok(r.chargeConservationError<1e-5);assert.ok(r.rows.every(v=>v.trap>=0&&v.trap<=1));assert.ok(r.rows.some(v=>v.timeUs===10));assert.ok(r.rows.some(v=>v.timeUs===40));assert.ok(r.rows.some(v=>v.generation===0));assert.ok(r.rows.some(v=>v.generation>0));assert.ok(r.windowGain>.8&&r.windowGain<1.1)}
 close(a.windowGain,b.windowGain,.001);close(b.windowGain,c.windowGain,.015)
 assert.ok(Math.abs(b.rows[0].trap-b.rows.find(r=>r.timeUs===40).trap)>1e-5)
})
test('no traps reports zero occupied traps; lower surface exchange changes injection current',()=>{
 const p={...defaultContact,nt:0},a=solveContactSteady({...p,generation:0}),b=solveContactSteady({...p,generation:0,surfaceN:1e-4,surfaceP:1e-4})
 assert.ok(a.converged&&b.converged);assert.ok(Math.abs(a.current-b.current)/Math.abs(a.current)>.1)
 const pulse=runTransient({...defaultTransient,device:p,stepUs:2});assert.ok(pulse.rows.every(r=>r.trap===0))
})
test('Miller-Abrahams and Marcus satisfy reciprocal thermal detailed balance',()=>{
 const d=.1,t=300,expected=Math.exp(-d/(kb*t))
 close(millerRate(d,8,1e12,3,t)/millerRate(-d,8,1e12,3,t),expected)
 close(marcusRate(d,.01,.2,t)/marcusRate(-d,.01,.2,t),expected)
})
test('charged traps and finite hole contacts allow PM gain without enabling impact ionization',()=>{
 const p={...defaultContact,nt:1e13,generation:1e15,trapFrom:0,trapTo:1,cn:1e-7,cp:1e-12,barrierLeft:.6,barrierRight:.6,mup:.1,ii:false,tolerance:1e-9}
 const gain=(nt,nodes)=>{const a=solveContactSteady({...p,nt,nodes,generation:0}),b=solveContactSteady({...p,nt,nodes});assert.ok(a.converged&&b.converged);return-(b.current-a.current)/(1.602176634e-19*p.generation*1e6*p.width*1e-9)}
 const trap= gain(1e13,31),refined=gain(1e13,61),free=gain(0,31)
 assert.ok(trap>10);assert.ok(free<1.1);close(trap,refined,.01)
})
test('three-material KMC retains exact carrier balance, paths, and deterministic seed',()=>{
 const p={...defaultKmc,width:80,endNs:1000,initialPairs:2},r=runKmc(p)
 assert.equal(r.balanceE,0);assert.equal(r.balanceH,0);assert.equal(r.materialCounts.reduce((a,b)=>a+b),r.sites.length);assert.ok(r.materialCounts.every(v=>v>0));assert.ok(r.paths.length>0);assert.deepEqual(runKmc(p),r)
 assert.deepEqual(r.sites,generateSites(p).sites)
 for(const path of r.paths){assert.ok(r.sites[path.from]&&r.sites[path.to]);assert.ok([-1,1].includes(path.charge))}
 assert.equal(r.materialHopsE.flat().reduce((a,b)=>a+b)+r.materialHopsH.flat().reduce((a,b)=>a+b),r.counts.hops)
})
test('custom bonds and reversible contacts support injection without losing carriers',()=>{
 const r=runKmc({...defaultKmc,width:8,customSites:sites,bonds:[{from:0,to:1,couplingEv:.005,reorganizationEv:.2}],contacts:true,barrierLeft:.01,barrierRight:.01,initialPairs:0,endNs:5,maxEvents:10000,coulomb:false})
 assert.equal(r.balanceE,0);assert.equal(r.balanceH,0);assert.ok(r.counts.injectedE+r.counts.injectedH>0)
 assert.throws(()=>runKmc({...defaultKmc,width:8,customSites:sites}),/explicit bonds/)
 assert.throws(()=>runKmc({...defaultKmc,width:100000,spacing:1}),/3000/)
})
test('optical phonon kernel obeys DOS-weighted detailed balance and its null-collision bounds',()=>{
 const E=.12,w=.03,T=300,nu=1e12,a=phononRates(E,w,T,nu),b=phononRates(E+w,w,T,nu)
 close(a.absorption/b.emission,Math.sqrt((E+w)/E)*Math.exp(-w/(kb*T)))
 assert.equal(phononRates(.01,w,T,nu).emission,0)
 for(const energy of [0,.01,.1,1,100]){const r=phononRates(energy,w,T,nu),n=1/Math.expm1(w/(kb*T));assert.ok(r.emission<=nu*(n+1));assert.ok(r.absorption<=nu*n)}
})
test('ballistic transport and piecewise-field crossing preserve work-energy exactly',()=>{
 for(const field of [undefined,[{x:0,field:-5e5},{x:200,field:-1.5e6},{x:800,field:-1.5e6}]]){
  const r=runEnergyMc({...defaultEnergy,trials:20,phononRate:0,elasticRate:0,ionizationN:0,ionizationP:0,field})
  assert.ok(r.valid);close(r.mean,1);assert.ok(r.energyBalanceRelative<1e-12);close(r.budgetEv.fieldWork,20)
 }
})
test('impact branching spends the pair gap and phonons conserve the full energy budget',()=>{
 const r=runEnergyMc({...defaultEnergy,voltage:5,trials:30,phononRate:0,elasticRate:0,ionizationN:3e13,ionizationP:0})
 assert.ok(r.valid);assert.ok(r.counts.ionized>0);assert.ok(r.mean>1);assert.ok(r.energyBalanceRelative<1e-12);close(r.budgetEv.pairGap,r.counts.ionized*defaultEnergy.gap)
 const s=runEnergyMc({...defaultEnergy,trials:30});assert.ok(s.counts.emitted>0&&s.counts.absorbed>0);assert.ok(s.energyBalanceRelative<1e-12)
 assert.equal(ionizationRate(.5,1.2,1e15,2),0);close(splitEnergy(2,.8,.2,.7).reduce((a,b)=>a+b),1.2)
 assert.throws(()=>splitEnergy(.2,.8,.1,.4))
})
test('energy MC censors unfinished trials instead of reporting biased gain',()=>{
 const r=runEnergyMc({...defaultEnergy,maxEvents:1,trials:20});assert.equal(r.valid,false);assert.equal(r.mean,null);assert.equal(r.excessNoise,null);assert.ok(r.censored>0)
})
test('Morse minimum and cuboctahedral geometry have known analytic limits',()=>{
 const p=defaultCrosslink;close(morseEnergy(p.bondLength,p.depth,p.morseA,p.bondLength),-p.depth)
 assert.ok(morseEnergy(p.bondLength+.1,p.depth,p.morseA,p.bondLength)>-p.depth)
 close(surfaceRadius([1,1,0],7,'cuboctahedron'),3.5);close(surfaceRadius([1,0,0],7,'cuboctahedron'),7/(2*Math.SQRT2))
 close(bridgeEnergy(2,p).energy,-2*p.depth)
})
test('OLA cannot bridge; closed FPA-S cannot bind without UV; EDT and UV-open FPA-S form explicit bonds',()=>{
 const ola=runCrosslink(sites,{...defaultCrosslink,kind:'OLA'}),closed=runCrosslink(sites,{...defaultCrosslink,uvWcm2:0,initialOpen:0})
 assert.equal(ola.bridges.length,0);assert.equal(closed.boundLigands,0);assert.equal(closed.openFraction,0)
 for(const kind of ['EDT','FPA-S']){const p={...defaultCrosslink,kind},r=runCrosslink(sites,p);assert.ok(r.bridges.length>0);assert.ok(r.capacity.every(v=>v>=0&&v<=p.slots));assert.equal(r.capacity.reduce((a,b)=>a+b),r.boundLigands+r.bridges.length);assert.ok(r.boundLigands<=r.ligandCount);assert.ok(r.bonds.every(b=>sites[b.from]&&sites[b.to]));assert.deepEqual(runCrosslink(sites,p),r)}
})
test('PM versus II fitting keeps holdout observations out of estimation',()=>{
 const p={...defaultContact,nodes:11,nt:3e12},rows=[.5,.8,1,1.2].map((v,i)=>({v,dark:solveContactSteady({...p,voltage:v,generation:0}).current/1e4,light:solveContactSteady({...p,voltage:v}).current/1e4,holdout:i===3?1:0}))
 const args=[p,1e-9,[1e11,1e14],[1e4,1e7]],a=compareContactJv(rows,...args),b=compareContactJv(rows.map(r=>r.holdout?{...r,light:r.light*10}:r),...args)
 assert.ok(a.withoutII.valid&&a.withII.valid);assert.equal(a.withoutII.value,b.withoutII.value);assert.equal(a.withII.value,b.withII.value);assert.ok(b.withoutII.validationScore>a.withoutII.validationScore)
 close(a.withoutII.value,p.nt,.005)
})
