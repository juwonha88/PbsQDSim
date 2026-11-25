import {StructuredInputEditor,modelTemplate,parseUniqueJson} from './structured-inputs.mjs';
import {InputErrorNavigator} from './input-errors.mjs';
export const numericalDefaults=()=>({maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10});
export function plotSegments(rows,xKey,yKey){const segments=[];let active=[];for(const r of rows){const p={x:r[xKey],y:r[yKey]};if(Number.isFinite(p.x)&&Number.isFinite(p.y))active.push(p);else{if(active.length)segments.push(active);active=[];}}if(active.length)segments.push(active);return segments;}
export function requestPayload(operation,input,kernel,options){if(operation==='kernel'){if(!kernel)throw Error('kernel: 수송 MC에서 만든 커널 파일을 먼저 불러오세요.');return {operation,kernel,options};}return {operation,input,...(options!==undefined&&['bridge','fullband'].includes(operation)?{options}:{})};}
export function datasets(result){
 const out=[];
 function visit(v,path,depth=0){
  if(depth>6||!v||typeof v!=='object')return;
  if(Array.isArray(v)){
   if(v.length&&v.every(r=>r&&typeof r==='object'&&!Array.isArray(r))){
    const scalarKeys=[...new Set(v.flatMap(r=>Object.keys(r).filter(k=>r[k]===null||['number','string','boolean'].includes(typeof r[k]))))];
    const keys=scalarKeys.filter(k=>v.some(r=>r[k]===null||typeof r[k]==='number')&&v.every(r=>r[k]===undefined||r[k]===null||typeof r[k]==='number'));
    if(keys.length)out.push({path,rows:v.map((row,index)=>({index,...row})),keys:['index',...keys.filter(k=>k!=='index')],tableKeys:['index',...scalarKeys.filter(k=>k!=='index')]});
   }return;
  }
  for(const[k,value]of Object.entries(v)){if(['input','kernelBundle','states','request'].includes(k))continue;visit(value,path?path+'.'+k:k,depth+1);}
 }
 visit(result,'');
 if(result.input?.pathMeasurement&&Array.isArray(result.runs)){
  const samples=[];
  for(const run of result.runs){
   for(const [replica,trajectory] of run.replicas.entries()){
    for(const row of trajectory.samples??[]){
     if(samples.length>=200)break;
     samples.push({fieldVpm:run.fieldVpm,replica,eventTimePs:row.eventTimePs,axialNm:row.axialDistanceM*1e9,driftNm:row.driftDistanceM*1e9,travelNm:row.travelDistanceM*1e9,complete:trajectory.complete});
    }
   }
  }
  if(samples.length)visit(samples,'intervalSamples');
 }
 return out;
}
export async function mountApp(root,{fetcher=fetch}={}){
 const doc=root.ownerDocument??document,$=id=>root.querySelector('#'+id),el=(tag,text='',className='')=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;},named=(tag,id,text='',className='')=>{const n=el(tag,text,className);n.id=id;return n;};
 const button=(text,id,fn)=>{const b=named('button',id,text);b.type='button';b.addEventListener('click',fn);return b;};
 let lastRequest=null;let operation='recurrence',editor,errors,result=null,controller=null,kernel=null,rows=[],current=null,version=0,computedVersion=-1,selectedExample=null;
 const drafts=new Map(),results=new Map();
 function needsSolver(){return ['kernel','bridge'].includes(operation)||(operation==='fullband'&&editor?.snapshot().kernelTraining===true);}
 root.append(el('p','독립 실행 · 입력에서 결과까지','eyebrow'),el('h1','수송 MC · 재귀 연구실'),el('p','이동을 추적하는 계산과, 그 자손의 평균을 더하는 계산을 나눠서 확인합니다.','lead'));
 const guide=el('a','처음부터 따라 하는 설명서');guide.href='/guide';guide.target='_blank';const testGuide=el('a','내 손으로 확인하는 테스트 순서');testGuide.href='/test-guide';testGuide.target='_blank';const fullbandGuide=el('a','Full-band 단계별 설명');fullbandGuide.href='/fullband-guide';fullbandGuide.target='_blank';const links=el('div','','links');const completionGuide=el('a','완성 판정·논문 비교');completionGuide.href='/completion-status';completionGuide.target='_blank';const spadGuide=el('a','9~12번 실행·검산');spadGuide.href='/spad-guide';spadGuide.target='_blank';const figureCompare=el('a','Fig. 9·10 원문과 계산 비교');figureCompare.href='/spad-comparison.png';figureCompare.target='_blank';links.append(guide,testGuide,fullbandGuide,completionGuide,spadGuide,figureCompare);
 for(const [label,url] of [['Fig. 7(a) 속도 비교','/gamma-fig7-comparison.png'],['Fig. 8(b) 정공 계수 비교','/gamma-fig8b-comparison.png'],['Fig. 7·8 연장 계산 비교','/continued-transport.png']]){
  const link=el('a',label);link.href=url;link.target='_blank';links.append(link);
 }
 root.append(links);
 root.append(el('aside','기본 GaAs 격자는 저에너지 Γ 속도 검증에서 실패했습니다. 해석적 Γ 예제는 저에너지 식을 검산했습니다. 두 모델 모두 논문 수송 곡선과 PbS 소자 예측은 미검증입니다.','notice'));
 const nav=el('nav');for(const[value,label]of [['recurrence','1. 원문 재귀'],['transport','2. 유효 수송 MC'],['bridge','3. 수송 → 재귀 연결'],['kernel','4. 커널 파일 재귀'],['components','5. 논문 물성식'],['fullband','6. Full-band 수송·분기'],['first_ionization','7. 첫 이온화 분포'],['bulk_transport','8. Bulk 수송 검사'],['spad_rpl','9. 발화 확률 · RPL'],['spad_fb','10. 발화 확률 · Full-band'],['linear_gain','11. 내부 광생성 · 증배 분포'],['eqe_ratio','12. 실측 EQE 기준비']]){const b=button(label,'tab-'+value,()=>change(value));b.setAttribute('aria-pressed',value===operation?'true':'false');nav.append(b);}root.append(nav);
 const layout=el('div','','layout'),inputPanel=el('section','','panel'),outputPanel=el('section','','panel');inputPanel.append(el('h2','입력'),named('p','mode-help','','hint'));
 const examplesLabel=el('label','예제 선택 · 입력만 채웁니다'),examples=named('select','examples');examplesLabel.append(examples);inputPanel.append(examplesLabel,named('p','example-info','','hint'));
 const fileLabel=el('label','입력 JSON 불러오기 · 직접 작성할 필요 없습니다'),file=named('input','load-input');file.type='file';file.accept='.json';fileLabel.append(file);inputPanel.append(fileLabel);
 const kernelLabel=named('label','kernel-label','수송 결과의 커널 JSON 불러오기'),kernelFile=named('input','load-kernel');kernelFile.type='file';kernelFile.accept='.json';kernelLabel.append(kernelFile);inputPanel.append(kernelLabel,named('p','kernel-info','','hint'));
 const options=named('fieldset','solver-options');options.append(el('legend','재귀 수치 설정 · 물성값이 아닙니다'));for(const[key,label,value]of [['maxIterations','분기 깊이 한도',2000],['iterationTolerance','반복 변화량 허용차',1e-10],['residualTolerance','방정식 잔차 허용차',1e-10]]){const l=el('label',label),n=named('input',key);n.type='number';n.step='any';n.value=value;n.dataset.path=key;l.append(n);options.append(l);}inputPanel.append(options);
 const fields=named('div','fields','','structured-inputs');inputPanel.append(fields);
 const preview=el('details'),summary=el('summary','자동 생성 JSON · 확인용'),json=named('textarea','input-preview');json.readOnly=true;preview.append(summary,json);inputPanel.append(preview);
 const error=named('p','error','','error');error.hidden=true;error.setAttribute('role','alert');error.tabIndex=-1;inputPanel.append(error);
 const actions=el('div','','actions'),run=button('계산 실행','run',()=>runCalculation()),cancel=button('현재 계산 중단','cancel',()=>controller?.abort()),saveInput=button('입력 저장','save-input',()=>save('input.json',JSON.stringify(payload(),null,2)));cancel.disabled=true;const resumePath=button('Fig. 8 단일 궤적 저장·재개','resume-path',()=>runCalculation(true));actions.append(run,resumePath,cancel,saveInput);inputPanel.append(actions);
 outputPanel.append(el('h2','결과'),named('p','status','입력 대기','status'),named('div','numbers'),named('p','scope','','hint'));
 const dataLabel=el('label','결과 데이터'),data=named('select','dataset');dataLabel.append(data);outputPanel.append(dataLabel);const axis=el('div','','axes');for(const[id,label]of [['x','가로축'],['y','세로축']]){const l=el('label',label),s=named('select',id);l.append(s);axis.append(l);}outputPanel.append(axis,named('div','chart'),named('div','table','','table-wrap'));
 const exportActions=el('div','','actions'),saveResult=button('실행 JSON 저장','save-result',()=>save('run.json',JSON.stringify({request:lastRequest,result},null,2))),saveKernel=button('커널 JSON 저장','save-kernel',()=>save('kernel.json',JSON.stringify(result.kernelBundle??result.transport?.kernelBundle,null,2))),saveCSV=button('선택 CSV 저장','save-csv',()=>{if(!current)return;const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';save('data.csv',[(current.tableKeys??current.keys).map(cell).join(','),...current.rows.map(r=>(current.tableKeys??current.keys).map(k=>cell(r[k])).join(','))].join('\r\n'),'text/csv');}),saveSvg=button('그래프 SVG 저장','save-svg',()=>{const s=$('chart').querySelector('svg');if(s)save('graph.svg',new XMLSerializer().serializeToString(s),'image/svg+xml');});exportActions.append(saveResult,saveKernel,saveCSV,saveSvg);outputPanel.append(exportActions,named('div','trace'));
 for(const b of [saveResult,saveKernel,saveCSV,saveSvg])b.disabled=true;
 layout.append(inputPanel,outputPanel);root.append(layout,el('footer','코드 동작 · 수치 수렴 · 원문 그래프 · 실제 재료 검증은 서로 다른 확인 단계입니다.'));
 errors=new InputErrorNavigator(inputPanel,{model:()=>editor?.snapshot().model??'',onSummary:m=>{error.hidden=false;error.textContent=m;}});
 const catalog=await(await fetcher('/api/examples')).json();
 function blank(op){if(['first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(op))return modelTemplate(op);if(op==='fullband')return modelTemplate('fullband');if(op==='components')return modelTemplate('source_components');if(['transport','bridge'].includes(op)){const p=modelTemplate('transport');p.backend='effective_mc';return p;}const p=modelTemplate('branching');p.backend='law';return p;}
 function help(){return ({recurrence:'원문의 이온화 계수로 분기 깊이별 평균 gain을 계산합니다. 예제는 논문 조건과 수치 검산을 구분합니다.',transport:'질량·산란율을 직접 제공하는 유효 포물선 MC입니다. 첫 사건·자손·독립 직접 분기를 계산해 커널을 저장합니다. 재귀는 아직 실행하지 않습니다.',bridge:'같은 수송 자료로 커널을 만든 뒤 재귀를 실행하고 독립 직접 MC와 비교합니다. 통계·격자 검증 미완료를 표시합니다.',kernel:'다른 실행에서 저장한 커널 파일만으로 평균 전하를 풉니다. 수송 MC를 다시 실행하지 않습니다.',components:'Dolgos 2012의 GaAs 이온화율·자손 에너지 근사를 평가합니다. APD gain이나 full-band 수송을 계산하는 기능은 아닙니다.'})[operation];}
 function change(next){if(controller)return;if(editor)drafts.set(operation,editor.draft());if(result)results.set(operation,{result,request:lastRequest});operation=next;resumePath.hidden=next!=='bulk_transport';for(const id of ['recurrence','transport','bridge','kernel','components','fullband','first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'])$('tab-'+id).setAttribute('aria-pressed',id===next?'true':'false');errors?.clear();error.hidden=true;selectedExample=null;examples.replaceChildren();const first=el('option','직접 입력 / 예제를 선택하세요');first.value='';examples.append(first);
  if(['recurrence','fullband','first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(next))for(const e of catalog.filter(e=>next==='recurrence'?!['fullband','first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(e.input?.model):e.input?.model===next)){const o=el('option',e.title);o.value=e.id;o.disabled=e.available===false;examples.append(o);}
  if(next==='components'){const o=el('option','Dolgos 2012 · GaAs · 3–7 eV 물성식');o.value='dolgos2012';examples.append(o);}
  examples.disabled=!['recurrence','components','fullband','first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(next);$('mode-help').textContent=next==='linear_gain'?'입력한 깊이별 전계와 생성 분포에서 자유 쌍을 출발시켜 수집 전하 분포를 구합니다.':next==='eqe_ratio'?'하나의 시료·파장에서 여러 전압의 EQE를 기준 전압 값으로 나눕니다.':next.startsWith('spad_')?'전압마다 단일 전자를 반복 주입하여 발화 확률과 최초 도달 시간을 구합니다.':next==='bulk_transport'?'속도·에너지는 II를 끄고 시간 평균합니다. Fig. 8 예제는 II를 켜고 같은 종의 연속 사건 사이 거리를 측정합니다.':next==='first_ionization'?'Pilotto 식 (3),(6): 첫 이온화 위치에서 공간 계수를 계산합니다. 탈출과 잘림을 버리거나 확률을 재정규화하지 않습니다.':next==='fullband'?'3차원 E(k)에서 속도를 구하고 1D 두께 방향으로 이동시킵니다. 이온화하면 자손 세 개를 각각 추적합니다. 예제의 소자 조건은 논문 Figure 재현이 아닌 명시적 수치 검사입니다.':help();$('example-info').textContent=['transport','bridge'].includes(next)?'근거 없는 질량·산란율을 예제로 자동 입력하지 않습니다. 기능 검사는 test.cmd로 할 수 있습니다.':'';
  fields.hidden=next==='kernel';kernelLabel.hidden=next!=='kernel';$('kernel-info').hidden=next!=='kernel';options.hidden=true;fileLabel.hidden=next==='kernel';
  editor=new StructuredInputEditor(fields,{onChange:()=>{json.value=JSON.stringify(editor.snapshot(),null,2);version++;error.hidden=true;options.hidden=!needsSolver();if(result)$('status').textContent='입력 변경 · 다시 실행 필요';if(selectedExample)$('example-info').textContent='[입력 수정됨] '+selectedExample;}});
  if(drafts.has(next))editor.loadDraft(drafts.get(next));else editor.load(blank(next));json.value=JSON.stringify(editor.snapshot(),null,2);options.hidden=!needsSolver();version++;result=results.get(next)?.result??null;lastRequest=results.get(next)?.request??null;computedVersion=-1;if(result){render();$('status').textContent='이전 결과 · 입력 확인 후 다시 실행';}else resetOutput();}
 function payload(){const settings=needsSolver()?Object.fromEntries(['maxIterations','iterationTolerance','residualTolerance'].map(k=>{const value=Number($(k).value);if(!$(k).value.trim()||!Number.isFinite(value))throw Object.assign(Error(k+': 필수 수치 설정입니다.'),{paths:[k]});return[k,value];})):undefined;return requestPayload(operation,operation==='kernel'?null:editor.read(),kernel,settings);}
 function resetOutput(){result=null;$('status').textContent='입력 대기';for(const id of ['numbers','scope','chart','table','trace'])$(id).replaceChildren();$('dataset').replaceChildren();$('x').replaceChildren();$('y').replaceChildren();for(const b of [saveResult,saveKernel,saveCSV,saveSvg])b.disabled=true;}
 examples.addEventListener('change',()=>{const e=catalog.find(e=>e.id===examples.value);if(operation==='components'&&examples.value==='dolgos2012'){editor.load({model:'source_components',energyMinEv:3,energyMaxEv:7,points:201,probeEnergyEv:4,splitRandom:.5});selectedExample='Dolgos 2012 DOI 10.1063/1.3699313 · Tables I–III, Eqs.9–17 · 물성식 검사';}else if(['fullband','first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(e?.input?.model)){editor.load(e.input);selectedExample=e.note;}else if(e?.available){editor.load(e.input);selectedExample=[e.category,e.source.file,e.source.pages,e.physicalConditions,e.note,e.reference?'원문 비교 M≈'+e.reference.M.toPrecision(8):''].join(' · ');}else return;errors.clear();json.value=JSON.stringify(editor.snapshot(),null,2);version++;$('example-info').textContent=selectedExample;$('status').textContent='예제 입력 완료 · 계산 실행을 누르세요';});
 async function loadFile(control,handler){const f=control.files?.[0];if(!f)return;try{if(f.size>4e6)throw Error('4 MB 이하 파일을 불러오세요.');handler(parseUniqueJson(await f.text()));errors.clear();version++;}catch(e){errors.show(e,{targets:[control]});}finally{control.value='';}}
 file.addEventListener('change',()=>loadFile(file,v=>{const p=v.input??v.request?.input??v;if(['spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(p.model))change(p.model);else if(p.model==='bulk_transport')change('bulk_transport');else if(p.model==='first_ionization')change('first_ionization');else if(p.model==='fullband')change('fullband');else if(p.model==='source_components')change('components');else if(p.backend==='effective_mc')change('transport');else if(p.model==='branching')change('recurrence');else throw Error('지원하는 입력 파일이 아닙니다.');editor.load(p);json.value=JSON.stringify(editor.snapshot(),null,2);selectedExample=null;$('status').textContent='입력 불러옴 · 계산 실행 필요';}));
 kernelFile.addEventListener('change',()=>loadFile(kernelFile,v=>{const k=v.kernelBundle??v.result?.kernelBundle??v.result?.transport?.kernelBundle??v;if(k.schema!=='offspring-reward/v1')throw Error('kernel.schema: 커널 JSON 파일을 선택하세요.');kernel=k;json.value=JSON.stringify(k,null,2);$('kernel-info').textContent=`상태 ${k.states?.length??'?'}개 · 재료 ${k.materialId} · 보정 ${k.calibrationId} · ${k.evidence}`;$('status').textContent='커널 불러옴 · 재귀 계산 실행 필요';}));
 async function runCalculation(resume=false){
  if(controller)return;
  try{
   errors.clear();
   const p=payload(),atVersion=version;
   if(resume)p.resumePath=true;
   controller=new AbortController();
   run.disabled=resumePath.disabled=file.disabled=kernelFile.disabled=examples.disabled=true;
   cancel.disabled=false;
   for(const b of nav.querySelectorAll('button'))b.disabled=true;
   $('status').textContent='계산 중 · 중단 가능';
   const maxSlices=resume?32:1;
   for(let slice=1;slice<=maxSlices;slice++){
    const response=await fetcher('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),signal:controller.signal});
    const r=await response.json();
    if(!response.ok)throw Error(r.error??'계산 실패');
    result=r;lastRequest=structuredClone(p);computedVersion=atVersion;
    results.set(operation,{result:r,request:lastRequest});
    render();
    const checkpoint=r.diagnostics?.checkpoint;
    const limited=resume&&checkpoint&&r.profile?.some(row=>['runtime_limit','surface_work_limit'].includes(row.censorReasons));
    if(limited&&checkpoint.advanced&&slice<maxSlices&&atVersion===version){
     $('status').textContent='저장 번호 '+checkpoint.generation+'부터 이어 계산 중 · '+(slice+1)+'번째 실행';
     continue;
    }
    let status='반환 상태: '+r.status;
    if(limited)status=checkpoint.advanced?'자동 재개 한도에 도달했습니다. 같은 입력으로 저장·재개를 눌러 계속할 수 있습니다.':'이번 실행 안에 새 저장 위치에 도달하지 못했습니다.';
    $('status').textContent=atVersion===version?status:'입력 변경 · 이전 조건 결과';
    break;
   }
  }catch(e){
   if(e.name==='AbortError')$('status').textContent=resume?'중단됨 · 같은 입력으로 저장된 위치부터 재개할 수 있습니다.':'중단됨 · 이전 결과는 유지됩니다';
   else{errors.show(e);$('status').textContent='입력/계산 실패 · 오류 위치를 확인하세요';}
  }finally{
   controller=null;
   run.disabled=resumePath.disabled=file.disabled=kernelFile.disabled=false;cancel.disabled=true;
   examples.disabled=!['recurrence','components','fullband','first_ionization','bulk_transport','spad_rpl','spad_fb','linear_gain','eqe_ratio'].includes(operation);
   for(const b of nav.querySelectorAll('button'))b.disabled=false;
  }
 }
 function render(){const numbers=$('numbers');numbers.replaceChildren();const entries=[];if(result.probe?.M!==undefined)entries.push(['선택 조건 평균 M',result.probe.M]);if(result.model==='source_components')entries.push(['출생 에너지 합 오차 [eV]',result.probe.energyResidualEv],['전자 이온화율 [s^-1]',result.probe.electronRateS],['정공 이온화율 [s^-1]',result.probe.holeRateS]);if(operation.startsWith('spad_'))entries.push(['계획 시행 수',result.summary.trials],['미확정 수',result.summary.censored],['표본 보간 Vb [V]',result.summary.vb]);if(result.summary?.velocity)entries.push(['Bulk 평균 이동 속도 [m/s]',result.summary.velocity.mean],['속도 표준오차 [m/s]',result.summary.velocity.standardError],['Bulk 평균 에너지 [eV]',result.summary.energy.mean],['에너지 표준오차 [eV]',result.summary.energy.standardError]);if(result.model==='first_ionization')entries.push(['첫 II 확률 표본 추정',result.summary.firstIIProbability],['탈출 확률 표본 추정',result.summary.escapeProbability],['잘린 시행 수',result.summary.censored],['전체 시행 수',result.summary.requested]);if(result.direct)entries.push(['직접 MC 평균 Q/q',result.direct.mean]);if(result.comparison)entries.push(['재귀와 직접 MC 상대차',result.comparison.relativeDifference]);if(result.diagnostics?.checkpoint){entries.push(['이어 계산을 시작한 시각 [ps]',result.diagnostics.checkpoint.resumedAtPs],['마지막 저장 번호',result.diagnostics.checkpoint.generation]);}if(result.run)entries.push(['계산 시간 [ms]',result.run.elapsedMs]);for(const[label,value]of entries)numbers.append(el('p',label+': '+(value===null?'없음 / 잘림 확인':Number(value).toPrecision(9))));
  $('scope').textContent=operation==='linear_gain'?'M은 평균 수집 증배, tailProbability는 지정한 증배 이상인 시행의 비율입니다. 예제의 재료 계수는 가정값입니다.':operation==='eqe_ratio'?'암전류 차감 EQE의 기준비입니다. 적색 패널별로 따로 계산하며 기준 전압의 비증배 여부는 미확인입니다.':operation.startsWith('spad_')?'Fig. 9(a)는 biasV–pb, 9(b)는 excessBiasV–pb, Fig. 10은 biasV–meanTimePs 또는 jitterPs를 선택하세요. 시간은 성공 조건부 통계입니다. GaAs 원문 재현과 FPA-S 실험 검증은 미완료입니다.':operation==='bulk_transport'&&result.input?.pathMeasurement?'연속 II 사건 사이 거리의 역수입니다. 거리 규약·완결 구간 수·관측 시간과 미확정 수를 확인하세요.':operation==='bulk_transport'?'Bulk 시간 평균입니다. 평형화·격자 수렴·원문 물성 검증은 통과하지 못했습니다.':operation==='first_ionization'?'위치별 첫 II 계수입니다. Bulk α나 gain과 구분하세요. 물성·원문 그래프 검증은 통과하지 못했습니다.':operation==='fullband'?'Full-band local-EPM 연구 모델의 직접 분기 MC입니다. 재료 보정·격자/시간 수렴·원문 그래프 재현 미완료. 포논 끔은 기전 검사입니다.':operation==='recurrence'?'원문법칙 계산의 수치 상태입니다. 실험/full-band 검증 완료와 구분하세요.':operation==='components'?'논문 물성식 계산입니다. 수송·증배 계산이 아닙니다.':'유효 MC/커널 평균입니다. 상태 격자·커널 통계·실제 재료 검증은 미완료입니다.';
  rows=datasets(result);data.replaceChildren();for(const[d,i]of rows.map((d,i)=>[d,i])){const o=el('option',d.path+' · '+d.rows.length+'행');o.value=i;data.append(o);}const idx=Math.max(0,rows.findIndex(d=>d.path.endsWith(operation==='fullband'&&!result.recurrence?.probe?'path':'iterations')));data.value=idx;chooseData(idx);
  const t=$('trace');t.replaceChildren();function details(v,path='',depth=0){if(!v||typeof v!=='object'||Array.isArray(v)||depth>4)return;for(const key of ['trace','assumptions'])if(Array.isArray(v[key])){t.append(el('h3',(path?path+' · ':'')+(key==='trace'?'계산 과정':'적용 조건')));for(const a of v[key])t.append(el('p',typeof a==='string'?a:[a.label,a.formula,a.note,a.value!==undefined?'결과: '+a.value:''].filter(Boolean).join(' · ')));}for(const[k,c]of Object.entries(v))if(!['input','kernelBundle','trace','assumptions'].includes(k))details(c,path?path+'.'+k:k,depth+1);}details(result);
  const diagnostics=el('details');diagnostics.append(el('summary','수치 진단 / 독립 검증 범위'),el('pre',JSON.stringify(result.diagnostics??result.comparison??result.recurrence?.diagnostics??{},null,2)));t.append(diagnostics);
  saveResult.disabled=false;saveKernel.disabled=!(result.kernelBundle??result.transport?.kernelBundle);saveCSV.disabled=!current;saveSvg.disabled=!$('chart').querySelector('svg');}
 function chooseData(i){current=rows[i]??null;for(const key of ['x','y'])$(key).replaceChildren();if(!current){$('chart').textContent='표시할 배열이 없습니다. 상태와 진단을 확인하세요.';$('table').replaceChildren();return;}for(const k of current.keys)for(const key of ['x','y']){const o=el('option',k);o.value=k;$(key).append(o);}const profile=operation.startsWith('spad_')||['eqe_ratio','linear_gain'].includes(operation),pmf=operation==='linear_gain'&&current.path.startsWith('distributions.'),dos=operation==='spad_fb'&&current.path.startsWith('ionizationNodes.');
 const paths=operation==='bulk_transport'&&result.input?.pathMeasurement&&current.path==='profile';
 const gammaVelocity=operation==='bulk_transport'&&result.input?.gammaAngularDivisions&&current.path==='profile';
 const intervals=current.path==='intervalSamples';
 const xPreference=intervals?['eventTimePs']:paths?['inverseFieldCmPerV']:gammaVelocity?['fieldVpm']:dos?['energyEv']:pmf?['gain']:profile?['biasV']:[];
 const yPreference=intervals?['axialNm']:paths?['coefficientPerCm']:dos?['rateS']:pmf?['probability']:profile?['pb','eqeRatio','M']:[];
 $('x').value=(current.path.endsWith('daughters')?['index']:[...xPreference,'fieldVpcm','timeS','xNm','step','x','energyEv','state','index']).find(k=>current.keys.includes(k))??current.keys[0];$('y').value=[...yPreference,'alphaPerCm','driftSpeedMps','M','Mpair','electronRateS','chargeOverQ','firstIIProbability','energyEv'].find(k=>current.keys.includes(k)&&k!==$('x').value)??current.keys.find(k=>k!==$('x').value)??current.keys[0];plot();const table=el('table'),head=el('tr');for(const k of current.tableKeys??current.keys)head.append(el('th',k));table.append(head);for(const r of current.rows.slice(0,200)){const tr=el('tr');for(const k of current.tableKeys??current.keys)tr.append(el('td',r[k]===null?'—':typeof r[k]==='number'?Number(r[k]).toPrecision(7):String(r[k]??'')));table.append(tr);}$('table').replaceChildren(table);}
 function plot(){const host=$('chart');host.replaceChildren();if(!current)return;const rawPoints=current.rows.map(r=>({x:r[$('x').value],y:r[$('y').value]})),points=rawPoints.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));if(!points.length){host.textContent='선택한 축의 유효한 수치가 없습니다.';return;}const ns='http://www.w3.org/2000/svg',svg=(tag,attrs,text)=>{const e=doc.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text)e.textContent=text;return e;};let xmin=Math.min(...points.map(p=>p.x)),xmax=Math.max(...points.map(p=>p.x)),ymin=Math.min(...points.map(p=>p.y)),ymax=Math.max(...points.map(p=>p.y));if(xmin===xmax)xmax=xmin+1;if(ymin===ymax)ymax=ymin+1;const X=x=>65+(x-xmin)/(xmax-xmin)*580,Y=y=>310-(y-ymin)/(ymax-ymin)*255,chart=svg('svg',{viewBox:'0 0 700 370',role:'img','aria-label':current.path});chart.append(svg('rect',{width:700,height:370,fill:'#fff'}),svg('path',{d:'M65 45 V310 H650',fill:'none',stroke:'#87958f'}),...plotSegments(rawPoints,'x','y').map(segment=>svg('polyline',{points:segment.map(p=>X(p.x)+','+Y(p.y)).join(' '),fill:'none',stroke:'#176c5e','stroke-width':2})));if(points.length<=100)for(const p of points)chart.append(svg('circle',{cx:X(p.x),cy:Y(p.y),r:3,fill:'#176c5e'}));for(let i=0;i<=4;i++){const x=xmin+(xmax-xmin)*i/4,y=ymin+(ymax-ymin)*i/4;chart.append(svg('text',{x:X(x),y:330,'text-anchor':'middle','font-size':11},Number(x).toPrecision(3)),svg('text',{x:60,y:Y(y)+4,'text-anchor':'end','font-size':11},Number(y).toPrecision(3)));}chart.append(svg('text',{x:350,y:360,'text-anchor':'middle'},$('x').value),svg('text',{x:65,y:24},$('y').value+' · '+current.path));host.append(chart);}
 data.addEventListener('change',()=>chooseData(Number(data.value)));$('x').addEventListener('change',plot);$('y').addEventListener('change',plot);
 for(const n of options.querySelectorAll('input'))n.addEventListener('input',()=>{version++;if(result)$('status').textContent='수치 설정 변경 · 다시 실행 필요';});
 function save(name,text,type='application/json'){try{const blob=new Blob([text],{type:type+';charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){errors.show(e);}}
 change('recurrence');return {change,getResult:()=>result,getKernel:()=>kernel,getRunRecord:()=>({request:lastRequest,result})};
}
if(typeof document!=='undefined'&&document.getElementById('app'))mountApp(document.getElementById('app')).catch(e=>{document.getElementById('app').append(String(e.message));});
