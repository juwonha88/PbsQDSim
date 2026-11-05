// Explicit tabulated material conditions; no invented temperature/field law or extrapolation.
import {BOLTZMANN_EV_K} from './contacts.mjs';
const QUANTITIES={mobility:{unit:'m2/(V*s)',positive:false},ionizationCoefficient:{unit:'1/m',positive:false},permittivity:{unit:'F/m',positive:true},trapDensity:{unit:'1/m3',positive:false}};
function number(value,name,positive=false){if(typeof value!=='number'||!Number.isFinite(value)||(positive?value<=0:value<0))throw new Error(`${name}: 유한한 ${positive?'양수':'비음수'} 입력이 필요합니다.`);return value;}
function signed(value,name){if(typeof value!=='number'||!Number.isFinite(value))throw new Error(`${name}: 유한한 숫자가 필요합니다.`);return value;}
/** Tensor grid multilinear interpolation, preserving explicitly tabulated units and domain. */
export function evaluateConditionTable(table,point){
 if(!table||!Object.hasOwn(QUANTITIES,table.quantity))throw new Error('quantity는 mobility/ionizationCoefficient/permittivity/trapDensity 중 하나입니다. 흡수 스펙트럼은 optics 계약을 사용하세요.');
 const contract=QUANTITIES[table.quantity];if(table.unit!==contract.unit)throw new Error(`${table.quantity} 단위는 ${contract.unit}로 명시해야 합니다.`);
 if(!Array.isArray(table.axes)||table.axes.length<1||table.axes.length>3)throw new Error('table.axes는 1–3개 축이 필요합니다.');
 if(!point||typeof point!=='object')throw new Error('평가할 각 축의 좌표가 필요합니다.');
 const names=new Set();let nodes=1;
 const axes=table.axes.map((a,i)=>{
  if(!a||typeof a.name!=='string'||!/^\w+$/.test(a.name)||['__proto__','prototype','constructor'].includes(a.name)||names.has(a.name))throw new Error('축 이름은 고유한 안전한 식별자여야 합니다.');names.add(a.name);
  if(typeof a.unit!=='string'||!a.unit.length)throw new Error(`axis ${a.name}: 단위를 명시하세요.`);
  if(!Array.isArray(a.values)||a.values.length<1||a.values.length>2001)throw new Error(`axis ${a.name}: 1–2001개 명시 좌표가 필요합니다.`);
  const values=a.values.map((v,j)=>signed(v,`${a.name}[${j}]`));for(let j=1;j<values.length;j++)if(values[j]<=values[j-1])throw new Error(`axis ${a.name}: 좌표가 엄격히 증가해야 합니다.`);
  if(a.unit==='K'&&values.some(v=>v<=0))throw new Error('절대 온도 축은 양수 K여야 합니다.');
  nodes*=values.length;if(nodes>1000000)throw new Error('전체 표 격자점은 1,000,000개 이하입니다.');
  const coordinate=signed(point[a.name],`point.${a.name}`);
  if(coordinate<values[0]||coordinate>values.at(-1))throw new Error(`${a.name}=${coordinate}는 표 범위 [${values[0]},${values.at(-1)}] 밖입니다. 외삽·clamp하지 않습니다.`);
  let lo=0;while(lo<values.length-1&&values[lo+1]<=coordinate)lo++;
  const hi=Math.min(values.length-1,lo+1),weight=hi===lo?0:(coordinate-values[lo])/(values[hi]-values[lo]);
  return {name:a.name,unit:a.unit,values,coordinate,lo,hi,weight};
 });
 function validate(t,dimension){
  if(dimension===axes.length){number(t,`table leaf ${dimension}`,contract.positive);return;}
  if(!Array.isArray(t)||t.length!==axes[dimension].values.length)throw new Error(`table.values의 ${dimension}차원 크기가 축과 다릅니다. 누락값을 채우지 않습니다.`);
  for(const child of t)validate(child,dimension+1);
 }
 validate(table.values,0);
 const corners=[];
 function accumulate(dimension,t,index,weight){
  if(dimension===axes.length){if(weight>0)corners.push({index,value:t,weight});return;}
  const a=axes[dimension];
  accumulate(dimension+1,t[a.lo],[...index,a.lo],weight*(1-a.weight));
  if(a.hi!==a.lo&&a.weight>0)accumulate(dimension+1,t[a.hi],[...index,a.hi],weight*a.weight);
 }
 accumulate(0,table.values,[],1);
 const value=corners.reduce((sum,c)=>sum+c.weight*c.value,0);
 if(!Number.isFinite(value))throw new Error('보간 결과가 수치 범위를 넘었습니다.');
 return {quantity:table.quantity,unit:table.unit,value,point:structuredClone(point),source:table.source??null,interpolation:{method:'multilinear_tensor_grid',nodes,corners,domain:axes.map(a=>({name:a.name,unit:a.unit,min:a.values[0],max:a.values.at(-1),coordinate:a.coordinate,lower:a.values[a.lo],upper:a.values[a.hi],upperWeight:a.weight})),extrapolated:false,clamped:false},trace:[{label:'명시 표의 조건 보간',formula:'value = Σcorner weight_corner × tabulated value_corner',substitution:corners.map(c=>`${c.weight} × ${c.value}`).join(' + '),value,unit:table.unit}],assumptions:['사용자가 공급한 완전한 tensor 표 안에서만 piecewise multilinear interpolation.','온도·전계·trap density의 숨은 함수, nearest-value 대체, 범위 밖 외삽은 없습니다.','보간은 물성의 microscopic law나 측정 오차 모델을 대신하지 않습니다.']};
}
/** Standard single-level nondegenerate SRH detailed-balance extension, not a paper-fitted trap model. */
export function trapThermalParameters(input){
 if(!input||typeof input!=='object')throw new Error('trap thermal 입력이 필요합니다.');
 const temperatureK=number(input.temperatureK,'temperatureK',true),ni=number(input.ni_m3,'ni_m3',true),energy=signed(input.trapEnergyFromIntrinsicEv,'trapEnergyFromIntrinsicEv');
 const cn=number(input.captureElectron_m3_s,'captureElectron_m3_s'),cp=number(input.captureHole_m3_s,'captureHole_m3_s'),kT=BOLTZMANN_EV_K*temperatureK,u=energy/kT;
 const logN1=Math.log(ni)+u,logP1=Math.log(ni)-u,n1=Math.exp(logN1),p1=Math.exp(logP1);
 if(!Number.isFinite(n1)||!Number.isFinite(p1))throw new Error('trap n1/p1의 지수 범위 초과: 해당 조건에서 Boltzmann trap 계산을 표현할 수 없습니다.');
 const en=cn*n1,ep=cp*p1;if(!Number.isFinite(en)||!Number.isFinite(ep))throw new Error('trap emission rate가 수치 범위를 넘었습니다.');
 const niSquared=ni*ni,product=n1*p1,logBalance=logN1+logP1-2*Math.log(ni);
 return {input:structuredClone(input),temperatureK,thermalEnergyEv:kT,n1_m3:n1,p1_m3:p1,en_s:en,ep_s:ep,diagnostics:{logDetailedBalanceRatio:logBalance,relativeDetailedBalanceMismatch:Math.abs(Math.expm1(logBalance)),n1TimesP1_m6:Number.isFinite(product)?product:null,niSquared_m6:Number.isFinite(niSquared)?niSquared:null,underflow:{n1:n1===0,p1:p1===0},kineticsDisabled:cn===0&&cp===0},trace:[{label:'전자 trap thermal density',formula:'n1 = ni exp[(Et−Ei)/(kBT)]',substitution:`ni=${ni} m⁻³, Et−Ei=${energy} eV, kBT=${kT} eV`,value:n1,unit:'m⁻³'},{label:'정공 trap thermal density',formula:'p1 = ni exp[−(Et−Ei)/(kBT)]',value:p1,unit:'m⁻³'},{label:'열방출 속도',formula:'en=cn n1; ep=cp p1',substitution:`cn=${cn}, cp=${cp} m³/s`,value:en,unit:'s⁻¹'},{label:'상세평형',formula:'n1 p1 = ni²',value:Math.exp(logBalance),unit:'ratio'}],assumptions:['단일 trap, 비축퇴 Boltzmann SRH 상세평형의 명시적 수학 확장입니다. 허용 논문의 전체 trap/ATLAS 모델을 복제한 것이 아닙니다.','Et−Ei는 intrinsic level 기준이며 valence/conduction band 기준 에너지와 자동 동일시하지 않습니다.','사용자 ni(T),capture coefficients 및 trap energy가 필수입니다. DOS·효과질량·capture cross-section·thermal velocity를 1 또는 다른 재료값으로 채우지 않습니다.','도펀트 Fermi 통계·degeneracy factors·tunnelling-assisted emission·field-enhanced emission은 포함하지 않습니다.']};
}

