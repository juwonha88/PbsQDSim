import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const here=new URL('./',import.meta.url),root=new URL('../../',here);
const manifest=JSON.parse(await readFile(new URL('../paper_example_manifest.json',here),'utf8'));
let portable=null;try{portable=JSON.parse(await readFile(new URL('../portable-source-index.json',here),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
if(portable){
 const packageRoot=new URL('../',root),packageManifest=JSON.parse(await readFile(new URL('PACKAGE-MANIFEST.json',packageRoot),'utf8'));
 const fixed=['gan_partI/source-curves.json','review/source-curves.json','inas/input.json','inas/reference_points.json','gan_partII/page3_drawings.json','gan_partII/page8_drawings.json','gan_partII/page9_drawings.json'];
 for(const relative of fixed){const name='app/research/graph_validation/'+relative,record=packageManifest.files.find(f=>f.path===name),bytes=await readFile(new URL(relative,here));if(!record||createHash('sha256').update(bytes).digest('hex')!==record.sha256)throw Error('Bundled reference fixture mismatch: '+relative);}
 for(const source of Object.values(manifest.sources))if(!portable.some(s=>s.sha256===source.sha256))throw Error('Bundled source provenance mismatch');
 console.log('Portable reference mode: fixed extracted coordinates verified against package manifest; original PDF bytes are not bundled or rechecked.');
}else for(const source of Object.values(manifest.sources)){
 const path=new URL('../'+source.file.replaceAll('\\','/'),root),bytes=await readFile(path);
 if(createHash('sha256').update(bytes).digest('hex')!==source.sha256)throw Error('Source hash mismatch: '+source.file);
}
for(const script of ['gan_partI/run.mjs','review/run.mjs','inas/run.mjs','gan_partII/run.mjs','build_root_plots.mjs','build_report.mjs']){
 const p=spawnSync(process.execPath,[fileURLToPath(new URL(script,here))],{cwd:fileURLToPath(root),stdio:'inherit'});
 if(p.status!==0)throw Error(`${script} execution failed (${p.status}); no validation success is implied`);
}
console.log('\nComparison report updated. Read verdicts: successful execution is not a claim that every curve passed.');
