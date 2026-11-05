import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {benchmarkPaperPairs} from '../frontend/src/lib/paperBenchmark.ts'
const data=JSON.parse(readFileSync(new URL('../frontend/src/data/paper-transport.json',import.meta.url),'utf8'))

test('digitization preserves panel units and independently reported endpoint scale',()=>{
 assert.equal(data.status,'digitized_approximation_not_original_numeric_measurements')
 const last=data.pairs.at(-1);assert.equal(last.v,24.9);assert.ok(Math.abs(last.me-39)<.5);assert.ok(Math.abs(last.mh-3)<.15)
 assert.equal(data.reportedEndpoint.v,25)
 assert.deepEqual(data.jv.map(r=>r.rows.length),[38,43,34,49])
 for(const curve of data.jv){assert.ok(curve.rows.every(r=>r.v<0&&r.dark<0&&r.light<r.dark&&r.sensitivityFactor>1))}
 // Check scale against the main linear panel, not a fitted model.
 assert.ok(data.jv[0].rows.at(-1).light<-.11&&data.jv[0].rows.at(-1).light>-.15)
 assert.ok(data.jv[3].rows.at(-1).light<-.0002&&data.jv[3].rows.at(-1).light>-.0004)
})
test('paper benchmark uses held-out voltages honestly and does not force agreement',()=>{
 const result=benchmarkPaperPairs(data.pairs,585,23,500,2026)
 assert.equal(result.trainCount,6);assert.equal(result.testCount,4)
 assert.ok(result.holdoutMapeMe>.1&&result.holdoutMapeMe<.5)
 assert.ok(result.holdoutMapeMh<.1)
 const changed=data.pairs.map(r=>r.v>23?{...r,me:r.me*1.5,mh:r.mh*1.5}:r)
 const other=benchmarkPaperPairs(changed,585,23,500,2026)
 assert.deepEqual(other.fit.params,result.fit.params)
 assert.equal(other.rows.at(-1).predMe,result.rows.at(-1).predMe)
 assert.notEqual(other.holdoutMapeMe,result.holdoutMapeMe)
 assert.throws(()=>benchmarkPaperPairs(data.pairs,585,25,500,2026))
})
