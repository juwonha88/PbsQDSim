import {fieldLabel,formatValue} from './study-display.mjs';
import {fieldHelp,helpTarget,settingHelp,valueHelp} from './study-help.mjs';

const base='/api/study/assistant';
const pageSize=20;
const $=id=>document.getElementById('assistant-'+id);
const node=(tag,text,cls)=>{
 const value=document.createElement(tag);
 if(text!==undefined)value.textContent=text;
 if(cls)value.className=cls;
 return value;
};
const fileTypes=new Set(['pptx','xlsx','csv','tsv']);
const metadata=new Set(['source','panel','slide','provenance']);
const prompts=[
 '전자·정공 주입 시료의 광전류와 암전류를 표에 채워줘',
 '내부 광생성 시료의 전계, 생성분포, 이온화 계수를 연결해줘',
 '1쪽 EQE에서 1550 nm만 −15 V 기준으로 비교해줘',
 '광·암 ASD를 측정 ID별로 정리하고 1 kHz부터 10 kHz까지 평균해줘',
 '재료별 율과 계수 입력을 구분해서 정리해줘',
 '측정 EQE와 깊이별 전계를 정리하고 첫 이온화 조건을 확인해줘'
];

export function setupInputAssistant({fetchJson,getInput,applyDraft,tableLabel,settingLabel}){
 let session=null,files=[],draft=null,page=0,busy=false,controller=null,selectedTable='',shownSection=0;
 const bySection=new Map();
 const form=$('form'),input=$('message'),log=$('log'),fileInput=$('file');
 const query=(route,parameters={})=>base+'/'+route+'?'+new URLSearchParams({id:session??'',...parameters});
 const post=(url,options={})=>fetchJson(url,{method:'POST',...options});
 function message(text,error=false){
  $('status').textContent=text;
  $('status').dataset.error=String(error);
 }
 function addTurn(text,role){
  const line=node('div',undefined,'assistant-turn '+role);
  line.append(node('span',role==='user'?'나':'입력 도우미'),node('p',text));
  log.append(line);
  log.scrollTop=log.scrollHeight;
 }
 function sync(){
  $('send').disabled=busy;
  $('reset').disabled=busy||session===null;
  fileInput.disabled=busy;
  $('stop').hidden=controller===null;
  $('apply').disabled=busy||draft?.applied||!draft||draft.blocked||
   (!Object.values(draft.tables).some(rows=>rows.length)&&!Object.keys(draft.settings).length);
  for(const button of $('files').querySelectorAll('button'))button.disabled=busy;
 }
 const referenceMatch=row=>JSON.stringify([row.sample_id,row.wavelength_nm??null,row.temperature_K??null,row.optical_power_W??null]);
 function showDraft(){
  const host=$('preview-table'),notes=$('notes'),tablePicker=$('table');
  host.replaceChildren();notes.replaceChildren();
  const tables=Object.keys(draft?.tables??{}).filter(key=>draft.tables[key].length);
  const defaultTable=['Measurements','Ionization','RateTable','RateLaw','Noise','Field'].find(key=>tables.includes(key));
  if(!tables.includes(selectedTable))selectedTable=defaultTable??tables[0]??'';
  tablePicker.replaceChildren(...tables.map(key=>{
   const option=node('option',tableLabel(key)+' · '+draft.tables[key].length+'행');
   option.value=key;return option;
  }));
  tablePicker.value=selectedTable;
  $('table-label').hidden=!tables.length;
  const rows=draft?.tables[selectedTable]??[],settings=draft?.settings??{};
  const hasRef=Object.hasOwn(settings,'referenceV');
  const current=getInput();
  const ref=hasRef?settings.referenceV:current.settings.referenceV;
  const filter=draft?.filters;
  $('summary').textContent=!draft?'파일을 첨부하고 원하는 계산 조건을 적어 주세요.':
   [tables.length?tables.length+'개 입력 표 · '+tableLabel(selectedTable)+' '+rows.length+'행':'가져온 표 데이터 없음',
    draft.section!==5&&Number.isFinite(ref)?'기준 '+formatValue(ref)+' V'+(hasRef&&!draft.applied?' · 변경 제안':' · 현재 입력'):null,
    filter?.wavelength!==null&&filter?.wavelength!==undefined?formatValue(filter.wavelength)+' nm':null,
    filter?.samples.length?filter.samples.join(', '):null,draft.applied?'반영됨':null].filter(Boolean).join('  ·  ');
  if(draft){
   const measurements=draft.tables.Measurements;
   const groups=new Set(measurements.filter(r=>Number.isFinite(r.eqe_percent)).map(referenceMatch));
   const available=new Set(measurements.filter(r=>r.eqe_percent>0&&r.bias_V===ref).map(referenceMatch));
   if(draft.section!==5&&groups.size&&[...groups].some(id=>!available.has(id)))notes.append(node('li','기준 전압의 EQE가 없는 측정 조건은 기준비가 비어 있습니다.'));
   if(draft.missing?.length)notes.append(node('li','계산에 필요한 추가 입력 · '+draft.missing.join(' / ')));
   for(const [key,value] of Object.entries(settings))
    notes.append(helpTarget(node('li',settingLabel(key)+' → '+formatValue(value)),settingHelp(key),{focus:true,toggle:true}));
   for(const issue of draft.issues)notes.append(node('li',issue,'assistant-issue'));
   for(const note of draft.notes)notes.append(node('li',note));
  }
  notes.hidden=!notes.children.length;
  host.hidden=!rows.length;
  $('pages').hidden=rows.length<=pageSize;
  if(!rows.length){sync();return;}
  const start=page*pageSize,end=Math.min(rows.length,start+pageSize);
  const keys=[...new Set(rows.flatMap(Object.keys))].filter(key=>!metadata.has(key));
  const table=node('table'),header=node('thead'),heading=node('tr'),body=node('tbody');
  for(const key of keys)heading.append(helpTarget(node('th',fieldLabel(key)),fieldHelp(key),{focus:true,toggle:true}));
  heading.append(helpTarget(node('th','근거'),fieldHelp('source'),{focus:true,toggle:true}));header.append(heading);table.append(header,body);
  for(const row of rows.slice(start,end)){
   const tr=node('tr');
   for(const key of keys)tr.append(helpTarget(node('td',formatValue(row[key])),valueHelp(key,row[key],row),{toggle:true}));
   const original=[row.source,row.slide?'슬라이드 '+row.slide:null,row.panel].filter(Boolean).join(' · ');
   const source=node('td',original||'—','assistant-source');
   if(row.provenance==='figure_digitized')source.append(node('span','그래프 판독','assistant-provenance'));
   if(row.provenance==='mixed')source.append(node('span','자료 병합','assistant-provenance'));
   if(row.provenance==='user_entered')source.append(node('span','채팅 입력','assistant-provenance'));
   tr.append(helpTarget(source,[original,row.provenance?valueHelp('provenance',row.provenance,row):null].filter(Boolean).join('\n'),{toggle:true}));body.append(tr);
  }
  host.append(table);
  $('page').textContent=(start+1)+'–'+end+' / '+rows.length+'행';
  $('prev').disabled=page===0;$('next').disabled=end>=rows.length;
  sync();
 }
 async function getSession(){
  if(session)return session;
  const created=await post(query('session'));
  session=created.id;
  connection(created);
  return session;
 }
 function connection(config){
  $('connection').textContent=config.configured
   ?config.model+' 연결 준비 · 보내기를 누르면 관련 표 일부와 대화가 OpenAI API에 전달됩니다.'
   :config.configurationError?'.env 파일을 읽지 못했습니다. 형식을 확인하고 다시 시작하세요.'
   :'API 키 입력 전에는 표준 양식과 지원되는 PPT를 로컬에서 읽을 수 있습니다.';
 }
 function clearDrafts(){
  bySection.clear();draft=null;page=0;selectedTable='';
 }
 function refreshSection(){
  const where=getInput().section;
  if(where===shownSection)return;
  shownSection=where;
  input.placeholder=prompts[where-1]??'';
  draft=bySection.get(where)??null;page=0;selectedTable='';
  showDraft();
 }
 function showFiles(){
  $('files').replaceChildren();
  for(const file of files){
   const label=node('div',undefined,'assistant-file-chip');
   const detail=file.kind==='digitized'?file.rows+'개 그래프 판독값':file.kind==='sheets'?file.rows+'개 읽은 행':file.detail??'슬라이드 문구';
   label.append(node('span',file.name),node('small',detail));
   const remove=node('button','×');remove.type='button';remove.setAttribute('aria-label',file.name+' 첨부 제거');
   remove.addEventListener('click',async()=>{
    busy=true;sync();
    try{
     await post(query('remove',{file:file.id}));
     files=files.filter(r=>r.id!==file.id);clearDrafts();
     showFiles();showDraft();message('첨부를 제거했습니다. 메시지를 보내 초안을 갱신하세요.');
    }catch(e){message(e.message,true);}
    finally{busy=false;sync();}
   });
   label.append(remove);$('files').append(label);
  }
  sync();
 }
 async function attach(incoming){
  if(busy||!incoming.length)return;
  busy=true;sync();message('첨부 파일을 읽는 중');
  const problems=[];
  let count=0;
  try{
   await getSession();
   for(const file of incoming){
    const format=file.name.split('.').at(-1).toLowerCase();
    if(!fileTypes.has(format)){problems.push(file.name+' · 지원하는 형식은 PPTX, XLSX, CSV, TSV입니다.');continue;}
    try{
     files.push(await post(query('attach',{format,name:file.name}),{body:file}));
     count++;
    }catch(e){problems.push(file.name+' · '+e.message);}
   }
   if(count){clearDrafts();showDraft();}
   showFiles();
   message(problems.length?problems.join(' · '):'파일을 첨부했습니다. 원하는 조건을 적고 보내기를 누르세요.',Boolean(problems.length));
  }catch(e){message(e.message,true);}
  finally{busy=false;fileInput.value='';sync();}
 }
 fileInput.addEventListener('change',()=>attach([...fileInput.files]));
 form.addEventListener('dragover',event=>{if(event.dataTransfer.types.includes('Files'))event.preventDefault();});
 form.addEventListener('drop',event=>{
  if(!event.dataTransfer.files.length)return;
  event.preventDefault();attach([...event.dataTransfer.files]);
 });
 input.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();if(!busy)form.requestSubmit();}
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  const text=input.value.trim()||(files.length?'첨부한 데이터로 어떤 입력을 채울 수 있는지 확인해줘.':'');
  if(!text){message('첨부하거나 입력할 내용을 적어 주세요.',true);return;}
  const current=getInput();
  const body=JSON.stringify({message:text,section:current.section,current:{tables:current.tables,settings:current.settings}});
  busy=true;controller=new AbortController();sync();message('입력 초안을 준비하는 중');
  addTurn(text,'user');input.value='';
  try{
   await getSession();
   const result=await post(query('chat'),{headers:{'Content-Type':'application/json'},
    body,signal:controller.signal});
   addTurn(result.answer,'assistant');
   const pending={...result.draft,baseVersion:current.version};
   bySection.set(current.section,pending);
   if(shownSection===current.section){draft=pending;page=0;showDraft();}
   message(pending.blocked?'입력 미리보기에서 충돌을 확인하세요.':'');
  }catch(e){
   if(!input.value)input.value=text;
   message(e.name==='AbortError'?'요청을 중단했습니다.':e.message,true);
  }finally{busy=false;controller=null;sync();}
 });
 $('stop').addEventListener('click',()=>controller?.abort());
 $('reset').addEventListener('click',async()=>{
  if(!session||busy)return;
  busy=true;sync();
  try{
   await post(query('close'));
   session=null;files=[];clearDrafts();
   log.replaceChildren();showFiles();showDraft();message('');
  }catch(e){message(e.message,true);}
  finally{busy=false;sync();}
 });
 $('prev').addEventListener('click',()=>{page--;showDraft();});
 $('next').addEventListener('click',()=>{page++;showDraft();});
 $('table').addEventListener('change',()=>{selectedTable=$('table').value;page=0;showDraft();});
 $('apply').addEventListener('click',()=>{
  try{
   applyDraft(draft);draft.applied=true;showDraft();
   message('계산 화면에 반영했습니다.');
  }catch(e){message(e.message,true);}
 });
 const panel=document.getElementById('input-assistant');
 panel.addEventListener('toggle',()=>{
  if(panel.open&&!$('connection').textContent)fetchJson(base).then(connection).catch(e=>message(e.message,true));
 });
 sync();
 return {refreshSection,attach};
}
