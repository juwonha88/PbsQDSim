// Source contracts: research/nonlocal_contract.md. No material constants are implicit.
import {finite,coefficientParameters,coefficient,VERSION} from './local.mjs';
const MAX_POINTS=1601;
function interpolation(points,key,x){
  if(x<=points[0].x)return points[0][key];
  if(x>=points.at(-1).x)return points.at(-1)[key];
  let lo=0,hi=points.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(points[m].x<=x)lo=m;else hi=m;}
  if(points[lo][key]===points[hi][key])return points[lo][key];
  const t=(x-points[lo].x)/(points[hi].x-points[lo].x);
  return points[lo][key]*(1-t)+points[hi][key]*t;
}
function positionGrid(width,n){
  return Array.from({length:n},(_,i)=>i===n-1?width:width*i/(n-1));
}
function orderedProfile(points,key,label){
  if(!Array.isArray(points)||points.length<2||points.length>2001)throw new Error(`${label}: 2–2001개 좌표가 필요합니다.`);
  const p=points.map(v=>({x:finite(v.x,`${label}.x`),[key]:finite(v[key],`${label}.${key}`)}));
  if(p[0].x!==0)throw new Error(`${label}: 시작 좌표는 0 m입니다.`);
  for(let i=1;i<p.length;i++)if(p[i].x<=p[i-1].x)throw new Error(`${label}: x는 중복 없이 증가해야 합니다.`);
  return p;
}
function carrier(p,label){
  const thresholdEv=finite(p?.thresholdEv,label+'.thresholdEv');
  if(p.table===undefined)return {...coefficientParameters(p,label),thresholdEv};
  if(['A','Ecrit','exponent'].some(k=>p[k]!==undefined))throw Error(label+' · 계수 표와 계수식 중 하나만 선택하세요.');
  if(!Array.isArray(p.table)||p.table.length<2||p.table.length>2000)throw Error(label+' · 계수 표는 2–2000행입니다.');
  const table=p.table.map(({field,value})=>({x:finite(field,label+'.field'),value:finite(value,label+'.coefficient')}));
  if(table.some((r,i)=>i&&r.x<=table[i-1].x))throw Error(label+' · 전계가 중복 없이 증가해야 합니다.');
  return {thresholdEv,table};
}
function rateAt(field,p){
  if(!p.table)return coefficient(field,p);
  if(field<p.table[0].x||field>p.table.at(-1).x)throw Error('전계 '+field+' V/m가 계수 표 범위 밖입니다.');
  return interpolation(p.table,'value',field);
}
/** Uniform-field hard-threshold definition only; not a nonuniform local conversion. */
export function bulkToEnabled(bulk,deadSpace){
  finite(bulk,'bulk coefficient');finite(deadSpace,'deadSpace');
  if(bulk===0)return 0;
  if(bulk*deadSpace>=1)throw new Error('bulk × deadSpace < 1 조건이 필요합니다. enabled 계수를 정할 수 없습니다.');
  const enabled=bulk/(1-bulk*deadSpace);
  if(!Number.isFinite(enabled))throw new Error('bulk→enabled 변환이 수치 범위를 넘었습니다.');
  return enabled;
}
export function enabledToBulk(enabled,deadSpace){finite(enabled,'enabled coefficient');finite(deadSpace,'deadSpace');return enabled===0?0:1/(1/enabled+deadSpace);}
function fieldModel(profile){
  const p=orderedProfile(profile,'field','fieldProfile');const width=p.at(-1).x;
  const work=[0];
  for(let i=1;i<p.length;i++)work.push(work.at(-1)+(p[i].x-p[i-1].x)*(p[i].field+p[i-1].field)/2);
  if(!Number.isFinite(work.at(-1)))throw new Error('전기장 적분이 수치 범위를 넘었습니다.');
  const field=x=>interpolation(p,'field',x);
  function potential(x){
    if(x<=0)return 0;if(x>=width)return work.at(-1);
    let i=1;while(p[i].x<x)i++;
    const dx=x-p[i-1].x,slope=(p[i].field-p[i-1].field)/(p[i].x-p[i-1].x);
    return work[i-1]+p[i-1].field*dx+slope*dx*dx/2;
  }
  function deadEnd(start,direction,threshold){
    if(threshold===0)return start;
    let target=potential(start)+direction*threshold;
    const tolerance=32*Number.EPSILON*Math.max(work.at(-1),potential(start),threshold,Number.MIN_VALUE);
    if(target < -tolerance || target > work.at(-1)+tolerance)return null;
    target=Math.max(0,Math.min(work.at(-1),target));
    let low=direction===1?start:0,high=direction===1?width:start;
    // Monotone integrated electrostatic work. No phonon/energy-history model is implied.
    for(let k=0;k<64;k++){const m=(low+high)/2;if(direction===1?potential(m)<target:potential(m)<=target)low=m;else high=m;}
    return (low+high)/2;
  }
  return {p,width,field,potential,deadEnd,totalVoltage:work.at(-1)};
}

export function thresholdDistances(profile,thresholdEv){
  const model=fieldModel(profile);
  const electron=model.deadEnd(0,1,thresholdEv);
  const hole=model.deadEnd(model.width,-1,thresholdEv);
  return {electronDistanceM:electron,holeDistanceM:hole===null?null:model.width-hole,totalVoltage:model.totalVoltage};
}
function addLocation(weights,x,mass,step,n){
  const u=Math.max(0,Math.min(n-1,x/step));const i=Math.min(n-2,Math.floor(u)),t=u-i;
  weights[i]+=mass*(1-t);weights[i+1]+=mass*t;
}
function exponentialMean(rate,length){
  const z=rate*length;
  if(z<1e-4)return length*(.5-z/12+z*z*z/720);
  return 1/rate-(z>700?0:length/Math.expm1(z));
}
/** First-event probability mass, retaining the no-ionization exit probability. */
function kernel(model,grid,start,direction,param,includePath=false,includeThreshold=false){
  const n=grid.length,step=model.width/(n-1),weights=new Float64Array(n);
  const dead=model.deadEnd(start,direction,param.thresholdEv);
  let survival=1,firstEventDistanceMoment=0;
  const path=includePath?[{x:start,distance:0,workEv:0,enabledCoefficient:rateAt(model.field(start),param),pdf:param.thresholdEv===0?rateAt(model.field(start),param):0,eventMass:0,cdf:0,survival:1}]:null;
  const stops=direction===1?grid.filter(x=>x>start):grid.filter(x=>x<start).reverse();
  if(includeThreshold&&dead!==null&&direction*(dead-start)>0&&!stops.includes(dead)){
    stops.push(dead);
    stops.sort((a,b)=>direction*(a-b));
  }
  let previous=start;
  for(const end of stops){
    const near=direction===1?Math.max(previous,dead??Infinity):Math.min(previous,dead??-Infinity);
    const length=Math.max(0,direction*(end-near));
    let rate=0,mass=0;
    if(length>0){
      rate=rateAt(model.field((near+end)/2),param);
      const z=rate*length;
      mass=survival*(-Math.expm1(-z));
      if(mass>0){const location=near+direction*exponentialMean(rate,length);addLocation(weights,location,mass,step,n);firstEventDistanceMoment+=mass*Math.abs(location-start);}
      survival*=Math.exp(-z);
    }
    if(path){
      const point={x:end,distance:Math.abs(end-start),workEv:Math.abs(model.potential(end)-model.potential(start)),enabledCoefficient:rateAt(model.field(end),param),pdf:dead!==null&&direction*(end-dead)>=0?rateAt(model.field(end),param)*survival:0,eventMass:mass,cdf:1-survival,survival};
      if(includeThreshold&&end===dead&&point.pdf>0)path.push({...point,pdf:0,eventMass:0});
      path.push(point);
    }
    previous=end;
  }
  const mass=weights.reduce((s,x)=>s+x,0);
  return {weights,survival,eventProbability:mass,conditionalMeanFirstEventDistance:mass>0?firstEventDistanceMoment/mass:null,meanDistanceToEventOrExit:firstEventDistanceMoment+survival*(direction===1?model.width-start:start),normalizationError:Math.abs(survival+mass-1),deadSpace:dead===null?null:Math.abs(dead-start),deadEnd:dead,path};
}
export function solveLinear(matrix,rhs){
  const n=rhs.length,a=matrix.map((r,i)=>Float64Array.from([...r,rhs[i]]));let minPivot=Infinity;
  for(let k=0;k<n;k++){
    let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
    const v=Math.abs(a[pivot][k]);if(v<1e-13||!Number.isFinite(v))return {status:'singular_or_ill_conditioned',values:null,minPivot:v};
    minPivot=Math.min(minPivot,v);[a[k],a[pivot]]=[a[pivot],a[k]];
    for(let i=k+1;i<n;i++){const f=a[i][k]/a[k][k];if(f===0)continue;a[i][k]=0;for(let j=k+1;j<=n;j++)a[i][j]-=f*a[k][j];}
  }
  const x=new Float64Array(n);
  for(let i=n-1;i>=0;i--){let s=a[i][n];for(let j=i+1;j<n;j++)s-=a[i][j]*x[j];x[i]=s/a[i][i];}
  return {status:'solved',values:x,minPivot};
}
function recurrence(model,params,n){
  const grid=positionGrid(model.width,n);
  const electron=grid.map(x=>kernel(model,grid,x,1,params.electron));
  const hole=grid.map(x=>kernel(model,grid,x,-1,params.hole));
  const matrix=Array.from({length:2*n},()=>new Float64Array(2*n)),rhs=new Float64Array(2*n);
  for(let i=0;i<n;i++){
    matrix[i][i]=1;matrix[n+i][n+i]=1;rhs[i]=electron[i].survival;rhs[n+i]=hole[i].survival;
    for(let j=0;j<n;j++){
      matrix[i][j]-=2*electron[i].weights[j];matrix[i][n+j]-=electron[i].weights[j];
      matrix[n+i][j]-=hole[i].weights[j];matrix[n+i][n+j]-=2*hole[i].weights[j];
    }
  }
  const solved=solveLinear(matrix,rhs);
  if(!solved.values)return {grid,n,status:solved.status,diagnostics:{minPivot:solved.minPivot}};
  const z=Array.from(solved.values.slice(0,n)),y=Array.from(solved.values.slice(n));
  let residual=0,absoluteResidual=0;
  for(let i=0;i<2*n;i++){
    let sum=-rhs[i];for(let j=0;j<2*n;j++)sum+=matrix[i][j]*solved.values[j];
    absoluteResidual=Math.max(absoluteResidual,Math.abs(sum));residual=Math.max(residual,Math.abs(sum)/Math.max(1,Math.abs(solved.values[i])));
  }
  const valid=[...z,...y].every(v=>Number.isFinite(v)&&v>=1-1e-8);
  const normalizationError=Math.max(...electron.map(k=>k.normalizationError),...hole.map(k=>k.normalizationError));
  return {grid,n,z,y,status:valid?'solved':'nonphysical_or_supercritical_discrete_solution',diagnostics:{residual,absoluteResidual,normalizationError,minPivot:solved.minPivot},electron,hole};
}
/** Shared first-event quadrature for the additive branching module.
 * Does not change the original solver or replace enabled coefficients.
 * Caller validates injection via runNonlocal before using select(). */
export function nonlocalFirstEvent(input,position,{carriers=['electron','hole'],includeThreshold=false}={}){
  const model=fieldModel(input.fieldProfile),n=input.gridPoints;
  if(!(position>=0&&position<=model.width)||!Number.isInteger(n)||n<5||n>MAX_POINTS)throw Error('첫 사건 계산의 위치 또는 격자를 확인하세요.');
  const grid=positionGrid(model.width,n);
  const calc=(name,direction)=>{
    const p=carrier(input[name],name);
    const {eventProbability,normalizationError,survival,deadSpace,path}=kernel(model,grid,position,direction,p,true,includeThreshold);
    return {eventProbability,normalizationError,exitSurvival:survival,deadSpace,samples:path};
  };
  if(carriers.some(name=>!['electron','hole'].includes(name)))throw Error('첫 사건의 전하 종류를 확인하세요.');
  return Object.fromEntries(carriers.map(name=>[name,calc(name,name==='electron'?1:-1)]));
}
export function nonlocalRecurrenceKernel(input){
  const model=fieldModel(input.fieldProfile),params={electron:carrier(input.electron,'electron'),hole:carrier(input.hole,'hole')},n=input.gridPoints;
  if(!Number.isInteger(n)||n<5||n>MAX_POINTS)throw Error('gridPoints: 5–1601 정수가 필요합니다.');
  const grid=positionGrid(model.width,n);
  return {grid,width:model.width,totalVoltage:model.totalVoltage,
    electron:grid.map(x=>kernel(model,grid,x,1,params.electron)),hole:grid.map(x=>kernel(model,grid,x,-1,params.hole)),
    select:(z,y)=>{
      const kind=input.injection.kind;
      if(kind==='electron')return {M:(z[0]+1)/2};
      if(kind==='hole')return {M:(y.at(-1)+1)/2};
      if(kind==='generation')return generationAverage(input.generationProfile,{grid,z,y});
      const x=input.injection.position,step=model.width/(n-1),i=Math.min(n-2,Math.floor(x/step)),t=x/step-i;
      return {M:((z[i]+y[i])*(1-t)+(z[i+1]+y[i+1])*t)/2};
    }};
}
function expectation(kernel,z,y,primary){let value=kernel.survival;for(let j=0;j<z.length;j++)value+=kernel.weights[j]*(primary==='electron'?2*z[j]+y[j]:2*y[j]+z[j]);return value;}
function evaluateAt(model,params,solution,position){
  const electron=kernel(model,solution.grid,position,1,params.electron,true),hole=kernel(model,solution.grid,position,-1,params.hole,true);
  const z=expectation(electron,solution.z,solution.y,'electron'),y=expectation(hole,solution.z,solution.y,'hole');
  return {x:position,z,y,Mpair:(z+y)/2,MeEquivalent:(z+1)/2,MhEquivalent:(y+1)/2,ramoElectronChargeOverQ:(z-1)/2+(model.width-position)/model.width,ramoHoleChargeOverQ:(y-1)/2+position/model.width,path:{electron,hole}};
}
function generationAverage(input,solution){
  const points=orderedProfile(input,'weight','generationProfile');const width=solution.grid.at(-1);
  if(points.at(-1).x!==width)throw new Error('generationProfile의 끝 좌표는 fieldProfile과 같아야 합니다.');
  // On the union mesh, G and M are piecewise linear; their product is integrated exactly.
  const knots=[...new Set([...points.map(p=>p.x),...solution.grid])].sort((a,b)=>a-b);
  const rows=solution.grid.map((x,i)=>({x,M:(solution.z[i]+solution.y[i])/2}));let denominator=0,numerator=0;
  for(let i=1;i<knots.length;i++){
    const a=knots[i-1],b=knots[i],g0=interpolation(points,'weight',a),g1=interpolation(points,'weight',b),m0=interpolation(rows,'M',a)-1,m1=interpolation(rows,'M',b)-1,length=b-a;
    denominator+=length*(g0+g1)/2;
    numerator+=length*(2*g0*m0+g0*m1+g1*m0+2*g1*m1)/6;
  }
  if(denominator<=0)throw new Error('G(x)의 적분은 양수여야 합니다.');
  return {M:1+numerator/denominator,weightIntegral:denominator,weightedIntegral:denominator+numerator};
}
function selected(model,params,solution,input){
  const kind=input.injection.kind;
  const position=kind==='electron'?0:kind==='hole'?model.width:kind==='generation'?model.width/2:finite(input.injection.position,'injection.position');
  if(position>model.width)throw new Error('주입 위치는 0과 W 사이여야 합니다.');
  const evaluated=evaluateAt(model,params,solution,position);
  let M;
  if(kind==='electron')M=evaluated.MeEquivalent;else if(kind==='hole')M=evaluated.MhEquivalent;else if(kind==='pair')M=evaluated.Mpair;
  else M=generationAverage(input.generationProfile,solution).M;
  return {kind,position:kind==='generation'?null:position,M,evaluated,generation:kind==='generation'?generationAverage(input.generationProfile,solution):null};
}
export function runNonlocal(input){
  if(!input||input.model!=='nonlocal')throw new Error('model은 nonlocal이어야 합니다.');
  const model=fieldModel(input.fieldProfile),params={electron:carrier(input.electron,'electron'),hole:carrier(input.hole,'hole')};
  const n=input.gridPoints;
  if(!Number.isInteger(n)||n<5||n>MAX_POINTS)throw new Error('gridPoints는 5–1601 사이 정수입니다.');
  if(!input.injection||!['electron','hole','pair','generation'].includes(input.injection.kind))throw new Error('injection.kind를 지정하세요.');
  if(input.injection.kind==='pair'&&(typeof input.injection.position!=='number'||input.injection.position<0||input.injection.position>model.width))throw new Error('pair 주입 위치가 필요합니다.');
  const relativeTolerance=finite(input.relativeTolerance??.01,'relativeTolerance',0,false),residualTolerance=finite(input.residualTolerance??1e-8,'residualTolerance',0,false);
  const coarse=recurrence(model,params,n);
  if(coarse.status!=='solved')return {version:VERSION,model:'nonlocal',status:coarse.status,input:structuredClone(input),probe:null,profile:[],path:null,diagnostics:coarse.diagnostics,trace:[]};
  let solution=coarse,gridChange=null,refinementStatus='not_requested';
  const initial=selected(model,params,coarse,input);
  if(input.refine===true){
    const finePoints=2*(n-1)+1;
    if(finePoints>MAX_POINTS)refinementStatus='point_limit';
    else{
      const fine=recurrence(model,params,finePoints);
      if(fine.status==='solved'){
        const finer=selected(model,params,fine,input);let maxProfile=0;
        for(let i=0;i<n;i++)maxProfile=Math.max(maxProfile,Math.abs(coarse.z[i]-fine.z[2*i])/Math.max(1,Math.abs(fine.z[2*i])),Math.abs(coarse.y[i]-fine.y[2*i])/Math.max(1,Math.abs(fine.y[2*i])));
        gridChange=Math.max(Math.abs(initial.M-finer.M)/Math.max(1,Math.abs(finer.M)),maxProfile);
        solution=fine;refinementStatus=gridChange<=relativeTolerance?'passed':'not_converged';
      }else refinementStatus=`fine_${fine.status}`;
    }
  }
  const current=selected(model,params,solution,input),e=current.evaluated;
  const profile=solution.grid.map((x,i)=>({x,field:model.field(x),alphaEnabled:rateAt(model.field(x),params.electron),betaEnabled:rateAt(model.field(x),params.hole),z:solution.z[i],y:solution.y[i],Mpair:(solution.z[i]+solution.y[i])/2,MeEquivalent:(solution.z[i]+1)/2,MhEquivalent:(solution.y[i]+1)/2,electronExitSurvival:solution.electron[i].survival,holeExitSurvival:solution.hole[i].survival}));
  const residualOK=solution.diagnostics.residual<=residualTolerance;
  const status=!residualOK?'residual_not_converged':input.refine!==true?'computed_grid_unchecked':refinementStatus==='passed'?'converged':refinementStatus==='not_converged'?'grid_not_converged':'grid_check_incomplete';
  const pathCarrier=k=>({from:e.x,deadSpace:k.deadSpace,deadEnd:k.deadEnd,exitSurvival:k.survival,eventProbability:k.eventProbability,conditionalMeanFirstEventDistance:k.conditionalMeanFirstEventDistance,meanDistanceToEventOrExit:k.meanDistanceToEventOrExit,normalizationError:k.normalizationError,samples:k.path});
  return {version:VERSION,model:'nonlocal',status,input:structuredClone(input),width:model.width,totalVoltage:model.totalVoltage,probe:{kind:current.kind,position:current.position,M:current.M,z:e.z,y:e.y,Mpair:e.Mpair,MeEquivalent:e.MeEquivalent,MhEquivalent:e.MhEquivalent,ramoElectronChargeOverQ:e.ramoElectronChargeOverQ,ramoHoleChargeOverQ:e.ramoHoleChargeOverQ,generation:current.generation},profile,path:{position:e.x,positionNote:current.kind==='generation'?'G(x) 평균과 별도로 중앙 위치의 첫 경로를 표시합니다.':'선택 주입 위치의 첫 이온화 경로',electron:pathCarrier(e.path.electron),hole:pathCarrier(e.path.hole)},diagnostics:{...solution.diagnostics,gridPoints:solution.n,coarseGridPoints:n,refinementStatus,relativeGridChange:gridChange,relativeTolerance,residualTolerance,residualOK},trace:[
    {label:'enabled 이온화 계수',formula:'a_en(E)=A exp[−(Ecrit/E)^m]',unit:'m⁻¹',note:'전자·정공 입력은 각각 독립. bulk 값의 자동 치환 없음.'},
    {label:'dead space',formula:'∫start→dead |E(s)| ds = threshold[eV]',unit:'V = eV/q',note:'균일 전계에서는 d=threshold[eV]/E[V/m]. 포논 손실·에너지 분포 생략 근사.'},
    {label:'첫 이온화 확률',formula:'h(x,s)=a_en(s) exp[−∫dead→s a_en(u)du], s after dead',unit:'m⁻¹',note:'이온화하지 않고 소자를 나가는 survival을 별도 보존.'},
    {label:'전자 후손 수',formula:'z(x)=S_e(exit|x)+∫h_e(x,s)[2z(s)+y(s)]ds',unit:'carrier count'},
    {label:'정공 후손 수',formula:'y(x)=S_h(exit|x)+∫h_h(x,s)[z(s)+2y(s)]ds',unit:'carrier count'},
    {label:'쌍 주입 증배',formula:'Mpair(x)=[z(x)+y(x)]/2',value:e.Mpair,unit:'1'},
    {label:'선택 주입 결과',formula:current.kind==='electron'?'Me=[z(0)+1]/2':current.kind==='hole'?'Mh=[y(W)+1]/2':current.kind==='generation'?'M=∫G(x)Mpair(x)dx / ∫G(x)dx':'M=Mpair(x)',value:current.M,unit:'1'}
  ],assumptions:[
    '1D 외부 지정 비음수 전계. 전자는 +x, 정공은 −x로 이동하며 전계 반전은 지원하지 않습니다.',
    'Part II hard-threshold/equal-reset 모델: 이온화 후 2전자+1정공 또는 1전자+2정공은 각자 cold 상태로 재시작합니다.',
    '비균일 전계의 integrated-work dead space는 ballistic 근사이며 포논 산란·에너지 분포·실제 PbS 밴드 모델이 아닙니다.',
    '경로별 실제 enabled rate는 셀 midpoint로 근사하고 이온화 위치 기대값을 격자 양 끝에 선형 분배합니다. 격자 검사를 통과하기 전 수렴으로 표시하지 않습니다.',
    'z,y는 총 후손 carrier count이며 pair M과 단일 내부 carrier Ramo 전하를 구분합니다. pure electron/hole은 원문의 경계 주입입니다.',
    'F(M), 에너지 MC, self-consistent field/space-charge feedback, trap/contact gain, 시간 impulse는 이 결정적 모듈의 출력이 아닙니다.'
  ]};
}

function integer(value,name,min,max){if(!Number.isInteger(value)||value<min||value>max)throw new Error(`${name}: ${min}–${max} 정수가 필요합니다.`);return value;}
function seeded(seed){let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)>>>0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)+.5;};}
function randomGenerator(seed){const next=seeded(seed);return ()=>next()/4294967296;}
function sampleEvent(model,grid,start,direction,param,random){
  const dead=model.deadEnd(start,direction,param.thresholdEv);if(dead===null)return null;
  let hazard=-Math.log(random());let previous=start;
  const stops=direction===1?grid.filter(x=>x>start):grid.filter(x=>x<start).reverse();
  for(const end of stops){
    const near=direction===1?Math.max(previous,dead):Math.min(previous,dead),length=Math.max(0,direction*(end-near));
    if(length>0){const rate=rateAt(model.field((near+end)/2),param),amount=rate*length;if(rate>0&&hazard<amount)return near+direction*hazard/rate;hazard-=amount;}
    previous=end;
  }
  return null;
}
function sampleGeneration(points,random){
  const masses=[];let total=0;
  for(let i=1;i<points.length;i++){const mass=(points[i].x-points[i-1].x)*(points[i].weight+points[i-1].weight)/2;masses.push(mass);total+=mass;}
  if(total<=0)throw new Error('G(x)의 적분은 양수여야 합니다.');
  let target=random()*total,index=0;while(index<masses.length-1&&target>masses[index]){target-=masses[index];index++;}
  const a=points[index],b=points[index+1],slope=(b.weight-a.weight)/(b.x-a.x);
  let low=0,high=b.x-a.x;for(let k=0;k<60;k++){const m=(low+high)/2;if(a.weight*m+slope*m*m/2<target)low=m;else high=m;}
  return a.x+(low+high)/2;
}
/** RPL uses the same declared hard-threshold law, with continuous sampled collision positions. */
export function runNonlocalMc(input){
  if(!input||input.model!=='nonlocal')throw new Error('model은 nonlocal이어야 합니다.');
  const model=fieldModel(input.fieldProfile),params={electron:carrier(input.electron,'electron'),hole:carrier(input.hole,'hole')};
  const n=integer(input.gridPoints,'gridPoints',5,MAX_POINTS),mc=input.mc;
  if(!mc)throw new Error('mc 설정이 필요합니다.');
  const totalParticleLimit=integer(mc.maxTotalParticles??200000,'mc.maxTotalParticles',10,1000000);
  const trials=integer(mc.trials,'mc.trials',2,20000),seed=integer(mc.seed,'mc.seed',0,4294967295),maxEvents=integer(mc.maxEvents,'mc.maxEvents',1,100000),maxParticles=integer(mc.maxParticles,'mc.maxParticles',3,100000);
  if(!input.injection||!['electron','hole','pair','generation'].includes(input.injection.kind))throw new Error('injection.kind를 지정하세요.');
  const kind=input.injection.kind;
  if(kind==='pair'&&(typeof input.injection.position!=='number'||input.injection.position<0||input.injection.position>model.width))throw new Error('pair 주입 위치가 필요합니다.');
  let generation=null;if(kind==='generation'){generation=orderedProfile(input.generationProfile,'weight','generationProfile');if(generation.at(-1).x!==model.width)throw new Error('G(x) 끝 좌표는 W와 같아야 합니다.');if(generation.every(p=>p.weight===0))throw new Error('G(x)의 적분은 양수여야 합니다.');}
  const hasScalarVelocity=mc.velocityElectron!==undefined||mc.velocityHole!==undefined;
  const hasVelocityProfile=mc.velocityProfile!==undefined;
  if(hasScalarVelocity&&hasVelocityProfile)throw new Error('velocityProfile과 scalar velocity를 동시에 입력할 수 없습니다.');
  let velocityProfile=null;
  if(hasVelocityProfile){
    if(!Array.isArray(mc.velocityProfile)||mc.velocityProfile.length<2||mc.velocityProfile.length>2001)throw new Error('mc.velocityProfile에는 2–2001개 좌표가 필요합니다.');
    velocityProfile=mc.velocityProfile.map(p=>({x:finite(p.x,'velocityProfile.x'),velocityElectron:finite(p.velocityElectron,'velocityProfile.velocityElectron',0,false),velocityHole:finite(p.velocityHole,'velocityProfile.velocityHole',0,false)}));
    if(velocityProfile[0].x!==0||velocityProfile.at(-1).x!==model.width)throw new Error('velocityProfile은 0..W 전체를 포함해야 합니다.');
    for(let i=1;i<velocityProfile.length;i++)if(velocityProfile[i].x<=velocityProfile[i-1].x)throw new Error('velocityProfile.x는 중복 없이 증가해야 합니다.');
  }
  const hasVelocity=hasScalarVelocity||hasVelocityProfile;
  const ve=hasScalarVelocity?finite(mc.velocityElectron,'mc.velocityElectron',0,false):null,vh=hasScalarVelocity?finite(mc.velocityHole,'mc.velocityHole',0,false):null;
  if(mc.timeBins!==undefined&&!hasVelocity)throw new Error('timeBins에는 독립적인 전자·정공 속도가 모두 필요합니다.');
  const bins=mc.timeBins===undefined?null:integer(mc.timeBins,'mc.timeBins',5,1000);
  const maxTime=mc.maxTime===undefined?Infinity:finite(mc.maxTime,'mc.maxTime',0,false);
  if(Number.isFinite(maxTime)&&!hasVelocity)throw new Error('maxTime에는 속도 입력이 필요합니다.');
  const grid=positionGrid(model.width,n),random=randomGenerator(seed);
  const flightPieceLimit=1000000;const gains=[],pieces=[];let processedFlightPieces=0;let processedParticles=0;let truncated=0,maxChargeError=0,maxEnd=0,maxUsedEvents=0,peakParticles=0;
  const reasons={event_limit:0,particle_limit:0,time_limit:0,total_particle_limit:0,flight_piece_limit:0,numeric_time_range:0};
  for(let trial=0;trial<trials;trial++){
    if(processedParticles>=totalParticleLimit){truncated++;reasons.total_particle_limit++;continue;}
    if(processedFlightPieces>=flightPieceLimit){truncated++;reasons.flight_piece_limit++;continue;}
    const position=kind==='electron'?0:kind==='hole'?model.width:kind==='generation'?sampleGeneration(generation,random):input.injection.position;
    const queue=kind==='electron'?[{carrier:'electron',x:0,t:0}]:kind==='hole'?[{carrier:'hole',x:model.width,t:0}]:[{carrier:'electron',x:position,t:0},{carrier:'hole',x:position,t:0}];
    let events=0,charge=0,reason=null;const trialPieces=[];
    while(queue.length){
      if(processedParticles>=totalParticleLimit){reason='total_particle_limit';break;}processedParticles++;
      peakParticles=Math.max(peakParticles,queue.length);
      if(queue.length>maxParticles){reason='particle_limit';break;}
      const p=queue.pop(),direction=p.carrier==='electron'?1:-1,param=params[p.carrier];
      const collision=sampleEvent(model,grid,p.x,direction,param,random),end=collision??(direction===1?model.width:0),distance=Math.abs(end-p.x);
      let endTime=hasVelocity?p.t:null;
      if(!hasVelocity)charge+=distance/model.width;
      else{
        const inside=velocityProfile?velocityProfile.map(p=>p.x).filter(x=>direction*(x-p.x)>0&&direction*(end-x)>0):[];
        if(direction===-1)inside.reverse();
        const stops=[...inside,end];let from=p.x;
        for(const to of stops){
          const length=Math.abs(to-from);if(length===0)continue;
          if(processedFlightPieces>=flightPieceLimit){reason='flight_piece_limit';break;}processedFlightPieces++;
          const key=p.carrier==='electron'?'velocityElectron':'velocityHole';
          const velocity=velocityProfile?interpolation(velocityProfile,key,(from+to)/2):p.carrier==='electron'?ve:vh;
          const duration=length/velocity,t0=endTime;endTime+=duration;
          if(!(duration>0)||!Number.isFinite(duration)||!Number.isFinite(endTime)||!(endTime>t0)){reason='numeric_time_range';break;}
          if(endTime>maxTime){reason='time_limit';break;}
          const partCharge=length/model.width;charge+=partCharge;
          if(duration>0&&bins!==null)trialPieces.push({start:t0,end:endTime,charge:partCharge});
          from=to;
        }
        if(reason!==null)break;
      }
      if(collision!==null){
        if(events>=maxEvents){reason='event_limit';break;}events++;
        const t=endTime??0;queue.push({carrier:p.carrier,x:end,t},{carrier:'electron',x:end,t},{carrier:'hole',x:end,t});
      }
    }
    maxUsedEvents=Math.max(maxUsedEvents,events);
    if(reason!==null){truncated++;reasons[reason]++;continue;}
    const gain=1+events;maxChargeError=Math.max(maxChargeError,Math.abs(charge-gain));gains.push(gain);
    if(bins!==null){for(const piece of trialPieces)pieces.push(piece);for(const piece of trialPieces)maxEnd=Math.max(maxEnd,piece.end);}
  }
  let statistics=null,impulse=null,gainDistribution=null;
  if(truncated===0){
    const counts=new Map();for(const gain of gains)counts.set(gain,(counts.get(gain)??0)+1);gainDistribution=[...counts].sort((a,b)=>a[0]-b[0]).map(([gain,count])=>({gain,count,probability:count/trials}));
    const mean=gains.reduce((s,v)=>s+v,0)/trials,second=gains.reduce((s,v)=>s+v*v,0)/trials;
    const variance=gains.reduce((s,v)=>s+(v-mean)**2,0)/(trials-1),F=second/(mean*mean);
    const d1=-2*second/(mean**3),d2=1/(mean*mean),influence=gains.map(x=>d1*x+d2*x*x),influenceMean=influence.reduce((s,x)=>s+x,0)/trials;
    const fVariance=influence.reduce((s,x)=>s+(x-influenceMean)**2,0)/(trials-1);
    statistics={M:mean,MStandardError:Math.sqrt(variance/trials),F,FApproxStandardError:Math.sqrt(fVariance/trials),secondMoment:second,sampleVariance:variance,normalization:'gain = 1 + total ionization events for boundary single injection or internal pair',uncertainty:'sample mean SEM; F first-order delta-method approximation, not exact coverage'};
    if(bins!==null){
      const dt=maxEnd/bins,charges=new Float64Array(bins);
      if(dt>0)for(const piece of pieces){const rate=piece.charge/(piece.end-piece.start);const first=Math.min(bins-1,Math.floor(piece.start/dt)),last=Math.min(bins-1,Math.floor(piece.end/dt));for(let i=first;i<=last;i++){const overlap=Math.max(0,Math.min(piece.end,(i+1)*dt)-Math.max(piece.start,i*dt));charges[i]+=rate*overlap/trials;}}
      const q=1.602176634e-19;
      impulse={binWidth:dt,maxEndTime:maxEnd,samples:Array.from(charges,(charge,i)=>({time:(i+.5)*dt,chargeOverQ:charge,currentA:dt>0?q*charge/dt:0})),integratedChargeOverQ:charges.reduce((s,x)=>s+x,0),velocityModel:hasVelocityProfile?'piecewise_linear_midpoint':'scalar_constant',note:'planar parallel-electrode Ramo weighting 1/W; supplied e/h drift speeds; profile split at knots with midpoint velocity. No velocity-history correlation, diffusion, RC or readout convolution'};
    }
  }
  return {version:VERSION,model:'nonlocal_rpl',status:truncated===0?'completed_mc_grid_unchecked':'truncated_statistics_withheld',input:structuredClone(input),statistics,impulse,gainDistribution,trace:[{label:'RPL 경로 샘플링',formula:'∫dead→collision a_en(s) ds = −ln(U)',unit:'1',note:'U는 0과 1 사이 난수. 경계까지 적분 hazard가 부족하면 무이온화 탈출.'},{label:'시행별 증배',formula:'M_trial = 1 + number of II events',unit:'1',note:'경계 단일 carrier 또는 내부 e/h pair 주입. 실제 각 segment Ramo 전하와 검산.'},{label:'평균 증배',formula:'M = mean(M_trial)',value:statistics?.M??null,unit:'1'},{label:'초과잡음',formula:'F = mean(M_trial²) / mean(M_trial)²',value:statistics?.F??null,unit:'1'},{label:'Ramo 전류 적분',formula:'Q/q = Σ path distance / W; I=q v/W during each segment',value:impulse?.integratedChargeOverQ??null,unit:'q',note:'평행 평판 weighting, 입력 속도, 전체 종료 시각까지 자동 시간창. 잘린 시행이 하나라도 있으면 통계·파형 미반환.'}],diagnostics:{trials,completedTrials:gains.length,truncatedTrials:truncated,truncationReasons:reasons,processedParticles,totalParticleLimit,processedFlightPieces,flightPieceLimit,velocityModel:hasVelocityProfile?'piecewise_linear_midpoint':hasScalarVelocity?'scalar_constant':'not_supplied',velocityProfilePoints:velocityProfile?.length??0,velocityProfileRefinementChecked:false,maxUsedEvents,peakParticles,maxChargeBalanceError:gains.length?maxChargeError:null,chargeBalanceScope:'completed trials only',seed,gridPoints:n,gridConvergenceChecked:false},assumptions:['Same hard-threshold/equal-reset law as deterministic recurrence.','Continuous first-event positions sampled with cell-midpoint enabled hazards. Finite-grid error requires separate grid checks.','All incomplete trials are counted; if any trial truncates, M/F and impulse are withheld to avoid survivor bias.','Spatial drift-velocity profile is an explicit numerical extension of the prescribed drift-speed closure; no full-band velocity/ionization-position correlation is computed. Profile-time convergence requires knot refinement.','Mean/F refer only to multiplication event statistics, not detector total noise or evidence of a PbS microscopic mechanism.']};
}
