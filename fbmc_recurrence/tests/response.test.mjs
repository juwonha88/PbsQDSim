import test from 'node:test';
import assert from 'node:assert/strict';
import {linearGain,eqeRatio} from '../core/linear-response.mjs';
import {responseExamples} from '../web/response-presets.mjs';
import {runSpad} from '../core/spad.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

test('measured spectra remain panel and wavelength specific; reference is editable',()=>{
  for(const e of responseExamples().filter(e=>e.input.model==='eqe_ratio')){
    const p=e.input,a=eqeRatio(p);
    assert.equal(a.profile.find(r=>r.biasV===p.referenceV).eqeRatio,1);
    const other=eqeRatio({...p,referenceV:-15});
    assert.equal(other.profile[0].eqeRatio,p.conditions[0].eqePercent/p.conditions[1].eqePercent);
    assert.throws(()=>eqeRatio({...p,referenceV:99}),/referenceV/);
    assert.throws(()=>eqeRatio({...p,conditions:[p.conditions[0],p.conditions[0]]}),/conditions/);
  }
});
test('internal pairs conserve charge, probability and zero-II unit gain; censoring withholds PMF',()=>{
  const p={...responseExamples().at(-1).input,trials:100,gridPoints:21};
  const r=linearGain(p);
  for(const row of r.profile){
    const dist=r.distributions[row.biasV+' V'];assert.equal(dist.reduce((s,b)=>s+b.count,0),100);
    assert.equal(row.M,dist.reduce((s,b)=>s+b.gain*b.count,0)/100);
    assert.equal(row.tailProbability,dist.filter(b=>b.gain>=p.tailThreshold).reduce((s,b)=>s+b.count,0)/100);
  }
  assert.ok(r.diagnostics.conditions.every(d=>d.maxChargeBalanceError<1e-10));
  for(const row of linearGain({...p,electron:{...p.electron,A:0},hole:{...p.hole,A:0}}).profile){assert.equal(row.M,1);assert.equal(row.tailProbability,0);}
  const cut=linearGain({...p,maxTotalParticles:10});assert.equal(cut.profile[0].M,null);assert.deepEqual(cut.distributions,{});
});
test('external field cells conserve voltage, include depletion origin and agree with uniform RPL',()=>{
  const p={...spadExamples()[0].input,biasesV:[5],trials:10000,threshold:0};
  const ref=runSpad(p).profile[0],w=p.widthM,F=5/w,left=3e-9;
  const fieldCases=[{biasV:5,edgesM:[left,left+w/2,left+w],fieldsVpm:[F,F]}];
  assert.throws(()=>runSpad({...p,fieldCases}),/fieldCases/);
  delete p.widthM;delete p.biasesV;
  const row=runSpad({...p,fieldCases}).profile[0];
  assert.equal(row.hits,ref.hits);assert.equal(row.leftM,left);assert.ok(Math.abs(row.fieldDropV-5)<1e-12);
  assert.ok(Math.abs(row.meanTimePs-ref.meanTimePs)<1e-12);
  assert.throws(()=>runSpad({...p,fieldCases:[{...fieldCases[0],edgesM:[0,w]}]}),/fieldCases/);
});
test('piecewise full-band traverses an external field and preserves count accounting',()=>{
  const p={...spadExamples().at(-1).input,phonons:false,impactIonization:false};
  delete p.widthM;delete p.biasesV;
  const row=runSpad({...p,fieldCases:[{biasV:1,edgesM:[0,2e-9,1e-8],fieldsVpm:[0,1e7]}]}).profile[0];
  assert.equal(row.misses,2);assert.equal(row.censored,0);assert.ok(Math.abs(row.fieldDropV-.08)<1e-12);
});
