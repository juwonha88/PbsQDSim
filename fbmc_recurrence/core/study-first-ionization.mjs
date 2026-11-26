import {checkCoefficientApplicability,coefficientModel,fieldProfile} from './study-fields.mjs';
import {nonlocalFirstEvent} from './nonlocal.mjs';
import {integer,number} from './branching-kernel.mjs';
import {ganPart2Reference} from './study-gan-part2-reference.mjs';

export const part2Source='DOI '+ganPart2Reference.doi;
export const part2SourceHash=ganPart2Reference.sha256;
export const ganPart2GainReference=[
 {sample_id:'GaN-Ref-A',bias_V:-80,M_reference:1.7229392639548755},
 {sample_id:'GaN-Ref-A',bias_V:-88,M_reference:2.8164134175166167}
];
const species=['electron','hole'];
const label={electron:'전자',hole:'정공'};
const sourceMethods={hardThreshold:'원문 hard-threshold',fullBandMonteCarlo:'원문 FBMC'};
const finite=Number.isFinite;

function plotFields(distanceNm,pdfPerM,carrier,signed){
 const distance=distanceNm*(signed&&carrier==='electron'?-1:1);
 return {plot_distance_nm:distance,plot_distance_um:distance/1000,
  pdf_per_m:pdfPerM,pdf_per_um:pdfPerM/1e6};
}
function appendReference(rows,id,carriers,signed){
 for(const {method,points} of ganPart2Reference.curves)for(const [distanceUm,pdfPerUm] of points){
  const carrier=distanceUm<0?'electron':'hole';
  if(!carriers.includes(carrier))continue;
  rows.push({...id,carrier,series:label[carrier]+' · '+sourceMethods[method],
   ...plotFields(Math.abs(distanceUm)*1000,Math.max(0,pdfPerUm)*1e6,carrier,signed),
   pdf_source_per_um:pdfPerUm,method,provenance:'figure_digitized',source:part2Source+' · PDF 8 Fig. 6',
   source_sha256:ganPart2Reference.sha256});
 }
}

export function studyFirstIonization(cases,tables,settings){
 const rows=[],diagnostics=[];
 const carrier=settings.firstCarrier??'both';
 if(!['both',...species].includes(carrier))throw Error('첫 이온화 전하 종류를 확인하세요.');
 const carriers=carrier==='both'?species:[carrier],signed=settings.firstSigned===true;
 const n=integer(settings.gridPoints??201,'격자 수',5,201);
 const targets=cases.filter(c=>!settings.sampleId||settings.sampleId===c.sample.sample_id);
 if(targets.filter(c=>c.fields.length).length>32)throw Error('한 실행의 전계 조건은 32개입니다. 시료를 선택해서 실행하세요.');
 for(const c of targets){
  const sample=c.sample,width=sample.thickness_nm;
  const id={sample_id:sample.sample_id,bias_V:c.bias,wavelength_nm:c.wavelength??null,thickness_nm:width??null};
  try{
   const {profile,model}=fieldProfile(c.fields,width,c.bias);
   const x0=number(settings.firstStartNm??width/2,'첫 이온화 시작 깊이',0);
   if(x0>width)throw Error('시작 깊이는 활성층 범위 0~W 안에 있어야 합니다.');
   const material=sample.material_id??settings.materialId;
   const models=coefficientModel(tables,material);
   const input={fieldProfile:profile,gridPoints:n};
   const uniform=profile.every(p=>p.field===profile[0].field);
   const sourceCondition=settings.ganPart2Reference==='first'&&id.sample_id==='GaN-4MVcm'&&
    width===800&&x0===400&&uniform&&profile[0].field===4e8&&carriers.every(name=>models[name]?.definition==='enabled');
   for(const name of carriers){
    const law=models[name];
    if(!['enabled','local'].includes(law?.definition)||!finite(law.threshold))
     throw Error(label[name]+'의 국소(local) 계수 또는 문턱 에너지가 포함된 enabled 계수가 필요합니다.');
    checkCoefficientApplicability(law,profile,settings.matchTemperatureK);
    input[name]=law.transport;
   }
   const distanceM=x0===width?profile.at(-1).x:x0*1e-9;
   const distribution=nonlocalFirstEvent(input,distanceM,{carriers,includeThreshold:true});
   for(const name of carriers){
    const d=distribution[name],law=models[name],dead=d.deadSpace===null?null:d.deadSpace*1e9;
    const summary={...id,carrier:name,first_start_nm:x0,field_model:model,material_id:material,
     coefficient_definition:law.definition,threshold_eV:law.threshold,dead_space_nm:dead,event_probability:d.eventProbability,exit_survival:d.exitSurvival,
     probability_sum:d.eventProbability+d.exitSurvival,normalization_error:d.normalizationError,grid_points:n};
    const provenance=[...new Set(law.rows.map(row=>row.provenance??'unspecified'))].join(' + ');
    const source=[...new Set(law.rows.map(row=>row.source).filter(Boolean))].join(' / ');
    for(const point of signed&&name==='electron'?[...d.samples].reverse():d.samples){
     const distance=point.distance*1e9;
     rows.push({...summary,x_nm:point.x*1e9,distance_nm:distance,work_eV:point.workEv,
      field_V_per_m:uniform?profile[0].field:null,enabled_per_m:point.enabledCoefficient,
      survival:point.survival,cdf:point.cdf,event_mass:point.eventMass,series:label[name]+' · 계산',
      ...plotFields(distance,point.pdf,name,signed),method:uniform?
       (law.definition==='local'?'local_uniform':'hard_threshold_uniform'):'path_hazard_midpoint',
      source,provenance});
    }
    diagnostics.push({...summary,record:'first_ionization',status:d.normalizationError<=1e-10?'computed':'normalization_failed'});
    if(sourceCondition){
     const peak=ganPart2Reference.peaks.hardThreshold[name];
     diagnostics.push({...id,record:'fig6_reference_comparison',carrier:name,computed_onset_nm:dead,
      reported_peak_distance_nm:Math.abs(peak.xUm)*1000,reported_peak_per_um:peak.densityPerUm,
      source_axis_error_per_um:ganPart2Reference.axisResidualYPt/ganPart2Reference.yScale,
      status:'figure_digitized_reference',source:part2Source+' · PDF 8 Fig. 6'});
    }
   }
   if(sourceCondition)appendReference(rows,id,carriers,signed);
  }catch(error){diagnostics.push({...id,record:'first_ionization',status:'missing_or_invalid_input',reason:error.message});}
 }
 return {rows,diagnostics};
}
