import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {runPipeline,defaultProfile} from '../frontend/src/lib/pipeline.ts'
import {buildCalculationTrace,coefficientTrace} from '../frontend/src/lib/calculationTrace.ts'
import {runMc,bernoulli} from '../frontend/src/lib/device.ts'
import {jointExample} from '../frontend/src/lib/validation.ts'
const base={mode:'sample',source:'test',csv:'',width:800,temperature:300,start:1,end:1,step:1,trainMax:23,profile:{...defaultProfile,trials:100}}
const selection={voltage:1,ii:true,phase:'light',cell:0,observation:0,path:0,timeStep:0}
const all=t=>Object.fromEntries(t.groups.flatMap(g=>g.steps).map(s=>[s.id,s]))
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(a),Math.abs(b),1e-30),`${a} != ${b}`)
test('paper formula substitutions reproduce field, coefficients, gain and independent holdout error',()=>{
 const paper=JSON.parse(fs.readFileSync(new URL('../frontend/src/data/paper-transport.json',import.meta.url),'utf8')),csv='V,Mn,Mp,holdout\n'+paper.pairs.filter(r=>r.eligible).map(r=>[r.v,r.me,r.mh,r.v>23?1:0].join(',')).join('\n'),r=runPipeline({...base,mode:'paper',csv,width:585,start:20.5,end:24.9,step:.5}),t=buildCalculationTrace(r,{...selection,voltage:24.9,observation:9}),s=all(t),last=r.rows.at(-1)
 close(s.field.value,24.9/(585e-9));close(s.alpha.value,r.coeff.aa*Math.exp(-r.coeff.ba/s.field.value));close(s['gain-electron'].value,last.me);close(s['gain-hole'].value,last.mh);close(s['validation-mape'].value,r.metrics.mape*100)
 assert.equal(s['inverse-alpha'].diagnostic,true);assert.equal(t.cell,null);assert.ok(!s['sg-electron'])
 const legacy=coefficientTrace(r.pairFit,585,0).flatMap(g=>g.steps);close(legacy.find(s=>s.id==='inverse-alpha').value,r.pairFit.table[0].alpha)
})
test('PDD displayed SG, Gauss, trap and gain values use the saved refined state in SI',()=>{
 const r=runPipeline(base),t=buildCalculationTrace(r,selection),s=all(t),c=t.cell,p=t.physical.light.inputs
 assert.equal(p.nodes,t.physical.dark.inputs.nodes);assert.ok(p.nodes>base.profile.device.nodes)
 close(s['sg-electron'].value,1.602176634e-19*c.muN*c.vt/c.h*(c.nB*bernoulli(c.psi)-c.nA*bernoulli(-c.psi)))
 close(s['sg-hole'].value,1.602176634e-19*c.muP*c.vt/c.h*(c.pA*bernoulli(c.psi)-c.pB*bernoulli(-c.psi)))
 close(s['trap-ft'].value,t.physical.light.state.f[0]);close(c.cn,p.cn*1e-6);close(c.n,t.physical.light.state.n[0]);close(s['pdd-gain'].value,r.rows[0].gainII)
 assert.ok(Math.abs(c.gaussDivergence-c.rho)/Math.max(Math.abs(c.rho),1e-15)<1e-4)
 const no=all(buildCalculationTrace(r,{...selection,ii:false}));assert.equal(no.gii.value,0);assert.ok(no.gii.substitution.includes('OFF'))
 const dark=all(buildCalculationTrace(r,{...selection,phase:'dark'}));assert.equal(dark.generation.value,0)
})
test('MC trace does not consume additional random draws and records actual path hazards and moments',()=>{
 const r=runPipeline({...base,start:10,end:10}),mc=r.mcRecords[0],plain=runMc({...mc.inputs,trace:false}),s=all(buildCalculationTrace(r,{...selection,voltage:10}))
 close(mc.mean,plain.mean);close(mc.noise,plain.excessNoise);assert.deepEqual(mc.gainSamples,plain.gains.slice(0,8))
 close(s['mc-mean'].value,mc.sumGain/mc.completed);close(s['mc-noise'].value,(mc.sumGainSquared/mc.completed)/(mc.sumGain/mc.completed)**2);close(s['mc-ramo'].value,mc.mean)
 for(const p of mc.pathSamples){close(p.hazardTarget,-Math.log(1-p.u));close(p.hazardIntegrated,p.segments.reduce((s,x)=>s+x.rate*x.distanceNm*1e-9,0),1e-7);close(p.distanceNm,p.deadNm+p.segments.reduce((s,x)=>s+x.distanceNm,0),1e-7);if(p.ionized)close(p.hazardTarget,p.hazardIntegrated)}
})
test('EQE normalization shows original numeric values; ratio input never invents raw EQE',()=>{
 const r=runPipeline({...base,start:5,end:20,step:5,csv:'V,EQE\n-5,10\n-10,20\n-15,30\n-20,56'}),s=all(buildCalculationTrace(r,{...selection,voltage:20,observation:3}))
 close(s['eqe-normalization'].value,56/20);assert.equal(s['eqe-normalization'].values.eqe,56);assert.equal(s['eqe-normalization'].values.referenceEqe,20)
 const ratio=runPipeline({...base,csv:'V,ratio\n-5,.5\n-10,1\n-15,1.5\n-20,2.8'}),other=all(buildCalculationTrace(ratio,{...selection,observation:3}));assert.ok(!other['eqe-normalization']);assert.equal(other['ratio-input'].value,2.8)
 const failed=runPipeline({...base,profile:{...base.profile,device:{...base.profile.device,maxIterations:1}}}),bad=all(buildCalculationTrace(failed,selection));assert.ok(!bad['sg-electron']);assert.ok(!bad['mc-mean'])
})
test('transient ft, circuit KCL, filter and integrated gain substitutions match recorded accepted steps',()=>{
 const r=runPipeline({...base,profile:{...base.profile,pulse:true}}),tr=r.timeResponse,i=tr.timeSteps.findIndex(s=>s.generation>0),ts=tr.timeSteps[i],s=all(buildCalculationTrace(r,{...selection,timeStep:i}))
 close(s['transient-ft'].value,ts.f);close(s['circuit-current'].value,ts.seriesA);close(s['circuit-voltage'].value,tr.inputs.device.voltage);close(s['circuit-filter'].value,ts.measuredA);close(s['time-window-gain'].value,-tr.integratedPhotoChargeCcm2/s['time-window-gain'].values.generatedChargeCcm2)
 assert.ok(tr.timeSteps.some(s=>s.generation===0)&&tr.timeSteps.some(s=>s.generation>0))
})
test('joint Fisher variance and 95% bounds are recorded values, not invented precision',()=>{
 const ex=jointExample(),csv='V,Jdark,Jlight,T,W_nm,G,holdout\n'+ex.rows.map(r=>[r.v,r.dark,r.light,r.temperature,r.width,r.generation,r.holdout].join(',')).join('\n'),r=runPipeline({...base,start:1,end:9,step:2,csv,profile:{...base.profile,device:ex.device}}),s=all(buildCalculationTrace(r,{...selection,observation:7})),u=r.jointFit.ionization.uncertainty
 close(s['joint-variance-aa'].value,1/u.fisher[0][0]);close(s['joint-ci-aa'].value,u.intervals[0].lower95);close(s['joint-ci-aa'].value,Math.exp(Math.log(u.intervals[0].value)-1.96*Math.sqrt(u.covariance[0][0])));assert.equal(s['joint-row-chi'].diagnostic,!!r.jointFit.inputs.rows[7].holdout)
})
