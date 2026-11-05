import {test} from 'node:test';import assert from 'node:assert/strict';
import {buildContact,evaluateContact,ELEMENTARY_CHARGE_C as q,BOLTZMANN_EV_K as kb} from '../core/contacts.mjs';
import {evaluateConditionTable,trapThermalParameters} from '../core/conditions.mjs';
// All values below are manufactured test scenarios, never PbS material defaults.
const input=(extra={})=>({temperatureK:300,Nc_m3:2e24,Nv_m3:8e24,bandgapEv:1,electronBarrierEv:.3,holeBarrierEv:.7,exchange:{mode:'surface_velocity',electron_m_s:10,hole_m_s:20},...extra});
function relative(a,b,tol=2e-13){assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-300),`${a} vs ${b}`);}
test('explicit Boltzmann reservoirs satisfy common-Fermi mass action and do not infer missing DOS',()=>{
 const c=buildContact(input());relative(c.nEq_m3,2e24*Math.exp(-.3/(kb*300)));relative(c.pEq_m3,8e24*Math.exp(-.7/(kb*300)));
 relative(c.nEq_m3*c.pEq_m3,c.ni_m3**2,1e-12);assert.ok(c.diagnostics.massActionRelativeMismatch<1e-12);
 for(const key of ['temperatureK','Nc_m3','Nv_m3','bandgapEv','electronBarrierEv','holeBarrierEv','exchange']){const a=input();delete a[key];assert.throws(()=>buildContact(a));}
});
test('finite Robin flux is outward and balances exactly at the supplied reservoir',()=>{
 const c=buildContact(input()),eq=evaluateContact(c,{n_m3:c.nEq_m3,p_m3:c.pEq_m3});assert.equal(eq.electronOutwardParticleFlux_m2_s,0);assert.equal(eq.holeOutwardParticleFlux_m2_s,0);
 const out=evaluateContact(c,{n_m3:2*c.nEq_m3,p_m3:0});relative(out.electronOutwardParticleFlux_m2_s,10*c.nEq_m3);relative(out.holeOutwardParticleFlux_m2_s,-20*c.pEq_m3);assert.ok(out.electronOutwardConventionalCurrent_A_m2<0);assert.ok(out.holeOutwardConventionalCurrent_A_m2<0);
 const reflecting=buildContact(input({exchange:{mode:'surface_velocity',electron_m_s:0,hole_m_s:0}}));assert.equal(evaluateContact(reflecting,{n_m3:0,p_m3:0}).electronOutwardParticleFlux_m2_s,0);
});
test('explicit Richardson prefactors reproduce independent thermionic particle-flux evaluation',()=>{
 const c=buildContact(input({exchange:{mode:'richardson',electron_A_m2_K2:1e6,hole_A_m2_K2:2e5}}));
 relative(c.thermalElectronFlux_m2_s,1e6*300**2*Math.exp(-.3/(kb*300))/q);relative(c.thermalHoleFlux_m2_s,2e5*300**2*Math.exp(-.7/(kb*300))/q);
 relative(c.sN_m_s,1e6*300**2/(q*2e24));assert.throws(()=>buildContact(input({exchange:{mode:'richardson'}})));
});
test('image-force correction lowers the thermal maximum while preserving equilibrium reservoir mass action',()=>{
 const base=input({electronBarrierEv:.5,holeBarrierEv:.5,exchange:{mode:'richardson',electron_A_m2_K2:1e6,hole_A_m2_K2:2e5}}),c=buildContact(base),eps=10*8.8541878128e-12,E=1e7;
 const lowered=buildContact({...base,imageLowering:{permittivity_F_m:eps,fieldMagnitude_V_m:E,carrier:'electron'}}),xm=Math.sqrt(q/(16*Math.PI*eps*E)),delta=E*xm+q/(16*Math.PI*eps*xm);
 relative(lowered.imageLowering.deltaEv,delta);relative(lowered.sN_m_s/c.sN_m_s,Math.exp(delta/(kb*300)));assert.equal(lowered.nEq_m3,c.nEq_m3);assert.equal(lowered.pEq_m3,c.pEq_m3);assert.equal(lowered.sP_m_s,c.sP_m_s);relative(lowered.nEq_m3*lowered.pEq_m3,lowered.ni_m3**2,1e-12);
 assert.throws(()=>buildContact({...base,imageLowering:{permittivity_F_m:eps,fieldMagnitude_V_m:1e20,carrier:'both'}}));
 assert.throws(()=>buildContact(input({imageLowering:{permittivity_F_m:eps,fieldMagnitude_V_m:E,carrier:'both'}})));
});
test('inconsistent barriers require an explicit independent reservoir and nondegeneracy stays a diagnostic',()=>{
 assert.throws(()=>buildContact(input({holeBarrierEv:.5})));
 const c=buildContact(input({holeBarrierEv:.5,reservoirMode:'independent'}));assert.equal(c.diagnostics.equilibriumBarrierConsistent,false);assert.ok(c.diagnostics.massActionRelativeMismatch>1);
 const near=buildContact(input({electronBarrierEv:.01,holeBarrierEv:.99}));assert.equal(near.diagnostics.nondegeneracy.electronNearBandEdge,true);assert.equal(near.diagnostics.nondegeneracy.holeNearBandEdge,false);
 assert.throws(()=>buildContact(input({electronBarrierEv:-.01,holeBarrierEv:1.01})));
});
test('tensor condition interpolation exactly reproduces a manufactured bilinear table with unit trace',()=>{
 const table={quantity:'mobility',unit:'m2/(V*s)',source:'manufactured',axes:[{name:'temperatureK',unit:'K',values:[300,400]},{name:'fieldMagnitude_V_m',unit:'V/m',values:[0,1e7]}],values:[[1e-4,2e-4],[4e-4/3,8e-4/3]]};
 const r=evaluateConditionTable(table,{temperatureK:350,fieldMagnitude_V_m:5e6});relative(r.value,1e-4*(350/300)*1.5);assert.equal(r.interpolation.extrapolated,false);assert.equal(r.interpolation.clamped,false);relative(r.interpolation.corners.reduce((s,c)=>s+c.weight,0),1);assert.equal(r.trace[0].unit,table.unit);
});
test('condition tables reject extrapolation, missing tensor cells and unit/property substitutions',()=>{
 const table={quantity:'trapDensity',unit:'1/m3',axes:[{name:'temperatureK',unit:'K',values:[250,300]}],values:[1e20,2e20]};
 assert.throws(()=>evaluateConditionTable(table,{temperatureK:301}));assert.throws(()=>evaluateConditionTable(table,{}));assert.throws(()=>evaluateConditionTable({...table,values:[1e20]},{temperatureK:275}));assert.throws(()=>evaluateConditionTable({...table,unit:'cm-3'},{temperatureK:275}));
 assert.throws(()=>evaluateConditionTable({...table,quantity:'__proto__'},{temperatureK:275}));
 assert.throws(()=>evaluateConditionTable({quantity:'permittivity',unit:'F/m',axes:table.axes,values:[0,1e-10]},{temperatureK:275}));
 const one={...table,axes:[{name:'temperatureK',unit:'K',values:[300]}],values:[2e20]};assert.equal(evaluateConditionTable(one,{temperatureK:300}).value,2e20);assert.throws(()=>evaluateConditionTable(one,{temperatureK:299}));
});
test('trap thermal emission obeys detailed balance and the sign of Et relative to intrinsic level',()=>{
 const a={temperatureK:300,ni_m3:1e15,trapEnergyFromIntrinsicEv:.1,captureElectron_m3_s:1e-15,captureHole_m3_s:2e-15},r=trapThermalParameters(a);
 relative(r.n1_m3,a.ni_m3*Math.exp(.1/(kb*300)));relative(r.p1_m3,a.ni_m3*Math.exp(-.1/(kb*300)));relative(r.n1_m3*r.p1_m3,a.ni_m3**2,1e-12);relative(r.en_s,a.captureElectron_m3_s*r.n1_m3);relative(r.ep_s,a.captureHole_m3_s*r.p1_m3);
 const mirrored=trapThermalParameters({...a,trapEnergyFromIntrinsicEv:-.1});relative(mirrored.n1_m3,r.p1_m3);relative(mirrored.p1_m3,r.n1_m3);
 const n=1e16,p=a.ni_m3**2/n,f=n/(n+r.n1_m3);relative(a.captureElectron_m3_s*n*(1-f),r.en_s*f);relative(a.captureHole_m3_s*p*f,r.ep_s*(1-f));
 const disabled=trapThermalParameters({...a,captureElectron_m3_s:0,captureHole_m3_s:0});assert.equal(disabled.en_s,0);assert.equal(disabled.ep_s,0);assert.equal(disabled.diagnostics.kineticsDisabled,true);
 assert.throws(()=>trapThermalParameters({...a,ni_m3:undefined}));assert.throws(()=>trapThermalParameters({...a,trapEnergyFromIntrinsicEv:1000}));
});
