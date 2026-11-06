import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const exec=promisify(execFile);
const root=fileURLToPath(new URL('..',import.meta.url));
const output=path.join(root,'distribution');
const name='PbS-QD-Simulator-Windows-x64';
const buildDir=path.join(output,'build-'+new Date().toISOString().replace(/[:.]/g,'-'));
const packageDir=path.join(buildDir,name);
if(process.platform!=='win32'||process.arch!=='x64')throw new Error('Build this package with Windows x64 Node.js.');
const version=process.version;
const upstream=`https://nodejs.org/dist/${version}/`;
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`Download failed ${r.status}: ${url}`);return r.text();}
const [checksums,license]=await Promise.all([get(upstream+'SHASUMS256.txt'),get(`https://raw.githubusercontent.com/nodejs/node/${version}/LICENSE`)]);
const expected=checksums.split('\n').find(line=>line.trim().endsWith('  win-x64/node.exe'))?.trim().split(/\s+/)[0];
if(!expected)throw new Error('Official Windows runtime checksum not found.');
const runtime=await readFile(process.execPath);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
if(digest(runtime)!==expected)throw new Error('Installed runtime differs from official Node.js checksum.');
await mkdir(path.join(packageDir,'runtime'),{recursive:true});
await writeFile(path.join(packageDir,'runtime','node.exe'),runtime);
await writeFile(path.join(packageDir,'NODE-LICENSE.txt'),license,'utf8');
const appVersion=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const manifest={name,version:appVersion+'-portable.2-native-figures',builtAt:new Date().toISOString(),platform:'win32-x64',runtime:{version,source:upstream+'win-x64/node.exe',sha256:expected,officialChecksumURL:upstream+'SHASUMS256.txt'},files:[]};
const entries=[
  ['portable/START.cmd','START.cmd'],['portable/launcher.mjs','launcher.mjs'],['portable/사용안내.txt','사용안내.txt'],['portable/VERIFY.cmd','원문비교_다시계산.cmd'],
  ['BRANCHING_GUIDE.md','app/BRANCHING_GUIDE.md'],
  ...['server.mjs','service.mjs','worker.mjs','jobs.mjs','examples.mjs','paper-figures.mjs','mcp.mjs','package.json'].map(n=>[n,'app/'+n]),
  ...['equations.md','nonlocal_contract.md','device_contract.md','energy_contract.md','dd_contract.md','optics_contract.md','contact_contract.md','paper-examples.mjs','paper_example_manifest.json','paper_example_manifest.md'].map(n=>['research/'+n,'app/research/'+n]),
  ['GUIDE-current.md','app/GUIDE-current.md']
];
for(const folder of ['core','web'])for(const n of (await readdir(path.join(root,folder))).sort())if(/\.(mjs|css|html)$/.test(n))entries.push([folder+'/'+n,'app/'+folder+'/'+n]);
async function graphFiles(relative){for(const item of await readdir(path.join(root,relative),{withFileTypes:true})){const next=relative+'/'+item.name;if(item.isDirectory()){if(next.endsWith('/inas/source'))continue;await graphFiles(next);}else if(!item.name.endsWith('.preview.png')&&/\.(json|png|svg|md|html|mjs|py)$/.test(item.name)&&!item.name.endsWith('_source.json')&&!['build_inventory.mjs','list_captions.mjs','compact_captions.mjs'].includes(item.name))entries.push([next,'app/'+next]);}}
await graphFiles('research/graph_validation');
for(const [source,target] of entries){const dst=path.join(packageDir,target);await mkdir(path.dirname(dst),{recursive:true});await copyFile(path.join(root,source),dst);const bytes=await readFile(dst);manifest.files.push({path:target,bytes:bytes.length,sha256:digest(bytes)});}
const paperManifest=JSON.parse(await readFile(path.join(root,'research','paper_example_manifest.json'),'utf8'));
const sourceIndex=Object.values(paperManifest.sources).map((s,i)=>({id:i+1,folder:path.dirname(s.file),name:path.basename(s.file),sha256:s.sha256,originalFileBundled:false,availability:'bundled extracted reference coordinates/crops only'}));
const indexFile=path.join(packageDir,'app','research','portable-source-index.json');await writeFile(indexFile,JSON.stringify(sourceIndex,null,2),'utf8');const indexBytes=await readFile(indexFile);manifest.files.push({path:'app/research/portable-source-index.json',bytes:indexBytes.length,sha256:digest(indexBytes)});
for(const relative of ['runtime/node.exe','NODE-LICENSE.txt']){const bytes=await readFile(path.join(packageDir,relative));manifest.files.push({path:relative,bytes:bytes.length,sha256:digest(bytes)});}
await writeFile(path.join(packageDir,'PACKAGE-MANIFEST.json'),JSON.stringify(manifest,null,2),'utf8');
const zip=path.join(output,name+'-v'+appVersion+'-native-figures.zip');
const quote=s=>"'"+s.replaceAll("'","''")+"'";
await exec('powershell.exe',['-NoProfile','-Command',`Compress-Archive -LiteralPath ${quote(packageDir)} -DestinationPath ${quote(zip)} -CompressionLevel Optimal -Force`],{windowsHide:true,maxBuffer:1024*1024});
const zipBytes=await readFile(zip);
await writeFile(zip+'.sha256',digest(zipBytes)+'  '+path.basename(zip)+'\n','utf8');
const info={zip,bytes:zipBytes.length,sha256:digest(zipBytes),packageDir,runtime:manifest.runtime,files:manifest.files.length};await writeFile(path.join(output,'latest-package.json'),JSON.stringify(info,null,2),'utf8');console.log(JSON.stringify(info,null,2));
