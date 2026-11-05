import {chynoweth,multiplication,invertMultiplication} from './physics.ts'
import {bernoulli} from './device.ts'
import type {fitPairs} from './device.ts'
import {inspectContactState} from './transient.ts'
import {phononOccupation,phononRates,ionizationRate} from './energyMc.ts'
import type {runPipeline} from './pipeline.ts'

type Result=ReturnType<typeof runPipeline>
export type MathNode=string|{op:'row'|'frac'|'sup'|'sub'|'sqrt';args:MathNode[]}
const row=(...args:MathNode[]):MathNode=>({op:'row',args}),frac=(a:MathNode,b:MathNode):MathNode=>({op:'frac',args:[a,b]}),sup=(a:MathNode,b:MathNode):MathNode=>({op:'sup',args:[a,b]}),sub=(a:MathNode,b:MathNode):MathNode=>({op:'sub',args:[a,b]}),sqrt=(a:MathNode):MathNode=>({op:'sqrt',args:[a]}),exp=(a:MathNode)=>sup('e',a)
export type TraceStep={id:string;title:string;formula:MathNode;substitution:string;value:number|null;unit:string;values:Record<string,number>;note?:string;diagnostic?:boolean}
export type TraceGroup={id:string;title:string;description:string;steps:TraceStep[]}
export const traceNumber=(v:number|null|undefined)=>v==null||!Number.isFinite(v)?'계산 불가':v===0?'0':Math.abs(v)>=1e5||Math.abs(v)<.0001?v.toExponential(6):Number(v.toPrecision(8)).toString()
const n=traceNumber,q=1.602176634e-19,kb=8.617333262145e-5
function step(id:string,title:string,formula:MathNode,substitution:string,value:number|null,unit:string,values:Record<string,number>,note?:string,diagnostic=false):TraceStep{return{id,title,formula,substitution,value:value!==null&&Number.isFinite(value)?value:null,unit,values,note,diagnostic}}
function group(id:string,title:string,description:string,steps:TraceStep[]):TraceGroup{return{id,title,description,steps}}
export function coefficientTrace(fit:ReturnType<typeof fitPairs>,widthNm:number,index:number){
 const point=fit.table[Math.max(0,Math.min(fit.table.length-1,index))],W=widthNm*1e-9,inv={alpha:point.alpha,beta:point.beta,k:point.k},c=fit.params
 return[group('inverse','역산과 공통 식 피팅','역산은 각 입력의 증배율에서 계산한 값입니다. 공통 식의 fit 값과 구분합니다.',[
  ...inversionSteps(point.me,point.mh,W,inv.alpha,inv.beta,inv.k),
  step('fit-alpha','공통 식의 α',row('α(E) = ',sub('A','α'),exp(frac(row('−',sub('B','α')),'E'))),`${n(c.aa)} × exp(−${n(c.ba)} / ${n(point.field)})`,point.fitAlpha,'m⁻¹',{A:c.aa,B:c.ba,E:point.field}),
  step('fit-beta','공통 식의 β',row('β(E) = ',sub('A','β'),exp(frac(row('−',sub('B','β')),'E'))),`${n(c.ab)} × exp(−${n(c.bb)} / ${n(point.field)})`,point.fitBeta,'m⁻¹',{A:c.ab,B:c.bb,E:point.field})
 ]),fitGroup(fit)]
}
function inversionSteps(me:number,mh:number,W:number,alpha:number,beta:number,k:number){return[
 step('inverse-k','개시별 증배율에서 k 역산',row('k = ',frac(row(sub('M','h'),' − 1'),row(sub('M','e'),' − 1'))),`(${n(mh)} − 1) / (${n(me)} − 1)`,k,'',{Me:me,Mh:mh},'균일장·순수 전자/정공 개시 모델을 가정한 역산입니다.'),
 step('inverse-alpha','α 역산',Math.abs(k-1)<1e-9?row('α = ',frac(row('1 − ',frac('1',sub('M','e'))),'W')):row('α = ',frac(row('ln(',frac(sub('M','e'),sub('M','h')),')'),row('(1 − k)W'))),Math.abs(k-1)<1e-9?`(1 − 1/${n(me)}) / ${n(W)}`:`ln(${n(me)} / ${n(mh)}) / [(1 − ${n(k)}) × ${n(W)}]`,alpha,'m⁻¹',{Me:me,Mh:mh,W,k}),
 step('inverse-beta','β 역산',row('β = kα'),`${n(k)} × ${n(alpha)}`,beta,'m⁻¹',{k,alpha})]}
function fitGroup(fit:ReturnType<typeof fitPairs>){
 const N=fit.table.length,sumAbs=fit.table.reduce((s,r)=>s+Math.abs(r.residualMe)+Math.abs(r.residualMh),0),sumSquared=fit.table.reduce((s,r)=>s+r.residualMe**2+r.residualMh**2,0)
 return group('fit-objective','계수 추정의 목적함수',fit.optimization?`Forward 최적화 ${fit.optimization.iterations}회 · ${fit.optimization.terminated?'종료':'반복 한도'}. 아래는 최종 파라미터의 값입니다.`:'Two-step은 ln α, ln β를 회귀했습니다. 아래 RMSE는 증배율에 다시 대입한 결과입니다.',[
 ...(fit.optimization?[step('fit-l1','Forward가 줄이는 평균 절대오차',row('L = ',frac(row('Σ(|Δ',sub('M','e'),'| + |Δ',sub('M','h'),'|)'),'N')),`${n(sumAbs)} / ${N}`,sumAbs/N,'',{sumAbs,N},'학습에 사용한 전압만 집계합니다. 검증 자료는 여기에 포함하지 않습니다.')]:[]),
 step('fit-rmse','최종 증배율 RMSE',row('RMSE = ',sqrt(frac(row('Σ(',sup(row('Δ',sub('M','e')),'2'),' + ',sup(row('Δ',sub('M','h')),'2'),')'),'2N'))),`sqrt(${n(sumSquared)} / (2 × ${N}))`,fit.rmse,'',{sumSquared,N},'Forward의 L1 목적함수와 다른 진단량입니다.')])
}
export type TraceSelection={voltage:number;ii:boolean;phase:'light'|'dark';cell:number;observation:number;path:number;timeStep:number}
export function buildCalculationTrace(result:Result,s:TraceSelection){
 const out:TraceGroup[]=[],W=result.inputs.width*1e-9,ob=result.comparisons[s.observation],mc=result.mcRecords.find(r=>Math.abs(r.v-s.voltage)<1e-7),saved=result.physicalSteps.find(r=>Math.abs(r.v-s.voltage)<1e-7&&r.ii===s.ii&&r.light.inputs.width===result.inputs.width&&r.light.inputs.temperature===result.inputs.temperature),state=saved?.[s.phase],cell=state?inspectContactState(state.inputs,state.state,s.cell):null
 out.push(group('units','1. 입력과 내부 단위','해당 실행의 저장된 입력을 사용합니다. 아래 표시는 반올림하며 원 계산은 배정밀도로 수행합니다.',[
  step('width-si','두께를 m로 변환',row(sub('W','m'),' = ',sub('W','nm'),' × ',sup('10','−9')),`${n(result.inputs.width)} × 10⁻⁹`,W,'m',{widthNm:result.inputs.width}),
  ...(cell?[step('thermal','열전압',row(sub('V','T'),' = ',frac(row(sub('k','B'),'T'),'q')),`${n(kb)} × ${n(state!.inputs.temperature)}`,cell.vt,'V',{kbEv:kb,T:state!.inputs.temperature},'kB를 eV/K로 쓰면 수치적으로 kB·T가 열전압 V와 같습니다.'),step('mesh-h','실제 계산 격자 간격',row('h = ',frac('W','N')),`${n(cell.W)} / ${state!.inputs.nodes}`,cell.h,'m',{W:cell.W,N:state!.inputs.nodes},'자동 격자 검사 후 실제 사용한 셀 수입니다.')]:[])
 ]))
 const uniform=result.model==='uniform-local',E=uniform?s.voltage/W:cell?Math.abs(cell.localE):null,c=state?.inputs.coeff??result.coeff
 if(E!==null){const a=chynoweth(E,c.aa,c.ba),b=chynoweth(E,c.ab,c.bb);out.push(group('field','2. 전기장과 이온화 계수',uniform?'균일장 검증 경로의 식입니다.':`선택한 ${s.ii?'II 포함':'II 없음'} · ${s.phase==='light'?'조명':'암상태'} 해의 위치 x=${n(cell!.xNm)} nm. α/β는 수렴 후 해당 위치에 재대입한 값이며, II를 껐다면 생성 항에는 사용하지 않습니다.`,[
  ...(uniform?[step('field','균일 전기장 크기',row('|E| = ',frac('|V|','W')),`${n(s.voltage)} / ${n(W)}`,E,'V/m',{V:s.voltage,W})]:[
   step('field','선택 내부 면의 전기장',row(sub('E','i+½'),' = −',frac(row(sub('φ','i+1'),' − ',sub('φ','i')),'h')),`−(${n(cell!.phiB)} − ${n(cell!.phiA)}) / ${n(cell!.h)}`,cell!.fieldFace,'V/m',{phiA:cell!.phiA,phiB:cell!.phiB,h:cell!.h},'이 값은 내부 면의 전기장입니다. 이온화 계수에는 선택 셀의 양쪽 면 평균 전기장을 사용합니다.'),
   step('field-local','이온화에 사용하는 셀 평균 전기장 크기',row('|',sub('E','i'),'| = |',frac(row(sub('E','i−½'),' + ',sub('E','i+½')),'2'),'|'),`|${n(cell!.localE)}|`,E,'V/m',{signedCellField:cell!.localE})]),
  step('alpha','Chynoweth α',row('α = ',sub('A','α'),exp(frac(row('−',sub('B','α')),'|E|'))),`${n(c.aa)} × exp(−${n(c.ba)} / ${n(E)})`,a,'m⁻¹',{A:c.aa,B:c.ba,E},E===0?'E=0에서는 코드가 α=0을 사용합니다.':undefined),
  step('beta','Chynoweth β',row('β = ',sub('A','β'),exp(frac(row('−',sub('B','β')),'|E|'))),`${n(c.ab)} × exp(−${n(c.bb)} / ${n(E)})`,b,'m⁻¹',{A:c.ab,B:c.bb,E}),
  step('k','현재 전기장에서의 k',row('k = ',frac('β','α')),`${n(b)} / ${n(a)}`,a>0?b/a:null,'',{alpha:a,beta:b})
 ]))
 if(uniform)out.push(uniformMultiplication(a,b,W,'uniform-gain','3. 증배율 계산'))
 }
 if(result.pairFit)out.push(fitGroup(result.pairFit))
 if(ob&&ob.me!==undefined&&ob.mh!==undefined){const inv=invertMultiplication(ob.me,ob.mh,result.inputs.width),diagnostic=!!ob.holdout||!result.pairFit;out.push(group('inverse','비교 행의 역산',`${Math.abs(ob.v)} V · ${diagnostic?'비교용 역산: 이번 피팅에는 사용하지 않았습니다.':'학습 행: 이 역산은 Forward의 초기 추정에도 사용됩니다.'}`,inversionSteps(ob.me,ob.mh,W,inv.alpha,inv.beta,inv.k).map(v=>({...v,diagnostic}))))}
 if(result.ratioFit){const fit=result.ratioFit,L=fit.table.reduce((sum,r)=>sum+Math.log(r.pred/r.ratio)**2,0);out.push(group('ratio-fit','조건부 증폭비 추정','B·k 고정, A만 추정합니다. 아래 오차는 학습 행만 집계한 최종값입니다.',[
  step('ratio-loss','최적화한 로그 비율 오차',row('L = Σ ',sup(row('ln(',frac(sub('r','pred'),sub('r','input')),')'),'2')),`${fit.table.length}개 학습 행에서 Σ[ln(rpred/rinput)]²`,L,'',{N:fit.table.length,A:fit.a,B:fit.b,k:fit.k}),
  step('ratio-beta-a','고정 k에 따른 Aβ',row(sub('A','β'),' = k',sub('A','α')),`${n(fit.k)} × ${n(fit.a)}`,fit.a*fit.k,'m⁻¹',{k:fit.k,A:fit.a})]))}
 if(ob&&ob.ratio!==undefined){const refV=result.inputs.profile.reference,me=(v:number)=>{const e=Math.abs(v)/W;return multiplication(chynoweth(e,result.coeff.aa,result.coeff.ba),chynoweth(e,result.coeff.ab,result.coeff.bb),W).electron},mv=me(ob.v),mr=me(refV),baseline=result.comparisons.find(r=>Math.abs(Math.abs(r.v)-refV)<1e-7);out.push(group('ratio','EQE 정규화와 조건부 예측',`선택 비교 행 ${Math.abs(ob.v)} V. EQE 비율을 절대 이온화 gain으로 바꾸어 표시하지 않습니다.`,[
  ...(result.kind==='eqe'&&ob.eqe!==undefined&&baseline?.eqe!==undefined?[step('eqe-normalization','입력 EQE의 기준 전압 정규화',row('r(V) = ',frac('EQE(V)',row('EQE(',sub('V','ref'),')'))),`${n(ob.eqe)} / ${n(baseline.eqe)}`,ob.ratio,'',{eqe:ob.eqe,referenceEqe:baseline.eqe,referenceVoltage:refV})]:[step('ratio-input','이미 정규화된 입력 비율',row(sub('r','input'),' = CSV ratio'),`입력 비율 ${n(ob.ratio)} · 기준 |V|=${n(refV)} V`,ob.ratio,'',{referenceVoltage:refV},'ratio CSV는 원래 EQE가 없으므로 EQE 나눗셈을 새로 했다고 표시하지 않습니다.')]),
  step('ratio-prediction','균일장 조건부 모델의 비율',row(sub('r','pred'),' = ',frac(row(sub('M','e'),'(V)'),row(sub('M','e'),'(',sub('V','ref'),')'))),`${n(mv)} / ${n(mr)}`,Number.isFinite(mv)&&Number.isFinite(mr)&&mr>0?mv/mr:null,'',{gain:mv,referenceGain:mr},'접촉·트랩 소자 모델의 광전류 비율과 구분합니다.')]))}
 if(state&&cell&&saved){
  const p=state.inputs,cn=cell.cn,cp=cell.cp,n1=cell.n1,p1=cell.p1,ni=cell.ni,thermal=cell.vt,Nt=cell.nt,f=cell.f,nv=cell.n,pv=cell.p
  out.push(group('trap','3. 자유 전하와 트랩 점유','수렴한 최종 상태에 실제 사용 식을 재대입합니다. 비선형 반복 도중의 전체 상태 이력은 아닙니다.',[
   step('intrinsic','고유 캐리어 농도',row(sub('n','i'),' = ',sqrt(row(sub('N','c'),sub('N','v'))),exp(frac(row('−',sub('E','g')),row('2',sub('V','T'))))),`sqrt(${n(p.nc*1e6)} × ${n(p.nv*1e6)}) × exp(−${n(p.gap)} / (2 × ${n(thermal)}))`,ni,'m⁻³',{Nc:p.nc*1e6,Nv:p.nv*1e6,gap:p.gap,VT:thermal}),
   step('trap-n1','전자 열방출 기준 농도 n₁',row(sub('n','1'),' = ',sub('n','i'),exp(frac(row(sub('E','t'),'−',sub('E','i')),sub('V','T')))),`${n(ni)} × exp(${n(p.trapEnergy)} / ${n(thermal)})`,n1,'m⁻³',{ni,EtMinusEi:p.trapEnergy,VT:thermal}),
   step('trap-p1','정공 열방출 기준 농도 p₁',row(sub('p','1'),' = ',sub('n','i'),exp(frac(row('−(',sub('E','t'),'−',sub('E','i'),')'),sub('V','T')))),`${n(ni)} × exp(−${n(p.trapEnergy)} / ${n(thermal)})`,p1,'m⁻³',{ni,EtMinusEi:p.trapEnergy,VT:thermal}),
   step('trap-ft','정상상태 트랩 점유',row(sub('f','t'),' = ',frac(row(sub('c','n'),'n + ',sub('c','p'),sub('p','1')),row(sub('c','n'),'(n + ',sub('n','1'),') + ',sub('c','p'),'(p + ',sub('p','1'),')'))),`(${n(cn)} × ${n(nv)} + ${n(cp)} × ${n(p1)}) / [${n(cn)} × (${n(nv)} + ${n(n1)}) + ${n(cp)} × (${n(pv)} + ${n(p1)})]`,cell.ftSteady,'',{cn,cp,n:nv,p:pv,n1,p1,storedFt:f},Nt===0?'이 위치 Nt=0: 점유 변수는 계산되지만 실제 트랩 전하·포획 항에는 기여하지 않습니다.':`저장된 점유 ft=${n(f)}`),
   step('trap-rn','전자 순 포획·방출 항',row(sub('R','n'),' = ',sub('N','t'),sub('c','n'),'[n(1−f) − ',sub('n','1'),'f]'),`${n(Nt)} × ${n(cn)} × [${n(nv)} × (1 − ${n(f)}) − ${n(n1)} × ${n(f)}]`,cell.rn,'m⁻³s⁻¹',{Nt,cn,n:nv,f,n1}),
   step('trap-rp','정공 순 포획·방출 항',row(sub('R','p'),' = ',sub('N','t'),sub('c','p'),'[pf − ',sub('p','1'),'(1−f)]'),`${n(Nt)} × ${n(cp)} × [${n(pv)} × ${n(f)} − ${n(p1)} × (1 − ${n(f)})]`,cell.rp,'m⁻³s⁻¹',{Nt,cp,p:pv,f,p1})
  ]))
  out.push(group('poisson','4. 전하가 전기장을 바꾸는 계산','전하 밀도와 전기장 발산을 같은 격자에서 비교합니다.',[
   step('charge-rho','자유·트랩·도핑 전하 밀도',row('ρ = q[p−n + ',sub('N','D'),'−',sub('N','A'),' + ',sub('N','t'),'(',sub('f','neutral'),'−f)]'),`${n(q)} × [${n(pv)} − ${n(nv)} + ${n(p.doping*1e6)} + ${n(Nt)} × (${n(p.neutralTrap)} − ${n(f)})]`,cell.rho,'C/m³',{q,p:pv,n:nv,doping:p.doping*1e6,Nt,neutral:p.neutralTrap,f}),
   step('gauss','Gauss 법칙의 좌변',row('ε',frac(row(sub('E','i+½'),'−',sub('E','i−½')),'h'),' = ρ'),`${n(cell.epsilon)} × (${n(state.edges.field[cell.index+1])} − ${n(state.edges.field[cell.index])}) / ${n(cell.h)}`,cell.gaussDivergence,'C/m³',{epsilon:cell.epsilon,Eright:state.edges.field[cell.index+1],Eleft:state.edges.field[cell.index],h:cell.h,rho:cell.rho},`좌변−ρ=${n(cell.gaussDivergence-cell.rho)} C/m³`),
   step('generation','선택 셀의 자유 광생성률',row(sub('G','i'),' = ',sub('G','mean'),' × ',sub('w','cell')),`${n(p.generation*1e6)} × ${n(cell.generationWeight)}`,cell.generation,'m⁻³s⁻¹',{meanG:p.generation*1e6,cellWeight:cell.generationWeight},'공간 형상이 있으면 구간 선형 입력의 셀 적분·정규화 가중치입니다.')]))
  const Bp=bernoulli(cell.psi),Bm=bernoulli(-cell.psi),Dn=cell.muN*thermal,Dp=cell.muP*thermal
  const thermalExponent=-((p.activationN??0)/kb)*(1/p.temperature-1/(p.referenceTemperature??300)),pfExponent=p.pfN*Math.sqrt(Math.abs(cell.fieldFace))
  out.push(group('mobility','이동도와 확산계수','이동도는 선택 내부 면의 전기장과 현재 온도에 적용한 값입니다.',[
   step('mobility-electron','전자 이동도 · 온도와 전기장',row(sub('μ','n'),' = ',sub('μ','ref'),exp(row('−',frac(sub('E','a'),sub('k','B')),'(1/T−1/',sub('T','ref'),') + γ√|E|'))),`${n(p.mun*1e-4)} × exp(${n(thermalExponent)} + ${n(pfExponent)})`,cell.muN,'m²/(V·s)',{muReferenceSI:p.mun*1e-4,activationEv:p.activationN??0,temperature:p.temperature,referenceTemperature:p.referenceTemperature??300,thermalExponent,pfExponent}),
   step('diffusion-electron','전자 Einstein 확산계수',row(sub('D','n'),' = ',sub('μ','n'),sub('V','T')),`${n(cell.muN)} × ${n(thermal)}`,Dn,'m²/s',{mu:cell.muN,VT:thermal}),
   step('diffusion-hole','정공 Einstein 확산계수',row(sub('D','p'),' = ',sub('μ','p'),sub('V','T')),`${n(cell.muP)} × ${n(thermal)}`,Dp,'m²/s',{mu:cell.muP,VT:thermal})]))
  out.push(group('sg','5. 전하 이동 · Scharfetter–Gummel 전류','선택 셀에 인접한 실제 내부 면의 값을 사용합니다. 전자와 정공의 전하 부호가 다릅니다.',[
   step('sg-psi','무차원 전위차',row('ψ = ',frac(row(sub('φ','b'),'−',sub('φ','a')),sub('V','T'))),`(${n(cell.phiB)} − ${n(cell.phiA)}) / ${n(thermal)}`,cell.psi,'',{phiA:cell.phiA,phiB:cell.phiB,VT:thermal}),
   step('sg-bernoulli','Bernoulli 함수',row('B(ψ) = ',frac('ψ',row(exp('ψ'),'−1'))),`${n(cell.psi)} / [exp(${n(cell.psi)}) − 1]`,Bp,'',{psi:cell.psi,Bminus:Bm},'작은 ψ에서는 수치적으로 안정한 급수식을 사용합니다. B(0)=1입니다.'),
   step('sg-electron','전자 전류',row(sub('J','n'),' = q',frac(sub('D','n'),'h'),'[',sub('n','b'),'B(ψ)−',sub('n','a'),'B(−ψ)]'),`${n(q)} × ${n(Dn)} / ${n(cell.h)} × [${n(cell.nB)} × ${n(Bp)} − ${n(cell.nA)} × ${n(Bm)}]`,cell.jn,'A/m²',{q,Dn,h:cell.h,nA:cell.nA,nB:cell.nB,Bp,Bm},`실제 면 이동도 μn=${n(cell.muN)} m²/(V·s)`),
   step('sg-hole','정공 전류',row(sub('J','p'),' = q',frac(sub('D','p'),'h'),'[',sub('p','a'),'B(ψ)−',sub('p','b'),'B(−ψ)]'),`${n(q)} × ${n(Dp)} / ${n(cell.h)} × [${n(cell.pA)} × ${n(Bp)} − ${n(cell.pB)} × ${n(Bm)}]`,cell.jp,'A/m²',{q,Dp,h:cell.h,pA:cell.pA,pB:cell.pB,Bp,Bm})]))
  out.push(group('contact','전극 주입 경계','접촉의 정·역 교환을 함께 보정합니다. 아래는 왼쪽 전극의 전자 경계입니다.',[
   step('contact-lowering','이미지 힘에 의한 경계 장벽 보정',p.imageForce?row('ΔΦ = ',sqrt(frac(row('q max(0,−',sub('E','L'),')'),'4πε'))):row('ΔΦ = 0'),p.imageForce?`sqrt(${n(q)} × max(0, −(${n(cell.contacts[0].field)})) / (4π × ${n(cell.epsilon)}))`:'이미지 힘 보정 OFF → 0',cell.contacts[0].electron.lowering,'eV 수치',{q,leftField:cell.contacts[0].field,epsilon:cell.epsilon},'전위 장벽 V와 단일 전하의 eV 에너지는 수치가 같습니다.'),
   step('contact-equilibrium','전극 평형 전자 농도',row(sub('n','eq'),' = ',sub('N','c'),exp(frac(row('−',sub('Φ','n')),sub('V','T')))),`${n(p.nc*1e6)} × exp(−${n(cell.contacts[0].electron.barrier)} / ${n(thermal)})`,cell.contacts[0].electron.eq,'m⁻³',{Nc:p.nc*1e6,barrier:cell.contacts[0].electron.barrier,VT:thermal}),
   step('contact-exchange','이미지 힘 보정 교환 속도',row('S = ',sub('S','0'),exp(frac('ΔΦ',sub('V','T')))),`${n(p.surfaceN)} × exp(${n(cell.contacts[0].electron.lowering)} / ${n(thermal)})`,cell.contacts[0].electron.surface,'m/s',{S0:p.surfaceN,lowering:cell.contacts[0].electron.lowering,VT:thermal},p.imageForce?'실제 왼쪽 경계 전기장으로 계산한 장벽 보정입니다.':'이미지 힘 보정을 꺼 ΔΦ=0입니다.'),
   step('contact-a','반 셀 수송과 교환의 소거 계수 a',row('a = ',frac('SKB(−z)','S+KB(z)')),`${n(cell.contacts[0].electron.surface)}×${n(cell.contacts[0].electron.k)}×${n(cell.contacts[0].electron.bm)} / [${n(cell.contacts[0].electron.surface)}+${n(cell.contacts[0].electron.k)}×${n(cell.contacts[0].electron.bp)}]`,cell.contacts[0].electron.a,'m/s',{S:cell.contacts[0].electron.surface,K:cell.contacts[0].electron.k,Bminus:cell.contacts[0].electron.bm,Bplus:cell.contacts[0].electron.bp},'z=−(φcell−φleft)/VT, K=Dn/(h/2)입니다.'),
   step('contact-b','반 셀 수송과 교환의 소거 계수 b',row('b = ',frac('SKB(z)','S+KB(z)')),`${n(cell.contacts[0].electron.surface)}×${n(cell.contacts[0].electron.k)}×${n(cell.contacts[0].electron.bp)} / [${n(cell.contacts[0].electron.surface)}+${n(cell.contacts[0].electron.k)}×${n(cell.contacts[0].electron.bp)}]`,cell.contacts[0].electron.b,'m/s',{S:cell.contacts[0].electron.surface,K:cell.contacts[0].electron.k,Bplus:cell.contacts[0].electron.bp}),
   step('contact-flux','유한 속도 전자 주입·추출',row(sub('F','n,L'),' = b',sub('n','eq'),' − a',sub('n','cell')),`${n(cell.contacts[0].electron.b)} × ${n(cell.contacts[0].electron.eq)} − ${n(cell.contacts[0].electron.a)} × ${n(state.state.n[0])}`,state.edges.fn[0],'m⁻²s⁻¹',{a:cell.contacts[0].electron.a,b:cell.contacts[0].electron.b,neq:cell.contacts[0].electron.eq,ncell:state.state.n[0]},'a,b는 반 셀 SG 수송과 유한 교환 속도를 소거해 얻은 계수입니다.')]))
  out.push(group('gii','6. 충격이온화 생성과 전류 증폭',p.ii?'이 해에서는 충격이온화 생성 항을 연속 방정식에 포함했습니다.':'이 해에서는 충격이온화 생성 항을 껐습니다. α·β가 있어도 GII는 0으로 사용합니다.',[
   step('gii','선택 위치의 이온화 생성률',p.ii?row(sub('G','II'),' = ',frac(row('α⟨|',sub('J','n'),'|⟩ + β⟨|',sub('J','p'),'|⟩'),'q')):row(sub('G','II'),' = 0'),p.ii?`(${n(cell.alpha)} × ${n(cell.meanAbsJn)} + ${n(cell.beta)} × ${n(cell.meanAbsJp)}) / ${n(q)}`:'충격이온화 스위치 OFF → 0',cell.gii,'m⁻³s⁻¹',{alpha:cell.alpha,beta:cell.beta,meanAbsJn:cell.meanAbsJn,meanAbsJp:cell.meanAbsJp,q}),
   ...photoGainSteps(saved.light.current,saved.dark.current,saved.light.inputs.generation,saved.light.inputs.width)
  ]))
  const divN=(state.edges.fn[cell.index+1]-state.edges.fn[cell.index])/cell.h,divP=(state.edges.fp[cell.index+1]-state.edges.fp[cell.index])/cell.h
  out.push(group('continuity','연속 방정식이 만족되는지 검사','수렴한 정상상태에서 전하의 이동·생성·포획 항의 합을 확인합니다. 절대 잔차는 큰 생성·이동 항에 대한 상대 크기와 함께 읽습니다.',[
   step('continuity-n','전자 정상 연속식의 절대 잔차',row(sub('r','n'),' = ∇·',sub('F','n'),'−G−',sub('G','II'),'+',sub('R','n'),'+',sub('R','b')),`${n(divN)} − ${n(cell.generation)} − ${n(cell.gii)} + ${n(cell.rn)} + ${n(cell.rb)}`,divN-cell.generation-cell.gii+cell.rn+cell.rb,'m⁻³s⁻¹',{divergence:divN,G:cell.generation,Gii:cell.gii,Rn:cell.rn,Rb:cell.rb},`전체 격자 최대 정규화 전자 잔차 ${n(state.residual.electron)}.`),
   step('continuity-p','정공 정상 연속식의 절대 잔차',row(sub('r','p'),' = ∇·',sub('F','p'),'−G−',sub('G','II'),'+',sub('R','p'),'+',sub('R','b')),`${n(divP)} − ${n(cell.generation)} − ${n(cell.gii)} + ${n(cell.rp)} + ${n(cell.rb)}`,divP-cell.generation-cell.gii+cell.rp+cell.rb,'m⁻³s⁻¹',{divergence:divP,G:cell.generation,Gii:cell.gii,Rp:cell.rp,Rb:cell.rb},`전체 격자 최대 정규화 정공 잔차 ${n(state.residual.hole)}.`)
  ]))
 }
 if(mc){
  const N=mc.completed,mean=mc.mean,second=mc.secondMoment
  out.push(group('mc','7. 실제 MC 시행의 평균과 잡음',mc.valid?`완료한 ${N}회 전체 통계입니다. 첫 시행 gain 표본: ${mc.gainSamples.join(', ')}. MC는 고정 전기장에서 수행합니다.`:'사건/시행 한도에 도달해 평균과 잡음 통계를 표시하지 않습니다.',mc.valid&&mean!==null&&second!==null?[
   step('mc-trial','첫 완료 시행의 사건 기반 gain',row(sub('M','r'),' = 1 + ',sub('N','II,r')),`1 + ${n(mc.gainSamples[0]-1)}`,mc.gainSamples[0],'',{ionizations:mc.gainSamples[0]-1},mc.inputs.injection==='pair'?'광생성 전자·정공 쌍도 개시 한 번으로 셉니다.':undefined),
   step('mc-mean','시행 평균 gain',row('⟨M⟩ = ',frac(row('Σ',sub('M','r')),'N')),`${n(mc.sumGain)} / ${N}`,mean,'',{sum:mc.sumGain!,N}),
   step('mc-second','증배율 제곱의 평균',row('⟨',sup('M','2'),'⟩ = ',frac(row('Σ',sup(sub('M','r'),'2')),'N')),`${n(mc.sumGainSquared)} / ${N}`,second,'',{sumSquared:mc.sumGainSquared!,N}),
   step('mc-noise','초과잡음 F',row('F = ',frac(row('⟨',sup('M','2'),'⟩'),sup('⟨M⟩','2'))),`${n(second)} / ${n(mean)}²`,mc.noise,'',{secondMoment:second,mean}),
   step('mc-se','평균 gain의 표준오차',row('SE = ',sqrt(frac(row('⟨',sup('M','2'),'⟩ − ',sup('⟨M⟩','2')),'N−1'))),`sqrt((${n(second)} − ${n(mean)}²) / (${N} − 1))`,mc.se,'',{secondMoment:second,mean,N}),
   step('mc-ramo','전체 이동 경로의 유도전하 gain',row(sub('M','Q'),' = ',frac('Σ(L/W)','N')),`${n(mc.totalInducedChargeElectrons)} / ${N}`,mc.inducedChargeGain,'',{eventMean:mean,chargeMean:mc.inducedChargeGain!,sumNormalizedLengths:mc.totalInducedChargeElectrons!,N},`사건 기반 평균과 차이 ${n((mc.inducedChargeGain??0)-mean)}. 시간창 포착률 ${n((mc.responseCapturedFraction??0)*100)}%.`)
  ]:[]))
  const path=mc.pathSamples[s.path]
  if(path)out.push(group('mc-path','실제로 뽑힌 MC 경로 표본',`시행 ${path.trial+1}, 캐리어 ${path.carrier+1} · ${path.electron?'전자':'정공'} · ${n(path.startXNm)} → ${n(path.endXNm)} nm. 일부 완료 경로만 기록한 표본입니다.`,[
   step('mc-hazard-target','난수에서 뽑은 이온화 hazard 문턱',row(sub('H','target'),' = −ln(1−u)'),`−ln(1 − ${n(path.u)})`,path.hazardTarget,'',{u:path.u}),
   step('mc-hazard','지나온 활성 구간의 hazard 합',row('H = ∫λ(x)dx = Σ ',sub('λ','j'),sub('ℓ','j')),path.segments.map(a=>`${n(a.rate)} × ${n(a.distanceNm*1e-9)}`).join(' + ')||'활성 이동 구간 없음',path.hazardIntegrated,'',{segmentSum:path.segments.reduce((sum,v)=>sum+v.hazard,0),target:path.hazardTarget,deadNm:path.deadNm,distanceNm:path.distanceNm},`${path.ionized?'문턱 도달 → 이온화 사건 발생':'문턱 전에 전극 도달 → 이 경로에서 이온화 없음'}. dead space ${n(path.deadNm)} nm는 hazard에서 제외합니다.`)
  ]))
 }
 if(ob){const target=result.kind==='pairs'?ob.me:result.kind==='jv'?ob.light:ob.ratio,pred=ob.predicted;out.push(group('comparison','8. 선택 비교 행의 잔차',`${Math.abs(ob.v)} V · ${ob.holdout?'검증':'학습/비교'}${result.kind==='jv'?` · T=${n(ob.temperature??result.inputs.temperature)} K, W=${n(ob.width??result.inputs.width)} nm`:''}. 이 행은 위의 명목 전압 스윕과 T/W/G가 다를 수 있습니다.`,[
  step('comparison-residual','입력과 예측의 차이',row('Δy = ',sub('y','pred'),' − ',sub('y','input')),`${n(pred)} − ${n(target)}`,pred!==null&&target!==undefined?pred-target:null,result.kind==='jv'?'A/cm²':'',{input:target??NaN,prediction:pred??NaN}),
  step('comparison-relative','상대오차',row('error = ',frac(row('|',sub('y','pred'),'−',sub('y','input'),'|'),row('|',sub('y','input'),'|')),' × 100'),`|${n(pred)} − ${n(target)}| / |${n(target)}| × 100`,pred!==null&&target!==undefined&&target!==0?Math.abs(pred-target)/Math.abs(target)*100:null,'%',{input:target??NaN,prediction:pred??NaN})]))}
 const held=result.comparisons.filter(r=>r.holdout),target=(r:typeof held[number])=>result.kind==='pairs'?r.me:result.kind==='jv'?r.light:r.ratio
 if(held.length)out.push(group('validation','검증 자료 전체의 평균 오차','피팅에 쓰지 않은 행만 집계합니다. 예측 불가/분모 0이 있으면 유효한 평균처럼 표시하지 않습니다.',[
  step('validation-mape','검증 MAPE',row('MAPE = ',frac('100',sub('N','test')),'Σ',frac(row('|',sub('y','pred'),'−',sub('y','input'),'|'),row('|',sub('y','input'),'|'))),held.map(r=>`|${n(r.predicted)} − ${n(target(r))}| / |${n(target(r))}|`).join(' + ')+` → 합 / ${held.length} × 100`,result.metrics.mape===null?null:result.metrics.mape*100,'%',{testCount:held.length})]))
 if(result.jointFit){
  const joint=result.jointFit,u=joint.ionization.uncertainty,selectedJoint=joint.inputs.rows[s.observation],selectedPrediction=selectedJoint?(Math.abs(selectedJoint.v)<=joint.inputs.lowVoltage?joint.withoutII:joint.withII)[s.observation]:undefined
  const selectedSteps:TraceStep[]=[]
  if(selectedJoint&&selectedPrediction){const sd=selectedJoint.sigmaDark??Math.max(joint.inputs.noise,joint.inputs.relativeError*Math.abs(selectedJoint.dark)),sl=selectedJoint.sigmaLight??Math.max(joint.inputs.noise,joint.inputs.relativeError*Math.abs(selectedJoint.light)),rd=(selectedPrediction.predDark-selectedJoint.dark)/sd,rl=(selectedPrediction.predLight-selectedJoint.light)/sl
   selectedSteps.push(step('joint-row-chi','선택 행의 오차 가중 제곱합',row('χ²',sub('','row'),' = ',sup(frac(row(sub('J','d,pred'),'−',sub('J','d,obs')),sub('σ','d')),'2'),' + ',sup(frac(row(sub('J','l,pred'),'−',sub('J','l,obs')),sub('σ','l')),'2')),`[(${n(selectedPrediction.predDark)} − ${n(selectedJoint.dark)}) / ${n(sd)}]² + [(${n(selectedPrediction.predLight)} − ${n(selectedJoint.light)}) / ${n(sl)}]²`,rd*rd+rl*rl,'',{darkPrediction:selectedPrediction.predDark,darkObserved:selectedJoint.dark,sigmaDark:sd,lightPrediction:selectedPrediction.predLight,lightObserved:selectedJoint.light,sigmaLight:sl},selectedJoint.holdout?'검증 행: 이 값은 최적화 목적함수 합계에 넣지 않았습니다.':'학습 행: 해당 단계의 최적화 목적함수에 포함합니다.',!!selectedJoint.holdout))
  }
  out.push(group('joint-objective','공동 추정과 조건부 불확실성','저전압 배경을 공유합니다. 아래 χ²는 최적화 단계 격자의 최종값이며, 이후 격자 정밀화 재계산 오차와 구분합니다.',[
   ...selectedSteps,
   step('joint-background','저전압 배경 χ²',row('χ² = Σ ',sup(frac(row(sub('J','pred'),'−',sub('J','obs')),'σ'),'2')),`저전압 ${joint.inputs.lowVoltage} V 이하의 dark/light 학습 잔차를 오차로 나눠 제곱합`,joint.background.chiSquare,'',{lowVoltage:joint.inputs.lowVoltage,noiseFloor:joint.inputs.noise},`오차 열이 없으면 상대 ${n(joint.inputs.relativeError*100)}%, 바닥 ${n(joint.inputs.noise)} A/cm²를 사용합니다.`),
   step('joint-ionization','고전압 II χ²',row('χ² = Σ ',sup(frac(row(sub('J','pred'),'−',sub('J','obs')),'σ'),'2')),`고정한 배경 Nt=${n(joint.background.device.nt)} cm⁻³에서 고전압 dark/light 학습 제곱합`,joint.ionization.chiSquare,'',{fixedNt:joint.background.device.nt}),
   ...u.intervals.flatMap((v,i)=>{const variance=u.covariance?.[i]?.[i],sigma=variance!==undefined&&variance>=0?Math.sqrt(variance):null,isLog=joint.inputs.ionization[i]?.log;if(sigma===null)return[];return[
    step('joint-variance-'+v.key,`${v.key} 최적화 좌표의 분산`,row(sub('C','q'),' = ',sup(row('(',sup('J','T'),'J)'), '−1')),u.fisher.length===1?`1 / ${n(u.fisher[0][0])}`:`실제 Fisher 역행렬 C[${i},${i}]`,variance!,'',{variance:variance!,fisherDiagonal:u.fisher[i][i]},'J는 관측 오차로 나눈 예측의 수치 미분 Jacobian입니다.'),
    ...(v.lower95===null||v.upper95===null?[]:[step('joint-ci-'+v.key,`${v.key}의 조건부 95% 하한`,isLog?row(sub('p','low'),' = exp[ln(p) − 1.96σlog]'):row(sub('p','low'),' = p − 1.96σ'),isLog?`exp(ln(${n(v.value)}) − 1.96 × ${n(sigma)})`:`${n(v.value)} − 1.96 × ${n(sigma)}`,v.lower95,'',{estimate:v.value,sigma,lower:v.lower95,upper:v.upper95},`상한 ${n(v.upper95)}. 국소·단계 조건부 근사이며 배경 추정 오차를 II 단계에 전파하지 않습니다.`)])
   ]})
  ]))
 }

 if(result.timeResponse){const tr=result.timeResponse,ts=tr.timeSteps[s.timeStep],circuit=tr.inputs.circuit
  if(ts){const numerator=ts.oldF/ts.dtSeconds+ts.cn*ts.n+ts.cp*ts.p1,den=1/ts.dtSeconds+ts.cn*(ts.n+ts.n1)+ts.cp*(ts.p+ts.p1);out.push(group('transient','9. 실제 과도응답 시간 단계',`t=${n(ts.timeUs)} µs, Δt=${n(ts.dtSeconds*1e6)} µs, x=${n(ts.xNm)} nm. 적응 시간 분할로 실제 채택한 단계의 기록입니다.`,[
   step('transient-ft','후진 Euler 트랩 점유 갱신',row(sub('f','k+1'),' = ',frac(row(sub('f','k'),'/Δt + ',sub('c','n'),'n + ',sub('c','p'),sub('p','1')),row('1/Δt + ',sub('c','n'),'(n+',sub('n','1'),') + ',sub('c','p'),'(p+',sub('p','1'),')'))),`[${n(ts.oldF)}/${n(ts.dtSeconds)} + ${n(ts.cn)}×${n(ts.n)} + ${n(ts.cp)}×${n(ts.p1)}] / [1/${n(ts.dtSeconds)} + ${n(ts.cn)}×(${n(ts.n)}+${n(ts.n1)}) + ${n(ts.cp)}×(${n(ts.p)}+${n(ts.p1)})]`,numerator/den,'',{oldF:ts.oldF,storedNewF:ts.f,numerator,denominator:den}),
   ...(circuit?[step('circuit-current','KCL의 전류 합',row(sub('I','series'),' = −A',sub('J','device'),' + ',sub('C','ext'),frac(row(sub('V','new'),'−',sub('V','old')),'Δt')),`−${n(circuit.areaCm2*1e-4)}×${n(ts.deviceCurrentAm2)} + ${n(circuit.capacitanceF)}×(${n(ts.voltage)}−${n(ts.oldVoltage)})/${n(ts.dtSeconds)}`,-circuit.areaCm2*1e-4*ts.deviceCurrentAm2+circuit.capacitanceF*(ts.voltage-ts.oldVoltage)/ts.dtSeconds,'A',{areaM2:circuit.areaCm2*1e-4,Jdevice:ts.deviceCurrentAm2,C:circuit.capacitanceF,Vnew:ts.voltage,Vold:ts.oldVoltage,dt:ts.dtSeconds,storedSeriesA:ts.seriesA}),
   step('circuit-voltage','직렬 저항의 전압 관계',row(sub('V','src'),' = ',sub('V','device'),' + R',sub('I','series')),`${n(ts.voltage)} + ${n(circuit.seriesOhm)}×${n(ts.seriesA)}`,ts.voltage+circuit.seriesOhm*ts.seriesA,'V',{voltage:ts.voltage,R:circuit.seriesOhm,seriesA:ts.seriesA,source:tr.inputs.device.voltage}),
   step('circuit-filter','측정기 단극 필터',circuit.bandwidthHz>0?row(sub('I','meas,new'),' = ',frac(row(sub('I','meas,old'),' + Δt·2π',sub('f','c'),sub('I','series')),row('1 + Δt·2π',sub('f','c')))):row(sub('I','meas'),' = ',sub('I','series')),circuit.bandwidthHz>0?`(${n(ts.oldMeasuredA)} + ${n(ts.dtSeconds)}×2π×${n(circuit.bandwidthHz)}×${n(ts.seriesA)}) / (1+${n(ts.dtSeconds)}×2π×${n(circuit.bandwidthHz)})`:`계측기 필터 해제 → ${n(ts.seriesA)}`,ts.measuredA,'A',{oldMeasuredA:ts.oldMeasuredA,dt:ts.dtSeconds,frequency:circuit.bandwidthHz,seriesA:ts.seriesA})]:[])
  ]))}
  const generated=q*tr.inputs.device.generation*(tr.inputs.device.width*1e-7)*(tr.inputs.offUs-tr.inputs.onUs)*1e-6
  out.push(group('time-charge','시간창 내 광전하 gain','시간창 밖 tail의 전하는 포함하지 않습니다. 정상 EQE 비율과 정의가 다릅니다.',[step('time-window-gain','적분한 광전하 / 생성 전하',row(sub('M','window'),' = ',frac(row('−∫(J−',sub('J','dark'),')dt'),row('qW∫Gdt'))),`−(${n(tr.integratedPhotoChargeCcm2)}) / ${n(generated)}`,tr.windowGain,'',{photoChargeCcm2:tr.integratedPhotoChargeCcm2,generatedChargeCcm2:generated})]))
 }
 if(result.energy){const e=result.energy,p=e.inputs,sample=e.energySamples[0],b=e.budgetEv;out.push(group('energy-budget','10. 에너지 MC의 에너지 수지',`${e.valid?'완료':'일부 시행 미완료'} · 아래 합계는 완료 시행의 에너지입니다. 광자 에너지나 이온화 순간 에너지 분포와 혼동하지 않습니다.`,[
  step('energy-balance','에너지 수지 잔차',row(sub('E','initial'),' + ',sub('W','field'),' − ',sub('Q','phonon'),' − ',sub('E','pairs'),' − ',sub('E','exit')),`${n(b.initial)} + ${n(b.fieldWork)} − ${n(b.phononHeat)} − ${n(b.pairGap)} − ${n(b.collectedKinetic)}`,b.initial+b.fieldWork-b.phononHeat-b.pairGap-b.collectedKinetic,'eV',{...b}),
  step('phonon-occupation','Bose 포논 점유',row(sub('N','ω'),' = ',frac('1',row(exp(frac('ℏω',row(sub('k','B'),'T'))),'−1'))),`1 / [exp(${n(p.phononEv)}/(${n(kb)}×${n(p.temperature)})) − 1]`,phononOccupation(p.phononEv,p.temperature),'',{phononEv:p.phononEv,temperature:p.temperature}),
  ...(sample?[step('energy-ii-rate','실제 산란 전 표본에서의 이온화율',row(sub('Γ','II'),' = ν',sup(row('(1−',frac(sub('E','th'),'ε'),')'),'s')),sample.energyEv>(sample.electron?p.thresholdN:p.thresholdP)?`${n(sample.electron?p.ionizationN:p.ionizationP)}×(1−${n(sample.electron?p.thresholdN:p.thresholdP)}/${n(sample.energyEv)})^${n(p.ionizationPower)}`:`ε=${n(sample.energyEv)} ≤ Eth=${n(sample.electron?p.thresholdN:p.thresholdP)} → 0`,ionizationRate(sample.energyEv,sample.electron?p.thresholdN:p.thresholdP,sample.electron?p.ionizationN:p.ionizationP,p.ionizationPower),'s⁻¹',{energy:sample.energyEv,threshold:sample.electron?p.thresholdN:p.thresholdP,prefactor:sample.electron?p.ionizationN:p.ionizationP,power:p.ionizationPower},`기록된 첫 ${sample.electron?'전자':'정공'} 산란 전 상태입니다. 같은 표본의 포논 방출률 ${n(phononRates(sample.energyEv,p.phononEv,p.temperature,p.phononRate).emission)}, 흡수율 ${n(phononRates(sample.energyEv,p.phononEv,p.temperature,p.phononRate).absorption)} s⁻¹. GaAs full-band 식이 아닌 현재 유효 커널입니다.`)]:[])
 ]))}
 return{groups:out,physical:saved??null,cell,mc:mc??null}
}
function uniformMultiplication(alpha:number,beta:number,W:number,id:string,title:string):TraceGroup{
 const d=alpha-beta,z=d*W,I=Math.abs(z)<1e-8?W*(1-z/2+z*z/6):-Math.expm1(-z)/d,D=1-alpha*I,m=multiplication(alpha,beta,W)
 return group(id,title,'현재 실행의 균일장 국소 증배식입니다. 비균일 PDD의 최종 전류 gain을 이 식으로 대체하지 않습니다.',[
  step('gain-integral','전자·정공 계수 차의 경로 적분',row('I = ',frac(row('1−',exp(row('−(α−β)W'))),'α−β')),Math.abs(z)<1e-8?`${n(W)} × [1 − ${n(z)}/2 + ${n(z)}²/6]`:`[1 − exp(−${n(d)}×${n(W)})] / ${n(d)}`,I,'m',{alpha,beta,W,delta:d},Math.abs(z)<1e-8?'α≈β에서는 제거 가능한 특이점을 피하는 급수식을 사용합니다.':undefined),
  step('gain-electron','전자 개시 증배율',row(sub('M','e'),' = ',frac('1',row('1−αI'))),`1 / [1 − ${n(alpha)}×${n(I)}]`,Number.isFinite(m.electron)?m.electron:null,'',{alpha,I,denominator:D},D<=0?'분모≤0: 이 국소 모델의 항복 영역이므로 유효 증배율을 표시하지 않습니다.':undefined),
  step('gain-hole','정공 개시 증배율',row(sub('M','h'),' = ',sub('M','e'),exp(row('−(α−β)W'))),`${n(m.electron)} × exp(−${n(d)}×${n(W)})`,Number.isFinite(m.hole)?m.hole:null,'',{Me:m.electron,alpha,beta,W})])
}
function photoGainSteps(light:number,dark:number,generationCm3:number,widthNm:number){const G=generationCm3*1e6,W=widthNm*1e-9,normal=q*G*W;return[
 step('photo-current','암전류를 뺀 광전류',row(sub('J','photo'),' = ',sub('J','light'),' − ',sub('J','dark')),`${n(light)} − (${n(dark)})`,light-dark,'A/m²',{light,dark},'dark/light는 동일한 최종 격자에서 계산했습니다.'),
 step('generated-current','생성 전하 기준 전류밀도',row(sub('J','generated'),' = qGW'),`${n(q)} × ${n(G)} × ${n(W)}`,normal,'A/m²',{q,G,W}),
 step('pdd-gain','전하 수송 모델의 gain',row(sub('M','PDD'),' = −',frac(row(sub('J','light'),' − ',sub('J','dark')),'qGW')),`−[${n(light)} − (${n(dark)})] / ${n(normal)}`,normal>0?-(light-dark)/normal:null,'',{light,dark,normal},'현재 전류 방향 규약의 부호를 사용합니다. 저전압 대비 EQE 비율이나 RPL 사건 gain과 다른 정의입니다.')
]}
