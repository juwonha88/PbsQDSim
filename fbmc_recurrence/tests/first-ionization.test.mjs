import test from 'node:test';import assert from 'node:assert/strict';
import {firstIonizationProfile,runFirstIonization,wilson} from '../core/first-ionization.mjs';
import {firstIonizationExamples} from '../web/fullband-presets.mjs';
import {fullbandFixtures} from './fixtures/fullband.mjs';
import {FullBandTable} from '../core/fullband-table.mjs';import {loadMaterial,firstFlight,rng} from '../core/fullband.mjs';
test('source Eq.3 denominator counts prior II, including backward II, but does not remove exits',()=>{
 const events=[.1,.3,.9].map(x=>({status:'ionization',x}));for(let i=0;i<7;i++)events.push({status:'exit',side:i%2?'left':'right'});
 const r=firstIonizationProfile(events,{widthM:1,bins:5,species:'electron'});
 assert.deepEqual(r.profile.map(p=>p.atRisk),[10,9,8,8,8]);assert.ok(Math.abs(r.profile[0].alphaMInverse-.5)<1e-12);assert.ok(Math.abs(r.profile[1].alphaMInverse-1/1.8)<1e-12);assert.ok(Math.abs(r.profile[4].alphaMInverse-.625)<1e-12);assert.equal(r.profile[0].alphaPerCm,.005);assert.equal(r.summary.probabilityMassResidual,0);
 const hole=firstIonizationProfile(events,{widthM:1,bins:5,species:'hole'});assert.deepEqual(hole.profile.map(p=>p.atRisk),[8,9,9,9,10]);assert.equal(hole.profile[4].alphaMInverse,.5);
 const cut=firstIonizationProfile([...events.slice(0,-1),{status:'censored'}],{widthM:1,bins:5,species:'electron'});assert.equal(cut.status,'censored_first_ionization');assert.ok(cut.profile.every(p=>p.alphaMInverse===null));assert.equal(cut.summary.firstIIProbability,null);
});
test('confidence intervals do not mistake zero observed events for proven zero probability',()=>{const [lo,hi]=wilson(0,16);assert.ok(lo>=0&&lo<1e-12);assert.ok(hi>.1);assert.deepEqual(wilson(0,0),[null,null]);});
test('same full-band first flight supplies actual exit probabilities; invalid source modes reject before transport',()=>{
 const p={...fullbandFixtures()[0].input,model:'first_ionization',injection:{kind:'electron'},probePositionM:5e-8,birthConvention:'isotropic_shell',positionBins:10};for(const k of ['kernelTraining','maxParticles','daughterDivisions'])delete p[k];
 const r=runFirstIonization(p);assert.equal(r.status,'computed_first_ionization_unvalidated');assert.equal(r.summary.escapeProbability,1);assert.equal(r.summary.firstIIProbability,0);assert.ok(r.profile.every(row=>row.alphaMInverse===0&&row.upper95MInverse>0));assert.equal(r.diagnostics.graphReproduced,false);
 assert.throws(()=>runFirstIonization({...p,birthConvention:'inward_flux'}),/injecting boundary/);assert.throws(()=>runFirstIonization({...p,probePositionM:2e-7}),/outside/);assert.throws(()=>runFirstIonization({...p,maxParticles:1}),/incompatible/);
 for(const e of firstIonizationExamples()){assert.equal(e.input.model,'first_ionization');assert.equal(e.input.ionizationCarriers,'electron');assert.equal(e.input.probePositionM,0);assert.ok(e.input.phonons);}
});
test('actual hot backward flight can ionize before its source position and is retained by the source Eq.3 estimator',()=>{
 const table=new FullBandTable(loadMaterial('gaas_n7')),random=rng(18),p={...fullbandFixtures()[0].input,impactIonization:true,firstIonizationOnly:true};let backward=null;
 for(let i=0;i<32&&!backward;i++){const state=table.sample('electron',6,random);if(table.locate(state.band,state.u).velocity[0]>=0)continue;const f=firstFlight(table,{...state,x:5e-8},p,random);if(f.status==='ionization'&&f.state.x<5e-8)backward=f;}
 assert.ok(backward);assert.equal(backward.children.length,0);const r=firstIonizationProfile([{status:'ionization',x:backward.state.x}],{widthM:p.widthM,bins:100,species:'electron'});assert.ok(r.profile.some(b=>b.xNm<50&&b.count===1));
 const cut=firstFlight(table,{...table.sample('electron',.01,random),x:5e-8},{...p,deadlineMs:0},random);assert.equal(cut.reason,'runtime_limit');assert.equal(cut.reward,0);
});
