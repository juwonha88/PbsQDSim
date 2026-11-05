import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import{createHash}from'node:crypto';import{compute}from'../../../service.mjs';
const H=new URL('./',import.meta.url);
test('all High Gain reference checks match immutable source rasters without fitting',async()=>{
 const c=JSON.parse(await readFile(new URL('comparison.json',H))),r=JSON.parse(await readFile(new URL('reference.json',H)));
 assert.equal(c.fittingPerformed,false);assert.equal(c.checks.length,15);assert.equal(c.checks.reduce((s,r)=>s+r.points.length,0),54);assert.ok(c.checks.every(r=>r.status==='within_graphical_envelope'));assert.ok(c.checks.flatMap(r=>r.points).every(p=>p.pass));
 for(const[file,sha]of Object.entries(r.sourceHashes))assert.equal(createHash('sha256').update(await readFile(new URL('../high_gain/'+file,H))).digest('hex'),sha);
});
test('candidate reference inputs execute existing core, remain editable and distinguish reference scope',async()=>{
 const all=JSON.parse(await readFile(new URL('candidate-presets.json',H)));assert.equal(all.length,2);assert.deepEqual(all.map(p=>p.input.branches.length),[12,3]);
 for(const p of all){assert.equal(p.scope,'reference-only');assert.equal(p.input.kind,'noise');assert.ok(p.note.includes('not reproduced'));const r=compute(p.input);assert.ok(r.series.every(s=>s.rows[0].y===1));}
 const p=all[1],r=compute(p.input);assert.equal(r.series[0].rows.at(-1).y,2-1/80);const edited=structuredClone(p.input);edited.branches[0].k=.02;assert.notEqual(compute(edited).series[0].rows.at(-1).y,r.series[0].rows.at(-1).y);
});
