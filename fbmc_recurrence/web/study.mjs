import {columns,decodeTable,encodeTable,isNumericColumn} from '/study-tables.mjs';
import {drawChart} from '/study-chart.mjs';
import {chartTitle,fieldLabel,formatValue,generalLabel,visibleColumns} from '/study-display.mjs';
import {renderWalkthrough,rowLabel,walkthrough} from '/study-walkthrough.mjs';
import {setupInputAssistant} from '/study-assistant.mjs';
import {mergeInputDraft} from '/study-input-draft.mjs';
import {rowIdentity,sectionSettings,sectionTables} from '/study-input-contract.mjs';
import {chartHelp,fieldHelp,helpButton,helpTarget,installStudyHelp,settingHelp,tableHelp,valueHelp} from '/study-help.mjs';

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
 mcPrecision:['정밀 MC 검산 · 전압당 50,000회','check'],
 matchTemperatureK:['비교 모델 온도 [K]','number'],matchOpticalPowerW:['비교 모델 광파워 [W]','number'],
 compareMC:['동일 조건의 MC도 계산','check'],
 compareRelative:['일차 응답 일정 가정으로 기준비 비교','check'],noiseMinHz:['잡음 평균 하한 [Hz]','number'],noiseMaxHz:['잡음 평균 상한 [Hz]','number'],
 noiseLocalReference:['순수 전자 주입 국소 잡음 참조선','check'],
 noiseMqwReference:['GaAs/GaAsBi Fig. 7 원문 판독점','check'],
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
const stageInfo=[
 ['전자·정공 광전류와 암전류 또는 직접 측정한 Mₑ·Mₕ, 시료 두께, 전계, 일차전류 기준',
  '전자·정공 증배 → 전계·전압별 α, β, k · 조건이 충분하면 비국소 A 적합',['SelectionGains','Coefficients','FitLaws']],
 ['1번 계수 또는 제공 계수, 전계, 내부 자유전하쌍 생성분포',
  'RPL-MC 평균 M, 시행별 증배 분포, 표준오차와 잘림',['Gains','MCBatches','GainDistribution','FirstEvent']],
 ['같은 계수·전계·생성분포, 실측 광전류 또는 EQE',
  '재귀 M과 실측 M 또는 기준비, 깊이별 쌍 증배와 수렴',['Gains','MCBatches','Spatial','Iterations']],
 ['같은 계수·전계·생성분포, 동일 측정 ID의 광·암 ASD, 일차전류와 대역',
  '실측·모델 F(M), 광·암 PSD와 차감, 국소 잡음 참조와 대체 모델 잔차',['NoiseVsGain','NoiseMeasured','NoisePSD','NoiseBandAverages','NoisePaperComparison','NoiseKComparison','Mechanisms']],
 ['전계별 계수는 1번 또는 사용자 표, 에너지별 율은 독립 RateTable·RateLaw',
  '전압·전계별 α, β, k 및 운동에너지별 초당 이온화율',['CoefficientVsBias','CoefficientVsField','RateVsEnergy']],
 ['공유 계수·전계와 시작 위치, 전하 종류, 주입 방식·필요 시 생성분포',
  '첫 이온화 PDF·CDF와 탈출확률, 전압별 평균 증배',['FirstIonization','GainVsBias']]
];
Object.assign(headings,{InputAudit:'실제로 사용한 입력과 출처',Workflow:'연결 및 가정',UpstreamGains:'1번 전자·정공 증배',LinkedCoefficients:'1번 연결 계수 및 외삽',Sources:'자료 출처',Provenance:'자료 출처',NoiseKComparison:'잡음 유효 k와 계수비'});
Object.assign(headings,{NoiseBandAverages:'반복별 PSD 대역 평균',NoisePaperComparison:'Fig. 7 원문과 동일 증배 비교',MCBatches:'MC 배치별 결과와 잘림'});
const sharedKeys=new Set(['referenceV','materialId','electronSampleId','holeSampleId','localInverse','assumeDark','electronDarkFactor',
 'holeDarkFactor','assumeReferencePrimary','assumeTerminalField','assumeUniformGeneration','projectBreakdownV','wavelengthNm',
 'gridPoints','gridTolerance','refine','trials','seed','mcPrecision','matchTemperatureK','matchOpticalPowerW','fitNonlocal','fitMinFactor',
 'fitMaxFactor','fitGridPoints']);
let section=0,tables={},settings={},sourceTable='',version=0,revision=0,active=null,loadingInput=false,lastResult=null,presetChoice='blank';
const outputs=new Map(),drafts=new Map(),workspaces=new Map(),sentCoefficients=new Map();
let project=null,linkedMode=false,chartSelection=null;
const pageSize=12;
let editorPage=0;
function option(value,label){const n=el('option',label);n.value=value;return n;}
function controlHelp(label,control,text){
 if(!text)return label;
 const wrapper=el('div');wrapper.className='control-with-help';
 const help=helpButton([...label.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()||control.getAttribute('aria-label')||'입력',text);
 if(label.isConnected)label.replaceWith(wrapper);
 wrapper.append(label,help);helpTarget(control,text);
 return wrapper;
}
const controls={
 preset:'현재 메뉴에 해당하는 예제를 선택합니다. 연결 연구에서 예제로 전환했다가 다시 돌아올 수 있습니다.',
 file:'표준 XLSX, CSV·TSV, 지원 PPTX 및 앱 JSON을 엽니다. 연결 연구에서 자유 양식은 입력 도우미로 열을 연결합니다.',
 'assistant-message':'추가할 시료 ID, 전압·파장·단위, 값 또는 원본 열을 적습니다. 계산에는 검토 후 반영한 초안만 사용합니다.',
 'assistant-file':'PPTX, XLSX, CSV 또는 TSV를 첨부합니다. 보내기를 누르면 연결된 API에 열 매핑에 필요한 맥락이 전달될 수 있습니다.',
 'assistant-table':'입력 도우미의 초안에서 검토할 표를 선택합니다. 원본 열과 단위가 올바른지 확인하세요.',
 'input-table':'현재 메뉴에서 편집할 입력 자료를 선택합니다. 표 머리글과 각 셀에서 단위·용도를 볼 수 있습니다.',
 grid:'표준 열 이름이 들어 있는 첫 줄과 함께 붙여넣습니다. 수치가 비어 있을 때는 빈 셀을 유지하세요.',
 'transfer-group':'2~6번에 전달할 전자·정공 역산 조건을 선택합니다. 파장·온도·광파워가 같은 한 조건입니다.',
 'chart-selector':'보고 싶은 물리량을 선택합니다. 그래프 설명에서 두 축의 뜻과 단위, 로그 표시 조건을 볼 수 있습니다.',
 'group-selector':'시료·바이어스·파장 등 그래프에 표시할 조건을 좁힙니다.',
 'result-table':'현재 실행에서 볼 결과 표를 선택합니다. 머리글에 항목별 정의와 단위가 표시됩니다.',
 'walk-row':'실제 수치 대입을 살펴볼 시료·바이어스·전하 등의 조건입니다.'
};
const actionHelp={
 'open-project':'원본과 가정을 여러 메뉴에서 함께 쓰는 연결 연구와 독립 예제 사이를 오갑니다.',
 'save-input-xlsx':'현재 입력 표를 Excel로 저장합니다. 계산 결과 Excel은 결과 영역에서 저장합니다.',
 'save-input':'현재 입력 표와 시뮬레이션 설정을 다시 불러올 수 있는 JSON으로 저장합니다.',
 'assistant-send':'질문과 첨부 자료의 일부를 연결된 API에 보내 입력 초안을 만듭니다. 반영 전에 내용과 출처를 확인하세요.',
 'assistant-apply':'미리보기에서 확인한 표와 설정을 현재 계산 입력에 넣습니다.',
 'assistant-reset':'이 도우미 세션의 대화와 첨부를 비웁니다.',
 'assistant-stop':'현재 답변 요청을 중단합니다.',
 run:'현재 입력으로 선택한 시뮬레이션을 실행합니다. 연결 연구에서는 앞 단계의 계수도 현재 입력에서 갱신합니다.',
 cancel:'진행 중인 계산을 중단합니다.',
 'export-xlsx':'결과표, 진단과 출처를 Excel 통합 문서로 저장합니다.',
 'export-json':'입력, 결과 및 실행 기록을 JSON으로 저장합니다.',
 'export-csv':'현재 선택한 결과 표의 전체 행을 CSV로 저장합니다.',
 'export-svg':'현재 선택한 조건의 그래프를 벡터 SVG로 저장합니다.',
 'export-png':'현재 선택한 조건의 그래프를 이미지 PNG로 저장합니다.',
 'chart-walk':'그래프에서 선택한 점의 계산으로 이동합니다. 점을 고르지 않았다면 현재 조건의 첫 유효한 행을 엽니다.',
 'transfer-coefficients':'선택한 국소 계수 표를 뒤 메뉴의 입력 후보로 보냅니다.',
 'save-table-template':'선택한 표의 열 이름이 담긴 빈 CSV 양식을 저장합니다.',
 'add-row':'편집 중인 표에 한 행을 추가합니다.',
 'prev-rows':'입력 표의 이전 페이지를 봅니다.',
 'next-rows':'입력 표의 다음 페이지를 봅니다.',
 'assistant-prev':'입력 미리보기의 이전 페이지를 봅니다.',
 'assistant-next':'입력 미리보기의 다음 페이지를 봅니다.'
};
function setStaticHelp(){
 installStudyHelp();
 for(const [id,text] of Object.entries(controls)){
  const control=$(id),label=control.closest('label')??document.querySelector('label[for="'+id+'"]');
  if(label&&!label.classList.contains('sr-only')&&id!=='grid')controlHelp(label,control,text);
  else helpTarget(control,text);
 }
 for(const [id,key] of Object.entries({'project-reference':'referenceV','project-breakdown':'projectBreakdownV',
  'project-primary':'assumeReferencePrimary','project-field':'assumeTerminalField','project-generation':'assumeUniformGeneration'})){
  const control=$(id);controlHelp(control.closest('label'),control,settingHelp(key));
 }
 for(const [id,text] of Object.entries(actionHelp))helpTarget($(id),text);
 const template=document.querySelector('a[href="/api/study/template"]');
 helpTarget(template,'지원하는 입력 표와 열 이름이 들어 있는 빈 Excel 통합 문서입니다.');
}
async function fetchJson(url,opts){
 const r=await fetch(url,opts),v=await r.json();
 if(!r.ok)throw Error(v.error??'요청 실패');
 return v;
}
function show(id,msg,error=false){const n=$(id);n.textContent=msg;n.dataset.error=String(error);}
function setLoadingInput(loading){
 loadingInput=loading;
 for(const id of ['run','file','preset','open-project'])$(id).disabled=loading;
}
function save(blob,name){
 const url=URL.createObjectURL(blob),a=el('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function jsonFile(data,name){save(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),name);}
function csvFile(rows,keys,name){save(new Blob(['\uFEFF',encodeTable(rows,keys)],{type:'text/csv;charset=utf-8'}),name);}
function inputChanged(){
 version=++revision;
 if(linkedMode){
  project.tables=tables;
  project.settings=Object.fromEntries(Object.entries(settings).filter(([key])=>sharedKeys.has(key)));
  project.version=version;
 }
 if(lastResult){
  if(linkedMode)$('results').hidden=true;
  show('status','입력이 바뀌었습니다. 결과는 이전 계산입니다. 다시 계산하세요.');
 }
}
function inputKeys(name){
 const keys=columns[name]??[];
 return linkedMode?[...visibleColumns(keys),...['provenance','source'].filter(key=>keys.includes(key))]:visibleColumns(keys);
}
function tableText(name){return encodeTable(tables[name]??[],inputKeys(name),'\t');}
function acceptDraft(){
 if(!sourceTable||!drafts.has(sourceTable))return;
 const value=$('grid').value;
 const rows=decodeTable(value,sourceTable);
 const keys=inputKeys(sourceTable),key=r=>JSON.stringify(keys.map(k=>r[k]??null));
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
 const rows=tables[sourceTable]??[],keys=inputKeys(sourceTable);
 const lastPage=Math.max(0,Math.ceil(rows.length/pageSize)-1);
 editorPage=Math.min(editorPage,lastPage);
 const start=editorPage*pageSize,end=Math.min(start+pageSize,rows.length);
 $('prev-rows').disabled=editorPage===0;$('next-rows').disabled=editorPage>=lastPage;
 $('editor-count').textContent=rows.length?(start+1)+'–'+end+' / '+rows.length+'행':'입력 행 없음';
 const table=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
 for(const key of keys){
  const th=el('th',fieldLabel(key));th.dataset.field=key;
  tr.append(helpTarget(th,fieldHelp(key),{focus:true,toggle:true}));
 }
 tr.append(el('th','행 삭제'));
 head.append(tr);
 for(let i=start;i<end;i++){
  const row=rows[i],line=el('tr');
  for(const key of keys){
   const c=el('td'),injection=section===6&&key==='injection_type',field=el(injection?'select':'input');
   if(injection)field.append(option('','선택하세요'),...Object.entries(injectionChoices).map(([id,label])=>option(id,label)));
   else{field.type=isNumericColumn(key)?'number':'text';field.step='any';}
   field.value=row[key]??'';field.setAttribute('aria-label',(i+2)+'행 '+fieldLabel(key));
   helpTarget(field,fieldHelp(key));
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
 renderProjectControls();
 const host=$('stage-summary');host.replaceChildren();
 const [needs,outputs]=stageInfo[section-1];
 const inputBlock=el('div'),outputBlock=el('div'),buttons=el('div');buttons.className='actions';
 const p=text=>{const node=el('p',text);node.className='muted';return node;};
 for(const name of relevant[section-1].filter(k=>tables[k]?.length)){
  const button=el('button',(headings[name]??name)+' '+tables[name].length+'행');
  button.type='button';helpTarget(button,tableHelp(name));button.addEventListener('click',()=>{
   try{acceptDraft();$('table-editor').open=true;setInputTable(name);}
   catch(e){show('input-status',e.message,true);}
  });buttons.append(button);
 }
 inputBlock.append(el('h3','필요 입력'),p(needs),buttons);
 outputBlock.append(el('h3','이 메뉴의 출력'),p(outputs));
 host.append(inputBlock,outputBlock);
}
function renderProjectControls(){
 $('open-project').textContent=linkedMode?'예제 보기':'연결 연구 열기';
 $('project-controls').hidden=!linkedMode;
 if(!linkedMode)return;
 const {source,summary}=project.meta;
 $('project-source').textContent=[source,summary?summary.pairedRows+'개 전압 쌍 · '+summary.minBias+'~'+summary.maxBias+' V · 제외 '+summary.incompleteRows+'행':null].filter(Boolean).join(' · ');
 $('project-reference').value=settings.referenceV??'';
 $('project-breakdown').value=settings.projectBreakdownV??'';
 $('project-primary').checked=settings.assumeReferencePrimary===true;
 $('project-field').checked=settings.assumeTerminalField===true;
 $('project-generation').checked=settings.assumeUniformGeneration===true;
}
function renderSettings(){
 const host=$('parameters');host.replaceChildren();
 const sharedMc=[2,3].includes(section);
 const [primary,advanced]=sectionSettings[section-1],more=el('details'),grid=el('div');grid.className='parameter-grid';
 more.append(el('summary','추가 계산 조건'),grid);
 for(const key of [...primary,...advanced].filter(key=>!linkedMode||!['referenceV','fitRoundTrip','assumeReferencePrimary'].includes(key))){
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
  if(key==='trials'&&sharedMc){
   field.placeholder='10000';
   field.disabled=settings.mcPrecision===true;
  }
  field.addEventListener('input',()=>{
   const v=kind==='check'?field.checked:kind==='number'?field.valueAsNumber:field.value;
   if(v===''||Number.isNaN(v))delete settings[key];else settings[key]=v;
   if(key==='mcPrecision')$('param-trials').disabled=field.checked;
   inputChanged();
  });
  wrap.append(field);(primary.includes(key)?host:grid).append(controlHelp(wrap,field,settingHelp(key)));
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
function rememberWorkspace(){
 if(section<1)return;
 if(linkedMode){
  const stage=Object.fromEntries(Object.entries(settings).filter(([key])=>!sharedKeys.has(key)));
  project.stages.set(section,{settings:stage,sourceTable});
 }else workspaces.set(section,{tables,settings,sourceTable,version,presetChoice});
}
function resultsForMode(){return linkedMode?project.outputs:outputs;}
function activateSection(n){
 section=n;
 const walkthroughPanel=$('walkthrough');
 if(n===4)$('chart').after(walkthroughPanel);else $('table').after(walkthroughPanel);
 for(const [i,b] of [...$('sections').children].entries())b.setAttribute('aria-current',i+1===n?'page':'false');
 if(linkedMode){
  const stage=project.stages.get(n);
  tables=project.tables;settings={...(stage?.settings??{}),...project.settings};
  sourceTable=stage?.sourceTable??'';version=project.version;presetChoice='project';
 }else ({tables,settings,sourceTable,version,presetChoice}=workspaceFor(n));
 assistant.refreshSection();
 const selector=$('preset'),custom=option('custom','직접 입력한 데이터');
 custom.disabled=true;custom.hidden=true;
 selector.replaceChildren(...(project?[option('project','연결 연구 데이터')]:[]),option('blank','빈 입력'),
  ...(catalog?.[n-1]??[]).map(([id,label])=>option(id,label)),custom);
 selector.value=presetChoice;
 $('input-table').replaceChildren(...relevant[n-1].map(k=>option(k,headings[k])));
 setInputTable(sourceTable||relevant[n-1][0]);renderSettings();inputSummary();
 lastResult=resultsForMode().get(n)??null;
 drawResult();
 show('input-status','');
 show('status',lastResult?(lastResult.version===version?'계산 결과':'저장된 이전 입력 결과 · 다시 계산하세요.'):'');
}
function switchSection(n){
 if(active||loadingInput||n===section)return;
 try{acceptDraft();}catch(e){show('input-status',e.message,true);$('table-editor').open=true;return;}
 rememberWorkspace();drafts.clear();activateSection(n);
}
function openProject(){
 if(linkedMode)return;
 rememberWorkspace();drafts.clear();
 project??={tables:{},settings:{gridPoints:101,seed:20261124,refine:true,trials:10000},
  stages:new Map(),outputs:new Map(),meta:{},version:++revision};
 linkedMode=true;
 activateSection(section);
}
function mergeProjectTables(incoming){
 for(const [name,rows] of Object.entries(incoming)){
  if(!Object.hasOwn(columns,name))continue;
  if(name==='Field'||name==='DeviceField'){
   const peer=name==='Field'?'DeviceField':'Field',id=r=>JSON.stringify([r.sample_id,r.bias_V]);
   const ids=new Set(rows.map(id));
   tables[peer]=(tables[peer]??[]).filter(r=>!ids.has(id(r)));
   tables[name]=[...(tables[name]??[]).filter(r=>!ids.has(id(r))),...rows];
   continue;
  }
  if(name==='Generation'||name==='Coefficients'||name==='Ionization'){
   const group=name==='Generation'?rowIdentity[name].slice(0,3):rowIdentity[name].slice(0,2);
   const key=r=>JSON.stringify(group.map(k=>r[k]??null)),ids=new Set(rows.map(key));
   if(name!=='Generation'){
    const peer=name==='Ionization'?'Coefficients':'Ionization';
    tables[peer]=(tables[peer]??[]).filter(r=>!ids.has(key(r)));
   }
   tables[name]=[...(tables[name]??[]).filter(r=>!ids.has(key(r))),...rows];
   continue;
  }
  const key=r=>JSON.stringify(rowIdentity[name].map(k=>r[k]??null)),merged=new Map((tables[name]??[]).map(r=>[key(r),r]));
  for(const row of rows){
   const prior=merged.get(key(row));
   const next={...prior,...Object.fromEntries(Object.entries(row).filter(([,value])=>value!=null))};
   if(prior?.source&&row.source&&prior.source!==row.source)next.source=prior.source+' / '+row.source;
   merged.set(key(row),next);
  }
  tables[name]=[...merged.values()];
 }
}
function loadIntoProject(data){
 openProject();
 if(data.kind==='selective-workbook'){
  const knownIds=new Set(['electron','hole']);
  tables.Measurements=(tables.Measurements??[]).filter(row=>!knownIds.has(row.sample_id)||
   !row.source?.includes('h,e 기반 소자 · Excel'));
  const prior=project.meta.kind==='selective-workbook';
  settings=prior?{...data.settings,...settings}:{...settings,...data.settings};
 }
 if(data.project){
  tables=structuredClone(data.tables);
  settings={...data.settings};
  project.meta={...data.project};
 }else{
  mergeProjectTables(data.tables);
  project.meta={...project.meta,...(data.kind?{kind:data.kind,summary:data.summary}:{}),
   source:data.source??project.meta.source};
 }
 drafts.clear();
 inputChanged();rememberWorkspace();activateSection(section);
 show('status','공유 입력을 반영했습니다. 이 메뉴에서 계산 실행을 누르세요.');
}
function tableDef(){
 if(!lastResult)return {rows:[],keys:[]};
 const rows=lastResult.result.tables[$('result-table').value]??[];
 return {rows,keys:[...new Set(rows.flatMap(Object.keys))]};
}
function showTable(){
 const {rows,keys:allKeys}=tableDef(),host=$('table'),name=$('result-table').value;
 const auditTables=['InputAudit','Workflow','Provenance','Sources','LinkedCoefficients','UpstreamGains','SelectionGains','NoiseKComparison'];
 const audit=auditTables.includes(name);
 const front=[...(audit?['table','provenance','source','basis']:[]),'sample_id','hole_sample_id','carrier','bias_V','wavelength_nm','field_V_per_m','energy_eV','x_nm',
  'M_selection','Mexp','Msim','eqe_ratio','Fexp','Fsim','alpha_per_m','beta_per_m','k','rate_s_inv','status','simulation_status'];
 const visible=audit?allKeys:visibleColumns(allKeys),keys=[...front.filter(k=>visible.includes(k)),...visible.filter(k=>!front.includes(k))];
 const supportsWalk=walkTables().includes(name)||(section===4&&name==='NoiseVsGain');
 host.replaceChildren();$('export-csv').disabled=!rows.length;
 if(!rows.length){host.append(el('p','표시할 행이 없습니다.'));return;}
 const tab=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');
 if(supportsWalk)header.append(el('th','수식'));
 for(const key of keys){
  const th=el('th',fieldLabel(key));th.dataset.field=key;
  header.append(helpTarget(th,fieldHelp(key),{focus:true,toggle:true}));
 }
 head.append(header);
 for(const [i,row] of rows.slice(0,200).entries()){
  const tr=el('tr');
  if(supportsWalk){
   const td=el('td'),button=el('button','보기');button.type='button';
   button.className='row-action';button.setAttribute('aria-label',rowLabel(name,row)+' 계산 보기');
   button.addEventListener('click',()=>selectWalkRow(name,i,true));td.append(button);tr.append(td);
  }
  for(const key of keys){
   const td=el('td',formatValue(row[key]));
   tr.append(helpTarget(td,valueHelp(key,row[key],row),{toggle:true}));
  }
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
 chartSelection=null;
 const {def,rows}=chartState(),selector=$('group-selector');
 if(refresh){
  const groupRows=def?.yLabel?rows.filter(row=>def.ys.some(y=>Number.isFinite(row[y]))):rows;
  const keys=def?[...new Set(groupRows.map(row=>chartGroup(def,row)))]:[];
  const fields=def?.conditionBy??def?.group??[];
  const separate=keys.length>18||fields.includes('bias_V')||fields.includes('measurement_id');
  const opts=(separate?[]:[option('','전체 곡선')]).concat(keys.map(k=>option(k,JSON.parse(k).filter(v=>v!==null).map(formatValue).join(' / ')||'지정 조건')));
  selector.replaceChildren(...opts);
  $('group-label').hidden=keys.length<=1;
 }
 const sub=selector.value&&def?rows.filter(r=>chartGroup(def,r)===selector.value):rows;
 const canInspect=(section===4||section===3&&def?.yLabel)&&def&&walkTables().includes(def.table);
 const svg=drawChart($('chart'),def,sub,canInspect?(row,series)=>{
  const index=rows.indexOf(row);
  if(index<0)return;
  chartSelection={name:def.table,index,series};
  selectWalkRow(def.table,index,section===3,series);
  $('walkthrough').open=true;
 }:undefined);
 if(svg){
  const guide=el('div');guide.className='chart-help';
  const hint=el('p',canInspect?'점 위에 마우스를 올리면 툴팁이, 점을 누르면 해당 점의 계산이 표시됩니다. 키보드는 방향키와 Enter를 쓰세요.':
   '그래프의 점에 마우스를 올리거나 누르면 값과 계산 조건이 표시됩니다. Tab으로 그래프에 들어간 뒤 방향키를 사용할 수 있습니다.');
  hint.className='muted';
  guide.append(helpButton(chartTitle(def),chartHelp(def),'그래프 읽는 법 ⓘ'),hint);
  $('chart').prepend(guide);
 }
 if(canInspect){
  const point=sub.find(row=>Number.isFinite(row[def.x])&&def.ys.some(y=>Number.isFinite(row[y])&&(!def.logY||row[y]>0)));
  if(point)selectWalkRow(def.table,rows.indexOf(point),false,def.ys.find(y=>Number.isFinite(point[y])&&(!def.logY||point[y]>0)));
  else renderWalkthrough($('walk-steps'),{steps:[],statuses:[chartHelp(def)],context:[]});
 }
 $('export-png').disabled=$('export-svg').disabled=!svg;
 $('chart-walk').disabled=!svg||!walkTables().includes(def.table);
}
const transferKey=r=>JSON.stringify([r.sample_id,r.hole_sample_id,r.wavelength_nm,r.temperature_K,r.optical_power_W]);
function transferRows(){return lastResult?.result.tables.Coefficients?.filter(r=>r.status==='computed')??[];}
function walkTables(){
 return [['Coefficients','SelectionGains','FitLaws','FitConditions','FitSpatial','FitRecurrence'],['Gains','GainDistribution','FirstEvent'],['Gains','Spatial','Iterations','Measurements'],
  ['NoiseMeasured','Gains','NoiseVsGain','NoisePSD','NoiseBandAverages','NoisePaperComparison','NoiseKComparison','Spatial','FirstEvent','Measurements','Iterations','Mechanisms'],
  ['GaNFig12','RateVsEnergy','CoefficientVsField','CoefficientVsBias','SpatialProfiles'],
  ['FirstIonization','GainVsBias','Spatial','Measurements','Iterations']][section-1]??[];
}
function walkOption(name,index){
 const row=lastResult.result.tables[name][index];
 return option(JSON.stringify([name,index]),headings[name]+' · '+rowLabel(name,row));
}
function selectWalkRow(name,index,reveal=false,series){
 const control=$('walk-row'),key=JSON.stringify([name,index]);
 if(![...control.options].some(o=>o.value===key))control.append(walkOption(name,index));
 control.value=key;
 updateWalk(series);
 if(reveal){$('walkthrough').open=true;control.focus();}
}
function updateWalk(series){
 const value=$('walk-row').value,result=lastResult?.result;
 let example;
 if(value&&result){
  const [name,index]=JSON.parse(value);
  example=walkthrough(result,name,result.tables[name][index],typeof series==='string'?series:undefined,true);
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
   const row=rows[i];
   choices.push(walkOption(name,i));
   if(section===4)continue;
   const example=walkthrough(result,name,row);
   if(example.steps.length)ranked.push({name,i,score:example.steps.length+(name==='Gains'&&Number.isFinite(row.Msim)?2:0)});
  }
 }
 control.replaceChildren(...choices);control.disabled=!choices.length;
 const best=ranked.sort((a,b)=>b.score-a.score)[0];
 if(best)selectWalkRow(best.name,best.i);else updateWalk();
 $('model-conditions').replaceChildren(...modelConditions[section-1].map(s=>el('li',s)));
}
function drawResult(){
 $('results').hidden=!lastResult||(linkedMode&&lastResult.version!==version);
 if($('results').hidden)return;
 const result=lastResult.result,choices=section===1&&!linkedMode?[...new Set(transferRows().map(transferKey))]:[];
 $('coefficient-transfer').hidden=!choices.length;
 $('transfer-group').replaceChildren(...choices.map(key=>option(key,JSON.parse(key).filter(v=>v!==null&&v!==undefined).join(' / '))));
 const chartOpts=result.charts.map((c,i)=>({c,i}));
 const available=chartOpts.filter(({c})=>(result.tables[c.table]??[]).some(r=>c.ys.some(y=>Number.isFinite(r[y]))));
 const shown=available.length?chartOpts.filter(entry=>entry.c.emptyMessage||available.includes(entry)):chartOpts;
 const chartSelector=$('chart-selector');
 chartSelector.replaceChildren(...shown.map(({c,i})=>option(i,chartTitle(c))));
 if(available.length)chartSelector.value=String(available[0].i);
 const order=Object.keys(result.tables);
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
 if(section===4){
  const count=result.tables.NoiseMeasured.filter(row=>Number.isFinite(row.Fexp)).length;
  const cell=el('span','실측 F '+count+'점'+(count?'':' · 같은 조건의 광·암 잡음 필요'));
  cell.className='highlight';hi.append(helpTarget(cell,fieldHelp('Fexp'),{focus:true,toggle:true}));
 }
 const identity=new Set(values.filter(r=>Number.isFinite(r.Msim??r.k??r.rate_s_inv)).map(r=>JSON.stringify([r.sample_id,r.bias_V,r.wavelength_nm,r.temperature_K,r.optical_power_W,r.energy_eV])));
 if(identity.size){const cell=el('span','수치가 반환된 조건 '+identity.size);cell.className='highlight';hi.append(cell);}
 const missed=result.tables.Diagnostics?.filter(r=>r.reason||r.status==='missing_or_invalid_input')??[];
 if(missed.length){const cell=el('span','입력 확인이 필요한 조건 '+missed.length);cell.className='highlight';hi.append(cell);}
 const out=$('output-summary');out.replaceChildren();
 if(section===4){
  const missingNoise=result.tables.Diagnostics?.find(row=>row.status==='missing_measured_noise');
  if(missingNoise){const reason=el('p',missingNoise.reason);reason.className='muted';out.append(reason);}
 }
 const availableTables=[...stageInfo[section-1][2],...['LinkedCoefficients','UpstreamGains','InputAudit','Workflow','Diagnostics']];
 const shortcuts=el('div');shortcuts.className='actions';
 for(const name of availableTables.filter(name=>Object.hasOwn(result.tables,name))){
  const button=el('button',(headings[name]??name)+' · '+result.tables[name].length+'행');
  button.type='button';helpTarget(button,tableHelp(name));button.addEventListener('click',()=>{$('result-table').value=name;showTable();$('table').scrollIntoView({block:'nearest'});});
  shortcuts.append(button);
 }
 if(shortcuts.childNodes.length)out.append(el('h3','결과와 입력 근거'),shortcuts);
 for(const entry of result.tables.Workflow??[]){
  for(const message of [entry.coefficient_source?('계산 계수 · '+entry.coefficient_source):null,entry.reason]){
   if(message){const p=el('p',message);p.className='muted';out.append(p);}
  }
 }
 initWalk(result);
 showChart(true);showTable();
}
function snapshot(){
 acceptDraft();
 const inputTables=Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.filter(r=>Object.keys(r).length)]));
 return {section,tables:structuredClone(inputTables),settings:structuredClone(settings),...(linkedMode?{project:{...project.meta}}:{})};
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
 if(!linkedMode){presetChoice='custom';$('preset').value=presetChoice;}
 show('status','입력 초안을 반영했습니다. 계산 실행을 누르세요.');
}
async function run(){
 if(active||loadingInput)return;
 try{
  const input=snapshot(),atVersion=version,current=section;
  if(current===4){
   const recurrence=resultsForMode().get(3)?.result;
   if(recurrence?.run?.id){
    const keys=['sample_id','bias_V','wavelength_nm','grid_points','Msim','model_temperature_K','model_optical_power_W',
     'gain_field_key','gain_generation_key','gain_coefficient_key','gain_solver_key'];
    const candidates=new Map(recurrence.tables.Gains.filter(row=>Number.isFinite(row.Msim)&&row.gain_solver_key)
     .map(row=>[JSON.stringify(keys.slice(0,3).map(key=>row[key])),Object.fromEntries(keys.map(key=>[key,row[key]]))]));
    input.recurrenceReference={runId:recurrence.run.id,rows:[...candidates.values()]};
   }
  }
  active=new AbortController();
  $('run').disabled=true;$('cancel').disabled=false;$('file').disabled=true;$('preset').disabled=true;$('open-project').disabled=true;
  show('status','계산 중');
  const result=await fetchJson('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'pbs_study',input}),signal:active.signal});
  lastResult={result,version:atVersion};resultsForMode().set(current,lastResult);drawResult();
  show('status',version===atVersion?'계산 완료 · 각 행의 상태를 확인하세요.':'입력이 바뀌었습니다. 결과는 이전 계산입니다.');
 }catch(e){
  if(e.name==='AbortError')show('status','계산이 중단됐습니다.');
  else show('status',generalLabel(e.message),true);
 }finally{active=null;$('run').disabled=false;$('cancel').disabled=true;$('file').disabled=false;$('preset').disabled=false;$('open-project').disabled=false;}
}
for(const [i,label] of labels.entries()){
 const b=el('button',(i+1)+'. '+label);b.type='button';
 helpTarget(b,'입력 · '+stageInfo[i][0]+'\n출력 · '+stageInfo[i][1]);
 b.addEventListener('click',()=>switchSection(i+1));$('sections').append(b);
}
$('preset').addEventListener('change',async()=>{
 if(active||loadingInput)return;
 const menu=section,id=$('preset').value;
 if(id==='project'){openProject();return;}
 if(linkedMode){rememberWorkspace();linkedMode=false;drafts.clear();activateSection(menu);$('preset').value=id;}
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
   const data=await fetchJson('/api/study/import?project=1&format='+ext+'&name='+encodeURIComponent(file.name),{method:'POST',body:file})
    .catch(error=>{if(ext==='pptx'&&!/용량/.test(error.message))return {needsMapping:true};throw error;});
   if(section!==owner)return;
   if(data.needsMapping){
    openProject();$('input-assistant').open=true;
    await assistant.attach([file]);
    show('status','표 또는 슬라이드의 대상 열과 단위를 대화 도우미에 알려 주세요.');
    return;
   }
   loadIntoProject({...data,source:data.source??file.name});
   return;
  }else if(ext==='json'){
   const data=JSON.parse(await file.text()),input=data.request?.input??data.input??data;
   if(section!==owner)return;
   if(!input.tables)throw Error('기획안 앱의 입력 JSON이 필요합니다.');
   if(input.project){loadIntoProject(input);return;}
   if(linkedMode){rememberWorkspace();linkedMode=false;drafts.clear();activateSection(owner);}
   apply(input,true);
  }else{
   const basename=file.name.replace(/\.[^.]+$/,'');
   const match=Object.keys(columns).find(k=>k.toLowerCase()===basename.toLowerCase()),name=match??sourceTable;
   if(!name)throw Error('CSV를 넣을 입력 표를 선택하세요.');
   const rows=decodeTable(await file.text(),name);
   if(section!==owner)return;
   loadIntoProject({tables:{[name]:rows},source:file.name});
   return;
  }
  presetChoice='custom';$('preset').value=presetChoice;
  show('status','연구 데이터를 불러왔습니다.');
 }catch(e){if(section===owner){show('input-status',e.message,true);$('table-editor').open=true;}}
 finally{$('file').value='';setLoadingInput(false);}
});
$('open-project').addEventListener('click',()=>{
 if(active||loadingInput)return;
 try{
  acceptDraft();
  if(linkedMode){rememberWorkspace();linkedMode=false;drafts.clear();activateSection(section);}
  else openProject();
 }catch(e){show('input-status',e.message,true);}
});
for(const [id,key] of Object.entries({'project-reference':'referenceV','project-breakdown':'projectBreakdownV',
 'project-primary':'assumeReferencePrimary','project-field':'assumeTerminalField','project-generation':'assumeUniformGeneration'})){
 $(id).addEventListener('change',()=>{
  const control=$(id);
  if(control.type==='checkbox')settings[key]=control.checked;
  else if(control.value==='')delete settings[key];
  else settings[key]=Number(control.value);
  inputChanged();
 });
}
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
$('save-input-xlsx').addEventListener('click',async()=>{
 try{
  const {tables:input}=snapshot(),sheetNames=Object.keys(input).filter(key=>input[key].length);
  if(!sheetNames.length)throw Error('먼저 파일을 불러오거나 입력 표에 값을 넣으세요.');
  const r=await fetch('/api/study/export',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(Object.fromEntries(sheetNames.map(key=>[key,input[key]])))});
  if(!r.ok)throw Error((await r.json()).error);
  save(await r.blob(),'pbs-study-input.xlsx');
 }catch(e){show('input-status',e.message,true);}
});
$('run').addEventListener('click',run);
$('cancel').addEventListener('click',()=>active?.abort());
$('chart-selector').addEventListener('change',()=>showChart(true));
$('group-selector').addEventListener('change',()=>showChart());
$('chart-walk').addEventListener('click',()=>{
 const {def,rows}=chartState(),group=$('group-selector').value;
 if(!def)return;
 if(chartSelection){selectWalkRow(chartSelection.name,chartSelection.index,true,chartSelection.series);return;}
 const i=rows.findIndex(row=>(!group||chartGroup(def,row)===group)&&
  Number.isFinite(row[def.x])&&def.ys.some(y=>Number.isFinite(row[y])&&(!def.logY||row[y]>0)));
 if(i>=0)selectWalkRow(def.table,i,true,def.yLabel?def.ys[0]:undefined);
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
  for(const target of [2,3,4,5,6]){
   const saved=workspaceFor(target);
   const existing=(saved.tables.Coefficients??[]).filter(r=>r.material_id!==material_id);
   saved.tables.Coefficients=[...existing,...structuredClone(sent)];
   saved.version=++revision;
   workspaces.set(target,saved);
  }
  show('status',material_id+'의 국소 계수 표를 추가했습니다. 2~6번에서 재료를 선택할 수 있습니다.');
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
function graphic(){
 const svg=$('chart').querySelector('svg').cloneNode(true);
 for(const n of svg.querySelectorAll('[data-chart-ui]'))n.remove();
 for(const n of svg.querySelectorAll('[data-help]')){
  n.removeAttribute('data-help');n.removeAttribute('data-help-toggle');
  n.removeAttribute('tabindex');n.removeAttribute('aria-describedby');
 }
 for(const n of svg.querySelectorAll('[data-export-title]')){
  const title=document.createElementNS(svg.namespaceURI,'title');
  title.textContent=n.getAttribute('data-export-title');
  n.append(title);n.removeAttribute('data-export-title');n.removeAttribute('pointer-events');
 }
 return new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'});
}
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
setStaticHelp();
switchSection(1);
