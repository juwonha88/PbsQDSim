import {createElement,useState} from 'react'
import type {ReactNode} from 'react'
import {buildCalculationTrace,coefficientTrace,traceNumber} from './lib/calculationTrace'
import type {MathNode,TraceGroup,TraceStep} from './lib/calculationTrace'
import type {runPipeline} from './lib/pipeline'
import type {fitPairs} from './lib/device'
import {download} from './lib/download'
import './calculation-trace.css'
const tags={row:'mrow',frac:'mfrac',sup:'msup',sub:'msub',sqrt:'msqrt'}
function mathNode(value:MathNode,key='m'):ReactNode{
 if(typeof value==='string'){
  const tag=/^[A-Za-zαβγδεφψρμνλωσΓΔΣℏ]+$/.test(value)?'mi':/^[0-9]+$/.test(value)?'mn':/^[=+−×·|()]$/.test(value)?'mo':'mtext'
  return createElement(tag,{key},value)
 }
 return createElement(tags[value.op],{key},...value.args.map((v,i)=>mathNode(v,key+'.'+i)))
}
function Formula({value}:{value:MathNode}){return createElement('math',{xmlns:'http://www.w3.org/1998/Math/MathML',display:'block'},mathNode(value))}
function Card({value}:{value:TraceStep}){return <article className="calc-card" data-calculation={value.id}><header><h4>{value.title}</h4>{value.diagnostic&&<span>진단값</span>}</header><div className="calc-equation"><Formula value={value.formula}/></div><div className="calc-substitution"><small>실제 대입</small><code>{value.substitution}</code></div><div className="calc-value"><small>결과</small><strong>{traceNumber(value.value)}</strong><span>{value.unit}</span></div>{value.note&&<p>{value.note}</p>}</article>}
function Groups({groups}:{groups:TraceGroup[]}){return <>{groups.filter(g=>g.steps.length>0).map((g,i)=><details className="calc-group" key={g.id} open={i<2}><summary>{g.title}<span>{g.steps.length}개 식</span></summary><p className="calc-group-description">{g.description}</p><div className="calc-cards">{g.steps.map(s=><Card key={s.id} value={s}/>)}</div></details>)}</>}
type Result=ReturnType<typeof runPipeline>
export default function CalculationTrace({result,stale}:{result:Result;stale:boolean}){
 const [voltage,setVoltage]=useState(result.rows.at(-1)?.v??result.inputs.start),[ii,setIi]=useState(true),[phase,setPhase]=useState<'light'|'dark'>('light'),[cell,setCell]=useState(0),[observation,setObservation]=useState(Math.max(0,result.comparisons.length-1)),[path,setPath]=useState(0),[timeStep,setTimeStep]=useState(()=>Math.max(0,result.timeResponse?.timeSteps.findIndex(r=>r.generation>0)??0))
 const v=result.rows.some(r=>r.v===voltage)?voltage:result.rows.at(-1)?.v??result.inputs.start,ob=Math.min(observation,Math.max(0,result.comparisons.length-1)),t=Math.min(timeStep,Math.max(0,(result.timeResponse?.timeSteps.length??1)-1)),trace=buildCalculationTrace(result,{voltage:v,ii,phase,cell,observation:ob,path,timeStep:t}),physical=trace.physical,selected=physical?.[phase],actualCell=trace.cell?.index??0
 return <details className="sim-detail calc-trace" open><summary>중간 계산 과정 · 수식과 수치</summary><div className="calc-heading"><div><h2>입력값이 결과가 되는 과정</h2><p>{stale?'입력이 바뀌었습니다. 아래 수식은 현재 입력이 아닌 이전 실행에 적용한 값입니다.':'이번 실행에서 기록한 상태·통계를 식에 대입합니다. 표시값은 반올림되며, 반올림 전 값으로 계산했습니다.'}</p></div><button onClick={()=>download('calculation-steps.json',JSON.stringify({source:result.inputs.source,selection:{voltage:v,ii,phase,cell:actualCell,observation:ob,path,timeStep:t},stale,groups:trace.groups},null,2))}>계산 과정 저장</button></div>
 <div className="calc-controls"><label>계산 전압<select aria-label="수식 계산 전압" value={v} onChange={e=>{setVoltage(Number(e.target.value));setCell(0);setPath(0)}}>{result.rows.map(r=><option key={r.v} value={r.v}>{r.v} V{r.reason?' · 계산 확인 필요':''}</option>)}</select></label>
 {result.model!=='uniform-local'&&<><label>생성 모델<select aria-label="수식 생성 모델" value={ii?'ii':'noii'} onChange={e=>setIi(e.target.value==='ii')}><option value="ii">충격이온화 포함</option><option value="noii">충격이온화 없음</option></select></label><label>상태<select aria-label="수식 조명 상태" value={phase} onChange={e=>setPhase(e.target.value as typeof phase)}><option value="light">조명 상태</option><option value="dark">암상태</option></select></label>{selected&&<label>소자 내부 지점<select aria-label="수식 내부 지점" value={actualCell} onChange={e=>setCell(Number(e.target.value))}>{selected.profile.map((r,i)=><option key={i} value={i}>x={Number(r.x.toPrecision(5))} nm{r.nt>0?' · 트랩 구간':''}</option>)}</select></label>}</>}
 {!!result.comparisons.length&&<label>비교 데이터 행<select aria-label="수식 비교 데이터" value={ob} onChange={e=>setObservation(Number(e.target.value))}>{result.comparisons.map((r,i)=><option key={i} value={i}>{Math.abs(r.v)} V · {r.holdout?'검증':'학습/비교'}{r.temperature?` · ${r.temperature}K`:''}{r.width?` · ${r.width}nm`:''}</option>)}</select></label>}
 {!!trace.mc?.pathSamples.length&&<label>실제 MC 경로 표본<select aria-label="수식 MC 경로" value={Math.min(path,trace.mc.pathSamples.length-1)} onChange={e=>setPath(Number(e.target.value))}>{trace.mc.pathSamples.map((r,i)=><option key={i} value={i}>시행 {r.trial+1} / 캐리어 {r.carrier+1} · {r.electron?'전자':'정공'} · {r.ionized?'이온화':'수집'}</option>)}</select></label>}
 {!!result.timeResponse?.timeSteps.length&&<label>기록된 시간 단계<select aria-label="수식 시간 단계" value={t} onChange={e=>setTimeStep(Number(e.target.value))}>{result.timeResponse.timeSteps.map((r,i)=><option key={i} value={i}>{Number(r.timeUs.toPrecision(7))} µs · G={r.generation>0?'ON':'OFF'}</option>)}</select></label>}</div>
 <div className="calc-path">{result.model==='uniform-local'?'개시별 증배율 → 계수 추정 → 균일 전기장 → 증배식 → MC 통계 → 검증 오차':'자료별 추정 → Poisson·트랩·전극 경계 → 전류·이온화 생성 → 고정장 MC → 검증 오차'}{result.timeResponse?' → 시간 응답·RC':''}</div>
 {result.model!=='uniform-local'&&!selected&&<p className="calc-warning">선택 조건에 수렴한 소자 해가 없습니다. 해당 상태의 내부 수식에는 수치를 만들어 대입하지 않습니다.</p>}
 {trace.mc&&!trace.mc.valid&&<p className="calc-warning">이 전압의 MC가 한도에 도달했습니다. 평균·잡음 대입값을 유효한 통계로 표시하지 않습니다.</p>}
 <p className="calc-scope">MC 통계는 해당 전압에서 실제 실행한 이온화 포함 전기장을 사용한 결과입니다. 위 생성 모델·암/조명 선택은 저장된 PDD 해의 조회에만 적용되며 MC를 재실행하지 않습니다. 미실행 시간·에너지 모델의 식은 표시하지 않습니다.</p>
 <Groups groups={trace.groups}/>
 </details>
}
export function CoefficientCalculationTrace({fit,width}:{fit:ReturnType<typeof fitPairs>;width:number}){
 const [index,setIndex]=useState(0),i=Math.min(index,fit.table.length-1),groups=coefficientTrace(fit,width,i)
 return <details className="calc-trace calc-legacy"><summary>중간 계산 과정 · 역산과 fit 수치</summary><div className="calc-heading"><div><h2>선택 입력의 역산과 공통 식</h2><p>저장된 추정 결과를 조회합니다. 역산값과 최종 피팅값을 구분합니다.</p></div><label>전압<select aria-label="계수 도구 수식 전압" value={i} onChange={e=>setIndex(Number(e.target.value))}>{fit.table.map((r,j)=><option key={j} value={j}>{r.v} V</option>)}</select></label></div><Groups groups={groups}/></details>
}
