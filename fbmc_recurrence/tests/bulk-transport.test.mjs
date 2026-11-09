import test from 'node:test';import assert from 'node:assert/strict';
import {runBulkTransport,meanAndSEM} from '../core/bulk-transport.mjs';
import {bulkTransportExamples} from '../web/fullband-presets.mjs';
test('bulk without force or phonons has constant energy and no device-boundary exit',()=>{
 const p={...bulkTransportExamples()[0].input,phonons:false,fieldVpm:0,initialEnergyEv:.4,trials:3},r=runBulkTransport(p);
 assert.equal(r.status,'computed_bulk_transport_unvalidated');assert.equal(r.summary.completed,3);assert.ok(Math.abs(r.summary.energy.mean-.4)<1e-12);assert.ok(r.replicas.every(v=>Math.abs(v.sampledTimeS/(p.maxTimeS-p.warmupS)-1)<1e-10));assert.equal(r.diagnostics.warmupConverged,false);
 assert.equal(r.path[0].chargeOverQ,undefined);assert.ok(Math.abs(r.replicas[0].meanVelocityXMps-r.path[0].velocityMps)<1e-6);
 const cut=runBulkTransport({...p,maxSteps:1});assert.equal(cut.status,'censored_bulk_transport');assert.equal(cut.summary.velocity.mean,null);
});
test('bulk energy uses time-weighted integration including a step cut by the warmup boundary',()=>{
 const p={...bulkTransportExamples()[0].input,phonons:false,fieldVpm:1e6,initialEnergyEv:.4,trials:1,maxTimeS:2e-14,warmupS:4.7e-15,maxStepS:1e-15},r=runBulkTransport(p);assert.equal(r.status,'computed_bulk_transport_unvalidated');
 let integral=0,previousT=0,previousE=p.initialEnergyEv;for(const row of r.path){const lo=Math.max(previousT,p.warmupS),hi=row.timeS;if(hi>lo){const eLo=previousE+(row.energyEv-previousE)*(lo-previousT)/(hi-previousT);integral+=(hi-lo)*(eLo+row.energyEv)/2;}previousT=hi;previousE=row.energyEv;}
 assert.ok(Math.abs(integral/(p.maxTimeS-p.warmupS)-r.summary.energy.mean)<1e-11);
 const v=meanAndSEM([1,3,5]);assert.equal(v.mean,3);assert.ok(Math.abs(v.standardError-Math.sqrt(4/3))<1e-12);assert.equal(meanAndSEM([1]).standardError,null);
});
test('bulk rejects physical mode mixing before starting expensive transport',()=>{
 const p=bulkTransportExamples()[0].input;assert.throws(()=>runBulkTransport({...p,impactIonization:true}),/II off/);assert.throws(()=>runBulkTransport({...p,widthM:1}),/incompatible/);assert.throws(()=>runBulkTransport({...p,warmupS:p.maxTimeS}),/warmupS/);
});
test('field scans execute the same single-field core and reject duplicate input sources',()=>{
 const base={...bulkTransportExamples()[0].input,phonons:false,trials:2},input={...base,fieldValuesVpm:[0,1e5]};delete input.fieldVpm;const result=runBulkTransport(input);assert.equal(result.status,'computed_bulk_sweep_unvalidated');assert.equal(result.profile.length,2);
 for(const [i,fieldVpm]of input.fieldValuesVpm.entries()){const direct=runBulkTransport({...base,fieldVpm});assert.deepEqual(result.profile[i].driftSpeedMps,direct.summary.velocity.mean);assert.deepEqual(result.profile[i].meanEnergyEv,direct.summary.energy.mean);}
 assert.throws(()=>runBulkTransport({...input,fieldVpm:0}),/cannot both/);assert.throws(()=>runBulkTransport({...input,fieldValuesVpm:[1,1]}),/increasing/);
});
