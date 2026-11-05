// Independent source-raster digitization. This file imports no simulation core
// and contains no ionization parameterization or modeled gain/noise formula.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readGray,verticalRuns} from './png-gray.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const source=JSON.parse(fs.readFileSync(path.join(here,'source/manifest.json'),'utf8'));
const files={alpha:'page-06-image-01.png',gain:'page-07-image-01.png',noise:'page-05-image-01.png'};
const images=Object.fromEntries(Object.entries(files).map(([key,file])=>[key,readGray(path.join(here,'source',file))]));
const calibrations={
 alpha:{x:{kind:'linear',pixel0:247,value0:0,pixel1:1809,value1:2,unit:'inverse field in 1e-4 cm/V'},y:{kind:'log10',pixel0:1146,value0:100,pixel1:455,value1:10000,unit:'1/cm'}},
 gain:{x:{kind:'linear',pixel0:406,value0:0,pixel1:1540,value1:6,unit:'field in 1e4 V/cm'},y:{kind:'log10',pixel0:590,value0:1,pixel1:28,value1:100,unit:'M-1'}},
 noise:{x:{kind:'linear',pixel0:521,value0:5,pixel1:1642,value1:20,unit:'M'},y:{kind:'linear',pixel0:1064,value0:1,pixel1:27,value1:3.5,unit:'F'}}
};
function axisFromPixel(p,a){const t=(p-a.pixel0)/(a.pixel1-a.pixel0);return a.kind==='log10'?10**(Math.log10(a.value0)+t*Math.log10(a.value1/a.value0)):a.value0+t*(a.value1-a.value0);}
function pixelFromX(v,a){return a.pixel0+(v-a.value0)/(a.value1-a.value0)*(a.pixel1-a.pixel0);}
const selections=[
 {id:'fig9_alpha_parameterization',image:'alpha',pdfPage:6,figure:9,quantity:'alpha_cm_inverse',scope:'published parameterized solid line; clean visible subset only',
  samples:[[.55,540,557],[.65,562,579],[.75,581,598],[.85,599,616],[.95,614,631],[1.05,630,647],[1.15,644,661],[1.25,658,675],[1.35,671,685]]},
 {id:'fig10_P1_nominal_width',image:'gain',pdfPage:7,figure:10,quantity:'Me_minus_one',structure:'P1',scope:'nominal-width approximation versus published modeled line; actual W(V) missing',
  samples:[[1,807,823],[1.5,730,746],[2,680,695],[2.5,643,658],[3,617,632],[5,552,567]]},
 {id:'fig10_P2_nominal_width',image:'gain',pdfPage:7,figure:10,quantity:'Me_minus_one',structure:'P2',scope:'nominal-width approximation versus published modeled line; actual W(V) missing',
  samples:[[1.2,588,602],[1.7,527,541],[2.2,485,499],[2.7,452,466],[3.1,429,443]]},
 {id:'fig10_P3_nominal_width',image:'gain',pdfPage:7,figure:10,quantity:'Me_minus_one',structure:'P3',scope:'nominal-width approximation versus published modeled line; actual W(V) missing',
  samples:[[1,544,557],[1.5,431,449],[2.5,312,327],[2.7,294,310],[3.2,252,268],[3.5,230,245],[4.2,184,199],[4.7,154,169]]},
 {id:'fig7_local_k0_reference',image:'noise',pdfPage:5,figure:7,quantity:'Fe',scope:'local k=0 mathematical reference, not InAs measured noise',
  samples:[[4,743,759],[6,713,724],[8,694,705],[10,685,696],[12,678,689],[14,672,683],[16,669,680],[18,665,676]]}
];
const cases=selections.map(s=>{
 const calibration=calibrations[s.image],file=files[s.image],image=images[s.image];
 const points=s.samples.map(([requestedX,lo,hi])=>{
  const xPixel=Math.round(pixelFromX(requestedX,calibration.x));
  const runs=verticalRuns(image,xPixel,lo,hi);
  if(runs.length!==1||runs[0].from===lo||runs[0].to===hi)throw Error(`${s.id}: ROI ambiguous or truncated at x=${requestedX}: ${JSON.stringify(runs)}`);
  const r=runs[0],radius=r.width/2+2+1;
  const yy=[axisFromPixel(r.center-radius,calibration.y),axisFromPixel(r.center+radius,calibration.y)];
  return{x:axisFromPixel(xPixel,calibration.x),requestedX,xLow:axisFromPixel(xPixel-2,calibration.x),xHigh:axisFromPixel(xPixel+2,calibration.x),
   reference:axisFromPixel(r.center,calibration.y),referenceLow:Math.min(...yy),referenceHigh:Math.max(...yy),
   xPixel,yPixel:r.center,lineWidthPixels:r.width,yRadiusPixels:radius,xRadiusPixels:2,selectionROI:{x:xPixel,yMin:lo,yMax:hi}};
 });
 return{id:s.id,quantity:s.quantity,structure:s.structure??null,scope:s.scope,pdfPage:s.pdfPage,figure:s.figure,
  sourceImage:'source/'+file,sourceImageSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(here,'source',file))).digest('hex'),calibration,points};
});
const output={source:{file:source.source,sha256:source.sha256,doi:'10.1109/TED.2010.2058330'},
 method:'Manual source-only series/ROI selection followed by foreground run centre extraction from unchanged embedded raster. No model, fitting, or material parameterization is imported.',
 polarity:'Embedded image has white foreground/black background due to PDF image Decode inversion; source pixel geometry is unchanged.',
 uncertaintyPolicy:{axisCalibrationPixels:2,centreSelectionPixels:1,lineHalfWidth:'measured foreground width / 2',horizontalPixels:2,
  interpretation:'Conservative graphical sensitivity envelope, not measurement error or statistical confidence interval. Rules fixed before model comparison.'},
 excludedRegions:'Dense markers/intersections that hide the solid curve were excluded; this is not digitization of the full experimental point sets.',cases};
fs.writeFileSync(path.join(here,'reference_points.json'),JSON.stringify(output,null,2));
console.log(cases.map(c=>`${c.id}: ${c.points.length} independently digitized points`).join('\n'));
