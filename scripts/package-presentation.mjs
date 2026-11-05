import { readFile, writeFile, mkdir, copyFile, access } from 'node:fs/promises'
const source=await readFile(new URL('../frontend/dist/index.html',import.meta.url),'utf8')
const output=new URL('../output/presentation/',import.meta.url)
await mkdir(output,{recursive:true})
try {
  await access(new URL('QD-Simulator-v03.html',output))
} catch {
  try { await copyFile(new URL('QD-Simulator.html',output),new URL('QD-Simulator-v03.html',output)) } catch(error) { if(error.code!=='ENOENT')throw error }
}
await writeFile(new URL('QD-Device-Simulator.html',output),source.replace('<title>QD Simulator</title>','<title>QD Device Simulator</title>'))
for(const name of ['QD-Simulator.html','Research-Workbench.html']) await writeFile(new URL(name,output),source)
if (process.argv.includes('--include-structure')) try {
  const builder=await readFile(new URL('../frontend/dist-structure/index.html',import.meta.url))
  await writeFile(new URL('QD-Structure-Builder.html',output),builder)
} catch (error) {
  if(error.code!=='ENOENT')throw error
  console.log('Standalone structure build not found; existing builder preserved. Run build-structure.cmd to update it.')
}
console.log('Packaged simulator; standalone structure build preserved separately')
