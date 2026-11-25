import {mkdir,readFile,writeFile,link,unlink,readdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execute} from '../service.mjs';
import {estimateVb} from '../core/spad.mjs';
import {wilson} from '../core/first-ionization.mjs';
import {loadMaterial} from '../core/fullband.mjs';

async function readOptional(file){
  try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}
}
// Publish only complete files. Concurrent runners can share completed blocks.
async function publish(file,value){
  const tmp=file+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
  try{await link(tmp,file);}catch(e){if(e.code!=='EEXIST')throw e;}finally{await unlink(tmp);}
}

export function pool(blocks){
  let n=0,hits=0,misses=0,censored=0,notStarted=0,mean=0,m2=0;
  for(const b of blocks){
    n+=b.trials;misses+=b.misses;censored+=b.censored;notStarted+=b.notStarted;
    if(b.hits&&!b.censored){
      const combined=hits+b.hits,delta=b.meanTimePs-mean;
      m2+=b.hits*(b.jitterPs??0)**2+delta*delta*hits*b.hits/combined;
      mean+=delta*b.hits/combined;
    }
    hits+=b.hits;
  }
  const [lower95,upper95]=censored?[null,null]:wilson(hits,n);
  return {biasV:blocks[0].biasV,pb:censored?null:hits/n,lower95,upper95,meanTimePs:!censored&&hits?mean:null,
    jitterPs:!censored&&hits>1?Math.sqrt(m2/hits):null,trials:n,hits,misses,censored,started:n-notStarted,notStarted,censoredAfterStart:censored-notStarted};
}

export async function runBatch(input,outputDir,blockSize=4,{onBlock=()=>{}}={}){
  if(!['spad_fb','spad_rpl'].includes(input?.model))throw Error('9번 또는 10번에서 저장한 입력이 필요합니다.');
  if(!Number.isInteger(input.trials)||input.trials<1||input.trials>100000||!Number.isInteger(blockSize)||blockSize<1||blockSize>10000)throw Error('trials 1..100000, block size 1..10000');
  if(!Number.isInteger(input.seed)||input.seed<0||input.seed>4294967295)throw Error('seed: uint32');
  if((input.fieldCases!==undefined)===(input.biasesV!==undefined))throw Error('biasesV 또는 fieldCases 한 가지가 필요합니다.');
  const points=input.fieldCases?.map(r=>r.biasV)??input.biasesV;
  if(!Array.isArray(points)||!points.length||points.length>100||points.some((v,i)=>!Number.isFinite(v)||v<0||(i&&v<=points[i-1])))throw Error('전압은 고유한 오름차순 1..100개 값이어야 합니다.');
  const hash=createHash('sha256').update(JSON.stringify({input,blockSize,node:process.version}));
  const base=new URL('../core/',import.meta.url);
  for(const n of (await readdir(base)).filter(n=>n.endsWith('.mjs')).sort())hash.update(n).update(await readFile(new URL(n,base)));
  hash.update(await readFile(new URL('../service.mjs',import.meta.url))).update(await readFile(new URL(import.meta.url)));
  if(input.model==='spad_fb')hash.update(JSON.stringify(loadMaterial(input.materialId)));
  const dir=path.join(outputDir,hash.digest('hex')),nBlocks=Math.ceil(input.trials/blockSize);
  await mkdir(dir,{recursive:true});await publish(path.join(dir,'plan.json'),{input,blockSize,node:process.version,seedSchedule:'base + (voltageIndex * blocksPerVoltage + blockIndex) * 0x9e3779b1 modulo 2^32'});
  const profile=[];
  for(const [i,v] of points.entries()){
    const blocks=[];
    for(let j=0;j<nBlocks;j++){
      const file=path.join(dir,'v'+i+'-block'+j+'.json');
      let block=await readOptional(file);
      if(!block){
        const p={...input,trials:Math.min(blockSize,input.trials-j*blockSize),seed:(input.seed+Math.imul(i*nBlocks+j,0x9e3779b1))>>>0};
        if(input.fieldCases)p.fieldCases=[input.fieldCases[i]];else p.biasesV=[v];
        const result=await execute({operation:p.model,input:p},{persist:false});
        await publish(file,{seed:p.seed,row:result.profile[0],run:result.run,diagnostics:result.diagnostics});
        block=await readOptional(file);
        onBlock({voltage:v,block:j+1,of:nBlocks,censored:block.row.censored});
      }
      blocks.push(block.row);
    }
    profile.push(pool(blocks));
  }
  const vb=estimateVb(profile);
  for(const row of profile)row.excessBiasV=vb===null?null:row.biasV-vb;
  const result={directory:dir,vb,profile,graphReproduced:false};
  await publish(path.join(dir,'summary.json'),result);
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error('node scripts/run_spad_batch.mjs "입력.json" [결과 폴더] [블록당 시행 수]');
  const data=JSON.parse((await readFile(process.argv[2],'utf8')).replace(/^\uFEFF/,''));
  const p=data.request?.input??data.input??data;
  const result=await runBatch(p,process.argv[3]??'artifacts/spad-batch',Number(process.argv[4]??4),{onBlock:console.log});
  console.log(result.directory);
}
