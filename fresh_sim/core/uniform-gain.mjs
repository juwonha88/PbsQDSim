// Uniform local limit: MQW paper (ACS Photonics 2024), Eqs.3–7.
// Empirical alpha/beta inputs; no quantum-well microscopic transport implied.
import {finite,multiplication} from './local.mjs';
function logExprel(x){
 if(Math.abs(x)<1e-5)return Math.log1p(x/2+x*x/6+x**3/24+x**4/120);
 if(x>50)return x+Math.log1p(-Math.exp(-x))-Math.log(x);
 return Math.log(Math.expm1(x)/x);
}
export function uniformGenerationGain(alpha,beta,width,absorption,illumination){
 finite(absorption,'absorption [m^-1]');
 if(!['electron_side','hole_side'].includes(illumination))throw Error('illumination: electron_side 또는 hole_side를 명시하세요.');
 const pure=multiplication(alpha,beta,width);
 if(pure.status!=='ok')return {...pure,Mmix:null};
 const d=(alpha-beta)*width,g=(illumination==='electron_side'?1:-1)*absorption*width;
 // Mpair(x)=Me exp[-(alpha-beta)x]; normalized G(x) proportional to exp[-signed gamma*x].
 const logM=Math.log(pure.Me)+logExprel(-g-d)-logExprel(-g);
 const Mmix=Math.exp(logM);
 return {...pure,Mmix:Number.isFinite(Mmix)?Math.max(1,Mmix):null};
}
