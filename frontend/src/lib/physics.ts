/** SI internally: length m, field V/m, ionization coefficients 1/m. */
export function multiplication(alpha: number, beta: number, widthM: number) {
  if (![alpha, beta, widthM].every(Number.isFinite) || alpha < 0 || beta < 0 || widthM <= 0) return { electron: NaN, hole: NaN }
  const d = alpha - beta
  let denominator: number
  if (Math.abs(d * widthM) < 1e-8) {
    // Integral form avoids the removable alpha=beta singularity.
    const integral = widthM * (1 - d * widthM / 2 + (d * widthM) ** 2 / 6)
    denominator = 1 - alpha * integral
  } else {
    denominator = 1 + alpha * Math.expm1(-d * widthM) / d
  }
  if (denominator <= 0 || !Number.isFinite(denominator)) return { electron: NaN, hole: NaN }
  const electron = 1 / denominator
  return { electron, hole: electron * Math.exp(-d * widthM) }
}

export function chynoweth(field: number, a: number, b: number) {
  return field > 0 ? a * Math.exp(-b / field) : 0
}

export function gainAt(voltage: number, widthNm: number, a: number, b: number, k: number) {
  const width = widthNm * 1e-9
  const alpha = chynoweth(Math.abs(voltage) / width, a, b)
  return multiplication(alpha, alpha * k, width).electron
}

/** Conditionally calibrate A to one ratio. This is not parameter extraction. */
export function calibrateA(widthNm: number, b: number, k: number, ratio = 40) {
  const width = widthNm * 1e-9
  const alphaBreakdown = k < 1e-10 ? 100 / width : -Math.log(k) / ((1 - k) * width)
  let low = 0
  let high = alphaBreakdown * Math.exp(b / (20 / width)) * (1 - 1e-8)
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2
    const r = gainAt(20, widthNm, mid, b, k) / gainAt(10, widthNm, mid, b, k)
    if (r > ratio || !Number.isFinite(r)) high = mid
    else low = mid
  }
  return (low + high) / 2
}

/** Single-time-constant photoconductive sanity check, not a full PM device model. */
export function lifetimeForGain(gain: number, widthNm: number, mobilityCm: number, voltage: number) {
  return gain * (widthNm * 1e-7) ** 2 / (mobilityCm * Math.abs(voltage))
}

/** Uniform-field pure-injection inversion. Not valid for arbitrary photocurrent ratios. */
export function invertMultiplication(electron: number, hole: number, widthNm: number) {
  if (![electron, hole, widthNm].every(Number.isFinite) || electron <= 1 || hole <= 1 || widthNm <= 0) throw new Error('Mₑ, Mₕ는 1보다 크고 W는 양수여야 합니다.')
  const k = (hole - 1) / (electron - 1)
  const width = widthNm * 1e-9
  const alpha = Math.abs(k - 1) < 1e-9 ? (1 - 1 / electron) / width : Math.log(electron / hole) / ((1 - k) * width)
  return { alpha, beta: alpha * k, k }
}

export type SpectrumRow = { wavelength_nm: number; eqe_low: number | null; eqe_mid?: number | null; eqe_high: number | null }
export function spectrumRatio(row: SpectrumRow, floor: number) {
  if (row.eqe_low === null || row.eqe_high === null || row.eqe_low <= floor || row.eqe_high < 0) return null
  return row.eqe_high / row.eqe_low
}
export function median(values: number[]) {
  if (!values.length) return null
  const a = [...values].sort((x, y) => x - y)
  return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
}
export function bandRatio(rows: SpectrumRow[], from: number, to: number, floor: number) {
  return median(rows.filter(r => r.wavelength_nm >= from && r.wavelength_nm <= to).map(r => spectrumRatio(r, floor)).filter((n): n is number => n !== null && Number.isFinite(n)))
}

/** Pixel-position sensitivity bounds. Not statistical confidence intervals. */
export function bandSensitivity(rows: SpectrumRow[], from: number, to: number, floor: number, uncertainty: number) {
  const valid = rows.filter(r => r.wavelength_nm >= from && r.wavelength_nm <= to && r.eqe_low !== null && r.eqe_high !== null && r.eqe_low > Math.max(floor, uncertainty))
  return {
    low: median(valid.map(r => Math.max(0, r.eqe_high! - uncertainty) / (r.eqe_low! + uncertainty))),
    high: median(valid.map(r => (r.eqe_high! + uncertainty) / (r.eqe_low! - uncertainty))),
  }
}

type Complex = { r: number; i: number }
const add = (a: Complex, b: Complex): Complex => ({ r: a.r + b.r, i: a.i + b.i })
const sub = (a: Complex, b: Complex): Complex => ({ r: a.r - b.r, i: a.i - b.i })
const mul = (a: Complex, b: Complex): Complex => ({ r: a.r * b.r - a.i * b.i, i: a.r * b.i + a.i * b.r })
const div = (a: Complex, b: Complex): Complex => { const d = b.r ** 2 + b.i ** 2; return { r: (a.r * b.r + a.i * b.i) / d, i: (a.i * b.r - a.r * b.i) / d } }

/** Three-site tight binding with a side trap; dimensionally eV. Illustrative only.
 * End reservoirs Gamma=.08 eV. Trap broadening eta=.01 eV models an extra sink.
 * No FPA-S Hamiltonian, exciton or impact-ionization calculation is implied.
 */
export function transmission(energy: number, coupling: number, trapCoupling: number, bridgeEnergy: number) {
  const gamma = 0.08
  const trap = div({ r: trapCoupling ** 2, i: 0 }, { r: energy + .10, i: .01 })
  const a = sub({ r: energy, i: gamma / 2 }, trap)
  const b = { r: energy - bridgeEnergy, i: 0 }
  const c = { r: energy, i: gamma / 2 }
  const t2 = { r: coupling ** 2, i: 0 }
  const det = sub(mul(mul(a, b), c), mul(t2, add(a, c)))
  const g13 = div(t2, det)
  return gamma ** 2 * (g13.r ** 2 + g13.i ** 2)
}

export function parseSpectraCsv(text: string): SpectrumRow[] {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter(l => l.trim() && !l.trimStart().startsWith('#'))
  const header = lines.shift()?.split(',').map(s => s.trim()) ?? []
  const columns = ['wavelength_nm', 'eqe_low', 'eqe_high']
  if (!columns.every(c => header.includes(c))) throw new Error('필수 열: wavelength_nm,eqe_low,eqe_high (EQE 단위: %)')
  if (lines.length < 3 || lines.length > 20000) throw new Error('데이터는 3~20,000행이어야 합니다.')
  const seen = new Set<number>()
  return lines.map((line, index) => {
    const values = line.split(',').map(s => s.trim())
    const get = (key: string) => values[header.indexOf(key)]
    const wavelength_nm = Number(get('wavelength_nm'))
    if (!get('wavelength_nm') || !Number.isFinite(wavelength_nm) || wavelength_nm <= 0 || seen.has(wavelength_nm)) throw new Error(`${index + 2}행: 파장은 양수이며 중복될 수 없습니다.`)
    seen.add(wavelength_nm)
    const read = (key: string) => {
      const s = get(key)
      if (!s) return null
      const n = Number(s)
      if (!Number.isFinite(n)) throw new Error(`${index + 2}행: EQE는 숫자여야 합니다.`)
      return n
    }
    return { wavelength_nm, eqe_low: read('eqe_low'), eqe_high: read('eqe_high') }
  }).sort((a, b) => a.wavelength_nm - b.wavelength_nm)
}
