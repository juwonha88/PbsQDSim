import { test } from 'node:test'
import assert from 'node:assert/strict'
import { multiplication, calibrateA, gainAt, transmission, parseSpectraCsv, spectrumRatio } from '../frontend/src/lib/physics.ts'

test('independent known limits and pure injection identity', () => {
  assert.equal(multiplication(0, 0, 8e-7).electron, 1)
  assert.ok(Math.abs(multiplication(2e6, 0, 8e-7).electron - Math.exp(1.6)) < 1e-10)
  assert.ok(Math.abs(multiplication(1e6, 1e6, 8e-7).electron - 5) < 1e-10)
  const { electron, hole } = multiplication(1e6, 2e5, 8e-7)
  assert.ok(Math.abs((hole - 1) / (electron - 1) - .2) < 1e-10)
  assert.ok(Number.isNaN(multiplication(2e6, 2e6, 8e-7).electron))
})
test('conditional anchor is explicitly a ratio, not absolute multiplication', () => {
  const a = calibrateA(800, 5e7, .1)
  const ref = gainAt(10, 800, a, 5e7, .1)
  assert.ok(Math.abs(gainAt(20, 800, a, 5e7, .1) / ref - 40) < 1e-6)
  assert.ok(ref > 1)
})
test('coherent transmission obeys bounds, including uncoupled bridge', () => {
  for (let e = -.5; e <= .5; e += .002) {
    const t = transmission(e, .12, .04, .15)
    assert.ok(t >= 0 && t <= 1 + 1e-9)
  }
  assert.equal(transmission(.2, 0, .1, .1), 0)
})
test('CSV rejects invalid or duplicate samples and masks small denominators', () => {
  const rows = parseSpectraCsv('wavelength_nm,eqe_low,eqe_high\n1500,2,80\n1550,10,400\n1600,5,120')
  assert.equal(spectrumRatio(rows[1], 3), 40)
  assert.equal(spectrumRatio(rows[0], 3), null)
  assert.throws(() => parseSpectraCsv('wavelength_nm,eqe_low,eqe_high\n1500,2,80\n1500,10,400\n1600,5,120'))
})
