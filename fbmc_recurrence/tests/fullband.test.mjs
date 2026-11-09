import test from 'node:test';import assert from 'node:assert/strict';
import {FullBandTable,Q,HBAR,mat,scale,add,dot} from '../core/fullband-table.mjs';
import {loadMaterial,runFullBand,rng,daughters,scatteringChannels,firstFlight} from '../core/fullband.mjs';
import {fullbandFixtures as fullbandExamples} from './fixtures/fullband.mjs';
import {compute} from '../service.mjs';import {validateKernel} from '../core/kernel.mjs';
const material=loadMaterial('gaas_n7');
test('full-band velocity agrees with finite differences of the same periodic E(k)',()=>{
 const t=new FullBandTable(material),u=[.123,.074,-.197],at=t.locate(0,u),d=[.3,-.2,.1],h=1e-7;
 const derivative=(t.locate(0,add(u,scale(d,h))).energy-t.locate(0,add(u,scale(d,-h))).energy)/(2*h);
 assert.ok(Math.abs(derivative-HBAR/Q*dot(at.velocity,mat(t.B,d)))<1e-6);
 assert.ok(Math.abs(t.locate(0,add(u,[1,-2,3])).energy-at.energy)<1e-12);
 const broken=structuredClone(material);broken.bands[0].energiesEv[0]+=.1;assert.throws(()=>new FullBandTable(broken),/nonperiodic/);
});
test('DOS shell samples stay on the requested band energy; RKA children conserve energy and charge species',()=>{
 const t=new FullBandTable(material),random=rng(9);
 for(const species of ['electron','hole'])for(const E of [.01,.4,2,4]){const s=t.sample(species,E,random);assert.ok(Math.abs(t.locate(s.band,s.u).energy-E)<1e-10);}
 const parent={...t.sample('electron',4,random),x:5e-8},children=daughters(t,parent,4,random,4);
 assert.equal(children.length,3);assert.deepEqual(children.map(c=>c.species),['electron','electron','hole']);
 assert.ok(Math.abs(children.reduce((s,c)=>s+t.locate(c.band,c.u).energy,0)+material.bandgapEv-4)<1e-10);
});
test('all phonon channels are finite, conserve elastic shell energy, and have emission/absorption signs',()=>{
 const t=new FullBandTable(material),random=rng(3),state=t.sample('electron',.4,random),rates=scatteringChannels(t,state,.4,{phonons:true,impactIonization:true});
 assert.equal(rates.length,6);assert.ok(rates.every(c=>Number.isFinite(c.rate)&&c.rate>=0));assert.equal(rates.find(c=>c.kind==='acoustic').delta,0);assert.equal(rates.filter(c=>c.delta<0).length,2);assert.equal(rates.filter(c=>c.delta>0).length,2);
});
test('boundary injection uses explicit inward flux and carrier-selective II retains hole transport',()=>{
 const t=new FullBandTable(material),random=rng(18);for(const species of ['electron','hole'])for(let i=0;i<12;i++){const direction=species==='electron'?1:-1,s=t.sampleFlux(species,.01,random,direction);assert.ok(direction*t.locate(s.band,s.u).velocity[0]>0);}
 const hole=t.sample('hole',4,random);assert.equal(scatteringChannels(t,hole,4,{phonons:false,impactIonization:true,ionizationCarriers:'electron'}).length,0);assert.ok(scatteringChannels(t,hole,4,{phonons:false,impactIonization:true,ionizationCarriers:'both'})[0].rate>0);
 assert.throws(()=>runFullBand({...fullbandExamples()[0].input,injection:{kind:'electron'}}),/boundaryBirth/);
});
test('independent II-off direct full-band pair baseline collects one charge and obeys field work',()=>{
 const p=fullbandExamples()[0].input,a=runFullBand(p),b=runFullBand(p);
 assert.equal(a.status,'computed_fullband_unvalidated');assert.ok(Math.abs(a.direct.mean-1)<1e-12);assert.deepEqual(a.trials,b.trials);assert.ok(a.diagnostics.maxWorkResidualEv<1e-10);assert.equal(a.diagnostics.materialValidated,false);assert.equal(a.diagnostics.graphReproduced,false);
 const b9=runFullBand({...p,materialId:'gaas_n9'});assert.equal(b9.status,'computed_fullband_unvalidated');assert.ok(Math.abs(b9.direct.mean-1)<1e-12);
});
test('a high-energy carrier actually triggers II; a censored cascade never produces an average',()=>{
 const t=new FullBandTable(material),random=rng(15),p={...fullbandExamples()[0].input,impactIonization:true,maxTimeS:1e-10,maxStepS:1e-15},s={...t.sample('hole',6,random),x:5e-8};
 const f=firstFlight(t,s,p,random);assert.equal(f.status,'ionization');assert.equal(f.children.length,3);assert.equal(f.events.ionization,1);
 const limited=runFullBand({...fullbandExamples()[0].input,maxSteps:1});assert.equal(limited.status,'censored_fullband');assert.equal(limited.direct.mean,null);assert.ok(limited.diagnostics.failures.step_limit>0);
});
test('full-band cannot import masses or an unregistered material as a fallback',()=>{
 assert.throws(()=>runFullBand({...fullbandExamples()[0].input,materialId:'../GaN'}),/materialId/);
 assert.throws(()=>runFullBand({...fullbandExamples()[0].input,massKg:1}),/incompatible/);
 assert.throws(()=>runFullBand({...fullbandExamples()[0].input,initialEnergyEv:8}),/initialEnergyEv/);
 assert.throws(()=>runFullBand({...fullbandExamples()[0].input,injection:{kind:'pair',positionM:2e-7}}),/outside/);
});
test('full-band exports a probability-conserving phase kernel; projection discrepancy stays visible',()=>{
 const p={...fullbandExamples()[0].input,widthM:1e-8,injection:{kind:'pair',positionM:5e-9},kernelTraining:true,sourceMode:'vertex_projection',kernelSpacePoints:3,samplesPerState:1,maxKernelStates:32};
 const r=compute({operation:'fullband',input:p,options:{maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10}});
 validateKernel(r.kernelBundle);assert.equal(r.recurrence.status,'computed_kernel_unvalidated');assert.ok(r.recurrence.diagnostics.directRelativeDifference<1e-9);assert.equal(r.comparison.validated,false);assert.notEqual(r.comparison.directMCMean,r.comparison.recurrenceM);assert.equal(r.kernelBundle.diagnostics.sourceDistributionConverged,false);
 const b=compute({operation:'fullband',input:{...p,widthM:1e-7,injection:{kind:'pair',positionM:5e-8}},options:{maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10}});assert.equal(b.recurrence.status,'censored_kernel');assert.equal(b.recurrence.probe,null);
});
test('multiple source samples average the initial kernel measure without duplicating or losing carrier mass',()=>{
 const p={...fullbandExamples()[0].input,widthM:1e-8,injection:{kind:'pair',positionM:5e-9},kernelTraining:true,kernelSpacePoints:3,samplesPerState:1,sourceSamples:32,sourceMode:'vertex_projection',maxKernelStates:32};
 assert.throws(()=>compute({operation:'fullband',input:p,options:{maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10}}),/maxKernelStates/);
 const r=compute({operation:'fullband',input:{...p,maxKernelStates:256},options:{maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10}}),k=r.kernelBundle;validateKernel(k);
 assert.equal(k.diagnostics.sourceSamples,32);assert.equal(k.diagnostics.sourceDistributionConverged,false);assert.ok(k.initial.length<=k.states.length);assert.ok(Math.abs(k.initial.reduce((s,v)=>s+v.weight,0)-2)<1e-12);
 const table=new FullBandTable(material),energy=k.initial.reduce((sum,a)=>sum+a.weight*table.locate(k.states[a.to].band,k.states[a.to].u).energy,0);assert.ok(Math.abs(energy-.02)<1e-10);assert.equal(r.comparison.validated,false);
});
test('continuous source integration removes the manufactured monoenergetic source-projection bias without forcing M=1',()=>{
 for(const sourceSamples of [1,8,32]){const p={...fullbandExamples()[0].input,widthM:1e-8,injection:{kind:'pair',positionM:5e-9},kernelTraining:true,kernelSpacePoints:3,samplesPerState:1,sourceSamples,maxKernelStates:256},r=compute({operation:'fullband',input:p,options:{maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10}});assert.equal(r.recurrence.status,'computed_kernel_unvalidated');assert.ok(Math.abs(r.recurrence.probe.M-1)<1e-12);assert.equal(r.kernelBundle.diagnostics.sourceMode,'continuous_first_flight');assert.equal(r.kernelBundle.states.length,2);assert.ok(r.kernelBundle.states.every(s=>s.kind==='source_distribution'));assert.equal(r.comparison.validated,false);}
 // An explicitly isotropic boundary birth includes outward-going particles.
 // Its source row must retain immediate back escape, not force a unit value.
 const p={...fullbandExamples()[0].input,widthM:1e-8,injection:{kind:'electron'},boundaryBirth:'isotropic_shell',kernelTraining:true,kernelSpacePoints:3,samplesPerState:1,sourceSamples:32,maxKernelStates:256},r=compute({operation:'fullband',input:p,options:{maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10}});assert.ok(r.recurrence.probe);assert.ok(Math.abs(r.recurrence.probe.M-1)>.1);
});
