import test from 'node:test';import assert from 'node:assert/strict';import {Element} from './fixtures/dom.mjs';import {mountApp} from '../web/app.mjs';import {branchingExamples} from '../web/branching-presets.mjs';import {compute} from '../service.mjs';import {manufacturedTransport} from './fixtures/transport.mjs';
import {fullbandExamples,firstIonizationExamples,bulkTransportExamples,bulkSweepExamples} from '../web/fullband-presets.mjs';import {fullbandFixtures} from './fixtures/fullband.mjs';
import {responseExamples} from '../web/response-presets.mjs';
import {spadExamples} from '../web/spad-presets.mjs';
import {datasets,plotSegments} from '../web/app.mjs';
test('plots do not bridge censored values and CSV/table data retain row status and reason',()=>{const rows=[{field:1,value:1,status:'computed'},{field:2,value:null,status:'censored',reason:'runtime_limit'},{field:3,value:2,status:'computed'}];assert.equal(plotSegments(rows,'field','value').length,2);const d=datasets({profile:rows})[0];assert.ok(d.tableKeys.includes('status'));assert.ok(d.tableKeys.includes('reason'));assert.ok(!d.keys.includes('status'));assert.ok(datasets({profile:[{x:1,alphaPerCm:null,status:'censored'}]})[0].keys.includes('alphaPerCm'));});
test('Fig. 8 resume uses ordinary fields, distinct from a fresh calculation',()=>page(async({app,$,requests})=>{
 app.change('bulk_transport');
 $('examples').value='bulk_s14_hole_15ps';await $('examples').fire('change');
 const edit=async(k,v)=>{const f=$('fields').all().find(n=>n.dataset.path===k&&n.tag==='input');f.value=v;await f.fire('input');};
 await edit('maxTimeS','2e-15');await edit('warmupS','0');
 await $('resume-path').fire('click');
 assert.equal(requests.at(-1).resumePath,true);
 assert.equal(app.getResult().profile[0].status,'insufficient_intervals');
 assert.ok(app.getResult().diagnostics.checkpoint.key);
 await $('run').fire('click');assert.equal(requests.at(-1).resumePath,undefined);
 app.change('recurrence');assert.equal($('resume-path').hidden,true);
}));
test('resume button retries progressing time limits, and stops at a stationary checkpoint',async()=>{
 for(const advances of [[true,true],[false]]){
  let calls=0;
  await page(async({app,$,requests})=>{
   app.change('bulk_transport');$('examples').value='bulk_s14_hole_15ps';await $('examples').fire('change');
   await $('resume-path').fire('click');
   assert.equal(requests.length,advances[0]?3:1);
   assert.ok(requests.every(p=>p.resumePath));
   assert.equal($('resume-path').disabled,false);
  },p=>{
   const limited=calls<advances.length,advanced=advances[calls++];
   return {model:p.operation,input:p.input,status:limited?'censored_bulk_paths':'insufficient_bulk_intervals',
    profile:[{fieldVpm:p.input.fieldVpm,coefficientPerCm:null,censorReasons:limited?'runtime_limit':''}],
    diagnostics:{checkpoint:{advanced,generation:calls,resumedAtPs:0}}};
  });
 }
});
test('Fig. 8 interval table exposes measured distances in nm and completion state',()=>{
 const run={fieldVpm:8e7,replicas:[{complete:false,samples:[{eventTimePs:9,axialDistanceM:2e-9,driftDistanceM:-2e-9,travelDistanceM:9e-9}]}]};
 const result=datasets({input:{pathMeasurement:{}},runs:[run]});
 const row=result.find(d=>d.path==='intervalSamples').rows[0];
 assert.equal(row.axialNm,2);assert.equal(row.driftNm,-2);assert.equal(row.travelNm,9);assert.equal(row.complete,false);
});
test('first-II and bulk use editable ordinary fields with required-input focus and shared compute',()=>page(async({app,$,requests})=>{
 app.change('first_ionization');$('examples').value='first_gaas_s16_4';await $('examples').fire('change');assert.equal(requests.length,0);
 const field=path=>$('fields').all().find(e=>e.dataset.path===path&&['input','select'].includes(e.tag));
 const position=field('probePositionM');position.value='';await position.fire('input');await $('run').fire('click');assert.equal(requests.length,0);assert.equal(position.getAttribute('aria-invalid'),'true');
 for(const [k,v]of [['probePositionM',0],['widthM',1e-8],['fieldVpm',3e7],['trials',2]]){field(k).value=v;await field(k).fire('input');}for(const k of ['phonons','impactIonization']){field(k).value='false';await field(k).fire('change');}
 await $('run').fire('click');assert.equal(requests[0].operation,'first_ionization');assert.equal(app.getResult().summary.escapeProbability,1);assert.equal(field('maxParticles'),undefined);
 app.change('bulk_transport');$('examples').value='bulk_s16_electron';await $('examples').fire('change');field('phonons').value='false';await field('phonons').fire('change');field('fieldVpm').value=0;await field('fieldVpm').fire('input');field('trials').value=2;await field('trials').fire('input');await $('run').fire('click');assert.equal(requests[1].operation,'bulk_transport');assert.ok(Math.abs(app.getResult().summary.energy.mean-.01)<1e-12);assert.equal(field('widthM'),undefined);
}));
test('SPAD selection fills editable forms and Run plots bias and probability',()=>page(async({app,$,requests})=>{
 for(const example of [spadExamples()[0],...spadExamples().filter(e=>e.input.model==='spad_fb')]){
  const {model}=example.input,prior=requests.length;app.change(model);$('examples').value=example.id;await $('examples').fire('change');
  assert.equal(requests.length,prior);
  const field=k=>$('fields').all().find(e=>e.dataset.path===k&&['input','select'].includes(e.tag));
  field('trials').value='';await field('trials').fire('input');await $('run').fire('click');assert.equal(field('trials').getAttribute('aria-invalid'),'true');
  field('trials').value=2;await field('trials').fire('input');field('impactIonization').value='false';await field('impactIonization').fire('change');
  if(model==='spad_fb'){field('phonons').value='false';await field('phonons').fire('change');}
  await $('run').fire('click');assert.equal(requests.at(-1).operation,model);
  assert.equal(app.getResult().profile[0].pb,0);assert.equal($('x').value,'biasV');assert.equal($('y').value,'pb');assert.ok($('chart').querySelector('svg'));
 }
}));
test('internal-generation and measured EQE examples use ordinary editable inputs',()=>page(async({app,$,requests})=>{
 for(const e of [responseExamples()[0],responseExamples().at(-1)]){
   app.change(e.input.model);$('examples').value=e.id;await $('examples').fire('change');
   const name=e.input.model==='eqe_ratio'?'referenceV':'trials',field=$('fields').all().find(n=>n.dataset.path===name&&n.tag==='input');
   field.value=e.input.model==='eqe_ratio'?-15:50;await field.fire('input');await $('run').fire('click');
   assert.equal(requests.at(-1).operation,e.input.model);assert.ok(app.getResult().profile.length>0);
   assert.equal($('y').value,e.input.model==='eqe_ratio'?'eqeRatio':'M');
 }
}));
test('manual DOS toggle removes inactive split settings and restores the empirical input field',()=>page(async({app,$})=>{
 app.change('spad_fb');$('examples').value='dolgos_fb_55';await $('examples').fire('change');
 const toggle=()=>$('fields').all().find(n=>n.dataset.path==='dosKernel.enabled');
 let control=toggle();control.checked=true;await control.fire('change');
 assert.equal(JSON.parse($('input-preview').value).daughterDivisions,undefined);
 control=toggle();control.checked=false;await control.fire('change');
 assert.equal(JSON.parse($('input-preview').value).dosKernel,undefined);
 assert.ok($('fields').all().some(n=>n.dataset.path==='daughterDivisions'));
}));
test('Gamma and tagged path presets fill editable inputs and use the ordinary bulk and SPAD operations',()=>page(async({app,$,requests})=>{
 for(const id of ['bulk_s14_gamma_velocity','bulk_s14_paths_electron','bulk_s14_paths_hole','bulk_s14_hole_15ps','bulk_fig8_electron_50000000_15','bulk_fig8_hole_80000000_30','dolgos_gamma_fb_55']){
  const operation=id.startsWith('bulk')?'bulk_transport':'spad_fb';
  app.change(operation);$('examples').value=id;await $('examples').fire('change');
  const expected=[...bulkSweepExamples(),...spadExamples()].find(e=>e.id===id).input;
  assert.deepEqual(JSON.parse($('input-preview').value),expected);
 }
 assert.equal(requests.length,0);
 app.change('bulk_transport');$('examples').value='bulk_s14_paths_electron';await $('examples').fire('change');
 const field=k=>$('fields').all().find(n=>n.dataset.path===k&&['input','select'].includes(n.tag));
 for(const [k,v] of [['maxTimeS','2e-15'],['warmupS','0']]){field(k).value=v;await field(k).fire('input');}
 await $('run').fire('click');assert.equal(requests.length,1);assert.equal(app.getResult().status,'insufficient_bulk_intervals');
 assert.equal($('x').value,'inverseFieldCmPerV');assert.equal($('y').value,'coefficientPerCm');
 assert.ok(!$('chart').querySelector('svg'));
}));
async function page(fn,simulate=compute){const previous=globalThis.document,root=new Element('main'),requests=[];globalThis.document={createElement:t=>new Element(t),createElementNS:(ns,t)=>new Element(t),getElementById:()=>null};try{const app=await mountApp(root,{fetcher:async(path,o)=>{if(path==='/api/examples')return {json:async()=>[...branchingExamples(),...fullbandExamples(),...firstIonizationExamples(),...bulkTransportExamples(),...bulkSweepExamples(),...spadExamples(),...responseExamples()]};const p=JSON.parse(o.body);requests.push(p);try{return {ok:true,json:async()=>simulate(p)};}catch(e){return {ok:false,json:async()=>({error:e.message})};}}});await fn({app,root,requests,$:id=>root.querySelector('#'+id)});}finally{globalThis.document=previous;}}
test('source selection fills ordinary fields, only Run computes, and saved record keeps executed input',()=>page(async({app,$,requests,root})=>{const picker=$('examples');picker.value='gan_check_e';await picker.fire('change');assert.equal(requests.length,0);const grid=$('fields').all().find(e=>e.dataset.path==='gridPoints'&&e.tag==='input');grid.value=5;await grid.fire('input');await $('run').fire('click');assert.equal(requests.length,1);assert.equal(requests[0].input.gridPoints,5);assert.ok($('chart').querySelector('svg'));grid.value=9;await grid.fire('input');assert.equal(app.getRunRecord().request.input.gridPoints,5);assert.equal(app.getResult().probe.M,compute(requests[0]).probe.M);const ids=root.all().map(n=>n.id).filter(Boolean);assert.equal(new Set(ids).size,ids.length);}));
test('missing exponent focuses error and model drafts/outputs survive mode switches',()=>page(async({app,$,requests})=>{$('examples').value='gan_check_e';await $('examples').fire('change');const exponent=$('fields').all().find(e=>e.dataset.path==='electron.exponent'&&e.tag==='input');exponent.value='';await exponent.fire('input');await $('run').fire('click');assert.equal(requests.length,0);assert.equal(exponent.getAttribute('aria-invalid'),'true');app.change('transport');assert.equal(JSON.parse($('input-preview').value).transport.electron.massKg,'');app.change('recurrence');assert.equal(JSON.parse($('input-preview').value).electron.exponent,'');}));
test('source component example is separate from transport and refuses near-threshold daughters',()=>page(async({app,$,requests})=>{app.change('components');$('examples').value='dolgos2012';await $('examples').fire('change');await $('run').fire('click');assert.equal(requests[0].operation,'components');assert.equal(app.getResult().probe.energyResidualEv,0);assert.equal(app.getResult().probe.M,undefined);assert.ok($('numbers').textContent.includes('이온화율'));}));
test('imported transport inputs and portable kernel use separate operations without typing JSON',()=>page(async({app,$,requests})=>{app.change('transport');const input=manufacturedTransport();$('load-input').files=[{size:500,text:async()=>JSON.stringify(input)}];await $('load-input').fire('change');await $('run').fire('click');assert.equal(requests[0].operation,'transport');assert.ok(app.getResult().kernelBundle);assert.equal(app.getResult().probe,undefined);const bundle=structuredClone(app.getResult().kernelBundle);app.change('kernel');$('load-kernel').files=[{size:500,text:async()=>JSON.stringify(bundle)}];await $('load-kernel').fire('change');await $('run').fire('click');assert.equal(requests[1].operation,'kernel');assert.ok(Math.abs(app.getResult().probe.M-1)<1e-12);}));
test('full-band preset edits ordinary fields and uses the worker request contract without precomputed output',()=>page(async({app,$,requests})=>{app.change('fullband');$('examples').value='gaas_s16_4';await $('examples').fire('change');assert.equal(requests.length,0);assert.ok(Math.abs(JSON.parse($('input-preview').value).fieldVpm/5.2e7-1)<1e-14);$('load-input').files=[{size:1000,text:async()=>JSON.stringify(fullbandFixtures()[0].input)}];await $('load-input').fire('change');const width=$('fields').all().find(e=>e.dataset.path==='widthM'&&e.tag==='input');assert.ok(width);$('maxIterations').value='';await $('run').fire('click');assert.equal(requests[0].operation,'fullband');assert.equal(requests[0].input.materialId,'gaas_n7');assert.equal(app.getResult().diagnostics.engine,'periodic_3D_Ek_tetrahedra');assert.ok($('chart').querySelector('svg'));assert.equal(app.getResult().diagnostics.graphReproduced,false);$('maxIterations').value=2000;const training=$('fields').all().find(e=>e.dataset.path==='kernelTraining'&&e.tag==='select');training.value='true';await training.fire('change');const required=$('fields').all().find(e=>e.dataset.path==='kernelSpacePoints'&&e.tag==='input');assert.ok(required);await $('run').fire('click');assert.equal(requests.length,1);assert.equal(required.getAttribute('aria-invalid'),'true');const off=$('fields').all().find(e=>e.dataset.path==='kernelTraining'&&e.tag==='select');off.value='false';await off.fire('change');assert.equal(JSON.parse($('input-preview').value).kernelSpacePoints,undefined);}));
