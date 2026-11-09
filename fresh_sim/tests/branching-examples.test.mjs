import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {branchingExamples} from '../web/branching-presets.mjs';import {compute} from '../service.mjs';
import {validateStructuredInput,StructuredInputEditor} from '../web/structured-inputs.mjs';import {Element} from './fixtures/dom.mjs';
test('six example payloads round-trip through ordinary manual fields; unavailable models have no fake payload',()=>{
 const catalog=branchingExamples();assert.equal(catalog.filter(e=>e.available).length,6);assert.equal(new Set(catalog.map(e=>e.id)).size,catalog.length);
 const before=globalThis.document;globalThis.document={createElement:t=>new Element(t)};
 try{for(const e of catalog){assert.ok(e.source.file.startsWith('FBMC/'));assert.ok(e.note);if(!e.available){assert.equal(e.input,null);continue;}assert.deepEqual(validateStructuredInput(e.input),e.input);const editor=new StructuredInputEditor(new Element('div'));editor.load(e.input);assert.deepEqual(editor.read(),e.input);assert.equal(e.input.backend,'law');assert.equal(e.input.reference,undefined);}}finally{globalThis.document=before;}
 const another=branchingExamples();another[0].input.electron.A=999;assert.notEqual(branchingExamples()[0].input.electron.A,999);
});
test('source-field example inputs match extraction from FBMC GaN PDF and satisfy numerical/stroke criteria',async()=>{
 const m=JSON.parse(await readFile(new URL('../research/branching_examples/source_extraction.json',import.meta.url),'utf8'));
 assert.equal(m.sources.length,3);assert.ok(m.sources.every(s=>s.file.startsWith('FBMC/')));
 // Source PDFs are intentionally not bundled on GitHub; verify when local originals exist.
 for(const s of m.sources){let bytes;try{bytes=await readFile(new URL('../../'+s.file,import.meta.url));}catch(e){if(e.code==='ENOENT')continue;throw e;}assert.equal(createHash('sha256').update(bytes).digest('hex'),s.sha256);}
 for(const e of branchingExamples().filter(e=>e.reference)){
  const voltage=e.id.includes('80v')?80:88,row=m.cases.find(r=>r.voltageV===voltage);assert.deepEqual(e.input.fieldProfile,row.fieldProfile);assert.equal(e.input.fieldProfile.at(-1).x,4.6e-7);assert.equal(e.reference.M,row.referenceM);
  const r=compute(e.input);assert.equal(r.status,'converged');assert.ok(r.diagnostics.directRelativeDifference<1e-9);assert.ok(r.diagnostics.normalizationError<1e-10);assert.ok(Math.abs(Math.log10(r.probe.M/row.referenceM))<=row.sourceLog10StrokeTolerance);assert.notEqual(r.totalVoltage,voltage,'digitized electric field must not be rescaled to external bias');
 }
});
