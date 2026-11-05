// Manufactured mathematical checks, not public paper parameters.
import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
import{localCellGains,depletionState,primaryCollection,runDepletionApd}from'../core/depletion-apd.mjs';import{multiplication}from'../core/local.mjs';import{validateStructuredInput,modelTemplate}from'../web/structured-inputs.mjs';
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),`${a} vs ${b}`);
const p={epsilonRelative:11.7,backgroundDopingM3:1.5e22,pCladdingDopingM3:2e24,nCladdingDopingM3:2e24,widthM:1.5e-6,pCladdingWidthM:300e-9,nCladdingWidthM:200e-9,boundaryMode:'specified_built_in',builtInVoltageV:1.4,junctionAreaM2:4.5e-8,injection:'electron',absorptionMInv:1.5e7,electronDiffusionLengthM:264e-9,holeDiffusionLengthM:100e-9,frontBoundary:'absorbing',backBoundary:'absorbing'};
test('piecewise local transfer recovers independent pure/equal uniform limits without inventing velocities',()=>{
 for(const[a,b]of[[0,0],[4e5,0],[0,4e5],[3e5,3e5],[6e5,2e5],[2e5,6e5]]){const r=localCellGains([3e-7,7e-7],[a,a],[b,b]),old=multiplication(a,b,1e-6);near(r.Me,old.Me);near(r.Mh,old.Mh);}
 assert.equal(localCellGains([1e-6],[2e6],[2e6]).status,'breakdown');
});
test('nonuniform local transfer agrees with an independent fine integral and carrier reversal',()=>{
 const h=[2e-7,4e-7,3e-7],a=[8e5,5e5,9e5],b=[1e5,3e5,2e5],r=localCellGains(h,a,b);let phi=0,integral=0;
 for(let j=0;j<h.length;j++){const dx=h[j]/20000;for(let i=0;i<20000;i++){integral+=a[j]*Math.exp(-phi-(a[j]-b[j])*dx/2)*dx;phi+=(a[j]-b[j])*dx;}}
 near(r.Me,1/(1-integral),1e-8);near(r.Mh,r.Me*Math.exp(-phi),1e-10);
 const reversed=localCellGains([...h].reverse(),[...b].reverse(),[...a].reverse());near(reversed.Me,r.Mh);near(reversed.Mh,r.Me);
});
test('finite-cladding depletion obeys charge neutrality potential integral and zero-C calibration',()=>{
 const q=1.602176634e-19;for(const V of[0,10,26,40,65]){const s=depletionState(p,V);assert.equal(s.status,'ok');near(p.pCladdingDopingM3*s.lp+p.backgroundDopingM3*s.d,p.nCladdingDopingM3*s.ln);let U=0;for(let i=1;i<s.profile.length;i++)U+=(s.profile[i].x-s.profile[i-1].x)*(s.profile[i].field+s.profile[i-1].field)/2;near(U,V+1.4,1e-12);assert.ok(s.peak>0);}
 const s0=depletionState(p,0),cal={...p,boundaryMode:'zero_bias_capacitance',capacitanceAtZeroF:s0.capacitanceF};delete cal.builtInVoltageV;near(depletionState(cal,0).builtIn,1.4,1e-12);
 assert.throws(()=>depletionState({...p,capacitanceAtZeroF:s0.capacitanceF},0),/both/);
});
test('collection respects ideal absorbing/reflecting bounds and numerical refinement',()=>{
 for(const injection of['electron','hole'])for(const V of[0,20,60]){const pp={...p,injection},s=depletionState(pp,V),a=primaryCollection(pp,s,256),fine=primaryCollection(pp,s,512),r=primaryCollection({...pp,frontBoundary:'reflecting',backBoundary:'reflecting'},s,512);assert.ok(a>=0&&a<=1&&r>=a&&r<=1);near(a,fine,1e-6);}
});
test('paper attempts are explicitly conditional and optional collection inputs do not shadow gain mode',async()=>{
 const entries=JSON.parse(await readFile(new URL('../research/graph_validation/low-noise-attempt-presets.json',import.meta.url)));
 for(const e of entries){assert.equal(e.validationStatus,'conditional_attempt');assert.deepEqual(validateStructuredInput(e.input),e.input);const old=structuredClone(e.input),r=runDepletionApd(e.input);assert.deepEqual(e.input,old);assert.ok(r.status.startsWith('conditional_'));assert.equal(r.series.length,e.input.observable==='photocurrent'?4:2);if(e.input.observable==='photocurrent')for(const d of r.details)near(d.rows[0].photocurrentA,d.calibration.sourcePhotocurrentAtZeroA);}
 const gain=entries.find(e=>e.input.observable==='gain').input;assert.ok(gain.branches.every(b=>b.absorptionMInv===undefined));const duplicate=structuredClone(gain);duplicate.branches[0].builtInVoltageV=1;assert.throws(()=>validateStructuredInput(duplicate),/중복/);assert.throws(()=>runDepletionApd(duplicate),/both/);
 assert.throws(()=>validateStructuredInput(modelTemplate('depletion_apd')));
 const photo=structuredClone(entries.find(e=>e.input.observable==='photocurrent').input);photo.branches[0].absorptionMInv=1e15;photo.branches[0].frontBoundary='reflecting';assert.throws(()=>runDepletionApd(photo),/collectionIntervals/,'unresolved quadrature cannot become an impossible collection probability');
});
