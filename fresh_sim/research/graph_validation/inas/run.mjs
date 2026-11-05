// Node-only rerun: fixed paper inputs + independently digitized source points.
// No fitting, external data, scientific parameter defaults, or core changes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {coefficientParameters,coefficient,multiplication} from '../../../core/local.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const input=JSON.parse(fs.readFileSync(path.join(here,'input.json'),'utf8'));
const reference=JSON.parse(fs.readFileSync(path.join(here,'reference_points.json'),'utf8'));
const electron=coefficientParameters(input.electron,'paper electron');
function predict(c,x){
 if(c.quantity==='alpha_cm_inverse')return coefficient(1e6/x,electron)/100;
 if(c.quantity==='Me_minus_one'){
  const structure=input.structures.find(s=>s.id===c.structure);
  return multiplication(coefficient(x*1e6,electron),input.holeCoefficient_per_m,structure.nominalWidth_m).Me-1;
 }
 if(c.quantity==='Fe'){
  const W=input.structures.find(s=>s.id===input.noiseReference.widthStructure).nominalWidth_m;
  return multiplication(Math.log(x)/W,input.holeCoefficient_per_m,W).Fe;
 }
 throw Error('Unsupported reference quantity');
}
function axisPixel(value,a){const t=a.kind==='log10'?Math.log10(value/a.value0)/Math.log10(a.value1/a.value0):(value-a.value0)/(a.value1-a.value0);return a.pixel0+t*(a.pixel1-a.pixel0);}
const cases=reference.cases.map(c=>{
 const points=c.points.map(p=>{
  const predicted=predict(c,p.x),pixel=axisPixel(predicted,c.calibration.y);
  const horizontal=Math.max(Math.abs(axisPixel(predict(c,p.xLow),c.calibration.y)-pixel),Math.abs(axisPixel(predict(c,p.xHigh),c.calibration.y)-pixel));
  const pixelError=pixel-p.yPixel,pixelTolerance=p.yRadiusPixels+horizontal;
  const row={...p,predicted,relativeError:(predicted-p.reference)/p.reference,pixelError,pixelTolerance,withinEnvelope:Math.abs(pixelError)<=pixelTolerance};
  if(c.quantity==='Me_minus_one')row.impliedWidthDiagnostic_m=Math.log1p(p.reference)/coefficient(p.x*1e6,electron);
  return row;
 });
 const passCount=points.filter(p=>p.withinEnvelope).length;
 let status=passCount===points.length?'pixel_consistent':'outside_pixel_envelope';
 if(c.quantity==='Me_minus_one')status=passCount===points.length?'pixel_consistent_nominal_width_approximation':'nominal_width_does_not_reproduce_published_curve';
 return{id:c.id,quantity:c.quantity,structure:c.structure,scope:c.scope,status,referenceDataKind:c.quantity==='Fe'?'published_local_reference_line':'published_parameterization_or_modeled_line',
  calibration:c.calibration,sourceImage:c.sourceImage,sourceImageSHA256:c.sourceImageSHA256,
  metrics:{count:points.length,passCount,withinPixelEnvelope:passCount===points.length,maxAbsRelativeError:Math.max(...points.map(p=>Math.abs(p.relativeError))),meanAbsRelativeError:points.reduce((s,p)=>s+Math.abs(p.relativeError),0)/points.length,maxAbsPixelError:Math.max(...points.map(p=>Math.abs(p.pixelError)))},points,
  calculated:(()=>{const [lo,hi]=c.quantity==='alpha_cm_inverse'?[1e6/input.applicabilityFieldRange_V_m[1],1e6/input.applicabilityFieldRange_V_m[0]]:c.quantity==='Me_minus_one'?[input.applicabilityFieldRange_V_m[0]/1e6,input.applicabilityFieldRange_V_m[1]/1e6]:[1,20];return Array.from({length:301},(_,i)=>{const x=lo+(hi-lo)*i/300;return{x,predicted:predict(c,x)};});})()};
});
const report={source:reference.source,generatedUtc:new Date().toISOString(),fittingPerformed:false,input,
 inputSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(here,'input.json'))).digest('hex'),
 referenceSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(here,'reference_points.json'))).digest('hex'),
 coreSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(here,'../../../core/local.mjs'))).digest('hex'),
 uncertaintyPolicy:reference.uncertaintyPolicy,cases,
 experimentalNoise:{status:'not_reproduced',reason:'Measured InAs F<2 requires nonlocal path/energy-history information and clean injection. The paper does not specify a unique complete InAs enabled-hazard/dead-space model. Fig7 local k=0 line is only a mathematical reference.'},
 limitations:[
  'Digitized line points were extracted from the original source raster without importing the core or the paper parameterization. These are not independent experimental holdout measurements.',
  'Fig9 is a reproduction of the published fitted parameterization curve. Selected clean points cover only a visible subset of the stated 6–50 kV/cm applicability range.',
  'Fig10 is M(E)-1 on a log axis, not M(V). Nominal SIMS widths are used without fitting. The original bias-dependent total depletion widths from SIMS modeling are not numerically supplied.',
  'Graphical uncertainty combines measured line half-width, two-pixel axis calibration and one-pixel centre selection; horizontal two-pixel uncertainty is propagated. It is not an experimental confidence interval.',
  'No hole-law shape parameters are invented: beta=0 is supplied directly to the core multiplication function, as assumed by the paper.',
  'No fit or adjustment to A, Ecrit, exponent, width, pixel calibration, or expected values is performed by this runner.'
 ]};
fs.writeFileSync(path.join(here,'comparison.json'),JSON.stringify(report,null,2));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1110" viewBox="0 0 1200 1110"><rect width="1200" height="1110" fill="white"/><style>text{font-family:Arial,sans-serif;fill:#172334} .small{font-size:11px} .tick{font-size:10px}</style><text x="30" y="30" font-size="21">InAs paper: fixed-input core versus independently digitized curves</text><text x="30" y="52" class="small">Blue: current core, no fitting. Black: published curve samples. Orange: source-pixel sensitivity envelope.</text>';
for(let index=0;index<cases.length;index++){
 const c=cases[index],left=30+(index%2)*590,top=85+Math.floor(index/2)*330,w=510,h=235;
 const xmin=Math.min(...c.points.map(p=>p.xLow)),xmax=Math.max(...c.points.map(p=>p.xHigh));
 const log=c.calibration.y.kind==='log10',tr=v=>log?Math.log10(v):v;
 let ymin=Math.min(...c.points.flatMap(p=>[tr(p.referenceLow),tr(p.predicted)])),ymax=Math.max(...c.points.flatMap(p=>[tr(p.referenceHigh),tr(p.predicted)]));const pad=(ymax-ymin)*.12;ymin-=pad;ymax+=pad;
 const X=x=>left+52+(x-xmin)/(xmax-xmin)*w,Y=y=>top+40+h-(tr(y)-ymin)/(ymax-ymin)*h;
 svg+=`<text x="${left}" y="${top}" font-size="15">${esc(c.id)}</text><text x="${left}" y="${top+17}" class="small">${esc(c.status)}; ${c.metrics.passCount}/${c.metrics.count} within graphical envelope</text>`;
 for(let j=0;j<5;j++){const f=j/4,x=xmin+f*(xmax-xmin),ty=ymin+f*(ymax-ymin),yv=log?10**ty:ty;svg+=`<path d="M${X(x)} ${top+40}V${top+40+h}" stroke="#e5e9ef"/><text x="${X(x)}" y="${top+40+h+16}" text-anchor="middle" class="tick">${x.toPrecision(3)}</text><path d="M${left+52} ${Y(yv)}H${left+52+w}" stroke="#e5e9ef"/><text x="${left+46}" y="${Y(yv)+3}" text-anchor="end" class="tick">${yv.toPrecision(3)}</text>`;}
 let d='';for(let j=0;j<=150;j++){const x=xmin+(xmax-xmin)*j/150;d+=`${j?'L':'M'}${X(x).toFixed(3)},${Y(predict(c,x)).toFixed(3)}`;}svg+=`<path d="${d}" fill="none" stroke="#1764c0" stroke-width="2"/>`;
 for(const p of c.points)svg+=`<path d="M${X(p.x)} ${Y(p.referenceLow)}V${Y(p.referenceHigh)}M${X(p.xLow)} ${Y(p.reference)}H${X(p.xHigh)}" stroke="#c88220" stroke-width="1.5"/><circle cx="${X(p.x)}" cy="${Y(p.reference)}" r="3" fill="#172334"/>`;
 svg+=`<text x="${left+52+w/2}" y="${top+40+h+33}" text-anchor="middle" class="small">${esc(c.calibration.x.unit)}</text><text transform="translate(${left+10},${top+40+h/2}) rotate(-90)" text-anchor="middle" class="small">${esc(c.calibration.y.unit)}${log?' (log scale)':''}</text>`;
}
svg+='<text x="630" y="780" font-size="17">Interpretation</text><text x="630" y="810" class="small">Fig9: published parameterization, not independent experiment.</text><text x="630" y="835" class="small">Fig10: nominal widths; original W(V) is not supplied.</text><text x="630" y="860" class="small">Fig7: local k=0 reference only.</text><text x="630" y="885" class="small">Measured InAs nonlocal excess noise is not reproduced.</text><text x="630" y="910" class="small">See comparison.json and report.md for scope and failures.</text></svg>';
fs.writeFileSync(path.join(here,'overlay.svg'),svg);
console.log(JSON.stringify({report:'comparison.json',plot:'overlay.svg',cases:cases.map(c=>({id:c.id,status:c.status,...c.metrics}))},null,2));
