import { useEffect, useRef, useState } from 'react'
import Chart from './components/Chart'
import DeviceWorker from './device.worker?worker&inline'
import data from './data/paper-transport.json'
import { download } from './lib/download'
import type { benchmarkPaperPairs } from './lib/paperBenchmark'

type Result = ReturnType<typeof benchmarkPaperPairs>
const fmt = (v:number|null|undefined) => v==null||!Number.isFinite(v)?'—':Math.abs(v)>1e4||Math.abs(v)<.001&&v!==0?v.toExponential(3):v.toFixed(3)
export default function PaperBenchmark({onPairs,onJv}:{onPairs:(text:string,width:number)=>void;onJv:(text:string,width:number,name:string)=>void}) {
  const [width,setWidth]=useState(585),[cut,setCut]=useState(23),[trials,setTrials]=useState(2000)
  const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState(1)
  const worker=useRef<Worker|null>(null)
  useEffect(()=>()=>worker.current?.terminate(),[])
  const curve=data.jv[selected],rows=result?.rows??data.pairs.filter(r=>r.eligible).map(r=>({...r,holdout:r.v>cut,predMe:null,predMh:null,relativeMe:null,relativeMh:null,mcMe:null,mcMh:null,seMe:null,seMh:null,algorithmCheck:null}))
  const eligible=data.pairs.filter(r=>r.eligible),maximum=Math.max(45,...rows.flatMap(r=>[r.me,r.mh,r.predMe??0,r.predMh??0]))*1.05
  function run(){if(busy)return;setError('');setBusy(true);const w=new DeviceWorker();worker.current=w;w.onmessage=e=>{w.terminate();worker.current=null;setBusy(false);if(e.data.error)setError(e.data.error);else setResult(e.data.result)};w.onerror=e=>{setError(e.message);w.terminate();setBusy(false)};w.postMessage({id:1,kind:'benchmark',args:[data.pairs,width,cut,trials,2026]})}
  const pairCsv='V,Mn,Mp\n'+eligible.map(r=>[r.v,r.me,r.mh].join(',')).join('\n')
  const jvCsv='V,Jdark,Jlight\n'+curve.rows.map(r=>[r.v,r.dark,r.light].join(',')).join('\n')
  const dirty=result&&(width!==result.width||cut!==result.trainMax||trials!==result.trials)
  const photonFlux=24e-6*940e-9/(6.62607015e-34*299792458),maxG=photonFlux/(585e-7)
  return <section className="dw-paper-benchmark"><div className="dw-heading"><h1>논문 소자 · 수치 재현 검증</h1><span>{busy?'검증 계산 중':dirty?'설정 변경 · 이전 결과':'그래프 추출 근사 · 시료 구분'}</span></div>
    <p className="dw-caption">ITO / ZnO / PbS / Au · 명목 활성층 585 nm. 의뢰인의 800 nm 혼합층과 별도입니다. 개시 소자의 추가 차단층 두께는 확인되지 않아 계수는 입력 W에 조건부입니다.</p>
    <div className="dw-paper-controls"><label>계수 역산 W (nm)<input aria-label="논문 검증 두께" type="number" value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>학습 최대 전압 (V)<input aria-label="논문 학습 최대 전압" type="number" step=".5" value={cut} onChange={e=>setCut(Number(e.target.value))}/></label><label>개시별 MC 시행 수<input aria-label="논문 검증 시행 수" type="number" value={trials} onChange={e=>setTrials(Number(e.target.value))}/></label><button disabled={busy} className="dw-primary" onClick={run}>학습 / 검증 분리 실행</button>{busy&&<button onClick={()=>{worker.current?.terminate();setBusy(false)}}>중단</button>}</div>
    {error&&<div className="dw-notice error" role="alert">{error}</div>}
    {result&&<><div className="dw-metrics"><div className="dw-metric"><small>학습 / 검증 전압 수</small><b>{result.trainCount} / {result.testCount}</b></div><div className="dw-metric"><small>미사용 전압 Mₑ 평균 상대오차</small><b>{fmt(result.holdoutMapeMe===null?null:result.holdoutMapeMe*100)}</b><em>%</em></div><div className="dw-metric"><small>미사용 전압 Mₕ 평균 상대오차</small><b>{fmt(result.holdoutMapeMh===null?null:result.holdoutMapeMh*100)}</b><em>%</em></div><div className="dw-metric"><small>예측 불능 전압</small><b>{result.invalidPredictions}</b></div></div><p className="dw-caption">균일 전계·국소 Chynoweth 근사입니다. 피팅 오차가 작아도 미사용 전압의 예측 오차가 클 수 있습니다. MC–해석식 일치는 수치 검산이며 논문 재현 성공 판정과 다릅니다.</p></>}
    <Chart title="전자 / 정공 증배율 · 입력과 예측" xLabel="Reverse bias magnitude (V)" yLabel="Multiplication" xDomain={[20,25]} yDomain={[0,maximum]} traces={[{name:'Mₑ 그림 추출',color:'#459a94',points:rows.map(r=>({x:r.v,y:r.me}))},{name:'Mₕ 그림 추출',color:'#d6687a',points:rows.map(r=>({x:r.v,y:r.mh}))},{name:'Mₑ 모델',color:'#459a94',dashed:true,points:rows.map(r=>({x:r.v,y:r.predMe}))},{name:'Mₕ 모델',color:'#d6687a',dashed:true,points:rows.map(r=>({x:r.v,y:r.predMh}))}]} />
    <div className="dw-table"><table><thead><tr>{['V','구분','Mₑ 추출','Mₑ 예측','Mₑ MC','Mₕ 추출','Mₕ 예측','Mₕ MC','MC 수치검산'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.v}><td>{r.v}</td><td>{r.holdout?'검증':'학습'}</td><td>{fmt(r.me)}</td><td>{fmt(r.predMe)}</td><td>{fmt(r.mcMe)}</td><td>{fmt(r.mh)}</td><td>{fmt(r.predMh)}</td><td>{fmt(r.mcMh)}</td><td>{r.algorithmCheck===null?'—':r.algorithmCheck?'4 SE 이내':'4 SE 초과'}</td></tr>)}</tbody></table></div>
    <p className="dw-caption">그림 세로 ±2 px 민감도: M ±{fmt(data.pairs[0].sensitivityM)}. 통계적 신뢰구간이 아닙니다. Mₕ≈1 구간은 역산에서 제외했습니다. 본문 설명의 약 25 V / Mₑ 39 / Mₕ 3과 이미지 마지막 유효점 24.9 V를 동일한 좌표로 바꾸지 않았습니다.</p>
    <div className="dw-actions"><button onClick={()=>onPairs(pairCsv,width)}>기존 α·β·k 화면에 입력</button><button onClick={()=>download('paper-multiplication-approx.csv',pairCsv)}>증배율 CSV</button><button disabled={!result} onClick={()=>download('paper-benchmark.json',JSON.stringify({source:data.source,sha256:data.sha256,status:data.status,calibration:data.pairCalibration,result},null,2),'application/json')}>검증 결과 저장</button></div>
    <div className="dw-heading"><h1>Dark / light J–V</h1><span>로그 삽입 그래프 추출 · A/cm²</span></div>
    <div className="dw-actions"><select aria-label="논문 JV 리간드" value={selected} onChange={e=>setSelected(Number(e.target.value))}>{data.jv.map((r,i)=><option key={r.name} value={i}>{r.name}</option>)}</select><button onClick={()=>download(`paper-${curve.name}-JV-approx.csv`,jvCsv)}>J–V CSV</button><button onClick={()=>onJv(jvCsv,585,curve.name)}>J–V 공동 추정에 입력</button></div>
    <Chart title={`${curve.name} · dark / light`} xLabel="Voltage (V)" yLabel="|J| (A/cm²)" xDomain={[Math.min(...curve.rows.map(r=>r.v)),0]} yDomain={[Math.min(...curve.rows.map(r=>Math.abs(r.dark)))*.7,Math.max(...curve.rows.map(r=>Math.abs(r.light)))*1.3]} logY traces={[{name:'Dark · 추출 근사',color:'#8996b0',points:curve.rows.map(r=>({x:r.v,y:Math.abs(r.dark)}))},{name:'Light · 추출 근사',color:'#d7a344',points:curve.rows.map(r=>({x:r.v,y:Math.abs(r.light)}))}]} />
    <p className="dw-caption">그림 세로 ±2 px에 대한 전류 배율 민감도 ×{fmt(curve.rows[0].sensitivityFactor)}. 수치형 원자료와 구분합니다. 광생성률·접촉·트랩 조건은 자동으로 채우지 않습니다.</p>
    <details><summary>확인된 광원 조건</summary><p>940 nm, Methods의 입사광 세기 24 μW/cm² → 광자속 {fmt(photonFlux)} cm⁻²s⁻¹. 585 nm 전체가 모두 흡수·자유전하로 전환될 때만 G 상한 {fmt(maxG)} cm⁻³s⁻¹입니다. 실제 자유전하 생성률과 같다고 가정하지 않습니다.</p></details>
  </section>
}
