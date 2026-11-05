import { chynoweth, gainAt, invertMultiplication, multiplication, spectrumRatio, transmission } from './physics.ts'
import type { SpectrumRow } from './physics.ts'

function positive(n: number, label: string) { if (!Number.isFinite(n) || n <= 0) throw new Error(`${label}: 양수를 입력하세요.`) }
export type GainInput = { model: 'ii' | 'pc'; width: number; vmin: number; vmax: number; reference: number; probe: number; a: number; b: number; k: number; mu: number; tau: number }
export const defaultGain: GainInput = { model: 'ii', width: 800, vmin: 1, vmax: 22, reference: 10, probe: 20, a: 2.2e7, b: 5e7, k: .1, mu: .001, tau: 10 }
export function runGain(p: GainInput) {
  positive(p.width, 'W'); positive(p.vmax, '종료 전압'); positive(p.reference, '기준 전압'); positive(p.probe, '평가 전압')
  if (!Number.isFinite(p.vmin) || p.vmin < 0 || p.vmin >= p.vmax || p.vmax > 1000 || p.probe > 1000 || p.reference > 1000) throw new Error('전압 범위를 확인하세요. 0 ≤ 시작 < 종료 ≤ 1000 V')
  if (p.model === 'ii') { positive(p.a, 'Aα'); positive(p.b, 'Bα'); if (!Number.isFinite(p.k) || p.k < 0 || p.k > 10) throw new Error('k 범위: 0–10') }
  else { positive(p.mu, '이동도'); positive(p.tau, '유효 수명') }
  const gain = (v: number) => p.model === 'ii' ? gainAt(v, p.width, p.a, p.b, p.k) : p.tau * 1e-6 * p.mu * v / (p.width * 1e-7) ** 2
  const reference = gain(p.reference)
  const probe = gain(p.probe)
  const alpha = p.model === 'ii' ? chynoweth(p.probe / (p.width * 1e-9), p.a, p.b) : NaN
  const series = Array.from({ length: 241 }, (_, i) => {
    const v = p.vmin + i / 240 * (p.vmax - p.vmin), g = gain(v)
    return { v, gain: Number.isFinite(g) ? g : null, ratio: Number.isFinite(g) && reference > 0 && Number.isFinite(reference) ? g / reference : null }
  })
  return { series, reference, probe, ratio: probe / reference, field: p.probe / (p.width * 1e-9) / 1e5, alpha: alpha / 100, beta: alpha * p.k / 100, bandwidth: 1 / (2 * Math.PI * p.tau * 1e-6), invalid: series.filter(r => r.gain === null).length }
}
export type InverseInput = { width: number; voltage: number; me: number; mh: number }
export const defaultInverse: InverseInput = { width: 800, voltage: 20, me: 10, mh: 2 }
export function runInverse(p: InverseInput) {
  positive(p.voltage, '전압')
  const { alpha, beta, k } = invertMultiplication(p.me, p.mh, p.width)
  const check = multiplication(alpha, beta, p.width * 1e-9)
  const series = Array.from({ length: 161 }, (_, i) => { const x = p.width * i / 160; return { x, y: check.electron * Math.exp(-(alpha - beta) * x * 1e-9) } })
  return { alpha: alpha / 100, beta: beta / 100, k, field: p.voltage / (p.width * 1e-9) / 1e5, check, series, residual: Math.max(Math.abs(check.electron - p.me), Math.abs(check.hole - p.mh)) }
}
export type QuantumInput = { t: number; u: number; eb: number; emin: number; emax: number; probe: number }
export const defaultQuantum: QuantumInput = { t: .12, u: .12, eb: .15, emin: -.4, emax: .4, probe: 0 }
export function runQuantum(p: QuantumInput) {
  positive(p.t, '결합 t')
  if (![p.u, p.eb, p.emin, p.emax, p.probe].every(Number.isFinite) || p.u < 0 || p.emin >= p.emax || p.emax - p.emin > 10) throw new Error('결합 u ≥ 0, 시작 에너지 < 종료 에너지, 범위 ≤ 10 eV')
  const series = Array.from({ length: 401 }, (_, i) => { const e = p.emin + i / 400 * (p.emax - p.emin); return { e, trap: transmission(e, p.t, p.u, p.eb), passivated: transmission(e, p.t, 0, p.eb) } })
  const trap = transmission(p.probe, p.t, p.u, p.eb), passivated = transmission(p.probe, p.t, 0, p.eb)
  return { series, trap, passivated, ratio: trap > 1e-15 ? passivated / trap : NaN, max: Math.max(...series.map(r => r.passivated)) }
}
export type EqeInput = { key: string; low: number; high: number; floor: number; target: number; from: number; to: number }
export const defaultEqe: EqeInput = { key: 'ola-measured', low: -10, high: -20, floor: 5, target: 1650, from: 800, to: 1800 }
export type EqeData = { key: string; name: string; quality: string; voltages: number[]; rows: { wavelength: number; values: (number | null)[] }[] }
export function runEqe(p: EqeInput, data: EqeData) {
  if (![p.floor, p.target, p.from, p.to].every(Number.isFinite) || p.floor < 0 || p.from >= p.to) throw new Error('제외 기준 ≥ 0, 시작 파장 < 종료 파장으로 입력하세요.')
  if (p.low === p.high) throw new Error('기준 전압과 평가 전압을 다르게 선택하세요.')
  const low = data.voltages.indexOf(p.low), high = data.voltages.indexOf(p.high)
  if (low < 0 || high < 0) throw new Error('선택한 전압 데이터가 없습니다.')
  const rows: SpectrumRow[] = data.rows.filter(r => r.wavelength >= p.from && r.wavelength <= p.to).map(r => ({ wavelength_nm: r.wavelength, eqe_low: r.values[low], eqe_high: r.values[high] }))
  if (rows.length < 2) throw new Error('선택 범위의 데이터가 부족합니다.')
  const valid = rows.map(r => ({ ...r, ratio: spectrumRatio(r, p.floor) }))
  const target = valid.find(r => Math.abs(r.wavelength_nm - p.target) < 1e-6) ?? null
  const ratios = valid.filter(r => r.ratio !== null)
  const peak = ratios.length ? ratios.reduce((a, b) => a.ratio! > b.ratio! ? a : b) : null
  return { rows: valid, target, peak, count: rows.length, excluded: valid.length - ratios.length, data, params: p }
}
