// Figure orchestration only. Every physical calculation delegates to shared cores.
import {finite,grid,coefficientParameters,coefficient,multiplication,noiseFromGains} from './local.mjs';
import {runPath} from './path.mjs';
import {runNonlocal} from './nonlocal.mjs';
import {runCoefficients} from './coefficients.mjs';
import {uniformGenerationGain} from './uniform-gain.mjs';
export function runPaperFigure(input){
 const series=[],trace=[],details=[];let failed=false;
 const add=(label,rows,dots=false)=>series.push({label,rows,dots});
 const branches=()=>{if(!Array.isArray(input.branches)||!input.branches.length||input.branches.length>16)throw Error('branches: 1–16개가 필요합니다.');return input.branches;};
 if(input.kind==='coefficients'&&input.quantity==='ratio'){
  const bs=branches(),fields=grid(input.fieldMin,input.fieldMax,input.points);
  finite(input.fieldScale,'fieldScale',0,false);
  if(bs.length%2)throw Error('ratio: 전자·정공 branch 쌍이 필요합니다.');
  for(let i=0;i<bs.length;i+=2){
   const r=runCoefficients({model:'coefficients',electron:bs[i].parameters,hole:bs[i+1].parameters,fieldMin:input.fieldMin,fieldMax:input.fieldMax,probeField:fields[0],points:input.points});
   add(bs[i].name.replace(/ alpha$/,''),r.coefficients.map(p=>({x:p.field*input.fieldScale,y:p.k})));
   trace.push(...r.trace,{label:bs[i].name+' ratio',formula:'k(E)=beta(E)/alpha(E)',value:r.probe.k,unit:'1'});
  }
 }else if(input.kind==='uniform_gain'){
  const fields=grid(input.fieldMin,input.fieldMax,input.points);finite(input.fieldScale,'fieldScale',0,false);
  if(!['electron','mixed'].includes(input.injection))throw Error('injection: electron 또는 mixed를 명시하세요.');
  if(typeof input.subtractOne!=='boolean')throw Error('subtractOne을 명시하세요.');
  for(const b of branches()){
   const e=coefficientParameters(b.electron,b.name+' electron'),h=coefficientParameters(b.hole,b.name+' hole');finite(b.widthM,'widthM',0,false);
   add(b.name,fields.map(E=>{const a=coefficient(E,e),beta=coefficient(E,h),r=input.injection==='electron'?multiplication(a,beta,b.widthM):uniformGenerationGain(a,beta,b.widthM,input.absorption,input.illumination),M=input.injection==='electron'?r.Me:r.Mmix;return{x:E*input.fieldScale,y:M===null?null:M-(input.subtractOne?1:0)};}));
   trace.push({label:b.name+' source parameters',formula:'alpha,beta=A exp[-(Ecrit/E)^m]; local uniform-field multiplication',substitution:JSON.stringify({electron:e,hole:h,widthM:b.widthM}),value:null,unit:'SI'});
  }
  trace.push({label:'uniform local gain',formula:input.injection==='electron'?'Me=(alpha-beta)/[alpha exp(-(alpha-beta)W)-beta]':'Mmix=integral[G(x) Me exp(-(alpha-beta)x)]/integral[G(x)]',substitution:input.injection==='mixed'?`G(x) proportional to exp(-signed gamma*x); gamma=${input.absorption} m^-1; ${input.illumination}`:'pure electron injection; no beta=0 approximation',value:null,unit:'1',note:'MQW Eqs.3-7 local limit; not the nonlocal RPL noise calculation. Breakdown points are null.'});
 }else if(input.kind==='coefficients'){
  finite(input.inverseFieldScale,'inverseFieldScale',0,false);finite(input.coefficientScale,'coefficientScale',0,false);
  const fields=grid(input.fieldMin,input.fieldMax,input.points);if(fields[0]<=0)throw Error('전계는 양수여야 합니다.');
  for(const b of branches()){
   const p=coefficientParameters(b.parameters,b.name),rows=fields.map(field=>({x:input.inverseFieldScale/field,y:coefficient(field,p)*input.coefficientScale})).sort((a,b)=>a.x-b.x);
   add(b.name,rows);trace.push({label:b.name,formula:'a(E)=A exp[−(Ecrit/E)^m]',substitution:JSON.stringify(p),value:rows[0].y,unit:input.plot.yLabel});
  }
 }else if(input.kind==='noise'){
  const gains=grid(input.gainMin,input.gainMax,input.points);if(gains[0]<1)throw Error('M≥1이 필요합니다.');
  for(const b of branches()){finite(b.k,'k');add(b.name,gains.map(M=>({x:M,y:noiseFromGains(M,1+b.k*(M-1)).Fe})));}
  trace.push({label:'국소 잡음 기준선',formula:'Fe = k M + (1−k)(2−1/M)',substitution:'같은 local 코어의 noiseFromGains 호출; k=β/α',value:null,unit:'1'});
 }else if(input.kind==='path'){
  const r=runPath(input.path);details.push(r);trace.push(...r.trace);
  finite(input.distanceScale,'distanceScale',0,false);finite(input.densityScale,'densityScale',0,false);
  add('전자 hₑ(x)',[...r.path].reverse().map(p=>({x:-p.distance*input.distanceScale,y:p.pdfElectron*input.densityScale})));
  add('정공 hₕ(x)',r.path.map(p=>({x:p.distance*input.distanceScale,y:p.pdfHole*input.densityScale})));
 }else if(input.kind==='electron_gain'){
  finite(input.fieldScale,'fieldScale',0,false);const p=coefficientParameters(input.electron,'electron'),fields=grid(input.fieldMin,input.fieldMax,input.points);
  if(typeof input.subtractOne!=='boolean')throw Error('subtractOne을 명시하세요.');
  for(const b of branches()){
   finite(b.widthM,'widthM',0,false);
   add(b.name,fields.map(E=>{const r=multiplication(coefficient(E,p),0,b.widthM);return{x:E*input.fieldScale,y:r.Me===null?null:r.Me-(input.subtractOne?1:0)};}));
   trace.push({label:b.name,formula:'β=0; M=exp[α(E)W]',substitution:`W=${b.widthM} m; electron=${JSON.stringify(p)}`,value:null,unit:'1'});
  }
 }else if(input.kind==='gain_from_field'){
  if(!Array.isArray(input.cases)||!input.cases.length||input.cases.length>10)throw Error('cases: 1–10개가 필요합니다.');
  const rows=[];
  for(const c of input.cases){finite(c.voltageV,'voltageV');const r=runNonlocal(c.input);details.push({voltageV:c.voltageV,result:r});const ok=r.status==='converged';if(!ok)failed=true;rows.push({x:c.voltageV,y:ok?r.probe.M:null});trace.push(...r.trace.map(t=>({...t,label:`${c.voltageV} V · ${t.label}`})));}
  add('원문 E(x)를 입력한 현재 계산',rows,true);
 }else throw Error('지원하지 않는 Figure 계산 종류입니다.');
 const p=input.plot;if(!p)throw Error('plot 설정이 필요합니다.');
 for(const k of ['xMin','xMax','yMin','yMax'])if(!Number.isFinite(p[k]))throw Error('plot 범위는 유한 숫자여야 합니다.');
 if(p.xMax<=p.xMin||p.yMax<=p.yMin||p.logX&&p.xMin<=0||p.logY&&p.yMin<=0)throw Error('plot 범위를 확인하세요.');
 return{model:'paper_figure',input:structuredClone(input),status:failed?'partial_failure':'computed',series,plot:structuredClone(p),details,probe:{series:series.length,points:series.reduce((n,s)=>n+s.rows.length,0)},trace,assumptions:['선택한 Figure의 입력을 공유 물리 코어로 새로 계산했습니다. 저장된 계산 결과나 문서 이미지를 계산 결과로 대신 표시하지 않습니다.','원문 이미지와 비교 판정은 원래 입력 조건에 대한 기록입니다. 입력을 수정한 결과의 재현 성공을 자동 보장하지 않습니다.']};
}
