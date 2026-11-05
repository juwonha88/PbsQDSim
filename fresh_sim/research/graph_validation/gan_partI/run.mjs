import {readFile,writeFile} from 'node:fs/promises';
import {compute} from '../../../service.mjs';
const here=new URL('./',import.meta.url),source=JSON.parse(await readFile(new URL('source-curves.json',here),'utf8'));
const parameters={GammaA:{electron:{A:2.0496e8,Ecrit:1.27e9,exponent:1.07},hole:{A:2.0415e8,Ecrit:9.141e8,exponent:1.41}},GammaM:{electron:{A:1.127e8,Ecrit:1.132e9,exponent:1},hole:{A:1.514e8,Ecrit:8.179e8,exponent:1.615}}};
const quantile=(a,q)=>[...a].sort((x,y)=>x-y)[Math.ceil(q*a.length)-1];
const figures=[];
for(const fig of source.figures){
 const curves=[];
 for(const curve of fig.curves){
  const input={model:'coefficients',...parameters[curve.direction],fieldMin:1e9/5.5,fieldMax:4e8,probeField:4e8,points:401};
  const calculated=compute(input);
  const rows=curve.rows.map(row=>{const r=compute({...input,probeField:row.fieldV_m}),simulatedCm=r.probe[curve.carrier==='electron'?'alpha':'beta']/100,logError=Math.log10(simulatedCm/row.coefficientCm),axisErrorPt=Math.abs(logError)*(fig.axis[3]-fig.axis[2])/3;return{...row,simulatedCm,relativeError:simulatedCm/row.coefficientCm-1,logError,axisErrorPt};});
  const maxAxisErrorPt=Math.max(...rows.map(r=>r.axisErrorPt)),p95AxisErrorPt=quantile(rows.map(r=>r.axisErrorPt),.95),passed=maxAxisErrorPt<=source.criterion.maximumAxisErrorPt&&p95AxisErrorPt<=source.criterion.p95AxisErrorPt;
  curves.push({...curve,input,calculated,rows,metrics:{maxAxisErrorPt,p95AxisErrorPt,maxRelativeError:Math.max(...rows.map(r=>Math.abs(r.relativeError))),passed}});
 }
 figures.push({...fig,curves});
}
await writeFile(new URL('comparison.json',here),JSON.stringify({source,figures},null,2));
console.log(JSON.stringify(figures.map(f=>({figure:f.id,curves:f.curves.map(c=>({curve:c.name,...c.metrics}))})),null,2));
