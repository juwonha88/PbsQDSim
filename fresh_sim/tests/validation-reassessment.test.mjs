// Evidence integrity checks only; these do not claim a PbS material model is validated.
import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import{createHash}from'node:crypto';
const H=new URL('../research/validation_reassessment/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,H),'utf8'));
test('authorized source-data workbooks remain unmodified and retain their original sheet and cell provenance',async()=>{
 const books=await read('workbooks.json'),checks=await read('source_data_checks.json');assert.equal(books.length,4);assert.equal(books.reduce((s,b)=>s+b.sheets.length,0),19);
 for(const b of books)assert.equal(createHash('sha256').update(await readFile(b.file)).digest('hex'),b.sha256);
 assert.equal(checks.sourceMComparison.length,3);for(const r of checks.sourceMComparison){assert.equal(r.worksheet,'Fig.3d');assert.ok(Math.abs(r.relativeDifference)>.06);assert.notEqual(r.literalPrintedM,r.workbookM);}
});
test('source ambiguities stay visible instead of corrected units invented timestamps or normalized constants',async()=>{
 const c=await read('source_data_checks.json'),literal=await read('literal_equation_checks.json');assert.equal(c.temperatureHeader.header,'VB/VB@300K');assert.equal(c.temperatureHeader.values[0].value,0);assert.ok(c.temperatureHeader.values.some(r=>r.value<0));assert.equal(c.signalIntegrity.samples,3125);assert.equal(c.signalIntegrity.repeatedTimestamps,1698);
 assert.notDeepEqual(c.geometrySources.simulationDotSpacingNm,c.geometrySources.deviceDotSpacingNm);assert.ok(literal.rows.every(r=>r.jf_mA_cm2<1e-40));assert.match(literal.policy,/not an assertion of dimensional correctness/);
});
