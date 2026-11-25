import test from 'node:test';
import assert from 'node:assert/strict';
import {integrateFinalStates,dosIonization} from '../core/dolgos-dos.mjs';

test('unordered band pairs, triangle area and secondary energy moments against constant DOS',()=>{
  for(const n of [2,5,8]){
    const q=3, r=integrateFinalStates(q,n,{same:()=>[1,2],opposite:()=>4});
    assert.ok(Math.abs(r.joint-(1+2+4)*4*q*q/2)<1e-11);
    assert.ok(Math.abs(r.sameSumEv-2*q/3)<1e-12);
  }
});
test('rate uses spin, m to nm and ps to s; Eq.17 daughters conserve energy and species',()=>{
  const table={data:{bandgapEv:1},bySpecies:{electron:[0],hole:[1]},
    surface:()=>({dosEvM3:0.5e27}),sample:species=>({species})};
  const kernel=dosIonization(table,{dosStepEv:.005,divisions:8,prefactorElectron:.03,prefactorHole:1000,deadline:Infinity});
  assert.equal(kernel.evaluate('electron',1).rateS,0);
  for(const s of ['electron','hole']){
    const q=3,val=kernel.evaluate(s,1+q),ref=(s==='electron'?.03:1000)*q*q/2*1e12;
    assert.ok(Math.abs(val.rateS/ref-1)<1e-12);assert.ok(Math.abs(val.sameSumEv-2)<1e-12);
    const kids=kernel.children({species:s,x:.3},4,()=>.25);
    assert.deepEqual(kids.map(k=>k.species===s),[true,true,false]);
    assert.ok(Math.abs(kids.reduce((a,k)=>a+k.energyEv,0)-q)<1e-12);
    assert.ok(Math.abs(kids[0].energyEv-.5)<1e-12);
  }
});
