const has=Number.isFinite;
export const conditionKey=(sample,V,w)=>JSON.stringify([sample,V,w??null]);
export const measurementGroup=r=>JSON.stringify([r.sample_id,r.wavelength_nm??null,r.temperature_K??null,r.optical_power_W??null]);
export function groups(rows,key){
 const out=new Map();
 for(const row of rows){const id=key(row);if(!out.has(id))out.set(id,[]);out.get(id).push(row);}
 return out;
}
export function sampleMap(rows){
 const map=new Map();
 for(const row of rows){
  if(!row.sample_id||map.has(row.sample_id))throw Error('Samples · 비어 있거나 중복된 sample_id입니다.');
  if(row.thickness_nm!==undefined&&!(row.thickness_nm>0))throw Error('Samples · 두께는 양수여야 합니다.');
  if(row.injection_type&&!['internal_pair','electron','hole'].includes(row.injection_type))throw Error('Samples · injection_type을 확인하세요.');
  map.set(row.sample_id,row);
 }
 return map;
}
export function measurements(tables,settings,samples){
 const rows=(tables.Measurements??[]).map((r,i)=>{
  if(!samples.has(r.sample_id)||!has(r.bias_V)||(r.wavelength_nm!==undefined&&!(r.wavelength_nm>0)))
   throw Error('Measurements '+(i+2)+'행 · Samples의 ID와 부호 있는 전압이 필요합니다. 파장을 입력하면 양수여야 합니다.');
  if(r.eqe_percent<0||r.uncertainty<0||r.temperature_K<=0||r.optical_power_W<0)throw Error('Measurements '+(i+2)+'행 · 측정 범위를 확인하세요.');
  const sample=samples.get(r.sample_id),density=['light_J_A_cm2','dark_J_A_cm2','net_J_A_cm2','primary_J_A_cm2'].some(k=>has(r[k]));
  if(density&&['light_current_A','dark_current_A','net_current_A','primary_current_A'].some(k=>has(r[k])))
   throw Error('Measurements '+(i+2)+'행 · 전류와 전류밀도 중 하나만 입력하세요.');
  const area=sample.area_cm2;
  const raw=name=>r[density?name+'_J_A_cm2':name+'_current_A']??null;
  const amps=v=>v===null?null:density?(area>0?v*area:null):v;
  const light=raw('light'),primary=raw('primary'),providedNet=raw('net');
  let dark=raw('dark'),darkSource=dark===null?'missing':'input';
  if(providedNet!==null){
   if(light!==null||dark!==null)throw Error('Measurements · 차감된 순광전류와 광·암전류 중 한 가지를 입력하세요.');
   darkSource='pre_subtracted';
  }
  if(dark===null&&light!==null&&settings.assumeDark===true&&['electron','hole'].includes(sample.injection_type)){
    const factor=sample.injection_type==='electron'?settings.electronDarkFactor:settings.holeDarkFactor;
    if(!(factor>1))throw Error('암전류 배수는 1보다 커야 합니다.');
    dark=light/factor;darkSource='assumed 1/'+factor;
  }
  const net=providedNet??(light===null||dark===null?null:light-dark);
  const exp=net!==null&&has(primary)&&primary!==0?Math.abs(net/primary):null;
  if(has(r.selection_gain)&&(r.selection_gain<1||!['electron','hole'].includes(sample.injection_type)))
   throw Error('직접 입력한 선택 주입 증배에는 전자·정공 시료와 M≥1이 필요합니다.');
  return {...r,thickness_nm:sample.thickness_nm??null,injection_type:sample.injection_type??null,light_A:amps(light),
   dark_A:amps(dark),primary_A:amps(primary),Iph_A:amps(net),net_J_A_cm2:density?net:null,
   dark_J_used_A_cm2:density?dark:null,measurement_unit:density?'A/cm²':'A',dark_source:darkSource,Mexp:exp,
   Mexp_status:exp!==null?'computed':net===null?'missing_light_dark':'missing_nonzero_primary'};
 });
 const ids=new Set();
 for(const r of rows)if(r.measurement_id){
  if(ids.has(r.measurement_id))throw Error('Measurements · measurement_id 중복 '+r.measurement_id);
  ids.add(r.measurement_id);
 }
 const result=[];
 for(const group of groups(rows,measurementGroup).values()){
  const byV=new Map();
  for(const row of group){if(byV.has(row.bias_V))throw Error('Measurements · 동일 시료·파장·온도·광세기의 전압 중복 '+row.bias_V);byV.set(row.bias_V,row);}
  const ref=byV.get(settings.referenceV),netOf=row=>row?.net_J_A_cm2??row?.Iph_A;
  const sorted=group.filter(r=>has(netOf(r))).sort((a,b)=>a.bias_V-b.bias_V);
  const lower=sorted.findLast(r=>r.bias_V<settings.referenceV),upper=sorted.find(r=>r.bias_V>settings.referenceV);
  const interpolated=!ref&&settings.interpolateReference===true&&lower&&upper&&lower.measurement_unit===upper.measurement_unit;
  const baseline=interpolated?netOf(lower)+(netOf(upper)-netOf(lower))*(settings.referenceV-lower.bias_V)/(upper.bias_V-lower.bias_V):netOf(ref);
  for(const row of group){
   const eqeRatio=has(row.eqe_percent)&&ref?.eqe_percent>0?row.eqe_percent/ref.eqe_percent:null;
   const net=netOf(row),refNet=baseline;
   const currentRatio=has(net)&&has(refNet)&&refNet!==0&&row.measurement_unit===(ref??lower)?.measurement_unit?Math.abs(net/refNet):null;
   const useReference=settings.assumeReferencePrimary===true&&currentRatio!==null&&row.Mexp===null;
   result.push({...row,reference_V:settings.referenceV??null,eqe_ratio:eqeRatio,current_ratio:currentRatio,
    reference_eqe_percent:ref?.eqe_percent??null,reference_net_current:refNet??null,
    reference_lower_V:interpolated?lower.bias_V:null,reference_upper_V:interpolated?upper.bias_V:null,
    reference_source:interpolated?[lower.source,upper.source].filter(Boolean).join(' / '):ref?.source??null,
    M_selection:row.Mexp??row.selection_gain??(useReference?currentRatio:null),selection_basis:row.Mexp!==null?'specified_primary':
     has(row.selection_gain)?'provided_selection_gain':useReference?'assumed_constant_primary_at_Vref':'missing_primary',
    eqe_ratio_status:eqeRatio===null?'missing_eqe_or_reference':'computed'});
  }
 }
 return result.sort((a,b)=>a.bias_V-b.bias_V);
}
export function inversePair(Me,Mh,width,uncE=0,uncH=0){
 if(![Me,Mh,width,uncE,uncH].every(has)||Me<1||Mh<1||width<=0||uncE<0||uncH<0)throw Error('국소 역산은 Mₑ,Mₕ≥1과 양의 두께가 필요합니다.');
 const diff=Me-Mh,relative=diff/Mh;
 const factor=(diff===0?1/Me:(Math.abs(relative)<.5?Math.log1p(relative):Math.log(Me)-Math.log(Mh))/diff)/width;
 const alpha=(Me-1)*factor,beta=(Mh-1)*factor;
 const indistinguishable=Me-1<=Math.max(1e-8,uncE)&&Mh-1<=Math.max(1e-8,uncH);
 const values=[];
 for(const e of [Me-uncE,Me+uncE])for(const h of [Mh-uncH,Mh+uncH])
  if(e>=1&&h>=1&&(uncE||uncH))values.push(inversePair(e,h,width));
 return {alpha_per_m:alpha,beta_per_m:beta,inverse_delta_per_m:factor*diff,k:alpha>0&&!indistinguishable?beta/alpha:null,
  k_status:indistinguishable?'indistinguishable_from_unity':alpha===0?'alpha_zero':'computed',
  alpha_min:values.length===4?Math.min(...values.map(r=>r.alpha_per_m)):null,
  alpha_max:values.length===4?Math.max(...values.map(r=>r.alpha_per_m)):null,
  beta_min:values.length===4?Math.min(...values.map(r=>r.beta_per_m)):null,
  beta_max:values.length===4?Math.max(...values.map(r=>r.beta_per_m)):null,
  k_min:values.length===4&&values.every(r=>r.k!==null)?Math.min(...values.map(r=>r.k)):null,
  k_max:values.length===4&&values.every(r=>r.k!==null)?Math.max(...values.map(r=>r.k)):null};
}
export function measuredNoise(rows,spectra,settings,responses=[]){
 const byId=groups(spectra,r=>r.measurement_id),response=groups(responses,r=>r.measurement_id);
 const known=new Set(rows.map(r=>r.measurement_id).filter(Boolean));
 for(const id of byId.keys())if(!known.has(id))throw Error('Noise · Measurements에 없는 측정 ID '+id);
 const curves=[],points=[],bands=[];
 for(const r of rows.filter(r=>r.measurement_id)){
  const bandLo=settings.noiseMinHz,bandHi=settings.noiseMaxHz;
  const bandValid=has(bandLo)&&has(bandHi)&&bandLo>=0&&bandHi>bandLo;
  const psd=(byId.get(r.measurement_id)??[]).map(s=>{
   if(!(s.frequency_Hz>0))throw Error('Noise · 양의 주파수를 입력하세요.');
   if(s.light_A_sqrt_Hz<0||s.dark_A_sqrt_Hz<0)throw Error('Noise · ASD는 음수가 될 수 없습니다.');
   const light=has(s.light_A_sqrt_Hz)?s.light_A_sqrt_Hz**2:null,dark=has(s.dark_A_sqrt_Hz)?s.dark_A_sqrt_Hz**2:null;
   if(light===Infinity||dark===Infinity)throw Error('Noise · PSD 범위 초과');
   return {...s,sample_id:r.sample_id,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,temperature_K:r.temperature_K??null,
    optical_power_W:r.optical_power_W??null,Slight_A2_Hz:light,Sdark_A2_Hz:dark,delta_A2_Hz:light!==null&&dark!==null?light-dark:null,
    used:bandValid&&s.frequency_Hz>=bandLo&&s.frequency_Hz<=bandHi};
  });
  const estimates=[],repeats=groups(psd,s=>s.repeat??'1');
  for(const [repeat_id,repeat] of repeats){
   const sorted=[...repeat].sort((a,b)=>a.frequency_Hz-b.frequency_Hz);
   if(sorted.some((s,i)=>i&&s.frequency_Hz===sorted[i-1].frequency_Hz))throw Error('Noise · 동일 반복에서 주파수가 중복됐습니다.');
   if(!bandValid||sorted[0].frequency_Hz>bandLo||sorted.at(-1).frequency_Hz<bandHi)continue;
   function at(frequency_Hz){
    const i=sorted.findIndex(s=>s.frequency_Hz>=frequency_Hz),high=sorted[i];
    if(high.frequency_Hz===frequency_Hz)return high;
    const low=sorted[i-1],t=(frequency_Hz-low.frequency_Hz)/(high.frequency_Hz-low.frequency_Hz);
    return {frequency_Hz,delta_A2_Hz:low.delta_A2_Hz===null||high.delta_A2_Hz===null?null:low.delta_A2_Hz*(1-t)+high.delta_A2_Hz*t};
   }
   const used=[at(bandLo),...sorted.filter(s=>s.frequency_Hz>bandLo&&s.frequency_Hz<bandHi),at(bandHi)];
   if(used.some(s=>s.delta_A2_Hz===null))continue;
   let integral=0;
   for(let i=1;i<used.length;i++)integral+=(used[i].frequency_Hz-used[i-1].frequency_Hz)*(used[i].delta_A2_Hz+used[i-1].delta_A2_Hz)/2;
   estimates.push(integral/(bandHi-bandLo));
   bands.push({sample_id:r.sample_id,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,measurement_id:r.measurement_id,repeat:repeat_id,
    band_min_Hz:bandLo,band_max_Hz:bandHi,noise_band_steps:used.length-1,noise_band_integral_A2:integral,
    mean_delta_A2_Hz:estimates.at(-1),noise_left_frequency_Hz:used[0].frequency_Hz,noise_right_frequency_Hz:used[1].frequency_Hz,
    noise_left_delta_A2_Hz:used[0].delta_A2_Hz,noise_right_delta_A2_Hz:used[1].delta_A2_Hz,
    source:[...new Set(sorted.map(s=>s.source).filter(Boolean))].join(' / ')||null});
  }
  curves.push(...psd);
  const mean=estimates.length&&estimates.length===repeats.size?estimates.reduce((a,b)=>a+b,0)/estimates.length:null;
  const usable=has(mean)&&mean>0&&has(r.Iph_A)&&r.Iph_A!==0&&r.Mexp>=1&&['input','pre_subtracted'].includes(r.dark_source);
  const denom=usable?2*1.602176634e-19*Math.abs(r.Iph_A)*r.Mexp:null;
  const F=usable?mean/denom:null;
  const responseRows=(response.get(r.measurement_id)??[]).filter(s=>s.frequency_Hz>=bandLo&&s.frequency_Hz<=bandHi&&has(s.response_dB));
  points.push({sample_id:r.sample_id,measurement_id:r.measurement_id,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,
   temperature_K:r.temperature_K??null,optical_power_W:r.optical_power_W??null,
   source:[...new Set([r.source,...psd.map(s=>s.source)].filter(Boolean))].join(' / '),Mexp:r.Mexp,Fexp:F,
   Iph_A:r.Iph_A,primary_A:r.primary_A,measurement_source:r.source??null,dark_source:r.dark_source,
   shot_noise_denominator_A2_Hz:denom,
   Fexp_SE:usable&&estimates.length>1?Math.sqrt(estimates.reduce((s,y)=>s+(y-mean)**2,0)/((estimates.length-1)*estimates.length))/denom:null,
   mean_delta_A2_Hz:mean,n_repeats:estimates.length,requested_repeats:repeats.size,band_min_Hz:bandLo??null,band_max_Hz:bandHi??null,
   response_span_dB:responseRows.length>1?Math.max(...responseRows.map(s=>s.response_dB))-Math.min(...responseRows.map(s=>s.response_dB)):null,
   status:usable?(F<1?'measured_F_below_unity':'computed'):!bandValid?'missing_noise_band':estimates.length!==repeats.size||!estimates.length?'missing_light_dark_band_points':mean<=0?'nonpositive_delta_PSD':'missing_matching_measured_current_or_gain'});
 }
 return {curves,points,bands};
}
