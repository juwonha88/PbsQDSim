import {fitPairs,fitRatios,parseTable,runMc} from './device.ts'
import type {Coeff,McInput} from './device.ts'
import {chynoweth,multiplication} from './physics.ts'
import {defaultContact,solveContactSteady,runTransient,validateContact} from './transient.ts'
import type {ContactTransport,Circuit} from './transient.ts'
import {automaticGrid,jointTransportFit,defaultJoint} from './validation.ts'
import type {JointRow} from './validation.ts'
import {runEnergyMc,defaultEnergy} from './energyMc.ts'
import type {EnergyInput} from './energyMc.ts'

export type DataKind='none'|'pairs'|'ratio'|'eqe'|'jv'
export type Observation={v:number;me?:number;mh?:number;ratio?:number;eqe?:number;dark?:number;light?:number;holdout?:number;temperature?:number;width?:number;generation?:number;sigmaDark?:number;sigmaLight?:number}
export type SampleProfile={name:string;device:ContactTransport;trials:number;seed:number;injection:'electron'|'hole'|'pair';deadNm:number;reference:number;fixedB:number;fixedK:number;fitMeasurements:boolean;lowVoltage:number;grid:boolean;gridTolerance:number;maxNodes:number;pulse:boolean;pulseSettings:{onUs:number;offUs:number;endUs:number;stepUs:number};circuit:Circuit;energy:boolean;energySettings:EnergyInput}
export const defaultProfile:SampleProfile={name:'기본 유효 소자 · 가정 물성',device:structuredClone(defaultContact),trials:1000,seed:2026,injection:'pair',deadNm:0,reference:10,fixedB:2e7,fixedK:.1,fitMeasurements:true,lowVoltage:1,grid:true,gridTolerance:.02,maxNodes:124,pulse:false,pulseSettings:{onUs:10,offUs:40,endUs:100,stepUs:2},circuit:{areaCm2:.01,seriesOhm:1e6,capacitanceF:1e-10,bandwidthHz:1e4},energy:false,energySettings:{...defaultEnergy,trials:100}}
export type PipelineInput={mode:'paper'|'sample';source:string;csv:string;width:number;temperature:number;start:number;end:number;step:number;trainMax:number;profile:SampleProfile}
export type SweepRow={v:number;gainNoII:number|null;gainII:number|null;mcGain:number|null;noise:number|null;mcSe:number|null;me:number|null;mh:number|null;field:number|null;currentNoII:number|null;currentII:number|null;reason:string;gridPassed:boolean|null;residual:number|null}
export function voltageGrid(start:number,end:number,step:number){
 if(![start,end,step].every(Number.isFinite)||start<=0||end<start||step<=0||end>100||(end-start)/step>24)throw new Error('전압은 0초과~100 V, 시작≤끝, 최대 25개 조건으로 입력하세요.')
 const values=Array.from({length:Math.floor((end-start)/step+1e-9)+1},(_,i)=>Number((start+i*step).toPrecision(12)))
 if(Math.abs(values.at(-1)!-end)>1e-8)values.push(end)
 if(values.length>25)throw new Error('전압 조건은 최대 25개입니다.')
 return values
}
export function validateProfile(p:SampleProfile){
 if(!p||typeof p.name!=='string'||p.name.length>100)throw new Error('시료 설정 이름을 확인하세요.')
 validateContact(p.device)
 if(!Number.isInteger(p.trials)||p.trials<100||p.trials>20000||!Number.isInteger(p.seed)||p.seed<0||p.seed>4294967295||!['electron','hole','pair'].includes(p.injection)||!Number.isFinite(p.deadNm)||p.deadNm<0||!Number.isFinite(p.reference)||p.reference<=0||!Number.isFinite(p.fixedB)||p.fixedB<=0||!Number.isFinite(p.fixedK)||p.fixedK<0||p.fixedK>2||!Number.isFinite(p.lowVoltage)||p.lowVoltage<=0)throw new Error('MC·기준 전압·계수 설정을 확인하세요.')
 for(const key of ['fitMeasurements','grid','pulse','energy'] as const)if(typeof p[key]!=='boolean')throw new Error('설정 스위치를 확인하세요.')
 if(!Number.isInteger(p.maxNodes)||p.maxNodes<5||p.maxNodes>151||!Number.isFinite(p.gridTolerance)||p.gridTolerance<=0||(p.grid&&p.maxNodes<=p.device.nodes))throw new Error('격자 상한은 초기 셀보다 크고 151 이하여야 합니다.')
 if(!p.pulseSettings||![p.pulseSettings.onUs,p.pulseSettings.offUs,p.pulseSettings.endUs,p.pulseSettings.stepUs].every(Number.isFinite)||p.pulseSettings.onUs<0||p.pulseSettings.offUs<=p.pulseSettings.onUs||p.pulseSettings.endUs<=p.pulseSettings.offUs||p.pulseSettings.stepUs<=0||p.pulseSettings.endUs/p.pulseSettings.stepUs>1000)throw new Error('시간 응답 설정을 확인하세요.')
 if(!p.circuit||!Object.values(p.circuit).every(Number.isFinite)||p.circuit.areaCm2<=0||p.circuit.seriesOhm<0||p.circuit.capacitanceF<0||p.circuit.bandwidthHz<0)throw new Error('측정 회로 설정을 확인하세요.')
 if(!p.energySettings||Object.entries(defaultEnergy).some(([k,v])=>typeof (p.energySettings as unknown as Record<string,unknown>)[k]!==typeof v||(typeof v==='number'&&!Number.isFinite((p.energySettings as unknown as Record<string,number>)[k]))))throw new Error('에너지 MC 설정 항목과 수치 형식을 확인하세요.')
}
export function parseObservations(csv:string,reference:number):{kind:DataKind;rows:Observation[]}{
 if(!csv.trim())return{kind:'none',rows:[]}
 const headers=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/)[0].split(',').map(s=>s.trim())
 const kind:DataKind=headers.includes('Mn')&&headers.includes('Mp')?'pairs':headers.includes('Jdark')&&headers.includes('Jlight')?'jv':headers.includes('ratio')?'ratio':headers.includes('EQE')?'eqe':'none'
 if(kind==='none')throw new Error('CSV 열은 V,Mn,Mp 또는 V,ratio 또는 V,EQE 또는 V,Jdark,Jlight 입니다.')
 const required=kind==='pairs'?['V','Mn','Mp']:kind==='jv'?['V','Jdark','Jlight']:kind==='ratio'?['V','ratio']:['V','EQE']
 const data=parseTable(csv,required)
 if(data.length>100)throw new Error('비교 데이터는 최대 100행입니다.')
 for(const r of data)if(!Number.isFinite(r.V)||r.V===0||(r.holdout!==undefined&&![0,1].includes(r.holdout)))throw new Error('전압과 holdout(0/1)을 확인하세요.')
 if(kind!=='jv'&&new Set(data.map(r=>Math.abs(r.V))).size!==data.length)throw new Error('같은 전압 크기의 중복 행이 있습니다.')
 const base=kind==='eqe'?data.find(r=>Math.abs(Math.abs(r.V)-reference)<1e-6)?.EQE:1
 if(kind==='eqe'&&(!base||base<=0))throw new Error('EQE CSV에는 양수 EQE를 가진 기준 전압 행이 필요합니다.')
 if(kind==='ratio'){const ref=data.find(r=>Math.abs(Math.abs(r.V)-reference)<1e-6);if(ref&&Math.abs(ref.ratio-1)>1e-6)throw new Error('비율 CSV의 기준 전압 행은 ratio=1이어야 합니다. 정규화 기준을 확인하세요.')}
 return{kind,rows:data.map(r=>({v:r.V,me:r.Mn,mh:r.Mp,ratio:kind==='eqe'?r.EQE/base!:r.ratio,eqe:r.EQE,dark:r.Jdark,light:r.Jlight,holdout:r.holdout,temperature:r.T,width:r.W_nm,generation:r.G,sigmaDark:r.sigmaDark,sigmaLight:r.sigmaLight})).sort((a,b)=>Math.abs(a.v)-Math.abs(b.v))}
}
function splitRows(rows:Observation[],mode:'paper'|'sample',cut:number){
 const explicit=rows.some(r=>r.holdout!==undefined),autoCut=rows.length>=4?Math.abs(rows[Math.max(2,Math.ceil(rows.length*.75))-1].v):Infinity
 return rows.map(r=>({...r,holdout:explicit?r.holdout??0:Math.abs(r.v)>(mode==='paper'?cut:autoCut)?1:0}))
}
const nullRow=(v:number,reason=''):SweepRow=>({v,gainNoII:null,gainII:null,mcGain:null,noise:null,mcSe:null,me:null,mh:null,field:null,currentNoII:null,currentII:null,reason,gridPassed:null,residual:null})
function mcEvidence(v:number,inputs:McInput,mc:ReturnType<typeof runMc>){return{v,inputs,valid:mc.valid,completed:mc.completed,truncated:mc.truncated,mean:mc.mean,secondMoment:mc.secondMoment,sumGain:mc.sumGain,sumGainSquared:mc.sumGainSquared,noise:mc.excessNoise,se:mc.se,gainSamples:mc.gains.slice(0,8),pathSamples:mc.pathSamples,inducedChargeGain:mc.inducedChargeGain,totalInducedChargeElectrons:mc.totalInducedChargeElectrons,responseCapturedFraction:mc.responseCapturedFraction,responseWindowNs:mc.responseWindowNs,responseBinNs:mc.responseBinNs}}
const residual=(s:ReturnType<typeof solveContactSteady>)=>Math.max(s.residual.poisson,s.residual.electron,s.residual.hole,s.residual.trap)
export function runPipeline(input:PipelineInput,progress:(s:string)=>void=()=>{}){
 validateProfile(input.profile)
 if(!Number.isFinite(input.width)||input.width<=0||input.width>10000||!Number.isFinite(input.temperature)||input.temperature<50||input.temperature>1000)throw new Error('두께와 온도를 확인하세요.')
 const voltages=voltageGrid(input.start,input.end,input.step),parsed=parseObservations(input.csv,input.profile.reference),observations=splitRows(parsed.rows,input.mode,input.trainMax),warnings:string[]=[]
 if(parsed.kind==='eqe'||parsed.kind==='ratio'){
  const baseline=observations.find(r=>Math.abs(Math.abs(r.v)-input.profile.reference)<1e-6)
  if(baseline?.holdout){
   if(parsed.rows.some(r=>r.holdout!==undefined))throw new Error('정규화 기준 전압은 검증 행으로 제외할 수 없습니다. holdout=0으로 지정하세요.')
   baseline.holdout=0
   if(!observations.some(r=>r.holdout)&&observations.length>=4)observations.filter(r=>r!==baseline).at(-1)!.holdout=1
  }
 }
 if(input.mode==='paper'&&parsed.kind!=='pairs')throw new Error('논문 검증에는 개시별 증배율 자료가 필요합니다.')
 progress('입력 확인')
 let coeff:Coeff={...input.profile.device.coeff},device={...input.profile.device,coeff,width:input.width,temperature:input.temperature},pairFit:ReturnType<typeof fitPairs>|null=null,ratioFit:ReturnType<typeof fitRatios>|null=null,jointFit:ReturnType<typeof jointTransportFit>|null=null
 const train=observations.filter(r=>!r.holdout)
 if(input.mode==='paper'&&(train.length<3||!observations.some(r=>r.holdout)))throw new Error('논문 검증은 학습 전압 3개 이상과 검증 전압 1개 이상이 필요합니다.')
 progress('계수 추정')
 if(parsed.kind==='pairs'&&(input.mode==='paper'||input.profile.fitMeasurements)){
  if(train.length<3)throw new Error('학습용 Mn/Mp 전압이 3개 이상 필요합니다.')
  pairFit=fitPairs(train.map(r=>({v:r.v,me:r.me!,mh:r.mh!})),input.width,'forward');coeff=pairFit.params
  if(!pairFit.optimization?.terminated)warnings.push('계수 최적화 반복 한도: 결과의 종료 상태를 확인하세요.')
 }
 if((parsed.kind==='ratio'||parsed.kind==='eqe')&&input.profile.fitMeasurements){
  ratioFit=fitRatios(train.map(r=>({v:r.v,ratio:r.ratio!})),input.width,input.profile.reference,input.profile.fixedB,input.profile.fixedK)
  coeff={aa:ratioFit.a,ba:ratioFit.b,ab:ratioFit.a*ratioFit.k,bb:ratioFit.b}
  warnings.push('EQE/비율은 B와 k를 고정한 조건부 A 추정입니다. 절대 gain·메커니즘 검증과 구분합니다.')
 }
 device={...device,coeff}
 if(parsed.kind!=='pairs'&&device.generation<=0)throw new Error('광증폭 비교에는 양수인 평균 광생성률 G가 필요합니다. 시료 설정에서 확인하세요.')
 if(parsed.kind==='jv'&&input.profile.fitMeasurements){
  const rows:JointRow[]=observations.map(r=>({v:r.v,dark:r.dark!,light:r.light!,temperature:r.temperature??input.temperature,width:r.width??input.width,generation:r.generation??device.generation,holdout:r.holdout,sigmaDark:r.sigmaDark,sigmaLight:r.sigmaLight}))
  jointFit=jointTransportFit({...defaultJoint,device,rows,lowVoltage:input.profile.lowVoltage})
  device={...jointFit.ionization.device,width:input.width,temperature:input.temperature};coeff=device.coeff
  if(!jointFit.background.terminated||!jointFit.ionization.terminated)warnings.push('공동 추정 반복 한도: 최적화가 종료되지 않았습니다.')
  if(!jointFit.background.uncertainty.identifiable||!jointFit.ionization.uncertainty.identifiable)warnings.push('실측 오차 가정 아래 일부 파라미터의 식별성이 부족합니다.')
 }
 const pairPath=parsed.kind==='pairs',rows:SweepRow[]=[],gridReports:ReturnType<typeof automaticGrid>[]=[],profiles:{v:number;ii:boolean;profile:ReturnType<typeof solveContactSteady>['profile']}[]=[]
 let lastPhysical:ReturnType<typeof solveContactSteady>|null=null
 const photoGridChecks:{v:number;ii:boolean;nodes:number;relativeChange:number;passed:boolean}[]=[]
 const physicalSteps:{v:number;ii:boolean;dark:ReturnType<typeof solveContactSteady>;light:ReturnType<typeof solveContactSteady>}[]=[],mcRecords:ReturnType<typeof mcEvidence>[]=[]
 const mcExecute=(v:number,settings:McInput)=>{const inputs={...settings,trace:true},mc=runMc(inputs);mcRecords.push(mcEvidence(v,inputs,mc));return mc}
 const cache=new Map<string,{dark:ReturnType<typeof solveContactSteady>;light:ReturnType<typeof solveContactSteady>}>()
 const physical=(v:number,ii:boolean,settings=device)=>{
  const key=JSON.stringify([v,ii,settings.width,settings.temperature,settings.generation,settings.coeff]);if(cache.has(key))return cache.get(key)!
  const p={...settings,voltage:v,ii};let dark=solveContactSteady({...p,generation:0}),light=solveContactSteady(p)
  if(!dark.converged||!light.converged)throw new Error('PDD 방정식 수렴 기준 미달')
  if(input.profile.grid){
   let startDevice=p,previousPhoto=light.current-dark.current
   for(;;){
    const report=automaticGrid({mode:'steady',input:{device:startDevice,...input.profile.pulseSettings},tolerance:input.profile.gridTolerance,maxNodes:input.profile.maxNodes});gridReports.push(report)
    if(!report.passed||!report.result||!('profile' in report.result))throw new Error('자동 격자 수렴 기준 미달')
    light=report.result;dark=solveContactSteady({...light.inputs,generation:0})
    if(!dark.converged)throw new Error('동일 격자 암전류 계산 미수렴')
    const photo=light.current-dark.current,normal=1.602176634e-19*settings.generation*1e6*settings.width*1e-9,relativeChange=Math.abs(photo-previousPhoto)/Math.max(Math.abs(photo),Math.abs(previousPhoto),normal*1e-8,1e-30),passed=relativeChange<input.profile.gridTolerance
    photoGridChecks.push({v,ii,nodes:light.inputs.nodes,relativeChange,passed})
    if(passed)break
    if(light.inputs.nodes>=input.profile.maxNodes)throw new Error('광전류 차분의 격자 수렴 기준 미달')
    previousPhoto=photo;startDevice={...p,nodes:light.inputs.nodes}
   }
  }
  const result={dark,light};physicalSteps.push({v,ii,dark,light});cache.set(key,result);return result
 }
 progress(pairPath?'전기장 설정':'전하 수송 · 자동 검사')
 const simulationVoltages=[...new Set([...voltages,...(!pairPath&&(parsed.kind==='ratio'||parsed.kind==='eqe')?[input.profile.reference]:[])])].sort((a,b)=>a-b)
 for(const v of simulationVoltages){
  const row=nullRow(v)
  try{
   if(pairPath){
    progress(`MC · ${v} V`)
    const E=v/(input.width*1e-9),m=multiplication(chynoweth(E,coeff.aa,coeff.ba),chynoweth(E,coeff.ab,coeff.bb),input.width*1e-9)
    if(!Number.isFinite(m.electron)||!Number.isFinite(m.hole))throw new Error('국소 증배 모델 항복 영역')
    row.me=m.electron;row.mh=m.hole;row.field=E
    const mc=mcExecute(v,{width:input.width,trials:input.profile.trials,seed:input.profile.seed,coeff,deadNm:input.profile.deadNm,velocityN:1,velocityP:1,cap:100000,injection:'electron',field:[{x:0,field:E},{x:input.width,field:E}]})
    row.mcGain=mc.mean;row.noise=mc.excessNoise;row.mcSe=mc.se;if(!mc.valid)row.reason='MC 사건 한도 · 통계 무효'
   }else{
    const without=physical(v,false),withII=physical(v,true),normal=1.602176634e-19*device.generation*1e6*input.width*1e-9
    row.gainNoII=normal>0?-(without.light.current-without.dark.current)/normal:null;row.gainII=normal>0?-(withII.light.current-withII.dark.current)/normal:null
    row.currentNoII=(without.light.current-without.dark.current)/1e4;row.currentII=(withII.light.current-withII.dark.current)/1e4;row.gridPassed=input.profile.grid?true:null;row.residual=Math.max(residual(without.light),residual(withII.light));if(voltages.includes(v))lastPhysical=withII.light
    profiles.push({v,ii:false,profile:without.light.profile},{v,ii:true,profile:withII.light.profile})
    if(withII.light.profile.some(r=>r.field>=0))throw new Error('전기장 반전: 현재 RPL 전달 제외')
    const p=withII.light.inputs,E=Math.abs((p.barrierLeft-p.barrierRight+v)/(input.width*1e-9)),thermalN=Math.exp(-(p.activationN??0)/8.617333262145e-5*(1/p.temperature-1/(p.referenceTemperature??300))),thermalP=Math.exp(-(p.activationP??0)/8.617333262145e-5*(1/p.temperature-1/(p.referenceTemperature??300)))
    const field=[{x:0,field:Math.abs(withII.light.edges.field[0])},...withII.light.profile.map(r=>({x:r.x,field:Math.abs(r.field)})),{x:input.width,field:Math.abs(withII.light.edges.field.at(-1)!)}]
    progress(`MC · ${v} V`)
    const mc=mcExecute(v,{width:input.width,trials:input.profile.trials,seed:input.profile.seed,coeff,deadNm:input.profile.deadNm,velocityN:p.mun*1e-4*thermalN*Math.exp(p.pfN*Math.sqrt(E))*E,velocityP:p.mup*1e-4*thermalP*Math.exp(p.pfP*Math.sqrt(E))*E,cap:20000,injection:input.profile.injection,primaryXNm:input.width/2,generationProfile:p.generationProfile,field})
    row.mcGain=mc.mean;row.noise=mc.excessNoise;row.mcSe=mc.se;if(!mc.valid)row.reason='MC 사건 한도 · 통계 무효'
   }
  }catch(e){row.reason=e instanceof Error?e.message:String(e)}
  rows.push(row)
 }
 progress('실측 비교')
 const reference=rows.find(r=>Math.abs(r.v-input.profile.reference)<1e-6)
 const comparisons=observations.map(r=>{
  let predicted:number|null=null,predictedOther:number|null=null,noII:number|null=null,withII:number|null=null,predDark:number|null=null,predDarkNoII:number|null=null,reason=''
  try{
   if(pairPath){const E=Math.abs(r.v)/(input.width*1e-9),m=multiplication(chynoweth(E,coeff.aa,coeff.ba),chynoweth(E,coeff.ab,coeff.bb),input.width*1e-9);predicted=Number.isFinite(m.electron)?m.electron:null;predictedOther=Number.isFinite(m.hole)?m.hole:null}
   else if(parsed.kind==='eqe'||parsed.kind==='ratio'){
    const me=(v:number)=>{const E=v/(input.width*1e-9);return multiplication(chynoweth(E,coeff.aa,coeff.ba),chynoweth(E,coeff.ab,coeff.bb),input.width*1e-9).electron},den=me(input.profile.reference),m=me(Math.abs(r.v));predicted=Number.isFinite(m)&&Number.isFinite(den)&&den>0?m/den:null
    const a=physical(Math.abs(r.v),false),b=physical(Math.abs(r.v),true),ref0=physical(input.profile.reference,false),ref1=physical(input.profile.reference,true),d0=ref0.light.current-ref0.dark.current,d1=ref1.light.current-ref1.dark.current
    noII=Math.abs(d0)>1e-15?(a.light.current-a.dark.current)/d0:null;withII=Math.abs(d1)>1e-15?(b.light.current-b.dark.current)/d1:null
   }else if(parsed.kind==='jv'){
    const settings={...device,width:r.width??input.width,temperature:r.temperature??input.temperature,generation:r.generation??device.generation,generationProfile:device.generationProfile?.map(p=>({...p,x:p.x*(r.width??input.width)/input.width}))},a=physical(Math.abs(r.v),false,settings),b=physical(Math.abs(r.v),true,settings)
    noII=a.light.current/1e4;withII=b.light.current/1e4;predDarkNoII=a.dark.current/1e4;predDark=b.dark.current/1e4;predicted=withII
   }
  }catch(e){reason=String(e)}
  if(!reason&&predicted===null)reason='예측 불가 · 해당 조건의 비교 통계를 확인하세요.'
  return{...r,predicted,predictedOther,noII,withII,predDark,predDarkNoII,reason}
 })
 const held=comparisons.filter(r=>r.holdout),valid=held.every(r=>r.predicted!==null&&Number.isFinite(r.predicted)&&(pairPath?r.predictedOther!==null&&Number.isFinite(r.predictedOther):true)),mape=(other=false)=>{const target=(r:typeof held[number])=>other?r.mh!:pairPath?r.me!:(parsed.kind==='jv'?r.light!:r.ratio!);return valid&&held.length&&held.every(r=>Number.isFinite(target(r))&&Math.abs(target(r))>0)?held.reduce((s,r)=>s+Math.abs((other?r.predictedOther!:r.predicted!)-target(r))/Math.abs(target(r)),0)/held.length:null}
 progress('결과 확인')
 const auxiliaryErrors:string[]=[]
 let timeResponse:ReturnType<typeof runTransient>|null=null
 if(!pairPath&&input.profile.pulse){try{progress('시간 응답 · 측정 회로');timeResponse=runTransient({device:{...device,voltage:input.end,ii:true},...input.profile.pulseSettings,circuit:input.profile.circuit})}catch(e){auxiliaryErrors.push('시간 응답: '+String(e))}}
 let energy:ReturnType<typeof runEnergyMc>|null=null
 if(!pairPath&&input.profile.energy&&lastPhysical){try{progress('에너지 · 포논 MC');const p=lastPhysical.inputs,field=[{x:0,field:lastPhysical.edges.field[0]},...lastPhysical.profile.map(r=>({x:r.x,field:r.field})),{x:p.width,field:lastPhysical.edges.field.at(-1)!}];energy=runEnergyMc({...input.profile.energySettings,width:p.width,voltage:p.voltage,temperature:p.temperature,position:p.width/2,field,generationProfile:p.generationProfile});if(!energy.valid)auxiliaryErrors.push('에너지 MC: 사건·시간 한도 · gain 통계 무효')}catch(e){auxiliaryErrors.push('에너지 MC: '+String(e))}}
 if(!pairPath&&input.profile.energy&&!lastPhysical)auxiliaryErrors.push('에너지 MC: 수렴한 소자 전기장 없음')
 warnings.push(...auxiliaryErrors)
 if(!pairPath)warnings.push('접촉·트랩·산란 물성은 저장된 입력 가정입니다. 고정 전기장 MC이며 사건별 공간전하 피드백은 없습니다.')
 if(pairPath)warnings.push('균일 전기장·국소 계수 검증 경로입니다. 온도 수송·원 논문의 full-band/ATLAS 재현은 포함하지 않습니다.')
 const requestedRows=rows.filter(r=>voltages.includes(r.v)),failures=requestedRows.filter(r=>r.reason),invalidHoldouts=held.filter(r=>r.predicted===null||(pairPath&&r.predictedOther===null)).length,fitted=!!(pairFit||ratioFit||jointFit)
 const mapeDark=parsed.kind==='jv'&&held.length&&held.every(r=>r.predDark!==null&&Number.isFinite(r.predDark)&&r.dark!==undefined&&Math.abs(r.dark)>0)?held.reduce((s,r)=>s+Math.abs(r.predDark!-r.dark!)/Math.abs(r.dark!),0)/held.length:null
 return{inputs:input,kind:parsed.kind,coeff,pairFit,ratioFit,jointFit,fitted,rows:requestedRows,comparisons,profiles,gridReports,photoGridChecks,physicalSteps,mcRecords,timeResponse,energy,reference,metrics:{trainCount:fitted?train.length:0,testCount:held.length,mape:mape(),mapeOther:pairPath?mape(true):null,mapeDark,invalidHoldouts},warnings,failures:failures.length+auxiliaryErrors.length+invalidHoldouts,complete:failures.length===0&&auxiliaryErrors.length===0&&invalidHoldouts===0,model:pairPath?'uniform-local':'contact-trap-II-fixed-field-MC'}
}
