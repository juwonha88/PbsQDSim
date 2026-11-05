// Numerical model tests only: these synthetic rates are not material measurements.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runEnergy,interpolateRates,phononOccupation} from '../core/energy.mjs';
const Q=1.602176634e-19,M=9.1093837139e-31;
function close(a,b,tol=1e-9){assert.ok(Number.isFinite(a));assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} vs ${b}`)}
function table(rate={}){return[0,.1,1,10].map(energyEv=>({energyEv,elastic:0,emission:0,absorption:0,ionization:0,...rate}))}
function input(){return{model:'energy',width:1e-6,field:1e5,electron:{massKg:.1*M,initialEnergyEv:0,thresholdEv:1,injectionX:1e-6,initialDirection:'alongForce',rates:table()},hole:{massKg:.2*M,initialEnergyEv:0,thresholdEv:1,injectionX:0,initialDirection:'alongForce',rates:table()},phononEnergyEv:.03,temperatureK:300,phononMode:'tabulated',bandgapEv:.5,ionizationMode:'stopAtFirst',trials:8,seed:2026,maxTime:1e-9,maxStep:1e-14,maxEvents:100,maxSteps:10000,energyMaxEv:10,bins:100}}

test('rate interpolation is piecewise linear with no silent endpoint extrapolation',()=>{
 const rates=[{energyEv:0,elastic:2,emission:3,absorption:4,ionization:0},{energyEv:2,elastic:6,emission:7,absorption:8,ionization:10}];
 assert.deepEqual(interpolateRates(rates,1),{elastic:4,emission:5,absorption:6,ionization:5});
 assert.equal(interpolateRates(rates,-.1),null);assert.equal(interpolateRates(rates,2.1),null);
});
test('ballistic constant-field transit matches independent kinematics and energy work',()=>{
 const p=input(),result=runEnergy(p);
 for(const[name,mass,sign]of[['electron',p.electron.massKg,-1],['hole',p.hole.massKg,1]]){
  const r=result[name],time=Math.sqrt(2*p.width*mass/(Q*p.field));
  assert.equal(r.status,'ok');close(r.primaryTransit.mean/time,1,1e-10);close(r.driftVelocity/(sign*p.width/time),1,1e-10);
  close(r.energyBudget.fieldWorkEv,p.trials*p.field*p.width);close(r.energyBudget.escapedEv,p.trials*p.field*p.width);close(r.energyBudget.residualEv,0,1e-11);
  close(r.noIonizationExit.probability,1);assert.equal(r.firstIonization.observed,0);
  const integral=r.histogram.reduce((s,b)=>s+b.pdfPerEv*(p.energyMaxEv/p.bins),0);close(integral,1);
 }
});
test('field reversal with mirrored injection preserves ballistic statistics and flips signed drift',()=>{
 const direct=input(),mirrored=input();mirrored.field=-direct.field;mirrored.electron.injectionX=0;mirrored.hole.injectionX=direct.width;
 const a=runEnergy(direct),b=runEnergy(mirrored);for(const key of ['electron','hole']){close(a[key].primaryTransit.mean,b[key].primaryTransit.mean);close(a[key].driftVelocity,-b[key].driftVelocity);close(a[key].energyBudget.fieldWorkEv,b[key].energyBudget.fieldWorkEv)}
});
test('isotropic elastic scattering preserves kinetic energy and supplied seed reproduces all outputs',()=>{
 const p=input();p.field=0;p.width=1e-4;p.maxTime=5e-13;p.maxStep=1e-14;p.trials=12;
 for(const key of ['electron','hole']){p[key].injectionX=p.width/2;p[key].initialEnergyEv=.2;p[key].initialDirection='isotropic';p[key].rates=table({elastic:1e13})}
 const a=runEnergy(p),b=runEnergy(p);assert.deepEqual(a,b);assert.ok(a.electron.eventCounts.elastic>0);assert.equal(a.electron.status,'censored');assert.equal(a.electron.driftVelocity,null);close(a.electron.energyBudget.residualEv,0,1e-11);close(a.electron.energyBudget.storedEv,p.trials*.2,1e-10);
});
test('optical emission removes quanta without resetting all carrier energy',()=>{
 const p=input();p.field=0;p.width=1e-3;p.maxTime=2e-12;p.trials=20;
 for(const key of ['electron','hole']){p[key].injectionX=p.width/2;p[key].initialEnergyEv=.2;p[key].initialDirection='isotropic';p[key].rates=table({emission:1e14})}
 const r=runEnergy(p).electron;assert.ok(r.eventCounts.emission>0);close(r.energyBudget.phononEmittedEv,r.eventCounts.emission*p.phononEnergyEv);close(r.energyBudget.residualEv,0,1e-10);assert.ok(r.energyBudget.storedEv>0);assert.ok(r.energyBudget.storedEv<p.trials*p.phononEnergyEv);
});
test('Bose occupation and explicit rate scaling separate base rates from tabulated rates',()=>{
 close(phononOccupation(.03,0),0);assert.ok(phononOccupation(.03,600)>phononOccupation(.03,300));
 const p=input();p.phononMode='boseScaled';p.temperatureK=0;for(const key of ['electron','hole'])p[key].rates=table({absorption:1e13});const r=runEnergy(p);assert.equal(r.electron.eventCounts.absorption,0);assert.equal(r.phononOccupation,0);
});
test('II threshold gate forbids below-threshold events even if user rate table is positive',()=>{
 const p=input();for(const key of ['electron','hole'])p[key].rates=table({ionization:1e12});const r=runEnergy(p);assert.equal(r.electron.eventCounts.ionization,0);assert.equal(r.hole.eventCounts.ionization,0);assert.equal(r.electron.noIonizationExit.probability,1);
});
test('first-II statistics retain non-ionizing paths and conserve gap and residual kinetic energy',()=>{
 const p=input();p.field=0;p.width=1e-3;p.maxTime=1e-10;p.trials=100;p.maxSteps=10000;
 for(const key of ['electron','hole']){p[key].injectionX=p.width/2;p[key].initialEnergyEv=2;p[key].initialDirection='isotropic';p[key].rates=table({ionization:1e13})}
 const r=runEnergy(p).electron;assert.equal(r.status,'ok');assert.equal(r.firstIonization.observed,p.trials);close(r.firstIonization.probability,1);close(r.energyBudget.ionizationGapEv,p.trials*p.bandgapEv);close(r.energyBudget.stoppedEv,p.trials*(2-p.bandgapEv));close(r.energyBudget.residualEv,0,1e-9);assert.ok(r.firstIonization.path.mean>0);assert.ok(r.firstIonization.time.standardError>0);
});
test('source-based excess/3 cascade preserves energy and reports created pairs separately',()=>{
 const p=input();p.field=0;p.width=1e-3;p.maxTime=1e-9;p.maxStep=1e-12;p.trials=8;p.ionizationMode='equalSplitCascade';p.maxParticles=100;
 for(const key of ['electron','hole']){p[key].injectionX=p.width/2;p[key].initialEnergyEv=2;p[key].initialDirection='isotropic';p[key].rates=table({ionization:1e13})}
 const r=runEnergy(p).electron;assert.equal(r.eventCounts.ionization,p.trials);close(r.energyBudget.residualEv,0,1e-9);assert.ok(r.work.particles===p.trials*3);assert.equal(r.firstIonization.observed,p.trials);
});
test('rate table exit is explicit censoring and never becomes a zero-II success',()=>{
 const p=input();p.field=1e8;p.width=1e-5;p.electron.injectionX=p.width;p.hole.injectionX=0;p.energyMaxEv=.05;
 for(const key of ['electron','hole'])p[key].rates=[0,.1].map(energyEv=>({energyEv,elastic:0,emission:0,absorption:0,ionization:0}));
 const r=runEnergy(p).electron;assert.equal(r.status,'censored');assert.ok(r.statusCounts.rate_table_out_of_range>0||r.statusCounts.energy_histogram_out_of_range>0);assert.equal(r.firstIonization.probability,null);assert.equal(r.noIonizationExit.probability,null);assert.equal(r.meanPairCount.mean,null);close(r.energyBudget.residualEv,0,1e-10);
});
test('resource budgets and missing material values are rejected rather than filled with 1',()=>{
 const p=input();assert.throws(()=>runEnergy({...p,trials:2001}));assert.throws(()=>runEnergy({...p,maxSteps:100001}));assert.throws(()=>runEnergy({...p,electron:{...p.electron,massKg:undefined}}));assert.throws(()=>runEnergy({...p,electron:{...p.electron,rates:[{energyEv:0,elastic:0},{energyEv:10,elastic:0}]}}));assert.throws(()=>runEnergy({...p,field:0,electron:{...p.electron,initialEnergyEv:.1}}));
});

test('optical absorption adds quanta and the energy ledger retains censored stored energy',()=>{
 const p=input();p.field=0;p.width=1;p.maxTime=1e-13;p.maxStep=1e-15;p.trials=10;
 for(const key of ['electron','hole']){p[key].injectionX=.5;p[key].initialDirection='isotropic';p[key].rates=table({absorption:1e13})}
 const r=runEnergy(p).electron;assert.ok(r.eventCounts.absorption>0);close(r.energyBudget.phononAbsorbedEv,r.eventCounts.absorption*p.phononEnergyEv);close(r.energyBudget.storedEv,r.energyBudget.phononAbsorbedEv,1e-10);close(r.energyBudget.residualEv,0,1e-10);assert.equal(r.firstIonization.probability,null);
});

test('nonuniform field Verlet energy error falls when the integration step is halved',()=>{
 const p=input();p.trials=2;p.field=[{x:0,field:1e5},{x:p.width,field:2e5}];p.maxStep=2e-13;
 const coarse=runEnergy(p);p.maxStep=1e-13;const fine=runEnergy(p);
 for(const key of ['electron','hole']){assert.equal(coarse[key].status,'ok');assert.equal(fine[key].status,'ok');const a=Math.abs(coarse[key].energyBudget.residualEv),b=Math.abs(fine[key].energyBudget.residualEv);assert.ok(b<a*.7,`${key}: ${b} should improve on ${a}`);close(fine[key].energyBudget.fieldWorkEv,p.trials*.15,1e-10)}
});

test('cascade resource truncation withholds unconditional pair averages without losing energy',()=>{
 const p=input();p.field=0;p.width=1;p.trials=5;p.ionizationMode='equalSplitCascade';p.maxParticles=3;p.maxTime=1e-9;p.maxStep=1e-12;
 for(const key of ['electron','hole']){p[key].injectionX=.5;p[key].initialEnergyEv=5;p[key].initialDirection='isotropic';p[key].rates=table({ionization:1e13})}
 const r=runEnergy(p).electron;assert.equal(r.status,'censored');assert.equal(r.statusCounts.particle_limit,p.trials);assert.equal(r.meanPairCount.mean,null);close(r.energyBudget.residualEv,0,1e-10);assert.ok(r.energyBudget.storedEv>0);
});
