import {coefficientModel,evaluateRates,fieldProfile,generationProfile} from './study-fields.mjs';
import {conditionKey,groups,measurements,sampleMap} from './study-measurements.mjs';
import {validateTables} from './study.mjs';
import {sectionTables} from './study-input-contract.mjs';

const fieldKey=row=>JSON.stringify([row.sample_id,row.bias_V]);
const condition=row=>conditionKey(row.sample_id,row.bias_V,row.wavelength_nm);
const carriers=['electron','hole'];
const has=Number.isFinite;

export function checkAssistedInputs(section,{tables,settings},draft){
 const errors=[],missing=new Set();
 const check=(label,fn)=>{
  try{return fn();}
  catch(e){errors.push(label+' · '+e.message);return undefined;}
 };
 const visible=Object.fromEntries(sectionTables[section-1].map(table=>[table,(tables[table]??[]).filter(row=>Object.keys(row).length)]));
 const samples=check('시료',()=>sampleMap(visible.Samples));
 const measured=samples?check('측정 표',()=>measurements(visible,settings,samples)):null;
 check('입력 형식',()=>validateTables(visible));
 if(errors.length)return {errors,missing:[]};

 for(const [min,max,label] of [['fieldMin','fieldMax','전계 범위'],['noiseMinHz','noiseMaxHz','주파수 대역'],['fitMinFactor','fitMaxFactor','적합 계수 범위']]){
  if((Object.hasOwn(draft.settings,min)||Object.hasOwn(draft.settings,max))&&has(settings[min])&&has(settings[max])&&settings[min]>=settings[max])
   errors.push(label+' · 상한은 하한보다 커야 합니다.');
 }
 for(const [key,species] of [['sampleId',null],['electronSampleId','electron'],['holeSampleId','hole']]){
  if(!Object.hasOwn(draft.settings,key))continue;
  const sample=samples.get(settings[key]);
  if(!sample||species&&sample.injection_type!==species)errors.push(settings[key]+' · 시료 등록 또는 주입 방식 일치를 확인하세요.');
 }
 const fieldRows=groups(visible.Field??[],fieldKey);
 const generation=groups(visible.Generation??[],condition);
 for(const [key,rows] of groups(visible.DeviceField??[],fieldKey)){
  if(fieldRows.has(key))errors.push(key+' · 같은 시료·전압에 Field와 DeviceField 중 하나만 사용하세요.');
  if(!fieldRows.has(key))fieldRows.set(key,rows);
 }
 for(const rows of fieldRows.values()){
  const [row]=rows,sample=samples.get(row.sample_id),width=sample?.thickness_nm;
  if(!sample){errors.push('전계의 시료 ID가 등록되지 않았습니다 · '+row.sample_id);continue;}
  if(!has(row.bias_V))errors.push(row.sample_id+' · 부호 있는 전압이 필요합니다.');
  const label=row.sample_id+' · '+row.bias_V+' V';
  const profile=rows.some(r=>r.x_nm!=null||r.field_V_per_m!=null||r.field_model==='profile');
  if(rows.some(r=>r.field_V_per_m<0))errors.push(label+' · 전계의 크기는 0 이상이어야 합니다.');
  if(rows.some(r=>r.thickness_nm!=null&&width!=null&&r.thickness_nm!==width))errors.push(label+' · 시료와 전계표의 두께가 다릅니다.');
  if(profile&&rows.some(r=>r.active_layer_voltage_V!=null||r.field_model&&r.field_model!=='profile'))
   errors.push(label+' · 위치별 전계와 균일 전계를 함께 사용할 수 없습니다.');
  else if(!profile&&rows.length!==1)errors.push(label+' · 균일 전계는 전압마다 한 행이 필요합니다.');
  else if(rows.length>1&&new Set(rows.map(r=>r.x_nm)).size!==rows.length)errors.push(label+' · 깊이 좌표가 중복됩니다.');
  else if(width>0&&(profile?rows.length>=2&&rows.every(r=>has(r.x_nm)&&has(r.field_V_per_m)):
   has(row.active_layer_voltage_V)||row.field_model==='terminal_voltage_assumption'))
   check(label+' 전계',()=>fieldProfile(rows,width,row.bias_V));
  else missing.add('시료 두께와 완전한 전계 입력');
 }
 for(const rows of generation.values()){
  const [row]=rows,sample=samples.get(row.sample_id);
  const label=row.sample_id+' · '+row.bias_V+' V · '+row.wavelength_nm+' nm';
  if(!sample||!has(row.bias_V)||!(row.wavelength_nm>0))errors.push(label+' · 생성분포의 시료, 전압, 파장을 확인하세요.');
  const uniform=rows.some(r=>r.generation_model==='uniform');
  if(uniform&&(rows.length!==1||rows.some(r=>r.x_nm!=null||r.relative_free_pair_generation!=null)))
   errors.push(label+' · 균일 생성과 깊이별 생성은 함께 사용할 수 없습니다.');
  else if(rows.some(r=>r.relative_free_pair_generation<0))errors.push(label+' · 생성 가중치는 0 이상이어야 합니다.');
  else if(sample?.injection_type&&sample.injection_type!=='internal_pair')
   errors.push(label+' · 경계 주입 시료에는 깊이별 생성분포를 함께 적용할 수 없습니다.');
  else if(sample?.thickness_nm>0&&(uniform||rows.length>=2&&rows.every(r=>has(r.x_nm)&&has(r.relative_free_pair_generation))))
   check(label+' 생성분포',()=>generationProfile(rows,sample.thickness_nm));
  else missing.add('시료 두께와 깊이별 생성분포의 전체 범위');
 }

 const materials=new Set([
  ...['Ionization','Coefficients','RateLaw','RateTable'].flatMap(table=>(draft.tables[table]??[]).map(row=>row.material_id)),
  ...(Object.hasOwn(draft.settings,'materialId')?[settings.materialId]:[])
 ]);
 const coefficientRows=[...visible.Ionization,...visible.Coefficients];
 const groupedIonization=groups(visible.Ionization,r=>r.material_id),groupedCoefficients=groups(visible.Coefficients,r=>r.material_id);
 const groupedRateLaw=groups(visible.RateLaw??[],r=>r.material_id),groupedRateTable=groups(visible.RateTable??[],r=>r.material_id);
 for(const material of materials){
  const Ionization=groupedIonization.get(material)??[],Coefficients=groupedCoefficients.get(material)??[];
  const RateLaw=groupedRateLaw.get(material)??[],RateTable=groupedRateTable.get(material)??[];
  for(const carrier of carriers){
   if(Ionization.some(r=>r.carrier===carrier)&&Coefficients.some(r=>r.carrier===carrier))
    errors.push(material+' · '+carrier+'에 이온화 계수식과 표가 동시에 있습니다.');
   if(RateLaw.some(r=>r.carrier===carrier)&&RateTable.some(r=>r.carrier===carrier))
    errors.push(material+' · '+carrier+'에 이온화율 식과 표가 동시에 있습니다.');
  }
  const incomplete=Ionization.some(r=>!has(r.A_per_m)||!has(r.Ecrit_V_per_m)||!has(r.exponent)||!r.coefficient_definition)||
   Coefficients.some(r=>!has(r.coefficient_per_m)||!r.coefficient_definition)||
   carriers.some(carrier=>Coefficients.filter(r=>r.carrier===carrier).length===1);
  if(incomplete)missing.add(material+' · 계수식 전체 또는 종별 두 전계 이상의 계수');
  else if(Ionization.length||Coefficients.length)check(material+' 이온화 계수',()=>coefficientModel({Ionization,Coefficients},material));
  if(RateLaw.some(r=>!has(r.W0_s_inv)||!has(r.threshold_eV)||!has(r.exponent)||!has(r.energy_min_eV)||!has(r.energy_max_eV)||!r.energy_reference)||
   RateTable.some(r=>!has(r.rate_s_inv)||!r.energy_reference))missing.add(material+' · 율 값, 운동에너지 기준 및 적용 범위');
  else if(RateLaw.length||RateTable.length)check(material+' 이온화율',()=>evaluateRates({RateLaw,RateTable},material,settings));
 }
 if(section===1){
  if(!settings.electronSampleId||!settings.holeSampleId)missing.add('전자 주입 시료와 정공 주입 시료 선택');
  if(!measured.length||measured.some(row=>row.M_selection===null))missing.add('광·암 전류와 일차 전류 또는 명시한 기준 가정');
  if(!fieldRows.size||measured.some(row=>[settings.electronSampleId,settings.holeSampleId].includes(row.sample_id)&&
   !fieldRows.has(fieldKey(row))))missing.add('전자·정공 주입 시료의 바이어스별 전계');
  if(!settings.localInverse)missing.add('국소 역산에 사용할 동일 균일 전계와 순수 경계 주입 조건 확인');
 }
 if(section>=2&&section<=4){
  const selected=[...samples.values()].filter(r=>!settings.sampleId||r.sample_id===settings.sampleId);
  if(!selected.length||selected.some(r=>!(r.thickness_nm>0)||!r.injection_type))missing.add('시료 두께와 전하 주입 방식');
  if(section===2&&selected.some(r=>r.injection_type&&r.injection_type!=='internal_pair'))missing.add('2번 계산용 내부 전하쌍 시료 선택');
  const conditions=[...measured,...(visible.Generation??[])].filter(r=>!settings.sampleId||r.sample_id===settings.sampleId);
  const conditionFields=new Set(conditions.map(fieldKey));
  for(const [key,[row]] of fieldRows)if(!conditionFields.has(key)&&(!settings.sampleId||row.sample_id===settings.sampleId))
   conditions.push({...row,wavelength_nm:settings.wavelengthNm});
  if(!fieldRows.size||conditions.some(r=>!fieldRows.has(fieldKey(r))))missing.add('전압별 전계 또는 활성층 전압');
  if(conditions.some(r=>samples.get(r.sample_id)?.injection_type==='internal_pair'&&!generation.has(condition(r)))||
   selected.some(r=>r.injection_type==='internal_pair'&&!conditions.some(c=>c.sample_id===r.sample_id)))
   missing.add('내부 광생성의 깊이별 자유 전하쌍 생성량');
  const carrierKeys=new Set(coefficientRows.filter(r=>['enabled','local'].includes(r.coefficient_definition))
   .map(r=>JSON.stringify([r.material_id,r.carrier])));
  if(!selected.length||selected.some(r=>!carriers.every(c=>carrierKeys.has(JSON.stringify([r.material_id??settings.materialId,c])))))
   missing.add('재귀·MC용 전자·정공 국소 또는 문턱 이후 이온화 계수');
 }
 if(section===4){
  const byId=new Map(measured.filter(r=>r.measurement_id).map(r=>[r.measurement_id,r]));
  if(!visible.Noise.length)missing.add('광·암 ASD 원자료');
  if(visible.Noise.some(r=>!(byId.get(r.measurement_id)?.Mexp>=1)))
   missing.add('잡음 측정 ID와 연결된 광·암·일차 전류');
  if(visible.Noise.some(r=>!(r.frequency_Hz>0)||r.light_A_sqrt_Hz<0||r.dark_A_sqrt_Hz<0))
   errors.push('잡음 주파수는 양수, ASD는 0 이상이어야 합니다.');
  if(!has(settings.noiseMinHz)||!has(settings.noiseMaxHz))missing.add('잡음 평균 주파수 하한·상한');
  else for(const rows of groups(visible.Noise,r=>JSON.stringify([r.measurement_id,r.repeat??'1'])).values()){
   if(!rows.some(r=>r.frequency_Hz<=settings.noiseMinHz)||!rows.some(r=>r.frequency_Hz>=settings.noiseMaxHz)||
    rows.some(r=>!has(r.light_A_sqrt_Hz)||!has(r.dark_A_sqrt_Hz)))
    missing.add('평균 대역 전체를 덮는 반복별 광·암 ASD');
  }
 }
 if(section===5){
  const identifiers=new Set([...coefficientRows,...visible.RateLaw,...visible.RateTable].map(row=>row.material_id));
  if(!identifiers.size)missing.add('이온화 계수 또는 운동에너지별 이온화율의 식·표');
  else if(!identifiers.has(settings.materialId))missing.add('계산할 재료 ID 선택 · '+[...identifiers].slice(0,5).join(', '));
 }
 if(section===6){
  const picked=[...samples.values()].filter(v=>!settings.sampleId||settings.sampleId===v.sample_id);
  if(!picked.length||picked.some(s=>!(s.thickness_nm>0)))missing.add('시료별 정확한 활성층 두께');
  if(!fieldRows.size||measured.some(row=>!fieldRows.has(fieldKey(row))))missing.add('바이어스별 전계 또는 활성층 전압');
  const carriersNeeded=settings.part2Mode==='first'&&carriers.includes(settings.firstCarrier)?[settings.firstCarrier]:carriers;
  if(!picked.length||picked.some(s=>!carriersNeeded.every(carrier=>coefficientRows.some(row=>
   row.material_id===(s.material_id??settings.materialId)&&row.carrier===carrier&&row.coefficient_definition==='enabled'&&has(row.threshold_eV)))))
   missing.add('선택한 전하의 문턱 이후 계수와 이온화 문턱 에너지');
  if(settings.part2Mode!=='first'){
   if(!picked.length||picked.some(s=>!s.injection_type))missing.add('전압별 증배를 계산할 주입 방식');
   if(picked.some(s=>s.injection_type==='internal_pair'&&![...generation.values()].some(rows=>rows[0].sample_id===s.sample_id)))
    missing.add('내부 광생성의 깊이별 자유 전하쌍 생성량');
  }
 }
 return {errors:[...new Set(errors)],missing:[...missing].slice(0,20)};
}
