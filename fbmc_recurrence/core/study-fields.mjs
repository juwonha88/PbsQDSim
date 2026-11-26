import {coefficient,coefficientParameters,finite} from './local.mjs';
import {enabledToBulk} from './nonlocal.mjs';
import {groups} from './study-measurements.mjs';

export function sortedNodes(rows,xName,yName,label){
 const pts=rows.map(r=>({x:finite(r[xName],label+' '+'좌표'), y:finite(r[yName],label+' 값')})).sort((a,b)=>a.x-b.x);
 if(pts.some((p,i)=>i&&p.x===pts[i-1].x))throw Error(label+' · 중복 좌표');
 return pts;
}
export function interpolate(pts,x,{log=false}={}){
 if(!pts.length||x<pts[0].x||x>pts.at(-1).x)return null;
 let a=0,b=pts.length-1;
 while(a+1<b){const m=(a+b)>>1;if(x<pts[m].x)b=m;else a=m;}
 if(x===pts[a].x)return pts[a].y;
 if(x===pts[b].x)return pts[b].y;
 const t=(x-pts[a].x)/(pts[b].x-pts[a].x),y=pts[a].y,z=pts[b].y;
 return log&&y>0&&z>0?Math.exp(Math.log(y)*(1-t)+Math.log(z)*t):y*(1-t)+z*t;
}
export function fieldProfile(rows,width,bias){
 if(!rows.length)throw Error('Field의 전계 프로파일 또는 활성층 전압이 필요합니다.');
 if(!(width>0))throw Error('Samples에 두께가 필요합니다.');
 if(rows.every(r=>r.x_nm!==undefined&&r.field_V_per_m!==undefined&&r.active_layer_voltage_V===undefined&&(!r.field_model||r.field_model==='profile'))){
  const pts=sortedNodes(rows,'x_nm','field_V_per_m','Field');
  if(pts.length<2||pts[0].x!==0||Math.abs(pts.at(-1).x-width)>1e-8)throw Error('Field 위치는 0~두께를 포함해야 합니다.');
  const profile=pts.map((p,i)=>({x:(i===pts.length-1?width:p.x)*1e-9,field:p.y}));
  return {profile,model:'profile'};
 }
 if(rows.length!==1||rows[0].x_nm!==undefined||rows[0].field_V_per_m!==undefined)throw Error('Field · 위치별 전계와 균일 전계 중 하나만 입력하세요.');
 const row=rows[0];
 const model=row.field_model??'active_voltage';
 const voltage=model==='terminal_voltage_assumption'&&row.active_layer_voltage_V===undefined?bias:
  model==='active_voltage'?row.active_layer_voltage_V:null;
 if(!Number.isFinite(voltage))throw Error('Field · active_layer_voltage_V를 입력하거나 terminal_voltage_assumption을 선택하세요.');
 const W=width*1e-9,F=Math.abs(voltage)/W;
 return {profile:[{x:0,field:F},{x:W,field:F}],model};
}
export function generationProfile(rows,width){
 if(!rows.length)throw Error('Generation · 상대 자유쌍 생성 또는 uniform을 선택하세요.');
 if(rows.length===1&&rows[0].generation_model==='uniform'){
  if(rows[0].x_nm!==undefined||rows[0].relative_free_pair_generation!==undefined)throw Error('균일 생성과 위치별 생성 중 하나만 입력하세요.');
  return [{x:0,weight:1},{x:width*1e-9,weight:1}];
 }
 if(rows.some(r=>r.generation_model&&r.generation_model!=='profile'))throw Error('Generation · profile 또는 uniform을 사용하세요.');
 const pts=sortedNodes(rows,'x_nm','relative_free_pair_generation','Generation');
 if(pts.length<2||pts[0].x!==0||Math.abs(pts.at(-1).x-width)>1e-8||pts.every(p=>p.y===0))throw Error('Generation은 0~두께에 양의 적분을 가진 분포여야 합니다.');
 return pts.map((p,i)=>({x:(i===pts.length-1?width:p.x)*1e-9,weight:p.y}));
}
export function coefficientModel(tables,material,{required=false}={}){
 const from=(name,carrier)=>(tables[name]??[]).filter(r=>r.material_id===material&&r.carrier===carrier);
 const result={};
 for(const carrier of ['electron','hole']){
  const laws=from('Ionization',carrier),data=from('Coefficients',carrier);
  if(laws.length>1||(laws.length&&data.length))throw Error('Ionization/Coefficients · 종별 계수식 또는 표 한 가지를 선택하세요.');
  if(!laws.length&&!data.length){if(required)throw Error(material+' · '+carrier+' 이온화 계수가 없습니다.');continue;}
  const first=laws[0]??data[0],definition=first.coefficient_definition;
  if(!['enabled','local','bulk'].includes(definition))throw Error('coefficient_definition · enabled, local, bulk 중 하나가 필요합니다.');
  if(data.some(r=>r.coefficient_definition!==definition||r.threshold_eV!==first.threshold_eV||r.direction!==first.direction||r.temperature_K!==first.temperature_K))
   throw Error('Coefficients · 한 재료 ID의 종별 정의, 문턱, 방향, 온도를 통일하세요.');
  if(required&&definition==='bulk')throw Error('bulk 계수를 재귀의 enabled 입력으로 자동 대입할 수 없습니다.');
  if(definition==='local'&&first.threshold_eV!==undefined&&first.threshold_eV!==0)throw Error('국소 계수에는 문턱 거리를 적용하지 않습니다.');
  const threshold=definition==='local'?0:first.threshold_eV;
  if(required)finite(threshold,carrier+' threshold_eV');
  const pts=data.length?sortedNodes(data,'field_V_per_m','coefficient_per_m','Coefficients'):null;
  const law=pts?null:coefficientParameters({A:first.A_per_m,Ecrit:first.Ecrit_V_per_m,exponent:first.exponent},carrier);
  if(pts&&pts.length<2)throw Error('Coefficients · 종별 전계 두 점 이상이 필요합니다.');
  const model={definition,threshold,law,rows:laws.length?laws:data,
   value:E=>pts?interpolate(pts,E):coefficient(E,law),
   transport:{...(pts?{table:pts.map(p=>({field:p.x,value:p.y}))}:law),thresholdEv:threshold}};
  result[carrier]=model;
 }
 if(required&&result.electron.definition!==result.hole.definition)throw Error('전자·정공에 같은 국소 또는 enabled 정의를 지정하세요.');
 return result;
}
export function checkCoefficientApplicability(model,profile,temperature){
 const row=model.rows[0];
 if(row.temperature_K!==undefined){
  finite(row.temperature_K,'계수 적용 온도 [K]',0,false);
  if(temperature!==undefined&&temperature!==row.temperature_K)throw Error(row.carrier+' · 모델 온도와 계수의 적용 온도가 다릅니다.');
 }
 const min=row.field_min_V_per_m===undefined?0:finite(row.field_min_V_per_m,'계수 유효 전계 하한');
 const max=row.field_max_V_per_m===undefined?Infinity:finite(row.field_max_V_per_m,'계수 유효 전계 상한');
 if(max<min)throw Error('계수 유효 전계 상한은 하한 이상이어야 합니다.');
 if(profile.some(p=>p.field<min||p.field>max))throw Error(row.carrier+' · 입력 전계가 계수의 유효 범위를 벗어납니다.');
}
export function coefficientRow(model,E,equivalent=false){
 const e=model.electron,h=model.hole,alpha=e?.value(E)??null,beta=h?.value(E)??null;
 const matches=e&&h&&e.definition===h.definition&&e.rows[0].temperature_K===h.rows[0].temperature_K&&e.rows[0].direction===h.rows[0].direction;
 const dead=m=>E>0&&Number.isFinite(m?.threshold)?m.threshold/E:null;
 const de=dead(e),dh=dead(h);
 return {field_V_per_m:E,inverse_field_1e7_cm_V:E>0?1e9/E:null,alpha_per_m:alpha,beta_per_m:beta,k:matches&&alpha>0&&beta!==null?beta/alpha:null,
  exponent_argument_e:E>0&&e?.law?(e.law.Ecrit/E)**e.law.exponent:null,
  exponent_argument_h:E>0&&h?.law?(h.law.Ecrit/E)**h.law.exponent:null,
  electron_definition:e?.definition??null,hole_definition:h?.definition??null,dead_e_nm:de===null?null:de*1e9,dead_h_nm:dh===null?null:dh*1e9,
  alpha_equivalent_bulk_per_m:equivalent&&de!==null&&e?.definition==='enabled'&&alpha!==null?enabledToBulk(alpha,de):null,
  beta_equivalent_bulk_per_m:equivalent&&dh!==null&&h?.definition==='enabled'&&beta!==null?enabledToBulk(beta,dh):null,
  coefficient_status:alpha===null||beta===null?'incomplete_or_outside_table':'computed'};
}
export function evaluateRates(tables,material,settings){
 const spectrum=[],states=[];
 for(const carrier of ['electron','hole']){
  const laws=(tables.RateLaw??[]).filter(r=>r.material_id===material&&r.carrier===carrier);
  const data=(tables.RateTable??[]).filter(r=>r.material_id===material&&r.carrier===carrier);
  if(laws.length>1||(laws.length&&data.length))throw Error('RateTable/RateLaw · 전하 종류별로 표나 식 하나를 선택하세요.');
  if(laws.length){
   const law=laws[0];
   const lo=finite(law.energy_min_eV,'energy_min_eV'),hi=finite(law.energy_max_eV,'energy_max_eV',lo,false);
   const W0=finite(law.W0_s_inv,'W0_s_inv'),p=finite(law.exponent,'exponent',0,false),Eth=finite(law.threshold_eV,'threshold_eV');
   if(!law.energy_reference)throw Error('RateLaw · 운동에너지 기준점을 입력하세요.');
   for(let i=0;i<=200;i++){
    const E=lo+(hi-lo)*i/200,W=W0*Math.max(0,E-Eth)**p;
    if(!Number.isFinite(W))throw Error('RateLaw · 계산 범위 초과');
    spectrum.push({...law,energy_eV:E,rate_s_inv:W,series:carrier+' · rate law'});
   }
  }
  if(!data.length)continue;
  for(const r of data)if(!r.energy_reference||r.energy_reference!==data[0].energy_reference||r.temperature_K!==data[0].temperature_K)
   throw Error('RateTable · 에너지 기준점과 온도 조건을 통일하세요.');
  const stateData=data.some(r=>r.band_id!==undefined||r.kx!==undefined||r.ky!==undefined||r.kz!==undefined);
  if(stateData){
   for(const r of data){
    if(!r.band_id||!r.k_unit||![r.kx,r.ky,r.kz].every(Number.isFinite))throw Error('RateTable · 상태 산점도는 band와 3D k 및 단위를 요구합니다.');
    states.push({...r,energy_eV:finite(r.energy_eV,'energy_eV'),rate_s_inv:finite(r.rate_s_inv,'rate_s_inv'),series:carrier+' · '+r.band_id});
   }
  }
  let points;
  if(stateData){
   if(data.every(r=>r.weight>0))points=[...groups(data,r=>r.energy_eV).values()].map(rows=>({x:rows[0].energy_eV,y:rows.reduce((s,r)=>s+r.weight*r.rate_s_inv,0)/rows.reduce((s,r)=>s+r.weight,0)})).sort((a,b)=>a.x-b.x);
   else continue;
  }else points=sortedNodes(data,'energy_eV','rate_s_inv','RateTable');
  const energy=new Set(points.map(p=>p.x));
  if(Number.isFinite(settings.probeEnergyEv))energy.add(settings.probeEnergyEv);
  if(points.length>1)for(let i=0;i<=200;i++)energy.add(points[0].x+(points.at(-1).x-points[0].x)*i/200);
  for(const E of [...energy].sort((a,b)=>a-b))spectrum.push({material_id:material,carrier,energy_eV:E,rate_s_inv:interpolate(points,E,{log:true}),energy_reference:data[0].energy_reference,
   source:data[0].source,provenance:data[0].provenance,series:carrier+(stateData?' · 입력 가중치로 평균':' · 입력 표')});
 }
 return {spectrum,states};
}
