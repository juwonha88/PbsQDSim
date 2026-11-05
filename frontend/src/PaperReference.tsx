import { useState } from 'react'
import Chart from './components/Chart'
import data from './data/paper-reference.json'
import { download } from './lib/download'

export default function PaperReference() {
  const [selected, setSelected] = useState(1)
  const curve = data.responses[selected]
  const xs = curve.rows.map(r => r.timeUs), ys = curve.rows.map(r => r.normalizedPercent)
  return <details className="dw-reference" open><summary>참고 소자 · 암전류 / 시간 응답 데이터</summary>
    <p className="dw-caption">논문 원자료 · 의뢰인 시료와 별도. 정규화 응답을 절대 전류나 J–V로 변환하지 않습니다.</p>
    <div className="dw-actions"><select aria-label="참고 리간드" value={selected} onChange={e => setSelected(Number(e.target.value))}>{data.responses.map((r, i) => <option key={r.name} value={i}>{r.name}</option>)}</select><button onClick={() => download('reference-data.json', JSON.stringify(data, null, 2), 'application/json')}>참고 데이터 저장</button></div>
    <div className="dw-charts"><Chart title={`${curve.name} · 정규화 시간 응답`} subtitle="참고 측정값 · 계산 결과 아님" xLabel="Time (μs)" yLabel="Normalized current (%)" xDomain={[Math.min(...xs), Math.max(...xs)]} yDomain={[Math.min(0, ...ys), Math.max(...ys) * 1.1]} traces={[{name: '참고 측정', color: '#8997b6', points: curve.rows.map(r => ({x:r.timeUs, y:r.normalizedPercent}))}]} />
    <Chart title="참고 소자 · 암전류" subtitle="전류 A · 전류 밀도 아님" xLabel="Voltage (V)" yLabel="Dark current (A)" xDomain={[Math.min(...data.dark.map(r => r.voltage)), 0]} yDomain={[Math.min(...data.dark.map(r => r.currentA)) * .8, Math.max(...data.dark.map(r => r.currentA)) * 1.2]} logY traces={[{name: '참고 암전류', color: '#8997b6', points: [...data.dark].reverse().map(r => ({x:r.voltage, y:r.currentA}))}]} /></div>
  </details>
}
