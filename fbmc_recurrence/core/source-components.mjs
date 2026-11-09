// Dolgos et al. JAP 111,073714 (2012), DOI 10.1063/1.3699313.
// Source formula evaluation only; NOT a full-band transport model.
import {number,integer} from './branching-kernel.mjs';
const gap=1.42,bounds=[1.82,4.5],parameters={electron:[{K:5.53e-4,c:3.94},{K:2.62e-2,c:8.15},{K:2.31,c:4.17}],hole:[{K:.402,c:3.93},{K:4.72,c:6.61},{K:66.8,c:4.26}]};
export function runSourceComponents(p){
 number(p.energyMinEv,'energyMinEv');number(p.energyMaxEv,'energyMaxEv',p.energyMinEv,true);if(p.energyMaxEv>7)throw Error('energyMaxEv: 이 예제는 원문 Fig.2의 7 eV 이내로 제한합니다.');integer(p.points,'points',2,501);number(p.probeEnergyEv,'probeEnergyEv');
 if(p.probeEnergyEv<p.energyMinEv||p.probeEnergyEv>p.energyMaxEv)throw Error('probeEnergyEv: 선택 에너지 범위 내여야 합니다.');number(p.splitRandom,'splitRandom');if(p.splitRandom>1)throw Error('splitRandom: 0..1이어야 합니다.');
 const rate=(E,name)=>{if(E<=gap)return 0;const a=parameters[name][E<=bounds[0]?0:E<=bounds[1]?1:2];return a.K*(E-gap)**a.c*1e12;};
 const rates=Array.from({length:p.points},(_,i)=>{const energyEv=p.energyMinEv+(p.energyMaxEv-p.energyMinEv)*i/(p.points-1);return {energyEv,electronRateS:rate(energyEv,'electron'),holeRateS:rate(energyEv,'hole')};});
 const E=p.probeEnergyEv,sum=.350*E-.501,other=E-gap-sum,valid=sum>=0&&other>=0;
 const daughters=valid?[{carrier:'same-1',energyEv:sum*p.splitRandom},{carrier:'same-2',energyEv:sum*(1-p.splitRandom)},{carrier:'opposite',energyEv:other}]:[];
 const energyResidualEv=valid?daughters.reduce((s,d)=>s+d.energyEv,0)+gap-E:null;
 return {model:'source_components',status:valid?'computed_source_formula_only':'daughter_fit_out_of_range',input:structuredClone(p),rates,daughters,probe:{energyEv:E,electronRateS:rate(E,'electron'),holeRateS:rate(E,'hole'),sameSpeciesSumEv:sum,oppositeSpeciesEnergyEv:other,energyResidualEv},trace:[{label:'표의 이온화율',formula:'WII = K(E − Eg)^c × 10^12 [s^-1]',note:'K는 ps 단위 표를 사용합니다. 원문 3구간 반올림 계수의 작은 경계 불연속을 보정하지 않습니다.'},{label:'같은 종류 자손 둘의 에너지 합',formula:'S = 0.350 E − 0.501 [eV]',value:sum,unit:'eV'},{label:'에너지 배분',formula:'E1 = S r; E2 = S(1−r); E3 = E − Eg − S',value:energyResidualEv,unit:'eV',note:valid?'합 보존은 물리 모델의 검증과 다릅니다.':'음수를 0으로 잘라 계산하지 않습니다. 원문의 선형 근사가 이 에너지에서 유효하지 않습니다.'}],assumptions:['GaAs, Dolgos 2012 PDF pp.4-7 Tables I-III, Eqs.9-17.','논문 물성식 계산입니다. 수송 MC, FBMC, APD gain을 계산한 결과가 아닙니다.','반올림된 계수의 경계 차이와 문턱 부근 자손 근사의 한계를 유지합니다.','다른 포논 보정과 합쳐 실제 재료 모델로 사용하려면 별도 검증이 필요합니다.']};
}
