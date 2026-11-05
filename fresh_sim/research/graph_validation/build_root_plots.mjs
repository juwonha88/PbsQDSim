import {readFile,writeFile} from 'node:fs/promises';
import {chart} from './svg.mjs';
const root=new URL('./',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const gan=await read('gan_partI/comparison.json');
const palette=['#c2272d','#2854a1','#138246','#82289c'];
for(const f of gan.figures){
 const series=f.curves.flatMap((c,i)=>{
  const key=c.carrier==='electron'?'alpha':'beta',color=palette[i];
  return[{label:c.name,color,rows:c.calculated.coefficients.map(r=>({x:1e9/r.field,y:r[key]/100}))},
         {color,dots:true,rows:c.rows.filter((_,i)=>i%10===0).map(r=>({x:r.inverseField,y:r.coefficientCm}))}];
 });
 await writeFile(new URL(`gan_partI/${f.id}-simulation.svg`,root),chart({title:`GaN Part I ${f.id}: core lines / source dots`,xLabel:'Inverse field [1e-7 cm/V]',yLabel:'Ionization coefficient [1/cm]',xMin:2.5,xMax:5.5,yMin:100,yMax:1e5,logY:true,legendRight:true,series}));
}
const review=await read('review/comparison.json');
const series=review.curves.map(c=>({label:`k=${c.k}`,rows:c.calculated.map(r=>({x:r.M,y:r.F}))}));
await writeFile(new URL('review/fig5a-simulation.svg',root),chart({title:'Review Fig.5(a): local noise curves only',xLabel:'Electron multiplication M',yLabel:'Excess noise F',xMin:1,xMax:10,yMin:1,yMax:5,logX:true,series}));
const inas=await read('inas/comparison.json');
for(const [id,title,cases,xMin,xMax,yMin,yMax,xLabel,yLabel,logY] of [
 ['fig9','InAs Fig.9: published coefficient parameterization',inas.cases.filter(c=>c.quantity==='alpha_cm_inverse'),0,2,100,1e5,'Inverse field [1e-4 cm/V]','alpha [1/cm]',true],
 ['fig10','InAs Fig.10: nominal-width approximation',inas.cases.filter(c=>c.quantity==='Me_minus_one'),0,6,.01,100,'Field [1e4 V/cm]','Multiplication minus one',true],
 ['fig7','InAs Fig.7: local k=0 reference only',inas.cases.filter(c=>c.quantity==='Fe'),1,20,1,3.5,'Multiplication M','Excess noise F',false]
]){
 const lines=cases.flatMap((c,i)=>[{label:(c.structure??c.quantity)+' : core line / source dots',color:palette[i],rows:(c.calculated??c.points).map(p=>({x:p.x,y:p.predicted}))},{dots:true,color:'#202830',rows:c.points.map(p=>({x:p.x,y:p.reference}))}]);
 await writeFile(new URL(`inas/${id}-simulation.svg`,root),chart({title,xLabel,yLabel,xMin,xMax,yMin,yMax,logY,series:lines}));
}
const gain=await read('gan_partII/gain_source_field_comparison.json');
await writeFile(new URL('gan_partII/fig7-simulation.svg',root),chart({title:'GaN Part II Fig.7: conditional on source E(x)',xLabel:'Reverse bias [V]',yLabel:'Electron multiplication',xMin:50,xMax:100,yMin:1,yMax:100,logY:true,series:[{label:'Source recurrence line (no MC marker outlines)',color:'#707070',rows:gain.sourceGainCurve.map(p=>({x:p.voltageV,y:p.M}))},{label:'Current core: 3 source-field conditions only',color:'#c2272d',dots:true,rows:gain.cases.map(c=>({x:c.reverseBiasV,y:c.result.probe.M}))}]}));
await writeFile(new URL('gan_partII/fig1-supplied-field.svg',root),chart({title:'Supplied source E(x): no Poisson-Fermi recomputation',xLabel:'Position [um]',yLabel:'Electric field [kV/cm]',xMin:0,xMax:.46,yMin:0,yMax:4500,series:gain.cases.map((c,i)=>({label:`${c.reverseBiasV} V`,color:palette[i],rows:c.input.fieldProfile.map(p=>({x:p.x*1e6,y:p.field/1e5}))}))}));
