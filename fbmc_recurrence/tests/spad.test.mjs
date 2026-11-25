import test from 'node:test';
import assert from 'node:assert/strict';
import {thresholdTrial,runSpad,estimateVb} from '../core/spad.mjs';
import {spadExamples} from '../web/spad-presets.mjs';
import {coefficient} from '../core/local.mjs';

const defaults={threshold:30,windowS:500,maxEvents:10000};
function chain(n,depart){
  return step=>step==='alive'?{status:'window'}:step==='exit'?{status:'exit',time:1}:
    step===n?{status:'window'}:{status:'ionization',time:1,children:[step+1,depart?'exit':'alive',depart?'exit':'alive']};
}
test('only newborn pairs count, strict >30 and exact inclusive deadline',()=>{
  assert.equal(thresholdTrial(0,chain(15,false),defaults).status,'miss');
  assert.deepEqual(thresholdTrial(0,chain(16,false),{...defaults,windowS:16}),{status:'hit',time:16});
  assert.equal(thresholdTrial(0,chain(16,false),{...defaults,windowS:15.99}).status,'miss');
});
test('exits before simultaneous II and cumulative II never substitutes for live population',()=>{
  assert.equal(thresholdTrial(0,chain(40,true),{...defaults,threshold:2}).status,'miss');
  assert.equal(thresholdTrial(0,chain(40,false),{...defaults,maxEvents:3}).reason,'event_limit');
});
test('a later unresolved flight cannot suppress an earlier threshold hit',()=>{
  const flight=s=>s===0?{status:'ionization',time:1,children:[1,2,3]}:s===1?
    {status:'censored',reason:'limit',time:4}:s===2?{status:'ionization',time:1,children:[4,4,4]}:{status:'window'};
  assert.deepEqual(thresholdTrial(0,flight,{...defaults,threshold:3}),{status:'hit',time:2});
});
test('RPL first-event analytic probability and conditional time agree with fixed-seed sample',()=>{
  const p={...spadExamples()[0].input,threshold:0,biasesV:[5],trials:10000};
  const r=runSpad(p).profile[0],f=5/p.widthM,a=coefficient(f,p.electron),d=p.electron.thresholdEv/f;
  const L=p.widthM-d,expected=-Math.expm1(-a*L);
  assert.ok(Math.abs(r.pb-expected)<5*Math.sqrt(expected*(1-expected)/p.trials));
  const expectedTime=(d+1/a-L/Math.expm1(a*L))/p.electron.speedMps*1e12;
  assert.ok(Math.abs(r.meanTimePs-expectedTime)<5*r.jitterPs/Math.sqrt(r.hits));
  assert.ok(r.lower95<r.pb&&r.pb<r.upper95);
  assert.deepEqual(runSpad(p).profile,[r]);
});
test('II off has zero hits, finite interval and no time or extrapolated Vb',()=>{
  const p={...spadExamples()[0].input,biasesV:[0,5],impactIonization:false};
  const result=runSpad(p);
  for(const r of result.profile){
    assert.equal(r.hits,0);assert.equal(r.misses,10000);assert.equal(r.censored,0);
    assert.equal(r.pb,0);assert.ok(r.upper95>0);assert.equal(r.meanTimePs,null);assert.equal(r.excessBiasV,null);
  }
});
test('withholding for event budgets and unique crossing interpolation',()=>{
  const p={...spadExamples()[0].input,biasesV:[7],trials:150,maxEvents:1};
  const r=runSpad(p).profile[0];
  assert.ok(r.censored>0);assert.equal(r.pb,null);assert.equal(r.lower95,null);assert.equal(r.jitterPs,null);
  assert.equal(r.trials,r.hits+r.censored+r.misses);
  const voltage=arr=>estimateVb(arr.map((pb,biasV)=>({biasV,pb})));
  assert.equal(voltage([0,.002]),.5);assert.equal(voltage([0,.001,.1]),1);
  for(const points of [[0,0],[.001,.001],[0,.002,0],[null,.001]])assert.equal(voltage(points),null);
  assert.throws(()=>runSpad({...p,biasesV:[5,5]}),/biasesV/);
});
test('full-band physical observation window vs truncated flight',()=>{
  const p={...spadExamples().at(-1).input,phonons:false,impactIonization:false,biasesV:[.1],widthM:1e-8};
  assert.equal(runSpad(p).profile[0].misses,p.trials);
  assert.equal(runSpad({...p,windowS:p.maxStepS}).profile[0].misses,p.trials);
  const r=runSpad({...p,maxSteps:1}).profile[0];assert.equal(r.censored,p.trials);assert.equal(r.pb,null);
});
