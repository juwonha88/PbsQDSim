import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {coefficient,coefficientParameters} from '../core/local.mjs';
const fixture=JSON.parse(fs.readFileSync(new URL('../research/fixtures/gan-part1-coefficients.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
function relative(actual,expected,tolerance=2e-13){assert.ok(Math.abs(actual-expected)<=tolerance*Math.max(Math.abs(expected),1e-300),`${actual} versus ${expected}`);}
function si(p){return {A:p.A*100,Ecrit:p.Ecrit*100,exponent:p.exponent};}
for(const c of fixture.cases){test(`GaN Eq13 TableII ${c.direction} at ${c.field_V_per_cm} V/cm matches independently evaluated source fixture`,()=>{
 const e=coefficient(c.field_V_per_cm*100,si(c.electron_cm));
 const h=coefficient(c.field_V_per_cm*100,si(c.hole_cm));
 relative(e,c.expected.alpha_cm_inverse*100);
 relative(h,c.expected.beta_cm_inverse*100);
 relative(h/e,c.expected.k);
 relative(coefficient(c.field_V_per_cm,c.electron_cm)*100,e);
 relative(coefficient(c.field_V_per_cm,c.hole_cm)*100,h);
});}
test('source field exponents are independent, explicit and not effective masses',()=>{
 const a=fixture.cases.find(c=>c.direction==='Gamma-A');
 const m=fixture.cases.find(c=>c.direction==='Gamma-M');
 assert.equal(a.electron_cm.exponent,1.07);assert.equal(a.hole_cm.exponent,1.41);
 assert.equal(m.electron_cm.exponent,1);assert.equal(m.hole_cm.exponent,1.615);
 assert.throws(()=>coefficientParameters({A:1,Ecrit:1},'electron'));
 for(const c of [a,m]){
  const p=si(c.hole_cm),field=c.field_V_per_cm*100;
  assert.ok(Math.abs(coefficient(field,p)-coefficient(field,{...p,exponent:1}))>coefficient(field,p)*0.1,'setting m=1 must not reproduce the non-unit source exponent');
 }
});
test('source ratio k may exceed one and remains an output rather than a forced constant',()=>{
 const c=fixture.cases.find(c=>c.direction==='Gamma-A'&&c.field_V_per_cm===3500000);
 assert.ok(c.expected.k>1);
 const p=fixture.cases.filter(c=>c.direction==='Gamma-A');
 assert.ok(Math.abs(p[0].expected.k-p[2].expected.k)>0.1);
});
