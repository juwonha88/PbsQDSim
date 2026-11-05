import {runDevice} from './device.mjs';
import {runNonlocal,runNonlocalMc} from './nonlocal.mjs';
export function runCoupled(input){
  if(input.fieldInterpolation!=='cell-centre-linear')throw Error('fieldInterpolation을 cell-centre-linear로 명시하세요.');
  const device=runDevice(input.device);
  if(device.status!=='solved')return {model:'coupled',input:structuredClone(input),status:'device_'+device.status,probe:{},device,trace:device.trace,assumptions:device.assumptions};
  const es=device.details.electrostatics,x=es.x_m,E=es.field_V_m_cell;
  if(x[0]!==0)throw Error('연결 모델의 device 좌표는0 m에서 시작해야 합니다.');
  if(E.some(v=>v>=0))throw Error('전자+x 방향 연결은 physical E<0인 배경에 한정됩니다. 반전장을 abs로 숨기지 않습니다.');
  const fieldProfile=[{x:0,field:-E[0]},...E.map((value,i)=>({x:(x[i]+x[i+1])/2,field:-value})),{x:x.at(-1),field:-E.at(-1)}];
  const avalancheInput={...structuredClone(input.avalanche),model:'nonlocal',fieldProfile};
  let velocityCoupling='not_requested';
  if(avalancheInput.mc){
    if(!['device-mobility','independent'].includes(input.transportLink))throw Error('MC 시간 연결은 transportLink를 device-mobility 또는 independent로 명시하세요.');
    velocityCoupling=input.transportLink;
    if(input.transportLink==='device-mobility'){
      const speed=(x,i)=>({x,velocityElectron:device.profile[i].electronSpeed,velocityHole:device.profile[i].holeSpeed});
      avalancheInput.mc.velocityProfile=[speed(0,0),...device.profile.map((p,i)=>speed(p.x,i)),speed(x.at(-1),device.profile.length-1)];
      delete avalancheInput.mc.velocityElectron;delete avalancheInput.mc.velocityHole;
    }
  }
  const avalanche=runNonlocal(avalancheInput);
  if(avalancheInput.mc)avalanche.mc=runNonlocalMc(avalancheInput);
  const originalVoltage=es.potential_V.at(-1)-es.potential_V[0],mappedVoltage=fieldProfile.slice(1).reduce((s,p,i)=>s+(p.x-fieldProfile[i].x)*(p.field+fieldProfile[i].field)/2,0);
  return {model:'coupled',input:structuredClone(input),status:avalanche.status,probe:{localMultiplication:device.probe.multiplication,nonlocalMultiplication:avalanche.probe?.M??null,originalVoltage,mappedVoltage,fieldVoltageDifference:mappedVoltage-originalVoltage},device,avalanche,fieldProfile,diagnostics:{velocityCoupling},trace:[...device.trace,{label:'물리 전계→수송 방향 전계',formula:'F_path(x) = −E_physical(x), electron → +x',substitution:'cell centre 선형 보간, 경계에서는 가장 가까운 cell 값',value:mappedVoltage-originalVoltage,unit:'V interpolation difference'},{label:'속도와 시간 연결',formula:'device-mobility: v_n,p(x)=mu_n,p(x)|E(x)|; dt=dx/v',substitution:`transportLink=${velocityCoupling}`,value:velocityCoupling,unit:'explicit closure'},...avalanche.trace],assumptions:[...device.assumptions,...(avalanche.assumptions??[]),'Poisson cell centre 전계를 비국소 좌표에 선형 보간합니다. 원래 전압과 보간장 적분의 차이를 그대로 보고하며 강제 재정규화하지 않습니다.','device-mobility는 같은 μ|E|를 RPL 시간 경로에 전달합니다. independent를 선택한 경우 사용자가 별도 속도의 수송 일관성을 확인해야 합니다.','device의 국소 alpha/beta와 avalanche의 enabled 계수는 별도 입력입니다. 같은 물리 계수라고 자동 동일시하지 않습니다.','두 모델의 primary 주입/광생성 조건도 사용자가 일치시켜야 합니다. 이 연결은 self-consistent mobile-space-charge feedback이 아닙니다.']};
}
