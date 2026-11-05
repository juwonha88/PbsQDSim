// Current public source-only calculations; manufactured inputs live only under tests/.
import {writeFile,mkdir} from 'node:fs/promises';
import {examples,exampleInfo} from '../examples.mjs';
import {execute} from '../service.mjs';
const directory=new URL('./paper_example_results/',import.meta.url);
await mkdir(directory,{recursive:true});
const results={};
for(const [model,input] of Object.entries(examples()))results[model]=await execute(input,{persist:false});
await writeFile(new URL('results.json',directory),JSON.stringify({sourceInfo:exampleInfo(),results},null,2));
console.log('Source-only coefficient/path/sweep results written; historical method_figures are superseded.');
