// Manufactured UI regression inputs only; never public physical examples.
import test from 'node:test';import assert from 'node:assert/strict';
import {StructuredInputEditor,modelTemplate,modelSchema,validateStructuredInput,parseUniqueJson}from'../web/structured-inputs.mjs';
import{Element}from'./fixtures/dom.mjs';import{syntheticExamples}from'./fixtures/synthetic-models.mjs';import{manufacturedDd,manufacturedOptics,manufacturedTransient}from'./fixtures/semiconductor.mjs';import{paperFigures}from'../paper-figures.mjs';
async function editor(value,callback){const before=globalThis.document;globalThis.document={createElement:t=>new Element(t)};const host=new Element('div'),e=new StructuredInputEditor(host);try{e.load(value);await callback(e,host,(path,tag)=>host.all().find(n=>n.dataset?.pointer===JSON.stringify(path)&&(!tag||n.tag===tag)));}finally{globalThis.document=before;}}
test('every manual model has a blank field template without physical constants',async()=>{
 for(const model of ['coefficients','nonlocal','device','coupled','dd','optics','photodiode','transient','circuit','contacts','conditions','energy','inverse','sweep','fit','compare','paper_figure','depletion_apd'])await editor(modelTemplate(model),(e,host)=>{assert.equal(e.snapshot().model,model);assert.throws(()=>e.read(),undefined,model+' must not run missing values');assert.ok(host.children.length);const values=[];const walk=v=>{if(typeof v==='number')values.push(v);else if(v&&typeof v==='object')Object.values(v).forEach(walk);};walk(e.snapshot());assert.deepEqual(values,[],model+' must not supply synthetic material numbers');});
 assert.ok(modelSchema('sweep').fields.base.models.includes('local'));assert.ok(modelSchema('sweep').fields.base.models.includes('path'));
});
test('all source Figures use the same field editor and round-trip exact values',async()=>{
 for(const preset of(await paperFigures()).filter(p=>p.available))await editor(preset.input,(e,host)=>{assert.deepEqual(e.read(),preset.input,preset.id);assert.deepEqual(e.snapshot(),preset.input);const controls=host.all().filter(n=>['input','select','textarea'].includes(n.tag));const pointers=controls.map(n=>n.dataset.pointer);assert.equal(new Set(pointers).size,pointers.length,preset.id+' control paths are unique');});
});
test('valid inputs across all existing physics models retain zero false null and absent optional fields',async()=>{
 const samples=syntheticExamples();samples.coupled=structuredClone(samples.coupled);delete samples.coupled.avalanche.fieldProfile;delete samples.coupled.avalanche.mc.velocityElectron;delete samples.coupled.avalanche.mc.velocityHole;
 Object.assign(samples,{dd:manufacturedDd(),optics:manufacturedOptics(),transient:manufacturedTransient(),circuit:{model:'circuit',timeSeconds:[0,1],sourceVoltageV:[0,0],prescribedDeviceCurrentA:[0,0],seriesResistanceOhm:1,parallelCapacitanceF:1,shuntConductanceS:0,initialVoltageV:0,interpolation:'linear',measurement:{mode:'none'}},contacts:{model:'contacts',contact:{temperatureK:300,Nc_m3:1e24,Nv_m3:1e24,bandgapEv:1,electronBarrierEv:.4,holeBarrierEv:.6,exchange:{mode:'surface_velocity',electron_m_s:0,hole_m_s:0}}},conditions:{model:'conditions',trap:{temperatureK:300,ni_m3:1e10,trapEnergyFromIntrinsicEv:0,captureElectron_m3_s:0,captureHole_m3_s:0}}});
 const photo={model:'photodiode',dd:manufacturedDd(),optics:manufacturedOptics(),normalization:{primarySource:'none',convention:'signed'}};delete photo.dd.generation;samples.photodiode=photo;
 for(const[k,p]of Object.entries(samples))await editor(p,e=>assert.deepEqual(e.read(),p,k));
});
test('strict import rejects duplicate and unsafe names instead of silently overwriting fields',()=>{
 assert.throws(()=>parseUniqueJson('{"model":"coefficients","electron":{"A":0,"A":1}}'),/중복/);
 assert.throws(()=>parseUniqueJson('{"__proto__":{"polluted":true}}'),/필드 이름/);
 assert.throws(()=>parseUniqueJson('{"safe":{"constructor":0}}'),/필드 이름/);
 assert.deepEqual(parseUniqueJson('{"zero":0,"flag":false,"explicit":null}'),{zero:0,flag:false,explicit:null});
 assert.throws(()=>parseUniqueJson('{"a":1} extra'));
});
test('exclusive sources and structural size dependencies fail before calling the solver',()=>{
 const dd=manufacturedDd();assert.throws(()=>validateStructuredInput({...dd,mobilityTables:{}}),/하나 선택|동시에/);
 const bad=structuredClone(dd);bad.epsilonRelative.pop();assert.throws(()=>validateStructuredInput(bad),/개 값/);
 const sweep=syntheticExamples().sweep;assert.throws(()=>validateStructuredInput({...sweep,cases:[{}]}),/하나 선택|동시에/);
 const p={model:'conditions',table:{quantity:'mobility',unit:'m2/(V*s)',axes:[{name:'temperatureK',unit:'K',values:[300]}],values:[1]},point:{temperatureK:300},points:[{temperatureK:300}]};assert.throws(()=>validateStructuredInput(p),/동시에|하나 선택/);
 const nl=syntheticExamples().nonlocal;nl.fieldProfile[1].x=0;assert.throws(()=>validateStructuredInput(nl),/중복/);
});
test('DD explicit initial state requires null without traps and an N-node occupancy vector with traps',()=>{
 const p=manufacturedDd();p.initialState={potential:p.x.map(()=>0),n:p.x.map(()=>0),p:p.x.map(()=>0),trapOccupancy:null};assert.deepEqual(validateStructuredInput(p),p);
 delete p.initialState.trapOccupancy;assert.throws(()=>validateStructuredInput(p),/필수/);
 p.initialState.trapOccupancy=[0];assert.throws(()=>validateStructuredInput(p),/개 값|명시적 null/);
});
test('inactive imported fields remain visible but cannot silently shadow generated or selected sources',async()=>{
 const coupled=syntheticExamples().coupled;await editor(coupled,(e,host)=>{assert.ok(host.textContent.includes('추가 입력'));assert.throws(()=>e.read(),/소자 전계/);});
 const p=manufacturedTransient();p.circuit.measurement={mode:'none',bandwidthHz:1,initialCurrentA:0};assert.throws(()=>validateStructuredInput(p),/none 측정기/);
 const nl=syntheticExamples().nonlocal;nl.injection={kind:'electron',position:0};assert.throws(()=>validateStructuredInput(nl),/pair 주입/);
});
test('typed override controls preserve chosen number boolean and mixed-array modes and reject blanks',async()=>{
 const p=syntheticExamples().sweep;delete p.axis;p.cases=[{overrides:{impactIonization:false}}];
 await editor(p,async(e,host,find)=>{
  const path=['cases',0,'overrides','impactIonization'];let mode=find([...path,'valueType'],'select');mode.value='number';await mode.fire('change');assert.equal(find([...path,'valueType'],'select').value,'number');assert.throws(()=>e.read(),/유한한 숫자/);
  let number=find(path,'input');number.value='0';await number.fire('input');assert.equal(e.read().cases[0].overrides.impactIonization,0);
  mode=find([...path,'valueType'],'select');mode.value='boolean';await mode.fire('change');assert.throws(()=>e.read(),/사용\/미사용/);const bool=find(path,'select');bool.value='false';await bool.fire('change');assert.equal(e.read().cases[0].overrides.impactIonization,false);
  mode=find([...path,'valueType'],'select');mode.value='array';await mode.fire('change');assert.equal(find([...path,'valueType'],'select').value,'array');assert.deepEqual(e.read().cases[0].overrides.impactIonization,[]);
 });
});
test('row reindex clears descendant type memories and per-model drafts preserve incomplete type choices',async()=>{
 const p=syntheticExamples().sweep;delete p.axis;p.cases=[{overrides:{v:0}},{overrides:{v:1}}];
 await editor(p,async(e,host,find)=>{
  const path=['cases',0,'overrides','v'];let mode=find([...path,'valueType'],'select');mode.value='boolean';await mode.fire('change');const bool=find(path,'select');bool.value='false';await bool.fire('change');
  const casesBox=host.all().find(n=>n.className==='structured-array'&&n.children[0]?.textContent.startsWith('조건 목록'));await casesBox.querySelectorAll('button').find(b=>b.textContent==='행 삭제').fire('click');assert.equal(find([...path,'valueType'],'select').value,'number');assert.equal(e.read().cases[0].overrides.v,1);
  mode=find([...path,'valueType'],'select');mode.value='boolean';await mode.fire('change');const draft=e.draft();e.load(modelTemplate('coefficients'));e.loadDraft(draft);assert.equal(find([...path,'valueType'],'select').value,'boolean');assert.throws(()=>e.read(),/사용\/미사용/);
 });
});
test('manual law and injection mode changes remove inactive inputs without Figure-only capabilities',async()=>{
 const input={model:'coefficients',electron:{A:1,Ecrit:1,exponent:1.5},hole:{kind:'zero'},fieldMin:1,fieldMax:2,points:3,probeField:1};
 await editor(input,async(e,host,find)=>{const mode=find(['electron','lawMode'],'select');mode.value='zero';await mode.fire('change');assert.deepEqual(e.read().electron,{kind:'zero'});});
 await editor(syntheticExamples().nonlocal,async(e,host,find)=>{const select=find(['injection','kind'],'select');select.value='electron';await select.fire('change');assert.equal(e.read().injection.position,undefined);});
});
test('nested injection kind edits never reset the enclosing multi-condition Figure',async()=>{
 const source=(await paperFigures()).find(p=>p.id==='ganII_fig7').input;
 await editor(source,async(e,host,find)=>{const kind=find(['cases',0,'input','injection','kind'],'select');kind.value='pair';await kind.fire('change');assert.equal(e.snapshot().cases.length,3);assert.equal(e.snapshot().cases[1].voltageV,source.cases[1].voltageV);const position=find(['cases',0,'input','injection','position'],'input');position.value='0';await position.fire('input');assert.equal(e.read().cases[0].input.injection.position,0);});
});
