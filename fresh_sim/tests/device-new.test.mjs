import test from 'node:test';
import assert from 'node:assert/strict';
import {solvePoisson,solveDriftDevice,driftCollectionResponse,runDevice,VACUUM_PERMITTIVITY_F_m,ELEMENTARY_CHARGE_C} from '../core/device.mjs';

function close(actual,expected,tolerance=2e-12){assert.ok(Math.abs(actual-expected)<=tolerance*Math.max(Math.abs(expected),Number.MIN_VALUE),`${actual} != ${expected}`);}
function input(){return {
  closure:'fixed_charge_unidirectional_local_drift',velocityModel:'linear_mobility',
  electrostatics:{x_m:[0,.2,1],relativePermittivity_cell:[4,4],fixedCharge_C_m3_cell:[0,0],leftVoltage_V:0,rightVoltage_V:1},
  electronMobility_m2_Vs_cell:[2,2],holeMobility_m2_Vs_cell:[3,3],
  primaryGeneration_m3_s_cell:[10,2],electronInjection_m2_s:3,holeInjection_m2_s:5,
  alpha_per_m_cell:[.4,.4],beta_per_m_cell:[.1,.1],impactIonization:false,
};}

test('Poisson uniform charge agrees with exact quadratic on a nonuniform mesh',()=>{
  const x=[0,.1,.4,.7,1],rho=2e-11,eps=3*VACUUM_PERMITTIVITY_F_m;
  const r=solvePoisson({x_m:x,relativePermittivity_cell:[3,3,3,3],fixedCharge_C_m3_cell:[rho,rho,rho,rho],leftVoltage_V:.2,rightVoltage_V:1.2});
  for(let i=0;i<x.length;i++) close(r.potential_V[i],.2+x[i]+rho*x[i]*(1-x[i])/(2*eps));
  close(r.diagnostics.rightBoundaryDisplacement_C_m2-r.diagnostics.leftBoundaryDisplacement_C_m2,rho);
  assert.ok(r.diagnostics.relativePoissonResidual<1e-13);
});

test('layered dielectric enforces displacement continuity, not uniform field',()=>{
  const h=[.25,.5,.25],er=[2,5,2];
  const r=solvePoisson({x_m:[0,.25,.75,1],relativePermittivity_cell:er,fixedCharge_C_m3_cell:[0,0,0],leftVoltage_V:0,rightVoltage_V:1});
  const displacement=-1/h.reduce((s,d,i)=>s+d/(er[i]*VACUUM_PERMITTIVITY_F_m),0);
  r.displacement_C_m2_cell.forEach(v=>close(v,displacement));
  close(r.field_V_m_cell[0]/r.field_V_m_cell[1],2.5);
});

test('II-off preserves explicit nonuniform generation and both boundary injections',()=>{
  const r=solveDriftDevice(input());
  assert.equal(r.status,'solved');close(r.terminal.particleFlux_m2_s,11.6);close(r.terminal.multiplication,1);
  [3,5,6.6].forEach((v,i)=>close(r.electronFlux_m2_s_face[i],v));
  [8.6,6.6,5].forEach((v,i)=>close(r.holeFlux_m2_s_face[i],v));
  close(r.electronDensity_m3_cell[0],2);close(r.electronDensity_m3_cell[1],2.9);
  close(r.terminal.current_A_m2,-ELEMENTARY_CHARGE_C*11.6);
  assert.deepEqual(r.generationII_m3_s_cell,[0,0]);
  assert.ok(r.diagnostics.relativeContinuityResidual<1e-13);
});

test('local pure electron injection matches independent analytic multiplication',()=>{
  const p=input();p.primaryGeneration_m3_s_cell=[0,0];p.electronInjection_m2_s=1;p.holeInjection_m2_s=0;p.impactIonization=true;
  const r=solveDriftDevice(p);
  const expected=.3/(.4*Math.exp(-.3)-.1);
  close(r.terminal.multiplication,expected);
  assert.ok(r.diagnostics.relativeContinuityResidual<1e-13);
  assert.ok(r.diagnostics.relativeFluxSumError<1e-13);
  close(r.terminal.integratedIIPairs_m2_s,expected-1);
});

test('equal-coefficient limit and supercritical feedback are distinguished',()=>{
  const p=input();p.primaryGeneration_m3_s_cell=[0,0];p.electronInjection_m2_s=1;p.holeInjection_m2_s=0;p.impactIonization=true;
  p.alpha_per_m_cell=[.2,.2];p.beta_per_m_cell=[.2,.2];
  close(solveDriftDevice(p).terminal.multiplication,1.25);
  p.alpha_per_m_cell=[1.1,1.1];p.beta_per_m_cell=[1.1,1.1];
  assert.equal(solveDriftDevice(p).status,'breakdown');
});

test('large pure-hole multiplication avoids cancellation mistaken for breakdown',()=>{
  const p=input();p.primaryGeneration_m3_s_cell=[0,0];p.electronInjection_m2_s=0;p.holeInjection_m2_s=1;p.impactIonization=true;
  p.alpha_per_m_cell=[0,0];p.beta_per_m_cell=[50,50];
  const r=solveDriftDevice(p);assert.equal(r.status,'solved');close(r.terminal.multiplication,Math.exp(50),1e-11);
  assert.equal(r.diagnostics.transferDirection,'right-to-left with swapped carrier roles');
});

test('velocity changes transit and densities, not fixed-field local multiplication',()=>{
  const p=input();p.impactIonization=true;
  const a=solveDriftDevice(p);
  p.electronMobility_m2_Vs_cell=[4,4];p.holeMobility_m2_Vs_cell=[6,6];
  const b=solveDriftDevice(p);
  close(a.terminal.multiplication,b.terminal.multiplication);close(a.terminal.electronTransit_s,2*b.terminal.electronTransit_s);
  for(let i=0;i<2;i++){close(a.electronDensity_m3_cell[i],2*b.electronDensity_m3_cell[i]);close(a.holeDensity_m3_cell[i],2*b.holeDensity_m3_cell[i]);}
});

test('II-on/off retain the same electrostatics and primary background',()=>{
  const p=input();const off=solveDriftDevice(p);p.impactIonization=true;const on=solveDriftDevice(p);
  assert.deepEqual(on.electrostatics,off.electrostatics);assert.deepEqual(on.generationPrimary_m3_s_cell,off.generationPrimary_m3_s_cell);
  assert.ok(on.terminal.multiplication>off.terminal.multiplication);
  assert.deepEqual(off.supplied_alpha_per_m_cell,on.supplied_alpha_per_m_cell);
});

test('zero source does not invent a multiplication normalization',()=>{
  const p=input();p.primaryGeneration_m3_s_cell=[0,0];p.electronInjection_m2_s=0;p.holeInjection_m2_s=0;
  const r=solveDriftDevice(p);assert.equal(r.terminal.multiplication,null);assert.ok(r.terminal.current_A_m2===0);
});

test('required arrays and closure are enforced; zero/reversing fields are rejected',()=>{
  const p=input();delete p.alpha_per_m_cell;assert.throws(()=>solveDriftDevice(p),/explicit values required/);
  const q=input();q.electrostatics.rightVoltage_V=0;assert.throws(()=>solveDriftDevice(q),/E<0/);
  q.electrostatics.rightVoltage_V=-1;assert.throws(()=>solveDriftDevice(q),/E<0/);
  const s=input();delete s.velocityModel;assert.throws(()=>solveDriftDevice(s),/velocityModel/);
});

test('collection response integrates uniform initial pairs with exact travel times',()=>{
  const p=input();p.electronMobility_m2_Vs_cell=[1,1];p.holeMobility_m2_Vs_cell=[2,2];
  p.initialPairs_m3_cell=[10,10];p.timeEdges_s=[0,.25,.5,.75,1];
  const r=driftCollectionResponse(p);
  r.electronCollectionFlux_m2_s_bin.forEach(v=>close(v,10));
  [20,20,0,0].forEach((v,i)=>i<2?close(r.holeCollectionFlux_m2_s_bin[i],v):assert.equal(r.holeCollectionFlux_m2_s_bin[i],0));
  close(r.diagnostics.electronCollectedFraction,1);close(r.diagnostics.holeCollectedFraction,1);
  assert.equal(r.diagnostics.weightingFieldIncluded,false);
});

test('short response windows report uncollected carriers instead of normalizing away tail',()=>{
  const p=input();p.electronMobility_m2_Vs_cell=[1,1];p.holeMobility_m2_Vs_cell=[1,1];
  p.initialPairs_m3_cell=[10,10];p.timeEdges_s=[0,.25];
  const r=driftCollectionResponse(p);close(r.diagnostics.electronCollectedFraction,.25);close(r.diagnostics.holeCollectedFraction,.25);
  close(r.diagnostics.electronUncollected_m2,7.5);close(r.diagnostics.holeUncollected_m2,7.5);
});

test('cell splitting preserves exact piecewise-constant transport solution',()=>{
  const p=input();p.impactIonization=true;const a=solveDriftDevice(p);
  p.electrostatics.x_m=[0,.1,.2,.6,1];p.electrostatics.relativePermittivity_cell=[4,4,4,4];p.electrostatics.fixedCharge_C_m3_cell=[0,0,0,0];
  p.electronMobility_m2_Vs_cell=[2,2,2,2];p.holeMobility_m2_Vs_cell=[3,3,3,3];
  p.alpha_per_m_cell=[.4,.4,.4,.4];p.beta_per_m_cell=[.1,.1,.1,.1];p.primaryGeneration_m3_s_cell=[10,10,2,2];
  const b=solveDriftDevice(p);close(a.terminal.multiplication,b.terminal.multiplication);close(a.terminal.integratedIIPairs_m2_s,b.terminal.integratedIIPairs_m2_s);
});

test('runDevice exposes input, profile, formula trace and scope without mutating input',()=>{
  const p=input(),before=structuredClone(p),r=runDevice(p);
  assert.equal(r.model,'device');assert.equal(r.status,'solved');assert.equal(r.profile.length,2);
  assert.ok(r.trace.some(t=>t.formula.includes('G_II')));assert.ok(r.assumptions.some(s=>s.includes('no diffusion')));
  assert.deepEqual(p,before);assert.deepEqual(r.input,before);assert.notEqual(r.input,p);
  assert.equal(r.response,null);
  p.initialPairs_m3_cell=[10,10];assert.throws(()=>runDevice(p),/both initialPairs/);
  p.timeEdges_s=[0,1];const withResponse=runDevice(p);
  assert.equal(withResponse.response.model,'II_off_drift_collection_response');
  close(withResponse.response.diagnostics.electronCollectedFraction,1);
});
