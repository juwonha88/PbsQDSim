import { useId, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { download } from '../lib/download'

export type Trace = { name: string; color: string; points: { x: number; y: number | null }[]; dashed?: boolean; scatter?: boolean }
const tick = (x: number) => Math.abs(x) >= 1e4 || (Math.abs(x) < .01 && x !== 0) ? x.toExponential(1) : Number(x.toFixed(2)).toString()

export default function Chart({ title, subtitle, traces, xLabel, yLabel, xDomain, yDomain, logY = false, marker, filename = 'chart' }: {
  title: string; subtitle?: string; traces: Trace[]; xLabel: string; yLabel: string;
  xDomain: [number, number]; yDomain: [number, number]; logY?: boolean; marker?: number; filename?: string
}) {
  const svg = useRef<SVGSVGElement>(null)
  const clipId = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const [hidden, setHidden] = useState<string[]>([])
  const W = 760, H = 330, left = 70, right = 22, top = 22, bottom = 52
  const tx = (x: number) => left + (x - xDomain[0]) / (xDomain[1] - xDomain[0]) * (W - left - right)
  const normalize = (y: number) => logY ? Math.log10(y) : y
  const ty = (y: number) => H - bottom - (normalize(y) - normalize(yDomain[0])) / (normalize(yDomain[1]) - normalize(yDomain[0])) * (H - top - bottom)
  const ticksY = Array.from({ length: 5 }, (_, i) => logY ? 10 ** (Math.log10(yDomain[0]) + i / 4 * (Math.log10(yDomain[1]) - Math.log10(yDomain[0]))) : yDomain[0] + i / 4 * (yDomain[1] - yDomain[0]))
  const ticksX = Array.from({ length: 6 }, (_, i) => xDomain[0] + i / 5 * (xDomain[1] - xDomain[0]))
  function saveSvg() {
    if (!svg.current) return
    const clone = svg.current.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('style', 'background:#fff;font-family:Arial,sans-serif;font-size:11px')
    clone.setAttribute('viewBox', `0 0 ${W} ${H + 80}`)
    clone.setAttribute('width', String(W))
    clone.setAttribute('height', String(H + 80))
    const addText = (text: string, y: number) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'text')
      node.setAttribute('x', String(left)); node.setAttribute('y', String(y)); node.setAttribute('fill', '#576577')
      node.textContent = text; clone.appendChild(node)
    }
    addText(title, H + 18)
    addText(subtitle ?? '', H + 36)
    addText(traces.filter(t => !hidden.includes(t.name)).map(t => `${t.name} (${t.color})`).join(' / '), H + 54)
    addText('Research Workbench · 실제 관측 / 조건부 모형의 범위는 분석 요약 참조', H + 72)
    download(filename + '.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml')
  }
  return <section className="chart-card">
    <div className="chart-heading"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" onClick={saveSvg} aria-label={`${title} SVG 저장`} title="SVG 저장"><Download size={16} /></button></div>
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${xLabel}, ${yLabel}`} onMouseLeave={() => setHover(null)} onMouseMove={e => { const b = e.currentTarget.getBoundingClientRect(); const px = (e.clientX - b.left) / b.width * W; setHover(Math.max(xDomain[0], Math.min(xDomain[1], xDomain[0] + (px - left) / (W - left - right) * (xDomain[1] - xDomain[0])))) }}>
      <title>{title}</title><desc>{subtitle}</desc>
      <defs><clipPath id={clipId}><rect x={left} y={top} width={W - left - right} height={H - top - bottom} /></clipPath></defs>
      <rect width={W} height={H} fill="white" />
      {ticksY.map(y => <g key={y}><line x1={left} x2={W - right} y1={ty(y)} y2={ty(y)} stroke="#e8edf0" /><text x={left - 12} y={ty(y) + 4} textAnchor="end" fill="#6d7a8a">{tick(y)}</text></g>)}
      {ticksX.map(x => <g key={x}><line x1={tx(x)} x2={tx(x)} y1={top} y2={H - bottom} stroke="#f0f3f6" /><text x={tx(x)} y={H - bottom + 23} textAnchor="middle" fill="#6d7a8a">{tick(x)}</text></g>)}
      <text x={(left + W - right) / 2} y={H - 7} textAnchor="middle" fill="#576577">{xLabel}</text>
      <text transform={`translate(18 ${(top + H - bottom) / 2}) rotate(-90)`} textAnchor="middle" fill="#576577">{yLabel}</text>
      <g clipPath={`url(#${clipId})`}>
        {marker !== undefined && <line x1={tx(marker)} x2={tx(marker)} y1={top} y2={H - bottom} stroke="#99a7b9" strokeDasharray="4 5" />}
        {traces.filter(t => !hidden.includes(t.name)).map(t => {
          let previous = false
          const d = t.points.map(p => { if (p.y === null || !Number.isFinite(p.y) || (logY && p.y <= 0)) { previous = false; return '' } const part = `${previous ? 'L' : 'M'}${tx(p.x).toFixed(2)},${ty(p.y).toFixed(2)}`; previous = true; return part }).join(' ')
          return t.scatter ? <g key={t.name}>{t.points.filter(p=>p.y!==null&&Number.isFinite(p.y)&&(!logY||p.y>0)).map((p,i)=><circle key={i} cx={tx(p.x)} cy={ty(p.y!)} r={1.7} fill={t.color} fillOpacity={.55}/>)}</g> : <path key={t.name} d={d} fill="none" stroke={t.color} strokeWidth={2.5} strokeDasharray={t.dashed ? '6 5' : undefined} strokeLinejoin="round" />
        })}
        {hover !== null && <line x1={tx(hover)} x2={tx(hover)} y1={top} y2={H - bottom} stroke="#bac5d1" />}
      </g>
    </svg>
    <div className="chart-legend">{traces.map(t => <button key={t.name} className={hidden.includes(t.name) ? 'legend-off' : ''} onClick={() => setHidden(h => h.includes(t.name) ? h.filter(n => n !== t.name) : [...h, t.name])}><i style={{ background: t.color }} />{t.name}</button>)}</div>
    <div className="chart-readout">{hover === null ? '그래프에 마우스를 올려 수치를 확인하세요 · 범례 클릭으로 곡선 표시 전환' : <>{tick(hover)} · {traces.filter(t => !hidden.includes(t.name)).map(t => { const p = t.points.filter(p => p.y !== null && Number.isFinite(p.y)).reduce<{ x: number; y: number | null } | null>((best, p) => !best || Math.abs(p.x - hover) < Math.abs(best.x - hover) ? p : best, null); return `${t.name}: ${p && Math.abs(p.x - hover) < (xDomain[1] - xDomain[0]) * .03 ? tick(p.y!) : '—'}` }).join(' / ')}</>}</div>
  </section>
}
