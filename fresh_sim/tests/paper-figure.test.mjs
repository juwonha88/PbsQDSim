import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {paperFigures} from '../paper-figures.mjs';import {compute} from '../service.mjs';
test('Figure catalog exposes source-only editable inputs and represents all audited Figures',async()=>{
 const all=await paperFigures();assert.equal(all.length,70);assert.equal(new Set(all.map(x=>x.id)).size,70);assert.equal(all.filter(x=>x.available).length,23);
 for(const e of all){assert.ok(e.note);assert.ok(e.sourceImage);if(e.available){assert.ok(['paper_figure','depletion_apd'].includes(e.input.model));assert.ok(e.input.plot);if(e.input.model==='depletion_apd')assert.equal(e.validationStatus,'conditional_attempt');}else assert.equal(e.input,null);}
 const gain=all.find(e=>e.id==='ganII_fig7');assert.deepEqual(gain.input.cases.map(c=>c.input.gridPoints),[201,201,801]);
 const before=structuredClone(all[0].input),r=compute(all[0].input);assert.deepEqual(all[0].input,before);assert.equal(r.series[0].rows[0].y,65559.92421680714);
 const modified=structuredClone(before);modified.branches[0].parameters.A*=2;const changed=compute(modified);assert.equal(changed.series[0].rows[0].y,2*r.series[0].rows[0].y);
 const path=compute(all.find(e=>e.id==='ganII_fig6').input);assert.ok(path.series[0].rows[0].x<0);assert.ok(path.series[1].rows.at(-1).x>0);
});
test('Figure API executes all twenty-three presets through workers, including explicitly conditional attempts',async()=>{
 const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe','ipc']});
 try{
  const port=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),8000);child.once('message',m=>{clearTimeout(t);resolve(m.port);});child.once('error',reject);});const base=`http://127.0.0.1:${port}`,all=await(await fetch(base+'/api/paper-figures')).json();
  for(const route of ['/native-figures.mjs','/figure-chart.mjs','/structured-inputs.mjs','/input-errors.mjs'])assert.equal((await fetch(base+route)).status,200);
  assert.equal((await fetch(base+'/api/paper-figure-source/not-an-id')).status,400);
  for(const e of all.filter(x=>x.available)){
   const image=await fetch(base+'/api/paper-figure-source/'+e.id);assert.equal(image.headers.get('content-type'),'image/png');assert.equal(image.status,200);
   const response=await fetch(base+'/api/run',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(e.input)});assert.equal(response.status,200,e.id);
   const result=await response.json();assert.equal(result.model,e.input.model);assert.ok(result.run.implementationSHA256);assert.deepEqual(result.input,e.input);assert.ok(result.series.length);assert.ok(result.trace.length);
   if(e.id==='ganII_fig7'){assert.equal(result.details[2].result.status,'converged');assert.ok(Math.abs(result.series[0].rows[2].y-18.13065490660879)<1e-10);}
  }
 }finally{child.kill();}
});
