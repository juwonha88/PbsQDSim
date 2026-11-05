import {readFile,writeFile} from 'node:fs/promises';
import {noiseFromGains} from '../../../core/local.mjs';
const here=new URL('./',import.meta.url),source=JSON.parse(await readFile(new URL('source-curves.json',here),'utf8'));
const curves=source.curves.map(c=>{
 const at=M=>noiseFromGains(M,1+c.k*(M-1)).Fe;
 const rows=c.rows.map(r=>{const simulated=at(r.M);return{...r,simulated,axisErrorPt:Math.abs(simulated-r.F)*(source.axis[3]-source.axis[2])/4};});
 const errors=rows.map(r=>r.axisErrorPt).sort((a,b)=>a-b),max=errors.at(-1),p95=errors[Math.ceil(.95*errors.length)-1];
 return{...c,rows,calculated:Array.from({length:301},(_,i)=>{const M=1+9*i/300;return{M,F:at(M)};}),metrics:{maxAxisErrorPt:max,p95AxisErrorPt:p95,passed:max<=source.criterion.maxAxisErrorPt&&p95<=source.criterion.p95AxisErrorPt}};
});
await writeFile(new URL('comparison.json',here),JSON.stringify({source,curves},null,2));
console.log('Review Fig5a:',curves.filter(c=>c.metrics.passed).length+'/'+curves.length,'graphical agreements; no geometry invented');
