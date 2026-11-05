import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { benchmarkPaperPairs } from '../frontend/src/lib/paperBenchmark.ts'

const root=new URL('../',import.meta.url)
const data=JSON.parse(await readFile(new URL('frontend/src/data/paper-transport.json',root),'utf8'))
const result=benchmarkPaperPairs(data.pairs,585,23,2000,2026)
const sources={}
for(const name of ['frontend/src/lib/device.ts','frontend/src/lib/physics.ts','frontend/src/lib/paperBenchmark.ts','analysis/digitize_paper_transport.py'])sources[name]=createHash('sha256').update(await readFile(new URL(name,root))).digest('hex')
await mkdir(new URL('output/reference-data/',root),{recursive:true})
await writeFile(new URL('output/reference-data/paper-benchmark-default.json',root),JSON.stringify({source:data.source,sha256:data.sha256,model:'uniform-field Chynoweth approximation',sourceHashes:sources,...result},null,2))
console.log(JSON.stringify({train:result.trainCount,holdout:result.testCount,MAPE_Me_percent:100*result.holdoutMapeMe,MAPE_Mh_percent:100*result.holdoutMapeMh,invalid:result.invalidPredictions},null,2))
