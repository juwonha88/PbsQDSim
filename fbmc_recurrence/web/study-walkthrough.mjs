import {formatValue,generalLabel} from './study-display.mjs';

const finite=Number.isFinite;
const node=(tag,...children)=>({tag,children});
const mi=v=>node('mi',v);
const mo=v=>node('mo',v);
const mn=v=>node('mn',String(v));
const sub=(base,index)=>node('msub',mi(base),mi(index));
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
const abs=a=>group(mo('|'),a,mo('|'));
const ratio=(a,b)=>frac(num(a),num(b));
const integral=(...args)=>group(mo('∫'),...args,mi('dx'));
const step=(title,note,equation,substitution,value,unit)=>({title,note,equation,substitution,value,unit});
const all=(...values)=>values.every(finite);
const condition=(a,b)=>['sample_id','bias_V','wavelength_nm'].every(k=>(a[k]??null)===(b[k]??null));
const tagNumber=(value,unit)=>finite(value)?formatValue(value)+' '+unit:null;
const carrierLabel=row=>row.carrier?generalLabel(row.carrier):null;
const isReference=(name,row)=>row.provenance==='figure_digitized'&&
 (name==='GaNFig12'||(name==='RateVsEnergy'&&row.series?.endsWith(' · 원문 평균선')));

export function rowLabel(name,r){
 const id=[r.sample_id??(r.material_id?generalLabel(r.material_id):null),r.hole_sample_id,carrierLabel(r),
  tagNumber(r.bias_V,'V'),tagNumber(r.wavelength_nm,'nm'), tagNumber(r.temperature_K,'K'),
  tagNumber(r.optical_power_W,'W'),tagNumber(r.energy_eV,'eV'),tagNumber(r.field_V_per_m,'V/m'),
  tagNumber(r.x_nm,'nm'),r.sample_id&&r.measurement_id?r.measurement_id:null];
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
 }
 if(all(r.Fsim,r.second_moment))steps.push(step('증배의 흔들림을 초과잡음으로 바꾸기',
  '증배를 제곱한 뒤 나온 평균과 평균 증배의 제곱을 비교합니다. 균일하게 증배하면 F는 1입니다.',
  assign(mi('F'),frac(group(mo('⟨'),pow(mi('m'),mn(2)),mo('⟩')),pow(mi('M'),mn(2)))),
  result(frac(num(r.second_moment),pow(num(r.Msim),mn(2))),r.Fsim),r.Fsim));
 if(all(r.Mexp,r.difference))steps.push(step('모델과 측정의 차이 확인하기',
  '비교 조건이 맞는 행에서 모델 증배에서 실측 증배를 뺐습니다.',
  assign(sub('ΔM','model−exp'),minus(sub('M','sim'),sub('M','exp'))),result(minus(num(r.Msim),num(r.Mexp)),r.difference),r.difference));
 return steps;
}

function noiseSteps(resultSet,r){
 const steps=[],p=resultSet.tables.NoisePSD?.find(p=>p.measurement_id===r.measurement_id&&p.used&&all(p.light_A_sqrt_Hz,p.dark_A_sqrt_Hz,p.delta_A2_Hz));
 if(p)steps.push(step('한 주파수에서 광−암 잡음 빼기',
  tagNumber(p.frequency_Hz,'Hz')+'의 진폭밀도 ASD를 각각 제곱해 전력밀도 PSD를 얻었습니다.',
  assign(group(mi('Δ'),mi('S')),minus(pow(sub('ASD','light'),mn(2)),pow(sub('ASD','dark'),mn(2)))),
  result(minus(pow(num(p.light_A_sqrt_Hz),mn(2)),pow(num(p.dark_A_sqrt_Hz),mn(2))),p.delta_A2_Hz),p.delta_A2_Hz,'A²/Hz'));
 if(finite(r.mean_delta_A2_Hz))steps.push(step('선택한 주파수 대역에서 평균 내기',
  [tagNumber(r.band_min_Hz,'Hz'),tagNumber(r.band_max_Hz,'Hz')].join(' → ')+'에서 사다리꼴 적분으로 평균을 구했습니다. 사용한 반복은 '+r.n_repeats+'개입니다.',
  assign(sub('ΔS','avg'),frac(group(mo('∫'),mi('ΔS'),mi('df')),minus(sub('f','high'),sub('f','low')))),
  null,r.mean_delta_A2_Hz,'A²/Hz'));
 if(finite(r.Fexp))steps.push(step('샷 잡음으로 나누기','순광전류 '+tagNumber(r.Iph_A,'A')+'와 실측 증배 '+formatValue(r.Mexp)+'로 계산한 샷 잡음이 분모입니다.',
  assign(sub('F','exp'),frac(sub('ΔS','avg'),mul(mn(2),mi('q'),abs(sub('I','ph')),sub('M','exp')))),
  result(ratio(r.mean_delta_A2_Hz,r.shot_noise_denominator_A2_Hz),r.Fexp),r.Fexp));
 return steps;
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
 const input=resultSet.input;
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
   out.push(step(generalLabel(carrier)+' 계수에 전계 대입하기','계수 A, 특성 전계, 지수를 사용합니다. 이 계산은 거리당 이온화 계수를 반환합니다.',
    assign(mi(symbol),expression(mi('A'),sub('E','crit'),mi('E'),mi('m'))),
    result(expression(num(law.A_per_m),num(law.Ecrit_V_per_m),num(E),num(law.exponent)),a),a,'m⁻¹'));
  }else out.push(step(generalLabel(carrier)+' 계수 읽기',E===0?'전계가 0인 경계에서 계산한 값입니다.':'입력 표에 해당 전계가 없으면 인접한 두 점 사이를 선형 보간합니다.',null,null,a,'m⁻¹'));
 }
 if(finite(r.coefficient_per_cm))out.push(step('거리 단위 바꾸기','1 m는 100 cm이므로 미터당 계수를 100으로 나눴습니다.',
  assign(sub('a','cm⁻¹'),frac(sub('a','m⁻¹'),mn(100))),result(ratio(r.coefficient_per_m,100),r.coefficient_per_cm),r.coefficient_per_cm,'cm⁻¹'));
 return out;
}

export function walkthrough(resultSet,name,r){
 const section=resultSet.section;
 let steps;
 if(section===1&&name==='Coefficients')steps=inverseSteps(resultSet,r);
 else if(name==='NoiseMeasured'||(name==='NoiseVsGain'&&Object.hasOwn(r,'Fexp')))steps=noiseSteps(resultSet,r);
 else if(section===5)steps=rateSteps(resultSet,name,r);
 else steps=[...currentSteps(r),...gainSteps(resultSet,r)];
 const statuses=[r.status,r.k_status!=='computed'?r.k_status:null,r.simulation_status].filter(Boolean).map(formatValue);
 if(section===3&&!finite(r.Msim)&&!finite(r.Mexp)&&finite(r.eqe_ratio))statuses.unshift('계산된 값은 기준 EQE 대비 비입니다.');
 if(section===5&&isReference(name,r))statuses.unshift('그림에서 읽은 참조값입니다. 이 행의 수치 대입 과정은 없습니다.');
 if(section===1&&r.M_selection===null)statuses.push(formatValue(r.selection_basis));
 return {steps,statuses:[...new Set(statuses)],label:rowLabel(name,r)};
}

function mathElement(spec){
 const n=document.createElementNS('http://www.w3.org/1998/Math/MathML',spec.tag);
 for(const child of spec.children)n.append(typeof child==='object'?mathElement(child):child);
 return n;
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
 if(example.statuses.length)host.append(element('p',example.statuses.join(' · '),'walk-status'));
 if(!example.steps.length){host.append(element('p','이 행에서 표시할 수치 대입이 없습니다. 필요한 입력은 결과 표의 상태에서 확인하세요.','muted'));return;}
 const list=element('ol',undefined,'walk-steps');
 for(const s of example.steps){
  const item=element('li');
  const header=element('div',undefined,'walk-step-head');
  header.append(element('h3',s.title),element('output',[formatValue(s.value),s.unit].filter(Boolean).join(' '),'walk-value'));
  item.append(header,element('p',s.note,'walk-note'));
  for(const [label,expr] of [['수식',s.equation],['값 대입',s.substitution]]){
   if(!expr)continue;
   const row=element('div',undefined,'walk-formula');
   const math=mathElement(node('math',expr));math.setAttribute('display','block');
   const formula=element('div',undefined,'formula-scroll');formula.append(math);
   row.append(element('span',label),formula);item.append(row);
  }
  list.append(item);
 }
 host.append(list);
}
