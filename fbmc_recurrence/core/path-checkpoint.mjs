import {createHash,randomUUID} from 'node:crypto';
import {linkSync,mkdirSync,readFileSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {loadMaterial} from './fullband.mjs';
import {runBulkPaths} from './bulk-paths.mjs';

const digest=data=>createHash('sha256').update(data).digest('hex');
function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}

// The field and physical flight clock remain fixed. Each invocation gets a new
// wall-clock and geometry allowance. Never checkpoint half a scattering step.
export function checkpointedPaths(input,{root,implementation,every=128}){
  if(input?.model!=='bulk_transport'||!input.pathMeasurement||input.trials!==1||input.fieldVpm===undefined||input.fieldValuesVpm!==undefined)
    throw Error('fieldVpm: Fig. 8 거리 측정, 단일 전계와 궤적 1개가 필요합니다.');
  const material=digest(JSON.stringify(loadMaterial(input.materialId)));
  const key=digest(JSON.stringify(canonical({input,material,implementation,node:process.version,format:1,every})));
  const dir=join(root,key);
  mkdirSync(dir,{recursive:true});
  const names=readdirSync(dir).filter(n=>/^\d{12}\.json$/.test(n)).sort();
  let generation=names.length?Number(names.at(-1).slice(0,12)):0;
  function load(name){
    const record=JSON.parse(readFileSync(join(dir,name),'utf8'));
    if(record.key!==key||digest(JSON.stringify(record.state))!==record.checksum)throw Error('checkpoint: 저장 상태 무결성 검사 실패');
    return record.state;
  }
  const saved=generation?load(names.at(-1)):null,startGeneration=generation;
  let writeError=null;
  function save(state){
    const checksum=digest(JSON.stringify(state)),file=String(generation+1).padStart(12,'0')+'.json';
    const temp=join(dir,randomUUID()+'.tmp');
    try{
      writeFileSync(temp,JSON.stringify({key,checksum,state}),{flag:'wx'});
      try{linkSync(temp,join(dir,file));}catch(e){
        if(e.code!=='EEXIST'||digest(JSON.stringify(load(file)))!==checksum)throw Error('checkpoint: 저장 순서 또는 파일 충돌',{cause:e});
      }
      generation++;
    }catch(e){writeError=e;throw e;}finally{try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
  }
  const result=runBulkPaths(input,{saved,every,save});
  if(writeError)throw writeError;
  result.diagnostics.checkpoint={key,materialSHA256:material,startGeneration,generation,
    resumedAtPs:saved?(saved.lineage.t+saved.flight.time)*1e12:0,
    advanced:generation>startGeneration,stepsPerSave:every};
  return result;
}
