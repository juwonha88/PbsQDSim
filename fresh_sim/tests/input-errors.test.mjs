import test from'node:test';import assert from'node:assert/strict';
import{Element,dom}from'./fixtures/dom.mjs';
import{InputErrorNavigator,fieldError}from'../web/input-errors.mjs';
import{StructuredInputEditor}from'../web/structured-inputs.mjs';
async function setup(callback){const prev=globalThis.document,env=dom('local');globalThis.document=env.document;try{await callback(env);}finally{globalThis.document=prev;}}
test('validation highlights exact field, expands details and moves instantly with accessible inline text',async()=>setup(async({form})=>{
 const details=new Element('details'),label=new Element('label'),input=new Element('input');input.name='sample.width';input.required=true;details.append(label);label.append(input);form.append(details);
 const calls=[];input.scrollIntoView=o=>calls.push(['scroll',o]);input.focus=o=>calls.push(['focus',o]);let summary='';const nav=new InputErrorNavigator(form,{onSummary:s=>summary=s});
 nav.show(fieldError('필수입니다. 값을 입력하세요.',['sample.width']));assert.equal(details.open,true);assert.equal(input.getAttribute('aria-invalid'),'true');assert.ok(input.className.includes('input-error-field'));assert.match(form.querySelector('.input-inline-error').textContent,/필수입니다/);assert.equal(summary,'필수입니다. 값을 입력하세요.');assert.deepEqual(calls,[['scroll',{behavior:'instant',block:'center',inline:'nearest'}],['focus',{preventScroll:true}]]);
 await form.fire('input');assert.equal(input.getAttribute('aria-invalid'),null);assert.equal(form.querySelector('.input-inline-error'),null);
}));
test('native invalid capture marks every missing field but focuses first only',async()=>setup(async({form})=>{
 const first=form.elements.namedItem('electronA'),second=form.elements.namedItem('holeA'),calls=[];first.required=second.required=true;first.validity=second.validity={valueMissing:true};first.scrollIntoView=()=>calls.push('first');second.scrollIntoView=()=>calls.push('second');
 new InputErrorNavigator(form);let prevented=0;for(const target of [first,second])form.dispatchEvent({type:'invalid',target,preventDefault(){prevented++;}});
 assert.equal(prevented,2);assert.deepEqual(calls,['first']);assert.equal(first.getAttribute('aria-invalid'),'true');assert.equal(second.getAttribute('aria-invalid'),'true');await Promise.resolve();
}));
test('nested missing array navigates to its region and add-row action rather than another required field',async()=>setup(async({body})=>{
 const fields=new Element('div');body.append(fields);const editor=new StructuredInputEditor(fields);editor.load({model:'inverse',width:1e-6,rows:[]});let error;try{editor.read();}catch(e){error=e;}assert.ok(error);const nav=new InputErrorNavigator(fields,{model:()=> 'inverse'});assert.equal(nav.show(error),true);const region=fields.querySelector('.input-error-region');assert.equal(region.dataset.fieldPath,'rows');assert.match(fields.querySelector('.input-inline-error').textContent,/행|필수|입력/);assert.notEqual(fields.querySelector('input')?.getAttribute('aria-invalid'),'true');
}));
test('exclusive source errors target choice selector and explain conflict',async()=>setup(async({body})=>{
 const fields=new Element('div');body.append(fields);const editor=new StructuredInputEditor(fields);editor.load({model:'dd',mobilityElectron:[1],mobilityHole:[1]});const nav=new InputErrorNavigator(fields,{model:()=> 'dd'});nav.show(new Error('입력 이동도: 두 입력 방식을 동시에 지정할 수 없습니다.'));const marked=fields.querySelector('.input-error-field');assert.equal(marked.tag,'select');assert.match(marked.dataset.path,/choice_.*이동도/);assert.match(fields.querySelector('.input-inline-error').textContent,/중복 작성 불가/);
}));
test('duplicate names mark both conflicting entries, while network errors do not mark required fields',async()=>setup(async({form})=>{
 for(let i=0;i<2;i++){const n=new Element('input');n.name='figure.name.'+i;n.value='same';form.append(n);}const nav=new InputErrorNavigator(form);nav.show(new Error('빈 이름 또는 중복 곡선 이름을 확인하세요.'));const marked=form.querySelectorAll('.input-error-field');assert.equal(marked.length,2);assert.ok(marked.every(n=>n.name.startsWith('figure.name.')));nav.show(new Error('Failed to fetch'));assert.equal(form.querySelectorAll('.input-error-field').length,0);
}));
test('plot-range validation marks editable bounds and nested core leaf errors find repeated case fields',async()=>setup(async({form})=>{
 for(const key of ['xMin','xMax','yMin','yMax']){const n=new Element('input');n.name='figurePlot.'+key;n.value='0';form.append(n);}const nav=new InputErrorNavigator(form);nav.show(new Error('그래프 범위와 로그축의 양수 조건을 확인하세요.'));assert.equal(form.querySelectorAll('.input-error-field').length,4);
 for(let i=0;i<2;i++){const n=new Element('input');n.dataset.path='cases.'+i+'.input.gridPoints';n.value='2000';form.append(n);}nav.show(new Error('gridPoints: 5–1601 사이 정수입니다.'));assert.equal(form.querySelectorAll('.input-error-field').length,2);
}));
