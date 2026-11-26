import {runBranching} from './branching.mjs';
import {fieldProfile,coefficientModel} from './study-fields.mjs';
import {conditionKey} from './study-measurements.mjs';

export function fitSelectiveGain(rows,cases,tables,settings){
 const byCase=new Map(cases.map(c=>[c.key,c]));
 const match=r=>JSON.stringify([r.bias_V,r.wavelength_nm,r.temperature_K??null,r.optical_power_W??null]);
 const hole=new Map(rows.filter(r=>r.sample_id===settings.holeSampleId).map(r=>[match(r),r]));
 const pairs=rows.filter(r=>r.sample_id===settings.electronSampleId).flatMap(e=>{
  const h=hole.get(match(e));
  if(e.injection_type!=='electron'||h?.injection_type!=='hole'||e.M_selection<1||h.M_selection<1||
    !Number.isFinite(e.M_selection)||!Number.isFinite(h.M_selection)||!(e.uncertainty>0)||!(h.uncertainty>0)||
    !['calibration','holdout'].includes(e.split)||e.split!==h.split||e.selection_basis!=='specified_primary'||h.selection_basis!=='specified_primary'||
    e.dark_source!=='input'||h.dark_source!=='input')return [];
  const ce=byCase.get(conditionKey(e.sample_id,e.bias_V,e.wavelength_nm)),ch=byCase.get(conditionKey(h.sample_id,h.bias_V,h.wavelength_nm));
  return [{e,h,pe:fieldProfile(ce.fields,e.thickness_nm,e.bias_V).profile,ph:fieldProfile(ch.fields,h.thickness_nm,h.bias_V).profile}];
 });
 const calibration=pairs.filter(p=>p.e.split==='calibration');
 if(calibration.length<2||pairs.length>12)throw Error('비국소 적합에는 동일 조건의 전자·정공 광·암·일차 전류와 양의 이득 오차, 같은 split이 필요합니다. calibration 최소 2쌍, 전체 최대 12쌍입니다.');
 const material=settings.materialId,model=coefficientModel(tables,material,{required:true});
 const a=model.electron.transport,b=model.hole.transport;
 if(model.electron.definition!=='enabled'||!a.A||!b.A||a.table||b.table)throw Error('고정 에너지 문턱과 양의 A를 가진 enabled 법칙 두 개가 필요합니다.');
 const lo=settings.fitMinFactor??.25,hi=settings.fitMaxFactor??4;
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||!(lo>0)||hi<=lo||hi/lo>1e4)throw Error('비국소 적합 배수의 양의 하한/상한을 확인하세요.');
 const bound=[Math.log(lo),Math.log(hi)],clamp=x=>Math.max(bound[0],Math.min(bound[1],x));
 const grid=settings.fitGridPoints??41;
 const evaluate=(x,y,data)=>{
  const electron={...a,A:a.A*Math.exp(x)},hole={...b,A:b.A*Math.exp(y)};
  return data.map(({e,h,pe,ph})=>{
   const run=(fieldProfile,kind)=>runBranching({model:'branching',backend:'law',fieldProfile,injection:{kind},electron,hole,gridPoints:grid,refine:false,
    maxIterations:1000,iterationTolerance:1e-9,residualTolerance:1e-9});
   const re=run(pe,'electron'),rh=run(ph,'hole');
   const Me=re.probe?.M??null,Mh=rh.probe?.M??null;
   return {bias_V:e.bias_V,wavelength_nm:e.wavelength_nm,sample_id:e.sample_id,hole_sample_id:h.sample_id,split:e.split,
    Me_observed:e.M_selection,Mh_observed:h.M_selection,Me_sim:Me,Mh_sim:Mh,
    Me_residual:Me===null?null:Me-e.M_selection,Mh_residual:Mh===null?null:Mh-h.M_selection,
    chi2:Me!==null&&Mh!==null?((Me-e.M_selection)/e.uncertainty)**2+((Mh-h.M_selection)/h.uncertainty)**2:null};
  });
 };
 const cache=new Map();
 function score(point){
  const key=point.join(',');
  if(!cache.has(key)){
   const r=evaluate(...point,calibration);
   cache.set(key,r.every(p=>p.chi2!==null)?r.reduce((s,r)=>s+r.chi2,0):Infinity);
  }
  return cache.get(key);
 }
 const mid=(bound[0]+bound[1])/2;
 let best=[clamp(0),clamp(0)],cost=score(best),step=(bound[1]-bound[0])/2;
 for(let pass=0;pass<6;pass++){
  const origin=[...best];
  const options=pass===0?[bound[0],mid,bound[1]].flatMap(x=>[bound[0],mid,bound[1]].map(y=>[x,y])):
   [[step,0],[-step,0],[0,step],[0,-step],[step,step],[-step,-step]].map(([dx,dy])=>[clamp(origin[0]+dx),clamp(origin[1]+dy)]);
  for(const v of options){const s=score(v);if(s<cost){best=v;cost=s;}}
  step/=2;
 }
 if(!Number.isFinite(cost))throw Error('주어진 구간에 유한한 적합 결과가 없습니다.');
 return {summary:[{electron_A_per_m:a.A*Math.exp(best[0]),hole_A_per_m:b.A*Math.exp(best[1]),calibration_chi2:cost,
  evaluations:cache.size,grid_points:grid,provenance:'inferred',bound_reached:best.some(v=>bound.includes(v)),
  status:'bounded_amplitude_fit_grid_unchecked',scope:'A_e, A_h만 조정. Ecrit, 지수, 문턱은 입력을 고정.'}],report:evaluate(...best,pairs)};
}
