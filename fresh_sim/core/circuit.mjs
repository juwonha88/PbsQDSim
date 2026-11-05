// Explicit lumped-element measurement model; not an inferred property of the reference devices.
function finite(v,name,min=-Infinity){if(typeof v!=='number'||!Number.isFinite(v)||v<min)throw Error(`${name}: 유한한 ${min} 이상 값이 필요합니다.`);return v;}
export function measurementFilterStep(previous,current,dt,measurement){
  if(measurement.mode==='none')return current;
  if(measurement.mode!=='single_pole')throw Error('measurement.mode는 none 또는 single_pole입니다.');
  const f=finite(measurement.bandwidthHz,'measurement.bandwidthHz',0);if(f===0)throw Error('measurement.bandwidthHz는 양수여야 합니다.');
  const tau=1/(2*Math.PI*f);
  return (previous+dt*current/tau)/(1+dt/tau);
}
export function validateMeasurement(m){if(!m||!['none','single_pole'].includes(m.mode))throw Error('measurement mode를 명시하세요.');if(m.mode==='single_pole'){if(!(finite(m.bandwidthHz,'bandwidthHz',0)>0))throw Error('bandwidthHz는양수입니다.');finite(m.initialCurrentA,'initialCurrentA');}return m;}
function phi1(x){if(Math.abs(x)<1e-5)return 1+x/2+x*x/6+x**3/24+x**4/120;return Math.expm1(x)/x;}
function phi2(x){if(Math.abs(x)<1e-4)return .5+x/6+x*x/24+x**3/120+x**4/720;return(Math.expm1(x)-x)/(x*x);}
export function prescribedCircuitStep({previousVoltage,dt,sourcePrevious,sourceNext,currentPrevious,currentNext,resistance,capacitance,conductance}){
  if(!(dt>0&&Number.isFinite(dt)))throw Error('dt는 양수입니다.');
  let voltage;
  if(resistance===0)voltage=sourceNext;
  else if(capacitance===0)voltage=(sourceNext/resistance-currentNext)/(1/resistance+conductance);
  else{
    const rate=(1/resistance+conductance)/capacitance;
    const force=(sourcePrevious/resistance-currentPrevious)/capacitance;
    const slope=((sourceNext-sourcePrevious)/resistance-(currentNext-currentPrevious))/capacitance/dt;
    const z=-rate*dt;
    voltage=Math.exp(z)*previousVoltage+force*dt*phi1(z)+slope*dt*dt*phi2(z);
  }
  if(!Number.isFinite(voltage))throw Error('회로 전압의 수치 범위를 넘었습니다.');
  const derivative=resistance===0?(sourceNext-sourcePrevious)/dt:capacitance===0?0:(sourceNext/resistance-currentNext-(1/resistance+conductance)*voltage)/capacitance;
  const loadCurrent=currentNext+conductance*voltage;
  const seriesCurrent=resistance===0?loadCurrent+capacitance*derivative:(sourceNext-voltage)/resistance;
  return {voltage,seriesCurrent,loadCurrent,capacitorCurrent:capacitance*derivative,kclResidual:seriesCurrent-loadCurrent-capacitance*derivative};
}
export function runCircuit(input){
  const R=finite(input.seriesResistanceOhm,'seriesResistanceOhm',0),C=finite(input.parallelCapacitanceF,'parallelCapacitanceF',0),G=finite(input.shuntConductanceS,'shuntConductanceS',0);
  if(input.interpolation!=='linear')throw Error('prescribed circuit는 interpolation:linear를 명시하세요.');
  const time=input.timeSeconds,source=input.sourceVoltageV,load=input.prescribedDeviceCurrentA;
  if(!Array.isArray(time)||time.length<2||time.length>10001||!Array.isArray(source)||!Array.isArray(load)||source.length!==time.length||load.length!==time.length)throw Error('time/source/current의 같은 길이 배열이 필요합니다.');
  time.forEach((t,i)=>{finite(t,'timeSeconds',0);finite(source[i],'sourceVoltageV');finite(load[i],'prescribedDeviceCurrentA');if(i&&t<=time[i-1])throw Error('timeSeconds는엄격히증가해야합니다.');});
  if(time[0]!==0)throw Error('timeSeconds는0에서 시작합니다.');
  let voltage=finite(input.initialVoltageV,'initialVoltageV');const measurement=validateMeasurement(input.measurement);
  const required=R===0?source[0]:C===0?(source[0]/R-load[0])/(1/R+G):null;
  if(required!==null&&Math.abs(voltage-required)>1e-10*Math.max(1,Math.abs(voltage),Math.abs(required)))throw Error('무저항/무용량 회로의 initialVoltageV가 초기 구동 조건과 맞지 않습니다. 임펄스를 숨기지 않으므로 초기 조건을 명시적으로 맞추세요.');
  const initialSeries=R===0?load[0]+G*voltage+C*(source[1]-source[0])/(time[1]-time[0]):(source[0]-voltage)/R;
  let measured=measurement.mode==='none'?initialSeries:measurement.initialCurrentA;
  const rows=[{time:0,sourceVoltage:source[0],deviceVoltage:voltage,prescribedDeviceCurrent:load[0],seriesCurrent:initialSeries,measuredCurrent:measured,kclResidual:null,capacitorCharge:C*voltage}];
  for(let i=1;i<time.length;i++){
    const dt=time[i]-time[i-1],step=prescribedCircuitStep({previousVoltage:voltage,dt,sourcePrevious:source[i-1],sourceNext:source[i],currentPrevious:load[i-1],currentNext:load[i],resistance:R,capacitance:C,conductance:G});
    voltage=step.voltage;measured=measurementFilterStep(measured,step.seriesCurrent,dt,measurement);
    rows.push({time:time[i],sourceVoltage:source[i],deviceVoltage:voltage,prescribedDeviceCurrent:load[i],seriesCurrent:step.seriesCurrent,measuredCurrent:measured,kclResidual:step.kclResidual,capacitorCharge:C*voltage,capacitorCurrent:step.capacitorCurrent,linearShuntCurrent:G*voltage});
  }
  const last=rows.at(-1),residual=Math.max(...rows.slice(1).map(r=>Math.abs(r.kclResidual)));
  return {model:'circuit',input:structuredClone(input),status:'computed',probe:{deviceVoltageV:last.deviceVoltage,seriesCurrentA:last.seriesCurrent,measuredCurrentA:last.measuredCurrent,maxKclResidualA:residual},rows,trace:[{label:'외부 회로 KCL',formula:'(Vs−Vd)/Rs = Idevice(t) + Gsh Vd + Cp dVd/dt',substitution:`Rs=${R} Ω, Cp=${C} F, Gsh=${G} S`,value:residual,unit:'A residual'},{label:'측정기 응답',formula:measurement.mode==='none'?'Imeasured = Iseries':'tau dImeasured/dt + Imeasured=Iseries; tau=1/(2πfBW)',substitution:measurement.mode,value:measured,unit:'A'}],assumptions:['device current는 사용자가 공급한 입력 파형이며 이 모듈이 소자 물리를 역추정하지 않습니다.','입력 전압·전류의 구간 선형 파형에서 선형 RC 상태는 해석적으로 적분합니다. 측정기 단극 저역통과는 backward Euler입니다.','외부 병렬 용량과 선형 shunt입니다. 실제 소자 기하학적 용량을 여기에 중복 입력하지 않도록 주의하세요.','수치·계측 회로를 추가한 수학적 모델이며 원 논문의 알려지지 않은 계측기 설정을 재현한 값이 아닙니다.']};
}
