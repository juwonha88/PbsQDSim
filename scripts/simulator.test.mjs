import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultEqe, defaultGain, defaultInverse, defaultQuantum, runEqe, runGain, runInverse, runQuantum } from '../frontend/src/lib/simulator.ts'

test('gain solver invalidates only beyond breakdown and validates voltage inputs', () => {
  const r = runGain(defaultGain)
  assert.ok(r.probe > 1 && r.reference > 1)
  assert.ok(Math.abs(r.field - 250) < 1e-10)
  assert.throws(() => runGain({ ...defaultGain, vmin: 30, vmax: 20 }))
  assert.throws(() => runGain({ ...defaultGain, reference: 0 }))
  const pc = runGain({ ...defaultGain, model: 'pc' })
  assert.ok(Math.abs(pc.probe - 31.25) < 1e-10)
  assert.equal(pc.ratio, 2)
})
test('inverse solver roundtrips both carriers, including k=1 and k>1', () => {
  for (const p of [defaultInverse, { ...defaultInverse, me: 5, mh: 5 }, { ...defaultInverse, me: 2, mh: 10 }]) {
    const r = runInverse(p)
    assert.ok(r.residual < 1e-8)
    assert.ok(r.alpha > 0 && r.beta > 0)
    assert.ok(Math.abs(r.series[0].y - p.me) < 1e-8)
    assert.ok(Math.abs(r.series.at(-1).y - p.mh) < 1e-8)
  }
  assert.throws(() => runInverse({ ...defaultInverse, me: 1 }))
})
test('quantum solver obeys probability bound for entire energy sweep', () => {
  const r = runQuantum(defaultQuantum)
  assert.equal(r.series.length, 401)
  for (const point of r.series) assert.ok(point.trap >= 0 && point.trap <= 1 + 1e-8 && point.passivated >= 0 && point.passivated <= 1 + 1e-8)
  assert.throws(() => runQuantum({ ...defaultQuantum, emin: 1, emax: -1 }))
})
test('EQE target requires exact wavelength, masks denominators and rejects equal bias', () => {
  const data = { key: 'test', name: 'test', quality: 'test', voltages: [-10, -20], rows: [{ wavelength: 1500, values: [2, 80] }, { wavelength: 1550, values: [10, 400] }, { wavelength: 1600, values: [5, 200] }] }
  const r = runEqe({ ...defaultEqe, target: 1550 }, data)
  assert.equal(r.target.ratio, 40)
  assert.equal(r.excluded, 2)
  assert.equal(runEqe({ ...defaultEqe, target: 1551 }, data).target, null)
  assert.throws(() => runEqe({ ...defaultEqe, low: -20 }, data))
})
