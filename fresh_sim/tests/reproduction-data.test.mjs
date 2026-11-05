import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const here=new URL('../validation/',import.meta.url);
test('paper curve fixture retains its original source hash, coordinate sensitivity and fixed split',async()=>{
  const csv=await readFile(new URL('digitized/supplement_fig6b_v1.csv',here));
  const meta=JSON.parse(await readFile(new URL('digitized/supplement_fig6b_v1.json',here),'utf8'));
  assert.equal(createHash('sha256').update(csv).digest('hex'),meta.csv_sha256);
  assert.equal(meta.pdf_page_1based,14);assert.equal(meta.render_dpi,216);assert.equal(meta.split_protocol.calibration_max_V,22);assert.equal(meta.split_protocol.holdout_min_V,23);
  const lines=csv.toString().trim().split(/\r?\n/),keys=lines.shift().split(',');
  const rows=lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v])));
  assert.equal(rows.length,31);
  const eligible=rows.filter(r=>r.usable_inverse==='True');
  assert.deepEqual(eligible.filter(r=>r.split==='calibration').map(r=>+r.voltage_V),[20,20.5,21,21.5,22]);
  assert.deepEqual(eligible.filter(r=>r.split==='holdout').map(r=>+r.voltage_V),[23,23.5,24,24.5,24.9]);
  assert.equal(eligible.filter(r=>r.split==='gap_unused').length,1);
  assert.match(meta.pixel_sensitivity.interpretation,/not measurement/);
});
test('curve report points retain source labels and their predictions use the actual product core',async()=>{
  const r=JSON.parse(await readFile(new URL('results/fig6b_fit.json',here),'utf8'));
  const {multiplication,coefficient}=await import('../core/local.mjs');
  const p=r.conditional_SI_parameters;
  for(const row of r.rows){const E=+row.voltage_V/p.width;const m=multiplication(coefficient(E,p.electron),coefficient(E,p.hole),p.width);assert.equal(m.status,row.pred_status);assert.equal(m.Me,row.pred_Mn);assert.equal(m.Mh,row.pred_Mp);}
  assert.equal(r.calibration.points,5);assert.equal(r.holdout.points,5);
  assert.ok(r.width_note.includes('not independently')||r.width_note.includes('not have a confirmed'));
  assert.ok(r.not_claimed.includes('independent PbS material constants'));
});
