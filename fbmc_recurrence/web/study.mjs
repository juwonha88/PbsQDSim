import {columns,decodeTable,encodeTable,isNumericColumn} from '/study-tables.mjs';
import {drawChart} from '/study-chart.mjs';
import {chartTitle,fieldLabel,formatValue,generalLabel,visibleColumns} from '/study-display.mjs';
import {renderWalkthrough,rowLabel,walkthrough} from '/study-walkthrough.mjs';
import {setupInputAssistant} from '/study-assistant.mjs';
import {mergeInputDraft} from '/study-input-draft.mjs';
import {sectionSettings,sectionTables} from '/study-input-contract.mjs';

const $=id=>document.getElementById(id);
const el=(tag,content)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;return n;};
const labels=['계수 역산','내부 광생성 증배','실측과 재귀 비교','초과잡음 검증','이온화율과 계수','첫 이온화·증배'];
const modelConditions=[
 ['국소 역산에는 동일한 두께와 균일 전계, 순수한 전자·정공 경계 주입이 필요합니다.','계수비는 두 증배가 측정 오차 안에서 1과 구별되고 전자 계수가 양수일 때 해석할 수 있습니다.'],
 ['상대 자유 전하쌍 생성분포에서 출발 깊이를 뽑습니다.','이온화 문턱과 완전 수집을 가정합니다. 시행이 잘리면 평균과 초과잡음 통계를 보류합니다.'],
 ['전자와 정공은 첫 이온화 또는 경계 탈출로 나뉩니다. 재귀 반복 번호는 분기 깊이를 뜻합니다.','실측과 비교할 때 파장, 온도, 광파워가 같은지 확인하세요.'],
 ['광·암 잡음과 실측 전류가 같은 조건에서 필요합니다. 대역을 덮는 반복을 사용합니다.','모델은 완전 수집에서 충격이온화가 만드는 증배의 분산을 계산합니다.'],
 ['이온화율은 시간당, 이온화 계수는 거리당 물리량입니다.','보간은 입력 범위 안에서만 적용합니다. 등가 벌크 변환은 균일 전계의 문턱 이후 계수에만 적용합니다.'],
 ['첫 이온화 PDF의 면적과 무이온화 탈출확률을 합하면 1입니다. 내부 x는 전자 이동 방향으로 증가하고, 원문 부호에서는 전자 이동 거리를 음수로 표시합니다.',
  '평균 증배는 시료에 지정한 주입 방식과 전계를 사용합니다. 실측 EQE 기준비를 모델 비와 비교하려면 일차 광응답 일정 조건을 지정하세요.',
  '실제 소자의 FBMC 계산에는 밴드 Eₙ(k), 산란·이온화 전이율과 자손 상태, 전계와 주입 조건이 필요합니다.']
];
const relevant=sectionTables;
const headings={Samples:'시료',Measurements:'측정값',Field:'전계',Generation:'생성분포',Ionization:'계수식',Coefficients:'계수 표',DeviceField:'전압과 전계',Noise:'광·암 잡음',Response:'주파수 응답',DarkJV:'온도별 암전류',Alternative:'대체 모델',RateLaw:'이온화율 식',RateTable:'이온화율 표',
 Gains:'전압별 증배와 비교',GainVsBias:'전압별 평균 증배',FirstIonization:'첫 이온화 분포',SelectionGains:'전자·정공 측정 증배',Spatial:'깊이별 계산',Diagnostics:'누락 및 수렴',Iterations:'재귀 반복',FirstEvent:'첫 이온화와 탈출',GainDistribution:'증배 분포',NoisePSD:'잡음 전력',NoiseMeasured:'실측 초과잡음',NoiseVsGain:'초과잡음 대 증배',Mechanisms:'모델 비교',RateVsEnergy:'운동에너지별 이온화율',RateStates:'밴드 상태별 율',CoefficientVsField:'전계별 계수',CoefficientVsBias:'전압별 계수',SpatialProfiles:'깊이별 계수',GaNFig12:'결정 방향별 이온화 계수',Inputs:'계산 입력',Fit:'A 적합 및 식별성',FitConditions:'정방향·재계산 및 잔차',FitLaws:'복원한 A와 계수식 입력',FitSpatial:'복원 후 깊이별 계수와 증배',FitRecurrence:'복원한 A를 적용한 재귀식'};
const params={
 referenceV:['기준 전압 [V]','number'],electronSampleId:['전자 주입 시료','electron'],holeSampleId:['정공 주입 시료','hole'],
 assumeDark:['암전류 없을 때 배수 가정','check'],electronDarkFactor:['전자 광/암 전류 배수','number'],
 holeDarkFactor:['정공 광/암 전류 배수','number'],assumeReferencePrimary:['기준 순광전류를 일차 전류로 가정','check'],localInverse:['동일 균일 전계·순수 경계 주입을 확인했음','check'],
 sampleId:['시료 선택','sample'],materialId:['기본 재료 ID','material'],wavelengthNm:['전계만 있을 때의 기본 파장 [nm]','number'],gridPoints:['공간 격자 수','number'],
 refine:['격자 세분화 비교','check'],gridTolerance:['격자 상대차 허용치','number'],trials:['전압당 MC 시행','number'],seed:['MC 시드','number'],
 matchTemperatureK:['비교 모델 온도 [K]','number'],matchOpticalPowerW:['비교 모델 광파워 [W]','number'],
 compareMC:['동일 조건의 MC도 계산','check'],
 compareRelative:['일차 응답 일정 가정으로 기준비 비교','check'],noiseMinHz:['잡음 평균 하한 [Hz]','number'],noiseMaxHz:['잡음 평균 상한 [Hz]','number'],
 fieldMin:['최소 전계 [V/m]','number'],fieldMax:['최대 전계 [V/m]','number'],probeEnergyEv:['율 표의 확인 에너지 [eV]','number'],
 fitNonlocal:['비국소 적합 실행','check'],fitMinFactor:['A 배수 하한','number'],fitMaxFactor:['A 배수 상한','number'],
 fitRoundTrip:['정방향 재귀에서 A 복원','check'],fitElectronInitialA:['적합 시작값 Aₑ [m⁻¹]','number'],fitHoleInitialA:['적합 시작값 Aₕ [m⁻¹]','number'],
 fitHoldoutBiasV:['검증용 바이어스 [V] · 적합에서 제외','number'],fitGridPoints:['정방향 및 적합 격자 수','number'],
 equivalentBulk:['균일 전계의 등가 벌크 변환','check'],
 part2Mode:['계산 항목','choice'],firstStartNm:['시작 깊이 [nm] · 비우면 중앙','number'],firstCarrier:['첫 사건의 전하 종류','choice'],
 firstSigned:['논문 방식의 전자(−)·정공(+) 거리','check'],firstDistanceUnit:['이동 거리 단위','choice'],firstDensityUnit:['확률밀도 단위','choice'],
 reverseBiasMagnitude:['전압축을 역바이어스 크기로 표시','check'],gainLog:['증배축을 로그로 표시','check']
};
const choicesFor={
 part2Mode:{both:'첫 이온화와 평균 증배',first:'첫 이온화 분포',gain:'전압별 평균 증배'},
 firstCarrier:{both:'전자와 정공',electron:'전자',hole:'정공'},
 firstDistanceUnit:{nm:'nm',um:'µm'},firstDensityUnit:{m:'m⁻¹',um:'µm⁻¹'}
};
const injectionChoices={electron:'경계 전자 주입',hole:'경계 정공 주입',internal_pair:'내부 광생성'};
let section=0,tables={},settings={},sourceTable='',version=0,revision=0,active=null,loadingInput=false,lastResult=null,presetChoice='blank';
const outputs=new Map(),drafts=new Map(),workspaces=new Map(),sentCoefficients=new Map();
const pageSize=12;
let editorPage=0;
function option(value,label){const n=el('option',label);n.value=value;return n;}
async function fetchJson(url,opts){
 const r=await fetch(url,opts),v=await r.json();
 if(!r.ok)throw Error(v.error??'요청 실패');
 return v;
}
function show(id,msg,error=false){const n=$(id);n.textContent=msg;n.dataset.error=String(error);}
function setLoadingInput(loading){
 loadingInput=loading;
 for(const id of ['run','file','preset'])$(id).disabled=loading;
}
function save(blob,name){
 const url=URL.createObjectURL(blob),a=el('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function jsonFile(data,name){save(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),name);}
function csvFile(rows,keys,name){save(new Blob(['\uFEFF',encodeTable(rows,keys)],{type:'text/csv;charset=utf-8'}),name);}
function inputChanged(){
 version=++revision;
 if(lastResult)show('status','입력이 바뀌었습니다. 결과는 이전 계산입니다.');
}
function tableText(name){return encodeTable(tables[name]??[],visibleColumns(columns[name]),'\t');}
function acceptDraft(){
 if(!sourceTable||!drafts.has(sourceTable))return;
 const value=$('grid').value;
 const rows=decodeTable(value,sourceTable);
 const keys=visibleColumns(columns[sourceTable]),key=r=>JSON.stringify(keys.map(k=>r[k]??null));
 const originals=new Map();
 for(const row of tables[sourceTable]??[]){
  const id=key(row);
  if(!originals.has(id))originals.set(id,[]);
  originals.get(id).push(row);
 }
 tables[sourceTable]=rows.map(row=>({...originals.get(key(row))?.shift(),...row}));
 drafts.delete(sourceTable);
}
function setInputTable(name){
 editorPage=0;
 sourceTable=name;
 $('input-table').value=name;
 $('grid').value=drafts.get(name)??tableText(name);
 renderInputRows();
 $('column-help').textContent={Samples:'패널과 구조별로 다른 sample_id를 쓰세요. 두께는 nm, 면적은 cm²입니다.',
  Measurements:'전압·파장 단위를 유지하세요. 순광전류 계산은 광·암 전류 또는 전류밀도 중 한 방식을 씁니다.',
  Field:'0~두께의 E(x), 활성층 전압, 또는 명시적 terminal_voltage_assumption 중 하나를 입력하세요.',
  Generation:'같은 시료·전압·파장의 위치별 자유쌍 가중치 또는 uniform 한 행을 입력하세요.',
  Ionization:'문턱 이후(enabled), 국소(local), 벌크(bulk) 중 계수 정의를 지정하세요.',
  Noise:'같은 measurement_id의 광·암 ASD를 A/√Hz로 입력하세요.',
  Alternative:'독립 예측 증배와 자료 분할 calibration 또는 holdout을 입력하세요.'}[name]??'열 제목에 표시된 단위로 입력하세요.';
}
function renderInputRows(){
 const host=$('editable-rows');host.replaceChildren();
 const rows=tables[sourceTable]??[],keys=visibleColumns(columns[sourceTable]??[]);
 const lastPage=Math.max(0,Math.ceil(rows.length/pageSize)-1);
 editorPage=Math.min(editorPage,lastPage);
 const start=editorPage*pageSize,end=Math.min(start+pageSize,rows.length);
 $('prev-rows').disabled=editorPage===0;$('next-rows').disabled=editorPage>=lastPage;
 $('editor-count').textContent=rows.length?(start+1)+'–'+end+' / '+rows.length+'행':'입력 행 없음';
 const table=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
 for(const key of keys){const th=el('th',fieldLabel(key));th.title=key;tr.append(th);}
 tr.append(el('th','행 삭제'));
 head.append(tr);
 for(let i=start;i<end;i++){
  const row=rows[i],line=el('tr');
  for(const key of keys){
   const c=el('td'),injection=section===6&&key==='injection_type',field=el(injection?'select':'input');
   if(injection)field.append(option('','선택하세요'),...Object.entries(injectionChoices).map(([id,label])=>option(id,label)));
   else{field.type=isNumericColumn(key)?'number':'text';field.step='any';}
   field.value=row[key]??'';field.setAttribute('aria-label',(i+2)+'행 '+fieldLabel(key));
   field.addEventListener('change',()=>{
    if(field.validity.badInput){show('input-status',key+'의 숫자 형식을 확인하세요.',true);return;}
    if(field.value.trim()==='')delete row[key];
    else row[key]=field.type==='number'?field.valueAsNumber:field.value.trim();
    $('grid').value=tableText(sourceTable);drafts.delete(sourceTable);
    renderSettings();inputSummary();inputChanged();
   });
   c.append(field);line.append(c);
  }
  const last=el('td'),del=el('button','삭제');del.type='button';del.setAttribute('aria-label',(i+2)+'행 삭제');
  del.addEventListener('click',()=>{
   rows.splice(i,1);$('grid').value=tableText(sourceTable);
   renderInputRows();renderSettings();inputSummary();inputChanged();
  });
  last.append(del);line.append(last);body.append(line);
 }
 table.append(head,body);host.append(table);
}
function inputSummary(){
 show('input-status',Object.entries(tables).filter(([,r])=>r.length).map(([k,r])=>(headings[k]??k)+' '+r.length+'행').join(' · ')||'입력 파일을 불러오거나 표를 붙여넣으세요.');
}
function renderSettings(){
 const host=$('parameters');host.replaceChildren();
 const [primary,advanced]=sectionSettings[section-1],more=el('details'),grid=el('div');grid.className='parameter-grid';
 more.append(el('summary','추가 계산 조건'),grid);
 for(const key of [...primary,...advanced]){
  const [label,kind]=params[key],wrap=el('label',label);
  let field,value=settings[key];
  if(kind==='choice'){
   field=el('select');
   const choices=Object.entries(choicesFor[key]);
   field.append(...choices.map(([id,label])=>option(id,label)));
   field.value=value??choices[0][0];
  }else if(['material','sample','electron','hole'].includes(kind)){
   field=el('select');
   let list;
   if(kind==='material')list=[...new Set([...(tables.Ionization??[]),...(tables.Coefficients??[]),...(tables.RateLaw??[]),...(tables.RateTable??[])].map(r=>r.material_id).filter(Boolean))];
   else list=(tables.Samples??[]).filter(r=>kind==='sample'||r.injection_type===kind).map(r=>r.sample_id).filter(Boolean);
   field.append(option('',kind==='sample'?'전체 시료':'선택하세요'));
   if(kind==='material'&&value&&!list.includes(value))list.unshift(value);
   for(const name of list)field.append(option(name,generalLabel(name)));
   field.value=list.includes(value)?value:'';
   if(kind!=='material'&&value&&!list.includes(value))delete settings[key];
  }else{
   field=el('input');field.type=kind==='check'?'checkbox':'number';
   if(kind==='check'){field.checked=value===true;wrap.className='check';}
   else {field.step='any';field.value=value??'';}
  }
  field.id='param-'+key;
  field.addEventListener('input',()=>{
   const v=kind==='check'?field.checked:kind==='number'?field.valueAsNumber:field.value;
   if(v===''||Number.isNaN(v))delete settings[key];else settings[key]=v;
   inputChanged();
  });
  wrap.append(field);(primary.includes(key)?host:grid).append(wrap);
 }
 host.append(more);
}
function apply(data,replace){
 if(replace){
  tables=structuredClone(data.tables??{});
  settings={electronDarkFactor:20,holeDarkFactor:5,...data.settings};
  drafts.clear();
 }else{
  for(const [name,rows] of Object.entries(data.tables??{}))if(Object.hasOwn(columns,name)){tables[name]=rows;drafts.delete(name);}
 }
 if(section<=sectionTables.length){
  setInputTable(sourceTable&&relevant[section-1].includes(sourceTable)?sourceTable:relevant[section-1][0]);
  renderSettings();
 }
 inputSummary();inputChanged();
}
function switchSection(n){
 if(active||loadingInput||n===section)return;
 try{acceptDraft();}catch(e){show('input-status',e.message,true);$('table-editor').open=true;return;}
 if(section>=1)workspaces.set(section,{tables,settings,sourceTable,version,presetChoice});
 section=n;
 for(const [i,b] of [...$('sections').children].entries())b.setAttribute('aria-current',i+1===n?'page':'false');
 ({tables,settings,sourceTable,version,presetChoice}=workspaceFor(n));
 assistant.refreshSection();
 const selector=$('preset'),custom=option('custom','직접 입력한 데이터');
 custom.disabled=true;custom.hidden=true;
 selector.replaceChildren(option('blank','빈 입력'),...(catalog?.[n-1]??[]).map(([id,label])=>option(id,label)),custom);
 selector.value=presetChoice;
 $('input-table').replaceChildren(...relevant[n-1].map(k=>option(k,headings[k])));
 setInputTable(sourceTable||relevant[n-1][0]);renderSettings();inputSummary();
 lastResult=outputs.get(n)??null;
 drawResult();
 show('status',lastResult?(lastResult.version===version?'계산 결과':'저장된 이전 입력 결과'):'');
}
function tableDef(){
 if(!lastResult)return {rows:[],keys:[]};
 const rows=lastResult.result.tables[$('result-table').value]??[];
 return {rows,keys:[...new Set(rows.flatMap(Object.keys))]};
}
function showTable(){
 const {rows,keys:allKeys}=tableDef(),host=$('table'),name=$('result-table').value;
 const front=['sample_id','hole_sample_id','carrier','bias_V','wavelength_nm','field_V_per_m','energy_eV','x_nm',
  'M_selection','Mexp','Msim','eqe_ratio','Fexp','Fsim','alpha_per_m','beta_per_m','k','rate_s_inv','status','simulation_status'];
 const visible=visibleColumns(allKeys),keys=[...front.filter(k=>visible.includes(k)),...visible.filter(k=>!front.includes(k))];
 const supportsWalk=walkTables().includes(name)||(section===4&&name==='NoiseVsGain');
 host.replaceChildren();$('export-csv').disabled=!rows.length;
 if(!rows.length){host.append(el('p','표시할 행이 없습니다.'));return;}
 const tab=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');
 if(supportsWalk)header.append(el('th','수식'));
 for(const key of keys){const th=el('th',fieldLabel(key));th.title=key;header.append(th);}
 head.append(header);
 for(const [i,row] of rows.slice(0,200).entries()){
  const tr=el('tr');
  if(supportsWalk){
   const td=el('td'),button=el('button','보기');button.type='button';
   button.className='row-action';button.setAttribute('aria-label',rowLabel(name,row)+' 계산 보기');
   button.addEventListener('click',()=>selectWalkRow(name,i,true));td.append(button);tr.append(td);
  }
  for(const key of keys){const td=el('td',formatValue(row[key]));tr.append(td);}
  body.append(tr);
 }
 tab.append(head,body);host.append(tab);
 if(rows.length>200)host.append(el('p','화면 200행 · 전체 '+rows.length+'행은 파일에 있습니다.'));
}
function chartState(){
 const def=lastResult?.result.charts[Number($('chart-selector').value)];
 return {def,rows:def?(lastResult.result.tables[def.table]??[]):[]};
}
function chartGroup(def,row){return JSON.stringify((def.conditionBy??def.group).map(k=>row[k]??null));}
function showChart(refresh=false){
 const {def,rows}=chartState(),selector=$('group-selector');
 if(refresh){
  const keys=def?[...new Set(rows.map(row=>chartGroup(def,row)))]:[];
  const fields=def?.conditionBy??def?.group??[];
  const separate=keys.length>18||fields.includes('bias_V')||fields.includes('measurement_id');
  const opts=(separate?[]:[option('','전체 곡선')]).concat(keys.map(k=>option(k,JSON.parse(k).filter(v=>v!==null).map(formatValue).join(' / ')||'지정 조건')));
  selector.replaceChildren(...opts);
  $('group-label').hidden=keys.length<=1;
 }
 const sub=selector.value&&def?rows.filter(r=>chartGroup(def,r)===selector.value):rows;
 const svg=drawChart($('chart'),def,sub);
 $('export-png').disabled=$('export-svg').disabled=!svg;
 $('chart-walk').disabled=!svg||!walkTables().includes(def.table);
}
const transferKey=r=>JSON.stringify([r.sample_id,r.hole_sample_id,r.wavelength_nm,r.temperature_K,r.optical_power_W]);
function transferRows(){return lastResult?.result.tables.Coefficients?.filter(r=>r.status==='computed')??[];}
function walkTables(){
 return [['Coefficients','SelectionGains','FitLaws','FitConditions','FitSpatial','FitRecurrence'],['Gains'],['Gains'],
  ['NoiseMeasured','Gains','NoiseVsGain','NoisePSD','Spatial','FirstEvent','Measurements','Iterations','Mechanisms'],
  ['GaNFig12','RateVsEnergy','CoefficientVsField','CoefficientVsBias','SpatialProfiles'],
  ['FirstIonization','GainVsBias','Spatial','Measurements','Iterations']][section-1]??[];
}
function walkOption(name,index){
 const row=lastResult.result.tables[name][index];
 return option(JSON.stringify([name,index]),headings[name]+' · '+rowLabel(name,row));
}
function selectWalkRow(name,index,reveal=false){
 const control=$('walk-row'),key=JSON.stringify([name,index]);
 if(![...control.options].some(o=>o.value===key))control.append(walkOption(name,index));
 control.value=key;
 updateWalk();
 if(reveal){$('walkthrough').open=true;control.focus();}
}
function updateWalk(){
 const value=$('walk-row').value,result=lastResult?.result;
 let example;
 if(value&&result){
  const [name,index]=JSON.parse(value);
  example=walkthrough(result,name,result.tables[name][index]);
 }
 renderWalkthrough($('walk-steps'),example);
}
function initWalk(result){
 const control=$('walk-row');
 const choices=[],ranked=[];
 for(const name of walkTables()){
  const rows=result.tables[name]??[];
  const gap=Math.max(1,Math.ceil(rows.length/160));
  const indices=rows.flatMap((_,i)=>i%gap===0||i===rows.length-1?[i]:[]);
  for(const i of indices){
   const row=rows[i],example=walkthrough(result,name,row);
   choices.push(walkOption(name,i));
   if(example.steps.length)ranked.push({name,i,score:example.steps.length+(name==='Gains'&&Number.isFinite(row.Msim)?2:0)});
  }
 }
 control.replaceChildren(...choices);control.disabled=!choices.length;
 const best=ranked.sort((a,b)=>b.score-a.score)[0];
 if(best)selectWalkRow(best.name,best.i);else updateWalk();
 $('model-conditions').replaceChildren(...modelConditions[section-1].map(s=>el('li',s)));
}
function drawResult(){
 $('results').hidden=!lastResult;
 if(!lastResult)return;
 const result=lastResult.result,choices=section===1?[...new Set(transferRows().map(transferKey))]:[];
 $('coefficient-transfer').hidden=!choices.length;
 $('transfer-group').replaceChildren(...choices.map(key=>option(key,JSON.parse(key).filter(v=>v!==null&&v!==undefined).join(' / '))));
 const chartOpts=result.charts.map((c,i)=>({c,i}));
 const available=chartOpts.filter(({c})=>(result.tables[c.table]??[]).some(r=>c.ys.some(y=>Number.isFinite(r[y]))));
 $('chart-selector').replaceChildren(...(available.length?available:chartOpts).map(({c,i})=>option(i,chartTitle(c))));
 const order=Object.keys(result.tables).filter(k=>!['Provenance','Sources'].includes(k));
 $('result-table').replaceChildren(...order.map(k=>option(k,(headings[k]??k)+' · '+result.tables[k].length+'행')));
 const preferred=section===1?['FitLaws','Fit','Coefficients','SelectionGains','Measurements']:section===4?['NoiseVsGain','Gains','Diagnostics']:
  section===5?['GaNFig12','RateVsEnergy','CoefficientVsField','Diagnostics']:section===6?
  ['FirstIonization','GainVsBias','Measurements','Diagnostics']:['Gains','Diagnostics','Measurements'];
 $('result-table').value=preferred.find(k=>result.tables[k]?.length)??order[0];
 const hi=$('highlights');hi.replaceChildren();
 if(section===1&&result.tables.Fit?.length){
  const row=result.tables.Fit[0],message=row.reason??(row.provenance==='forward_recovery'?'정방향 계산값으로 A 복원 · 수치 검산':'선택 주입 실측값으로 A 적합');
  const cell=el('span',message);cell.className='highlight';hi.append(cell);
 }
 const values=result.tables.Gains??result.tables.GainVsBias??result.tables.Coefficients??result.tables.RateVsEnergy??[];
 if(section===6){
  const cell=el('span','거리당 이온화 법칙으로 계산 · 실제 소자의 FBMC 입력 필요');cell.className='highlight';hi.append(cell);
 }
 if([2,3,4].includes(section)&&values.some(r=>Number.isFinite(r.Msim))&&!values.some(r=>Number.isFinite(r.Mexp))){
  const cell=el('span','모델 증배 계산 · 실측 증배 입력 대기');cell.className='highlight';hi.append(cell);
 }
 const identity=new Set(values.filter(r=>Number.isFinite(r.Msim??r.k??r.rate_s_inv)).map(r=>JSON.stringify([r.sample_id,r.bias_V,r.wavelength_nm,r.temperature_K,r.optical_power_W,r.energy_eV])));
 if(identity.size){const cell=el('span','수치가 반환된 조건 '+identity.size);cell.className='highlight';hi.append(cell);}
 const missed=result.tables.Diagnostics?.filter(r=>r.reason||r.status==='missing_or_invalid_input')??[];
 if(missed.length){const cell=el('span','입력 확인이 필요한 조건 '+missed.length);cell.className='highlight';hi.append(cell);}
 initWalk(result);
 showChart(true);showTable();
}
function snapshot(){
 acceptDraft();
 const inputTables=Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.filter(r=>Object.keys(r).length)]));
 return {section,tables:structuredClone(inputTables),settings:structuredClone(settings)};
}
function applyAssistantDraft(draft){
 if(section!==draft.section||active||loadingInput)throw Error('이 초안을 만든 메뉴에서 입력을 열거나 계산하는 작업이 끝난 뒤 반영하세요.');
 acceptDraft();
 if(draft.baseVersion!==version)throw Error('입력이 바뀌었습니다. 채팅에서 초안을 갱신한 뒤 반영하세요.');
 if(draft.blocked)throw Error('입력 미리보기의 충돌을 해결한 뒤 반영하세요.');
 const merged=mergeInputDraft({tables,settings},draft);
 const {issues}=merged;
 if(issues.length)throw Error('기존 입력과 충돌합니다. '+issues[0]);
 Object.assign(settings,draft.settings);
 const patch=Object.fromEntries(Object.keys(draft.tables).filter(name=>draft.tables[name].length).map(name=>[name,merged.tables[name]]));
 apply({tables:patch},false);
 presetChoice='custom';$('preset').value=presetChoice;
 show('status','입력 초안을 반영했습니다. 계산 실행을 누르세요.');
}
async function run(){
 if(active||loadingInput)return;
 try{
  const input=snapshot(),atVersion=version,current=section;
  active=new AbortController();
  $('run').disabled=true;$('cancel').disabled=false;$('file').disabled=true;$('preset').disabled=true;
  show('status','계산 중');
  const result=await fetchJson('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'pbs_study',input}),signal:active.signal});
  lastResult={result,version:atVersion};outputs.set(current,lastResult);drawResult();
  show('status',version===atVersion?'계산 완료 · 각 행의 상태를 확인하세요.':'입력이 바뀌었습니다. 결과는 이전 계산입니다.');
 }catch(e){
  if(e.name==='AbortError')show('status','계산이 중단됐습니다.');
  else show('status',generalLabel(e.message),true);
 }finally{active=null;$('run').disabled=false;$('cancel').disabled=true;$('file').disabled=false;$('preset').disabled=false;}
}
for(const [i,label] of labels.entries()){
 const b=el('button',(i+1)+'. '+label);b.type='button';b.addEventListener('click',()=>switchSection(i+1));$('sections').append(b);
}
$('preset').addEventListener('change',async()=>{
 if(active||loadingInput)return;
 const menu=section,id=$('preset').value;
 setLoadingInput(true);
 try{
  const data=await fetchJson('/api/study/preset?id='+encodeURIComponent(id));
  if(section!==menu||$('preset').value!==id)return;
  presetChoice=id;
  if(menu>1&&id!=='blank'&&sentCoefficients.size){
   const existing=data.tables.Coefficients??[];
   const received=[...sentCoefficients.values()].flat();
   data.tables.Coefficients=[...existing,...received.filter(r=>!existing.some(x=>x.material_id===r.material_id))];
  }
  apply(data,true);
 }catch(e){if(section===menu){$('preset').value=presetChoice;show('input-status',e.message,true);}}
 finally{setLoadingInput(false);}
});
$('file').addEventListener('change',async()=>{
 const file=$('file').files[0];if(!file||active||loadingInput)return;
 const owner=section;
 setLoadingInput(true);
 try{
  acceptDraft();
  const ext=file.name.split('.').at(-1).toLowerCase();
  if(['pptx','xlsx'].includes(ext)){
   const data=await fetchJson('/api/study/import?format='+ext+'&name='+encodeURIComponent(file.name),{method:'POST',body:file});
   if(section!==owner)return;
   apply({tables:data},false);
  }else if(ext==='json'){
   const data=JSON.parse(await file.text()),input=data.request?.input??data.input??data;
   if(section!==owner)return;
   if(!input.tables)throw Error('기획안 앱의 입력 JSON이 필요합니다.');
   apply(input,true);
  }else{
   const basename=file.name.replace(/\.[^.]+$/,'');
   const match=Object.keys(columns).find(k=>k.toLowerCase()===basename.toLowerCase()),name=match??sourceTable;
   if(!name)throw Error('CSV를 넣을 입력 표를 선택하세요.');
   const rows=decodeTable(await file.text(),name);
   if(section!==owner)return;
   apply({tables:{[name]:rows}},false);
  }
  presetChoice='custom';$('preset').value=presetChoice;
  show('status','연구 데이터를 불러왔습니다.');
 }catch(e){if(section===owner){show('input-status',e.message,true);$('table-editor').open=true;}}
 finally{$('file').value='';setLoadingInput(false);}
});
$('input-table').addEventListener('change',e=>{
 try{acceptDraft();setInputTable(e.target.value);renderSettings();inputSummary();}
 catch(err){e.target.value=sourceTable;show('input-status',err.message,true);}
});
$('grid').addEventListener('input',()=>{
 drafts.set(sourceTable,$('grid').value);inputChanged();
 try{acceptDraft();renderInputRows();renderSettings();inputSummary();}catch(e){show('input-status',e.message,true);}
});
$('prev-rows').addEventListener('click',()=>{editorPage--;renderInputRows();});
$('next-rows').addEventListener('click',()=>{editorPage++;renderInputRows();});
$('add-row').addEventListener('click',()=>{
 if(drafts.has(sourceTable)){show('input-status','붙여넣은 표의 오류를 먼저 확인하세요.',true);return;}
 const rows=tables[sourceTable]??(tables[sourceTable]=[]);
 rows.push({});editorPage=Math.floor((rows.length-1)/pageSize);
 $('grid').value=tableText(sourceTable);renderInputRows();inputChanged();
 const inputs=$('editable-rows').querySelectorAll('tbody tr:last-child input');
 inputs[0]?.focus();
});
$('save-table-template').addEventListener('click',()=>csvFile([],columns[sourceTable],sourceTable+'.csv'));
$('save-input').addEventListener('click',()=>{try{jsonFile(snapshot(),'pbs-study-input.json');}catch(e){show('input-status',e.message,true);}});
$('run').addEventListener('click',run);
$('cancel').addEventListener('click',()=>active?.abort());
$('chart-selector').addEventListener('change',()=>showChart(true));
$('group-selector').addEventListener('change',()=>showChart());
$('chart-walk').addEventListener('click',()=>{
 const {def,rows}=chartState(),group=$('group-selector').value;
 if(!def)return;
 const i=rows.findIndex(row=>(!group||chartGroup(def,row)===group)&&
  Number.isFinite(row[def.x])&&def.ys.some(y=>Number.isFinite(row[y])&&(!def.logY||row[y]>0)));
 if(i>=0)selectWalkRow(def.table,i,true);
});
$('result-table').addEventListener('change',showTable);
$('walk-row').addEventListener('change',updateWalk);
$('transfer-coefficients').addEventListener('click',()=>{
 try{
  if(lastResult.version!==version)throw Error('입력이 바뀌었습니다. 현재 조건으로 다시 실행하세요.');
  const rows=transferRows().filter(r=>transferKey(r)===$('transfer-group').value);
  const seen=new Set(rows.map(r=>r.field_V_per_m));
  if(seen.size!==rows.length||seen.size<2)throw Error('같은 측정 조건에 서로 다른 전계 두 점 이상이 필요합니다.');
  const material_id='local-'+rows[0].sample_id+'-'+rows[0].hole_sample_id;
  const sent=[];
  for(const r of rows)for(const [carrier,coefficient_per_m] of [['electron',r.alpha_per_m],['hole',r.beta_per_m]]){
   sent.push({material_id,carrier,field_V_per_m:r.field_V_per_m,coefficient_per_m,coefficient_definition:'local',threshold_eV:0,
    source:'1번 선택 주입 역산 · '+r.sample_id+' / '+r.hole_sample_id,provenance:r.provenance,
    ...(r.temperature_K?{temperature_K:r.temperature_K}:{})});
  }
  sentCoefficients.set(material_id,structuredClone(sent));
  for(const target of [2,3,4,5]){
   const saved=workspaceFor(target);
   const existing=(saved.tables.Coefficients??[]).filter(r=>r.material_id!==material_id);
   saved.tables.Coefficients=[...existing,...structuredClone(sent)];
   saved.version=++revision;
   workspaces.set(target,saved);
  }
  show('status',material_id+'의 국소 계수 표를 추가했습니다. 2~5번에서 재료를 선택할 수 있습니다.');
 }catch(e){show('status',e.message,true);}
});
$('export-json').addEventListener('click',()=>jsonFile(lastResult.result,'pbs-study-run.json'));
$('export-csv').addEventListener('click',()=>{const {rows,keys}=tableDef();csvFile(rows,keys,$('result-table').value+'.csv');});
$('export-xlsx').addEventListener('click',async()=>{
 try{
  const r=await fetch('/api/study/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...lastResult.result.tables,Diagnostics:[...(lastResult.result.tables.Diagnostics??[]),{record:'execution',...lastResult.result.run}]})});
  if(!r.ok)throw Error((await r.json()).error);
  save(await r.blob(),'pbs-study-results.xlsx');
 }catch(e){show('status',e.message,true);}
});
function graphic(){return new Blob([new XMLSerializer().serializeToString($('chart').querySelector('svg'))],{type:'image/svg+xml;charset=utf-8'});}
$('export-svg').addEventListener('click',()=>save(graphic(),'pbs-study-graph.svg'));
$('export-png').addEventListener('click',async()=>{
 const url=URL.createObjectURL(graphic());
 try{
  const img=new Image();img.src=url;await img.decode();
  const canvas=el('canvas');canvas.width=img.naturalWidth*2;canvas.height=img.naturalHeight*2;
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob=>{if(blob)save(blob,'pbs-study-graph.png');else show('status','PNG 변환이 실패했습니다.',true);},'image/png');
 }catch(e){show('status',e.message,true);}finally{URL.revokeObjectURL(url);}
});
const [blank,catalog]=await Promise.all([
 fetchJson('/api/study/preset?id=blank'),
 fetchJson('/api/study/catalog').catch(()=>null)
]);
if(!Array.isArray(catalog)){
 const notice=el('p','이 탭은 이전 버전의 서버에 연결돼 있습니다. 최신 예제를 사용하려면 fbmc_recurrence의 start.cmd를 다시 열고 새 탭을 사용하세요.');
 notice.className='message';notice.dataset.error='true';notice.setAttribute('role','alert');
 $('workspace').before(notice);
}
function workspaceFor(menu){
 return workspaces.get(menu)??{tables:structuredClone(blank.tables),
  settings:{...blank.settings,electronDarkFactor:20,holeDarkFactor:5},sourceTable:'',
  version:++revision,presetChoice:'blank'};
}
const assistant=setupInputAssistant({fetchJson,getInput:()=>({tables,settings,section,version}),applyDraft:applyAssistantDraft,
 tableLabel:key=>headings[key]??key,settingLabel:key=>params[key]?.[0]??key});
switchSection(1);
