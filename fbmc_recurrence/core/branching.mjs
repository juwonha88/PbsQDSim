// GaN law recurrence and effective transport MC bridge; not a full-band engine.
import {runNonlocal,nonlocalRecurrenceKernel} from './nonlocal.mjs';
import {number,integer,relative,iterate} from './branching-kernel.mjs';
import {runTransportBridge} from './branching-transport.mjs';

function options(input){
  integer(input.maxIterations,'maxIterations',1,20000);number(input.iterationTolerance,'iterationTolerance',0,true);number(input.residualTolerance,'residualTolerance',0,true);
  if(input.iterationTolerance>=1||input.residualTolerance>=1)throw Error('iterationTolerance / residualTolerance: 1 미만이어야 합니다.');
  return input;
}
function lawCase(input,n){
  const request={...input,model:'nonlocal',gridPoints:n,refine:false};
  const direct=runNonlocal(request);
  if(!direct.profile.length)return {status:direct.status,iterations:[],profile:[],probe:null,diagnostics:direct.diagnostics,trace:[],assumptions:direct.assumptions??[]};
  const k=nonlocalRecurrenceKernel(request),rows=[],rhs=[];
  for(let i=0;i<n;i++){
    rows[i]=[];rows[n+i]=[];rhs[i]=k.electron[i].survival;rhs[n+i]=k.hole[i].survival;
    for(let j=0;j<n;j++){
      const e=k.electron[i].weights[j],h=k.hole[i].weights[j];
      if(e>0)rows[i].push({to:j,weight:2*e},{to:n+j,weight:e});
      if(h>0)rows[n+i].push({to:j,weight:h},{to:n+j,weight:2*h});
    }
  }
  const iterations=[],firstSteps=[];
  const solved=iterate(rows,rhs,Array(2*n).fill(1),input,{onStep(step,v,diag){
    const z=v.slice(0,n),y=v.slice(n),selected=k.select(z,y);
    iterations.push({step,Me:(z[0]+1)/2,Mh:(y.at(-1)+1)/2,M:selected.M,...diag});
    if(step<=2)firstSteps.push({step,values:k.grid.map((x,i)=>({x,z:z[i],y:y[i],Mpair:(z[i]+y[i])/2}))});
  }});
  const hand=[];const sourceIndex=input.injection.kind==='hole'?n-1:input.injection.kind==='pair'?Math.round(input.injection.position/k.width*(n-1)):input.injection.kind==='generation'?Math.floor(n/2):0;
  for(let step=1;step<=2&&step<firstSteps.length;step++){
    const previous=firstSteps[step-1].values;
    for(const [species,row]of [['electron',k.electron[sourceIndex]],['hole',k.hole[sourceIndex]]])for(let j=0;j<n;j++)if(row.weights[j]>0){
      const p=previous[j],future=species==='electron'?2*p.z+p.y:p.z+2*p.y;
      hand.push({step,species,sourceX:k.grid[sourceIndex],eventNodeX:k.grid[j],weight:row.weights[j],zPrevious:p.z,yPrevious:p.y,futureCount:future,contribution:row.weights[j]*future,survival:row.survival});
    }
  }
  const diagnostics={...direct.diagnostics,iterationStatus:solved.status,iterations:solved.steps,iterationRelativeChange:solved.relativeChange,iterationResidual:solved.residual,directRelativeDifference:null,normalizationError:Math.max(...k.electron.map(r=>r.normalizationError),...k.hole.map(r=>r.normalizationError))};
  let profile=[],probe=null,moments=null;
  if(solved.values){
    const z=solved.values.slice(0,n),y=solved.values.slice(n),selected=k.select(z,y);
    diagnostics.directRelativeDifference=Math.max(...direct.profile.flatMap((r,i)=>[relative(z[i],r.z),relative(y[i],r.y)]));
    profile=direct.profile.map((r,i)=>({...r,z:z[i],y:y[i],Mpair:(z[i]+y[i])/2}));
    probe={...selected,Me:(z[0]+1)/2,Mh:(y.at(-1)+1)/2,kind:input.injection.kind};
    if(input.secondMoment===true){
      // Children are conditionally independent given the location of the first II.
      const qe=rhs.slice(0,n),qh=rhs.slice(n);
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){
        qe[i]+=k.electron[i].weights[j]*(2*z[j]**2+4*z[j]*y[j]);
        qh[i]+=k.hole[i].weights[j]*(2*y[j]**2+4*y[j]*z[j]);
      }
      const q=iterate(rows,[...qe,...qh],Array(2*n).fill(1),input);
      diagnostics.secondMomentStatus=q.status;
      diagnostics.secondMomentResidual=q.residual;
      if(q.values){
        const pair=k.grid.map((_,i)=>(q.values[i]+q.values[n+i]+2*z[i]*y[i])/4);
        const kind=input.injection.kind;
        const selectedSecond=kind==='generation'?k.select(pair,pair):null;
        const second=kind==='electron'?(q.values[0]+2*z[0]+1)/4:
          kind==='hole'?(q.values[2*n-1]+2*y[n-1]+1)/4:selectedSecond.M;
        const F=second/(probe.M**2);
        if(Number.isFinite(F)&&F>=1-1e-8){
          moments={secondMoment:second,F:Math.max(1,F),...(selectedSecond?{weightedIntegral:selectedSecond.weightedIntegral}:{})};
          profile=profile.map((r,i)=>({...r,secondMomentPair:pair[i],secondMomentElectron:q.values[i],
            secondMomentHole:q.values[n+i],Fpair:pair[i]/r.Mpair**2}));
        }else diagnostics.secondMomentStatus='invalid_moment';
      }
    }
  }
  const status=!probe?solved.status:diagnostics.directRelativeDifference>1e-9?'direct_crosscheck_failed':diagnostics.normalizationError>1e-10?'probability_normalization_failed':'computed_grid_unchecked';
  return {status,moments,iterations,firstSteps,handSubstitution:hand,profile,probe,path:direct.path,diagnostics,width:k.width,totalVoltage:k.totalVoltage,
    trace:[{label:'1. 전계에서 이온화 법칙 계산',formula:'a_en(E)=A exp[−(Ecrit/E)^m] 또는 입력 계수 표의 선형 보간',note:'입력한 enabled 법칙을 사용합니다. 미시적으로 계수를 산출한 FBMC가 아닙니다.'},
      {label:'2. 처음 이온화하거나 경계를 나갈 확률',formula:'Σj Kij + Si = 1',value:diagnostics.normalizationError,unit:'1',note:'생존 확률은 이온화 없이 나갈 확률입니다. 버리거나 사건 PDF만 정규화하지 않습니다.'},
      {label:'3. 자손의 증배를 반복해서 포함',formula:'z⁽ʳ⁺¹⁾=Se+Ke(2z⁽ʳ⁾+y⁽ʳ⁾), y⁽ʳ⁺¹⁾=Sh+Kh(z⁽ʳ⁾+2y⁽ʳ⁾)',note:'r은 허용한 분기 깊이이며 시간이 아닙니다. firstSteps와 handSubstitution에 1·2회 값을 기록합니다.'},
      {label:'4. 주입 조건의 평균 증배',formula:'Me=[z(0)+1]/2, Mh=[y(W)+1]/2, Mpair=[z+y]/2',value:probe?.M??null,unit:'1'},
      {label:'5. 같은 커널의 직접해와 비교',formula:'(I−T)u=S',value:diagnostics.directRelativeDifference,unit:'1',note:'동일 방정식의 수치 검산이며 실험 재현 판정이 아닙니다.'}],
    assumptions:direct.assumptions};
}
export function runBranching(input){
  if(input?.model!=='branching')throw Error('model: branching을 지정하세요.');options(input);
  if(!['law','effective_mc'].includes(input.backend))throw Error('backend: law 또는 effective_mc가 필요합니다. full-band 재료 엔진은 아직 구현되지 않았습니다.');
  if(input.backend==='effective_mc')return runTransportBridge(input);
  for(const key of ['transport','birth','energyNodesEv','directionCosines','samplesPerState','directTrials','seed','maxFlightTimeS','maxFlightSteps','maxParticles'])if(input[key]!==undefined)throw Error(key+': 원문 law 모드와 MC 입력을 동시에 지정할 수 없습니다.');
  if(input.injection?.kind!=='pair'&&input.injection?.position!==undefined)throw Error('injection.position: pair에서만 사용합니다.');
  if(input.injection?.kind!=='generation'&&input.generationProfile!==undefined)throw Error('generationProfile: generation에서만 사용합니다.');
  integer(input.gridPoints,'gridPoints',5,401);
  let result=lawCase(input,input.gridPoints);
  if(input.refine===true&&result.probe){
    const tolerance=number(input.relativeTolerance,'relativeTolerance',0,true),n=2*(input.gridPoints-1)+1;
    if(n>401){result.status='grid_check_incomplete';result.diagnostics.refinementStatus='point_limit';}
    else{
      const fine=lawCase(input,n);
      if(!fine.probe){result.status='grid_check_incomplete';result.diagnostics.refinementStatus=fine.status;}
      else{
        const change=Math.max(relative(result.probe.M,fine.probe.M),...result.profile.flatMap((p,i)=>[relative(p.z,fine.profile[2*i].z),relative(p.y,fine.profile[2*i].y)]));
        result={...fine,status:change<=tolerance&&fine.status==='computed_grid_unchecked'?'converged':'grid_not_converged',diagnostics:{...fine.diagnostics,coarseGridPoints:input.gridPoints,gridPoints:n,refinementStatus:change<=tolerance?'passed':'not_converged',relativeGridChange:change,relativeTolerance:tolerance}};
      }
    }
  }
  return {model:'branching',backend:'law',evidenceState:'source-law numerical calculation; not FBMC or experimental reproduction',input:structuredClone(input),...result};
}
