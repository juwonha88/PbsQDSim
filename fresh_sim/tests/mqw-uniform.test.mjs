import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
import{uniformGenerationGain}from'../core/uniform-gain.mjs';import{runNonlocal}from'../core/nonlocal.mjs';import{multiplication}from'../core/local.mjs';import{paperFigures}from'../paper-figures.mjs';import{compute}from'../service.mjs';
test('uniform generation mean has exact zero, equal-rate, mirror and one-carrier limits',()=>{
 for(const gamma of [0,8e5,1e12]){
  assert.equal(uniformGenerationGain(0,0,1e-6,gamma,'electron_side').Mmix,1);
  assert.ok(Math.abs(uniformGenerationGain(2e5,2e5,1e-6,gamma,'electron_side').Mmix-1.25)<1e-12);
  const a=uniformGenerationGain(4e5,8e4,1e-6,gamma,'electron_side'),b=uniformGenerationGain(8e4,4e5,1e-6,gamma,'hole_side');assert.ok(Math.abs(a.Mmix-b.Mmix)<1e-9);
 }
 const a=uniformGenerationGain(4e5,0,1e-6,0,'electron_side');assert.ok(Math.abs(a.Mmix-Math.expm1(.4)/.4)<1e-12);
 assert.equal(uniformGenerationGain(2e6,2e6,1e-6,8e5,'electron_side').Mmix,null);
 assert.throws(()=>uniformGenerationGain(0,0,1e-6,8e5,undefined));
});
test('analytic mixture independently agrees with refined existing spatial recurrence and generation integration',()=>{
 const W=605e-9,gamma=8e5,alpha=9e5,beta=2e5;
 const input={model:'nonlocal',fieldProfile:[{x:0,field:3e7},{x:W,field:3e7}],electron:{A:alpha,Ecrit:0,exponent:1,thresholdEv:0},hole:{A:beta,Ecrit:0,exponent:1,thresholdEv:0},gridPoints:201,refine:true,relativeTolerance:.001,injection:{kind:'generation'},generationProfile:Array.from({length:401},(_,i)=>({x:W*i/400,weight:Math.exp(-gamma*W*i/400)}))};
 const r=runNonlocal(input);assert.equal(r.status,'converged');const exact=uniformGenerationGain(alpha,beta,W,gamma,'electron_side').Mmix;assert.ok(Math.abs(r.probe.M/exact-1)<2e-5);
});
test('new MQW Figures recompute edited physical inputs and retain measurable independent source checks',async()=>{
 const all=await paperFigures(),ratio=all.find(p=>p.id==='mqw_fig6c'),gain=all.find(p=>p.id==='mqw_fig5_mixed');
 const r=compute(ratio.input);assert.equal(r.series.length,5);const copy=structuredClone(ratio.input);copy.branches[1].parameters.A*=2;assert.equal(compute(copy).series[0].rows[0].y,2*r.series[0].rows[0].y);
 const mix=compute(gain.input);assert.equal(mix.series.length,5);assert.ok(mix.trace.some(t=>t.substitution?.includes('800000')));
 const changed=structuredClone(gain.input);changed.absorption=0;assert.notDeepEqual(compute(changed).series,mix.series);
 const electron=all.find(p=>p.id==='mqw_fig5_electron');const er=compute(electron.input);assert.ok(er.series[0].rows.some(p=>p.y===null),'breakdown is not clipped to finite gain');
 const ref=JSON.parse(await readFile(new URL('../research/new_papers_review/mqw_next_comparison.json',import.meta.url)));assert.equal(ref.ratio.flatMap(r=>r.points).length,27);assert.ok(ref.ratio.flatMap(r=>r.points).every(p=>p.pass));assert.equal(ref.markers.length,51);assert.ok(ref.markers.every(p=>p.pass));
});
