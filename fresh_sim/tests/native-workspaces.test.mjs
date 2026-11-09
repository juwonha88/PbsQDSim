import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {dom,FormDataMock} from './fixtures/dom.mjs';import {paperFigures} from '../paper-figures.mjs';import {compute} from '../service.mjs';import {syntheticExamples} from './fixtures/synthetic-models.mjs';
let serial=0;
async function workspace(kind,callback){
 const catalog=await paperFigures(),env=dom(kind),previous={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,FormData:globalThis.FormData},requests=[];
 globalThis.document=env.document;globalThis.window={};globalThis.FormData=FormDataMock;
 globalThis.fetch=async(url,options)=>{
  if(url==='/api/paper-figures')return{ok:true,json:async()=>structuredClone(catalog)};
  if(url==='/api/run'){const input=JSON.parse(options.body);requests.push(input);return{ok:true,json:async()=>compute(input)};}
  throw Error('Unexpected request: '+url);
 };
 try{
  let helper=await readFile(new URL('../web/native-figures.mjs',import.meta.url),'utf8');helper=helper.replace("'./figure-chart.mjs'",JSON.stringify(new URL('../research/graph_validation/svg.mjs',import.meta.url).href));helper+='\n// test instance '+serial++;
  const helperURL='data:text/javascript;base64,'+Buffer.from(helper).toString('base64');
  let source=await readFile(new URL('../web/'+(kind==='local'?'app':kind)+'.mjs',import.meta.url),'utf8');source=source.replace("'./branching-presets.mjs'",JSON.stringify(new URL('../web/branching-presets.mjs',import.meta.url).href)).replace("'./native-figures.mjs'",JSON.stringify(helperURL)).replace("'./paper-examples.mjs'",JSON.stringify(new URL('../web/paper-examples.mjs',import.meta.url).href)).replace("'./structured-inputs.mjs'",JSON.stringify(new URL('../web/structured-inputs.mjs',import.meta.url).href)).replace("'./input-errors.mjs'",JSON.stringify(new URL('../web/input-errors.mjs',import.meta.url).href));
  await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));await new Promise(resolve=>setTimeout(resolve,0));
  await callback({...env,requests,$:s=>env.document.querySelector(s),helpers:await import(helperURL)});
 }finally{Object.assign(globalThis,previous);}
}
test('original local input form fills every registered Figure, selects tabs/axes, and only runs on its original submit',async()=>{
 await workspace('local',async({form,$,requests})=>{
  const picker=$('.native-figure-picker select');assert.equal(picker.options.length,19);await $('#demo').fire('click');assert.equal(picker.closest('.native-figure-picker').hidden,false);assert.equal(requests.length,0);
  for(const preset of (await paperFigures()).filter(e=>e.available&&e.input.model==='paper_figure'&&!['path','gain_from_field'].includes(e.input.kind))){
   const before=requests.length;picker.value=preset.id;await picker.fire('change');assert.equal(requests.length,before,'selection must not execute');
   const names=form.all().filter(n=>n.name&&!n.disabled).map(n=>n.name);assert.equal(names.length,new Set(names).size,'active input names are unique');
   assert.equal(form.elements.namedItem('points').value,String(preset.input.points));assert.equal(form.elements.namedItem('figurePlot.xLabel').value,preset.input.plot.xLabel);
   const tab=preset.input.kind==='noise'?'noise':['electron_gain','uniform_gain'].includes(preset.input.kind)?'gain':'coefficients';assert.equal($('#tab-'+tab).getAttribute('aria-selected'),'true');
   if(preset.input.kind==='coefficients'){assert.equal(form.elements.namedItem('electronA').value,String(preset.input.branches[0].parameters.A));assert.equal(form.elements.namedItem('width').disabled,true);}
   await form.fire('submit');assert.equal(requests.length,before+1);assert.deepEqual(compute(requests.at(-1)).series,compute(preset.input).series);assert.ok($('#chart img'));assert.ok($('#trace .trace-step'));
  }
  picker.value='ganI_fig11';await picker.fire('change');const A=form.elements.namedItem('electronA');A.value=Number(A.value)*2;await form.fire('input');await form.fire('submit');assert.equal(requests.at(-1).branches[0].parameters.A,4.0992e8);
  picker.value='';await picker.fire('change');assert.equal(form.elements.namedItem('electronA').value,String(4.0992e8),'clearing provenance must retain configured inputs');const mode=$('#local-calculation-mode');mode.value='local';await mode.fire('change');assert.equal(form.elements.namedItem('width').disabled,false);assert.equal(form.elements.namedItem('width').required,true);
  const old=syntheticExamples().fit.base,values={electronA:old.electron.A,electronEcrit:old.electron.Ecrit,electronExponent:old.electron.exponent,holeA:old.hole.A,holeEcrit:old.hole.Ecrit,holeExponent:old.hole.exponent};for(const k of ['width','fieldMin','fieldMax','points','probeField','voltageMin','voltageMax'])values[k]=old[k];for(const [k,v]of Object.entries(values))form.elements.namedItem(k).value=v;
  await form.fire('submit');assert.equal(requests.at(-1).model,'local');assert.ok($('#chart svg'),'manual local workflow is retained');
  const axes=$('#local-custom-axes');axes.checked=true;await axes.fire('change');for(const[k,v]of Object.entries({title:'manual axes',xLabel:'E [V/m]',yLabel:'alpha,beta [m^-1]',xMin:1e7,xMax:4e7,yMin:1,yMax:1e7,logX:false,logY:true})){const n=form.elements.namedItem('figurePlot.'+k);if(n.type==='checkbox')n.checked=v;else n.value=v;}
  await form.fire('submit');assert.equal(requests.at(-1).model,'local');assert.ok($('#chart img'),'manual local axes use the same plotting controls as Figures');
 });
});
test('original path form fills physical values and signed Figure settings then submits the original path model',async()=>{
 await workspace('path',async({form,$,requests})=>{
  const picker=$('.native-figure-picker select');assert.equal(picker.options.length,2);await $('#path-demo').fire('click');assert.equal(picker.closest('.native-figure-picker').hidden,false);picker.value='ganII_fig6';await picker.fire('change');assert.equal(requests.length,0);
  assert.equal(form.elements.namedItem('deadElectron').value,'8.75e-9');assert.equal($('#path-coordinate').value,'signed');assert.equal(form.elements.namedItem('width').value,'');assert.equal(form.elements.namedItem('width').required,false);
  await form.fire('submit');assert.equal(requests[0].model,'path');assert.equal(requests[0].width,undefined);assert.ok($('#path-pdf-chart img'));assert.ok($('#path-cdf-chart svg'));
  form.elements.namedItem('rateElectron').value=1e7;await form.fire('input');await form.fire('submit');assert.equal(requests[1].rateElectron,1e7);
  form.elements.namedItem('figurePlot.logY').checked=true;await form.fire('submit');assert.equal(requests.length,2);assert.equal($('#path-error').hidden,false,'invalid logarithmic bounds do not generate a NaN chart');
  picker.value='';await picker.fire('change');assert.equal($('#path-coordinate').value,'signed','source selection does not gate signed coordinates');
  form.elements.namedItem('figurePlot.logY').checked=false;await form.fire('submit');assert.equal(requests.length,3);assert.equal(requests.at(-1).trials,undefined);
  const mc=$('#path-mc-enabled');mc.checked=true;await mc.fire('change');assert.equal(form.elements.namedItem('seed').required,true);await form.fire('submit');assert.equal(requests.length,3,'incomplete MC rejected before dispatch');
  for(const[k,v]of Object.entries({width:1e-9,trials:2,seed:1,maxEvents:2}))form.elements.namedItem(k).value=v;
  await form.fire('submit');assert.equal(requests.length,4);assert.equal(requests.at(-1).trials,2);
  mc.checked=false;await mc.fire('change');await form.fire('submit');assert.equal(requests.length,5);assert.equal(requests.at(-1).trials,undefined,'disabled stale MC inputs are not submitted');
 });
});

test('manual modes expose the same Figure parameters, preserve drafts and reject duplicates before dispatch',async()=>{
 await workspace('local',async({form,$,requests,helpers})=>{
  const mode=$('#local-calculation-mode');mode.value='uniform_mixed';await mode.fire('change');
  assert.equal(form.elements.namedItem('electronExponent').value,'','missing material exponent is not synthesized');await form.fire('submit');assert.equal(requests.length,0);
  const source=structuredClone((await paperFigures()).find(p=>p.id==='mqw_fig5_mixed').input);source.branches=source.branches.slice(0,1);
  for(const b of helpers.localFigureBindings(source)){const n=form.elements.namedItem(b.name);assert.ok(n,b.name);if(b.type==='checkbox')n.checked=b.value;else n.value=b.value;}
  for(const[k,v]of Object.entries(source.plot)){const n=form.elements.namedItem('figurePlot.'+k);if(n){if(n.type==='checkbox')n.checked=v;else n.value=v;}}
  await form.fire('submit');assert.equal(requests.length,1);assert.deepEqual(compute(requests[0]).series,compute(source).series);
  form.elements.namedItem('figure.illumination').value='hole_side';await form.fire('submit');assert.equal(requests.at(-1).illumination,'hole_side');assert.notDeepEqual(compute(requests[0]).series,compute(requests[1]).series);
  mode.value='noise';await mode.fire('change');mode.value='uniform_mixed';await mode.fire('change');assert.equal(form.elements.namedItem('figure.illumination').value,'hole_side');assert.equal(form.elements.namedItem('electronExponent').value,'1.86');
  const count=$('#local-curve-count');count.value='2';await count.fire('change');assert.equal(form.elements.namedItem('figure.1.electron.A').value,'');
  form.elements.namedItem('figure.name.1').value=form.elements.namedItem('figure.name.0').value;
  const before=requests.length;await form.fire('submit');assert.equal(requests.length,before,'blank new branch rejected');
  const fresh=helpers.localInputTemplate('uniform_mixed',2);fresh.branches[1]=structuredClone(source.branches[0]);fresh.branches[1].name=source.branches[0].name;
  for(const b of helpers.localFigureBindings(fresh).filter(b=>b.path[0]==='branches'&&b.path[1]===1)){const n=form.elements.namedItem(b.name);n.value=b.value;}
  await form.fire('submit');assert.equal(requests.length,before,'duplicate names rejected before dispatch');assert.match($('#error').textContent,/중복/);
  mode.value='local';await mode.fire('change');assert.equal(count.disabled,true,'inactive count cannot block native validation');
 });
});
test('original extended workspace loads the source-field Figure, chooses graph settings, and uses its existing run button',async()=>{
 await workspace('advanced',async({$,requests})=>{
  const picker=$('.native-figure-picker select');assert.equal(picker.options.length,5);await $('#advanced-load-example').fire('click');assert.equal(picker.closest('.native-figure-picker').hidden,false);picker.value='ganII_fig7';await picker.fire('change');assert.equal(requests.length,0);
  const input=JSON.parse($('#advanced-input').value);assert.equal($('#advanced-model').value,input.model);assert.equal(input.cases[2].input.gridPoints,801);assert.equal($('#advanced-log').checked,true);assert.equal($('#advanced-x-label').value,'Reverse bias [V]');assert.equal($('#advanced-figure-mode').value,'figure');
  await $('#advanced-run').fire('click');assert.equal(requests.length,1);assert.equal(requests[0].kind,'gain_from_field');assert.ok($('#advanced-chart img'));assert.equal($('#advanced-figure-mode').value,'figure');assert.ok($('#advanced-trace .trace-step'));
 });
});

test('extended manual fields generate the execution input and JSON preview cannot override them',async()=>{
 await workspace('advanced',async({$,requests})=>{
  assert.ok($('#advanced-load-example').closest('.panel-top'),'Figure picker shares the input-panel header structure');assert.ok($('#advanced-run').closest('.run-area'),'execution actions use the common input-panel footer');assert.ok($('#advanced-run').closest('.input-panel'),'extended inputs use the shared input panel');assert.ok($('#advanced-model').closest('fieldset'),'model selection is a normal configuration fieldset');
  assert.equal($('#advanced-input').readOnly,true);await $('#advanced-run').fire('click');assert.equal(requests.length,0,'blank required fields rejected');
  const q=(await paperFigures()).find(p=>p.id==='mqw_fig6_QW40').input;
  const expected={model:'coefficients',electron:q.branches[0].parameters,hole:q.branches[1].parameters,fieldMin:q.fieldMin,fieldMax:q.fieldMax,probeField:3e7,points:51};
  const set=async(path,value)=>{const n=$('#advanced-fields').all().find(n=>n.dataset.path===path&&n.tag==='input');assert.ok(n,path);n.value=value;await n.fire('input');};
  for(const[carrier,p]of Object.entries({electron:expected.electron,hole:expected.hole}))for(const[k,v]of Object.entries(p))await set(carrier+'.'+k,v);
  for(const k of ['fieldMin','fieldMax','probeField','points'])await set(k,expected[k]);
  assert.deepEqual(JSON.parse($('#advanced-input').value),expected);await $('#advanced-run').fire('click');assert.deepEqual(requests[0],expected);
  $('#advanced-input').value='{"model":"coefficients","electron":{"A":999}}';await $('#advanced-run').fire('click');assert.deepEqual(requests[1],expected,'read-only preview is never an alternate input source');
  const select=$('#advanced-model');select.value='device';await select.fire('change');select.value='coefficients';await select.fire('change');assert.deepEqual(JSON.parse($('#advanced-input').value),expected,'model drafts remain independent');
 });
});

test('conditional paper attempts use common fields, editable boundaries and an explicit warning badge',async()=>{
 await workspace('advanced',async({$,requests})=>{
  const picker=$('.native-figure-picker select');picker.value='low_noise_fig2b_attempt';await picker.fire('change');assert.equal($('#advanced-model').value,'depletion_apd');assert.equal(requests.length,0);
  const before=JSON.parse($('#advanced-input').value);assert.equal(before.branches[0].absorptionMInv,undefined);await $('#advanced-run').fire('click');assert.equal(requests.length,1);assert.equal(requests[0].model,'depletion_apd');assert.ok($('#advanced-chart img'));assert.match($('#advanced-status').textContent,/조건부/);
  const boundary=$('#advanced-fields').all().find(n=>n.dataset.path==='branches.0.boundaryMode');boundary.value='specified_built_in';await boundary.fire('change');const draft=JSON.parse($('#advanced-input').value);assert.equal(draft.branches[0].capacitanceAtZeroF,undefined);assert.equal(draft.branches[0].builtInVoltageV,'');
  await $('#advanced-run').fire('click');assert.equal(requests.length,1,'missing explicit built-in is highlighted before dispatch');
  const leaf=$('#advanced-fields').all().find(n=>n.dataset.path==='branches.0.builtInVoltageV');assert.equal(leaf.getAttribute('aria-invalid'),'true');leaf.value=before.branches[0].capacitanceAtZeroF>0?1.35:1;await leaf.fire('input');await $('#advanced-run').fire('click');assert.equal(requests.length,2);assert.equal(requests.at(-1).branches[0].builtInVoltageV,1.35);
  const observable=$('#advanced-fields').all().find(n=>n.dataset.path==='observable');observable.value='photocurrent';await observable.fire('change');const current=JSON.parse($('#advanced-input').value);assert.equal(current.plot.yLabel,'Current [A]');assert.equal(current.plot.yMin,'','old dimensionless M range must not become a current range');assert.equal(current.branches[0].absorptionMInv,'','new optical parameters remain required and unguessed');
 });
});
test('the page loads only the existing workspaces, without a separate Figure calculator',async()=>{
 const html=await readFile(new URL('../web/index.html',import.meta.url),'utf8');assert.ok(!html.includes('src="/figures.mjs"'));assert.ok(html.includes('src="/app.mjs"'));assert.ok(html.includes('src="/path.mjs"'));assert.ok(html.includes('src="/advanced.mjs"'));
});

test('separate fourth workspace fills, edits and runs branching without mutating the third workspace',async()=>{
 await workspace('advanced',async({$,requests})=>{
  assert.ok($('#branching-workbench'));assert.ok($('#advanced-workbench'));assert.ok(!$('#advanced-model').options.some(o=>o.value==='branching'));assert.equal($('#advanced-branching-fixture'),null);const thirdModel=$('#advanced-model');thirdModel.value='nonlocal';await thirdModel.fire('change');const oldDraft=$('#advanced-input').value,oldStatus=$('#advanced-status').textContent;const ids=[$('#advanced-workbench'),$('#branching-workbench')].flatMap(n=>n.all()).map(n=>n.id).filter(Boolean);assert.equal(new Set(ids).size,ids.length,'workspaces have unique DOM IDs');await $('#branching-branching-fixture').fire('click');assert.equal($('#advanced-input').value,oldDraft);assert.equal(requests.length,0);assert.equal($('#branching-model').value,'branching');assert.equal(JSON.parse($('#branching-input').value).gridPoints,201);
  const grid=$('#branching-fields').all().find(n=>n.dataset.path==='gridPoints'&&n.tag==='input');grid.value=5;await grid.fire('input');
  await $('#branching-run').fire('click');assert.equal(requests.length,1);assert.equal(requests[0].gridPoints,5);assert.equal(requests[0].model,'branching');assert.ok($('#branching-chart svg'));assert.equal($('#branching-x').value,'step');assert.match($('#branching-status').textContent,/격자/);
  const backend=$('#branching-fields').all().find(n=>n.dataset.path==='backend');backend.value='effective_mc';await backend.fire('change');const payload=JSON.parse($('#branching-input').value);assert.equal(payload.electron,undefined);assert.equal(payload.refine,undefined);assert.equal(payload.transport.electron.massKg,'');
  await $('#branching-run').fire('click');assert.equal(requests.length,1,'missing MC material blocks dispatch');assert.ok($('#branching-fields').all().some(n=>n.getAttribute('aria-invalid')==='true'));assert.equal($('#advanced-input').value,oldDraft);assert.equal($('#advanced-model').value,'nonlocal');assert.equal($('#advanced-status').textContent,oldStatus);assert.equal($('#advanced-error').hidden,true);
 });
});

test('fourth example selector fills source conditions without executing and ordinary Run uses edits',async()=>{
 await workspace('advanced',async({$,requests})=>{
  const picker=$('#branching-example-select');assert.ok(picker);assert.equal(picker.options.filter(o=>o.value&&!o.disabled).length,6);assert.equal($('#advanced-example-select'),null);
  const old=$('#advanced-input').value;picker.value='gan_check_h';await picker.fire('change');assert.equal(requests.length,0);assert.equal(JSON.parse($('#branching-input').value).injection.kind,'hole');
  picker.value='gan_check_pair';await picker.fire('change');const pair=JSON.parse($('#branching-input').value);assert.deepEqual(pair.injection,{kind:'pair',position:5e-8});
  picker.value='gan_fig7_80v';await picker.fire('change');const original=JSON.parse($('#branching-input').value);assert.equal(original.fieldProfile.length,461);assert.equal(original.refine,true);assert.equal(original.fieldProfile.at(-1).x,4.6e-7);assert.ok($('#branching-example-source').textContent.includes('Fig.7'));assert.equal(requests.length,0);
  const grid=$('#branching-fields').all().find(n=>n.dataset.path==='gridPoints'&&n.tag==='input');grid.value=101;await grid.fire('input');assert.equal($('#branching-example-source').dataset.modified,'true');await $('#branching-run').fire('click');assert.equal(requests.length,1);assert.equal(requests[0].gridPoints,101);assert.deepEqual(requests[0].fieldProfile,original.fieldProfile);assert.ok($('#branching-chart svg'));
  const payload=$('#branching-input').value;picker.value='';await picker.fire('change');assert.equal($('#branching-input').value,payload);assert.equal($('#advanced-input').value,old);assert.equal(requests.length,1);
 });
});
