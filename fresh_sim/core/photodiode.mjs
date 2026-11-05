import {runDd} from './dd.mjs';
import {runOptics,measuredMultiplication} from './optics.mjs';
import {prepareDdContacts} from './semiconductor.mjs';
export function runPhotodiode(input){
 const optical=runOptics(input.optics),prepared=prepareDdContacts(input.dd,input.contactModels),base=prepared.dd;
 if(base.x.length!==optical.xNodesM.length||base.x.some((v,i)=>v!==optical.xNodesM[i]))throw Error('광학 node dual volume와 DD x를 같은 격자로 지정하세요. 자동 재표본화하지 않습니다.');
 const lightInput={...base,generation:[...optical.generationFree_m3_s_node]},darkInput={...base,generation:base.x.map(()=>0)};
 const dark=runDd(darkInput),light=runDd(lightInput),area=input.optics.areaM2;
 const current=r=>r.converged?-area*r.probe.currentDensityRight_A_m2:null;
 const Idark=current(dark),Ilight=current(light),normal=input.normalization;
 if(!normal||!['none','specified','optical_model','ii_off_reference'].includes(normal.primarySource))throw Error('normalization.primarySource를 명시하세요.');
 if(!['signed','magnitude'].includes(normal.convention))throw Error('normalization.convention을 signed/magnitude로 지정하세요.');
 let primary=null,reference=null;
 if(normal.primarySource==='specified'){if(typeof normal.primaryCurrentA!=='number'||!Number.isFinite(normal.primaryCurrentA))throw Error('primaryCurrentA를 명시하세요.');primary=normal.primaryCurrentA;}
 if(normal.primarySource==='optical_model')primary=optical.probe.primaryCurrentA;
 if(normal.primarySource==='ii_off_reference'){
  const offDark=base.impactIonization?runDd({...darkInput,impactIonization:false}):dark,offLight=base.impactIonization?runDd({...lightInput,impactIonization:false}):light;
  const a=current(offDark),b=current(offLight);primary=a===null||b===null?null:b-a;reference={dark:offDark,light:offLight,photocurrentA:primary};
 }
 const normalized=measuredMultiplication([{voltageV:base.contacts.right.potential-base.contacts.left.potential,darkCurrentA:Idark,lightCurrentA:Ilight,primaryCurrentA:primary}],{convention:normal.convention})[0];
 const converged=dark.converged&&light.converged&&(!reference||(reference.dark.converged&&reference.light.converged));
 return{model:'photodiode',input:structuredClone(input),status:converged?'converged':'not_converged',probe:{darkCurrentA:Idark,lightCurrentA:Ilight,photocurrentA:normalized.photocurrentA,primaryCurrentA:primary,normalizedPhotocurrent:normalized.Mexp,generationChargeEquivalentA:optical.probe.generationChargeEquivalentA},optics:optical,dark,light,reference,contacts:prepared.contacts,normalization:normalized,trace:[...optical.trace,...(prepared.contacts?.trace??[]),{label:'광학→수송 생성',formula:'Gnode = absorbed photons × free yield / dual volume',substitution:'같은 x와 control-volume mapping; 수집 효율/증배를 G에 중복 포함하지 않음',value:optical.probe.generatedPairsPerSecond,unit:'pairs/s'},...light.trace,{label:'광전류 기준',formula:'Iphoto = Ilight−Idark; ratio = Iphoto/Iprimary',substitution:`primarySource=${normal.primarySource}, convention=${normal.convention}`,value:normalized.Mexp,unit:'1'}],assumptions:['동일 배경의 dark/light 자기일관 수송과 보존형 광학 G를 연결합니다.','전류는 오른쪽 전극에서 소자로 들어가는 방향 I=−A Jright입니다.','정규화 결과는 사용자가 지정한 일차 전류 기준의 비율이며 순수 avalanche M으로 자동 부르지 않습니다.','ii_off_reference는 같은 수송 모델에서 II를 끈 dark/light 차이입니다. 그 차이에도 트랩·주입·수집 효과가 포함될 수 있습니다.','광학 적층의 다른 alpha를 입력해도 전기적 이종접합 band offset을 자동 생성하지 않습니다. 현재 DD는 nondegenerate uniform-band입니다.']};
}
