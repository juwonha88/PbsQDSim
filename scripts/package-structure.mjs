import {readFile,writeFile,mkdir} from 'node:fs/promises'
const output=new URL('../output/presentation/',import.meta.url)
await mkdir(output,{recursive:true})
await writeFile(new URL('QD-Structure-Builder.html',output),await readFile(new URL('../frontend/dist-structure/index.html',import.meta.url)))
console.log('Updated standalone QD-Structure-Builder.html; other presentation files preserved')
