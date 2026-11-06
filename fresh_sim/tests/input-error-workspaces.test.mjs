import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
import{dom,FormDataMock}from'./fixtures/dom.mjs';
let serial=0;
async function workspace(kind,callback){
 const env=dom(kind),prior={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch,FormData:globalThis.FormData};globalThis.document=env.document;globalThis.window={};globalThis.FormData=FormDataMock;const requests=[];
 globalThis.fetch=async(url,options)=>{if(url==='/api/paper-figures')return{ok:true,json:async()=>[]};requests.push({url,options});throw Error('Unexpected request while invalid');};
 try{
  let helper=await readFile(new URL('../web/native-figures.mjs',import.meta.url),'utf8');helper=helper.replace("'./figure-chart.mjs'",JSON.stringify(new URL('../research/graph_validation/svg.mjs',import.meta.url).href));helper+='\n// error interaction '+serial++;
  const url='data:text/javascript;base64,'+Buffer.from(helper).toString('base64');let source=await readFile(new URL('../web/'+(kind==='local'?'app':kind)+'.mjs',import.meta.url),'utf8');
  for(const[from,to]of [["'./branching-presets.mjs'",new URL('../web/branching-presets.mjs',import.meta.url).href],["'./native-figures.mjs'",url],["'./paper-examples.mjs'",new URL('../web/paper-examples.mjs',import.meta.url).href],["'./structured-inputs.mjs'",new URL('../web/structured-inputs.mjs',import.meta.url).href],["'./input-errors.mjs'",new URL('../web/input-errors.mjs',import.meta.url).href]])source=source.replace(from,JSON.stringify(to));
  await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));await new Promise(r=>setTimeout(r,0));await callback({...env,$:s=>env.document.querySelector(s),requests,helpers:await import(url)});
 }finally{Object.assign(globalThis,prior);}
}
test('local calculate navigates to its exact missing legacy or configured parameter without dispatch',async()=>workspace('local',async({form,$,requests})=>{
 await form.fire('submit');assert.equal(form.elements.namedItem('electronA').getAttribute('aria-invalid'),'true');assert.match($('#error').textContent,/필수/);assert.equal(requests.length,0);
 const mode=$('#local-calculation-mode');mode.value='uniform_mixed';await mode.fire('change');await form.fire('submit');assert.equal(form.elements.namedItem('fieldMin').getAttribute('aria-invalid'),'true','binding label locates the exact reported field');assert.notEqual(form.elements.namedItem('electronA').getAttribute('aria-invalid'),'true');assert.equal(requests.length,0);
}));
test('path calculate marks exact missing rate and clears annotation after input edit',async()=>workspace('path',async({form,requests})=>{
 await form.fire('submit');const rate=form.elements.namedItem('rateElectron');assert.equal(rate.getAttribute('aria-invalid'),'true');assert.equal(requests.length,0);rate.value='1';await form.fire('input');assert.equal(rate.getAttribute('aria-invalid'),null);
}));
test('configured semantic error marks the specific hole exponent rather than both carriers',async()=>workspace('local',async({form,$,requests,helpers})=>{
 const mode=$('#local-calculation-mode');mode.value='uniform_mixed';await mode.fire('change');const c=JSON.parse(await readFile(new URL('../research/new_papers_review/cases.json',import.meta.url),'utf8')),input=helpers.localInputTemplate('uniform_mixed');input.branches[0]={name:'QW40',...c.mqw.QW40};Object.assign(input,{fieldMin:2e7,fieldMax:4e7,absorption:8e5});input.plot={title:'source parameter check',xLabel:'E',yLabel:'M',xMin:2e7,xMax:4e7,yMin:1,yMax:100};
 for(const b of helpers.localFigureBindings(input)){const n=form.elements.namedItem(b.name);if(b.type==='checkbox')n.checked=b.value;else n.value=b.value;}
 for(const[k,v]of Object.entries(input.plot))form.elements.namedItem('figurePlot.'+k).value=v;
 form.elements.namedItem('holeExponent').value='0';await form.fire('submit');assert.equal(form.elements.namedItem('holeExponent').getAttribute('aria-invalid'),'true');assert.notEqual(form.elements.namedItem('electronExponent').getAttribute('aria-invalid'),'true');assert.equal(requests.length,0);
}));
test('extended calculate marks scalar and empty-array regions from actual schema errors',async()=>workspace('advanced',async({$,requests})=>{
 await $('#advanced-run').fire('click');let marked=$('#advanced-fields').querySelector('.input-error-field');assert.equal(marked.dataset.path,'electron.A');assert.equal(requests.length,0);
 const model=$('#advanced-model');model.value='inverse';await model.fire('change');const width=$('#advanced-fields').all().find(n=>n.dataset.path==='width');width.value='0.000001';await width.fire('input');await $('#advanced-fields').all().find(n=>n.tag==='button'&&n.textContent==='행 삭제').fire('click');await $('#advanced-run').fire('click');const region=$('#advanced-fields').querySelector('.input-error-region');assert.equal(region.dataset.fieldPath,'rows');assert.equal(requests.length,0);
}));
