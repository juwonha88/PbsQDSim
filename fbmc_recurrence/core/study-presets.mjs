import {responseExamples} from '../web/response-presets.mjs';
import {branchingExamples,ganBranchingFixture} from '../web/branching-presets.mjs';
import {mqwNoiseInputs} from './study-noise-reference.mjs';

function part2Preset(name,settings){
 const material_id='GaN-Part-II-GammaA',source='DOI 10.1063/1.3213364 · PDF 8 Table II',provenance='literature';
 const law=ganBranchingFixture();
 const Ionization=['electron','hole'].map(carrier=>{
  const {A,Ecrit,exponent,thresholdEv}=law[carrier];
  return {material_id,carrier,A_per_m:A,Ecrit_V_per_m:Ecrit,exponent,threshold_eV:thresholdEv,
   coefficient_definition:'enabled',source,provenance};
 });
 const fig6=name==='gan-part2-first',sample_id=fig6?'GaN-4MVcm':'GaN-Ref-A',
  thickness_nm=fig6?800:460;
 const Samples=[{sample_id,material_id,thickness_nm,injection_type:'electron',source,provenance}];
 const Field=fig6?[0,800].map(x_nm=>({sample_id,bias_V:-320,x_nm,field_V_per_m:4e8,
  source:'DOI 10.1063/1.3213364 · PDF 8 Fig. 6 균일 전계와 ±0.4 µm 표시 범위',provenance}))
  :branchingExamples().filter(example=>['gan_fig7_80v','gan_fig7_88v'].includes(example.id)).flatMap(example=>
   example.input.fieldProfile.map(({x,field})=>({sample_id,bias_V:example.id.includes('80v')?-80:-88,x_nm:x*1e9,
    field_V_per_m:field,source:'DOI 10.1063/1.3213364 · PDF 3 Fig. 1 전계 판독',provenance:'figure_digitized'})));
 return {tables:{Samples,Field,Ionization},settings:{...settings,materialId:material_id,gridTolerance:.005,
  part2Mode:fig6?'first':'gain',ganPart2Reference:fig6?'first':'gain',
  ...(fig6?{firstStartNm:400,firstSigned:true,firstDistanceUnit:'um',firstDensityUnit:'um'}:{reverseBiasMagnitude:true,gainLog:true})}};
}

export function studyPreset(name){
 const settings={referenceV:-15,wavelengthNm:1550,materialId:'PbS-user',gridPoints:201,refine:true,gridTolerance:.001,
  trials:10000,seed:20261124,fieldMin:1e7,fieldMax:5e7};
 if(name==='blank')return {tables:{Samples:[],Measurements:[]},settings};
 if(name==='mqw-noise'){
  const tables=mqwNoiseInputs();
  return {tables,settings:{...settings,materialId:tables.Samples[0].material_id,wavelengthNm:455,gridPoints:101,
   noiseLocalReference:true,noiseMqwReference:true,gridTolerance:.005}};
 }
 if(['gan-part2-first','gan-part2-gain'].includes(name))return part2Preset(name,settings);
 if(name==='eqe'){
  const Samples=[{sample_id:'FPA-S-A',ligand:'FPA-S'},{sample_id:'FPA-S-B',ligand:'FPA-S'},{sample_id:'OLA',ligand:'OLA'}];
  const ids=['FPA-S-A','FPA-S-B','OLA'];
  const Measurements=responseExamples().filter(e=>e.id.startsWith('slide_eqe')).flatMap(e=>{
   const index=Number(e.id.split('_')[2]);
   return e.input.conditions.map(r=>({sample_id:ids[index],bias_V:r.biasV,wavelength_nm:e.input.wavelengthNm,eqe_percent:r.eqePercent,
    provenance:'figure_digitized',source:'데이터 set.pptx',slide:1,panel:'image'+(index+2)+'.emf'}));
  });
  return {tables:{Samples,Measurements},settings};
 }
 if(name==='selective'){
  const Samples=[{sample_id:'FPA-S-E',ligand:'FPA-S',injection_type:'electron'},{sample_id:'FPA-S-H',ligand:'FPA-S',injection_type:'hole'}];
  const source='Drive 기획안 1번 오른쪽 Electron/Hole 전류밀도 그림 · 로그축 픽셀 판독';
  const Measurements=[[-20,6.2e-6,1.0e-6],[-15,4.7e-6,5.3e-7],[-10,2.9e-6,3.3e-7],[-5,8.4e-7,1.4e-7]].flatMap(([bias_V,e,h])=>
   Samples.map(({sample_id},i)=>({sample_id,bias_V,light_J_A_cm2:i?h:e,source,provenance:'figure_digitized',panel:'Electron/Hole magnitude'})));
  return {tables:{Samples,Measurements},settings:{...settings,referenceV:-5,electronSampleId:'FPA-S-E',holeSampleId:'FPA-S-H',
   assumeDark:true,electronDarkFactor:20,holeDarkFactor:5}};
 }
 if(name==='selective-check'){
  const source='국소 역산 검산용 가정값',provenance='assumed';
  const Samples=['electron','hole'].map((injection_type,i)=>({sample_id:i?'검산-H':'검산-E',injection_type,
   thickness_nm:800,source,provenance}));
  const Field=Samples.flatMap(({sample_id})=>[-20,-10].map(bias_V=>({sample_id,bias_V,active_layer_voltage_V:-bias_V,source,provenance})));
  const Measurements=Field.map(({sample_id,bias_V})=>{
   const gain=sample_id==='검산-E'?(bias_V===-20?3:2):(bias_V===-20?1.5:1.25);
   return {sample_id,bias_V,wavelength_nm:1550,light_current_A:(gain+1)*1e-6,dark_current_A:1e-6,
    primary_current_A:1e-6,source,provenance};
  });
  return {tables:{Samples,Field,Measurements},settings:{...settings,electronSampleId:'검산-E',holeSampleId:'검산-H',localInverse:true}};
 }
 if(name==='amplitude-roundtrip'){
  const {tables,settings:base}=studyPreset('recurrence-pbs');
  const original=tables.Samples[0],ids=['검산-E','검산-H'],biases=[-10,-15,-20];
  const Samples=['electron','hole'].map((injection_type,i)=>({...original,sample_id:ids[i],injection_type}));
  const Field=ids.flatMap(sample_id=>tables.Field.filter(r=>r.sample_id===original.sample_id&&biases.includes(r.bias_V)).map(r=>({...r,sample_id})));
  return {tables:{Samples,Field,Ionization:tables.Ionization},settings:{...base,
   electronSampleId:ids[0],holeSampleId:ids[1],fitRoundTrip:true,fitHoldoutBiasV:-20,fitGridPoints:41,
   fitElectronInitialA:1.4e6,fitHoleInitialA:3e5}};
 }
 if(['assumed','mc-pbs','recurrence-pbs','noise-pbs','rates-pbs','pbs-part2'].includes(name)){
  const material_id='PbS-assumed',source='기획안 5(b,c) 및 기존 11번 교육용 입력',provenance='assumed';
  const Samples=[400,800].map(thickness_nm=>({sample_id:'가정-'+thickness_nm,thickness_nm,material_id,injection_type:'internal_pair'}));
  const Field=Samples.flatMap(({sample_id})=>[-5,-10,-15,-20].map(bias_V=>({sample_id,bias_V,field_model:'terminal_voltage_assumption',source,provenance})));
  const Generation=Field.map(({sample_id,bias_V})=>({sample_id,bias_V,wavelength_nm:1550,generation_model:'uniform',source,provenance}));
  const Ionization=['electron','hole'].map((carrier,i)=>({material_id,carrier,A_per_m:i?2e5:2e6,Ecrit_V_per_m:4e7,exponent:1.5,
    threshold_eV:1.2,coefficient_definition:'enabled',source,provenance}));
  const RateLaw=[{material_id,carrier:'electron',W0_s_inv:1e12,threshold_eV:1.2,exponent:2,energy_min_eV:0,energy_max_eV:4,
   energy_reference:'전도대 최저점부터의 운동에너지',source,provenance}];
  const tables=name==='rates-pbs'?{Samples,Field,Ionization,RateLaw}:{Samples,Field,Generation,Ionization};
  if(name==='assumed')tables.RateLaw=RateLaw;
  return {tables,settings:{...settings,materialId:material_id}};
 }
 if(name==='gan'){
  const source='Bertazzi et al. 2009 DOI 10.1063/1.3213363 · Table II, 300 K, tunneling included';
  const Ionization=[['GaN-GammaA','electron',2.0496e6,1.27e7,1.07],['GaN-GammaA','hole',2.0415e6,9.141e6,1.41],
   ['GaN-GammaM','electron',1.127e6,1.132e7,1],['GaN-GammaM','hole',1.514e6,8.179e6,1.615]].map(([material_id,carrier,A,Ecrit,exponent])=>({
    material_id,carrier,A_per_m:A*100,Ecrit_V_per_m:Ecrit*100,exponent,coefficient_definition:'bulk',source,provenance:'literature'}));
  return {tables:{Ionization},settings:{...settings,materialId:'GaN-GammaA',fieldMin:1e9/5.5,fieldMax:4e8,ganReference:true}};
 }
 throw Error('등록된 예제 ID가 아닙니다.');
}
