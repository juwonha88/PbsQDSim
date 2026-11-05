import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {runPipeline,parseObservations,defaultProfile,validateProfile,voltageGrid} from '../frontend/src/lib/pipeline.ts'
import {benchmarkPaperPairs} from '../frontend/src/lib/paperBenchmark.ts'
import {jointExample} from '../frontend/src/lib/validation.ts'
const paper=JSON.parse(fs.readFileSync(new URL('../frontend/src/data/paper-transport.json',import.meta.url),'utf8'))
const pairCsv='V,Mn,Mp,holdout\n'+paper.pairs.filter(r=>r.eligible).map(r=>[r.v,r.me,r.mh,r.v>23?1:0].join(',')).join('\n')
const base={mode:'sample',source:'test assumptions',csv:'',width:800,temperature:300,start:1,end:2,step:1,trainMax:23,profile:{...defaultProfile,trials:100}}
const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`)
test('compact paper pipeline retains original held-out benchmark and never fits validation rows',()=>{
 const args={...base,mode:'paper',csv:pairCsv,width:585,start:20.5,end:24.9,step:.5},r=runPipeline(args),old=benchmarkPaperPairs(paper.pairs,585,23,100,2026)
 close(r.metrics.mape,old.holdoutMapeMe);close(r.metrics.mapeOther,old.holdoutMapeMh);assert.equal(r.metrics.trainCount,6);assert.equal(r.metrics.testCount,4);assert.ok(r.rows.every(x=>x.noise>=1));assert.equal(r.model,'uniform-local');assert.equal(r.gridReports.length,0)
 const changed=pairCsv.split('\n').map((s,i)=>{if(!i)return s;const a=s.split(',');if(a[3]==='1')a[1]=String(Number(a[1])*1.2);return a.join(',')}).join('\n'),other=runPipeline({...args,csv:changed})
 assert.deepEqual(r.coeff,other.coeff);assert.notEqual(r.metrics.mape,other.metrics.mape)
 assert.throws(()=>runPipeline({...args,csv:pairCsv.replace(/,1\n/g,',0\n').replace(/,1$/,',0')}),/검증 전압/)
})
test('real EQE normalizes by exact reference and is never relabelled as pure-injection gain',()=>{
 const parsed=parseObservations('V,EQE\n-5,10\n-10,20\n-15,30\n-20,56',10);assert.equal(parsed.kind,'eqe');assert.deepEqual(parsed.rows.map(r=>r.ratio),[.5,1,1.5,2.8])
 const r=runPipeline({...base,csv:'V,EQE\n-5,10\n-10,20\n-15,30\n-20,56',start:5,end:20,step:5})
 assert.ok(r.ratioFit);assert.equal(r.pairFit,null);assert.equal(r.comparisons.at(-1).ratio,2.8);assert.ok(r.profiles.length>0);assert.ok(r.gridReports.every(r=>r.passed));assert.ok(r.rows.every(r=>r.mcGain!==null));assert.ok(r.warnings.some(s=>s.includes('조건부')))
 assert.throws(()=>parseObservations('V,ratio\n-10,2\n-20,3',10),/ratio=1/)
})
test('normalization reference cannot leak into an allegedly withheld EQE target',()=>{
 const csv='V,EQE\n-5,10\n-10,20\n-15,30\n-20,56',r=runPipeline({...base,csv,start:5,end:20,step:5,profile:{...base.profile,reference:20}})
 assert.equal(r.comparisons.find(r=>r.v===-20).holdout,0);assert.equal(r.comparisons.find(r=>r.v===-15).holdout,1)
 assert.throws(()=>runPipeline({...base,csv:'V,EQE,holdout\n-5,10,0\n-10,20,0\n-15,30,0\n-20,56,1',profile:{...base.profile,reference:20}}),/기준 전압/)
})
test('no-data simulation automatically connects finite contacts, two II cases, grid tests and MC',()=>{
 const events=[],r=runPipeline(base,s=>events.push(s));assert.ok(r.complete);assert.equal(r.kind,'none');assert.equal(r.metrics.trainCount,0);assert.equal(r.metrics.mape,null);assert.ok(r.rows.every(r=>r.gridPassed&&r.residual<1e-4&&r.noise>=1));assert.ok(events.some(s=>s.startsWith('MC')));assert.equal(r.timeResponse,null);assert.equal(r.energy,null)
 assert.deepEqual(r.rows,runPipeline(base).rows)
})
test('J-V upload reuses shared low-voltage background and retains uncertainty diagnostics',()=>{
 const ex=jointExample(),csv='V,Jdark,Jlight,T,W_nm,G,holdout\n'+ex.rows.map(r=>[r.v,r.dark,r.light,r.temperature,r.width,r.generation,r.holdout].join(',')).join('\n')
 const r=runPipeline({...base,csv,start:1,end:9,step:2,profile:{...base.profile,device:ex.device}})
 assert.ok(r.complete&&r.jointFit);close(r.jointFit.background.device.nt,3e12,1e-4);close(r.jointFit.ionization.device.coeff.aa,1e6,1e-4);assert.equal(r.jointFit.background.uncertainty.identifiable,false);assert.ok(r.metrics.mape<.02)
 assert.ok(r.rows.every(r=>r.gridPassed&&r.mcGain!==null))
})
test('imported legacy coefficients remain fixed when fitting is disabled',()=>{
 const coeff={aa:2e6,ba:2e7,ab:2e5,bb:2e7},r=runPipeline({...base,csv:'V,ratio\n5,.8\n10,1\n15,1.5\n20,2.5',profile:{...base.profile,fitMeasurements:false,device:{...base.profile.device,coeff}}})
 assert.deepEqual(r.coeff,coeff);assert.equal(r.ratioFit,null);assert.equal(r.fitted,false);assert.equal(r.metrics.trainCount,0)
})
test('failed PDD does not create a plausible MC mean or successful status',()=>{
 const r=runPipeline({...base,profile:{...base.profile,device:{...base.profile.device,maxIterations:1}}});assert.equal(r.complete,false);assert.ok(r.failures>0);assert.ok(r.rows.every(r=>r.mcGain===null&&r.noise===null&&r.reason.length>0))
})
test('optional time response is part of the same run and unsupported sizes are rejected',()=>{
 const r=runPipeline({...base,start:1,end:1,step:1,profile:{...base.profile,pulse:true}});assert.ok(r.timeResponse?.valid);assert.ok(r.timeResponse.circuitResidualV<1e-8)
 assert.throws(()=>voltageGrid(1,100,.1),/25/);assert.throws(()=>validateProfile({...defaultProfile,trials:1}));assert.throws(()=>parseObservations('V,ratio\n10,1\n-10,2',10),/중복/)
})
