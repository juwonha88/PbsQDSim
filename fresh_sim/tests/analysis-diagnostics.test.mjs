import test from 'node:test';import assert from 'node:assert/strict';
import {runFit} from '../core/analysis.mjs';import {compute} from '../service.mjs';import {syntheticExamples as examples} from './fixtures/synthetic-models.mjs';
test('a constrained boundary optimum does not receive an unconstrained Fisher confidence interval',()=>{
 const input={model:'fit',base:{model:'local',a:1,x:0},parameters:[{path:'a',min:0,max:2,scale:'linear'}],rows:[1,2,3].map(x=>({split:'calibration',overrides:{x},observed:{'probe.y':3*x},sigma:{'probe.y':.1}})),maxEvaluations:500,tolerance:1e-8};
 const r=runFit(input,p=>({probe:{y:p.a*p.x}}));assert.ok(r.parameters[0].value>1.99);assert.equal(r.parameters[0].boundary,true);assert.equal(r.probe.identified,false);assert.equal(r.parameters[0].lower95,null);
});
test('holdout model breakdown preserves calibration and records unavailable predictions',()=>{
 const input={model:'fit',base:{model:'local',a:1,x:0},parameters:[{path:'a',min:.1,max:4,scale:'linear'}],rows:[...([1,2,3].map(x=>({split:'calibration',overrides:{x},observed:{'probe.y':2*x},sigma:{'probe.y':.1}}))),{split:'holdout',overrides:{x:100},observed:{'probe.y':200},sigma:{'probe.y':.1}}],maxEvaluations:300,tolerance:1e-7};
 const r=runFit(input,p=>p.x>10?{status:'breakdown',probe:{}}:{probe:{y:p.a*p.x}});assert.ok(Math.abs(r.parameters[0].value-2)<1e-5);assert.equal(r.rows.at(-1).predicted['probe.y'],null);assert.equal(r.rows.at(-1).predictionStatus,'breakdown');assert.equal(r.probe.holdoutObjective,null);assert.ok(r.diagnostics.holdoutError);
});
test('II comparison retains a supercritical ON branch without replacing its current by zero',()=>{
 const base=examples().device;base.alpha_per_m_cell.fill(5e6);base.beta_per_m_cell.fill(5e6);const r=compute({model:'compare',base,metrics:['probe.multiplication']});assert.equal(r.status,'partial_failure');assert.equal(r.rows[0].off,1);assert.equal(r.rows[0].on,null);assert.equal(r.rows[0].difference,null);
});
