import {fieldLabel,formatValue,generalLabel} from './study-display.mjs';
import {fieldHelp,formulaHelp,hasScientificValue,helpButton,helpTarget,isPowerOfTen,scientificValueHelp,tableHelp} from './study-help.mjs';

const finite=Number.isFinite;
const node=(tag,...children)=>({tag,children});
const mi=v=>node('mi',v);
const mo=v=>node('mo',v);
const mn=v=>node('mn',String(v));
const sub=(base,index)=>node('msub',mi(base),typeof index==='number'?mn(index):mi(index));
const pow=(base,exponent)=>node('msup',base,exponent);
const group=(...parts)=>node('mrow',...parts);
const frac=(a,b)=>node('mfrac',a,b);
const num=value=>{
 const text=formatValue(value);
 if(!text.includes('e'))return mn(text);
 const [base,exponent]=text.split('e');
 return group(mn(base),mo('×'),pow(mn(10),mn(Number(exponent))));
};
const assign=(left,right)=>group(left,mo('='),right);
const result=(expression,value)=>assign(expression,num(value));
const paren=(...args)=>group(mo('('),...args,mo(')'));
const minus=(a,b)=>group(a,mo('−'),b);
const mul=(...args)=>group(...args.flatMap((arg,i)=>i?[mo('×'),arg]:[arg]));
const add=(...args)=>group(...args.flatMap((arg,i)=>i?[mo('+'),arg]:[arg]));
const abs=a=>group(mo('|'),a,mo('|'));
const ratio=(a,b)=>frac(num(a),num(b));
const integral=(...args)=>group(mo('∫'),...args,mi('dx'));
const step=(title,note,equation,substitution,value,unit)=>({title,note,equation,substitution,value,unit});
const all=(...values)=>values.every(finite);
const condition=(a,b)=>['sample_id','bias_V','wavelength_nm'].every(k=>(a[k]??null)===(b[k]??null));
const tagNumber=(value,unit)=>finite(value)?formatValue(value)+' '+unit:null;
const carrierLabel=row=>row.carrier?generalLabel(row.carrier):null;
const isReference=(name,row)=>row.provenance==='figure_digitized'&&
 (name==='GaNFig12'||name==='FirstIonization'||(name==='RateVsEnergy'&&row.series?.endsWith(' · 원문 평균선')));

export function rowLabel(name,r){
 const id=[r.sample_id??(r.material_id?generalLabel(r.material_id):null),r.hole_sample_id,carrierLabel(r),
  tagNumber(r.bias_V,'V'),tagNumber(r.wavelength_nm,'nm'), tagNumber(r.temperature_K,'K'),
  tagNumber(r.optical_power_W,'W'),tagNumber(r.energy_eV,'eV'),tagNumber(r.field_V_per_m,'V/m'),
  tagNumber(r.x_nm,'nm'),name==='FitRecurrence'?r.step+'회':null,r.sample_id&&r.measurement_id?r.measurement_id:null,
  name==='NoiseVsGain'?r.series:null,tagNumber(r.frequency_Hz,'Hz'),name==='NoiseBandAverages'?r.repeat+'회차':null];
 if(['NoiseVsGain','NoisePaperComparison'].includes(name)&&finite(r.M))id.push('M '+formatValue(r.M));
 if(isReference(name,r))id.push('참조값',r.carrier?null:generalLabel(r.series??''));
 return id.filter(Boolean).join(' · ')||'조건 미지정';
}

function currentSteps(r){
 const density=r.measurement_unit==='A/cm²',unit=density?'A/cm²':'A';
 const symbol=density?'J':'I';
 const light=density?r.light_J_A_cm2:r.light_A,dark=density?r.dark_J_used_A_cm2:r.dark_A;
 const net=density?r.net_J_A_cm2:r.Iph_A,primary=density?r.primary_J_A_cm2:r.primary_A;
 const steps=[];
 if(all(light,dark,net))steps.push(step('암전류 빼기',
  r.dark_source?.startsWith('assumed')?'입력한 광/암 배수로 암전류를 구해 광조사 전류에서 뺐습니다.':'같은 조건의 광조사 전류에서 암전류를 뺐습니다.',
  assign(sub(symbol,'ph'),minus(sub(symbol,'light'),sub(symbol,'dark'))),result(minus(num(light),num(dark)),net),net,unit));
 if(all(net,primary,r.Mexp))steps.push(step('일차 전류로 나누기','증배 전의 일차 전류를 기준으로 순광전류의 절댓값 비를 구합니다.',
  assign(sub('M','exp'),abs(frac(sub(symbol,'ph'),sub(symbol,'0')))),result(abs(ratio(net,primary)),r.Mexp),r.Mexp));
 else if(all(net,r.reference_net_current,r.M_selection))steps.push(step('기준 바이어스와 비교하기',
  '기준 순광전류를 일차 전류로 쓰도록 선택했습니다. 기준 바이어스는 '+tagNumber(r.reference_V,'V')+'입니다.',
  assign(sub('M','sel'),abs(frac(sub(symbol,'ph'),sub(symbol,'ref')))),result(abs(ratio(net,r.reference_net_current)),r.M_selection),r.M_selection));
 if(all(r.eqe_percent,r.reference_eqe_percent,r.eqe_ratio))steps.push(step('기준 EQE로 나누기',
  '같은 시료와 파장의 '+tagNumber(r.reference_V,'V')+' EQE를 사용했습니다. 온도와 광파워가 입력되면 같은 조건끼리 비교합니다. 이 비를 증배로 해석하려면 일차 응답이 일정해야 합니다.',
  assign(sub('R','EQE'),frac(sub('EQE','V'),sub('EQE','ref'))),result(ratio(r.eqe_percent,r.reference_eqe_percent),r.eqe_ratio),r.eqe_ratio));
 return steps;
}

function inverseSteps(resultSet,r){
 if(!all(r.alpha_per_m,r.beta_per_m,r.inverse_delta_per_m))return [];
 const W=r.thickness_nm*1e-9,calc=r.inverse_delta_per_m,Me=sub('M','e'),Mh=sub('M','h');
 const steps=[];
 for(const [sample_id,carrier] of [[r.sample_id,'전자'],[r.hole_sample_id,'정공']]){
  const measured=resultSet.tables.SelectionGains?.find(p=>condition({...r,sample_id},p)&&
   ['temperature_K','optical_power_W'].every(key=>(r[key]??null)===(p[key]??null)));
  if(measured)steps.push(...currentSteps(measured).filter(s=>s.title!=='기준 EQE로 나누기').map(s=>({...s,title:carrier+' 주입 · '+s.title})));
 }
 steps.push(step('같은 전계에서 두 증배 비교하기',
  '전자와 정공이 각각 경계에서 주입됩니다. 두 시료의 같은 두께와 균일 전계를 사용했습니다.',
  assign(mi('Δ'),frac(group(mi('ln'),paren(frac(Me,Mh))),mi('W'))),
  result(frac(group(mi('ln'),paren(ratio(r.Me,r.Mh))),num(W)),calc),calc,'m⁻¹'));
 for(const [symbol,M,observed,value] of [['α',Me,r.Me,r.alpha_per_m],['β',Mh,r.Mh,r.beta_per_m]]){
  const equal=r.Me===r.Mh;
  const formula=equal?frac(minus(M,mn(1)),mul(M,mi('W'))):mul(mi('Δ'),frac(minus(M,mn(1)),minus(Me,Mh)));
  const numbers=equal?frac(minus(num(observed),mn(1)),mul(num(observed),num(W))):
   mul(num(calc),ratio(observed-1,r.Me-r.Mh));
  steps.push(step(symbol+' 계산하기',equal?'두 증배가 같으므로 식의 연속 극한을 사용했습니다.':'이 전하의 증배와 두 증배의 차이로 거리당 계수를 구합니다.',
   assign(mi(symbol),formula),result(numbers,value),value,'m⁻¹'));
 }
 if(finite(r.k))steps.push(step('계수비 구하기','정공 계수를 전자 계수로 나눕니다.',
  assign(mi('k'),frac(mi('β'),mi('α'))),result(ratio(r.beta_per_m,r.alpha_per_m),r.k),r.k));
 return steps;
}

function gainSteps(resultSet,r){
 const steps=[];
 if(!finite(r.Msim))return steps;
 if(all(r.field_V_per_m,r.field_drop_V,r.thickness_nm)&&r.field_model!=='profile')steps.push(step('전압을 전계로 바꾸기',
  r.field_model==='terminal_voltage_assumption'?'단자 전압 전체가 활성층에 걸린다고 가정했습니다.':'입력한 활성층 전압을 두께로 나눴습니다.',
  assign(mi('E'),frac(abs(sub('V','active')),mi('W'))),
  result(ratio(Math.abs(r.field_drop_V),r.thickness_nm*1e-9),r.field_V_per_m),r.field_V_per_m,'V/m'));
 if(finite(r.field_V_per_m))steps.push(...rateSteps(resultSet,'Gains',r));
 if(all(r.alpha_per_m,r.beta_per_m,r.k)&&r.alpha_per_m>0)steps.push(step('정공과 전자 이온화 계수의 비',
  '같은 전계에서 구한 거리당 계수 β를 α로 나눕니다.',assign(mi('k'),frac(mi('β'),mi('α'))),
  result(ratio(r.beta_per_m,r.alpha_per_m),r.k),r.k));
 if(finite(r.mc_sum_gain)){
  const sample=(resultSet.tables.GainDistribution??[]).find(row=>condition(row,r));
  const example=sample?' 예를 들어 증배 '+sample.gain+'인 시행이 '+sample.count+'회 있어 합계에 '+sample.gain*sample.count+'를 더했습니다.':'';
  steps.push(step('시행별 증배를 평균 내기','각 시행은 충격이온화 사건 하나당 증배가 1 늘어납니다.'+example,
   assign(mi('M'),frac(group(mo('Σ'),mul(sub('n','m'),mi('m'))),mi('N'))),
   result(ratio(r.mc_sum_gain,r.mc_completed_trials),r.Msim),r.Msim));
 }else{
  const sameProbe=all(r.recurrence_first_step_x_nm,r.first_event_probe_x_nm)&&Math.abs(r.recurrence_first_step_x_nm-r.first_event_probe_x_nm)<1e-8;
  if(sameProbe&&all(r.first_II_e,r.first_exit_e,r.recurrence_first_step_z))steps.push(step('첫 분기의 전자 자손부터 계산하기',
   tagNumber(r.recurrence_first_step_x_nm,'nm')+'에서 시작한 전자가 그대로 탈출하면 전하 1개를 셉니다. 이온화하면 전자 둘과 정공 하나가 다음 분기로 넘어갑니다. 첫 반복에서는 이 셋의 초기 기댓값이 각각 1입니다.',
   assign(pow(mi('z'),paren(mn(1))),group(sub('S','e'),mo('+'),mul(sub('P','II,e'),mn(3)))),
   result(group(num(r.first_exit_e),mo('+'),mul(num(r.first_II_e),mn(3))),r.recurrence_first_step_z),r.recurrence_first_step_z));
  const depths=(resultSet.tables.Spatial??[]).filter(p=>condition(p,r));
  const p=r.injection_kind==='electron'?depths[0]:r.injection_kind==='hole'?depths.at(-1):depths[Math.floor(depths.length/2)];
  if(p&&all(p.z,p.y,p.Mpair)&&r.injection_kind==='generation')steps.push(step('한 깊이에서 전하쌍 증배 구하기',
   tagNumber(p.x_nm,'nm')+'에서 재귀로 얻은 전자·정공 자손 기댓값을 사용했습니다. 두 종류의 기여를 전하쌍 하나 기준으로 환산합니다.',
   assign(sub('M','pair'),frac(group(mi('z'),mo('+'),mi('y')),mn(2))),
   result(frac(group(num(p.z),mo('+'),num(p.y)),mn(2)),p.Mpair),p.Mpair));
  if(all(r.generation_weighted_gain_integral,r.generation_weight_integral))steps.push(step('깊이별 증배를 생성량으로 가중하기',
   '전하쌍이 더 많이 생성되는 깊이는 전체 증배에 더 크게 기여합니다. 수식에 실제 격자에서 적분한 두 값을 넣었습니다.',
   assign(sub('M','sim'),frac(integral(mi('G'),sub('M','pair')),integral(mi('G')))),
   result(ratio(r.generation_weighted_gain_integral,r.generation_weight_integral),r.Msim),r.Msim));
  if(p&&['electron','hole'].includes(r.injection_kind)){
   const electron=r.injection_kind==='electron',val=electron?p.z:p.y;
   if(finite(val))steps.push(step('경계에서 주입한 전하의 증배 구하기','주입 경계 깊이는 '+tagNumber(p.x_nm,'nm')+'입니다. 재귀로 구한 자손 기댓값을 수집 전하 기준으로 환산합니다.',
    assign(sub('M','sim'),frac(group(mi(electron?'z':'y'),mo('+'),mn(1)),mn(2))),
    result(frac(group(num(val),mo('+'),mn(1)),mn(2)),r.Msim),r.Msim));
  }
  if(p&&all(r.second_moment,p.second_moment_electron,p.second_moment_hole)){
   const e=r.injection_kind==='electron',h=r.injection_kind==='hole';
   const square=(qe,qh,z,y)=>frac(e?add(qe,mul(mn(2),z),mn(1)):h?add(qh,mul(mn(2),y),mn(1)):
    add(qe,qh,mul(mn(2),z,y)),mn(4));
   const local=e||h?r.second_moment:p.second_moment_pair;
   if(all(local,p.z,p.y))steps.push(step('자손 수의 제곱평균 구하기',
    tagNumber(p.x_nm,'nm')+'에서 같은 첫 충돌 확률을 재사용해 전자와 정공 자손 수의 제곱평균 qₑ, qₕ를 구합니다. '+
    (e||h?'경계 주입이므로 반대편 종의 기여는 초기 1개입니다.':'내부 생성이면 두 종의 곱 항도 더해 전하쌍 하나로 환산합니다.'),
    assign(sub('Q',e?'e':h?'h':'pair'),square(sub('q','e'),sub('q','h'),mi('z'),mi('y'))),
    result(square(num(p.second_moment_electron),num(p.second_moment_hole),num(p.z),num(p.y)),local),local));
  }
 }
 if(all(r.generation_weighted_second_integral,r.generation_weight_integral,r.second_moment))steps.push(step('깊이별 제곱평균을 생성량으로 가중하기',
  '같은 깊이의 자유쌍 생성량을 가중치로 사용합니다. 각 깊이의 F를 평균하면 이 값과 달라집니다.',
  assign(sub('Q','sim'),frac(integral(mi('G'),sub('Q','pair')),integral(mi('G')))),
  result(ratio(r.generation_weighted_second_integral,r.generation_weight_integral),r.second_moment),r.second_moment));
 if(all(r.Fsim,r.second_moment))steps.push(step('증배의 흔들림을 초과잡음으로 바꾸기',
  '증배의 제곱평균을 평균 증배의 제곱으로 나눕니다. '+[r.M_origin,r.M_origin_reason].filter(Boolean).join(' · '),
  assign(mi('F'),frac(group(mo('⟨'),pow(mi('m'),mn(2)),mo('⟩')),pow(mi('M'),mn(2)))),
  result(frac(num(r.second_moment),pow(num(r.Msim),mn(2))),r.Fsim),r.Fsim));
 if(all(r.Mexp,r.difference))steps.push(step('모델과 측정의 차이 확인하기',
  '비교 조건이 맞는 행에서 모델 증배에서 실측 증배를 뺐습니다.',
  assign(sub('ΔM','model−exp'),minus(sub('M','sim'),sub('M','exp'))),result(minus(num(r.Msim),num(r.Mexp)),r.difference),r.difference));
 return steps;
}

function noiseSteps(resultSet,r){
 const steps=[],p=resultSet.tables.NoisePSD?.find(p=>p.measurement_id===r.measurement_id&&p.used&&all(p.light_A_sqrt_Hz,p.dark_A_sqrt_Hz,p.delta_A2_Hz));
 const current=resultSet.tables.Measurements?.find(p=>p.measurement_id&&p.measurement_id===r.measurement_id);
 if(current)steps.push(...currentSteps(current).filter(item=>item.title!=='기준 EQE로 나누기'));
 if(p)steps.push(step('한 주파수에서 광−암 잡음 빼기',
  tagNumber(p.frequency_Hz,'Hz')+'의 진폭밀도 ASD를 각각 제곱해 전력밀도 PSD를 얻었습니다.',
  assign(group(mi('Δ'),mi('S')),minus(pow(sub('ASD','light'),mn(2)),pow(sub('ASD','dark'),mn(2)))),
  result(minus(pow(num(p.light_A_sqrt_Hz),mn(2)),pow(num(p.dark_A_sqrt_Hz),mn(2))),p.delta_A2_Hz),p.delta_A2_Hz,'A²/Hz'));
 const band=resultSet.tables.NoiseBandAverages?.find(b=>b.measurement_id===r.measurement_id);
 if(band)steps.push(...noiseBandSteps(band));
 if(finite(r.mean_delta_A2_Hz))steps.push(step('선택한 주파수 대역에서 평균 내기',
  [tagNumber(r.band_min_Hz,'Hz'),tagNumber(r.band_max_Hz,'Hz')].join(' → ')+'에서 사다리꼴 적분으로 평균을 구했습니다. 사용한 반복은 '+r.n_repeats+'개입니다.',
  assign(sub('ΔS','avg'),frac(group(mo('Σ'),sub('ΔS','avg,r')),sub('N','r'))),
  result(ratio(r.mean_delta_A2_Hz*r.n_repeats,r.n_repeats),r.mean_delta_A2_Hz),r.mean_delta_A2_Hz,'A²/Hz'));
 if(finite(r.Fexp))steps.push(step('샷 잡음으로 나누기','순광전류 '+tagNumber(r.Iph_A,'A')+'와 실측 증배 '+formatValue(r.Mexp)+'로 계산한 샷 잡음이 분모입니다.',
  assign(sub('F','exp'),frac(sub('ΔS','avg'),mul(mn(2),mi('q'),abs(sub('I','ph')),sub('M','exp')))),
  result(ratio(r.mean_delta_A2_Hz,r.shot_noise_denominator_A2_Hz),r.Fexp),r.Fexp));
 return steps;
}

function noiseBandSteps(r){
 const {noise_left_frequency_Hz:x0,noise_right_frequency_Hz:x1,noise_left_delta_A2_Hz:y0,noise_right_delta_A2_Hz:y1}=r;
 const area=(a,b,c,d)=>mul(paren(minus(b,a)),frac(add(c,d),mn(2)));
 return [step('첫 주파수 구간의 사다리꼴 적분',
  '반복 '+r.repeat+'의 첫 구간입니다. 대역 끝이 실측 주파수 사이에 있으면 인접 PSD 차를 선형 보간합니다.',
  assign(sub('A','i'),area(sub('f','i'),sub('f','i+1'),sub('ΔS','i'),sub('ΔS','i+1'))),
  result(area(num(x0),num(x1),num(y0),num(y1)),(x1-x0)*(y0+y1)/2),(x1-x0)*(y0+y1)/2,'A²'),
 step('한 반복의 대역 평균',r.noise_band_steps+'개 사다리꼴의 면적 합을 주파수 대역폭으로 나눕니다.',
  assign(sub('ΔS','avg,r'),frac(group(mo('Σ'),sub('A','i')),minus(sub('f','high'),sub('f','low')))),
  result(ratio(r.noise_band_integral_A2,r.band_max_Hz-r.band_min_Hz),r.mean_delta_A2_Hz),r.mean_delta_A2_Hz,'A²/Hz')];
}

function profileSubstitution(resultSet,r,kind){
 const input=(resultSet.computedInput??resultSet.input).tables;
 const isField=kind==='field',valueKey=isField?'field_V_per_m':'relative_free_pair_generation';
 const rows=(isField?[...(input.Field??[]),...(input.DeviceField??[])]:input.Generation??[])
  .filter(row=>isField?row.sample_id===r.sample_id&&row.bias_V===r.bias_V:condition(row,r));
 if(!rows.length)return {};
 const value=r[valueKey],variable=mi(isField?'E':'G');
 if(rows.length===1&&rows[0].x_nm==null){
  if(!isField)return {equation:assign(variable,mn(1)),substitution:result(mn(1),value)};
  const {field_model,active_layer_voltage_V}=rows[0],voltage=field_model==='terminal_voltage_assumption'?r.bias_V:active_layer_voltage_V;
  if(all(voltage,r.thickness_nm))return {equation:assign(variable,frac(abs(sub('V','active')),mi('W'))),
   substitution:result(ratio(Math.abs(voltage),r.thickness_nm*1e-9),value)};
 }
 const points=rows.filter(row=>all(row.x_nm,row[valueKey])).sort((a,b)=>a.x_nm-b.x_nm);
 const exact=points.find(row=>Math.abs(row.x_nm-r.x_nm)<1e-9);
 if(exact)return {equation:assign(variable,sub(isField?'E':'G','입력')),substitution:result(num(exact[valueKey]),value)};
 const lo=points.findLast(row=>row.x_nm<=r.x_nm),hi=points.find(row=>row.x_nm>=r.x_nm);
 if(!lo||!hi)return {};
 const linear=(u,v,t)=>add(u,mul(paren(minus(v,u)),t));
 return {equation:assign(variable,linear(sub(isField?'E':'G','0'),sub(isField?'E':'G','1'),frac(minus(mi('x'),sub('x','0')),minus(sub('x','1'),sub('x','0'))))),
  substitution:result(linear(num(lo[valueKey]),num(hi[valueKey]),ratio(r.x_nm-lo.x_nm,hi.x_nm-lo.x_nm)),value)};
}

function rateSteps(resultSet,name,r){
 if(isReference(name,r))return [];
 if(finite(r.rate_s_inv)){
  if(!all(r.W0_s_inv,r.energy_eV,r.threshold_eV,r.exponent))return [step('이온화율 입력값 읽기',
   '에너지별 입력값을 사용합니다. 입력점 사이 양수 구간은 로그 보간하고 0이 포함된 구간은 선형 보간합니다.',
   null,null,r.rate_s_inv,'s⁻¹')];
  const above=(energy,threshold)=>group(mi('max'),paren(minus(energy,threshold),mo(','),mn(0)));
  return [step('문턱을 넘는 에너지로 이온화율 구하기','에너지를 eV 단위 숫자로 넣습니다. 문턱 이하는 초당 이온화율이 0입니다.',
   assign(sub('W','II'),mul(sub('W','0'),pow(above(mi('ε'),sub('E','th')),mi('p')))),
   result(mul(num(r.W0_s_inv),pow(above(num(r.energy_eV),num(r.threshold_eV)),num(r.exponent))),r.rate_s_inv),r.rate_s_inv,'s⁻¹')];
 }
 const input=resultSet.computedInput??resultSet.input;
 const material=r.material_id??input.tables.Samples?.find(s=>s.sample_id===r.sample_id)?.material_id??input.settings?.materialId;
 const E=r.field_V_per_m;
 if(!finite(E))return [];
 const out=[];
 for(const [carrier,symbol,value] of [['electron','α',r.alpha_per_m],['hole','β',r.beta_per_m]]){
  const a=name==='GaNFig12'&&r.carrier===carrier?r.coefficient_per_m:value;
  if(!finite(a))continue;
  const law=input.tables.Ionization?.find(l=>l.material_id===material&&l.carrier===carrier);
  if(law&&E>0){
   const expression=(A,crit,E,m)=>group(A,mo('×'),mi('exp'),paren(mo('−'),pow(paren(frac(crit,E)),m)));
   const source=law.provenance==='assumed'?'가정 입력':formatValue(law.provenance??'입력');
   out.push(step(generalLabel(carrier)+' 계수에 전계 대입하기','입력 구분 '+source+' · '+formatValue(law.coefficient_definition)+
    ' 계수. A, 특성 전계, 지수를 대입해 거리당 이온화 계수를 계산합니다.',
    assign(mi(symbol),expression(mi('A'),sub('E','crit'),mi('E'),mi('m'))),
    result(expression(num(law.A_per_m),num(law.Ecrit_V_per_m),num(E),num(law.exponent)),a),a,'m⁻¹'));
  }else {
   const points=(input.tables.Coefficients??[]).filter(p=>p.material_id===material&&p.carrier===carrier).sort((a,b)=>a.field_V_per_m-b.field_V_per_m);
   const lower=points.findLast(p=>p.field_V_per_m<=E),upper=points.find(p=>p.field_V_per_m>=E);
   if(lower&&upper){
    const source=[...new Set([lower,upper].map(p=>[formatValue(p.provenance??'입력'),p.source].filter(Boolean).join(' · ')))].join(' / ');
    if(lower===upper)out.push(step(generalLabel(carrier)+' 계수 표의 값 읽기',source,
     assign(mi(symbol),sub(mi('a'),'표')),result(num(lower.coefficient_per_m),a),a,'m⁻¹'));
    else {
     const linear=(y0,y1,x0,x1,x)=>group(y0,mo('+'),mul(paren(minus(y1,y0)),frac(minus(x,x0),minus(x1,x0))));
     out.push(step(generalLabel(carrier)+' 계수 표를 선형 보간하기',source,
      assign(mi(symbol),linear(sub('a','0'),sub('a','1'),sub('E','0'),sub('E','1'),mi('E'))),
      result(linear(num(lower.coefficient_per_m),num(upper.coefficient_per_m),num(lower.field_V_per_m),
       num(upper.field_V_per_m),num(E)),a),a,'m⁻¹'));
    }
   }else out.push(step(generalLabel(carrier)+' 계수 읽기','입력 계수에 해당 전계를 대입합니다.',null,null,a,'m⁻¹'));
  }
 }
 if(finite(r.coefficient_per_cm))out.push(step('거리 단위 바꾸기','1 m는 100 cm이므로 미터당 계수를 100으로 나눴습니다.',
  assign(sub('a','cm⁻¹'),frac(sub('a','m⁻¹'),mn(100))),result(ratio(r.coefficient_per_m,100),r.coefficient_per_cm),r.coefficient_per_cm,'cm⁻¹'));
 return out;
}

function graphSteps(resultSet,name,r,series){
 if(name==='EqeSpectrum'&&finite(r.eqe_percent))return [step('Excel에서 실측 EQE 읽기',
  r.wavelength_nm+' nm · '+r.bias_V+' V · '+r.source,null,null,r.eqe_percent,'%')];
 if(name==='ThresholdSensitivity')return [['전자','e',r.dead_e_nm],['정공','h',r.dead_h_nm]].filter(([, ,d])=>finite(d))
  .map(([carrier,suffix,d])=>step(carrier+' 경계에서 유효 문턱 거리까지',
   [r.source,r.field_source,'가정이므로 밴드 간 충격이온화의 측정 문턱과 구분합니다.'].filter(Boolean).join(' · '),
   r.field_uniform?assign(sub('d',suffix+',nm'),mul(frac(sub('E','th'),mi('E')),pow(mn(10),mn(9)))):
    assign(sub('E','th'),group(mo('∫'),mi('E'),mi('ds'))),
   r.field_uniform&&r.field_mean_V_per_m>0?result(mul(ratio(r.threshold_eV,r.field_mean_V_per_m),pow(mn(10),mn(9))),d):null,d,'nm'));
 if(name==='NoiseVsGain'&&r.provenance==='literature_equation'&&all(r.M,r.F,r.k)){
  const law=(m,k)=>group(mul(k,m),mo('+'),mul(paren(minus(mn(1),k)),paren(minus(mn(2),frac(mn(1),m)))));
  return [step('순수 전자 주입 국소 참조선',r.source,
   assign(mi('F'),law(mi('M'),mi('k'))),result(law(num(r.M),num(r.k)),r.F),r.F)];
 }
 if(name==='NoiseVsGain'&&r.provenance==='figure_digitized')return [step('원문 Fig. 7의 좌표를 읽기',
  (r.curve_kind==='paper_measured'?'논문의 실측 마커 중심입니다.':'논문의 검은 RPL 모델 선에서 판독한 점입니다.')+' '+r.source,
  assign(mi('M'),add(mn(1),mul(frac(minus(mi('x'),mn(84)),mn(474)),mn(14)))),
  result(add(mn(1),mul(ratio(r.paper_x_px-84,474),mn(14))),r.M),r.M),
 step('세로 좌표를 초과잡음 F로 환산하기','그림의 세로 픽셀 좌표는 아래로 증가합니다.',
  assign(mi('F'),add(mn(1),mul(frac(minus(mn(485),mi('y')),mn(473)),mn(5)))),
  result(add(mn(1),mul(ratio(485-r.paper_y_px,473),mn(5))),r.F),r.F)];
 if(name==='NoisePaperComparison'){
  if(!all(r.reference_F,r.reference_lower_M,r.reference_upper_M,r.F_residual))return [];
  const fLo=sub('F',1),fHi=sub('F',2),mLo=sub('M',1),mHi=sub('M',2);
  const interpolation=(a,b,c,d,m)=>add(a,mul(paren(minus(b,a)),frac(minus(m,c),minus(d,c))));
  return [step('같은 평균 증배에서 원문 RPL선 읽기','원문 검은 선을 판독한 인접 두 점 사이에서 F를 보간합니다.',
   assign(sub('F','ref'),r.reference_lower_M===r.reference_upper_M?fLo:interpolation(fLo,fHi,mLo,mHi,mi('M'))),
   result(r.reference_lower_M===r.reference_upper_M?num(r.reference_lower_F):
    interpolation(num(r.reference_lower_F),num(r.reference_upper_F),num(r.reference_lower_M),num(r.reference_upper_M),num(r.M)),r.reference_F),r.reference_F),
  step('같은 M에서 계산 F와 원문 F 비교하기',r.status+' · 그림 판독 허용폭 ±'+formatValue(r.reference_reading_tolerance),
   assign(mi('ΔF'),minus(sub('F','sim'),sub('F','ref'))),result(minus(num(r.F),num(r.reference_F)),r.F_residual),r.F_residual)];
 }
 if(name==='NoiseBandAverages')return noiseBandSteps(r);
 if(name==='NoiseKComparison'){
  const steps=noiseSteps(resultSet,r);
  if(all(r.Mexp,r.Fexp,r.local_zero_k_F,r.k_noise))steps.push(step('국소 전자 주입식의 유효 k',
   '이 값은 실측 F를 순수 전자 주입 국소 잡음식에 대입한 비교 지표입니다.',
   assign(sub('k','noise'),frac(minus(sub('F','exp'),sub('F','k=0')),minus(sub('M','exp'),sub('F','k=0')))),
   result(frac(minus(num(r.Fexp),num(r.local_zero_k_F)),minus(num(r.Mexp),num(r.local_zero_k_F))),r.k_noise),r.k_noise));
  const gain=finite(r.k_coefficients)?resultSet.tables.Gains?.find(row=>condition(row,r)&&all(row.alpha_per_m,row.beta_per_m)):null;
  if(gain?.alpha_per_m>0)steps.push(step('같은 조건의 국소 계수비',
   '같은 소자 조건에서 계산한 정공 계수 β를 전자 계수 α로 나눕니다.',
   assign(mi('k'),frac(mi('β'),mi('α'))),result(ratio(gain.beta_per_m,gain.alpha_per_m),r.k_coefficients),r.k_coefficients));
  if(finite(r.k_difference))steps.push(step('두 계수비의 차이',
   '같은 조건에 연결된 거리당 국소 계수의 β/α와 비교합니다.',
   assign(sub('Δ','k'),minus(sub('k','noise'),frac(mi('β'),mi('α')))),
   result(minus(num(r.k_noise),num(r.k_coefficients)),r.k_difference),r.k_difference));
  return steps;
 }
 if(name==='GainDistribution'&&all(r.probability,r.count,r.gain)){
  const total=(resultSet.tables.GainDistribution??[]).filter(row=>condition(row,r)).reduce((sum,row)=>sum+row.count,0);
  if(total)return [step('시행 수로 증배 확률 구하기','이 전압에서 증배 '+formatValue(r.gain)+'인 시행 수를 저장된 전체 시행 수로 나눕니다.',
   assign(sub('P','m'),frac(sub('N','m'),mi('N'))),result(ratio(r.count,total),r.probability),r.probability)];
 }
 if(name==='FirstIonization'){
  if(isReference(name,r))return [];
  const steps=[];
  if(all(r.threshold_eV,r.field_V_per_m,r.dead_space_nm)&&r.field_V_per_m>0)
   steps.push(step('문턱에 도달할 거리',
    '입력한 균일 전계에서 캐리어가 문턱 에너지를 얻는 거리입니다.',
    assign(mi('d'),frac(sub('E','th'),mi('E'))),
    result(ratio(r.threshold_eV,r.field_V_per_m),r.dead_space_nm*1e-9),r.dead_space_nm*1e-9,'m'));
  if(all(r.pdf_per_m,r.enabled_per_m,r.survival)){
   const enabled=r.dead_space_nm!=null&&r.distance_nm>=r.dead_space_nm&&
    !(r.distance_nm===r.dead_space_nm&&r.pdf_per_m===0&&r.enabled_per_m>0);
   steps.push(step('첫 이온화 확률밀도',
    enabled?'해당 위치까지 이온화 없이 남았을 확률에 그 위치의 거리당 계수를 곱합니다.':'문턱 전의 첫 이온화 확률밀도는 0입니다.',
    assign(mi('h'),enabled?mul(mi('a'),mi('S')):mn(0)),
    enabled?result(mul(num(r.enabled_per_m),num(r.survival)),r.pdf_per_m):null,r.pdf_per_m,'m⁻¹'));
  }
  if(all(r.cdf,r.survival))steps.push(step('이동 거리까지의 누적확률',
   '여기까지 이온화 없이 남아 있는 확률을 1에서 뺍니다.',
   assign(mi('CDF'),minus(mn(1),mi('S'))),result(minus(mn(1),num(r.survival)),r.cdf),r.cdf));
  if(all(r.event_probability,r.exit_survival,r.probability_sum))steps.push(step('전극까지 확률 보존 확인',
   '전극까지 이온화하는 전체 확률과 이온화 없이 탈출하는 확률을 더합니다.',
   assign(mn(1),group(sub('P','II'),mo('+'),sub('S','exit'))),
   result(group(num(r.event_probability),mo('+'),num(r.exit_survival)),r.probability_sum),r.probability_sum));
  return steps;
 }
 if(name==='NoisePSD'){
  const psd=[['light','광',r.light_A_sqrt_Hz,r.Slight_A2_Hz,'Slight_A2_Hz'],['dark','암',r.dark_A_sqrt_Hz,r.Sdark_A2_Hz,'Sdark_A2_Hz']];
  const steps=psd.filter(([, ,asd,power,key])=>all(asd,power)&&(!series||series==='delta_A2_Hz'||series===key)).map(([kind,label,asd,power])=>
   step(label+' ASD를 제곱해 PSD 구하기',tagNumber(r.frequency_Hz,'Hz')+' · 반복 '+(r.repeat??'1'),
    assign(sub('S',kind),pow(sub('ASD',kind),mn(2))),result(pow(num(asd),mn(2)),power),power,'A²/Hz'));
  if((!series||series==='delta_A2_Hz')&&all(r.Slight_A2_Hz,r.Sdark_A2_Hz,r.delta_A2_Hz)){
   const difference=step('광 PSD에서 암 PSD 빼기',
   '같은 주파수와 반복에서 두 전력밀도의 차이를 구합니다.',assign(mi('ΔS'),minus(sub('S','light'),sub('S','dark'))),
   result(minus(num(r.Slight_A2_Hz),num(r.Sdark_A2_Hz)),r.delta_A2_Hz),r.delta_A2_Hz,'A²/Hz');
   if(series)steps.push(difference);else steps.unshift(difference);
  }
  return steps;
 }
 if(name==='FirstEvent'&&all(r.cdf,r.survival))return [step(
  '첫 이온화 누적확률 구하기','선택한 이동 거리까지 이온화 없이 남아 있을 확률을 1에서 빼고, 경계 탈출확률은 별도로 남깁니다.',
  assign(mi('CDF'),minus(mn(1),mi('S'))),result(minus(mn(1),num(r.survival)),r.cdf),r.cdf)];
 if(name==='Spatial'){
  const steps=[];
  const field=resultSet.section===4?profileSubstitution(resultSet,r,'field'):{};
  const gen=resultSet.section===4?profileSubstitution(resultSet,r,'generation'):{};
  if(finite(r.field_V_per_m))steps.push(step('선택한 깊이의 전계 읽기',
   tagNumber(r.x_nm,'nm')+'에서의 값입니다. 전계 프로파일의 입력점 사이는 선형 보간합니다.',field.equation,field.substitution,r.field_V_per_m,'V/m'));
  if(finite(r.relative_free_pair_generation))steps.push(step('선택한 깊이의 생성량 읽기',
   '생성분포의 상대 가중치입니다. 위치별로 입력했다면 가까운 입력점 사이를 선형 보간합니다.',gen.equation,gen.substitution,r.relative_free_pair_generation));
  if(all(r.z,r.y,r.Mpair))steps.push(step('전하쌍 증배 구하기','같은 깊이에서 시작한 전자와 정공의 자손 기댓값을 합산합니다.',
   assign(sub('M','pair'),frac(group(mi('z'),mo('+'),mi('y')),mn(2))),
   result(frac(group(num(r.z),mo('+'),num(r.y)),mn(2)),r.Mpair),r.Mpair));
  return [...steps,...rateSteps(resultSet,name,r)];
 }
 if(name==='Iterations'&&finite(r.M))return [step('해당 재귀 반복의 평균 읽기',
  r.step+'회에서의 값입니다. 내부 광생성 조건이면 해당 반복에서 얻은 깊이별 전하쌍 증배를 생성량으로 가중합니다.',null,null,r.M)];
 if(name==='Mechanisms'){
  const measured=resultSet.tables.Measurements?.find(row=>condition(row,r)&&['temperature_K','optical_power_W'].every(k=>(row[k]??null)===(r[k]??null)));
  if(series==='Mexp'&&measured)return currentSteps(measured);
  if(series==='Msim'){
   const gain=resultSet.tables.Gains?.find(row=>condition(row,r)&&finite(row.Msim));
   return gain?gainSteps(resultSet,gain):[];
  }
  if(series==='prediction'&&finite(r.prediction))return [step('외부 대체 모델의 증배 읽기',r.source??'Alternative 표에 해당 조건으로 입력한 값입니다.',null,null,r.prediction)];
  return [
  ['충격이온화 모델 잔차',r.Msim,r.ionization_residual],['대체 모델 잔차',r.prediction,r.alternative_residual]
 ].filter(([,model,residual])=>all(r.Mexp,model,residual)).map(([title,model,residual])=>step(
  title,'같은 측정 조건의 실측 증배를 모델 값에서 뺐습니다.',
  assign(mi('ΔM'),minus(sub('M','model'),sub('M','exp'))),result(minus(num(model),num(r.Mexp)),residual),residual));
 }
 return null;
}

function fitSteps(resultSet,name,r){
 if(name==='FitLaws'&&finite(r.A_per_m)){
  const factor=r.A_per_m/r.initial_A_per_m;
  return [step('적합 시작값에서 A 복원하기','정방향 또는 실측 증배와의 잔차가 작아지도록 배율을 조정합니다.',
   assign(sub('A','fit'),mul(sub('A','start'),mi('s'))),result(mul(num(r.initial_A_per_m),num(factor)),r.A_per_m),r.A_per_m,'m⁻¹')];
 }
 if(name==='FitConditions')return [
  ['전자 주입',r.Me_observed,r.Me_sim,r.Me_residual],['정공 주입',r.Mh_observed,r.Mh_sim,r.Mh_residual]
 ].filter(([,target,replayed,delta])=>all(target,replayed,delta)).map(([label,target,replayed,delta])=>step(
  label+' 증배 잔차',r.split==='holdout'?'적합에서 제외한 바이어스에 복원한 A를 대입합니다.':'적합에 포함한 바이어스에서 잔차를 계산합니다.',
  assign(mi('ΔM'),minus(sub('M','fit'),sub('M','target'))),result(minus(num(replayed),num(target)),delta),delta));
 if(name==='FitSpatial'){
  const rows=resultSet.tables.FitLaws??[];
  const steps=[['electron','α',r.alpha_per_m],['hole','β',r.beta_per_m]].flatMap(([carrier,symbol,value])=>{
   const law=rows.find(row=>row.carrier===carrier);
   if(!law||!(r.field_V_per_m>0)||!finite(value))return [];
   const powered=(critical,field,m)=>group(mo('−'),pow(paren(frac(critical,field)),m));
   const lawExpr=(A,C,E,m)=>group(A,mo('×'),pow(mi('e'),powered(C,E,m)));
   return [step('복원한 A로 '+symbol+' 계산하기','문턱 뒤 이동에 적용할 거리당 계수입니다.',
    assign(mi(symbol),lawExpr(mi('A'),sub('E','crit'),mi('E'),mi('m'))),
    result(lawExpr(num(law.A_per_m),num(law.Ecrit_V_per_m),num(r.field_V_per_m),num(law.exponent)),value),value,'m⁻¹')];
  });
  if(all(r.alpha_per_m,r.beta_per_m,r.k))steps.push(step('계수비 구하기','같은 위치의 정공 계수를 전자 계수로 나눕니다.',
   assign(mi('k'),frac(mi('β'),mi('α'))),result(ratio(r.beta_per_m,r.alpha_per_m),r.k),r.k));
  return [...steps,...(graphSteps(resultSet,'Spatial',r)??[])];
 }
 if(name==='FitRecurrence'&&finite(r.recurrence_value)){
  const e=r.carrier==='electron',z=pow(sub('z','j'),mi('r')),y=pow(sub('y','j'),mi('r'));
  const descendants=e?group(mul(mn(2),z),mo('+'),y):group(z,mo('+'),mul(mn(2),y));
  return [step('복원한 A로 재귀식 '+r.step+'회 대입하기',
   '이온화 없이 탈출할 확률과, 첫 이온화 위치별 자손 기대값의 가중합을 더합니다.',
   assign(pow(sub(e?'z':'y','i'),group(mi('r'),mo('+'),mn(1))),group(sub('S',e?'e,i':'h,i'),mo('+'),sub('∑','j'),sub('K',e?'e,ij':'h,ij'),paren(descendants))),
   result(group(num(r.survival),mo('+'),num(r.weighted_descendants)),r.recurrence_value),r.recurrence_value)];
 }
 return [];
}

function noiseContext(resultSet,name,r,series){
 const sources=[],push=(key,value)=>{if(value!=null&&value!=='')sources.push([key,value]);};
 if(series)push(series,r[series]);
 if(['paper_measured','paper_model','local_reference'].includes(r.curve_kind)){
  push('provenance',r.provenance);push('source',r.source);return sources;
 }
 const input=(resultSet.computedInput??resultSet.input).tables;
 const measurement=r.measurement_id?resultSet.tables.Measurements?.find(row=>row.measurement_id===r.measurement_id):null;
 const gain=r.gain_solver_key?r:resultSet.tables.Gains?.find(row=>condition(row,r)&&row.gain_solver_key);
 if(!['NoiseMeasured','NoiseBandAverages','NoisePSD','NoiseKComparison','Measurements'].includes(name)&&r.curve_kind!=='measured'&&series!=='Mexp'&&gain){
  for(const key of ['thickness_nm','material_id','injection_kind','field_model','grid_points','model_temperature_K','model_optical_power_W','field_source','generation_source',
   'threshold_electron_eV','threshold_hole_eV','M_origin','M_origin_reason','upstream_run_id'])
   push(key,key==='injection_kind'&&gain[key]==='generation'?'내부 광생성':gain[key]);
  for(const key of ['field_V_per_m','alpha_per_m','beta_per_m','k'])push(key,r[key]??(name!=='Spatial'?gain[key]:null));
  push('sample_source',input.Samples?.find(row=>row.sample_id===r.sample_id)?.source);
  const nearby=resultSet.tables.LinkedCoefficients?.filter(row=>Number.isFinite(row.field_V_per_m)).sort((a,b)=>a.field_V_per_m-b.field_V_per_m);
  let hasExactSource=false;
  if(nearby?.length&&[gain.alpha_source,gain.beta_source].some(source=>source?.includes('1번 선택 주입 역산'))){
   const E=r.field_V_per_m??gain.field_V_per_m;
   if(finite(E))for(const row of new Set([nearby.findLast(row=>row.field_V_per_m<=E),nearby.find(row=>row.field_V_per_m>=E)])){
    if(row?.source){push('linked_coefficient_source',row.source);hasExactSource=true;}
   }
  }
  if(!hasExactSource){push('alpha_source',gain.alpha_source);push('beta_source',gain.beta_source);}
 }
 if(measurement){
  push('measurement_id',measurement.measurement_id);
  push('measurement_source',[measurement.source,measurement.panel].filter(Boolean).join(' · '));
  push('primary_A',measurement.primary_A);push('dark_source',measurement.dark_source);
 }
 if(r.measurement_id&&['NoiseVsGain','NoiseMeasured','NoisePSD','NoiseBandAverages','NoiseKComparison'].includes(name)){
  if(name!=='NoisePSD'){
   const files=[...new Set((input.Noise??[]).filter(s=>s.measurement_id===r.measurement_id).map(p=>p.source).filter(Boolean))];
   push('noise_source',files.join(' / ')||null);
  }
  push('band_min_Hz',r.band_min_Hz);push('band_max_Hz',r.band_max_Hz);
 }
 push('source',r.source);
 push('provenance',r.provenance);
 return sources;
}

export function walkthrough(resultSet,name,r,series,includeContext=false){
 const section=resultSet.section;
 let steps;
 if(section===1&&name==='Coefficients')steps=inverseSteps(resultSet,r);
 else if(section===1&&name.startsWith('Fit'))steps=fitSteps(resultSet,name,r);
 else if(name==='NoiseMeasured'||(name==='NoiseVsGain'&&Object.hasOwn(r,'Fexp')))steps=noiseSteps(resultSet,r);
 else if(section===4&&name==='Gains'&&['Mexp','eqe_ratio'].includes(series))steps=currentSteps(r);
 else if(section===5)steps=rateSteps(resultSet,name,r);
 else steps=graphSteps(resultSet,name,r,series)??[...currentSteps(r),...gainSteps(resultSet,r)];
 const statuses=[r.status,r.k_status!=='computed'?r.k_status:null,r.simulation_status].filter(Boolean).map(formatValue);
 if(section===3&&!finite(r.Msim)&&!finite(r.Mexp)&&finite(r.eqe_ratio))statuses.unshift('계산된 값은 기준 EQE 대비 비입니다.');
 if(section===5&&isReference(name,r))statuses.unshift('그림에서 읽은 참조값입니다. 이 행의 수치 대입 과정은 없습니다.');
 if(section===6&&isReference(name,r))statuses.unshift('논문 벡터 그림에서 읽은 비교 참조값입니다.');
 if(section===1&&r.M_selection===null)statuses.push(formatValue(r.selection_basis));
 return {steps,statuses:[...new Set(statuses)],label:rowLabel(name,r),context:section===4&&includeContext?noiseContext(resultSet,name,r,series):null};
}

function mathElement(spec,nodeHelp){
 const n=document.createElementNS('http://www.w3.org/1998/Math/MathML',spec.tag);
 for(const child of spec.children)n.append(typeof child==='object'?mathElement(child,nodeHelp):child);
 return helpTarget(n,nodeHelp?.(spec)??(isPowerOfTen(spec)?scientificValueHelp:null),{toggle:true});
}
const element=(tag,text,css)=>{
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 if(css)el.className=css;
 return el;
};
export function renderWalkthrough(host,example){
 host.replaceChildren();
 if(!example){host.append(element('p','계산한 조건이 표시되면 수치 대입을 볼 수 있습니다.','muted'));return;}
 if(example.context?.length){
  host.append(element('p',example.label,'walk-selection'));
  const summary=element('dl',undefined,'walk-evidence');
  for(const [key,value] of example.context){
   const label=fieldLabel(key),meaning=fieldHelp(key);
   const term=element('dt');term.append(meaning?helpButton(label,meaning,label+' ⓘ'):document.createTextNode(label));
   summary.append(term,element('dd',formatValue(value)));
  }
  host.append(summary);
 }
 if(example.statuses.length)host.append(element('p',example.statuses.join(' · '),'walk-status'));
 if(!example.steps.length){host.append(element('p','이 행에서 표시할 수치 대입이 없습니다. 필요한 입력은 결과 표의 상태에서 확인하세요.','muted'));return;}
 const list=element('ol',undefined,'walk-steps');
 for(const s of example.steps){
  const item=element('li');
  const header=element('div',undefined,'walk-step-head');
  const value=element('output',[formatValue(s.value),s.unit].filter(Boolean).join(' '),'walk-value');
  const valueText='이 단계의 계산값입니다.'+(s.unit?' 표시 단위는 '+s.unit+'입니다.':' 단위가 없는 비, 확률 또는 가중치입니다.');
  header.append(element('h3',s.title),helpTarget(value,valueText,{focus:true,toggle:true}));
  item.append(header,element('p',s.note,'walk-note'));
  const {terms:hints,nodeHelp}=formulaHelp(s.equation);
  for(const [label,expr] of [['수식',s.equation],['값 대입',s.substitution]]){
   if(!expr)continue;
   const row=element('div',undefined,'walk-formula');
   const math=mathElement(node('math',expr),label==='수식'?nodeHelp:null);math.setAttribute('display','block');
   const formula=element('div',undefined,'formula-scroll');formula.append(math);
   row.append(element('span',label),formula);item.append(row);
  }
  if(hasScientificValue(s.substitution))hints.push(['10의 지수',scientificValueHelp]);
  if(hints.length){
   const bar=element('div',undefined,'math-help');bar.append(element('span','기호 설명'));
   for(const [label,meaning] of hints)bar.append(helpButton(label,meaning,label));
   item.append(bar);
  }
  list.append(item);
 }
 host.append(list);
}
