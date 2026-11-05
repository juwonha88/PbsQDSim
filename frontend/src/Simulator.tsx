import { useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { Activity, Atom, ChartNoAxesCombined, ChevronDown, Download, Expand, FileUp, Play, RotateCcw, SlidersHorizontal, X, Zap } from 'lucide-react'
import Chart from './components/Chart'
import { download } from './lib/download'
import { parseSpectraCsv } from './lib/physics'
import { defaultEqe, defaultGain, defaultInverse, defaultQuantum, runEqe, runGain, runInverse, runQuantum } from './lib/simulator'
import type { EqeData } from './lib/simulator'
import comparison from './data/comparison-spectra.json'
import olaMeasured from './data/ola-measured.json'
import './simulator.css'
import StructureBuilder from './StructureBuilder'

const palette = { blue: '#3a75e8', teal: '#16a394', gold: '#dc9b37', pink: '#d56d91' }
const modules = [{ name: '증배 계산', icon: Zap }, { name: 'EQE 분석', icon: ChartNoAxesCombined }, { name: '이온화 계수', icon: Activity }, { name: '양자 수송', icon: Atom }, { name: 'QD 구조', icon: Atom }]
const fmt = (n: number | undefined | null, digits = 3) => n === undefined || n === null || !Number.isFinite(n) ? '—' : Math.abs(n) > 1e4 || (Math.abs(n) < .001 && n !== 0) ? n.toExponential(3) : n.toFixed(digits)
const knownDatasets: EqeData[] = [
  olaMeasured,
  { key: 'fpa-preview', name: 'FPA-S', quality: '근사 데이터', voltages: [-10, -15, -20], rows: comparison.fpa.rows.map(r => ({ wavelength: r.wavelength_nm, values: [r.eqe_low, r.eqe_mid, r.eqe_high] })) },
]

function useCalculation<P, R>(initial: P, calculate: (p: P) => R) {
  const [draft, setDraft] = useState(initial)
  const [applied, setApplied] = useState(initial)
  const [result, setResult] = useState(() => calculate(initial))
  const [error, setError] = useState('')
  const [time, setTime] = useState<number | null>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied)
  function run() {
    try {
      const start = performance.now(), next = calculate(draft)
      setResult(next); setApplied({ ...draft }); setTime(performance.now() - start); setError('')
    } catch (error) { setError(error instanceof Error ? error.message : '입력값을 확인하세요.') }
  }
  function reset() { setDraft(initial); setApplied(initial); setResult(calculate(initial)); setTime(null); setError('') }
  return { draft, setDraft, applied, result, dirty, error, time, run, reset }
}
function NumberField({ label, value, unit, onChange, min, max, step = 'any' }: { label: string; value: number; unit?: string; onChange: (n: number) => void; min?: number; max?: number; step?: string | number }) {
  return <label className="s-field"><span>{label}</span><div><input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={e => onChange(Number(e.target.value))} />{unit && <em>{unit}</em>}</div></label>
}
function SelectField({ label, value, onChange, children }: { label: string; value: string | number; onChange: (s: string) => void; children: ReactNode }) {
  return <label className="s-field"><span>{label}</span><div className="s-select"><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{children}</select><ChevronDown size={13} /></div></label>
}
function Group({ title, children }: { title: string; children: ReactNode }) { return <fieldset className="s-group"><legend>{title}</legend>{children}</fieldset> }
function Metric({ label, value, unit, accent = false }: { label: string; value: string; unit?: string; accent?: boolean }) { return <div className={`s-metric ${accent ? 'accent' : ''}`}><span>{label}</span><div>{value}<small>{unit}</small></div></div> }
function ResultTable({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) { return <div className="s-table-wrap"><table><thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{row.map((v, c) => <td key={c}>{v}</td>)}</tr>)}</tbody></table></div> }

export default function Simulator() {
  const [active, setActive] = useState(() => document.documentElement.dataset.start === 'structure' ? 4 : 0)
  const [datasets, setDatasets] = useState(knownDatasets)
  const file = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const gain = useCalculation(defaultGain, runGain)
  const inverse = useCalculation(defaultInverse, runInverse)
  const quantum = useCalculation(defaultQuantum, runQuantum)
  const eqe = useCalculation(defaultEqe, p => {
    const data = datasets.find(d => d.key === p.key)
    if (!data) throw new Error('데이터를 선택하세요.')
    return runEqe(p, data)
  })
  const current = [gain, eqe, inverse, quantum][active]
  const g = gain.applied, gr = gain.result
  const e = eqe.applied, er = eqe.result
  const iv = inverse.applied, ir = inverse.result
  const q = quantum.applied, qr = quantum.result
  const draftDataset = datasets.find(d => d.key === eqe.draft.key)!
  const gainFinite = gr.series.flatMap(r => r.gain === null ? [] : [r.gain])
  const gainMax = Math.max(10, Math.max(...gainFinite) * 1.05)
  const ratioFinite = gr.series.flatMap(r => r.ratio === null ? [] : [r.ratio])
  const eqeMax = Math.max(20, ...er.rows.flatMap(r => [r.eqe_low ?? 0, r.eqe_high ?? 0])) * 1.1
  const eqeMin = Math.min(0, ...er.rows.flatMap(r => [r.eqe_low ?? 0, r.eqe_high ?? 0])) * 1.1
  const eqeRatioMax = Math.max(2, ...er.rows.map(r => r.ratio ?? 0)) * 1.15
  const sampleRows = (n: number) => Array.from({ length: Math.min(7, n) }, (_, i) => Math.round(i / (Math.min(7, n) - 1) * (n - 1)))
  const setG = (key: keyof typeof gain.draft, value: number | string) => gain.setDraft(p => ({ ...p, [key]: value }))
  const setE = (key: keyof typeof eqe.draft, value: number | string) => eqe.setDraft(p => ({ ...p, [key]: value }))
  const setI = (key: keyof typeof inverse.draft, value: number) => inverse.setDraft(p => ({ ...p, [key]: value }))
  const setQ = (key: keyof typeof quantum.draft, value: number) => quantum.setDraft(p => ({ ...p, [key]: value }))

  function exportResult() {
    let csv = ''
    if (active === 0) csv = `# model=${g.model},W_nm=${g.width},Vref=${g.reference},A_m-1=${g.a},B_Vm-1=${g.b},k=${g.k},mu_cm2Vs=${g.mu},tau_us=${g.tau}\nvoltage_magnitude_V,gain,ratio\n` + gr.series.map(r => [r.v, r.gain ?? '', r.ratio ?? ''].join(',')).join('\n')
    if (active === 1) csv = `# material=${er.data.name},status=${er.data.quality},low_voltage=${e.low},high_voltage=${e.high},denominator_floor_percent=${e.floor}\nwavelength_nm,eqe_low,eqe_high,ratio\n` + er.rows.map(r => [r.wavelength_nm, r.eqe_low ?? '', r.eqe_high ?? '', r.ratio ?? ''].join(',')).join('\n')
    if (active === 2) csv = `# uniform_field,pure_injection,W_nm=${iv.width},voltage_V=${iv.voltage},Me=${iv.me},Mh=${iv.mh}\nalpha_cm-1,beta_cm-1,k,residual\n${ir.alpha},${ir.beta},${ir.k},${ir.residual}\n`
    if (active === 3) csv = `# effective_model,t_eV=${q.t},u_eV=${q.u},bridge_eV=${q.eb},Gamma_eV=0.08,trap_eV=-0.1,eta_eV=0.01\nenergy_eV,T_trap,T_passivated\n` + qr.series.map(r => [r.e, r.trap, r.passivated].join(',')).join('\n')
    download(['multiplication', 'eqe-analysis', 'ionization', 'quantum-transport'][active] + '.csv', '\uFEFF' + csv)
  }
  function exportConfig() {
    download('qd-simulator.json', JSON.stringify({ module: modules[active].name, inputs: current.applied, resultStatus: ['이론 모델', er.data.quality, '순수 주입 가정', '유효 해밀토니안 모형'][active] }, null, 2), 'application/json')
  }
  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    if (!selected) return
    try {
      if (selected.size > 3e6) throw new Error('파일 크기: 최대 3 MB')
      const rows = parseSpectraCsv(await selected.text())
      const key = 'custom-' + Date.now()
      const data: EqeData = { key, name: '사용자 데이터', quality: 'CSV 입력', voltages: [-10, -20], rows: rows.map(r => ({ wavelength: r.wavelength_nm, values: [r.eqe_low, r.eqe_high] })) }
      setDatasets(p => [...p.filter(d => !d.key.startsWith('custom-')), data])
      eqe.setDraft({ key, low: -10, high: -20, floor: 5, target: 1550, from: rows[0].wavelength_nm, to: rows[rows.length - 1].wavelength_nm })
      setActive(1); setNotice('데이터를 불러왔습니다. 분석 실행을 누르세요.')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'CSV 형식을 확인하세요.') }
    event.target.value = ''
  }

  if (active === 4) return <StructureBuilder onBack={() => setActive(0)} />
  return <div className="sim-app">
    <header className="s-titlebar"><div className="s-brand"><Atom size={24} /><strong>QD<span>SIMULATOR</span></strong><i>Research tools</i></div><div className="s-title-actions"><span className="s-local-dot" /><span>Local session</span><button aria-label="전체 화면" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => setNotice('F11 키로 전체 화면을 전환하세요.'))}><Expand size={15} /></button></div></header>
    <div className="s-modulebar"><nav aria-label="계산 모듈">{modules.map((m, i) => <button className={active === i ? 'on' : ''} key={m.name} onClick={() => setActive(i)}><m.icon size={16} />{m.name}<span>0{i + 1}</span></button>)}</nav><span className="s-version">v0.3</span></div>
    <div className="s-commandbar"><div><span className="s-project-icon"><SlidersHorizontal size={15} /></span><strong>{modules[active].name}</strong><span className="s-result-kind">{['시나리오 계산', er.data.quality, '균일 전계 · 순수 주입', '유효 해밀토니안'][active]}</span></div><div><button onClick={() => current.reset()}><RotateCcw size={13} />초기화</button><button onClick={() => file.current?.click()}><FileUp size={13} />CSV 불러오기</button><button onClick={exportConfig}><Download size={13} />설정</button><button className="s-export" onClick={exportResult}><Download size={13} />결과 CSV</button></div><input ref={file} type="file" accept=".csv,text/csv" hidden onChange={event => void importCsv(event)} /></div>
    {notice && <div className="s-notice" role="status">{notice}<button aria-label="알림 닫기" onClick={() => setNotice('')}><X size={14} /></button></div>}
    <div className="s-body">
      <form className="s-inputs" onSubmit={event => { event.preventDefault(); current.run() }}>
        <div className="s-input-heading"><span>INPUT PARAMETERS</span><span>{current.dirty ? '수정됨' : '적용됨'}</span></div>
        <div className="s-input-content">
          {active === 0 && <>
            <Group title="계산 모델"><SelectField label="수송 모델" value={gain.draft.model} onChange={v => setG('model', v)}><option value="ii">충격이온화 · McIntyre</option><option value="pc">광전도 이득 · 단일 수명</option></SelectField><NumberField label="증배 영역 W" value={gain.draft.width} min={1} unit="nm" onChange={v => setG('width', v)} /></Group>
            <Group title="전압 조건"><div className="s-field-pair"><NumberField label="시작 |V|" value={gain.draft.vmin} min={0} unit="V" onChange={v => setG('vmin', v)} /><NumberField label="종료 |V|" value={gain.draft.vmax} min={0} unit="V" onChange={v => setG('vmax', v)} /></div><NumberField label="기준 전압 |Vref|" value={gain.draft.reference} min={.01} unit="V" onChange={v => setG('reference', v)} /><NumberField label="평가 전압 |V|" value={gain.draft.probe} min={.01} unit="V" onChange={v => setG('probe', v)} /></Group>
            {gain.draft.model === 'ii' ? <Group title="Chynoweth 파라미터"><NumberField label="Aα" value={gain.draft.a} min={1} unit="m⁻¹" onChange={v => setG('a', v)} /><NumberField label="Bα" value={gain.draft.b} min={1} unit="V/m" onChange={v => setG('b', v)} /><NumberField label="k = β / α" value={gain.draft.k} min={0} max={10} step={.01} onChange={v => setG('k', v)} /><span className="s-model-tag">균일 전계 · 순수 전자 주입</span></Group> : <Group title="수송 파라미터"><NumberField label="이동도 μ" value={gain.draft.mu} min={1e-9} unit="cm²/Vs" onChange={v => setG('mu', v)} /><NumberField label="유효 수명 τ" value={gain.draft.tau} min={1e-9} unit="μs" onChange={v => setG('tau', v)} /></Group>}
          </>}
          {active === 1 && <>
            <Group title="분석 데이터"><SelectField label="시료" value={eqe.draft.key} onChange={v => { const d = datasets.find(d => d.key === v)!; eqe.setDraft(p => ({ ...p, key: v, target: d.name === 'OLA' ? 1650 : 1550, low: d.voltages.includes(-10) ? -10 : d.voltages[0], high: d.voltages[d.voltages.length - 1], from: Math.min(...d.rows.map(r => r.wavelength)), to: Math.max(...d.rows.map(r => r.wavelength)) })) }}>{datasets.map(d => <option value={d.key} key={d.key}>{d.name} · {d.quality}</option>)}</SelectField><div className="s-field-pair"><SelectField label="기준 전압" value={eqe.draft.low} onChange={v => setE('low', Number(v))}>{draftDataset.voltages.map(v => <option key={v} value={v}>{v} V</option>)}</SelectField><SelectField label="평가 전압" value={eqe.draft.high} onChange={v => setE('high', Number(v))}>{draftDataset.voltages.map(v => <option key={v} value={v}>{v} V</option>)}</SelectField></div></Group>
            <Group title="파장 범위"><div className="s-field-pair"><NumberField label="시작 λ" value={eqe.draft.from} unit="nm" min={1} onChange={v => setE('from', v)} /><NumberField label="종료 λ" value={eqe.draft.to} unit="nm" min={1} onChange={v => setE('to', v)} /></div><NumberField label="평가 파장 λ" value={eqe.draft.target} unit="nm" min={1} onChange={v => setE('target', v)} /></Group><Group title="처리 조건"><NumberField label="기준 EQE 하한" value={eqe.draft.floor} min={0} unit="%" onChange={v => setE('floor', v)} /><span className="s-model-tag">하한 이하의 분모 제외 · 무보간</span></Group>
          </>}
          {active === 2 && <><Group title="증배 영역"><NumberField label="증배 영역 W" value={inverse.draft.width} min={1} unit="nm" onChange={v => setI('width', v)} /><NumberField label="역바이어스 크기 |V|" value={inverse.draft.voltage} min={.01} unit="V" onChange={v => setI('voltage', v)} /></Group><Group title="주입별 증배율"><NumberField label="전자 개시 Mₑ" value={inverse.draft.me} min={1.0001} onChange={v => setI('me', v)} /><NumberField label="정공 개시 Mₕ" value={inverse.draft.mh} min={1.0001} onChange={v => setI('mh', v)} /><span className="s-model-tag">절대 증배율 입력 · EQE 비율과 구별</span></Group></>}
          {active === 3 && <><Group title="결합 파라미터"><NumberField label="QD–bridge 결합 t" value={quantum.draft.t} unit="eV" min={.01} step={.01} onChange={v => setQ('t', v)} /><NumberField label="표면 트랩 결합 u" value={quantum.draft.u} unit="eV" min={0} step={.01} onChange={v => setQ('u', v)} /><NumberField label="bridge 준위 εb" value={quantum.draft.eb} unit="eV" step={.01} onChange={v => setQ('eb', v)} /></Group><Group title="에너지 범위"><div className="s-field-pair"><NumberField label="시작 E" value={quantum.draft.emin} unit="eV" step={.01} onChange={v => setQ('emin', v)} /><NumberField label="종료 E" value={quantum.draft.emax} unit="eV" step={.01} onChange={v => setQ('emax', v)} /></div><NumberField label="평가 E" value={quantum.draft.probe} unit="eV" step={.01} onChange={v => setQ('probe', v)} /></Group><details className="s-details"><summary>고정 파라미터</summary><dl><dt>ΓL = ΓR</dt><dd>0.08 eV</dd><dt>εtrap</dt><dd>−0.10 eV</dd><dt>ηtrap</dt><dd>0.01 eV</dd></dl></details><span className="s-model-tag">모형계 · 주입 전자 에너지 기준</span></>}
        </div>
        <div className="s-run-area">{current.error && <p className="s-error" role="alert">{current.error}</p>}<button type="submit" className="s-run"><Play size={15} fill="currentColor" />{active === 1 ? '분석 실행' : '계산 실행'}<kbd>Enter</kbd></button></div>
      </form>
      <section className="s-output" aria-label="계산 결과">
        <div className="s-output-heading"><h1>{modules[active].name}<span>RESULTS</span></h1><span className={`s-state ${current.dirty ? 'pending' : ''}`}><i />{current.dirty ? '입력 변경 · 실행 대기' : '계산 완료'}</span></div>
        {active === 0 && <>
          <div className="s-metrics"><Metric label="전기장 E" value={fmt(gr.field, 1)} unit="kV/cm" /><Metric label="평가 전압의 이득" value={fmt(gr.probe, 2)} unit="×" accent /><Metric label="기준 대비 증폭비" value={fmt(gr.ratio, 2)} unit="×" /><Metric label={g.model === 'ii' ? '이온화 계수 α' : '대역폭 fc'} value={fmt(g.model === 'ii' ? gr.alpha : gr.bandwidth / 1000, 2)} unit={g.model === 'ii' ? 'cm⁻¹' : 'kHz'} /></div>
          <div className="s-graph-grid"><Chart title="Gain–Voltage" subtitle={g.model === 'ii' ? 'McIntyre · electron injection' : 'G = τμV / W²'} traces={[{ name: g.model === 'ii' ? 'Mₑ' : 'Gpc', color: palette.blue, points: gr.series.map(r => ({ x: r.v, y: r.gain })) }]} xDomain={[g.vmin, g.vmax]} yDomain={[0, gainMax]} xLabel="|V| (V)" yLabel="Gain" marker={g.probe} filename="gain-voltage" /><Chart title="Normalized Gain" subtitle={`Reference: |Vref| = ${g.reference} V`} traces={[{ name: 'M(V) / M(Vref)', color: palette.teal, points: gr.series.map(r => ({ x: r.v, y: r.ratio })) }]} xDomain={[g.vmin, g.vmax]} yDomain={[0, Math.max(2, Math.max(...ratioFinite, 0) * 1.05)]} xLabel="|V| (V)" yLabel="Ratio" marker={g.probe} filename="normalized-gain" /></div>
          <div className="s-results-bottom"><div className="s-result-panel"><h2>계산값</h2><ResultTable headers={['항목', '결과', '단위']} rows={g.model === 'ii' ? [['E', fmt(gr.field, 3), 'kV/cm'], ['α', fmt(gr.alpha), 'cm⁻¹'], ['β', fmt(gr.beta), 'cm⁻¹'], ['k', fmt(g.k, 4), '—'], ['M(Vref)', fmt(gr.reference, 4), '×']] : [['G(Vref)', fmt(gr.reference), '×'], ['G(V)', fmt(gr.probe), '×'], ['τ', fmt(g.tau), 'μs'], ['fc', fmt(gr.bandwidth / 1000), 'kHz']]} /></div><div className="s-result-panel"><h2>전압 스윕</h2><ResultTable headers={['|V| (V)', 'Gain', '비율']} rows={sampleRows(gr.series.length).map(i => { const r = gr.series[i]; return [fmt(r.v, 2), fmt(r.gain, 3), fmt(r.ratio, 3)] })} /></div></div>
          {gr.invalid > 0 && <p className="s-result-message">스윕 {gr.invalid}개 지점: 유한 정상상태 없음</p>}
        </>}
        {active === 1 && <>
          <div className="s-metrics"><Metric label={`EQE · ${e.low} V @ ${e.target} nm`} value={fmt(er.target?.eqe_low, 2)} unit="%" /><Metric label={`EQE · ${e.high} V @ ${e.target} nm`} value={fmt(er.target?.eqe_high, 2)} unit="%" /><Metric label={`증폭비 @ ${e.target} nm`} value={fmt(er.target?.ratio, 2)} unit="×" accent /><Metric label="최대 유효 증폭비" value={fmt(er.peak?.ratio, 2)} unit="×" /></div>
          <div className="s-graph-grid"><Chart title="EQE Spectrum" subtitle={`${er.data.name} · ${er.data.quality}`} traces={[{ name: `${e.low} V`, color: palette.pink, points: er.rows.map(r => ({ x: r.wavelength_nm, y: r.eqe_low })) }, { name: `${e.high} V`, color: palette.blue, points: er.rows.map(r => ({ x: r.wavelength_nm, y: r.eqe_high })) }]} xDomain={[e.from, e.to]} yDomain={[eqeMin, eqeMax]} xLabel="Wavelength (nm)" yLabel="EQE (%)" marker={e.target} filename="eqe-spectrum" /><Chart title="Spectral Amplification" subtitle={`EQE(${e.high} V) / EQE(${e.low} V)`} traces={[{ name: '증폭비', color: palette.teal, points: er.rows.map(r => ({ x: r.wavelength_nm, y: r.ratio })) }]} xDomain={[e.from, e.to]} yDomain={[0, eqeRatioMax]} xLabel="Wavelength (nm)" yLabel="Ratio" marker={e.target} filename="spectral-amplification" /></div>
          <div className="s-results-bottom"><div className="s-result-panel"><h2>선택 파장</h2><ResultTable headers={['항목', '결과']} rows={[["평가 파장", `${e.target} nm`], ['기준 전압', `${e.low} V`], ['평가 전압', `${e.high} V`], ['최대 비율 파장', er.peak ? `${er.peak.wavelength_nm} nm` : '—'], ['제외 / 전체', `${er.excluded} / ${er.count}`]]} /></div><div className="s-result-panel"><h2>스펙트럼 값</h2><ResultTable headers={['λ (nm)', 'EQE ref (%)', 'EQE (%)', 'Ratio']} rows={sampleRows(er.rows.length).map(i => { const r = er.rows[i]; return [r.wavelength_nm, fmt(r.eqe_low, 2), fmt(r.eqe_high, 2), fmt(r.ratio, 2)] })} /></div></div>
          {!er.target && <p className="s-result-message">평가 파장에 일치하는 데이터 없음</p>}{er.target && er.target.ratio === null && <p className="s-result-message">평가 파장의 비율 제외: 기준 EQE 하한 또는 결측값 확인</p>}
        </>}
        {active === 2 && <>
          <div className="s-metrics"><Metric label="전자 이온화 계수 α" value={fmt(ir.alpha, 2)} unit="cm⁻¹" accent /><Metric label="정공 이온화 계수 β" value={fmt(ir.beta, 2)} unit="cm⁻¹" /><Metric label="k = β / α" value={fmt(ir.k, 4)} /><Metric label="전기장 E" value={fmt(ir.field, 1)} unit="kV/cm" /></div>
          <Chart title="Pair Multiplication vs. Generation Position" subtitle="m(x) = Mₑ exp[−(α−β)x]" traces={[{ name: 'm(x)', color: palette.blue, points: ir.series }]} xDomain={[0, iv.width]} yDomain={[0, Math.max(iv.me, iv.mh) * 1.1]} xLabel="Generation position x (nm)" yLabel="Multiplication" filename="pair-multiplication" />
          <div className="s-results-bottom"><div className="s-result-panel"><h2>역산 결과</h2><ResultTable headers={['α (cm⁻¹)', 'β (cm⁻¹)', 'k']} rows={[[fmt(ir.alpha), fmt(ir.beta), fmt(ir.k, 5)]]} /><div className="s-mini-equation">k = (Mₕ − 1) / (Mₑ − 1)</div></div><div className="s-result-panel"><h2>정방향 검산</h2><ResultTable headers={['항목', '입력', '재계산']} rows={[["Mₑ", fmt(iv.me, 4), fmt(ir.check.electron, 4)], ["Mₕ", fmt(iv.mh, 4), fmt(ir.check.hole, 4)], ['최대 절대 오차', '—', fmt(ir.residual, 8)]]} /></div></div>
        </>}
        {active === 3 && <>
          <div className="s-metrics"><Metric label="T · 트랩 결합" value={fmt(qr.trap, 4)} /><Metric label="T · 트랩 비활성화" value={fmt(qr.passivated, 4)} accent /><Metric label="T 비율" value={fmt(qr.ratio, 3)} unit="×" /><Metric label="평가 에너지" value={fmt(q.probe, 3)} unit="eV" /></div>
          <div className="s-transport-strip"><span>QD</span><i>t</i><span>Bridge</span><i>t</i><span>QD</span><em>Side trap: ε = −0.10 eV, u = {q.u} eV</em></div>
          <Chart title="Transmission Spectrum" subtitle="3-site + side trap · T(E) = ΓLΓR |G₁₃ʳ|²" traces={[{ name: '트랩 결합', color: palette.pink, points: qr.series.map(r => ({ x: r.e, y: r.trap })) }, { name: '트랩 비활성화', color: palette.teal, points: qr.series.map(r => ({ x: r.e, y: r.passivated })) }]} xDomain={[q.emin, q.emax]} yDomain={[0, 1.05]} xLabel="Electron energy (eV)" yLabel="Transmission" marker={q.probe} filename="transmission-spectrum" />
          <div className="s-result-panel"><h2>에너지 스윕</h2><ResultTable headers={['E (eV)', 'T · trap', 'T · passivated']} rows={sampleRows(qr.series.length).map(i => { const r = qr.series[i]; return [fmt(r.e, 3), fmt(r.trap, 5), fmt(r.passivated, 5)] })} /></div>
        </>}
      </section>
    </div>
    <footer className="s-statusbar"><div><i className={current.dirty ? 'amber' : ''} />{current.error ? '입력 오류' : current.dirty ? '입력 변경됨' : 'Ready'}<span className="s-status-divider" />{['국소 이온화 / 단일 수명', '파장별 EQE 비율', 'McIntyre 역산', 'Tight-binding / Green 함수'][active]}</div><div>{current.time !== null ? `${current.time.toFixed(2)} ms` : '—'}<span className="s-status-divider" />{[gr.series.length, er.rows.length, ir.series.length, qr.series.length][active]} points<span className="s-status-divider" />Offline</div></footer>
  </div>
}
