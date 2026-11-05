import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {coefficient,multiplication} from '../core/local.mjs';
const base=new URL('./',import.meta.url);
const report=JSON.parse(fs.readFileSync(new URL('results/fig6b_fit.json',base),'utf8'));
const raw=fs.readFileSync(new URL('digitized/supplement_fig6b_v1.csv',base));
const meta=JSON.parse(fs.readFileSync(new URL('digitized/supplement_fig6b_v1.json',base),'utf8'));
const hash=crypto.createHash('sha256').update(raw).digest('hex');assert.equal(hash,report.source_sha256);assert.equal(hash,meta.csv_sha256);
const lines=raw.toString('utf8').trim().split(/\r?\n/),header=lines.shift().split(',');const source=lines.map(l=>Object.fromEntries(l.split(',').map((v,i)=>[header[i],v])));
assert.equal(source.length,31);assert.equal(report.rows.length,source.length);
const input=report.conditional_SI_parameters;
for(let i=0;i<source.length;i++){
 const s=source[i],r=report.rows[i];for(const k of header)assert.equal(String(r[k]),s[k]);
 const v=+s.voltage_V,E=v/input.width;
 const direct=multiplication(coefficient(E,input.electron),coefficient(E,input.hole),input.width);assert.equal(direct.status,r.pred_status);
 assert.ok(Math.abs(direct.Me-r.pred_Mn)<1e-12*Math.max(1,direct.Me));assert.ok(Math.abs(direct.Mh-r.pred_Mp)<1e-12*Math.max(1,direct.Mh));
 const eligible=+s.Mn-1>meta.pixel_sensitivity.M_absolute&&+s.Mp-1>meta.pixel_sensitivity.M_absolute;assert.equal(eligible,s.usable_inverse==='True');
 assert.equal(s.split,v<=22?'calibration':v>=23?'holdout':'gap_unused');
}
const checks={};for(const split of ['calibration','holdout']){
 const rows=report.rows.filter(r=>r.usable_inverse==='True'&&r.split===split);assert.equal(rows.length,5);checks[split]={};
 for(const key of ['Mn','Mp']){
  const p='pred_'+key;const error=rows.reduce((s,r)=>s+Math.abs(r[p]-+r[key])/+r[key],0)/rows.length*100;
  const within=rows.filter(r=>r[p]>=+r[key+'_minus_2px']-1e-8&&r[p]<=+r[key+'_plus_2px']+1e-8).length;
  assert.ok(Math.abs(error-report[split][key].MAPE_percent)<1e-12);assert.equal(within,report[split][key].within_2px_points);checks[split][key]={MAPE_percent:error,within_vertical_2px:within};
 }
}
assert.equal(report.status,'conditional_digitized_holdout_fail');
const p=report.parameters_voltage_form;const electronExponents=[20,22,24.9].map(v=>({voltage_V:v,exponential_argument:(p.b_e_Ecrit_times_W_V/v)**p.m_e}));
const audit={review:'independent report/source/core cross-check; optimizer not rerun',source_sha256:hash,rows_verified:source.length,checks,electronExponents,parameter_condition:report.fit.jacobian_condition,status:'audit_pass__scientific_benchmark_remains_fail'};
fs.writeFileSync(new URL('results/fig6b_fit_audit.json',base),JSON.stringify(audit,null,2));console.log(JSON.stringify(audit,null,2));
