import {fitSelectiveGain,runAmplitudeRoundTrip} from './study-fit.mjs';
import {ganReferences} from './study-gan-reference.mjs';
import {runBranching} from './branching.mjs';
import {runNonlocalMc,nonlocalFirstEvent} from './nonlocal.mjs';
import {runStudyMc} from './study-mc.mjs';
import {integer,number} from './branching-kernel.mjs';
import {columns,isNumericColumn} from './study-tables.mjs';
import {conditionKey,groups,inversePair,measurements,measuredNoise,sampleMap} from './study-measurements.mjs';
import {checkCoefficientApplicability,coefficientModel,coefficientRow,evaluateRates,fieldProfile,generationProfile,interpolate} from './study-fields.mjs';
import {studyFirstIonization,ganPart2GainReference,part2Source,part2SourceHash} from './study-first-ionization.mjs';
import {indexRecurrenceReference,noiseGainLink,recurrenceContext} from './study-noise-link.mjs';
import {mqwNoiseComparison,mqwNoiseReference} from './study-noise-reference.mjs';

const finite=Number.isFinite;
const sourceFields=['source','provenance'];
const chart=(table,title,x,ys,group=[],extra={})=>({table,title,x,ys,group,...extra});
const traces={
 current:'Iph = Ilight − Idark. Mexp = |Iph/I₀(V)|. EQE 기준비 = EQE(V)/EQE(Vref).',
 law:'a(E) = A exp[−(Ecrit/E)^m] 또는 입력 계수 표의 선형 보간. 비균일 전계의 문턱 위치는 ∫E ds = Eth.',
 mc:'p(x) = G(x)/∫G dx. m = 1 + NII. M = 평균 m, F = 평균 m² / M².',
 recursion:'z = Se + Ke(2z+y), y = Sh + Kh(z+2y). Mpair = (z+y)/2. Msim = ∫G Mpair dx/∫G dx.',
 noise:'qₑ = Se + Ke(2qₑ+qₕ+2z²+4zy), qₕ = Sh + Kh(qₑ+2qₕ+2y²+4zy). E[m²|x] = (qₑ+qₕ+2zy)/4. 생성 깊이에서 M과 E[m²]를 각각 평균한 뒤 Fsim = E[m²]/M².',
 psd:'ΔSI = ASDlight² − ASDdark². Fexp = 대역 평균 ΔSI / (2q |Iph| Mexp). 동일 광세기의 실측 전류와 일차 전류를 사용합니다.'
};
export function validateTables(tables){
 if(!tables||Object.keys(tables).some(k=>!Object.hasOwn(columns,k)))throw Error('입력 양식의 시트 이름을 확인하세요.');
 for(const [name,rows] of Object.entries(tables)){
  if(!Array.isArray(rows)||rows.length>10000||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).some(k=>!columns[name].includes(k))))
   throw Error(name+' · 행 또는 열 형식이 입력 양식과 다릅니다.');
  for(const [i,row] of rows.entries())for(const [key,value] of Object.entries(row)){
   if(value!==null&&(isNumericColumn(key)?!finite(value):typeof value!=='string'))throw Error(name+' '+(i+2)+'행 · '+key+' 형식을 확인하세요.');
  }
 }
}
function fkey(row){return JSON.stringify([row.sample_id,row.bias_V]);}
function gkey(row){return conditionKey(row.sample_id,row.bias_V,row.wavelength_nm);}
function deviceCases(tables,samples,measured,settings){
 const field=groups(tables.Field??[],fkey);
 for(const [key,rows] of groups(tables.DeviceField??[],fkey)){
  if(field.has(key))throw Error('동일 시료·전압의 Field와 DeviceField 중 하나만 사용하세요.');
  if(rows.some(r=>r.thickness_nm!==undefined&&r.thickness_nm!==samples.get(r.sample_id)?.thickness_nm))
   throw Error('DeviceField와 Samples의 두께가 일치해야 합니다.');
  field.set(key,rows);
 }
 const generation=groups(tables.Generation??[],gkey);
 const result=new Map(),add=(r,wavelength=r.wavelength_nm)=>{
  if(!samples.has(r.sample_id)||!finite(r.bias_V))throw Error('Field/Generation · 등록된 시료 ID와 부호 있는 전압이 필요합니다.');
  const key=conditionKey(r.sample_id,r.bias_V,wavelength);
  if(!result.has(key))result.set(key,{key,sample:samples.get(r.sample_id),bias:r.bias_V,wavelength,
   fields:field.get(fkey(r))??[],generation:generation.get(key)??[]});
 };
 for(const r of measured)add(r);
 for(const rows of generation.values()){if(!(rows[0].wavelength_nm>0))throw Error('Generation 파장이 필요합니다.');add(rows[0]);}
 for(const rows of field.values()){
  const r=rows[0];
  if(![...result.values()].some(c=>c.sample.sample_id===r.sample_id&&c.bias===r.bias_V))add(r,settings.wavelengthNm);
 }
 return [...result.values()].sort((a,b)=>a.bias-b.bias||a.sample.sample_id.localeCompare(b.sample.sample_id));
}
const identification=c=>({sample_id:c.sample.sample_id,thickness_nm:c.sample.thickness_nm??null,bias_V:c.bias,wavelength_nm:c.wavelength??null});
function setup(c,tables,settings){
 const W=c.sample.thickness_nm,kind=c.sample.injection_type;
 const f=fieldProfile(c.fields,W,c.bias);
 if(!['internal_pair','electron','hole'].includes(kind))throw Error('Samples에 injection_type이 필요합니다.');
 const models=coefficientModel(tables,c.sample.material_id??settings.materialId,{required:true});
 const generation=kind==='internal_pair'?generationProfile(c.generation,W):undefined;
 if(kind!=='internal_pair'&&c.generation.length)throw Error('경계 주입과 내부 생성 분포는 함께 사용할 수 없습니다.');
 const gridPoints=integer(settings.gridPoints??101,'격자 수',5,201);
 return {models,fieldModel:f.model,input:{model:'branching',backend:'law',fieldProfile:f.profile,injection:{kind:generation?'generation':kind},
  ...(generation?{generationProfile:generation}:{}),electron:models.electron.transport,hole:models.hole.transport,gridPoints,
  maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10,refine:settings.refine!==false,relativeTolerance:settings.gridTolerance??.001}};
}
function series1(rows,cases,settings){
 const a=rows.filter(r=>r.sample_id===settings.electronSampleId),b=rows.filter(r=>r.sample_id===settings.holeSampleId);
 if(!a.length||!b.length)return [];
 if(a.some(r=>r.injection_type!=='electron')||b.some(r=>r.injection_type!=='hole'))throw Error('전자·정공 시료의 injection_type을 확인하세요.');
 const rowKey=r=>JSON.stringify([r.bias_V,r.wavelength_nm,r.temperature_K??null,r.optical_power_W??null]);
 const hole=new Map(b.map(r=>[rowKey(r),r])),conditions=new Map(cases.map(c=>[c.key,c]));
 return a.map(e=>{
  const h=hole.get(rowKey(e)),base={sample_id:e.sample_id,hole_sample_id:h?.sample_id??settings.holeSampleId,bias_V:e.bias_V,
   wavelength_nm:e.wavelength_nm,temperature_K:e.temperature_K??null,optical_power_W:e.optical_power_W??null,thickness_nm:e.thickness_nm,Me:e.M_selection,Mh:h?.M_selection??null,Me_basis:e.selection_basis,Mh_basis:h?.selection_basis??null};
  const missing=reason=>({...base,alpha_per_m:null,beta_per_m:null,k:null,status:reason});
  if(!h)return missing('정공 시료의 동일 측정 조건 없음');
  if(settings.localInverse!==true)return missing('국소·순수 경계 주입 조건 확인 필요');
  if(!(e.thickness_nm>0)||Math.abs(e.thickness_nm-h.thickness_nm)>1e-8||!h.thickness_nm)return missing('동일한 양의 두께 필요');
  if(settings.restrictReferenceToReverse===true&&e.bias_V>settings.referenceV&&
    [e,h].some(r=>r.selection_basis==='assumed_constant_primary_at_Vref'))
   return missing('무증배로 둔 기준보다 작은 역바이어스 · 역산에서 제외');
  if(!finite(base.Me)||!finite(base.Mh)||base.Me<1||base.Mh<1)return missing('두 이득 M≥1 및 일차 전류 또는 기준 가정 필요');
  try{
   const eFields=conditions.get(gkey(e)).fields,hFields=conditions.get(gkey(h)).fields;
   const eF=fieldProfile(eFields,e.thickness_nm,e.bias_V).profile;
   const hF=fieldProfile(hFields,h.thickness_nm,h.bias_V).profile;
   const E=eF[0].field;
   if(!eF.concat(hF).every(p=>Math.abs(p.field-E)<=1e-10*Math.max(1,E)))return missing('두 시료의 동일 균일 전계 필요');
   const inferred=inversePair(base.Me,base.Mh,e.thickness_nm*1e-9,e.uncertainty??0,h.uncertainty??0);
   return {...base,field_V_per_m:E,...inferred,coefficient_definition:'local',
    provenance:[...eFields,...hFields].some(row=>row.provenance==='assumed'||row.field_model==='terminal_voltage_assumption')||
     e.provenance==='assumed'||h.provenance==='assumed'||e.selection_basis.startsWith('assumed')||h.selection_basis.startsWith('assumed')||
     e.dark_source.startsWith('assumed')||h.dark_source.startsWith('assumed')?'assumed':'inferred',status:'computed'};
  }catch(err){return missing(err.message);}
 });
}
function part2McGain(p,settings,gridPoints){
 return runNonlocalMc({...p,model:'nonlocal',gridPoints,mc:{trials:integer(settings.trials??10000,'MC 시행',2,20000),
  seed:integer(settings.seed??20261124,'시드',0,4294967295),maxEvents:1000,maxParticles:1000,maxTotalParticles:300000}});
}
function simulate(cases,tables,settings,kind,reference=new Map()){
 const gains=[],spatial=[],diagnostics=[],iterations=[],paths=[],distributions=[],mcBatches=[];
 const targets=cases.filter(c=>!settings.sampleId||c.sample.sample_id===settings.sampleId);
 if(targets.filter(c=>c.fields.length).length>32)throw Error('한 실행의 전계 조건은 32개입니다. 시료를 선택해서 실행하세요.');
 for(const c of targets){
  const id=identification(c);
  try{
   const {input:p,models,fieldModel}=setup(c,tables,settings);
   const mc=kind==='mc';
   if(kind==='part2'){
    for(const model of Object.values(models))checkCoefficientApplicability(model,p.fieldProfile,settings.matchTemperatureK);
   }
   if(mc&&p.injection.kind!=='generation')throw Error('2번 내부 광생성은 internal_pair 시료를 사용합니다.');
   const r=mc?runStudyMc(p,settings,p.gridPoints):runBranching({...p,secondMoment:kind==='noise'});
   let pairedMC=null,pairedError=null;
   if(['recurrence','part2'].includes(kind)&&settings.compareMC===true&&r.profile.length){
    const runMc=kind==='part2'?part2McGain:runStudyMc;
    try{pairedMC=runMc(p,settings,r.profile.length);}catch(error){pairedError=error.message;}
   }
   const first=mc?nonlocalFirstEvent(p,p.fieldProfile.at(-1).x/2):r.path;
   const grid=r.profile??[];
   const probeIndex=p.injection.kind==='electron'?0:p.injection.kind==='hole'?grid.length-1:Math.floor(grid.length/2);
   const firstStep=r.firstSteps?.find(step=>step.step===1)?.values[probeIndex];
   const M=mc?r.statistics?.M:r.probe?.M;
   const F=mc?r.statistics?.F:r.moments?.F;
   const fieldDrop=p.fieldProfile.slice(1).reduce((sum,b,i)=>sum+(b.x-p.fieldProfile[i].x)*(b.field+p.fieldProfile[i].field)/2,0);
   const uniform=p.fieldProfile.every(f=>f.field===p.fieldProfile[0].field);
   const gain={...id,field_drop_V:fieldDrop,field_model:fieldModel,injection_kind:p.injection.kind,
    ...(mc?{mc_trials:r.diagnostics.trials,mc_completed_trials:r.diagnostics.completedTrials,mc_truncated_trials:r.diagnostics.truncatedTrials,
     mc_sum_gain:r.gainDistribution?.reduce((sum,row)=>sum+row.gain*row.count,0)??null}
     :{generation_weight_integral:r.probe?.weightIntegral??null,generation_weighted_gain_integral:r.probe?.weightedIntegral??null,
      recurrence_first_step_x_nm:firstStep?firstStep.x*1e9:null,recurrence_first_step_z:firstStep?.z??null}),
    ...(uniform?coefficientRow(models,p.fieldProfile[0].field):{}),Msim:M??null,MC_SE:r.statistics?.MStandardError??null,
    ...(kind==='part2'?{Me:r.probe?.Me??null,Mh:r.probe?.Mh??null,
     M_device:p.injection.kind==='generation'?M??null:null}:{}),
    Fsim:F??null,Fsim_SE:r.statistics?.FApproxStandardError??null,second_moment:r.statistics?.secondMoment??r.moments?.secondMoment??null,
    generation_weighted_second_integral:r.moments?.weightedIntegral??null,
    coefficient_provenance:[...new Set([...models.electron.rows,...models.hole.rows].map(r=>r.provenance??'unspecified'))].join(' + '),
    first_II_e:first?.electron?.eventProbability??null,first_II_h:first?.hole?.eventProbability??null,
    first_exit_e:first?.electron?.exitSurvival??null,first_exit_h:first?.hole?.exitSurvival??null,
    first_event_probe_x_nm:mc?c.sample.thickness_nm/2:first?.position==null?null:first.position*1e9,
    grid_points:r.diagnostics.gridPoints??p.gridPoints,status:r.status,
    ...(pairedMC?{M_MC_same_case:pairedMC.statistics?.M??null,MC_same_case_SE:pairedMC.statistics?.MStandardError??null,
     MC_same_case_status:pairedMC.status,MC_same_case_censored:pairedMC.diagnostics.truncatedTrials,
     MC_same_case_trials:pairedMC.diagnostics.trials,MC_same_case_completed:pairedMC.diagnostics.completedTrials,
     MC_same_case_seed:pairedMC.diagnostics.seed,
     MC_minus_recurrence:pairedMC.statistics&&finite(M)?pairedMC.statistics.M-M:null}:{})};
   if(kind==='recurrence'||kind==='noise')Object.assign(gain,recurrenceContext(c,p,models,fieldModel,settings));
   if(pairedMC?.batches)Object.assign(gain,{F_MC_same_case:pairedMC.statistics?.F??null,
    F_MC_same_case_SE:pairedMC.statistics?.FApproxStandardError??null});
   if(kind==='noise')Object.assign(gain,noiseGainLink(gain,gain.second_moment,reference));
   if(pairedError){gain.MC_same_case_status='missing_or_invalid_input';gain.MC_same_case_reason=pairedError;}
   gains.push(gain);
   const gen=(p.generationProfile??[]).map(q=>({x:q.x,y:q.weight}));
   const field=p.fieldProfile.map(q=>({x:q.x,y:q.field}));
   const positions=new Set((r.profile??[]).map(q=>q.x));
   if(mc){
    const width=field.at(-1).x,last=p.gridPoints-1;
    for(let i=0;i<last;i++)positions.add(width*i/last);
    positions.add(width);
   }
   const depth=new Map((r.profile??[]).map(q=>[q.x,q]));
   for(const x of [...positions].sort((a,b)=>a-b)){
    const E=interpolate(field,x);
    const row=depth.get(x);
    spatial.push({...id,x_nm:x*1e9,...coefficientRow(models,E),relative_free_pair_generation:interpolate(gen,x),
     Mpair:row?.Mpair??null,z:row?.z??null,y:row?.y??null,second_moment_pair:row?.secondMomentPair??null,Fpair:row?.Fpair??null,
     second_moment_electron:row?.secondMomentElectron??null,second_moment_hole:row?.secondMomentHole??null});
   }
   for(const row of r.iterations??[])iterations.push({...id,...row});
   for(const [carrier,path] of Object.entries(first??{}))if(path?.samples){
    for(const row of path.samples)paths.push({...id,carrier,x_nm:row.x*1e9,distance_nm:row.distance*1e9,work_eV:row.workEv,enabled_per_m:row.enabledCoefficient,
      event_mass:row.eventMass,pdf_per_m:row.pdf,cdf:row.cdf,survival:row.survival,exit_survival:path.exitSurvival});
   }
   for(const row of r.gainDistribution??[])distributions.push({...id,...row});
   for(const row of (mc?r.batches:pairedMC?.batches)??[])mcBatches.push({...id,...row});
   diagnostics.push({...id,...r.diagnostics,status:r.status});
  }catch(err){
   gains.push({...id,Msim:null,Fsim:null,status:err.message});
   diagnostics.push({...id,status:'missing_or_invalid_input',reason:err.message});
  }
 }
 return {gains,spatial,diagnostics,iterations,paths,distributions,mcBatches};
}
function compare(rows,gains,settings){
 const byCase=new Map(gains.map(r=>[gkey(r),r]));
 const grouping=r=>JSON.stringify([r.sample_id,r.wavelength_nm]);
 const ref=new Map(gains.filter(r=>r.bias_V===settings.referenceV&&r.Msim>0).map(r=>[grouping(r),r.Msim]));
 const ids=new Set(rows.map(gkey));
 const joined=rows.map(r=>{
  const sim=byCase.get(gkey(r)),Msim=sim?.Msim??null,Mexp=r.Mexp;
  const matches=(r.temperature_K===undefined||r.temperature_K===settings.matchTemperatureK)&&(r.optical_power_W===undefined||r.optical_power_W===settings.matchOpticalPowerW);
  const computedRatio=Msim!==null&&ref.has(grouping(r))?Msim/ref.get(grouping(r)):null;
  return {...sim,...r,Msim,simulation_status:sim?.status??'no_matching_model_condition',Fsim:sim?.Fsim??null,sim_ratio:computedRatio,
   comparison_status:matches?'matched_input_conditions':'simulation_temperature_or_power_not_confirmed',
   difference:matches&&Mexp!==null&&Msim!==null?Msim-Mexp:null,
   ratio_difference:matches&&settings.compareRelative===true&&r.eqe_ratio!==null&&computedRatio!==null?computedRatio-r.eqe_ratio:null,
   relative_comparison:settings.compareRelative===true?'assumed_constant_primary':'not_selected'};
 });
 return [...joined,...gains.filter(r=>!ids.has(gkey(r)))];
}
function study5(cases,tables,settings){
 const material=settings.materialId;
 const models=coefficientModel(tables,material);
 const from=number(settings.fieldMin??1e7,'최소 전계',0,true),to=number(settings.fieldMax??5e7,'최대 전계',from,true);
 const rate=evaluateRates(tables,material,settings);
 const coeff=[];
 if(Object.keys(models).length)for(let i=0;i<=200;i++){
  const E=from+(to-from)*i/200,r=coefficientRow(models,E,settings.equivalentBulk===true);
  coeff.push({...r,alpha_per_cm:r.alpha_per_m===null?null:r.alpha_per_m*.01,beta_per_cm:r.beta_per_m===null?null:r.beta_per_m*.01,series:material});
 }
 const ganCurves=[];
 let rateReference=[];
 if(settings.ganReference===true){
  const dirs=[['GaN-GammaA','GammaA'],['GaN-GammaM','GammaM']];
  for(const [id,direction] of dirs){
   const m=coefficientModel(tables,id);
   for(let i=0;i<=300&&m.electron&&m.hole;i++){
    const inverse=2.5+3*i/300,E=1e9/inverse,row=coefficientRow(m,E);
    for(const [species,value] of [['electron',row.alpha_per_m],['hole',row.beta_per_m]]){
     if(value!==null)ganCurves.push({field_V_per_m:E,inverse_field_1e7_cm_V:inverse,coefficient_per_cm:value/100,
      material_id:id,carrier:species,coefficient_per_m:value,
      series:direction+'_'+species+' · Table II 계산',provenance:'literature',source:'DOI '+ganReferences.doi+' · Table II'});
    }
   }
  }
  rateReference=ganReferences.rate.map(r=>({...r,series:'GaN '+r.carrier+' · 원문 평균선',provenance:'figure_digitized',
   source:'DOI '+ganReferences.doi+' · PDF p.7 Fig. 6/7',source_sha256:ganReferences.sha256}));
  const models=new Map(dirs.map(([id,dir])=>[dir,coefficientModel(tables,id)]));
  for(const r of ganReferences.coefficients){
   const [dir,carrier]=r.series.split('_'),value=models.get(dir)?.[carrier]?.value(r.field_V_per_m)??null;
   const calc=value===null?null:value/100;
   ganCurves.push({...r,series:r.series+' · 원문 선',model_at_reference_per_cm:calc,
    relative_difference:calc===null||!(r.coefficient_per_cm>0)?null:(calc-r.coefficient_per_cm)/r.coefficient_per_cm,
    provenance:'figure_digitized',source:'DOI '+ganReferences.doi+' · Fig. 12'});
  }
 }
 const bias=[],spatial=[],diagnostics=[];
 for(const c of cases.filter(c=>!settings.sampleId||c.sample.sample_id===settings.sampleId)){
  const id=identification(c);
  try{
   const f=fieldProfile(c.fields,c.sample.thickness_nm,c.bias);
   const m=coefficientModel(tables,c.sample.material_id??material);
   if(!Object.keys(m).length)throw Error('해당 시료의 계수 입력이 없습니다.');
   const uniform=f.profile.every(p=>p.field===f.profile[0].field);
   for(const p of f.profile)spatial.push({...id,x_nm:p.x*1e9,...coefficientRow(m,p.field)});
   bias.push({...id,...(uniform?coefficientRow(m,f.profile[0].field,settings.equivalentBulk===true):{coefficient_status:'nonuniform_use_spatial'}),field_model:f.model});
  }catch(e){diagnostics.push({...id,status:e.message});}
 }
 return {RateVsEnergy:[...rate.spectrum,...rateReference],RateStates:rate.states,CoefficientVsField:coeff,CoefficientVsBias:bias,SpatialProfiles:spatial,Diagnostics:diagnostics,GaNFig12:ganCurves};
}
function study6(cases,tables,settings,measured,provenance,series){
 const mode=settings.part2Mode??'both';
 const distanceUnit=settings.firstDistanceUnit??'nm',densityUnit=settings.firstDensityUnit??'m';
 if(!['both','first','gain'].includes(mode)||!['nm','um'].includes(distanceUnit)||!['m','um'].includes(densityUnit))
  throw Error('첫 이온화 계산 범위와 표시 단위를 확인하세요.');
 const first=mode==='gain'?{rows:[],diagnostics:[]}:studyFirstIonization(cases,tables,settings);
 const sim=mode==='first'?{gains:[],spatial:[],iterations:[],diagnostics:[]}:simulate(cases,tables,settings,'part2');
 const reference=mode!=='first'&&settings.ganPart2Reference==='gain'?
  ganPart2GainReference.filter(ref=>cases.some(c=>c.sample.sample_id===ref.sample_id&&c.bias===ref.bias_V)): [];
 const xKey=settings.reverseBiasMagnitude===true?'reverse_bias_V':'bias_V';
 const relative=settings.compareRelative===true;
 const gains=compare(measured,sim.gains,settings).map(r=>{
  const ref=reference.find(ref=>r.sample_id===ref.sample_id&&r.bias_V===ref.bias_V);
  const comparable=!r.comparison_status||r.comparison_status==='matched_input_conditions';
  return {...r,reverse_bias_V:Math.abs(r.bias_V),M_reference:ref?.M_reference??null,
   M_plotted:comparable?r.Msim:null,M_MC_plotted:comparable?r.M_MC_same_case??null:null,
   MC_plot_SE:comparable?r.MC_same_case_SE??null:null,sim_ratio_plotted:comparable&&relative?r.sim_ratio??null:null,
   ...(ref?{M_reference_source:part2Source+' · PDF 9 Fig. 7 재귀선 판독'}:{})};
 });
 const diagnostics=[...first.diagnostics,...sim.diagnostics,
  {record:'FBMC',status:'fbmc_input_required',detail:'재료별 Eₙ(k), 전자·정공 포논 산란율, 상태별 충격이온화율과 자손 상태, 밴드 간 전이, 소자 전계 및 주입 경계가 필요합니다.'}];
 const inputs=[...Object.entries(tables).flatMap(([table,rows])=>rows.map(row=>({table,...row}))),
  ...Object.entries(settings).map(([key,value])=>({table:'Settings',setting:key,value}))];
 const sources=[...provenance];
 if(first.rows.some(row=>row.provenance==='figure_digitized'))sources.push({table:'FirstIonization',provenance:'figure_digitized',
  source:part2Source+' · PDF 8 Fig. 6',method:'PDF 벡터 선 중심 판독',
  source_sha256:first.rows.find(row=>row.source_sha256).source_sha256});
 if(reference.length)sources.push({table:'GainVsBias',source:part2Source+' · PDF 9 Fig. 7 재귀선 판독',
  provenance:'figure_digitized',source_sha256:part2SourceHash});
 const sheets={FirstIonization:first.rows,GainVsBias:gains,Spatial:sim.spatial,Inputs:inputs,Sources:sources,Diagnostics:diagnostics,
  Measurements:measured.map(r=>({...r,reverse_bias_V:Math.abs(r.bias_V)})),Iterations:sim.iterations};
 const conditionBy=['sample_id','bias_V','wavelength_nm'];
 const distance='plot_distance_'+distanceUnit,density=densityUnit==='um'?'pdf_per_um':'pdf_per_m';
 const charts=[chart('FirstIonization','첫 이온화 확률밀도',distance,[density],['series'],{conditionBy,legendGroupOnly:true}),
  chart('FirstIonization','첫 이온화 누적 확률',distance,['cdf'],['series'],{conditionBy,legendGroupOnly:true}),
  chart('GainVsBias','전압별 평균 증배',xKey,['M_plotted','Mexp','M_reference'],series,{logY:settings.gainLog===true}),
  chart('Measurements','실측 EQE',xKey,['eqe_percent'],series),
  chart('GainVsBias','기준 전압 대비 응답',xKey,relative?['eqe_ratio','sim_ratio_plotted']:['eqe_ratio'],series),
  chart('Spatial','깊이별 쌍 증배','x_nm',['Mpair'],conditionBy),
  chart('Iterations','재귀 수렴','step',['M'],conditionBy)];
 if(settings.compareMC===true)
  charts.push(chart('GainVsBias','동일 조건의 재귀와 RPL-MC',xKey,['M_plotted','M_MC_plotted'],series,{
   logY:settings.gainLog===true,errorBy:{M_MC_plotted:'MC_plot_SE'}}));
 return {sheets,charts};
}
export function runStudy(request){
 const {section,settings={}}=request;
 integer(section,'기획안 항목',1,6);
 validateTables(request.tables);
 const tables=Object.fromEntries(Object.entries(request.tables).map(([name,rows])=>[name,rows.map(r=>Object.fromEntries(Object.entries(r).filter(([,v])=>v!==null&&v!=='')))]));
 const samples=sampleMap(tables.Samples??[]);
 const measured=measurements(tables,settings,samples).filter(r=>!settings.sampleId||r.sample_id===settings.sampleId||section===1);
 const cases=deviceCases(tables,samples,measured,settings);
 const provenance=Object.entries(tables).flatMap(([name,rows])=>rows.filter(r=>sourceFields.some(k=>r[k])).map(r=>({table:name,...r})));
 let sheets={Measurements:measured,Provenance:provenance},charts=[],trace=[traces.current];
 const series=['sample_id','wavelength_nm','temperature_K','optical_power_W'];
 if(section===1){
  sheets.SelectionGains=measured.filter(r=>['electron','hole'].includes(r.injection_type));
  sheets.Coefficients=series1(sheets.SelectionGains,cases,settings);
  trace.push('선택 주입 국소 역산 Δ=ln(Mₑ/Mₕ)/W, α=Δ·(Mₑ−1)/(Mₑ−Mₕ), β=Δ·(Mₕ−1)/(Mₑ−Mₕ), k=β/α. 두 이득이 같을 때는 연속 극한을 사용합니다.');
  charts=[chart('SelectionGains','전자·정공 주입 증배','bias_V',['M_selection'],series),
   chart('SelectionGains','순광전류밀도','bias_V',['net_J_A_cm2'],series),
   chart('SelectionGains','순광전류','bias_V',['Iph_A'],series),
   chart('Coefficients','국소 이온화 계수','bias_V',['alpha_per_m','beta_per_m'],series),
   chart('Coefficients','이온화 계수비','bias_V',['k'],series)];
  if(settings.fitNonlocal===true||settings.fitRoundTrip===true){
   try{
    const roundTrip=settings.fitRoundTrip===true;
    if(roundTrip&&settings.fitNonlocal===true)throw Error('실측 비국소 적합과 정방향 재귀 A 복원 중 하나를 선택하세요.');
    const fit=roundTrip?runAmplitudeRoundTrip(cases,tables,settings):fitSelectiveGain(sheets.SelectionGains,cases,tables,settings);
    Object.assign(sheets,{Fit:fit.summary,FitLaws:fit.lawRows,FitConditions:fit.report,FitSpatial:fit.spatial,FitRecurrence:fit.check});
    const fitSeries=['sample_id','wavelength_nm','temperature_K','optical_power_W'];
    charts.unshift(chart('FitConditions',roundTrip?'정방향 증배와 복원 후 증배':'실측 증배와 복원 후 증배','bias_V',
     ['Me_sim','Mh_sim','Me_observed','Mh_observed'],fitSeries,{pointsBy:['Me_observed','Mh_observed']}),
     chart('FitConditions','복원 후 증배 잔차','bias_V',['Me_residual','Mh_residual'],fitSeries),
     chart('FitSpatial','복원 계수 α·β','x_nm',['alpha_per_m','beta_per_m'],[...fitSeries,'bias_V']),
     chart('FitSpatial','복원 계수비 k','x_nm',['k'],[...fitSeries,'bias_V']),
     chart('FitSpatial','복원 후 깊이별 증배','x_nm',['Mpair'],[...fitSeries,'bias_V']));
   }catch(e){sheets.Fit=[{status:'missing_or_invalid_input',reason:e.message}];}
   trace.push('정방향 재귀 또는 실측의 Mₑ·Mₕ와 재계산한 증배의 제곱 잔차로 A를 조정합니다. 검증용 행은 목적함수에서 제외합니다.',
    traces.law,traces.recursion,'경계 주입 증배는 Mₑ=(z(0)+1)/2, Mₕ=(y(W)+1)/2입니다.');
  }
 }else if(section<=4){
  const sim=simulate(cases,tables,settings,section===2?'mc':section===3?'recurrence':'noise',
   section===4?indexRecurrenceReference(request.recurrenceReference):undefined);
  sheets={...sheets,Gains:compare(measured,sim.gains,settings),Coefficients:sim.spatial.map(r=>({sample_id:r.sample_id,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,x_nm:r.x_nm,field_V_per_m:r.field_V_per_m,alpha_per_m:r.alpha_per_m,beta_per_m:r.beta_per_m,k:r.k,electron_definition:r.electron_definition,hole_definition:r.hole_definition})),
   Spatial:sim.spatial,Diagnostics:sim.diagnostics,Iterations:sim.iterations,FirstEvent:sim.paths,GainDistribution:sim.distributions};
  if(section===2||section===3&&settings.compareMC===true)sheets.MCBatches=sim.mcBatches;
  trace.push(traces.law,section===2?traces.mc:traces.recursion);
  const gainCharts=section===3?[
   chart('Gains','전압별 모델 증배','bias_V',['Msim'],series,{yLabel:'모델 증배 (M_sim)',
    emptyMessage:'모델 증배 (M_sim) 결과가 없습니다. 전계·계수와 수렴 상태를 확인하세요.'}),
   chart('Gains','전압별 실측 증배','bias_V',['Mexp'],series,{yLabel:'실측 증배 (M_exp)',points:true,
    emptyMessage:'실측 증배 (M_exp) 결과가 없습니다. 동일 조건의 광·암·일차전류를 확인하세요.'})
  ]:[chart('Gains','전압별 증배','bias_V',['Msim','Mexp'],series,section===2?{errorBy:{Msim:'MC_SE'}}:{})];
  charts=[...gainCharts,
   chart('Measurements','실측 EQE','bias_V',['eqe_percent'],series),
   chart('Gains','기준 전압 대비 응답','bias_V',settings.compareRelative===true?['eqe_ratio','sim_ratio']:['eqe_ratio'],series),
   chart('Spatial','깊이별 전계','x_nm',['field_V_per_m'],['sample_id','bias_V','wavelength_nm']),
   chart('Spatial','깊이별 자유쌍 생성','x_nm',['relative_free_pair_generation'],['sample_id','bias_V','wavelength_nm']),
   chart('FirstEvent','첫 이온화 누적 확률','distance_nm',['cdf'],['sample_id','bias_V','wavelength_nm','carrier']),
   chart('Spatial','공간 계수','x_nm',['alpha_per_m','beta_per_m'],['sample_id','bias_V','wavelength_nm'])];
  if(section===3&&settings.compareMC===true)charts.push(chart('Gains','같은 조건의 재귀와 MC','bias_V',['Msim','M_MC_same_case'],series,{
   errorBy:{M_MC_same_case:'MC_same_case_SE'}}));
  if(section!==2)charts.push(chart('Spatial','위치별 쌍 증배','x_nm',['Mpair'],['sample_id','bias_V','wavelength_nm']),
   chart('Iterations','재귀 수렴','step',['M'],['sample_id','bias_V','wavelength_nm']));
  else charts.push(chart('GainDistribution','MC 증배 분포','gain',['probability'],['sample_id','bias_V','wavelength_nm']));
  if(section===4){
   const permitted=new Set(measured.map(r=>r.measurement_id).filter(Boolean));
   const spectra=settings.sampleId?(tables.Noise??[]).filter(r=>permitted.has(r.measurement_id)):(tables.Noise??[]);
   const noise=measuredNoise(measured,spectra,settings,tables.Response??[]);
   sheets.NoisePSD=noise.curves;sheets.NoiseMeasured=noise.points;sheets.NoiseBandAverages=noise.bands;
   const measuredCount=noise.points.filter(row=>finite(row.Fexp)).length;
   if(!measuredCount){
    const reasons=[];
    if(!spectra.length)reasons.push('시료·전압·파장과 연결할 주파수별 광·암 ASD 자료를 Noise에 넣으세요.');
    if(!measured.some(row=>row.measurement_id&&finite(row.Iph_A)&&finite(row.Mexp)))
     reasons.push('Measurements에 같은 측정 ID의 광·암·일차 전류를 입력하세요. 전류밀도라면 시료 면적도 필요합니다.');
    if(!(finite(settings.noiseMinHz)&&finite(settings.noiseMaxHz)&&settings.noiseMinHz>=0&&settings.noiseMaxHz>settings.noiseMinHz))
     reasons.push('PSD가 유효한 주파수 평균 하한과 상한을 지정하세요.');
    sheets.Diagnostics.push({status:'missing_measured_noise',reason:reasons.join(' ')||'반복별 광·암 PSD의 대역 포함 여부와 차감값을 확인하세요.'});
   }
   sheets.NoiseVsGain=[...sim.gains.map(r=>({...r,M:r.Msim,F:r.Fsim,series:'증배 모델 · '+r.sample_id,curve_kind:'model'})),
     ...noise.points.map(r=>({...r,M:r.Mexp,F:r.Fexp,error:r.Fexp_SE,series:'실측 · '+r.sample_id,curve_kind:'measured'}))];
   const referenceSource='McIntyre 국소 순수 전자 주입식 · Tao et al. 2024 Fig. 7, DOI 10.1021/acsphotonics.4c01343';
   if(settings.noiseLocalReference===true){
    const maxM=settings.noiseMqwReference===true?15:Math.max(20,...sheets.NoiseVsGain.map(r=>r.M).filter(finite));
    const M=Array.from({length:101},(_,i)=>Math.exp((i/100)*Math.log(maxM)));
    for(const k of [0,.05,.1,.2,.5,1])for(const gain of M){
     const F=k*gain+(1-k)*(2-1/gain);
     if(settings.noiseMqwReference===true&&F>6)continue;
     sheets.NoiseVsGain.push({M:gain,F,k,series:'국소 참조 · k='+k,source:referenceSource,provenance:'literature_equation',curve_kind:'local_reference'});
    }
   }
   if(settings.noiseMqwReference===true){
    sheets.NoiseVsGain.push(...mqwNoiseReference());
    sheets.NoisePaperComparison=mqwNoiseComparison(sim.gains);
    sheets.Diagnostics.push({status:'conditional_figure_comparison',reason:'QW40 455 nm 전자 주입 모델과 원문 판독점을 비교합니다. 780 nm 혼합 주입·벌크 비교점은 원문 판독이며 독립 계산에는 해당 시료의 전계·생성·계수 조건이 필요합니다.'});
   }
   sheets.NoiseKComparison=noise.points.filter(r=>samples.get(r.sample_id)?.injection_type==='electron').map(r=>{
    const b=sim.gains.find(x=>gkey(x)===gkey(r)),M=r.Mexp;
    const base=M>1?2-1/M:null,den=M>1?(M-1)**2/M:null;
    const raw=r.Fexp!=null&&den>0?(r.Fexp-base)/den:null;
    const k=Number.isFinite(raw)?raw:null;
    const modelK=b?.electron_definition==='local'&&b.hole_definition==='local'&&r.temperature_K===(settings.matchTemperatureK??null)&&
     r.optical_power_W===(settings.matchOpticalPowerW??null)?b.k:null;
    return {...r,local_zero_k_F:base,k_noise:k,k_coefficients:modelK,
     k_difference:k!==null&&modelK!=null?k-modelK:null,
     status:k===null?'실측 F와 M>1 필요':k<0||k>1?'국소 전자 주입식의 0≤k≤1 범위 밖':'국소 모델의 유효 k',
     source:referenceSource};
   });
   const obs=new Map(measured.map(r=>[JSON.stringify([gkey(r),r.temperature_K??null,r.optical_power_W??null]),r]));
   sheets.Mechanisms=(tables.Alternative??[]).filter(a=>!settings.sampleId||a.sample_id===settings.sampleId).map(a=>{
    const r=obs.get(JSON.stringify([gkey(a),a.temperature_K??null,a.optical_power_W??null]));
    const b=sim.gains.find(x=>gkey(x)===gkey(a));
    const compatible=(a.temperature_K??null)===(settings.matchTemperatureK??null)&&(a.optical_power_W??null)===(settings.matchOpticalPowerW??null);
    return {...a,Mexp:r?.Mexp??null,Msim:compatible?b?.Msim??null:null,
     alternative_residual:finite(r?.Mexp)&&finite(a.prediction)?a.prediction-r.Mexp:null,
     ionization_residual:compatible&&finite(r?.Mexp)&&finite(b?.Msim)?b.Msim-r.Mexp:null,
     status:!r?'일치하는 실측 조건 없음':compatible?'사용자 제공 비교 모델':'충격이온화 모델의 온도 또는 광파워가 다릅니다.'};
   });
   sheets.DarkJV=tables.DarkJV??[];
   trace.push(traces.noise,traces.psd,'대체 모델의 gain은 사용자가 제공한 독립 예측이며, calibration/holdout과 잔차를 각각 기록합니다.');
   charts.unshift(chart('NoiseVsGain','초과잡음 대 증배','M',['F'],['series','wavelength_nm','temperature_K','optical_power_W'],{error:'error'}),
    chart('NoisePSD','광·암 잡음 전력과 차이','frequency_Hz',['Slight_A2_Hz','Sdark_A2_Hz','delta_A2_Hz'],['measurement_id','repeat'],{logX:true,band:[settings.noiseMinHz,settings.noiseMaxHz]}));
   charts.push(chart('NoiseKComparison','잡음 유효 k와 계수비','bias_V',['k_noise','k_coefficients'],series));
   if(sheets.NoisePaperComparison)charts.push(chart('NoisePaperComparison','Fig. 7 · 같은 M에서 F 잔차','M',['F_residual'],['sample_id'],{points:true}));
   charts.push(chart('Mechanisms','충격이온화와 대체 모델','bias_V',['Mexp','Msim','prediction'],['sample_id','model','split']),
    chart('Mechanisms','모델 잔차','bias_V',['ionization_residual','alternative_residual'],['sample_id','model','split']));
  }
 }else if(section===5){
  sheets={...study5(cases,tables,settings),Inputs:Object.entries(tables).flatMap(([table,rows])=>rows.map(r=>({table,...r}))),Sources:provenance};
  trace=[traces.law,'WII(ε) = W₀ · max[(ε−Eth)/(1 eV),0]ᵖ. 율 표는 양수 구간에서 로그 보간하고 0을 포함하면 선형으로 보간합니다. 표 밖은 비워 둡니다.',
   '균일 전계 등가 변환을 선택하면 d=Eth/E, a_bulk,eq=1/(d+1/a_enabled). 기존 bulk에는 변환을 적용하지 않습니다.'];
  charts=[chart('GaNFig12','GaN Part I Fig. 12 · 보고식과 원문','inverse_field_1e7_cm_V',['coefficient_per_cm'],['series'],{logY:true}),chart('RateVsEnergy','운동에너지별 이온화율','energy_eV',['rate_s_inv'],['series'],{logY:true}),
   chart('RateStates','밴드와 k 상태별 율','energy_eV',['rate_s_inv'],['series'],{logY:true,points:true}),
   chart('CoefficientVsField','전계별 계수','field_V_per_m',['alpha_per_m','beta_per_m','alpha_equivalent_bulk_per_m','beta_equivalent_bulk_per_m'],['series'],{logY:true}),
   chart('CoefficientVsField','역전계별 계수','inverse_field_1e7_cm_V',['alpha_per_cm','beta_per_cm'],['series'],{logY:true}),
   chart('CoefficientVsField','전계별 계수비','field_V_per_m',['k'],['series']),
   chart('CoefficientVsBias','전압별 계수','bias_V',['alpha_per_m','beta_per_m','alpha_equivalent_bulk_per_m','beta_equivalent_bulk_per_m'],series),
   chart('CoefficientVsBias','전압별 계수비','bias_V',['k'],series),
   chart('SpatialProfiles','비균일 전계의 깊이별 계수','x_nm',['alpha_per_m','beta_per_m'],['sample_id','bias_V'])];
 }else{
  ({sheets,charts}=study6(cases,tables,settings,measured,provenance,series));
  trace.push(traces.law,'균일 전계에서 d = Eth/E. h = a(E)·S, CDF = 1−S, 사건확률과 경계 탈출확률의 합은 1입니다.',
   traces.recursion,traces.mc,'원문 Fig. 6 판독 곡선과 Fig. 7 재귀선 판독점의 역할은 참조 비교입니다.');
 }
 return {model:'pbs_study',section,input:structuredClone(request),status:'study_results',tables:sheets,charts,trace,
  assumptions:['실측 또는 독립 입력이 비어 있는 결과는 값 대신 상태를 표시합니다.','현재 PbS 증배는 사용자가 지정한 계수 기반 1D 완전 수집 모델입니다.','문헌 보고값, 그림 판독값, 가정값은 입력 출처를 유지합니다.']};
}
