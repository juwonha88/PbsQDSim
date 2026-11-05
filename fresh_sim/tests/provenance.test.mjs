import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sources} from '../service.mjs';
const json=async url=>JSON.parse((await readFile(url,'utf8')).replace(/^\uFEFF/,''));
test('newly recorded science-source hashes match the authorized originals',async()=>{
  const entries=await sources();
  const recorded=await json(new URL('../research/sources.json',import.meta.url));
  assert.equal(recorded.length,5);
  for(const r of recorded){const name=r.Path.split('\\').at(-1);assert.equal(entries.find(x=>x.name===name)?.sha256,r.Hash.toLowerCase());}
  const validation=await json(new URL('../validation/source_manifest.json',import.meta.url));
  assert.equal(validation.sources.length,6);
  for(const r of validation.sources)assert.equal(entries.find(x=>x.name===r.name)?.sha256,r.sha256.toLowerCase());
});
