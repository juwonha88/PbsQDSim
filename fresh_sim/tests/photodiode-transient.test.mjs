import test from 'node:test';import assert from 'node:assert/strict';
import {runPhotodiode} from '../core/photodiode.mjs';import {runTransient} from '../core/transient.mjs';import {prepareDdContacts} from '../core/semiconductor.mjs';
import {manufacturedDd,manufacturedOptics,manufacturedTransient} from './fixtures/semiconductor.mjs';
const close=(a,b,rel=1e-6,absolute=1e-15)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=absolute+rel*Math.abs(b),`${a} != ${b}`);
test('optical generation drives the same DD dual cells and dark subtraction does not invent a primary current',()=>{
 const input={model:'photodiode',dd:manufacturedDd(),optics:manufacturedOptics(),normalization:{primarySource:'none',convention:'magnitude'}},before=structuredClone(input),r=runPhotodiode(input);assert.equal(r.status,'converged');assert.deepEqual(input,before);assert.deepEqual(r.light.input.generation,r.optics.generationFree_m3_s_node);assert.ok(r.dark.input.generation.every(v=>v===0));assert.equal(r.probe.primaryCurrentA,null);assert.equal(r.probe.normalizedPhotocurrent,null);close(r.probe.photocurrentA,r.probe.lightCurrentA-r.probe.darkCurrentA);assert.ok(Math.abs(r.probe.photocurrentA)>0);
});
test('explicit area conversion and chosen optical primary remain separate from generation yield',()=>{
 const p={model:'photodiode',dd:manufacturedDd(),optics:manufacturedOptics(),normalization:{primarySource:'optical_model',convention:'magnitude'}};p.optics.collection={mode:'specified',efficiency:.8};const a=runPhotodiode(p);p.optics.areaM2*=2;const b=runPhotodiode(p);close(b.probe.photocurrentA,2*a.probe.photocurrentA);close(b.probe.normalizedPhotocurrent,a.probe.normalizedPhotocurrent);assert.deepEqual(b.light.input.generation,a.light.input.generation);const bad=structuredClone(p);bad.optics.xNodesM[1]*=.9;assert.throws(()=>runPhotodiode(bad),/격자/);
});
test('the II-off solver reference is explicitly a photocurrent ratio, not silently assigned pure avalanche gain',()=>{
 const r=runPhotodiode({model:'photodiode',dd:manufacturedDd(),optics:manufacturedOptics(),normalization:{primarySource:'ii_off_reference',convention:'magnitude'}});assert.equal(r.status,'converged');close(r.probe.normalizedPhotocurrent,1,1e-12);assert.ok(r.reference);assert.ok(r.assumptions.some(s=>s.includes('트랩')));
});
test('barrier-based contact coupling derives mass action and built-in potential with explicit material matching',()=>{
 const contact={temperatureK:300,Nc_m3:1e20,Nv_m3:1e20,bandgapEv:.8,electronBarrierEv:.3,holeBarrierEv:.5,exchange:{mode:'surface_velocity',electron_m_s:1000,hole_m_s:1000}},base=manufacturedDd(),models={left:contact,right:{...contact,electronBarrierEv:.5,holeBarrierEv:.3},potentialConvention:'external_bias_plus_built_in',appliedVoltageV:0};const before=structuredClone(base),r=prepareDdContacts(base,models);assert.deepEqual(base,before);close(r.dd.contacts.right.potential,-.2);assert.ok(r.dd.intrinsicDensity.every(v=>v===r.contacts.left.ni_m3));const bad=structuredClone(models);bad.right.temperatureK=301;assert.throws(()=>prepareDdContacts(base,bad),/온도/);
});
test('coupled zero-carrier DD displacement and external Cp give the independent backward-Euler RC solution',()=>{
 const p=manufacturedTransient(),r=runTransient(p);assert.equal(r.status,'completed',JSON.stringify(r.diagnostics));const Cgeo=8.8541878128e-12*10*p.areaM2/1e-6,C=Cgeo+p.circuit.parallelCapacitanceF;let previous=0;
 for(let i=1;i<r.rows.length;i++){const row=r.rows[i],dt=row.time-r.rows[i-1].time;const expected=(.02/1000+C*previous/dt)/(1/1000+C/dt);close(row.deviceVoltageV,expected,1e-6,1e-8);assert.ok(Math.abs(row.kclResidualA)<=p.timeSolver.circuitToleranceA);assert.ok(Math.abs(row.terminalCurrentDifferenceA)<1e-10);previous=expected;}
 assert.ok(r.rows.slice(1).every(row=>Math.abs(row.conductionCurrentA)<1e-20));assert.ok(r.probe.deviceSolves>r.probe.acceptedSteps);
});
test('ideal-voltage optical pulse preserves state and actual charge-current continuity',()=>{
 const p=manufacturedTransient();p.dd=manufacturedDd();p.dd.contacts.left.potential=0;p.dd.contacts.right.potential=.02;p.initialDeviceVoltageV=.02;p.circuit.seriesResistanceOhm=0;p.dd.generation.fill(1e22);p.frames=[{time:0,sourceVoltageV:.02,generationScale:0},{time:1e-8,sourceVoltageV:.02,generationScale:1},{time:2e-8,sourceVoltageV:.02,generationScale:0}];const before=structuredClone(p),r=runTransient(p);assert.equal(r.status,'completed',JSON.stringify(r.diagnostics));assert.deepEqual(p,before);assert.ok(r.lastState.n.some((n,i)=>n!==r.initial.state.n[i]));assert.ok(r.probe.maxTerminalCurrentDifferenceA<1e-8);assert.equal(r.rows[0].deviceDisplacementCurrentA,null);
});
test('exhausted transient budgets leave later observations unavailable and do not report zero-valued successful waveforms',()=>{
 const p=manufacturedTransient();p.timeSolver.maxDeviceSolves=1;const r=runTransient(p);assert.equal(r.status,'not_converged');assert.equal(r.rows.at(-1).measuredCurrentA,null);assert.ok(r.diagnostics.failure);assert.equal(r.probe.acceptedSteps,0);
});
test('explicit trap occupancy persists between pulse steps and terminal charge continuity includes trap charge',()=>{
 const p=manufacturedTransient();p.dd=manufacturedDd();
 p.dd.traps={type:'acceptor',density:p.dd.x.map(()=>1e16),captureElectron:1e-12,captureHole:1e-12,emissionElectron:1e4,emissionHole:1e4};
 p.dd.fixedCharge.fill(5e15*1.602176634e-19);p.initialDeviceVoltageV=.02;p.circuit.seriesResistanceOhm=0;p.dd.generation.fill(1e22);
 p.frames=[{time:0,sourceVoltageV:.02,generationScale:0},{time:1e-8,sourceVoltageV:.02,generationScale:1},{time:2e-8,sourceVoltageV:.02,generationScale:0}];
 const r=runTransient(p);assert.equal(r.status,'completed');
 assert.ok(r.lastState.trapOccupancy.some((v,i)=>Math.abs(v-r.initial.state.trapOccupancy[i])>1e-9));
 assert.ok(r.probe.maxTerminalCurrentDifferenceA<1e-12);assert.equal(r.probe.finalTimeSeconds,2e-8);
});
