import test from 'node:test';
import assert from 'node:assert/strict';
import {taggedPaths,runBulkPaths} from '../core/bulk-paths.mjs';
import {bulkSweepExamples} from '../web/fullband-presets.mjs';
import {GammaTable} from '../core/gamma-table.mjs';
import {loadMaterial} from '../core/fullband.mjs';

function series(stop){
  const events=[[1,11,2],[2,14,4],[3,12,3],[4,19,8]];
  const flight=()=>{
    const row=events.shift();
    return row?{status:'ionization',time:1,state:{x:row[1]},moments:{arcLengthM:row[2]}}:stop;
  };
  return taggedPaths({species:'electron',x:10},flight,f=>f.state,{warmupS:2,maxTimeS:5});
}
test('warmup drops the open interval; projection, axial distance and 3D travel are distinct',()=>{
  const r=series({status:'censored',reason:'time_limit',time:1});
  assert.equal(r.complete,true);assert.equal(r.events,3);assert.equal(r.count,2);
  assert.equal(r.drift,5);assert.equal(r.chord,9);assert.equal(r.arc,11);
  const cut=series({status:'censored',reason:'geometry_limit'});
  assert.equal(cut.complete,false);assert.equal(cut.reason,'geometry_limit');assert.equal(cut.count,2);
});
test('path settings reject duplicate fields, invalid field values and disabled impact ionization',()=>{
  const {input}=bulkSweepExamples().find(e=>e.id==='bulk_s14_paths_hole');
  assert.throws(()=>runBulkPaths({...input,fieldVpm:1}),/중복/);
  assert.throws(()=>runBulkPaths({...input,fieldValuesVpm:[1,'2']}),/fieldVpm/);
  assert.throws(()=>runBulkPaths({...input,impactIonization:false}),/impactIonization/);
  assert.throws(()=>runBulkPaths({...input,ionizationCarriers:'electron'}),/ionizationCarriers/);
});
test('angular quadrature converges to the exact total replaced tetrahedron volume',()=>{
  const material=loadMaterial('gaas_n7');
  let previous=Infinity;
  for(const angularDivisions of [2,4,8,16]){
    const t=new GammaTable(material,{angularDivisions});
    const exact=t.gammaTets.length*t.volume*t.h**3/6;
    const relative=Math.abs(t.rays.reduce((s,r)=>s+r.omega*r.end**3/3,0)/exact-1);
    assert.ok(relative<previous/3);previous=relative;
  }
  assert.ok(previous<.001);
});
