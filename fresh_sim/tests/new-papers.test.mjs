import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {paperFigures} from '../paper-figures.mjs';
import {compute} from '../service.mjs';
test('new paper presets retain published exponents, units and piecewise domains',async()=>{
 const list=(await paperFigures()).filter(p=>/^(mqw_fig6_|al075_fig3_)/.test(p.id));assert.equal(list.length,7);
 const q=list.find(p=>p.id==='mqw_fig6_QW40');assert.deepEqual(q.input.branches.map(b=>b.parameters),[{A:2.25e7,Ecrit:6.05e7,exponent:1.81},{A:1.78e7,Ecrit:6.40e7,exponent:2.06}]);
 const r=compute(q.input),point=r.series[0].rows.at(-1);assert.equal(point.x,5);assert.ok(Math.abs(point.y-2.25e5*Math.exp(-Math.pow(6.05/2,1.81)))<1e-10);
 const low=list.find(p=>p.id==='al075_fig3_low'),high=list.find(p=>p.id==='al075_fig3_high');assert.ok(low.input.fieldMax<5e7);assert.ok(high.input.fieldMin>5e7);assert.ok(high.input.fieldMax<6.5e7);
 assert.equal(low.input.branches[0].parameters.exponent,1.43);assert.equal(high.input.branches[1].parameters.exponent,1.38);
});
test('registered coefficient families retain image checks and only explicitly recorded core changes',async()=>{
 const root=new URL('../research/new_papers_review/',import.meta.url),c=JSON.parse(await readFile(new URL('cases.json',root))),v=JSON.parse(await readFile(new URL('comparison.json',root)));
 assert.equal(v.fittingPerformed,false);const checks=v.comparisons.filter(r=>r.paper!=='high_gain');assert.equal(checks.length,12);
 for(const r of checks){assert.ok(r.metrics.count>=4,r.id);assert.equal(r.metrics.passCount,r.metrics.count,r.id);}
 const ledger=JSON.parse(await readFile(new URL('mqw_core_changes.json',root)));
 for(const [file,sha]of Object.entries(c.coreBaseline)){const change=ledger.changes[file];if(change)assert.equal(change.before,sha);assert.equal(createHash('sha256').update(await readFile(new URL('../core/'+file,import.meta.url))).digest('hex'),change?.after??sha,file);}
 for(const[file,change]of Object.entries(ledger.changes))assert.equal(createHash('sha256').update(await readFile(new URL('../core/'+file,import.meta.url))).digest('hex'),change.after,file);
 assert.equal(v.lowNoiseLocalBound.minimumForNonnegativeK,1.95);
});
