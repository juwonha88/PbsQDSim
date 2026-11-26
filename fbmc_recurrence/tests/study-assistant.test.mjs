import test from 'node:test';
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {askInputModel,createInputAssistant} from '../study-input-assistant.mjs';
import {makeWorkbook} from '../study-files.mjs';
import {runStudy} from '../core/study.mjs';
import {mergeInputDraft,mergeMeasurementRows} from '../core/study-input-draft.mjs';

const model='gpt-6.2-sol';
const mockKey='local-test-placeholder';
const draftResponse=(mappings=[],edits=[])=>({answer:'입력 초안',replaceMappings:mappings.length>0,mappings,edits});
const binding=(field,column,unit)=>({field,column,unit});
function mapping(file,column,wavelength){
 return {file,sheet:0,from:3,to:4,sample:'FPA-S-A',wavelength,columns:[
  binding('eqe_percent',column,'%'),binding('bias_V','B','mV')
 ]};
}
function workbook(voltage='Bias [mV]'){
 return makeWorkbook({OriginExport:[
  {FigureNotes:'FPA-S-A / 1600 nm EQE [%]',Second:voltage,Third:'FPA-S-A / 1550 nm EQE [%]'},
  {FigureNotes:23.125,Second:-20000,Third:593.09},
  {FigureNotes:0,Second:-15000,Third:345.41},
  {FigureNotes:'End of plotted data'}
 ]});
}

test('unsorted and wide Excel reads exact cells, applies scale, and preserves mappings on reference-only edit',async()=>{
 let turn=0;
 const assistant=createInputAssistant({key:mockKey,model},async(config,context)=>{
  assert.equal(config.model,model);
  const [doc]=context.attachments;
  assert.equal(doc.sheets[0].preview[2].cells.C,'593.09');
  if(turn++===0)return draftResponse([mapping(doc.id,'A',1600),mapping(doc.id,'C',1550)]);
  assert.equal(context.currentPlan.mappings.length,2);
  return draftResponse([],[{field:'reference',value:-15,sample:null,evidence:'-15 V'}]);
 });
 const {id}=assistant.create();
 assistant.attach(id,'xlsx',workbook(),'Origin export.xlsx');
 const a=await assistant.chat(id,{message:'첨부파일 원자료를 시료와 파장별로 정리해줘'});
 assert.equal(a.draft.blocked,false);
 const rows=a.draft.tables.Measurements;
 assert.equal(rows.length,4);
 assert.deepEqual(rows.find(r=>r.wavelength_nm===1550&&r.bias_V===-20),{
  sample_id:'FPA-S-A',bias_V:-20,wavelength_nm:1550,eqe_percent:593.09,
  source:'Origin export.xlsx',panel:'OriginExport!C3, B3',provenance:'measured'
 });
 assert.equal(rows.find(r=>r.wavelength_nm===1600&&r.bias_V===-15).eqe_percent,0);
 const b=await assistant.chat(id,{message:'기준만 -15 V. 다음에 결과를 볼게.'});
 assert.deepEqual(a.draft.tables,b.draft.tables);
 assert.deepEqual(b.draft.settings,{referenceV:-15});
 const result=runStudy({section:3,tables:b.draft.tables,settings:b.draft.settings});
 assert.equal(result.tables.Gains.find(r=>r.wavelength_nm===1550&&r.bias_V===-20).eqe_ratio,593.09/345.41);
});

test('source units, exact confirmation, conflicts and workbook provenance guard draft application',async()=>{
 const assistant=createInputAssistant({key:mockKey,model},async(config,context)=>
  draftResponse([mapping(context.attachments[0].id,'C',1550)]));
 const {id}=assistant.create();
 assistant.attach(id,'xlsx',workbook('Bias'),'missing units.xlsx');
 const a=await assistant.chat(id,{message:'EQE를 -15 V 기준으로 보여줘'});
 assert.equal(a.draft.blocked,true);
 assert.match(a.draft.issues[0],/단위/);
 const b=await assistant.chat(id,{message:'B열의 단위는 mV입니다.'});
 assert.equal(b.draft.blocked,false);
 assert.equal(b.draft.tables.Measurements[0].bias_V,-20);
 const [row]=b.draft.tables.Measurements;
 assert.equal(mergeMeasurementRows([row],[{...row,eqe_percent:100}]).issues.length,1);
 assert.deepEqual(mergeMeasurementRows([row],[row]).rows,[row]);
 const more=mergeMeasurementRows([row],[{sample_id:row.sample_id,bias_V:row.bias_V,wavelength_nm:row.wavelength_nm,
  dark_current_A:1e-8,source:'currents.csv',panel:'A3',provenance:'measured'}]);
 assert.equal(more.rows[0].dark_current_A,1e-8);assert.match(more.rows[0].panel,/currents\.csv/);
 const hallucination=createInputAssistant({key:mockKey,model},async()=>draftResponse([],
  [{field:'reference',value:20,sample:null,evidence:'20 V'}]));
 await assert.rejects(hallucination.chat(hallucination.create().id,{message:'기준 -20 V'}),/확인되지 않은/);
});

test('Responses API request uses strict references, leaves store disabled, and preserves safe errors',async()=>{
 const plan=draftResponse();
 const config={key:mockKey,model};
 const result=await askInputModel(config,{message:'엑셀의 EQE를 읽어줘'},{
  send:async(url,options)=>{
   assert.equal(url,'https://api.openai.com/v1/responses');
   assert.equal(options.headers.Authorization,'Bearer '+mockKey);
   const body=JSON.parse(options.body);
   assert.equal(body.store,false);assert.equal(body.model,model);
   assert.equal(body.text.format.strict,true);
   assert.equal(body.text.format.schema.additionalProperties,false);
   assert.equal(body.input[1].role,'user');
   return Response.json({status:'completed',output:[
    {type:'reasoning'},
    {type:'message',content:[{type:'output_text',text:JSON.stringify(plan)}]}
   ]});
  }
 });
 assert.deepEqual(result,plan);
 await assert.rejects(askInputModel(config,{},{send:async()=>new Response('private error', {status:401})}),/API 키/);
});

const edit=(field,value,unit,evidence)=>({field,value,unit,evidence,sample:null});
async function useTab(section,tables,message,edits=[],existing={}){
 const assistant=createInputAssistant({key:mockKey,model},async(_config,context)=>{
  assert.equal(context.section,section);
  return draftResponse([],edits);
 });
 const {id}=assistant.create();
 assistant.attach(id,'xlsx',makeWorkbook(tables),'Assistant fixture.xlsx');
 const {draft}=await assistant.chat(id,{section,message,current:existing});
 assert.equal(draft.blocked,false,draft.issues.join('\n'));
 return {draft,result:runStudy({section,...mergeInputDraft(existing,draft)})};
}
test('section 1 maps samples, signed bias, currents and field to the normal coefficient inversion',async()=>{
 const Samples=[{sample_id:'E1',injection_type:'electron',thickness_nm:800},{sample_id:'H1',injection_type:'hole',thickness_nm:800}];
 const Measurements=Samples.map(({sample_id},i)=>({sample_id,bias_V:-20,wavelength_nm:1550,
  light_current_A:i?2:4,dark_current_A:i?.5:1,primary_current_A:1}));
 const Field=Samples.map(({sample_id})=>({sample_id,bias_V:-20,active_layer_voltage_V:20}));
 const {draft,result}=await useTab(1,{Samples,Measurements,Field},
  '전자 E1, 정공 H1을 선택하고 국소 경계 주입 역산 사용',
  [edit('electronSampleId','E1',null,'전자 E1'),edit('holeSampleId','H1',null,'정공 H1'),
   edit('localInverse',true,null,'국소 경계 주입 역산 사용')]);
 assert.deepEqual(Object.keys(draft.settings),['electronSampleId','holeSampleId','localInverse']);
 assert.equal(result.tables.Coefficients[0].k,.25);
});
test('section 2 maps sampled field and generation separately and computes seeded MC gain',async()=>{
 const Samples=[{sample_id:'D2',material_id:'M2',thickness_nm:800,injection_type:'internal_pair'}];
 const Field=[0,800].map(x_nm=>({sample_id:'D2',bias_V:-20,x_nm,field_V_per_m:2.5e7}));
 const Generation=[0,800].map(x_nm=>({sample_id:'D2',bias_V:-20,wavelength_nm:1550,x_nm,relative_free_pair_generation:1}));
 const Ionization=['electron','hole'].map((carrier,i)=>({material_id:'M2',carrier,A_per_m:i?2e5:2e6,
  Ecrit_V_per_m:4e7,exponent:1.5,threshold_eV:1.2,coefficient_definition:'enabled'}));
 const {draft,result}=await useTab(2,{Samples,Field,Generation,Ionization},'시행 횟수는 64 회로 설정해줘',
  [edit('trials',64,'1','64 회')]);
 assert.equal(draft.tables.Generation[1].x_nm,800);
 assert.equal(draft.tables.Ionization[1].A_per_m,2e5);
 assert.equal(result.tables.Gains[0].mc_completed_trials,64);
});
test('section 4 links same-condition noise and currents, including explicit band conversion',async()=>{
 const Samples=[{sample_id:'D4'}];
 const Measurements=[{sample_id:'D4',bias_V:-20,measurement_id:'N4',wavelength_nm:1550,
  light_current_A:3e-6,dark_current_A:1e-6,primary_current_A:1e-6}];
 const signal=2*1.602176634e-19*2e-6*2*3;
 const Noise=[1000,2000,3000].map(frequency_Hz=>({measurement_id:'N4',frequency_Hz,dark_A_sqrt_Hz:1e-12,
  light_A_sqrt_Hz:Math.sqrt(1e-24+signal)}));
 const {draft,result}=await useTab(4,{Samples,Measurements,Noise},'평균 대역 1 kHz에서 3 kHz까지',
  [edit('noiseMinHz',1,'kHz','1 kHz'),edit('noiseMaxHz',3,'kHz','3 kHz')]);
 assert.equal(draft.settings.noiseMinHz,1000);
 assert.ok(Math.abs(result.tables.NoiseMeasured[0].Fexp-3)<1e-7);
});
test('section 5 maps workbook rates, validates chat-supplied coefficients and keeps their units distinct',async()=>{
 const rateName='ChoppedRates';
 const fixture=makeWorkbook({[rateName]:[
  {First:'Rate [ps^-1]',Second:'Energy [eV]'}, {First:.5,Second:2}, {First:1.25,Second:3}
 ]});
 const entries=[
  ['material_id','M5',null,'M5'],['carrier','전자',null,'전자'],['A_per_m',100000,'cm^-1','100000 cm^-1'],
  ['Ecrit_V_per_m',4,'MV/cm','4 MV/cm'],['exponent',1.5,'1','지수 1.5'],['coefficient_definition','벌크',null,'벌크']
 ];
 const cells=entries.map(([field,value,unit,evidence])=>({field,value,unit,evidence}));
 const assistant=createInputAssistant({key:mockKey,model},async(_config,context)=>({
  answer:'입력했습니다.',replaceMappings:false,mappings:[{table:'RateTable',file:context.attachments[0].name,sheet:0,from:3,to:4,
   sample:null,wavelength:null,columns:[binding('rate_s_inv','A','ps^-1'),binding('energy_eV','B','eV')],constants:[
    {field:'material_id',value:'M5',unit:null,evidence:'M5'},
    {field:'carrier',value:'전자',unit:null,evidence:'전자'},
    {field:'energy_reference',value:'전도대 최저점',unit:null,evidence:'전도대 최저점'}
   ]}],edits:[edit('materialId','M5',null,'M5')],records:[{table:'Ionization',cells}]
 }));
 const {id}=assistant.create();
 assistant.attach(id,'xlsx',fixture,'Rate export.xlsx');
 const {draft}=await assistant.chat(id,{section:5,message:'M5 전자 벌크 계수 100000 cm^-1, 특성 전계 4 MV/cm, 지수 1.5, 율 에너지 기준 전도대 최저점'});
 assert.equal(draft.blocked,false,draft.issues.join('\n'));
 assert.equal(draft.tables.RateTable[0].rate_s_inv,5e11);
 assert.equal(draft.tables.Ionization[0].A_per_m,1e7);
 assert.equal(draft.tables.Ionization[0].Ecrit_V_per_m,4e8);
 const result=runStudy({section:5,tables:draft.tables,settings:draft.settings});
 assert.equal(result.tables.RateVsEnergy[0].rate_s_inv,5e11);
 assert.ok(result.tables.CoefficientVsField[0].alpha_per_m>0);
});
test('ambiguous attachment names are flagged in the preview instead of dropping their mappings',async()=>{
 const assistant=createInputAssistant({key:mockKey,model},async()=>draftResponse([mapping('dual.xlsx','C',1550)]));
 const {id}=assistant.create();
 assistant.attach(id,'xlsx',workbook(),'dual.xlsx');
 assistant.attach(id,'xlsx',workbook(),'dual.xlsx');
 const {draft}=await assistant.chat(id,{section:3,message:'이 파일 자료를 읽어줘'});
 assert.equal(draft.blocked,true);
 assert.match(draft.issues[0],/첨부 파일을 찾을 수 없습니다/);
});
test('phase-specific drafts survive tab switches without mixing settings, and invalid pairings are blocked',async()=>{
 const assistant=createInputAssistant({key:mockKey,model},async(_config,context)=>{
  if(context.section===4)return draftResponse([],[
   edit('noiseMinHz',4,'kHz','4 kHz'),edit('noiseMaxHz',2,'kHz','2 kHz')
  ]);
  assert.equal(context.currentPlan.settings.noiseMinHz,undefined);
  if(context.section===2)return draftResponse([],[edit('trials',50,'1','50 회')]);
  return draftResponse();
 });
 const {id}=assistant.create();
 const noise=await assistant.chat(id,{section:4,message:'4 kHz에서 2 kHz까지 평균'});
 assert.equal(noise.draft.blocked,true);
 assert.match(noise.draft.issues.join('\n'),/상한/);
 const sim=await assistant.chat(id,{section:2,message:'50 회 시행'});
 assert.deepEqual(sim.draft.settings,{trials:50});
 const eqe=await assistant.chat(id,{section:3,message:'EQE 확인'});
 assert.deepEqual(eqe.draft.settings,{});
});

test('keyless HTTP prototype reads supplied PPT and feeds the normal calculation entry point',async t=>{
 let ppt;
 try{ppt=await readFile(new URL('../데이터 set (2).pptx',import.meta.url)).catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return readFile(new URL('../../데이터 set.pptx',import.meta.url));
 });}
 catch(e){if(e.code==='ENOENT'){t.skip('Original user presentation is optional');return;}throw e;}
 const child=fork(fileURLToPath(new URL('../server.mjs',import.meta.url)),[],{
  env:{...process.env,PORT:'0',OPENAI_API_KEY:''},stdio:['ignore','ignore','pipe','ipc'],windowsHide:true
 });
 try{
  const [{port}]=await once(child,'message',{signal:AbortSignal.timeout(10000)});
  const root='http://127.0.0.1:'+port,path=root+'/api/study/assistant';
  const status=await(await fetch(path)).json();
  if(status.configured){t.skip('The local API key is configured, so this test avoids making a live request.');return;}
  const session=await(await fetch(path+'/session',{method:'POST'})).json();
  const uploaded=await fetch(path+'/attach?'+new URLSearchParams({id:session.id,format:'pptx',name:'연구 데이터.pptx'}),
   {method:'POST',body:ppt});
  assert.equal(uploaded.status,200);
  const attachment=await uploaded.json();
  assert.equal(attachment.kind,'digitized');assert.equal(attachment.rows,26);
  const chat=message=>fetch(path+'/chat?id='+session.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message})});
  const first=await(await chat('1550 nm만 -15 V 기준으로 비교해줘')).json();
  assert.equal(first.mode,'local');
  assert.equal(first.draft.tables.Measurements.length,13);
  assert.ok(first.draft.tables.Measurements.every(row=>row.provenance==='figure_digitized'));
  const r=await fetch(root+'/api/run',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({operation:'pbs_study',input:{section:3,tables:first.draft.tables,settings:first.draft.settings}})});
  assert.equal(r.status,200);
  const result=await r.json();
  assert.equal(result.tables.Gains.find(row=>row.bias_V===-20&&row.sample_id==='FPA-S-A').eqe_ratio,593.09/345.41);
  assert.deepEqual((await(await chat('기준만 -10 V로 바꿔줘')).json()).draft.settings,{referenceV:-10});
  assert.equal((await fetch(root+'/.env')).status,404);
 }finally{child.kill();}
});
