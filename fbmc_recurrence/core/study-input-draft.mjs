import {columns} from './study-tables.mjs';
import {inputUnits,recordFields,rowIdentity,sectionSettings,sectionTables,settingRules} from './study-input-contract.mjs';

const quantityFields=recordFields.Measurements.filter(k=>Object.hasOwn(inputUnits,k)&&
 !rowIdentity.Measurements.includes(k)&&k!=='uncertainty');
const normalized=s=>String(s??'').normalize('NFKC').replace(/[μµ]/g,'u').replace(/[−–]/g,'-')
 .replace(/√\s*Hz/g,'sqrtHz').replace(/sqrt\s*\(\s*Hz\s*\)/gi,'sqrtHz')
 .replace(/\b(cm|m|ps|s)-1\b/g,'$1^-1').replace(/\b(cm|m|mm|nm)\^2\b/g,'$12');
const cutoff=(s,n)=>String(s??'').slice(0,n);
const finite=Number.isFinite;

export function columnName(index){
 let name='';
 for(index++;index;index=Math.floor((index-1)/26))name=String.fromCharCode(65+(index-1)%26)+name;
 return name;
}
function columnIndex(name){
 if(typeof name!=='string'||!/^[A-Z]{1,2}$/.test(name))return -1;
 const index=[...name].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
 return index<=150?index:-1;
}
function literal(text,value){
 const escaped=normalized(value).replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');
 return new RegExp('(?:^|[^A-Za-z0-9_.-])'+escaped+'(?=$|[^A-Za-z0-9_.-]|\\.(?![A-Za-z0-9]))').test(normalized(text));
}
function unitIn(text,unit){
 if(unit==='1')return true;
 if(unit==='fraction')return /fraction|분율|0\s*[-~]\s*1/i.test(normalized(text));
 if(unit==='%')return normalized(text).includes('%');
 const source=normalized(text).replace(/\s*\/\s*/g,'/');
 const escaped=unit.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');
 return new RegExp('(?:^|[^A-Za-z0-9_./^-])'+escaped+'(?=$|[^A-Za-z0-9_./^-])').test(source);
}
function explicitColumnUnit(text,column,field,unit){
 return text.split(/[\n.。!?]+/).some(sentence=>(literal(sentence,field)||
  new RegExp('(?:\\b'+column+'\\s*열|열\\s*'+column+'\\b|\\bcolumn\\s+'+column+'\\b)','i').test(sentence))&&
  /단위|unit/i.test(sentence)&&unitIn(sentence,unit));
}
function numberIn(text,value,unit){
 const source=normalized(text);
 const matches=source.matchAll(/(?<![\w.+-])([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)/g);
 for(const match of matches){
  if(Number(match[1])!==value)continue;
  const rest=source.slice(match.index+match[0].length).trimStart();
  if(unit==='1'&&!/^[\d.eE+-]/.test(rest))return true;
  if(unit!=='1'&&rest.startsWith(unit)&&!(/^[A-Za-z0-9/^]/.test(rest.slice(unit.length))))return true;
 }
 return false;
}
function numberCell(text,unit){
 const value=normalized(text).trim();
 const parts=value.match(/^([+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?:\s*(%|[A-Za-z0-9/^+-]+))?$/i);
 if(!parts||parts[2]&&parts[2]!==unit)return null;
 const result=Number(parts[1].replaceAll(',',''));
 return finite(result)?result:null;
}
const enums={
 carrier:{electron:'electron',hole:'hole','전자':'electron','정공':'hole'},
 injection_type:{electron:'electron',hole:'hole',internal_pair:'internal_pair','전자':'electron','정공':'hole',
  '전자 주입':'electron','정공 주입':'hole','내부 광생성':'internal_pair','내부 전하쌍':'internal_pair'},
 coefficient_definition:{local:'local',bulk:'bulk',enabled:'enabled','국소':'local','벌크':'bulk','문턱 이후':'enabled'},
 field_model:{profile:'profile',active_voltage:'active_voltage',terminal_voltage_assumption:'terminal_voltage_assumption',
  '위치별 전계':'profile','활성층 전압':'active_voltage','단자 전압 전부 적용':'terminal_voltage_assumption'},
 generation_model:{profile:'profile',uniform:'uniform','위치별 생성':'profile','균일':'uniform','균일 생성':'uniform'},
 split:{calibration:'calibration',holdout:'holdout'}
};
const incompleteIdentity={
 Measurements:new Set(['wavelength_nm','temperature_K','optical_power_W']),Field:new Set(['x_nm']),
 DeviceField:new Set(['x_nm']),Generation:new Set(['x_nm']),RateTable:new Set(['band_id','kx','ky','kz']),
 Noise:new Set(['repeat']),Alternative:new Set(['wavelength_nm','temperature_K','optical_power_W','split'])
};
function canonicalText(field,value){
 const options=enums[field];
 if(options&&!Object.hasOwn(options,value))throw Error(field+' · 값의 정의를 확인하세요.');
 return options?options[value]:value;
}
function checkRowIdentity(table,row){
 for(const field of rowIdentity[table].filter(key=>!incompleteIdentity[table]?.has(key))){
  if(row[field]===undefined||row[field]==='')throw Error(table+' · '+field+' 값이 필요합니다.');
 }
}
function checkedBindings(table,recipe,sheet,userText){
 if(!Number.isSafeInteger(recipe.from)||recipe.from<1||recipe.to!==null&&(!Number.isSafeInteger(recipe.to)||recipe.to<recipe.from))
  throw Error('엑셀 데이터 시작·끝 행을 확인하세요.');
 if(!Array.isArray(recipe.columns)||recipe.columns.length>recordFields[table].length)throw Error('표의 열 매핑을 확인하세요.');
 const headers=sheet.rows.filter(r=>r.index<recipe.from).slice(-12);
 const sampleColumn=recipe.columns.some(c=>c.field==='sample_id');
 const sampleConstant=recipe.constants?.some(c=>c.field==='sample_id');
 const waveColumn=recipe.columns.some(c=>c.field==='wavelength_nm');
 if((table==='Measurements'||recipe.sample)&&!sampleColumn&&!sampleConstant&&(!recipe.sample||!(literal(userText,recipe.sample)||literal(sheet.name,recipe.sample)||
   headers.some(r=>r.row.some(c=>c&&literal(c,recipe.sample))))))throw Error('행에 적용할 시료 ID의 근거가 필요합니다.');
 if(!waveColumn&&recipe.wavelength!=null&&(!finite(recipe.wavelength)||recipe.wavelength<=0||
   ![userText,sheet.name,...headers.flatMap(r=>r.row)].some(s=>numberIn(s,recipe.wavelength,'nm'))))
  throw Error('열의 파장 또는 사용자가 입력한 파장을 확인하세요.');
 const fields=new Set(),positions=new Set();
 const bindings=recipe.columns.map(({field,column,unit})=>{
  const index=columnIndex(column);
  if(!recordFields[table].includes(field)||fields.has(field)||positions.has(index)||index<0)
   throw Error('지원하지 않거나 중복된 시트 열입니다 · '+column);
  fields.add(field);positions.add(index);
  const rule=inputUnits[field];
  const columnHeaders=headers.map(r=>String(r.row[index]??''));
  if(!rule){
   if(unit!==null)throw Error('시료/측정 ID에 단위를 지정할 수 없습니다.');
   return {field,index,unit,factor:1};
  }
  if(!Object.hasOwn(rule,unit))throw Error('단위를 확인하세요 · '+column+' / '+field);
  const canonical=columnHeaders.some(s=>s.trim()===field);
  const dataDisplaysPercent=field==='eqe_percent'&&unit==='%'&&sheet.rows.some(r=>r.index>=recipe.from&&
   r.index<=(recipe.to??Infinity)&&(r.percent.includes(index)||String(r.row[index]??'').trim().endsWith('%')));
  // A canonical column already states the simulator unit. Other headers must supply unit evidence.
  if((canonical&&unit!==Object.keys(rule)[0])||(!canonical&&!dataDisplaysPercent&&
   !columnHeaders.some(s=>unitIn(s,unit))&&!explicitColumnUnit(userText,column,field,unit)))
   throw Error('원본의 단위를 확인하세요 · '+sheet.name+' '+column+' / '+unit);
  return {field,index,unit,factor:rule[unit]};
 });
 if(table==='Measurements'&&(!fields.has('bias_V')||!quantityFields.some(field=>fields.has(field))))
  throw Error('바이어스와 EQE 또는 전류 열이 필요합니다.');
 if((sampleColumn&&recipe.sample!=null)||(waveColumn&&recipe.wavelength!=null))throw Error('같은 조건에 열과 기본값을 동시에 쓰지 않습니다.');
 return bindings;
}
function rowSource(table,record,{source,panel,provenance}){
 if(columns[table].includes('source'))record.source=columns[table].includes('panel')?source:[source,panel].filter(Boolean).join(' · ');
 if(columns[table].includes('panel')&&panel)record.panel=panel;
 if(columns[table].includes('provenance'))record.provenance=provenance;
 return record;
}
function extractRows(document,table,recipe,userText){
 const sheet=document.sheets?.[recipe.sheet];
 if(!sheet)throw Error('선택한 시트를 찾을 수 없습니다.');
 const bindings=checkedBindings(table,recipe,sheet,userText);
 const headers=sheet.rows.filter(row=>row.index<recipe.from).slice(-12).flatMap(row=>row.row);
 const constants=cellRecord(table,recipe.constants??[],[userText,sheet.name,...headers]);
 if(bindings.some(({field})=>Object.hasOwn(constants,field))||
  (recipe.sample!=null&&Object.hasOwn(constants,'sample_id'))||
  (recipe.wavelength!=null&&Object.hasOwn(constants,'wavelength_nm')))
  throw Error('같은 열에 원본 값과 고정값을 동시에 쓰지 않습니다.');
 const rows=[];
 const range=sheet.rows.filter(r=>r.index>=recipe.from&&r.index<=(recipe.to??Infinity));
 if(range.length>10000)throw Error('한 표에서 최대 10,000행을 가져올 수 있습니다.');
 for(const row of range){
  if(!bindings.some(c=>String(row.row[c.index]??'').trim()))continue;
  const value={...constants};
  if(recipe.sample!=null&&recordFields[table].includes('sample_id'))value.sample_id=recipe.sample;
  if(recipe.wavelength!=null&&recordFields[table].includes('wavelength_nm'))value.wavelength_nm=recipe.wavelength;
  for(const {field,index,unit,factor} of bindings){
   const address=sheet.name+'!'+columnName(index)+row.index;
   if(row.issues?.[index])throw Error(address+' · '+row.issues[index]);
   const raw=String(row.row[index]??'').trim();
   if(!raw)continue;
   const parsed=unit===null?canonicalText(field,raw):numberCell(raw,unit);
   if(parsed===null)throw Error(address+' · 숫자와 단위를 확인하세요.');
   const formattedPercent=field==='eqe_percent'&&row.percent.includes(index);
   if(formattedPercent&&unit!=='%')throw Error(address+' · Excel 백분율 표시 형식과 단위가 충돌합니다.');
   value[field]=unit===null?parsed:parsed*(formattedPercent?100:factor);
  }
  if(table==='Measurements'&&!quantityFields.some(k=>finite(value[k])))continue;
  try{checkRowIdentity(table,value);}catch(e){throw Error(sheet.name+'!'+row.index+'행 · '+e.message);}
  const cells=bindings.filter(b=>Object.hasOwn(value,b.field)).map(b=>columnName(b.index)+row.index);
  rows.push(rowSource(table,value,{source:document.name,panel:sheet.name+'!'+cells.join(', '),
   provenance:table==='Measurements'?'measured':'provided'}));
 }
 if(!rows.length)throw Error(sheet.name+' · 선택한 범위에 측정값이 없습니다.');
 return rows;
}

const metadata=new Set(['source','panel','slide','provenance']);
function origin(row){
 return [row.source,row.slide?'슬라이드 '+row.slide:null,row.panel].filter(Boolean).join(' · ');
}
const rowKey=(table,row)=>JSON.stringify(rowIdentity[table].map(k=>row[k]??(table==='Noise'&&k==='repeat'?'1':null)));
function mergeRows(table,existing,incoming){
 const replacesAssumption=next=>['measured','provided','user_entered'].includes(next.provenance);
 const fallbackGroup=['Field','DeviceField','Generation'].includes(table)?rowIdentity[table].slice(0,-1):null;
 if(fallbackGroup){
  const group=row=>JSON.stringify(fallbackGroup.map(k=>row[k]??null));
  const replacements=new Set(incoming.filter(replacesAssumption).map(group));
  existing=existing.filter(row=>row.provenance!=='assumed'||!replacements.has(group(row)));
 }
 const rows=new Map(existing.map(row=>[rowKey(table,row),row]));
 const issues=[];
 for(const next of incoming){
  const key=rowKey(table,next);
  const prior=rows.get(key);
  if(!prior){rows.set(key,next);continue;}
  const conflict=Object.keys(next).find(k=>!metadata.has(k)&&prior[k]!=null&&prior[k]!==next[k]);
  const replace=prior.provenance==='assumed'&&replacesAssumption(next);
  if(conflict&&!replace){
   const fields=rowIdentity[table].map(k=>next[k]).filter(v=>v!=null).join(' / ');
   issues.push(table+' · '+fields+
    '의 '+conflict+' 값이 겹칩니다. '+[origin(prior),origin(next)].filter(Boolean).join(' / '));
   continue;
  }
  const changes=replace||Object.keys(next).some(k=>!metadata.has(k)&&prior[k]==null&&next[k]!=null);
  if(!changes)continue;
  const combined={...prior,...Object.fromEntries(Object.entries(next).filter(([k,v])=>!metadata.has(k)&&v!=null))};
  const locations=[...new Set([origin(prior),origin(next)].filter(Boolean))];
  if(locations.length>1){
   if(columns[table].includes('panel')){
    combined.panel=locations.join(' / ');
    delete combined.slide;
    delete combined.source;
   }else if(columns[table].includes('source'))combined.source=locations.join(' / ');
  }
  if(columns[table].includes('provenance')&&next.provenance)
   combined.provenance=replace||!prior.provenance||prior.provenance===next.provenance?next.provenance:'mixed';
  rows.set(key,combined);
 }
 return {rows:[...rows.values()],issues};
}
export const mergeMeasurementRows=(existing,incoming)=>mergeRows('Measurements',existing,incoming);

export function mergeInputDraft(input,draft){
 const tables={...input.tables},issues=[];
 for(const [table,rows] of Object.entries(draft.tables)){
  if(!rows.length)continue;
  const merged=mergeRows(table,(tables[table]??[]).filter(row=>Object.keys(row).length),rows);
  tables[table]=merged.rows;
  issues.push(...merged.issues);
 }
 return {tables,settings:{...input.settings,...draft.settings},issues};
}

export const emptyDraftPlan=()=>({mappings:[],samples:[],wavelength:null,reference:null,thickness:[],settings:{},records:{}});
const thicknessIn=(s,value)=>numberIn(s,value,'nm');
export function explicitEdits(message){
 const input=normalized(message);
 const voltage='([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+))\\s*V\\b';
 const reference=input.match(new RegExp('기준(?:\\s*전압)?(?:은|을|만)?\\s*'+voltage,'i'))??input.match(new RegExp(voltage+'\\s*(?:를|로)?\\s*기준','i'));
 const allWaves=[...input.matchAll(/(?<![.\d+-])(\d+(?:\.\d+)?)\s*nm\b\s*(?:만|파장)/gi)].map(m=>Number(m[1]));
 return {reference:reference?Number(reference[1]):null,wavelength:allWaves.length===1?allWaves[0]:null};
}
function cellRecord(table,entries,texts){
 const row={};
 const allowed=recordFields[table];
 if(!Array.isArray(entries)||entries.length>allowed.length)throw Error(table+' · 열 개수를 확인하세요.');
 for(const {field,value,unit,evidence} of entries){
  if(!allowed.includes(field)||Object.hasOwn(row,field)||typeof evidence!=='string'||!evidence.trim()||
    !texts.some(text=>literal(text,evidence)))throw Error(table+' · 입력값의 출처를 확인할 수 없습니다.');
  const scale=inputUnits[field];
  if(!scale){
   if(unit!==null||typeof value!=='string'||!value.trim())
    throw Error(table+' · '+field+' 문구를 원문에서 확인하세요.');
   const canonical=canonicalText(field,value),aliases=enums[field];
   const found=aliases?Object.entries(aliases).some(([label,target])=>target===canonical&&literal(evidence,label)):
    literal(evidence,value);
   if(!found)throw Error(table+' · '+field+' 문구를 원문에서 확인하세요.');
   row[field]=canonical;
  }else{
   if(!Object.hasOwn(scale,unit)||!finite(value)||!numberIn(evidence,value,unit)||
    /[<>≥≤]|이상|이하|초과|미만|범위|~/.test(evidence))throw Error(table+' · '+field+'의 정확한 값과 단위를 확인하세요.');
   row[field]=value*scale[unit];
  }
 }
 return row;
}
function settingValue(field,value,unit,evidence,userText){
 const rule=settingRules[field];
 if(rule.kind==='id'){
  if(typeof value==='string'&&value.trim()&&value.length<=100&&literal(evidence,value))return value;
 }else if(rule.kind==='choice'){
  if(rule.values.includes(value)&&literal(evidence,value))return value;
 }else if(rule.kind==='flag'){
  const expected=value===true?/사용|켜|활성|적용|가정|true|enable|^on$/i:/끄|해제|사용하지|적용하지|false|disable|^off$/i;
  const negative=/끄|해제|하지\s*마|않|말고|제외|false|disable/i;
  const clause=userText.split(/[\n,;。!?]/).find(part=>literal(part,evidence))??evidence;
  if(typeof value==='boolean'&&new RegExp(rule.words,'i').test(evidence)&&expected.test(evidence)&&
   (value===false||!negative.test(clause)))return value;
 }else if(finite(value)){
  const available=Object.values(inputUnits).find(units=>Object.keys(units)[0]===rule.unit)??{[rule.unit]:1};
  const conversion=available[unit??rule.unit];
  const actual=value*conversion;
  if(finite(actual)&&numberIn(evidence,value,unit??rule.unit)&&actual>=rule.min&&actual<=rule.max&&
   (!rule.integer||Number.isInteger(actual)))return actual;
 }
 throw Error(field+' · 채팅에서 정확한 설정값과 단위를 확인하지 못했습니다.');
}
export function updateDraftPlan(plan,response,userText,section=3){
 if(response===null){
  const local=explicitEdits(userText);
  return {...plan,reference:section===5?plan.reference:local.reference??plan.reference,wavelength:local.wavelength??plan.wavelength};
 }
 if(!Array.isArray(response.mappings)||response.mappings.length>32||!Array.isArray(response.edits)||response.edits.length>20)
  throw Error('입력 도우미의 응답 형식을 확인할 수 없습니다.');
 const next=structuredClone(plan);
 if(response.replaceMappings===true)next.mappings=response.mappings;
 else if(response.mappings.length){
  const match=(a,b)=>a.file===b.file&&a.sheet===b.sheet&&(a.table??'Measurements')===(b.table??'Measurements');
  next.mappings=[...next.mappings.filter(mapping=>!response.mappings.some(next=>match(mapping,next))),...response.mappings];
 }
 const allowed=sectionSettings[section-1].flat();
 for(const edit of response.edits){
  const {field,value,evidence}=edit;
  if(typeof evidence!=='string'||!evidence.trim()||!literal(userText,evidence))
   throw Error(field+' · 현재 메시지로 확인되지 않은 조건 변경이 있어 초안을 유지했습니다.');
  if(allowed.includes(field)){next.settings[field]=settingValue(field,value,edit.unit,evidence,userText);continue;}
  if(field==='reference'&&allowed.includes('referenceV')&&typeof value==='number'&&numberIn(evidence,value,'V'))next.reference=value;
  else if(field==='wavelength'&&typeof value==='number'&&value>0&&numberIn(evidence,value,'nm'))next.wavelength=value;
  else if(field==='samples'&&typeof value==='string'&&value.trim()&&value.length<=100&&literal(evidence,value)){
   next.samples=[...new Set(response.edits.filter(e=>e.field==='samples'&&typeof e.value==='string'&&e.value.length<=100&&
    typeof e.evidence==='string'&&e.evidence.trim()&&literal(userText,e.evidence)&&literal(e.evidence,e.value)).map(e=>e.value))];
  }else if(field==='thickness'&&typeof value==='number'&&value>0&&typeof edit.sample==='string'&&edit.sample.trim()&&
    literal(evidence,edit.sample)&&thicknessIn(evidence,value)&&/두께|thickness/i.test(evidence)&&!/[<>≥≤]|이상|이하|초과|미만|범위|~/.test(evidence)){
   next.thickness=next.thickness.filter(r=>r.sample_id!==edit.sample);
   next.thickness.push({sample_id:edit.sample,thickness_nm:value});
  }else if(value===null&&['wavelength','samples','reference'].includes(field)&&/전체|모두|초기화|해제|지워|clear|remove|reset/i.test(evidence)){
   next[field]=field==='samples'?[]:null;
  }else throw Error('채팅에서 조건과 단위를 정확히 확인할 수 없습니다. 기존 초안을 유지했습니다.');
 }
 if(response.records!==undefined&&(!Array.isArray(response.records)||response.records.length>30))
  throw Error('한 메시지에서 직접 입력할 행은 최대 30개입니다.');
 for(const {table,cells} of response.records??[]){
  if(!sectionTables[section-1].includes(table))throw Error('이 메뉴에서 사용할 수 없는 입력 표입니다.');
  const row=cellRecord(table,cells,[userText]);
  checkRowIdentity(table,row);
  rowSource(table,row,{source:'채팅에서 입력',panel:cells.map(cell=>cell.evidence).join(' / '),provenance:'user_entered'});
  const old=next.records[table]??[];
  const key=rowKey(table,row),prior=old.find(r=>rowKey(table,r)===key);
  next.records[table]=[...old.filter(r=>rowKey(table,r)!==key),{...prior,...row}];
 }
 return next;
}

function standardMappings(documents,section){
 return documents.flatMap(document=>(document.sheets??[]).flatMap((sheet,index)=>{
  const table=sheet.name.replace(/\.(csv|tsv)$/i,'');
  if(!sectionTables[section-1].includes(table))return [];
  const header=sheet.rows[0];
  if(sheet.rows.length<2||!header.row.some(value=>value===rowIdentity[table][0]))return [];
  const mappings=header.row.flatMap((key,column)=>recordFields[table].includes(key)?
   [{field:key,column:columnName(column),unit:inputUnits[key]?Object.keys(inputUnits[key])[0]:null}]:[]);
  return [{file:document.id,sheet:index,table,from:header.index+1,to:null,sample:null,wavelength:null,columns:mappings}];
 }));
}
export function materializeDraft(documents,plan,historyText,section=3){
 const issues=[],notes=[],batch=structuredClone(plan.records);
 const add=(table,rows)=>{batch[table]=(batch[table]??[]).concat(rows);};
 for(const document of documents){
  if(document.tables){
   if([3,4,6].includes(section)){
    add('Samples',document.tables.Samples);
    add('Measurements',document.tables.Measurements);
   }else notes.push(document.name+' · 이 PPT에서 읽은 EQE는 3번, 4번, 6번에서 사용할 수 있습니다.');
  }else if(document.slides){
   notes.push(document.name+' · 슬라이드 문구만 참고할 수 있습니다. 이 파일의 그래프 수치는 Origin/Excel 원자료를 함께 첨부하세요.');
  }
 }
 const defaults=standardMappings(documents,section).filter(candidate=>!plan.mappings.some(r=>r.file===candidate.file&&r.sheet===candidate.sheet));
 for(const recipe of [...defaults,...plan.mappings]){
  const document=documents.find(file=>file.id===recipe.file);
  if(!document){issues.push('열 매핑의 첨부 파일을 찾을 수 없습니다. 파일을 지정해 다시 요청하세요.');continue;}
  const table=recipe.table??'Measurements';
  if(!sectionTables[section-1].includes(table)){issues.push(table+' · 이 메뉴에서 사용할 수 없는 표입니다.');continue;}
  try{add(table,extractRows(document,table,recipe,historyText));}
  catch(e){issues.push(document.name+' · '+e.message);}
 }
 const active=plan.samples.length||plan.wavelength!==null;
 const tables={};
 for(const [table,rows] of Object.entries(batch)){
  const filtered=active?rows.filter(r=>(!r.sample_id||!plan.samples.length||plan.samples.includes(r.sample_id))&&
   (r.wavelength_nm==null||plan.wavelength===null||r.wavelength_nm===plan.wavelength)):rows;
  if(filtered.length>10000){issues.push(table+' · 한 번에 적용할 행은 10,000개까지입니다.');continue;}
  const merged=mergeRows(table,[],filtered);
  tables[table]=merged.rows;
  issues.push(...merged.issues);
 }
 if(active&&batch.Measurements?.length&&!tables.Measurements?.length)notes.push('선택한 시료와 파장에 해당하는 측정행이 없습니다.');
 const sampleRows=new Map((tables.Samples??[]).map(row=>[row.sample_id,row]));
 const referenced=new Set(Object.entries(tables).filter(([table])=>table!=='Samples')
  .flatMap(([,rows])=>rows.map(row=>row.sample_id).filter(Boolean)));
 for(const id of referenced)if(!sampleRows.has(id))sampleRows.set(id,{sample_id:id});
 for(const change of plan.thickness){
  const row=sampleRows.get(change.sample_id)??{sample_id:change.sample_id};
  sampleRows.set(change.sample_id,{...row,...change,source:'채팅에서 입력',provenance:'user_entered'});
 }
 // Remove samples inferred solely from a filtered-out reference deck.
 if([3,4,6].includes(section)&&active&&tables.Samples&&tables.Measurements)
  for(const [id,row] of sampleRows)if(Object.keys(row).every(key=>['sample_id','ligand'].includes(key))&&!referenced.has(id))sampleRows.delete(id);
 tables.Samples=[...sampleRows.values()];
 tables.Measurements??=[];
 const settings={...(plan.reference===null?{}:{referenceV:plan.reference}),...plan.settings};
 return {section,tables,settings,issues:[...new Set(issues)].slice(0,20),notes,
  filters:{samples:plan.samples,wavelength:plan.wavelength},blocked:issues.length>0};
}

export function documentContext(document){
 const sheets=document.sheets??[];
 const sheetBudget=Math.floor(32000/Math.max(1,sheets.length));
 return {id:document.id,name:document.name,availablePptRows:document.tables?.Measurements.length??0,
  pptSamples:document.tables?.Samples.map(sample=>sample.sample_id)??[],slides:document.slides??[],
  sheets:sheets.map((sheet,index)=>{
   const preview=[];
   let remaining=sheetBudget;
   for(const row of sheet.rows.slice(0,20)){
    const cells={},percentColumns=[];
    for(const [i,value] of row.row.entries()){
     if(value===undefined||!String(value).trim())continue;
     const text=cutoff(value,120),key=columnName(i),cost=text.length+key.length+12;
     if(cost>remaining)break;
     cells[key]=text;remaining-=cost;
     if(row.percent.includes(i))percentColumns.push(key);
    }
    if(!Object.keys(cells).length)break;
    preview.push({row:row.index,cells,percentColumns});
   }
   return {index,name:sheet.name,lastRow:sheet.rows.at(-1)?.index??0,preview};
  })};
}
