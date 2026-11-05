import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { Atom, ArrowDown, ArrowRight, BookOpen, ChartNoAxesCombined, Check, ChevronRight, Download, Expand, FileUp, Layers, Microscope, RotateCcw, ShieldCheck, SlidersHorizontal, X, Zap } from 'lucide-react'
import Chart from './components/Chart'
import { download } from './lib/download'
import type { Trace } from './components/Chart'
import { bandRatio, bandSensitivity, calibrateA, chynoweth, gainAt, lifetimeForGain, parseSpectraCsv, spectrumRatio, transmission } from './lib/physics'
import type { SpectrumRow } from './lib/physics'
import digitized from './data/digitized-spectra.json'
import comparison from './data/comparison-spectra.json'
import passivationImage from './assets/sources/passivation.png'
import deviceImage from './assets/sources/device-evidence.png'
import legacyImage from './assets/sources/legacy-result.png'
import fpaImage from './assets/sources/fpa-eqe.png'
import olaImage from './assets/sources/ola-page53.png'

const tabs = [
  { name: '연구 개요', icon: Layers, english: 'RESEARCH OVERVIEW' },
  { name: '증배 기작', icon: Zap, english: 'MULTIPLICATION MECHANISMS' },
  { name: '파장별 증폭', icon: ChartNoAxesCombined, english: 'SPECTRAL AMPLIFICATION' },
  { name: '표면 패시베이션', icon: Atom, english: 'SURFACE & TRANSPORT' },
  { name: '검증 · 출처', icon: ShieldCheck, english: 'VALIDATION & PROVENANCE' },
]
const colors = { blue: '#4269de', teal: '#0c9b94', amber: '#e6a23a', purple: '#8c62cc', pink: '#d7648a' }
const fmt = (n: number | null, digits = 2) => n === null || !Number.isFinite(n) ? '—' : n.toFixed(digits)
const sci = (n: number) => Number.isFinite(n) ? n.toExponential(2) : '—'
const initialA = calibrateA(800, 5e7, .1)
const clean = (n: number) => Number.isFinite(n) && n > 0 ? n : null
const datasets = [
  { name: 'FPA-S · 새 그래프', source: 'FPA-S.png · 시료 ID 미상', rows: comparison.fpa.rows, image: fpaImage, uncertainty: comparison.fpa.uncertainty_pp },
  { name: 'OLA · PDF 53쪽', source: 'PbS QD data(1 year).pdf · 53쪽 좌하단 · 시료 5-1 · UV 없음', rows: comparison.ola.rows, image: olaImage, uncertainty: comparison.ola.uncertainty_pp },
  { name: 'FPA-S · 시료 3', source: '자료.png · FPA-S 상단 · 시료 3', rows: digitized.rows, image: passivationImage, uncertainty: 2.23 },
]
function Badge({ children, type = 'model' }: { children: ReactNode; type?: string }) { return <span className={`badge ${type}`}>{children}</span> }
function Stat({ label, value, unit, note }: { label: string; value: string; unit?: string; note: string }) { return <div className="stat"><span>{label}</span><div>{value}<small>{unit}</small></div><p>{note}</p></div> }
function Note({ children }: { children: ReactNode }) { return <div className="note"><BookOpen size={17} /><div>{children}</div></div> }
function Slider({ label, value, min, max, step, onChange, display }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; display: string }) { return <label className="slider"><span>{label}<b>{display}</b></span><input type="range" aria-label={label} value={value} min={min} max={max} step={step} onChange={e => onChange(Number(e.target.value))} /><span className="range-ends"><small>{min}</small><small>{max}</small></span></label> }

export default function Workbench() {
  const [tab, setTab] = useState(0)
  const [modal, setModal] = useState<{ image: string; title: string } | null>(null)
  const [width, setWidth] = useState(800)
  const [k, setK] = useState(.1)
  const [b, setB] = useState(5)
  const [a, setA] = useState(initialA)
  const [logMu, setLogMu] = useState(-3)
  const [slope, setSlope] = useState(Math.log(20) / (1 - Math.sqrt(.5)))
  const [floor, setFloor] = useState(5)
  const [rows, setRows] = useState<SpectrumRow[]>(datasets[0].rows)
  const [sourceIndex, setSourceIndex] = useState(0)
  const [dataName, setDataName] = useState(datasets[0].source)
  const [uploaded, setUploaded] = useState(false)
  const [csvError, setCsvError] = useState('')
  const [coupling, setCoupling] = useState(.12)
  const [trap, setTrap] = useState(.12)
  const [bridge, setBridge] = useState(.15)
  const [toast, setToast] = useState('')
  const inputFile = useRef<HTMLInputElement>(null)
  function chooseDataset(index: number) {
    setToast(''); setRows(datasets[index].rows); setSourceIndex(index); setDataName(datasets[index].source); setUploaded(false); setCsvError('')
  }

  useEffect(() => { const listener = (e: KeyboardEvent) => { if (e.key === 'Escape') setModal(null) }; window.addEventListener('keydown', listener); return () => window.removeEventListener('keydown', listener) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t) }, [toast])
  useEffect(() => { if (!modal) return; const previous = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = previous } }, [modal])

  const voltages = Array.from({ length: 221 }, (_, i) => i / 10)
  const refGain = gainAt(10, width, a, b * 1e7, k)
  const iiPoints = voltages.map(v => ({ x: v, y: clean(gainAt(v, width, a, b * 1e7, k) / refGain) }))
  const pmPoints = voltages.map(v => ({ x: v, y: v === 0 ? null : clean(v / 10 * Math.exp(slope * (Math.sqrt(v / 20) - Math.sqrt(.5)))) }))
  const ratio20 = gainAt(20, width, a, b * 1e7, k) / refGain
  const tau = lifetimeForGain(40, width, 10 ** logMu, 20)
  const bandwidth = 1 / (2 * Math.PI * tau)
  const requiredMu = 40 * (width * 1e-7) ** 2 / (20 * (1 / (2 * Math.PI * 2.33e5)))
  const band900 = bandRatio(rows, 850, 950, floor)
  const band1100 = bandRatio(rows, 1050, 1150, floor)
  const band1550 = bandRatio(rows, 1500, 1620, floor)
  const sensitivity900 = bandSensitivity(rows, 850, 950, floor, datasets[sourceIndex].uncertainty)
  const sensitivity1550 = bandSensitivity(rows, 1500, 1620, floor, datasets[sourceIndex].uncertainty)
  const finiteEqe = rows.flatMap(r => [r.eqe_low, r.eqe_high]).filter((n): n is number => n !== null && Number.isFinite(n))
  const yMax = Math.max(20, Math.ceil(Math.max(...finiteEqe, 0) / 20) * 20)
  const ratioMax = Math.max(8, Math.ceil(Math.max(...rows.map(r => spectrumRatio(r, floor) ?? 0), 0) / 2) * 2)
  const spectraDomain: [number, number] = [Math.min(...rows.map(r => r.wavelength_nm)), Math.max(...rows.map(r => r.wavelength_nm))]
  const energies = Array.from({ length: 401 }, (_, i) => -.4 + i * .002)
  const quantumTraces: Trace[] = [
    { name: '결합된 표면 트랩', color: colors.pink, points: energies.map(e => ({ x: e, y: transmission(e, coupling, trap, bridge) })) },
    { name: '트랩 결합 제거 (조건부)', color: colors.teal, points: energies.map(e => ({ x: e, y: transmission(e, coupling, 0, bridge) })) },
  ]

  function exportReport() {
    const text = `# PbS QD / FPA-S 연구 분석 요약\n\n작성일: ${new Date().toISOString()}\n\n## 실험 관측 (의뢰인 전달)\n활성층 800 nm; PbS QD:N2200:P3HT=1:2:2 질량비; SnO2 50 nm, MoO3 30 nm.\n동일 시료·광세기에서 EQE(-20V)/EQE(-10V)=40 (원자료 미제공).\n600 nm 이상에서 효과 관찰; OLA는 고전압 안정성 한계 (조건별 통계 미제공).\n암전류 활성화에너지 부호반전: |V|>10 V.\n\n## 조건부 계산\nW=${width} nm, E=|V|/W (활성층 전압강하 전체 가정), 순수 전자 주입·균일 전계.\nA_alpha=${a} m^-1, B_alpha=${b * 1e7} V/m, beta=k*alpha, k=${k} (모두 시나리오 입력, 추출된 물성 아님).\nM_e(20)/M_e(10)=${Number.isFinite(ratio20) ? ratio20 : '유효한 정상상태 없음'}\nPM 비교는 R=(V/10)*exp[C*(sqrt(V/20)-sqrt(0.5))], C=${slope}; 현상론적 곡선이며 트랩·주입 소자 방정식 피팅 아님.\n단일 수명 광전도 점검: 절대 G=40 가정, mu=${10 ** logMu} cm2/Vs, tau=${tau} s, f_c=${bandwidth} Hz.\n\n## 파장별 증폭비\n출처=${dataName}; ${uploaded ? '사용자 CSV, 측정 출처 별도 확인 필요' : '색상 곡선의 이미지 추출값, 원측정값 아님'}\n분모 제외 기준=${floor} EQE percentage points.\n850–950 nm 중앙값=${band900}; 1050–1150 nm=${band1100}; 1500–1620 nm=${band1550}\n${uploaded ? '사용자 CSV의 측정 불확도는 별도로 제공되지 않음.' : '이미지 추출 픽셀 오차 추정 ±' + datasets[sourceIndex].uncertainty + ' EQE percentage points (실험 불확도 아님).'}\n40배 보고 시료와 각 이미지 시료의 동일성은 확인되지 않음. 시료·UV·광세기 조건을 동일시하지 않음.\n\n## 양자 모형\n3-site tight binding + side trap: t=${coupling} eV, epsilon_bridge=${bridge} eV, u=${trap} eV; epsilon_trap=-0.10 eV, Gamma=0.08 eV, eta_trap=0.01 eV.\nFPA-S 원자구조 기반 계산, DFT, exciton 스펙트럼 또는 어발란체 증명이 아님.\n\n## 결론의 범위\n현재 데이터로 PM 배제 또는 충격이온화 기원 확정 불가. 두께·광세기·온도·시간응답 원자료를 공유 물성 범위로 비교해야 함. FPA-S 표면 패시베이션은 검증할 가설.\n`
    download('research-analysis.md', text, 'text/markdown;charset=utf-8')
  }
  async function uploadCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (file.size > 3_000_000) throw new Error('CSV는 3 MB 이하로 선택해 주세요.')
      const data = parseSpectraCsv(await file.text())
      setRows(data); setDataName(file.name); setUploaded(true); setCsvError(''); setToast('CSV를 불러왔습니다. 저전압 −10 V / 고전압 −20 V, EQE % 기준입니다.')
    } catch (error) { setCsvError(error instanceof Error ? error.message : '파일을 읽을 수 없습니다.') }
    event.target.value = ''
  }
  const exportSpectra = () => download('spectral-amplification.csv', '\uFEFF# source: ' + dataName + '\n# kind: ' + (uploaded ? 'user_csv' : 'digitized_image') + '\n# low=-10V high=-20V EQE_unit=percent; denominator_floor=' + floor + '\nwavelength_nm,eqe_low,eqe_high,ratio\n' + rows.map(r => [r.wavelength_nm, r.eqe_low ?? '', r.eqe_high ?? '', spectrumRatio(r, floor) ?? ''].join(',')).join('\n'))

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setTab(0) }}><span className="brand-symbol"><Atom size={25} /></span><span>QUANTUM<span>RESEARCH STUDIO</span></span></a>
      <div className="project-tag"><span className="status-dot" /> PbS · FPA-S<span>SWIR PHOTODETECTOR</span></div>
      <p className="nav-caption">ANALYSIS WORKSPACE</p>
      <nav aria-label="분석 메뉴">{tabs.map((t, i) => <button key={t.name} className={tab === i ? 'selected' : ''} onClick={() => setTab(i)}><t.icon size={18} /><span>{t.name}</span>{tab === i && <ChevronRight size={14} />}</button>)}</nav>
      <div className="sidebar-bottom"><Badge type="observed">실험 × 모델</Badge><p>가설을 시각화하고,<br />증거의 범위를 확인합니다.</p><div className="local-label"><span className="status-dot" /> OFFLINE · NO SERVER</div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div>연구 워크스페이스 <ChevronRight size={13} /><strong>{tabs[tab].name}</strong></div><div className="top-actions"><button onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => setToast('전체 화면은 F11로 전환할 수 있습니다.'))} aria-label="전체 화면 전환"><Expand size={16} /><span>발표 모드</span></button><button onClick={exportReport}><Download size={16} /><span>분석 요약</span></button></div></header>
      <main>
        <div className="page-title"><div><p className="eyebrow">{tabs[tab].english}</p><h1>{['전도성 가교, 증폭의 기원을 탐색하다.', '높은 gain은 어디에서 오는가.', '1550 nm에서 달라지는 증폭비.', '표면에서 시작되는 전하 전달.', '결론을 지탱하는 근거.'][tab]}</h1><p className="page-description">{['PbS 양자점 · FPA-S 가교 · 유기–무기 혼합 활성층', '충격이온화와 트랩 매개 PM의 설명 가능성을 비교합니다.', '저전압 대비 증폭비로 스펙트럼의 변화를 분리합니다.', 'Pb 관련 표면 트랩의 비활성화 가설을 양자 모형으로 검토합니다.', '실험 관측, 이미지 추출, 조건부 계산을 구별합니다.'][tab]}</p></div><span className="edition">RESEARCH EDITION <b>2026.11 · v0.2</b></span></div>
        <div className="scope-bar"><span className="scope-line" /><span>예비 분석</span><p>계산 곡선은 명시된 가정의 결과입니다. 충격이온화 기원과 FPA-S의 선택적 증폭 효과는 아직 확정하지 않았습니다.</p></div>

        {tab === 0 && <>
          <div className="stats-grid"><Stat label="ACTIVE LAYER" value="800" unit="nm" note="의뢰인 지정 · 혼합 활성층" /><Stat label="REPORTED EQE RATIO" value="40" unit="×" note="−20 V / −10 V · 1550 nm" /><Stat label="NEAR-BAND-EDGE" value="1550" unit="nm" note="1st peak 상대 증폭 분석" /><Stat label="NOMINAL FIELD · −20 V" value="250" unit="kV/cm" note="전압 전부가 800 nm에 걸릴 때" /></div>
          <div className="overview-grid">
            <section className="device-card"><div className="card-header"><div><span className="eyebrow">DEVICE ARCHITECTURE</span><h2>전도성 가교 캡슐화 활성층</h2></div><Badge type="observed">전달받은 구조</Badge></div><div className="device-layout"><div className="stack">{[{ n: 'Ag', d: '상부 전극', c: 'silver' }, { n: 'MoO₃', d: '30 nm', c: 'oxide' }, { n: 'PbS QD : N2200 : P3HT', d: '800 nm · 1 : 2 : 2 (질량비)', c: 'bhj' }, { n: 'SnO₂', d: '50 nm', c: 'sno' }, { n: 'ITO', d: '하부 전극', c: 'ito' }].map(l => <div key={l.n} className={`layer ${l.c}`}><strong>{l.n}</strong><span>{l.d}</span>{l.c === 'bhj' && <div className="dots">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>}</div>)}</div><div className="device-label"><span className="light-arrow">1550 nm<ArrowDown size={23} /></span><p>FPA-S 매개<br />고분자 가교</p><Badge>수송 경로 검토</Badge></div></div><p className="caption">층 구조 도식 · 비례 축척 아님 · 실제 전계 분포는 아직 계산하지 않음</p></section>
            <section className="research-card"><span className="eyebrow">TWO RESEARCH QUESTIONS</span><h2>관측에서 기작으로</h2><button className="research-question" onClick={() => setTab(1)}><span>01</span><div><h3>충격이온화에 의한 증배인가?</h3><p>40배 증폭 · 두께 의존성 · 응답속도</p></div><ArrowRight size={18} /></button><button className="research-question" onClick={() => setTab(2)}><span>02</span><div><h3>왜 1st peak에서 더 커지는가?</h3><p>파장별 증폭비 · 표면 트랩 · 전하 전달</p></div><ArrowRight size={18} /></button><div className="observation"><Badge type="observed">관측</Badge><p>600 nm 이상에서 효과 관찰. OLA 소자는 고전압 구동 안정성에 한계가 있다고 전달받았습니다.</p></div></section>
          </div>
          <section className="pathway"><span className="eyebrow">WORKING HYPOTHESIS</span><div>{['FPA-S 표면 결합', '표면 손실 완화', '전하 수송 · 수집', '고전계 증배'].map((s, i) => <div key={s}><span>0{i + 1}</span><strong>{s}</strong>{i < 3 && <ArrowRight size={18} />}</div>)}</div><p>패시베이션이 가능하게 한 안정적 고전압 구동과 실제 증배 원인은 각각 검증해야 합니다.</p></section>
        </>}

        {tab === 1 && <>
          <div className="stats-grid"><Stat label="M(20 V) / M(10 V)" value={fmt(ratio20, 1)} unit="×" note="현재 조건부 McIntyre 시나리오" /><Stat label="FIELD AT −20 V" value={fmt(20 / (width * 1e-9) / 1e5, 1)} unit="kV/cm" note="균일 전계 · 활성층 전체 전압 가정" /><Stat label="REFERENCE MULTIPLICATION" value={fmt(refGain)} unit="×" note="계산상 M(−10 V), 실험 추출값 아님" /><Stat label="ELECTRON / HOLE RATIO" value={fmt(k)} note="k = β/α · 사용자가 정하는 가정" /></div>
          <div className="analysis-grid"><section className="controls"><div className="card-header"><h2><SlidersHorizontal size={17} /> 모델 조건</h2><Badge>조건부 계산</Badge></div><Slider label="활성층 · 증배 폭 W" value={width} min={400} max={1200} step={20} onChange={setWidth} display={`${width} nm`} /><Slider label="이온화 비율 k" value={k} min={0} max={.8} step={.01} onChange={setK} display={fmt(k)} /><Slider label="Chynoweth Bα" value={b} min={1} max={12} step={.1} onChange={setB} display={`${fmt(b, 1)} × 10⁷ V/m`} /><label className="number-field">Aα (m⁻¹)<input aria-label="A alpha" type="number" min="1" max="1000000000000" value={Math.round(a)} onChange={e => { const n = Number(e.target.value); if (n > 0 && n <= 1e12) setA(n) }} /></label><button className="primary" onClick={() => { setA(calibrateA(width, b * 1e7, k)); setToast('20 V / 10 V 비율 40에 맞춰 A만 조정했습니다. 실험 피팅 또는 기작 검증이 아닙니다.') }}>40배에 조건부 정규화</button><p className="microcopy">k·B를 먼저 가정하고 A 한 개를 조정합니다. 40배 재현 자체는 증거가 아닙니다.</p><button className="text-button" onClick={() => { setWidth(800); setK(.1); setB(5); setA(initialA); setSlope(Math.log(20) / (1 - Math.sqrt(.5))); setLogMu(-3) }}><RotateCcw size={14} /> 조건 초기화</button></section>
          <div className="chart-column"><Chart title="같은 관측값, 서로 다른 설명" subtitle="−10 V를 기준으로 정규화 · 실험 피팅 아님" traces={[{ name: '충격이온화 · 국소 균일 전계', color: colors.blue, points: iiPoints }, { name: 'PM형 전압 곡률 · 현상론적 예시', color: colors.amber, points: pmPoints, dashed: true }]} xLabel="역바이어스 크기 |V| (V)" yLabel="정규화 증폭비" xDomain={[0, 22]} yDomain={[.05, 100]} logY marker={20} filename="gain-scenarios" /><div className="equation-row"><span>Mₑ = 1 / [1 − α ∫₀ᵂ exp(−(α−β)x)dx]</span><span>α = Aα exp(−Bα/E), β = kα</span></div><Note>두 곡선은 40배와 양립하는 예시입니다. PM 곡선은 트랩·전극 주입을 푼 소자 모델이 아닙니다. 원자료와 물성 제한 없이 두 기원의 우열을 판정할 수 없습니다.</Note></div></div>
          <div className="two-columns"><section className="panel"><div className="card-header"><h2>트랩 이득의 시간 척도 점검</h2><Badge>단일 수명 근사</Badge></div><Slider label="이동도 log₁₀ μ (cm²/Vs)" value={logMu} min={-5} max={0} step={.1} onChange={setLogMu} display={`${sci(10 ** logMu)} cm²/Vs`} /><div className="inline-stats"><div><span>필요 유효 수명 τ</span><strong>{fmt(tau * 1e6, 2)} <small>μs</small></strong></div><div><span>단일 극점 대역폭 f꜀</span><strong>{fmt(bandwidth / 1000, 2)} <small>kHz</small></strong></div></div><p>절대 광전도 이득 G=40을 가정한 점검: τ=G·W²/(μV), f꜀=1/(2πτ). 실제 EQE 비율 40을 절대 이득과 동일시한 조건부 계산입니다.</p><p>보고 대역폭 233 kHz와 이 단순 모형이 양립하려면 μ ≳ <b>{fmt(requiredMu, 4)} cm²/Vs</b>. 실제 이동도·측정 조건 확인 전 PM을 배제하지 않습니다.</p></section><section className="panel"><div className="card-header"><h2>현재 판별에 필요한 근거</h2><Badge type="pending">원자료 필요</Badge></div><ul className="evidence-list"><li><Check size={15} /><span>두께별 onset과 gain을 같은 물성으로 설명</span></li><li><Check size={15} /><span>광세기별 gain과 ON/OFF 시간응답 비교</span></li><li><Check size={15} /><span>암전류와 광전류의 온도 의존성을 분리</span></li><li><Check size={15} /><span>전극 주입 장벽과 트랩의 독립적 범위 제한</span></li></ul><p>현재 보고된 활성화 에너지 부호 반전은 암전류에서 관찰된 것입니다. 이것만으로 광전류 증배의 원인을 확정하지 않습니다.</p><button className="text-button" onClick={() => setModal({ image: deviceImage, title: '의뢰인 PDF 8쪽 · EQE 및 온도 의존성 자료' })}><BookOpen size={14} /> 전달받은 근거 보기</button></section></div>
          <Chart title="이온화 계수의 전기장 의존성" subtitle="같은 A, B, k로 계산 · m 기준의 일관된 단위" traces={[{ name: 'α(E)', color: colors.blue, points: voltages.slice(1).map(v => ({ x: v / (width * 1e-9) / 1e5, y: chynoweth(v / (width * 1e-9), a, b * 1e7) / 100 })) }, { name: 'β(E)', color: colors.teal, points: voltages.slice(1).map(v => ({ x: v / (width * 1e-9) / 1e5, y: k * chynoweth(v / (width * 1e-9), a, b * 1e7) / 100 })) }]} xDomain={[0, 22 / (width * 1e-9) / 1e5]} yDomain={[0, Math.max(1, chynoweth(22 / (width * 1e-9), a, b * 1e7) / 100 * 1.1)]} xLabel="전기장 (kV/cm)" yLabel="이온화 계수 (cm⁻¹)" filename="ionization-coefficients" />
        </>}

        {tab === 2 && <>
          <div className="dataset-picker" role="group" aria-label="스펙트럼 자료 선택">{datasets.map((dataset, index) => <button key={dataset.name} className={!uploaded && sourceIndex === index ? 'active' : ''} onClick={() => chooseDataset(index)}><Layers size={15} /><span>{dataset.name}</span></button>)}</div>
          <div className="data-toolbar"><div><Badge type={uploaded ? 'observed' : 'digitized'}>{uploaded ? '사용자 CSV' : '이미지 추출'}</Badge><span>{dataName}</span></div><div><button onClick={() => inputFile.current?.click()}><FileUp size={15} /> EQE CSV 불러오기</button><button onClick={exportSpectra}><Download size={15} /> 분석 CSV</button></div><input ref={inputFile} type="file" accept=".csv,text/csv" hidden onChange={e => void uploadCsv(e)} /></div>
          {csvError && <p className="error" role="alert">{csvError}</p>}
          <div className="stats-grid"><Stat label="850–950 nm" value={fmt(band900)} unit="×" note="해당 파장 구간 증폭비 중앙값" /><Stat label="1050–1150 nm" value={fmt(band1100)} unit="×" note="해당 파장 구간 증폭비 중앙값" /><Stat label="1500–1620 nm" value={fmt(band1550)} unit="×" note="1st peak 부근 증폭비 중앙값" /><Stat label="RELATIVE SELECTIVITY" value={band1550 !== null && band900 !== null && band900 > 0 ? fmt(band1550 / band900) : '—'} unit="×" note="1st peak 구간 / 850–950 nm" /></div>
          {!uploaded && <Note>픽셀 오차를 ±{datasets[sourceIndex].uncertainty} %p로 바꿨을 때 구간 중앙값 비율의 민감도: 850–950 nm {fmt(sensitivity900.low, 1)}–{fmt(sensitivity900.high, 1)}배, 1500–1620 nm {fmt(sensitivity1550.low, 1)}–{fmt(sensitivity1550.high, 1)}배. 이는 통계적 신뢰구간이 아닙니다. 작은 영상에서의 차이만으로 선택적 강화의 유의성을 확정하지 않습니다.</Note>}
          <div className="two-columns equal"><Chart title="전압별 EQE 스펙트럼" subtitle={uploaded ? 'CSV 입력 · 저전압 −10 V / 고전압 −20 V' : '선택한 자료 안의 −10/−15/−20 V 곡선 추출'} traces={[{ name: '−10 V', color: colors.pink, points: rows.map(r => ({ x: r.wavelength_nm, y: r.eqe_low })) }, ...(rows.some(r => r.eqe_mid != null) ? [{ name: '−15 V', color: colors.amber, points: rows.map(r => ({ x: r.wavelength_nm, y: r.eqe_mid ?? null })) }] : []), { name: '−20 V', color: colors.blue, points: rows.map(r => ({ x: r.wavelength_nm, y: r.eqe_high })) }]} xDomain={spectraDomain} yDomain={[0, yMax]} xLabel="파장 (nm)" yLabel="EQE (%)" marker={1550} filename="eqe-spectra" /><Chart title="저전압 대비 증폭비 R(λ)" subtitle="R(λ) = EQE(−20 V, λ) / EQE(−10 V, λ)" traces={[{ name: '파장별 증폭비', color: colors.teal, points: rows.map(r => ({ x: r.wavelength_nm, y: spectrumRatio(r, floor) })) }]} xDomain={spectraDomain} yDomain={[0, ratioMax]} xLabel="파장 (nm)" yLabel="증폭비 R(λ)" marker={1550} filename="spectral-ratio" /></div>
          <div className="two-columns"><section className="panel"><h2>작은 분모에 의한 과대 비율 방지</h2><Slider label="저전압 EQE 제외 기준" value={floor} min={0} max={20} step={.5} onChange={setFloor} display={`≤ ${fmt(floor, 1)} % 제외`} /><p>음수 또는 작은 저전압 EQE는 비율 해석에서 제외합니다. 현재 자료의 픽셀 위치 오차 추정은 약 ±{datasets[sourceIndex].uncertainty} %p입니다. 이 값은 실험 오차나 신뢰구간이 아닙니다.</p><button className="text-button" onClick={() => chooseDataset(0)}><RotateCcw size={14} /> 기본 FPA-S 데이터로 복원</button></section><section className="panel"><h2>데이터를 바꿔서 분석하기</h2><p>동일 시료·동일 광세기의 −10 V, −20 V 데이터를 사용하세요. EQE 단위는 %입니다. 값이 없는 셀은 비워둘 수 있습니다.</p><code className="code-block">wavelength_nm,eqe_low,eqe_high</code><button className="text-button" onClick={() => download('eqe-template.csv', 'wavelength_nm,eqe_low,eqe_high\n1500,,\n1550,,\n1600,,\n')}><Download size={14} /> 빈 CSV 양식 저장</button><p className="microcopy">CSV는 이 브라우저에서만 처리하며 서버로 전송하지 않습니다.</p></section></div>
          <Chart title="별도 자료의 파장별 증폭비 비교" subtitle="측정 조건이 일치하는 대조 실험으로 간주하지 않음 · 각 자료 내부에서 −20 V / −10 V" traces={[
            { name: 'FPA-S · 새 그래프', color: colors.blue, points: comparison.fpa.rows.map(r => ({ x: r.wavelength_nm, y: spectrumRatio(r, Math.max(floor, 11)) })) },
            { name: 'OLA · 시료 5-1 · UV 없음', color: colors.amber, points: comparison.ola.rows.map(r => ({ x: r.wavelength_nm, y: spectrumRatio(r, floor) })) },
          ]} xDomain={[850, 1750]} yDomain={[0, 12]} xLabel="파장 (nm)" yLabel="증폭비 R(λ)" marker={1550} filename="separate-source-comparison" />
          <Note>OLA 53쪽 좌하단은 시료 5-1의 −10 V와 −20 V를 비교할 수 있습니다. OLA에도 광응답 증가가 있으므로 ‘증폭이 전혀 없다’고 표시하지 않습니다. FPA-S 새 그림은 해상도가 낮아 ±10.71 %p의 픽셀 오차 추정이 있으며, 비교 곡선은 저전압 EQE ≤11%를 추가로 제외합니다. 조성 표기의 순서·두께·광세기·UV 조건이 서로 같다는 근거는 아직 없습니다.</Note>
          <Note>현재 이미지들에서 읽힌 비율과 별도로 보고된 ‘40배’를 동일하게 취급하지 않습니다. 이 분석은 파장 선택적 증폭의 관측을 수치화하며, 그 원인을 양자역학적으로 입증한 결과는 아닙니다.</Note>
          {!uploaded && <button className="source-preview" onClick={() => setModal({ image: datasets[sourceIndex].image, title: datasets[sourceIndex].source })}><img src={datasets[sourceIndex].image} alt="선택한 EQE 자료의 원본" /><div><Badge type="digitized">SOURCE IMAGE</Badge><h3>추출한 곡선을 원본과 비교</h3><p>{datasets[sourceIndex].source} · 다른 시료와 전압을 임의로 합치지 않았습니다.</p><span>원본 확대 <Expand size={14} /></span></div></button>}
        </>}

        {tab === 3 && <>
          <div className="hypothesis-banner"><Microscope size={26} /><div><Badge>검증할 가설</Badge><h2>표면 트랩에 의한 손실을 줄이면, band-edge 전하의 전달이 달라질 수 있다.</h2><p>의뢰인 제안: FPA-S의 S 기반 다점 결합 → Pb 관련 표면 결함 비활성화 → 1st peak 부근 손실 완화.</p></div></div>
          <div className="stats-grid"><Stat label="PHOTON ENERGY · 1550 nm" value="0.800" unit="eV" note="광자 에너지 · 이온화 문턱과 다름" /><Stat label="ENERGY SUPPLY · 6 nm" value="0.150" unit="eV" note="20 V / 800 nm · 무손실 이동 가정" /><Stat label="LOSSLESS PATH · 0.8 eV" value="32" unit="nm" note="0.8 eV 획득에 필요한 최소 경로 예시" /><Stat label="RELAXATION / SCATTERING" value="미확보" note="오비탈 중첩은 무산란 가속의 증거가 아님" /></div>
          <div className="analysis-grid"><section className="controls"><div className="card-header"><h2>양자 수송 모형</h2><Badge>가상 계</Badge></div><Slider label="QD–bridge 결합 t" value={coupling} min={.01} max={.3} step={.01} onChange={setCoupling} display={`${fmt(coupling)} eV`} /><Slider label="표면 트랩 결합 u" value={trap} min={0} max={.3} step={.01} onChange={setTrap} display={`${fmt(trap)} eV`} /><Slider label="bridge 준위 εb" value={bridge} min={-.2} max={.4} step={.01} onChange={setBridge} display={`${fmt(bridge)} eV`} /><p>Γ = 0.08 eV<br />εtrap = −0.10 eV<br />ηtrap = 0.01 eV</p><button className="text-button" onClick={() => { setCoupling(.12); setTrap(.12); setBridge(.15) }}><RotateCcw size={14} /> 모형 초기화</button><p className="microcopy">모든 수치는 예시입니다. 실제 FPA-S·PbS의 물성으로 추출하지 않았습니다.</p></section><div className="chart-column"><div className="quantum-diagram"><span>QD</span><i>t</i><span className="bridge-site">bridge</span><i>t</i><span>QD</span><div className="trap-site">side trap · u</div><p>H = Σ εᵢ |i⟩⟨i| + Σ tᵢⱼ (|i⟩⟨j| + h.c.)</p></div><Chart title="표면 트랩 결합에 따른 전자 투과율" subtitle="3-site tight binding + side trap · retarded Green 함수" traces={quantumTraces} xDomain={[-.4, .4]} yDomain={[0, 1.05]} xLabel="주입 전자 에너지 (eV, QD site 기준)" yLabel="투과율 T(E)" filename="conditional-quantum-transmission" /></div></div>
          <div className="two-columns equal"><section className="panel"><h2>이 모형으로 확인하는 것</h2><p>결합된 trap 준위는 공명·반공명과 추가 손실 경로를 만들어 전자 전달 스펙트럼을 바꿀 수 있습니다. trap 결합 제거 효과는 에너지와 결합 조건에 따라 달라집니다.</p><div className="equation-block">Gʳ(E) = [EI − H − ΣL − ΣR − Σtrap]⁻¹<br />T(E) = ΓLΓR |G₁₃ʳ(E)|²</div><p>트랩 broadening은 추가 저장소로의 손실을 나타냅니다. 트랩 매개 전극 주입과 광전도 이득은 포함하지 않습니다.</p></section><section className="panel"><h2>실제 FPA-S로 연결할 다음 계산</h2><ol className="numbered-list"><li>PbS 표면·FPA-S·고분자 결합 구조 확정</li><li>결함 유무·가교 전후 DOS / PDOS·준위 정렬 비교</li><li>결함 포획과 전하 전달·여기상태 계산 검토</li><li>광학 생성 위치와 소자 수송 모델에 연결</li></ol><p>1550 nm 광자 에너지 약 0.800 eV와 위 모형의 주입 전자 에너지는 서로 다른 양입니다. 두 축을 직접 대응시키지 않습니다.</p></section></div>
          <Note>이 계산은 풀린 양자 수송 예제이며 DFT·TDDFT 또는 실제 FPA-S의 1st exciton 계산이 아닙니다. ‘트랩에 의한 손실 감소’는 ‘트랩 매개 PM 배제’와 같은 주장이 아닙니다.</Note>
        </>}

        {tab === 4 && <>
          <section className="panel conclusion"><Badge type="pending">현재 결론</Badge><h2>선택적 증폭의 경향은 정량화할 수 있습니다.<br />증배의 기원은 추가 데이터와 모델 비교로 검증해야 합니다.</h2><p>40배 EQE 비율, 빠른 응답, 암전류 활성화 에너지 반전 각각은 검토할 근거입니다. 현재 계산은 이 관측만으로 트랩 매개 PM을 배제하지 않습니다.</p></section>
          <section className="panel"><div className="card-header"><h2>계산 검증과 기존 결과의 처리</h2><Badge type="observed">기본식 검사 통과</Badge></div><div className="audit-grid"><div><span className="audit-number">01</span><h3>증배식 재구현</h3><p>β=0에서 Mₑ=eᵅᵂ, α=β에서 M=1/(1−αW), α=β=0에서 M=1을 검증. 독립적인 적분식과 대조했습니다.</p></div><div><span className="audit-number">02</span><h3>단위 일관성</h3><p>내부는 m·V/m·m⁻¹. 표시할 때 kV/cm·cm⁻¹로 변환합니다. V/m와 V/cm 간 100배 차이는 단위 변환입니다.</p></div><div><span className="audit-number">03</span><h3>과거 k=0.3 보류</h3><p>기존 코드의 증배식은 기본 극한과 맞지 않습니다. 원본은 보존하고 검증된 대체 모듈을 만들었습니다. 과거 계수는 물성 입력에 사용하지 않습니다.</p></div></div><button className="text-button" onClick={() => setModal({ image: legacyImage, title: '의뢰인 PDF 12쪽 · 기존 계산 결과 (재사용 보류)' })}><BookOpen size={14} /> 과거 결과 원본 보기</button></section>
          <section className="panel"><h2>데이터와 해석의 출처</h2><div className="table-wrap"><table><thead><tr><th>자료</th><th>현재 사용하는 내용</th><th>상태</th></tr></thead><tbody><tr><td>의뢰인 답변</td><td>800 nm, EQE 비율 40, 두께 경향, OLA 안정성 한계</td><td><Badge type="observed">보고된 관측</Badge></td></tr><tr><td>QD 논문 시뮬레이션 입력.pdf</td><td>층 구조, 1550 nm 측정, 233 kHz 응답</td><td><Badge type="observed">슬라이드 자료</Badge></td></tr><tr><td>자료.png</td><td>FPA-S 시료 3의 −10/−15/−20 V 곡선</td><td><Badge type="digitized">이미지 추출</Badge></td></tr><tr><td>FPA-S.png / PbS QD data(1 year).pdf 53쪽</td><td>각 자료의 −10 V / −20 V, OLA 시료 5-1 UV 없음</td><td><Badge type="digitized">별도 자료 추출</Badge></td></tr><tr><td>McIntyre / Chynoweth</td><td>순수 주입·균일 전계의 조건부 증배</td><td><Badge>모델 계산</Badge></td></tr><tr><td>3-site 양자 수송 모형</td><td>trap 결합 유무의 투과율 차이</td><td><Badge>기작 예시</Badge></td></tr><tr><td>DFT · 자체 물성 · 실험 원자료</td><td>아직 제공·계산되지 않음</td><td><Badge type="pending">미확보</Badge></td></tr></tbody></table></div></section>
          <div className="two-columns equal"><section className="panel"><h2>현재 모형의 범위</h2><p>전체 Poisson–drift–diffusion, TMM, 트랩 포획·방출, 전극 주입과 에너지 이완을 결합한 소자 계산은 아직 구현하지 않았습니다. 이 앱의 시나리오 모형으로 대체했다고 주장하지 않습니다.</p><p>600 nm 관찰을 임계값으로 강제하는 스위치를 넣지 않았습니다. 같은 계수로 두께별 거동이 어떻게 변하는지 검토할 수 있습니다.</p></section><section className="panel"><h2>참고 문헌</h2><a className="reference" href="https://doi.org/10.1038/s41565-024-01831-x" target="_blank" rel="noreferrer">Kim et al. · Nature Nanotechnology (2025)<span>CQD avalanche · 제공된 파일은 SI</span></a><a className="reference" href="https://doi.org/10.1038/srep09181" target="_blank" rel="noreferrer">Li et al. · Scientific Reports (2015)<span>트랩 보조 주입에 의한 photomultiplication</span></a><a className="reference" href="https://doi.org/10.1038/s41467-021-24966-0" target="_blank" rel="noreferrer">Liu et al. · Nature Communications (2021)<span>이온화 계수와 주입 조건의 중요성</span></a><p className="microcopy">문헌 링크는 인터넷 연결 시 열립니다. 앱 자체는 오프라인에서 실행됩니다.</p></section></div>
        </>}
        <footer><span>QUANTUM RESEARCH STUDIO <i> / </i> PbS · FPA-S</span><span>관측 · 가정 · 계산의 구분을 유지합니다.</span></footer>
      </main>
    </div>
    {toast && <div className="toast" role="status">{toast}<button aria-label="알림 닫기" onClick={() => setToast('')}><X size={15} /></button></div>}
    {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><section className="source-modal" role="dialog" aria-modal="true" aria-label={modal.title} onClick={e => e.stopPropagation()}><div><h2>{modal.title}</h2><button autoFocus onClick={() => setModal(null)} aria-label="원본 닫기"><X size={20} /></button></div><img src={modal.image} alt={modal.title} /></section></div>}
  </div>
}
