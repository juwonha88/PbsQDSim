import {runBranching} from './branching.mjs';
import {fieldProfile,coefficientModel,coefficientRow,interpolate,checkCoefficientApplicability} from './study-fields.mjs';
import {conditionKey} from './study-measurements.mjs';
import {integer,number} from './branching-kernel.mjs';
import {coefficient} from './local.mjs';

const allowed=new Set(['computed_grid_unchecked','converged']);
const valid=r=>allowed.has(r.status)&&Number.isFinite(r.probe?.M);
const recurrence={electron:'z_i^(r+1) = S_e,i + sum_j K_e,ij (2 z_j^r + y_j^r)',
 hole:'y_i^(r+1) = S_h,i + sum_j K_h,ij (z_j^r + 2 y_j^r)'};
function buildRunner(a,b,grid){
 return (fieldProfile,kind)=>runBranching({model:'branching',backend:'law',fieldProfile,injection:{kind},
  electron:a,hole:b,gridPoints:grid,refine:false,maxIterations:1000,iterationTolerance:1e-9,residualTolerance:1e-9});
}

export function fitSelectiveGain(rows,cases,tables,settings){
 const byCase=new Map(cases.map(c=>[c.key,c]));
 const match=r=>JSON.stringify([r.bias_V,r.wavelength_nm,r.temperature_K??null,r.optical_power_W??null]);
 const hole=new Map(rows.filter(r=>r.sample_id===settings.holeSampleId).map(r=>[match(r),r]));
 const pairs=rows.filter(r=>r.sample_id===settings.electronSampleId).flatMap(e=>{
  const h=hole.get(match(e));
  if(e.injection_type!=='electron'||h?.injection_type!=='hole'||e.M_selection<1||h.M_selection<1||
    !Number.isFinite(e.M_selection)||!Number.isFinite(h.M_selection)||!(e.uncertainty>0)||!(h.uncertainty>0)||
    !['calibration','holdout'].includes(e.split)||e.split!==h.split||e.selection_basis!=='specified_primary'||h.selection_basis!=='specified_primary'||
    !['input','pre_subtracted'].includes(e.dark_source)||!['input','pre_subtracted'].includes(h.dark_source))return [];
  const ce=byCase.get(conditionKey(e.sample_id,e.bias_V,e.wavelength_nm)),ch=byCase.get(conditionKey(h.sample_id,h.bias_V,h.wavelength_nm));
  return [{e,h,pe:fieldProfile(ce.fields,e.thickness_nm,e.bias_V).profile,ph:fieldProfile(ch.fields,h.thickness_nm,h.bias_V).profile}];
 });
 return fit(pairs,tables,settings);
}

export function runAmplitudeRoundTrip(cases,tables,settings){
 if(tables.Measurements?.length)throw Error('정방향 재귀 A 복원은 계산으로 만든 증배를 사용합니다. 측정값은 비국소 적합에서 사용하세요.');
 const material=settings.materialId,models=coefficientModel(tables,material,{required:true});
 const grid=integer(settings.fitGridPoints??41,'적합 격자',5,201);
 const start=[number(settings.fitElectronInitialA,'전자 A 시작값',0,false),number(settings.fitHoleInitialA,'정공 A 시작값',0,false)];
 const holdout=number(settings.fitHoldoutBiasV,'검증용 바이어스',-Infinity);
 const byCarrier=kind=>{
  const id=settings[kind+'SampleId'];
  const all=cases.filter(c=>c.sample.sample_id===id);
  if(!all.length||all.some(c=>c.sample.injection_type!==kind||c.sample.material_id&&c.sample.material_id!==material))
   throw Error('같은 재료의 서로 다른 전자·정공 경계 주입 시료와 전계를 지정하세요.');
  return new Map(all.map(c=>[c.key,c]));
 };
 const electrons=byCarrier('electron'),holes=byCarrier('hole');
 const pairs=[...electrons.values()].map(ce=>{
  const ch=holes.get(conditionKey(settings.holeSampleId,ce.bias,ce.wavelength));
  if(!ch)throw Error('모든 전자 조건에는 같은 바이어스·파장의 정공 조건이 필요합니다.');
  if(ce.sample.thickness_nm!==ch.sample.thickness_nm)throw Error('정방향 검산의 전자·정공 두께를 동일하게 지정하세요.');
  return {ce,ch};
 });
 if(pairs.length!==holes.size||pairs.length<3||pairs.length>12||!pairs.some(({ce})=>ce.bias===holdout)||pairs.filter(({ce})=>ce.bias!==holdout).length<2)
  throw Error('전자·정공 조건을 3~12쌍 입력하고, 그중 한 바이어스를 검증용으로 지정하세요. 적합용 조건은 두 쌍 이상이어야 합니다.');
 const run=buildRunner(models.electron.transport,models.hole.transport,grid);
 const generated=pairs.map(({ce,ch})=>{
  const pe=fieldProfile(ce.fields,ce.sample.thickness_nm,ce.bias).profile,ph=fieldProfile(ch.fields,ch.sample.thickness_nm,ch.bias).profile;
  for(const model of Object.values(models))for(const p of [pe,ph])checkCoefficientApplicability(model,p,settings.matchTemperatureK);
  const re=run(pe,'electron'),rh=run(ph,'hole');
  if(!valid(re)||!valid(rh))throw Error(ce.bias+' V · 정방향 재귀가 수렴하지 않았습니다.');
  const split=ce.bias===holdout?'holdout':'calibration';
  const observation=(c,r)=>({sample_id:c.sample.sample_id,bias_V:c.bias,wavelength_nm:c.wavelength??null,
   thickness_nm:c.sample.thickness_nm,split,M_selection:r.probe.M,uncertainty:1});
  return {e:observation(ce,re),h:observation(ch,rh),pe,ph};
 });
 return fit(generated,tables,settings,{start,generated:true});
}

function fit(pairs,tables,settings,{start,generated=false}={}){
 const calibration=pairs.filter(p=>p.e.split==='calibration');
 if(calibration.length<2||pairs.length>12)throw Error('비국소 적합에는 동일 조건의 전자·정공 광·암·일차 전류와 양의 이득 오차, 같은 split이 필요합니다. calibration 최소 2쌍, 전체 최대 12쌍입니다.');
 const material=settings.materialId,model=coefficientModel(tables,material,{required:true});
 const a=model.electron.transport,b=model.hole.transport;
 if(model.electron.definition!=='enabled'||!a.A||!b.A||a.table||b.table)throw Error('고정 에너지 문턱과 양의 A를 가진 enabled 법칙 두 개가 필요합니다.');
 const [startAe,startAh]=start??[a.A,b.A];
 const lo=settings.fitMinFactor??.25,hi=settings.fitMaxFactor??4;
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||!(lo>0)||hi<=lo||hi/lo>1e4)throw Error('비국소 적합 배수의 양의 하한/상한을 확인하세요.');
 const bound=[Math.log(lo),Math.log(hi)],clamp=x=>Math.max(bound[0],Math.min(bound[1],x));
 const grid=integer(settings.fitGridPoints??41,'적합 격자',5,201);
 const parameter=(x,y)=>[{...a,A:startAe*Math.exp(x)},{...b,A:startAh*Math.exp(y)}];
 const evaluate=(x,y,data,details=false)=>{
  const run=buildRunner(...parameter(x,y),grid);
  return data.map(({e,h,pe,ph})=>{
   const re=run(pe,'electron');
   const rh=!details&&JSON.stringify(pe)===JSON.stringify(ph)?re:run(ph,'hole');
   const Me=valid(re)?re.probe.Me:null,Mh=valid(rh)?rh.probe.Mh:null;
   return {bias_V:e.bias_V,wavelength_nm:e.wavelength_nm,sample_id:e.sample_id,hole_sample_id:h.sample_id,split:e.split,
    temperature_K:e.temperature_K??null,optical_power_W:e.optical_power_W??null,
    Me_observed:e.M_selection,Mh_observed:h.M_selection,Me_sim:Me,Mh_sim:Mh,
    Me_residual:Me===null?null:Me-e.M_selection,Mh_residual:Mh===null?null:Mh-h.M_selection,
    electron_weight_scale:e.uncertainty,hole_weight_scale:h.uncertainty,
    chi2:Me!==null&&Mh!==null?((Me-e.M_selection)/e.uncertainty)**2+((Mh-h.M_selection)/h.uncertainty)**2:null,
    ...(details?{re,rh,pe,ph}:{})};
  });
 };
 const cache=new Map();
 function residuals(point){
  const key=point.join(',');
  if(!cache.has(key)){
   const r=evaluate(...point,calibration);
   cache.set(key,r.every(p=>p.chi2!==null)?r.flatMap(p=>[p.Me_residual/p.electron_weight_scale,p.Mh_residual/p.hole_weight_scale]):null);
  }
  return cache.get(key);
 }
 const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
 const score=point=>{const r=residuals(point);return r?dot(r,r):Infinity;};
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
 function sensitivity(point){
  const cols=point.map((x,i)=>{
   const p=[...point],m=[...point];p[i]=clamp(x+1e-4);m[i]=clamp(x-1e-4);
   const rp=residuals(p),rm=residuals(m);
   return rp&&rm?rp.map((v,j)=>(v-rm[j])/(p[i]-m[i])):null;
  });
  const [u,v]=cols;if(!u||!v)return null;
  const uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),det=uu*vv-uv**2;
  const largest=(uu+vv+Math.hypot(uu-vv,2*uv))/2;
  return {u,v,uu,uv,vv,det,ratio:largest>0?Math.sqrt(Math.max(0,det))/largest:0};
 }
 for(let i=0;i<12&&cost>1e-26;i++){
  const d=sensitivity(best);if(!d||d.ratio<1e-8)break;
  const r=residuals(best),ur=dot(d.u,r),vr=dot(d.v,r);
  const delta=[(d.uv*vr-d.vv*ur)/d.det,(d.uv*ur-d.uu*vr)/d.det];
  let improved=false;
  for(const scale of [1,.5,.25,.125,.0625]){
   const option=best.map((v,j)=>clamp(v+scale*delta[j])),value=score(option);
   if(value<cost){best=option;cost=value;improved=true;break;}
  }
  if(!improved)break;
 }
 const [electron,hole]=parameter(...best),s=sensitivity(best);
 if(!s||s.ratio<1e-8||Math.max(s.uu,s.vv)<1e-16)throw Error('입력 조건에서 전자·정공 A를 독립적으로 구분할 수 없습니다. 다른 전계의 증배 조건을 추가하세요.');
 const report=[],spatial=[],check=[];
 const laws={electron:{...model.electron,law:electron,value:E=>coefficient(E,electron)},
  hole:{...model.hole,law:hole,value:E=>coefficient(E,hole)}};
 for(const {re,rh,pe,ph,...row} of evaluate(...best,pairs,true)){
  const id={bias_V:row.bias_V,wavelength_nm:row.wavelength_nm,temperature_K:row.temperature_K,optical_power_W:row.optical_power_W,split:row.split};
  report.push({...row,target_kind:generated?'forward_recurrence':'measured_current',electron_status:re.status,hole_status:rh.status});
  const same=JSON.stringify(pe)===JSON.stringify(ph);
  for(const [carrier,r,f] of [['electron',re,pe],['hole',rh,ph]]){
   const sample_id=carrier==='electron'?row.sample_id:row.hole_sample_id;
   if(!valid(r))continue;
   const nodes=f.map(p=>({x:p.x,y:p.field}));
   if(!same||carrier==='electron')for(const p of r.profile){
    const E=interpolate(nodes,Math.min(nodes.at(-1).x,p.x));
    spatial.push({...id,sample_id,x_nm:p.x*1e9,...coefficientRow(laws,E),z:p.z,y:p.y,Mpair:p.Mpair});
   }
   for(const part of r.firstSteps.slice(1)){
    const terms=r.handSubstitution.filter(p=>p.step===part.step&&p.species===carrier);
    const end=carrier==='electron'?part.values[0]:part.values.at(-1),quantity=carrier==='electron'?'z':'y';
    const survival=terms[0]?.survival??1,probability=terms.reduce((v,p)=>v+p.weight,0),contribution=terms.reduce((v,p)=>v+p.contribution,0);
    check.push({...id,sample_id,carrier,x_nm:end.x*1e9,step:part.step,equation:recurrence[carrier],
     survival,event_probability:probability,weighted_descendants:contribution,recurrence_value:end[quantity],
     equation_residual:end[quantity]-survival-contribution,iteration_residual:r.diagnostics.iterationResidual});
   }
  }
 }
 const boundReached=best.some(v=>bound.some(b=>Math.abs(v-b)<1e-8));
 const lawRows=[[electron,a,startAe,'electron'],[hole,b,startAh,'hole']].map(([p,original,initial,carrier])=>({
  material_id:material,carrier,A_per_m:p.A,initial_A_per_m:initial,coefficient_definition:'enabled',
  Ecrit_V_per_m:p.Ecrit,exponent:p.exponent,threshold_eV:p.thresholdEv,provenance:generated?'forward_recovery':'inferred',
  ...(generated?{forward_A_per_m:original.A,relative_A_error:(p.A-original.A)/original.A}:{})}));
 return {summary:[{electron_A_per_m:electron.A,hole_A_per_m:hole.A,calibration_chi2:cost,calibration_pairs:calibration.length,
  sensitivity_ratio:s.ratio,evaluations:cache.size,grid_points:grid,provenance:generated?'forward_recovery':'inferred',bound_reached:boundReached,
  status:boundReached?'amplitude_fit_at_bound':'bounded_amplitude_fit_grid_unchecked',scope:'A_e, A_h만 조정. Ecrit, 지수, 문턱은 입력을 고정.'}],
  report,lawRows,spatial,check};
}
