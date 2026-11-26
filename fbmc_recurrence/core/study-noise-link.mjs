import {createHash} from 'node:crypto';
import {conditionKey} from './study-measurements.mjs';

const key=r=>conditionKey(r.sample_id,r.bias_V,r.wavelength_nm);
const digest=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>
 v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v)).digest('hex');
const sources=rows=>[...new Set(rows.map(r=>[r.source,r.provenance].filter(Boolean).join(' · ')).filter(Boolean))].sort();
const summary=rows=>{
 const origins=sources(rows);
 if(!origins.length)return null;
 return origins.slice(0,2).join(' / ')+(origins.length>2?' 외 '+(origins.length-2)+'개 출처 · 계산 입력 표 참조':'');
};

export function recurrenceContext(c,p,models,fieldModel,settings){
 const {fieldProfile,generationProfile,injection,electron,hole,...solver}=p;
 const material_id=c.sample.material_id??settings.materialId;
 return {
  material_id,model_temperature_K:settings.matchTemperatureK??null,model_optical_power_W:settings.matchOpticalPowerW??null,
  gain_field_key:digest([fieldProfile,fieldModel,sources(c.fields)]),
  gain_generation_key:digest([injection,generationProfile,sources(c.generation)]),
  gain_coefficient_key:digest([material_id,electron,hole,models.electron.definition,models.hole.definition,
   sources(models.electron.rows),sources(models.hole.rows)]),
  gain_solver_key:digest(solver),
  field_source:summary(c.fields),generation_source:summary(c.generation),
  alpha_source:summary(models.electron.rows),beta_source:summary(models.hole.rows),
  threshold_electron_eV:electron.thresholdEv,threshold_hole_eV:hole.thresholdEv
 };
}

export function indexRecurrenceReference(reference){
 if(!reference||typeof reference.runId!=='string'||!reference.runId||reference.runId.length>120||
  !Array.isArray(reference.rows)||reference.rows.length>32)return new Map();
 return new Map(reference.rows.filter(r=>r&&Number.isFinite(r.Msim)&&r.Msim>0)
  .map(r=>[key(r),{...r,runId:reference.runId}]));
}

export function noiseGainLink(row,second,reference){
 const previous=reference.get(key(row));
 const computed=reason=>({M_origin:'4번에서 계산',M_origin_reason:reason});
 if(!previous)return computed('같은 시료·전압·파장의 3번 계산이 없습니다.');
 const changed=[['gain_field_key','전계·두께'],['gain_generation_key','주입·생성분포'],
  ['gain_coefficient_key','재료·계수'],['gain_solver_key','수치 설정'],['model_temperature_K','온도'],
  ['model_optical_power_W','광파워'],['grid_points','최종 격자']].filter(([name])=>row[name]!==previous[name]).map(([,label])=>label);
 if(changed.length)return computed('3번과 다른 항목 · '+changed.join(', '));
 if(!Number.isFinite(second)||!Number.isFinite(row.Msim)||
  Math.abs(row.Msim-previous.Msim)>1e-10*Math.max(1,row.Msim))return computed('3번 M과 4번 일차·이차 모멘트 계산의 일치를 확인하지 못했습니다.');
 return {Msim:previous.Msim,Fsim:Math.max(1,second/previous.Msim**2),M_origin:'3번 재귀 증배',
  M_origin_reason:'같은 입력과 최종 격자에서 4번 일차 모멘트와 일치합니다.',upstream_run_id:previous.runId,
  Msim_checked:row.Msim};
}
