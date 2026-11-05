import {buildContact,evaluateContact} from './contacts.mjs';
import {evaluateConditionTable,trapThermalParameters} from './conditions.mjs';
export function runContacts(input){const contact=buildContact(input.contact);return{model:'contacts',input:structuredClone(input),status:'computed_explicit_contact_closure',probe:{nEq_m3:contact.nEq_m3,pEq_m3:contact.pEq_m3,ni_m3:contact.ni_m3,electronExchangeVelocity_m_s:contact.sN_m_s,holeExchangeVelocity_m_s:contact.sP_m_s},contact,surface:input.surface?evaluateContact(contact,input.surface):null,trace:contact.trace,assumptions:contact.assumptions};}
export function runConditions(input){
 const rows=[],trace=[];let trap=null;
 if(input.table){const points=input.points??(input.point?[input.point]:null);if(!Array.isArray(points)||!points.length||points.length>2001)throw Error('point 또는 points 배열을 지정하세요.');for(const point of points){const r=evaluateConditionTable(input.table,point);rows.push({...point,value:r.value});trace.push(...r.trace);}}
 if(input.trap){trap=trapThermalParameters(input.trap);trace.push(...trap.trace);}
 if(!input.table&&!input.trap)throw Error('물성 table 또는 trap 열평형 입력이 필요합니다.');
 return{model:'conditions',input:structuredClone(input),status:'computed_explicit_material_table',probe:{value:rows[0]?.value??null},rows,trap,trace,assumptions:['사용자가 제공한 표 안에서만 물성을 보간합니다. 외삽이나 새로운 온도 법칙을 생성하지 않습니다.','trap 열방출은 입력한 intrinsic 기준 에너지와 capture 계수의 비축퇴 상세평형 모델입니다.']};
}
export function prepareDdContacts(base,models){
 const dd=structuredClone(base);if(!models)return {dd,contacts:null};
 if(!['provided_potential','external_bias_plus_built_in'].includes(models.potentialConvention))throw Error('contactModels.potentialConvention을 명시하세요.');
 const left=buildContact(models.left),right=buildContact(models.right);
 for(const c of [left,right])if(c.temperatureK!==dd.temperatureK)throw Error('DD와 접촉 모델의 온도가 일치해야 합니다.');
 for(const key of ['Nc_m3','Nv_m3','bandgapEv'])if(models.left[key]!==models.right[key])throw Error('현재 uniform-band SG의 양 접촉은 같은 반도체 DOS와 gap을 사용해야 합니다.');
 dd.intrinsicDensity=dd.x.map(()=>left.ni_m3);
 for(const side of ['left','right']){const c=side==='left'?left:right;dd.contacts[side]={...dd.contacts[side],nEq:c.nEq_m3,pEq:c.pEq_m3,sElectron:c.sN_m_s,sHole:c.sP_m_s};}
 const builtInVoltageV=models.left.electronBarrierEv-models.right.electronBarrierEv;
 if(models.potentialConvention==='external_bias_plus_built_in'){
  if(typeof models.appliedVoltageV!=='number'||!Number.isFinite(models.appliedVoltageV))throw Error('appliedVoltageV가 필요합니다.');
  dd.contacts.right.potential=dd.contacts.left.potential+builtInVoltageV+models.appliedVoltageV;
 }
 return{dd,contacts:{left,right,builtInVoltageV,potentialConvention:models.potentialConvention,trace:[...left.trace,...right.trace,{label:'전극의 열평형 전위 차이',formula:'Vbi = phi_n,left − phi_n,right (uniform Nc,Ev/Ec)',value:builtInVoltageV,unit:'V'}]}};
}
