import {solveDd} from './dd.mjs';
import {runOptics} from './optics.mjs';
import {prepareDdContacts} from './semiconductor.mjs';
import {validateMeasurement,measurementFilterStep} from './circuit.mjs';
const numeric=(v,name,min=-Infinity)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min)throw Error(`${name}: finite value >= ${min} required`);return v;};
const integer=(v,name,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)throw Error(`${name}: integer ${min}..${max} required`);return v;};
export function runTransient(input){
 if(input.initialization!=='stationary')throw Error('initialization:stationary를 명시하세요. 비평형 초기상태를 임의 생성하지 않습니다.');
 if(input.waveformInterpolation!=='linear')throw Error('현재 waveformInterpolation:linear를 지원합니다.');
 const prepared=prepareDdContacts(input.dd,input.contactModels),base=prepared.dd,area=numeric(input.areaM2,'areaM2',0);if(area===0)throw Error('areaM2 must be positive');
 let optics=null;if(input.optics){optics=runOptics(input.optics);if(input.optics.areaM2!==area||base.x.length!==optics.xNodesM.length||base.x.some((x,i)=>x!==optics.xNodesM[i]))throw Error('optics와 transient의 area/grid를 일치시키세요.');base.generation=optics.generationFree_m3_s_node.slice();}
 const frames=input.frames;if(!Array.isArray(frames)||frames.length<2||frames.length>1001)throw Error('frames:2..1001 rows required');
 frames.forEach((f,i)=>{numeric(f.time,'frame.time',0);numeric(f.sourceVoltageV,'sourceVoltageV');numeric(f.generationScale,'generationScale',0);if(i&&f.time<=frames[i-1].time)throw Error('frame time must strictly increase');});if(frames[0].time!==0)throw Error('frame time must start at zero');
 const R=numeric(input.circuit?.seriesResistanceOhm,'seriesResistanceOhm',0),C=numeric(input.circuit?.parallelCapacitanceF,'parallelCapacitanceF',0),G=numeric(input.circuit?.shuntConductanceS,'shuntConductanceS',0),measurement=validateMeasurement(input.circuit?.measurement);
 const controls=input.timeSolver;if(!controls)throw Error('timeSolver is required');const minStep=numeric(controls.minStep,'minStep',0);if(!minStep)throw Error('minStep must be positive');
 const subdivisions=integer(controls.maxSubdivisions,'maxSubdivisions',0,20),maxSteps=integer(controls.maxAcceptedSteps,'maxAcceptedSteps',1,5000),maxSolves=integer(controls.maxDeviceSolves,'maxDeviceSolves',1,20000),maxCircuit=integer(controls.maxCircuitIterations,'maxCircuitIterations',1,200);
 const tol=numeric(controls.circuitToleranceA,'circuitToleranceA',0);if(!tol)throw Error('circuitToleranceA must be positive');
 const bracket=controls.voltageBracketV;if(!Array.isArray(bracket)||bracket.length!==2||!bracket.every(Number.isFinite)||bracket[0]>=bracket[1])throw Error('voltageBracketV:[min,max] is required');
 const initialVoltage=numeric(input.initialDeviceVoltageV,'initialDeviceVoltageV');if(R===0&&initialVoltage!==frames[0].sourceVoltageV)throw Error('ideal voltage source requires initialDeviceVoltageV=first source voltage; hidden initial impulses are not introduced');
 const builtIn=input.contactModels?.potentialConvention==='external_bias_plus_built_in'?prepared.contacts.builtInVoltageV:0;
 const makeInput=(voltage,scale)=>{const dd=structuredClone(base);dd.contacts.right.potential=dd.contacts.left.potential+builtIn+voltage;dd.generation=base.generation.map(v=>v*scale);return dd;};
 let solves=0;function solve(dd,options){if(solves>=maxSolves)return null;solves++;return solveDd(dd,options);}
 const initial=solve(makeInput(initialVoltage,frames[0].generationScale));
 if(!initial?.converged)return{model:'transient',input:structuredClone(input),status:'initialization_failed',probe:{acceptedSteps:0,deviceSolves:solves},rows:[],initial,trace:initial?.trace??[],assumptions:['입력 조건의 stationary 초기상태가 수렴하지 않아 시간 적분을 시작하지 않았습니다.']};
 const initialConduction=-area*initial.boundaryParticleFlux_m2_s.right.currentDensity;
 const initialSeries=R===0?initialConduction+G*initialVoltage:(frames[0].sourceVoltageV-initialVoltage)/R;
 let previous={time:0,voltage:initialVoltage,result:initial,measured:measurement.mode==='none'?initialSeries:measurement.initialCurrentA};
 const rows=[{time:0,sourceVoltageV:frames[0].sourceVoltageV,deviceVoltageV:initialVoltage,generationScale:frames[0].generationScale,conductionCurrentA:initialConduction,deviceDisplacementCurrentA:null,deviceTotalCurrentA:null,externalCapacitorCurrentA:null,seriesCurrentA:initialSeries,measuredCurrentA:previous.measured,kclResidualA:null,status:'stationary_initial_state'}];
 const accepted=[],failures=[];let failure=null,maxKcl=0,maxTerminalDifference=0,lastResult=initial,latestAccepted=previous;
 function forcing(t,index){const a=frames[index-1],b=frames[index],u=(t-a.time)/(b.time-a.time);return{sourceVoltageV:a.sourceVoltageV+(b.sourceVoltageV-a.sourceVoltageV)*u,generationScale:a.generationScale+(b.generationScale-a.generationScale)*u};}
 function attempt(prev,t,f){
  const dt=t-prev.time;if(!(dt>0))return{error:'nonpositive_time_step'};
  const cache=new Map();
  function evaluate(voltage){
   if(cache.has(voltage))return cache.get(voltage);
   const r=solve(makeInput(voltage,f.generationScale),{previousState:prev.result.state,dt});
   if(!r?.converged){const value={error:r?'device_not_converged':'device_solve_budget',result:r};cache.set(voltage,value);return value;}
   const cond=-area*r.boundaryParticleFlux_m2_s.right.currentDensity,displacement=-area*(r.boundaryDisplacement_C_m2.right-prev.result.boundaryDisplacement_C_m2.right)/dt,device=cond+displacement;
   const external=C*(voltage-prev.voltage)/dt,shunt=G*voltage,series=R===0?device+external+shunt:(f.sourceVoltageV-voltage)/R;
   const value={result:r,voltage,conduction:cond,displacement,device,external,shunt,series,residual:series-device-external-shunt};cache.set(voltage,value);return value;
  }
  let chosen;
  if(R===0)chosen=evaluate(f.sourceVoltageV);
  else{
   let low=bracket[0],high=bracket[1],a=evaluate(low),b=evaluate(high);
   if(a.error||b.error)return a.error?a:b;
   if(Math.abs(a.residual)<=tol)chosen=a;else if(Math.abs(b.residual)<=tol)chosen=b;
   else if(a.residual*b.residual>0)return{error:'circuit_root_not_bracketed',residualLow:a.residual,residualHigh:b.residual};
   for(let i=0;!chosen&&i<maxCircuit;i++){
    const mid=(low+high)/2,c=evaluate(mid);if(c.error)return c;
    if(Math.abs(c.residual)<=tol){chosen=c;break;}
    if(a.residual*c.residual<=0){high=mid;b=c;}else{low=mid;a=c;}
   }
   if(!chosen)return{error:'circuit_iteration_limit'};
  }
  if(chosen.error)return chosen;
  const measured=measurementFilterStep(prev.measured,chosen.series,dt,measurement);
  const totalLeft=-area*(chosen.result.boundaryParticleFlux_m2_s.left.currentDensity+(chosen.result.boundaryDisplacement_C_m2.left-prev.result.boundaryDisplacement_C_m2.left)/dt);
  const row={time:t,sourceVoltageV:f.sourceVoltageV,deviceVoltageV:chosen.voltage,generationScale:f.generationScale,conductionCurrentA:chosen.conduction,deviceDisplacementCurrentA:chosen.displacement,deviceTotalCurrentA:chosen.device,externalCapacitorCurrentA:chosen.external,shuntCurrentA:chosen.shunt,seriesCurrentA:chosen.series,measuredCurrentA:measured,kclResidualA:chosen.residual,terminalCurrentDifferenceA:chosen.device-totalLeft,chargeIntegralCm2:chosen.result.probe.chargeIntegral_C_m2,trapOccupancyMean:chosen.result.state.trapOccupancy?chosen.result.state.trapOccupancy.reduce((s,v,i)=>s+v*chosen.result.controlVolumeWidths_m[i],0)/(base.x.at(-1)-base.x[0]):null,status:'converged'};
  return{state:{time:t,voltage:chosen.voltage,result:chosen.result,measured},row};
 }
 function advance(prev,t,index,depth){
  if(accepted.length>=maxSteps)return{error:'accepted_step_budget'};
  const trial=attempt(prev,t,forcing(t,index));
  if(!trial.error){accepted.push(trial.row);maxKcl=Math.max(maxKcl,Math.abs(trial.row.kclResidualA));maxTerminalDifference=Math.max(maxTerminalDifference,Math.abs(trial.row.terminalCurrentDifferenceA));lastResult=trial.state.result;latestAccepted=trial.state;return trial;}
  failures.push({time:t,fromTime:prev.time,depth,reason:trial.error});
  if(depth>=subdivisions||(t-prev.time)/2<minStep||solves>=maxSolves)return trial;
  const mid=(t+prev.time)/2,first=advance(prev,mid,index,depth+1);if(first.error)return first;
  return advance(first.state,t,index,depth+1);
 }
 for(let i=1;i<frames.length;i++){
  if(frames[i].time-frames[i-1].time<minStep)throw Error('requested frame step is below timeSolver.minStep');
  const step=advance(previous,frames[i].time,i,0);
  if(step.error){failure={time:frames[i].time,reason:step.error};for(let j=i;j<frames.length;j++)rows.push({time:frames[j].time,status:'not_computed_after_failure',deviceVoltageV:null,measuredCurrentA:null});break;}
  previous=step.state;rows.push(step.row);
 }
 return{model:'transient',input:structuredClone(input),status:failure?'not_converged':'completed',probe:{acceptedSteps:accepted.length,deviceSolves:solves,maxKclResidualA:maxKcl,maxTerminalCurrentDifferenceA:maxTerminalDifference,finalTimeSeconds:latestAccepted.time,finalDeviceVoltageV:latestAccepted.voltage,finalMeasuredCurrentA:latestAccepted.measured},rows,acceptedSteps:accepted,diagnostics:{failure,rejectedSteps:failures,discretization:'backward Euler; adaptive subdivision only on nonlinear/circuit solve failure, not an automatic accuracy certificate',circuitIntegration:'same BE time step with DD displacement and explicit external Cp',initialCurrentNote:'first row is stationary carrier initialization; total displacement is undefined at the initial instant'},initial,lastState:lastResult.state,lastProfile:lastResult.profile,optics,contacts:prepared.contacts,trace:[...initial.trace,{label:'캐리어·트랩 시간 적분',formula:'(n−nprev)/dt + div(Gamma_n) = G−Rn; trap f uses same implicit dt',substitution:`${accepted.length} accepted steps, ${solves} DD solves`,value:maxTerminalDifference,unit:'A terminal current mismatch'},{label:'오른쪽 단자 전류',formula:'Idevice = −A[Jcond,right + (Dright−Dright,prev)/dt]',substitution:'endpoint half-control-volume charge included in boundary D',value:rows.at(-1).deviceTotalCurrentA??null,unit:'A'},{label:'회로 결합 KCL',formula:'(Vs−Vd)/Rs = Idevice + Cp ΔVd/dt + Gsh Vd',substitution:`Rs=${R}, Cp=${C}, Gsh=${G}`,value:maxKcl,unit:'A residual'}],assumptions:['전자·정공·트랩 상태와 이동/트랩 전하의 Poisson을 같은 backward Euler 단계에서 풉니다.','geometry/유전율/고정 전하/trap density와 type은 시간 동안 고정합니다. pulse는 지정 spectrum의 생성률 scale 및 전압을 구간 선형으로 보간합니다.','외부 Cp는 DD의 기하학적/공간전하 displacement와 별개입니다. 소자 기하학적 용량을 Cp에 중복 입력하지 마세요.','adaptive subdivision은 수렴 실패 복구입니다. 시간 정확도는 시간 격자 세분화로 별도 검사해야 합니다.','측정기 단극 필터는 명시적 계측 모델입니다. 실제 계측기의 미공개 대역폭을 가정하지 않습니다.','현재 DD는 nondegenerate uniform-band SG이며 양자 터널링·Fermi 통계·이종접합 band offset·기생 인덕턴스를 포함하지 않습니다.']};
}
