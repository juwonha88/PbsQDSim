import {responseExamples} from '../web/response-presets.mjs';

export function studyPreset(name){
 const settings={referenceV:-15,wavelengthNm:1550,materialId:'PbS-user',gridPoints:201,refine:true,gridTolerance:.001,
  trials:10000,seed:20261124,fieldMin:1e7,fieldMax:5e7};
 if(name==='blank')return {tables:{Samples:[],Measurements:[]},settings};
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
 if(name==='assumed'){
  const material_id='PbS-assumed',source='기획안 5(b,c) 및 기존 11번 교육용 입력',provenance='assumed';
  const Samples=[400,800].map(thickness_nm=>({sample_id:'가정-'+thickness_nm,thickness_nm,material_id,injection_type:'internal_pair'}));
  const Field=Samples.flatMap(({sample_id})=>[-5,-10,-15,-20].map(bias_V=>({sample_id,bias_V,field_model:'terminal_voltage_assumption',source,provenance})));
  const Generation=Field.map(({sample_id,bias_V})=>({sample_id,bias_V,wavelength_nm:1550,generation_model:'uniform',source,provenance}));
  const Ionization=['electron','hole'].map((carrier,i)=>({material_id,carrier,A_per_m:i?2e5:2e6,Ecrit_V_per_m:4e7,exponent:1.5,
    threshold_eV:1.2,coefficient_definition:'enabled',source,provenance}));
  const RateLaw=[{material_id,carrier:'electron',W0_s_inv:1e12,threshold_eV:1.2,exponent:2,energy_min_eV:0,energy_max_eV:4,
   energy_reference:'전도대 최저점부터의 운동에너지',source,provenance}];
  return {tables:{Samples,Field,Generation,Ionization,RateLaw},settings:{...settings,materialId:material_id}};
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
