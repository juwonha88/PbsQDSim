import {writeFile} from 'node:fs/promises';
import {FullBandTable} from '../core/fullband-table.mjs';import {loadMaterial} from '../core/fullband.mjs';
const data=loadMaterial('gaas_n7'),runs=[];
for(let repetition=0;repetition<3;repetition++)for(const mode of repetition%2?['indexed','full_scan']:['full_scan','indexed']){
 const begin=performance.now(),table=new FullBandTable(data,{surfaceSearch:mode,surfaceGeometry:mode==='full_scan'?'legacy':'cached_basis'}),built=performance.now();let sum=0;
 for(const species of ['electron','hole'])for(const E of [.01,.035,.1,.4,1,1.42,1.82,3,4.5,6.999])for(const band of [null,table.bySpecies[species][0]])sum+=table.surface(species,E,band).dosEvM3;
 runs.push({mode,repetition,buildMs:built-begin,queryMs:performance.now()-built,candidateChecks:table.checks,fullScanEquivalentChecks:table.fullScanEquivalentChecks,checksum:sum});
}
const median=v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)],summary=['full_scan','indexed'].map(mode=>({mode,medianQueryMs:median(runs.filter(r=>r.mode===mode).map(r=>r.queryMs)),medianBuildMs:median(runs.filter(r=>r.mode===mode).map(r=>r.buildMs)),candidateChecks:runs.find(r=>r.mode===mode).candidateChecks}));
const result={runs,summary,allChecksumsEqual:runs.every(r=>r.checksum===runs[0].checksum),scope:'Same 40 surface requests; excludes full device completion and physical validation. Timing is machine-specific.'};await writeFile(new URL('../research/search-benchmark.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result.summary,null,2));
