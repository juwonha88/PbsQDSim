import{readFile,writeFile}from'node:fs/promises';import assert from'node:assert/strict';
import{noiseFromGains}from'../../../core/local.mjs';import{compute}from'../../../service.mjs';import{chart}from'../../graph_validation/svg.mjs';
const H=new URL('./',import.meta.url),ref=JSON.parse(await readFile(new URL('reference.json',H)));
const checks=ref.cases.map(c=>({...c,points:c.points.map(p=>{const predicted=noiseFromGains(p.M,1+c.k*(p.M-1)).Fe,pixelError=(predicted-p.F)*(c.axes.yBottom-c.axes.yTop)/(c.axes.yMax-c.axes.yMin),tolerance=p.halfWidthPixels+3;return{...p,predicted,pixelError,tolerance,pass:Math.abs(pixelError)<=tolerance};})}));
for(const c of checks){c.passCount=c.points.filter(p=>p.pass).length;c.status=c.points.length>=3&&c.passCount===c.points.length?'within_graphical_envelope':'not_reproduced_or_insufficient_reference';}
const presets=[];
for(const fig of ['2e','3e']){
 const cs=checks.filter(c=>c.figure===fig),validated=cs.filter(c=>c.status==='within_graphical_envelope').sort((a,b)=>a.k-b.k);
 const gainMax=fig==='2e'?40:80,yMax=fig==='2e'?8:16;
 const input={model:'paper_figure',kind:'noise',gainMin:1,gainMax,points:401,branches:validated.map(c=>({name:'McIntyre k='+c.k,k:c.k})),plot:{title:'High Gain Fig.'+fig+': local reference only',xLabel:'Electron multiplication M',yLabel:'Excess noise F',xMin:1,xMax:gainMax,yMin:1,yMax,legendRight:true}};
 if(validated.length){const r=compute(input);assert.equal(r.series.length,validated.length);presets.push({id:'high_gain_fig'+fig+'_reference',title:'High Gain · Fig.'+fig+' · McIntyre reference only',available:true,scope:'reference-only',sourceDOI:'10.1364/OPTICA.476963',validatedPoints:validated.reduce((s,c)=>s+c.points.length,0),sourceImage:'high_gain_attempt/fig'+fig+'-source.png',note:'Only the mathematical local McIntyre reference curves are reproduced; measured PIN/SACM low noise, Si/InP comparison data and RPL material physics are not reproduced.',input});await writeFile(new URL('fig'+fig+'-calculated.svg',H),chart({...input.plot,series:r.series}));}
}
await writeFile(new URL('comparison.json',H),JSON.stringify({fittingPerformed:false,criterion:'Measured half-stroke + 3 source axis/centre pixels; not experimental confidence limits',checks},null,2));
await writeFile(new URL('candidate-presets.json',H),JSON.stringify(presets,null,2));
console.log(JSON.stringify(checks.map(c=>({id:c.id,count:c.points.length,pass:c.passCount,maxPixels:Math.max(...c.points.map(p=>Math.abs(p.pixelError))),status:c.status})),null,2));
