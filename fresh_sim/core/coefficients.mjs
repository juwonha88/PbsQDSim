import {coefficientParameters,coefficient,finite,grid} from './local.mjs';
function prepare(p,label){return p?.kind==='zero'?{kind:'zero'}:coefficientParameters(p,label);}
export function runCoefficients(input){
 if(input.model!=='coefficients')throw Error('model은coefficients입니다.');
 const e=prepare(input.electron,'electron'),h=prepare(input.hole,'hole');finite(input.probeField,'probeField');
 const at=field=>{const alpha=e.kind==='zero'?0:coefficient(field,e),beta=h.kind==='zero'?0:coefficient(field,h);const k=alpha>0?beta/alpha:null;return{field,alpha,beta,k:Number.isFinite(k)?k:null};};
 const coefficients=grid(input.fieldMin,input.fieldMax,input.points).map(at),probe=at(input.probeField);
 const trace=[['전자','α',e,probe.alpha],['정공','β',h,probe.beta]].map(([label,symbol,p,value])=>({label:label+' 계수',formula:p.kind==='zero'?`${symbol}=0 (명시적 zero-coefficient law)`:`${symbol}=A exp[−(Ecrit/E)^m]`,substitution:p.kind==='zero'?'사용자가 명시한 근사':`A=${p.A} m⁻¹, Ecrit=${p.Ecrit} V/m, m=${p.exponent}, E=${probe.field} V/m`,value,unit:'m⁻¹'}));
 return{model:'coefficients',input:structuredClone(input),status:'computed',probe,coefficients,trace,assumptions:['폭·소자 전압·주입을 가정하지 않고 전계 의존 계수만 평가합니다.','계수식의 전계 지수와 유효질량은 별개입니다. 명시적 zero law는 임의 exponent를 채우지 않습니다.','bulk/enabled 및 원문 재료·온도·방향은 입력 출처를 확인해야 합니다. PbS 값을 자동 추정하지 않습니다.']};
}
