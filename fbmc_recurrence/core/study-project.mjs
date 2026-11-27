import {columns} from './study-tables.mjs';
import {sectionTables} from './study-input-contract.mjs';
import {multiplication} from './local.mjs';
import {runStudy,validateTables} from './study.mjs';
import {fieldProfile} from './study-fields.mjs';
import {thresholdDistances} from './nonlocal.mjs';

const species=['electron','hole'];
const finite=Number.isFinite;
const fieldKey=row=>JSON.stringify([row.sample_id,row.bias_V]);
const generationKey=row=>JSON.stringify([row.sample_id,row.bias_V,row.wavelength_nm]);
const conditionKey=row=>JSON.stringify([row.wavelength_nm,row.temperature_K??null,row.optical_power_W??null]);
const modelIds=new Set(['FPA-S-600nm-internal','FPA-S-800nm-internal']);
const defaultMaterial='연구-선택주입-역산';
const fieldAssumption='단자 전압 전체가 증배층에 걸리는 균일 전계';
const generationAssumption='깊이별 자유 전하쌍 균일 생성 · 완전 수집';

function fieldFallback(tables,conditions){
 const provided=new Set([...(tables.Field??[]),...(tables.DeviceField??[])].map(fieldKey));
 const samples=new Set((tables.Samples??[]).filter(r=>r.thickness_nm>0).map(r=>r.sample_id));
 const additions=[];
 for(const {sample_id,bias_V} of conditions){
  const key=fieldKey({sample_id,bias_V});
  if(samples.has(sample_id)&&!provided.has(key)){
   provided.add(key);
   additions.push({sample_id,bias_V,field_model:'terminal_voltage_assumption',provenance:'assumed',source:fieldAssumption});
  }
 }
 if(additions.length)tables.Field=[...(tables.Field??[]),...additions];
}

function selectRows(upstream,settings){
 const rows=upstream.tables.Coefficients.filter(row=>row.status==='computed'&&
  ((!String(row.Me_basis).startsWith('assumed')&&!String(row.Mh_basis).startsWith('assumed'))||row.bias_V<=settings.referenceV)&&
  (!finite(settings.wavelengthNm)||settings.wavelengthNm===row.wavelength_nm)&&
  (!finite(settings.matchTemperatureK)||settings.matchTemperatureK===row.temperature_K)&&
  (!finite(settings.matchOpticalPowerW)||settings.matchOpticalPowerW===row.optical_power_W));
 if(new Set(rows.map(conditionKey)).size>1)
  return {rows:[],issue:'계수 전달에는 파장·온도·광파워가 같은 한 측정 조건을 선택해야 합니다.'};
 if(new Set(rows.map(r=>r.field_V_per_m)).size!==rows.length)
  return {rows:[],issue:'한 전계에 역산 결과가 여러 개 있습니다. 전계가 고유한 측정 구간을 선택하세요.'};
 return {rows:rows.sort((a,b)=>b.bias_V-a.bias_V)};
}

function localScenario(rows,upstream,settings,terminalField){
 const key=(sample,bias,row)=>JSON.stringify([sample,bias,conditionKey(row)]);
 const origins=new Map(upstream.tables.SelectionGains.map(r=>[key(r.sample_id,r.bias_V,r),[r.source,r.panel].filter(Boolean).join(' · ')]));
 const data=rows.map(row=>({...row,basis:'선택 주입 역산',source:[
  '1번 선택 주입 역산',origins.get(key(row.sample_id,row.bias_V,row)),origins.get(key(row.hole_sample_id,row.bias_V,row))
 ].filter(Boolean).join(' / ')}));
 const issues=[];
 if(!data.length)return {data,issues};
 const first=data[0],end=data.at(-1),width=end.thickness_nm*1e-9;
 const baseline=settings.referenceV;
 const [er,hr]=species.map(c=>upstream.tables.SelectionGains.find(r=>
  r.injection_type===c&&r.sample_id===(c==='electron'?end.sample_id:end.hole_sample_id)&&conditionKey(r)===conditionKey(end)&&
  r.selection_basis==='assumed_constant_primary_at_Vref'&&r.reference_lower_V!==null&&r.reference_upper_V!==null));
 if(terminalField&&er&&hr&&finite(baseline)&&baseline<0&&baseline>first.bias_V&&
  first.Me_basis.startsWith('assumed')&&first.Mh_basis.startsWith('assumed')){
  data.unshift({...first,bias_V:baseline,field_V_per_m:Math.abs(baseline)/width,alpha_per_m:0,beta_per_m:0,k:null,
   Me:1,Mh:1,basis:'보간한 무증배 기준',provenance:'assumed',source:[er.reference_source,hr.reference_source].filter(Boolean).join(' / ')});
 }
 const br=settings.projectBreakdownV;
 if(finite(br)){
  const nominal=row=>Math.abs(row.field_V_per_m-Math.abs(row.bias_V)/width)<=1e-9*Math.max(1,row.field_V_per_m);
  if(!terminalField||!nominal(end)||!nominal(first)||!(br<end.bias_V&&end.bias_V<0&&end.k>0&&end.k<1))
   issues.push('항복 외삽에는 명목 균일 전계, 마지막 역산 전압보다 큰 역바이어스와 0<k<1인 끝점이 필요합니다.');
  else {
   const alphaBr=-Math.log(end.k)/((1-end.k)*width);
   const voltages=[.25,.5,.75,1].map(f=>end.bias_V+(br-end.bias_V)*f);
   for(const bias_V of voltages){
    const t=(bias_V-end.bias_V)/(br-end.bias_V),alpha_per_m=end.alpha_per_m+t*(alphaBr-end.alpha_per_m);
    data.push({bias_V,field_V_per_m:Math.abs(bias_V)/width,alpha_per_m,beta_per_m:end.k*alpha_per_m,
     k:end.k,thickness_nm:end.thickness_nm,wavelength_nm:end.wavelength_nm,temperature_K:end.temperature_K,
     basis:bias_V===br?'가정 항복점':'k 고정 선형 외삽',provenance:'assumed',
     source:end.bias_V+' V 끝점 k 고정 · 가정 항복 '+br+' V'});
   }
  }
 }
 return {data:data.map(row=>{
  const {Me,Mh,status}=multiplication(row.alpha_per_m,row.beta_per_m,row.thickness_nm*1e-9);
  const delta=(row.alpha_per_m-row.beta_per_m)*row.thickness_nm*1e-9;
  return {...row,uniform_local_M:row.basis==='가정 항복점'||status!=='ok'?null:delta===0?Mh:
   Math.abs(delta)<1e-5?Mh*Math.expm1(delta)/delta:(Me-Mh)/delta};
 }),issues};
}

function inputAudit(input,section){
 return Object.entries(input.tables).filter(([name])=>sectionTables[section-1].includes(name)).flatMap(([table,rows])=>
  rows.map(row=>({table,...row,provenance:row.provenance??'미지정'})));
}

function applyThresholdScenario(tables,settings,issues){
 if(settings.projectApplyThreshold!==true)return;
 const related=['Ionization','Coefficients'].flatMap(name=>(tables[name]??[]).filter(r=>r.material_id===settings.materialId));
 if(!(finite(settings.projectThresholdEv)&&settings.projectThresholdEv>0)||
    !species.every(carrier=>related.some(r=>r.carrier===carrier))||related.some(r=>r.coefficient_definition!=='enabled')){
  issues.push('유효 문턱을 적용하려면 양의 문턱 [eV]와 같은 재료의 전자·정공 문턱 이후(enabled) 계수가 모두 필요합니다.');
  return;
 }
 for(const row of related){
  row.threshold_eV=settings.projectThresholdEv;
  row.provenance='mixed';
  row.source=[row.source,'사용자 지정 유효 문턱 '+settings.projectThresholdEv+' eV 적용'].filter(Boolean).join(' / ');
 }
}

function workbookModelConditions(tables,settings,data,modelSource,section,terminal){
 const models=(tables.Samples??[]).filter(r=>modelIds.has(r.sample_id)&&r.material_id===settings.materialId&&
  (!settings.sampleId||species.includes(settings.sampleId)||r.sample_id===settings.sampleId));
 if(!models.length)return;
 const measured=data.filter(r=>['선택 주입 역산','보간한 무증배 기준'].includes(r.basis));
 const extrap=data.filter(r=>r.basis==='k 고정 선형 외삽');
 const rep=section===5||measured.length<=5?measured:Array.from({length:5},(_,i)=>measured[Math.round(i*(measured.length-1)/4)]);
 const evaluation=settings.projectEvaluationV;
 const selected=species.includes(settings.sampleId)&&section!==2?tables.Samples.filter(r=>r.sample_id===settings.sampleId):models;
 const fields=data.map(r=>r.field_V_per_m),local=modelSource==='1번의 전계별 국소 계수';
 const range=fields.length?[Math.min(...fields),Math.max(...fields)]:null;
 const conditions=selected.flatMap(({sample_id,thickness_nm})=>{
  const choices=new Set([...rep,...extrap].map(row=>row.bias_V).filter(V=>{
   const E=Math.abs(V)/(thickness_nm*1e-9);
   return !local||!terminal||!range||E>=range[0]*(1-1e-12)&&E<=range[1]*(1+1e-12);
  }));
  if(finite(evaluation))choices.add(evaluation);
  return [...choices].map(bias_V=>({sample_id,bias_V,wavelength_nm:settings.wavelengthNm??data[0]?.wavelength_nm}));
 });
 if(terminal)fieldFallback(tables,conditions);
 if(settings.assumeUniformGeneration===true){
  const existing=new Set((tables.Generation??[]).map(generationKey));
  const additions=conditions.filter(row=>modelIds.has(row.sample_id)&&row.wavelength_nm>0&&!existing.has(generationKey(row)));
  if(additions.length)tables.Generation=[...(tables.Generation??[]),...additions.map(row=>({
   ...row,generation_model:'uniform',source:generationAssumption,provenance:'assumed'}))];
 }
}

function thresholdSensitivity(tables,settings){
 const bias_V=settings.projectEvaluationV;
 const energies=[...new Set([settings.projectThresholdMinEv,settings.projectThresholdEv].filter(finite))].sort((a,b)=>a-b);
 if(!finite(bias_V)||!energies.length)return [];
 if(energies.some(v=>v<=0))throw Error('유효 문턱 에너지 [eV]는 양수여야 합니다.');
 if(finite(settings.projectThresholdMinEv)&&finite(settings.projectThresholdEv)&&settings.projectThresholdMinEv>settings.projectThresholdEv)
  throw Error('문턱 비교 하한은 적용 유효 문턱 이하여야 합니다.');
 const profiles=[...(tables.Field??[]),...(tables.DeviceField??[])];
 return (tables.Samples??[]).filter(r=>r.injection_type==='internal_pair'&&(!settings.sampleId||r.sample_id===settings.sampleId))
  .flatMap(sample=>energies.map(threshold_eV=>{
   const id={sample_id:sample.sample_id,thickness_nm:sample.thickness_nm,bias_V,wavelength_nm:settings.wavelengthNm,threshold_eV,
    bandgap_eV:settings.projectBandgapEv??null,
    provenance:'assumed',source:'사용자 지정 유효 문턱 · 양쪽 경계에서 출발, 전계 일 적분'};
   try{
    const rows=profiles.filter(r=>r.sample_id===sample.sample_id&&r.bias_V===bias_V);
    const {profile,model}=fieldProfile(rows,sample.thickness_nm,bias_V);
    const {electronDistanceM,holeDistanceM,totalVoltage}=thresholdDistances(profile,threshold_eV);
    return {...id,field_model:model,field_uniform:profile.every(p=>p.field===profile[0].field),field_drop_V:totalVoltage,
     field_source:[...new Set(rows.map(r=>r.source).filter(Boolean))].join(' / '),
     field_mean_V_per_m:totalVoltage/(sample.thickness_nm*1e-9),
     dead_e_nm:electronDistanceM===null?null:electronDistanceM*1e9,dead_h_nm:holeDistanceM===null?null:holeDistanceM*1e9,
     status:electronDistanceM===null||holeDistanceM===null?'문턱 전에 경계에 도달':'유효 문턱 거리 시나리오'};
   }catch(error){return {...id,status:'missing_or_invalid_input',reason:error.message};}
  }));
}

export function runStudyProject(request){
 const {section,project,tables:source,settings:given={}}=request;
 if(!Number.isInteger(section)||section<1||section>6)throw Error('기획안 항목은 1–6이어야 합니다.');
 validateTables(source);
 const tables=structuredClone(source),settings={...given};
 const issues=[];
 for(const carrier of species){
  const key=carrier+'SampleId',candidates=(tables.Samples??[]).filter(r=>r.injection_type===carrier);
  if(!settings[key]&&candidates.length===1)settings[key]=candidates[0].sample_id;
 }
 const selectionSamples=(tables.Samples??[]).filter(r=>[settings.electronSampleId,settings.holeSampleId].includes(r.sample_id));
 const pairMaterials=[...new Set(selectionSamples.map(r=>r.material_id).filter(Boolean))];
 const internalMaterials=[...new Set((tables.Samples??[]).filter(r=>r.injection_type==='internal_pair').map(r=>r.material_id).filter(Boolean))];
 settings.materialId??=(pairMaterials.length===1?pairMaterials[0]:internalMaterials.length===1?internalMaterials[0]:defaultMaterial);
 const known=project?.kind==='selective-workbook';
 const eqeSpectrum=section===3&&finite(settings.projectEvaluationV)?(tables.Measurements??[]).filter(r=>
  finite(r.eqe_percent)&&r.bias_V===settings.projectEvaluationV&&(!settings.sampleId||settings.sampleId===r.sample_id)):[];
 if(known&&project.summary?.eqeRows&&finite(settings.wavelengthNm))
  tables.Measurements=(tables.Measurements??[]).filter(r=>r.eqe_percent==null||r.wavelength_nm===settings.wavelengthNm);
 applyThresholdScenario(tables,settings,issues);
 if(settings.projectBandgapEv!=null){
  if(!(finite(settings.projectBandgapEv)&&settings.projectBandgapEv>0))throw Error('밴드갭 [eV]은 양수여야 합니다.');
  if([settings.projectThresholdEv,settings.projectThresholdMinEv].some(x=>finite(x)&&x<settings.projectBandgapEv))
   issues.push('가정 문턱이 입력한 밴드갭보다 낮습니다. 아래 결과는 유효 문턱 시나리오이며 밴드 간 충격이온화의 측정 문턱으로 해석할 수 없습니다.');
 }
 const measurementRows=tables.Measurements??[];
 const selectionRows=measurementRows.filter(r=>r.sample_id===settings.electronSampleId||r.sample_id===settings.holeSampleId);
 const terminal=Boolean(settings.assumeTerminalField);
 const inverseSettings={...settings,interpolateReference:true,restrictReferenceToReverse:true,fitRoundTrip:false};
 if(pairMaterials.length>1){
  inverseSettings.localInverse=false;
  inverseSettings.fitNonlocal=false;
  issues.push('선택 주입 두 시료의 재료 ID가 다릅니다. 같은 증배층 재료의 시료를 짝지어 주세요.');
 }
 if(terminal)fieldFallback(tables,selectionRows);
 // Stage 1 only needs registered selection samples, their currents and their fields.
 const stage1Tables=Object.fromEntries(sectionTables[0].filter(name=>tables[name]).map(name=>[name,tables[name]]));
 const upstream=runStudy({section:1,tables:stage1Tables,settings:inverseSettings});
 const selection=selectRows(upstream,settings);
 if(selection.issue)issues.push(selection.issue);
 const {data,issues:scenarioIssues}=localScenario(selection.rows,upstream,settings,terminal);
 issues.push(...scenarioIssues);
 const material_id=settings.materialId??defaultMaterial;
 const providedLaw=(tables.Ionization??[]).filter(r=>r.material_id===material_id);
 const providedCoeffs=(tables.Coefficients??[]).filter(r=>r.material_id===material_id);
 const fits=(upstream.tables.FitLaws??[]).filter(r=>r.provenance==='inferred');
 let modelSource='';
 if(settings.fitNonlocal===true&&fits.length===2&&upstream.tables.Fit?.[0]?.bound_reached!==true&&
    finite(upstream.tables.Fit?.[0]?.sensitivity_ratio)&&upstream.tables.Fit[0].sensitivity_ratio>1e-6){
  tables.Ionization=[...(tables.Ionization??[]).filter(r=>r.material_id!==material_id),...fits.map(row=>({
   ...Object.fromEntries(columns.Ionization.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]])),material_id,
   provenance:'mixed',source:'1번 비국소 실측 적합 · A만 적합, 특성 전계·지수·문턱은 입력에서 고정 · 격자 미검증'
  }))];
  modelSource='1번의 비국소 A 적합';
 }else if(settings.fitNonlocal===true){
  issues.push(upstream.tables.Fit?.[0]?.reason??'비국소 A의 적합 한계와 식별성을 확인하세요. 원래 입력 또는 국소 결과만 표시됩니다.');
 }
 if(!modelSource&&(providedCoeffs.length||providedLaw.length)){
  modelSource='직접 제공한 계수 표 또는 계수식';
 }else if(!modelSource&&data.length>=2){
  tables.Coefficients=[...(tables.Coefficients??[]),...data.flatMap(row=>species.map(carrier=>({
   material_id,carrier,field_V_per_m:row.field_V_per_m,coefficient_per_m:carrier==='electron'?row.alpha_per_m:row.beta_per_m,
   coefficient_definition:'local',threshold_eV:0,source:row.source,provenance:row.provenance,
   ...(finite(row.temperature_K)?{temperature_K:row.temperature_K}:{})
  })))];
  modelSource='1번의 전계별 국소 계수';
 }
 settings.materialId=material_id;
 if(!modelSource&&section>1)issues.push('같은 조건의 전자·정공 증배 두 전계 이상이나 사용할 계수 표·계수식이 필요합니다.');

 if(section>1){
  // Selection fields generated for the inverse are evaluated at the representative biases below.
  if(known&&tables.Field)tables.Field=tables.Field.filter(row=>row.source!==fieldAssumption||!species.includes(row.sample_id));
  if(terminal)fieldFallback(tables,measurementRows.filter(row=>!known||!species.includes(row.sample_id)));
  if(known&&(modelSource&&data.length||finite(settings.projectEvaluationV)))
   workbookModelConditions(tables,settings,data,modelSource,section,terminal);
  const internal=new Set((tables.Samples??[]).filter(r=>r.injection_type==='internal_pair').map(r=>r.sample_id));
  if([2,5,6].includes(section)&&!settings.sampleId&&internal.size===1)settings.sampleId=[...internal][0];
  if(section===5&&data.length>=2){
   const fields=data.map(r=>r.field_V_per_m);
   settings.fieldMin??=Math.min(...fields);
   settings.fieldMax??=Math.max(...fields);
  }
  if(section!==5){
   const selected=new Set((tables.Samples??[]).filter(r=>settings.sampleId?r.sample_id===settings.sampleId:
    section===2?internal.has(r.sample_id):!species.includes(r.injection_type)).map(r=>r.sample_id));
   if(section===6&&!settings.sampleId)for(const row of tables.Samples??[])selected.add(row.sample_id);
   for(const name of ['Samples','Measurements','Field','DeviceField','Generation'])
    if(tables[name])tables[name]=tables[name].filter(r=>selected.has(r.sample_id));
   if(section===2&&!selected.size)issues.push('내부 광생성 시료를 등록하고 파장·전계·깊이별 생성분포를 지정하세요.');
  }
  if(section===4&&tables.Noise){
   const ids=new Set((tables.Measurements??[]).map(row=>row.measurement_id).filter(Boolean));
   const allIds=new Set(measurementRows.map(row=>row.measurement_id).filter(Boolean));
   if(tables.Noise.some(row=>!allIds.has(row.measurement_id)))issues.push('측정표에 연결되지 않은 잡음 행을 제외했습니다. 측정 ID를 확인하세요.');
   tables.Noise=tables.Noise.filter(row=>ids.has(row.measurement_id));
  }
  if(section!==5&&settings.assumeUniformGeneration===true){
   const internalSamples=new Set((tables.Samples??[]).filter(r=>r.injection_type==='internal_pair').map(r=>r.sample_id));
   const seen=new Set((tables.Generation??[]).map(generationKey)),add=[];
   const conditions=[...(tables.Measurements??[]),...[...(tables.Field??[]),...(tables.DeviceField??[])]
    .map(r=>({...r,wavelength_nm:settings.wavelengthNm}))];
   for(const {sample_id,bias_V,wavelength_nm} of conditions){
    const key=generationKey({sample_id,bias_V,wavelength_nm});
    if(internalSamples.has(sample_id)&&wavelength_nm>0&&!seen.has(key)){
     seen.add(key);add.push({sample_id,bias_V,wavelength_nm,generation_model:'uniform',source:generationAssumption,provenance:'assumed'});
    }
   }
   if(add.length)tables.Generation=[...(tables.Generation??[]),...add];
  }
  if(finite(settings.projectBreakdownV))for(const name of ['Field','DeviceField','Generation'])
   if(tables[name])tables[name]=tables[name].filter(row=>row.bias_V>settings.projectBreakdownV);
 }
 const requested={section,tables,settings,...(section===4&&request.recurrenceReference?{recurrenceReference:request.recurrenceReference}:{})};
 const result=section===1?upstream:runStudy(requested);
 result.input=structuredClone(request);
 result.computedInput=section===1?{section,tables:stage1Tables,settings:inverseSettings}:requested;
 result.tables.InputAudit=inputAudit(section===1?{tables:stage1Tables}:requested,section);
 if(section>1)result.tables.UpstreamGains=upstream.tables.SelectionGains;
 result.tables.LinkedCoefficients=data;
 if(eqeSpectrum.length){
  result.tables.EqeSpectrum=eqeSpectrum;
  result.charts.push({table:'EqeSpectrum',title:'평가 전압의 실측 EQE 스펙트럼',x:'wavelength_nm',ys:['eqe_percent'],group:['sample_id','bias_V']});
 }
 if(section>1&&finite(settings.projectEvaluationV)){
  const sameBias=r=>r.bias_V===settings.projectEvaluationV;
  const models=(result.tables.Gains??result.tables.GainVsBias??[]).filter(r=>sameBias(r)&&
   modelIds.has(r.sample_id)).map(r=>({sample_id:r.sample_id,thickness_nm:r.thickness_nm,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,
    Msim:r.Msim??r.M_device??null,Fsim:r.Fsim??null,basis:'내부 광생성 모델',status:r.status}));
  const measured=(result.tables.Measurements??[]).filter(r=>sameBias(r)&&finite(r.eqe_percent)).map(r=>({
   sample_id:r.sample_id,thickness_nm:r.thickness_nm,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,
   eqe_percent:r.eqe_percent,basis:'실측 EQE',source:r.source,panel:r.panel}));
  if(models.length||measured.length)result.tables.Evaluation=[...models,...measured];
 }
 if([3,4,6].includes(section)){
  const distances=thresholdSensitivity(tables,settings);
  if(distances.length){
   result.tables.ThresholdSensitivity=distances;
   result.charts.push({table:'ThresholdSensitivity',title:'평가 전압의 유효 문턱 거리',x:'threshold_eV',ys:['dead_e_nm','dead_h_nm'],group:['sample_id','bias_V']});
  }
 }
 result.tables.Workflow=[{source:project?.source??null,coefficient_source:modelSource||null,
  reference_V:settings.referenceV??null,assumed_breakdown_V:settings.projectBreakdownV??null,
  evaluation_V:settings.projectEvaluationV??null,assumed_threshold_eV:settings.projectThresholdEv??null,
  assumed_primary:settings.assumeReferencePrimary===true?'기준 순광전류 · 필요 시 실측 사이 선형 보간':null,
  assumed_field:terminal?fieldAssumption:null,assumed_generation:settings.assumeUniformGeneration?generationAssumption:null,
  reason:issues.join(' / ')||null}];
 if(section===4&&!result.tables.NoiseMeasured?.some(r=>finite(r.Fexp)))
  result.tables.Workflow.push({reason:'실측 F에는 같은 측정 ID의 광·암 ASD와 전류·일차 광전류, 평균 대역이 필요합니다.'});
 if(section===3&&!result.tables.Measurements?.some(r=>finite(r.Mexp)||finite(r.eqe_ratio)))
  result.tables.Workflow.push({reason:'재귀 곡선과 같은 소자의 실측 비교에는 내부 광생성 시료의 광·암·일차전류 또는 EQE 기준점이 필요합니다.'});
 if(section===5&&!result.tables.RateVsEnergy?.some(r=>finite(r.rate_s_inv)))
  result.tables.Workflow.push({reason:'운동에너지별 초당 이온화율에는 독립 RateTable 또는 명시적으로 선택한 RateLaw가 필요합니다.'});
 return result;
}
