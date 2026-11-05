import {finite,multiplication} from './local.mjs';
const forbidden=new Set(['__proto__','prototype','constructor']);
export function parts(path){if(typeof path!=='string'||!path.length)throw Error('명시적 parameter path가 필요합니다.');const p=path.split('.');if(p.some(s=>!/^\w+$/.test(s)||forbidden.has(s)))throw Error('허용되지 않은 parameter path');return p;}
export function valueAt(object,path){return parts(path).reduce((o,k)=>o?.[k],object);}
export function withChanges(input,changes){const copy=structuredClone(input);for(const [path,value]of Object.entries(changes)){const p=parts(path);let target=copy;for(const k of p.slice(0,-1)){if(target[k]===null||typeof target[k]!=='object')throw Error(`존재하지 않는 입력 경로: ${path}`);target=target[k];}if(!Object.hasOwn(target,p.at(-1)))throw Error(`존재하지 않는 입력 경로: ${path}`);target[p.at(-1)]=structuredClone(value);}return copy;}
function metrics(result,paths){const failed=/(breakdown|fail|nonphysical|supercritical|numerical_limit|singular|no_finite|censored|truncated|not_converged|initialization_failed)/.test(result.status??result.probe?.status??'');return Object.fromEntries(paths.map(path=>{let value=failed?null:valueAt(result,path);if(value===undefined&&failed)value=null;if(value!==null&&!(typeof value==='number'&&Number.isFinite(value)))throw Error(`수치 관측량이 아닙니다: ${path}`);return[path,value];}));}
export function runSweep(input,evaluate){
  if(!input.base||['sweep','fit','compare'].includes(input.base.model))throw Error('base는 단일 계산 모델이어야 합니다.');
  if(!Array.isArray(input.metrics)||input.metrics.length<1||input.metrics.length>12)throw Error('metrics에 수치 결과 경로 1–12개를 지정하세요.');
  let cases=input.cases;
  if(input.axis){const {path,values}=input.axis;parts(path);if(!Array.isArray(values))throw Error('axis.values 배열이 필요합니다.');cases=values.map(value=>({label:String(value),overrides:{[path]:value}}));}
  if(!Array.isArray(cases)||!cases.length||cases.length>200)throw Error('조건은 1–200개가 필요합니다.');
  const rows=cases.map((c,index)=>{const parameters=withChanges(input.base,c.overrides??{}),r=evaluate(parameters);return {index,label:String(c.label??index),parameters:c.overrides??{},status:r.status??r.probe?.status??'computed',...metrics(r,input.metrics)};});
  return {model:'sweep',input:structuredClone(input),probe:{conditions:rows.length},rows,trace:[{label:'동일 모델의 조건별 계산',formula:'yk = f(θ with explicit overrides k)',substitution:`${rows.length}개 조건; ${input.metrics.join(', ')}`,value:rows.length,unit:'conditions'}],assumptions:['입력에 명시한 조건만 바꿉니다. 온도 물성·두께별 광흡수·트랩 변화를 자동 생성하지 않습니다.','조건별 비수렴 상태와 null 관측량을 보존합니다. 실험 검증 성공을 의미하지 않습니다.']};
}
export function runCompare(input,evaluate){
  if(!['device','dd'].includes(input.base?.model))throw Error('II OFF/ON의 공통 배경 비교는 device 또는 dd 모델을 지정하세요.');
  if(!Array.isArray(input.metrics)||!input.metrics.length)throw Error('metrics가 필요합니다.');
  const off=evaluate(withChanges(input.base,{impactIonization:false}));
  const on=evaluate(withChanges(input.base,{impactIonization:true}));
  const a=metrics(off,input.metrics),b=metrics(on,input.metrics);
  return {model:'compare',input:structuredClone(input),status:[off,on].every(r=>['solved','converged'].includes(r.status))?'computed':'partial_failure',probe:{backgroundIdentical:true},rows:input.metrics.map(metric=>({metric,offStatus:off.status,onStatus:on.status,off:a[metric],on:b[metric],difference:a[metric]===null||b[metric]===null?null:b[metric]-a[metric]})),off,on,trace:[{label:'동일 배경 모델 비교',formula:'Δy = f(θ, II=ON) − f(θ, II=OFF)',substitution:'배경 charge·접촉/주입·μ·G는 같은 입력을 복제해 고정',value:true,unit:'same background'}],assumptions:['II 스위치 외 입력을 동일하게 유지한 계산 비교입니다. DD에서는 그에 따른 이동 전하와 전기장을 다시 풉니다.','모델 비교만으로 실제 소자의 증배 기원을 식별하지는 않습니다.']};
}
export function invertPair(Me,Mh,width){
  finite(width,'width',0,false);finite(Me,'Me',1);finite(Mh,'Mh',1);
  if(Me===1&&Mh===1)return{alpha:0,beta:0,k:null,...multiplication(0,0,width)};
  if(Me===1){const beta=Math.log(Mh)/width;return{alpha:0,beta,k:null,...multiplication(0,beta,width)};}
  if(Mh===1){const alpha=Math.log(Me)/width;return{alpha,beta:0,k:0,...multiplication(alpha,0,width)};}
  const difference=Me-Mh;
  const logarithm=Math.abs(difference)<.5*Math.max(Me,Mh)?Math.log1p(difference/Mh):Math.log(Me)-Math.log(Mh);
  const logRatio=difference===0?1/Me:logarithm/difference;
  const alpha=(Me-1)*logRatio/width,beta=(Mh-1)*logRatio/width;
  return {alpha,beta,k:beta/alpha,...multiplication(alpha,beta,width)};
}
export function runInverse(input){
  finite(input.width,'width',0,false);
  if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>2001)throw Error('rows에 field,Me,Mh를 가진 자료를 입력하세요.');
  const rows=input.rows.map(row=>{
    finite(row.field,'field');const result=invertPair(row.Me,row.Mh,input.width);let envelope=null;
    if(row.deltaMe!==undefined||row.deltaMh!==undefined){finite(row.deltaMe,'deltaMe');finite(row.deltaMh,'deltaMh');const samples=[];for(const e of [-1,1])for(const h of [-1,1]){const Me=row.Me+e*row.deltaMe,Mh=row.Mh+h*row.deltaMh;if(Me<1||Mh<1)continue;samples.push(invertPair(Me,Mh,input.width));}envelope=samples.length===4?{alphaMin:Math.min(...samples.map(s=>s.alpha)),alphaMax:Math.max(...samples.map(s=>s.alpha)),betaMin:Math.min(...samples.map(s=>s.beta)),betaMax:Math.max(...samples.map(s=>s.beta))}:null;}
    return {field:row.field,observedMe:row.Me,observedMh:row.Mh,...result,envelope};
  });
  const r=rows[0];return {model:'inverse',input:structuredClone(input),probe:r,rows,trace:[{label:'동일 조건의 두 주입 이득 역산',formula:'α=(Me−1) ln(Me/Mh) / [W(Me−Mh)]; β=(Mh−1) ln(Me/Mh) / [W(Me−Mh)]',substitution:`Me=${r.observedMe}, Mh=${r.observedMh}, W=${input.width} m`,value:r.alpha,unit:'m⁻¹'},{label:'계수비',formula:'k = (Mh−1)/(Me−1) = β/α',substitution:`α=${r.alpha}, β=${r.beta}`,value:r.k,unit:'1'}],assumptions:['균일 전계·국소·순수 전자/정공 주입의 같은 재료·같은 폭·같은 배경 조건을 전제로 합니다.','같은 점에서 역산한 계수로 원래 이득을 복원한 결과는 자기일치 검사이며 독립 실험 예측이 아닙니다.','envelope는 사용자가 입력한 delta의 네 corner 민감도이며 통계 신뢰구간이 아닙니다. 경계가 M<1이면 null입니다.']};
}

// Small symmetric eigensolver for local Fisher diagnostics; no prior or error floor is invented.
function eigenSymmetric(matrix){const a=matrix.map(r=>r.slice()),n=a.length,v=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));for(let it=0;it<100*n*n;it++){let p=0,q=1,max=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(a[i][j])>max){max=Math.abs(a[i][j]);p=i;q=j;}if(max<1e-13*Math.max(1,...a.map((r,i)=>Math.abs(r[i]))))break;const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(angle),s=Math.sin(angle);const app=a[p][p],aqq=a[q][q],apq=a[p][q];for(let k=0;k<n;k++)if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;}a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;for(let k=0;k<n;k++){const x=v[k][p],y=v[k][q];v[k][p]=c*x-s*y;v[k][q]=s*x+c*y;}}return {values:a.map((r,i)=>r[i]),vectors:v};}
export function runFit(input,evaluate){
  if(!input.base||!['local','device'].includes(input.base.model))throw Error('fit은 local/device 모델을 지원합니다. 비국소·에너지 MC의 noisy/고비용 fit은 자동 수행하지 않습니다.');
  const ps=input.parameters;
  if(!Array.isArray(ps)||!ps.length||ps.length>6)throw Error('추정 파라미터는 1–6개입니다.');
  if(new Set(ps.map(p=>p.path)).size!==ps.length)throw Error('같은 추정 파라미터 경로를 중복 지정할 수 없습니다.');
  if(!Array.isArray(input.rows)||!input.rows.length)throw Error('보정/검증 rows가 필요합니다.');
  const max=input.maxEvaluations;if(!Number.isInteger(max)||max<30||max>5000)throw Error('maxEvaluations는30–5000 정수입니다.');
  const tolerance=finite(input.tolerance,'tolerance',0,false);
  ps.forEach(p=>{parts(p.path);finite(p.min,p.path+'.min',-Number.MAX_VALUE);finite(p.max,p.path+'.max',-Number.MAX_VALUE);if(p.min>=p.max||!['linear','log'].includes(p.scale)||(p.scale==='log'&&p.min<=0))throw Error('parameter bounds/scale를 확인하세요.');const initial=valueAt(input.base,p.path);if(!Number.isFinite(initial)||initial<p.min||initial>p.max)throw Error('base의 파라미터는 탐색 범위 내 명시적 초기값이어야 합니다.');});
  const training=input.rows.filter(r=>r.split==='calibration'),holdout=input.rows.filter(r=>r.split==='holdout');
  if(training.length+holdout.length!==input.rows.length||training.length===0)throw Error('각 row.split을 calibration 또는 holdout으로 지정하세요.');
  for(const r of input.rows){if(!r.observed||!Object.keys(r.observed).length)throw Error('관측량을 지정하세요.');for(const [key,value]of Object.entries(r.observed)){parts(key);if(!Number.isFinite(value))throw Error('관측값은 유한 숫자여야 합니다.');finite(r.sigma?.[key],`sigma.${key}`,0,false);}}
  const n=ps.length,transform=(v,p)=>p.scale==='log'?Math.log(v):v,untransform=(v,p)=>p.scale==='log'?Math.exp(v):v;
  const lower=ps.map(p=>transform(p.min,p)),upper=ps.map(p=>transform(p.max,p));
  const initial=ps.map((p,i)=>(transform(valueAt(input.base,p.path),p)-lower[i])/(upper[i]-lower[i]));
  const toInput=x=>withChanges(input.base,Object.fromEntries(ps.map((p,i)=>[p.path,untransform(lower[i]+x[i]*(upper[i]-lower[i]),p)])));
  let evaluations=0;
  const errors=(x,data)=>{const base=toInput(x),all=[];for(const row of data){const result=evaluate(withChanges(base,row.overrides??{}));for(const [key,observed]of Object.entries(row.observed)){const prediction=valueAt(result,key);if(!Number.isFinite(prediction))throw Error('최적화중 비유한/비수렴 관측량');all.push((prediction-observed)/row.sigma[key]);}}return all;};
  const score=x=>{if(evaluations>=max)return 1e100;evaluations++;if(x.some(v=>v<0||v>1))return 1e100;try{return errors(x,training).reduce((s,r)=>s+r*r,0);}catch{return 1e100;}};
  let simplex=[{x:initial,f:score(initial)},...initial.map((_,i)=>{const x=initial.slice();x[i]=x[i]>.9?x[i]-.08:x[i]+.08;return{x,f:score(x)};})];
  let converged=false;
  while(evaluations<max){simplex.sort((a,b)=>a.f-b.f);const best=simplex[0],worst=simplex[n];const spread=Math.max(...simplex.slice(1).map(s=>Math.max(...s.x.map((v,i)=>Math.abs(v-best.x[i])))));if(spread<tolerance&&Math.abs(worst.f-best.f)<tolerance*(1+Math.abs(best.f))){converged=true;break;}const center=initial.map((_,i)=>simplex.slice(0,n).reduce((s,a)=>s+a.x[i],0)/n);const point=factor=>center.map((c,i)=>c+factor*(c-worst.x[i]));const rx=point(1),ref={x:rx,f:score(rx)};if(ref.f<best.f){const ex=point(2),expanded={x:ex,f:score(ex)};simplex[n]=expanded.f<ref.f?expanded:ref;}else if(ref.f<simplex[n-1].f)simplex[n]=ref;else{const outside=ref.f<worst.f,cx=center.map((c,i)=>c+.5*((outside?ref.x[i]:worst.x[i])-c)),contracted={x:cx,f:score(cx)};if(contracted.f<(outside?ref.f:worst.f))simplex[n]=contracted;else simplex=simplex.map((s,i)=>{if(!i)return s;const x=s.x.map((v,j)=>(v+best.x[j])/2);return{x,f:score(x)};});}}
  simplex.sort((a,b)=>a.f-b.f);const best=simplex[0];
  if(best.f>=1e99)return {model:'fit',input,probe:{objective:null},status:'no_finite_solution',parameters:[],rows:[],trace:[],assumptions:['탐색 범위에서 유한한 모델 출력을 찾지 못했습니다.']};
  const fitInput=toInput(best.x),res=errors(best.x,training);let jac=null,jacobianError=null;
  try{jac=ps.map((p,i)=>{const h=1e-5,lo=best.x.slice(),hi=best.x.slice();lo[i]=Math.max(0,lo[i]-h);hi[i]=Math.min(1,hi[i]+h);const a=errors(lo,training),b=errors(hi,training);return a.map((v,k)=>(b[k]-v)/(hi[i]-lo[i]));});}catch(error){jacobianError=error.message;}
  const fisher=jac?jac.map(a=>jac.map(b=>a.reduce((s,v,i)=>s+v*b[i],0))):null,eig=fisher?eigenSymmetric(fisher):null;
  const top=eig?Math.max(...eig.values):null,bottom=eig?Math.min(...eig.values):null,condition=bottom>0?top/bottom:null;
  const boundary=best.x.some(x=>x<.01||x>.99),identified=eig!==null&&bottom>top*1e-10&&!boundary;
  const covariance=identified?ps.map((_,i)=>ps.map((__,j)=>eig.values.reduce((s,v,k)=>s+eig.vectors[i][k]*eig.vectors[j][k]/v,0))):null;
  const parameters=ps.map((p,i)=>{const value=valueAt(fitInput,p.path),se=covariance?Math.sqrt(Math.max(0,covariance[i][i]))*(upper[i]-lower[i])*(p.scale==='log'?value:1):null;return{path:p.path,value,standardError:se,lower95:se===null?null:value-1.96*se,upper95:se===null?null:value+1.96*se,boundary:best.x[i]<.01||best.x[i]>.99};});
  const rows=input.rows.map((row,index)=>{const r=evaluate(withChanges(fitInput,row.overrides??{}));return {index,split:row.split,predictionStatus:r.status??r.probe?.status??'computed',observed:row.observed,predicted:metrics(r,Object.keys(row.observed)),sigma:row.sigma};});
  let holdoutObjective=null,holdoutError=null;if(holdout.length)try{holdoutObjective=errors(best.x,holdout).reduce((s,r)=>s+r*r,0);}catch(error){holdoutError=error.message;}
  return {model:'fit',input:structuredClone(input),status:converged?'optimizer_converged':'evaluation_limit',probe:{objective:best.f,holdoutObjective,evaluations,identified,condition},parameters,rows,fittedInput:fitInput,diagnostics:{fisher,jacobianError,holdoutError,boundary,correlation:covariance?covariance.map((r,i)=>r.map((v,j)=>v/Math.sqrt(covariance[i][i]*covariance[j][j]))):null,calibrationResiduals:res,observations:res.length,degreesOfFreedom:res.length-n},trace:[{label:'보정 목적함수',formula:'χ² = Σcalibration [(f(θ)−y)/σ]²',substitution:`${res.length} observations, ${n} parameters; holdout excluded`,value:best.f,unit:'1'},{label:'국소 식별성',formula:'Fisher = JᵀJ',substitution:`condition=${condition}; normalized parameter coordinates`,value:identified,unit:'identified' }],assumptions:['명시한 sigma를 독립 오차의 표준편차로 보는 국소 Fisher 근사입니다. 임의 오차바닥을 넣지 않습니다.','holdout은 최적화에 사용하지 않습니다. 이 데이터에 이미 모델을 선택했다면 새 독립 실험 검증이 아닙니다.','단일 시작 Nelder–Mead이며 전역 최적해·파라미터 유일성·모델 원인 선택을 보장하지 않습니다.','95% 구간은 선형화 근사이며 배경 오차를 전파하지 않습니다. 경계 또는 비식별 해에는 구간을 반환하지 않습니다.','maxEvaluations는 optimizer 목적함수 호출 예산입니다. 마지막 Jacobian·예측 진단은 별도로 계산합니다.']};
}
