// Conditional gain comparison using the ORIGINAL Figure 1 field profiles (Ref.5 device).
// Does not solve Poisson-Fermi, invent a multiplication width, or use E=V/W.
import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';
import{runNonlocal}from'../../../core/nonlocal.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const fieldDrawings=JSON.parse(fs.readFileSync(path.join(HERE,'page3_drawings.json'))),gainDrawings=JSON.parse(fs.readFileSync(path.join(HERE,'page9_drawings.json')));
const calibration={field:{xZeroPt:343.8320007324219,x046UmPt:532.323974609375,yZeroPt:255.62701416015625,y4000kVcmPt:129.5009765625},gain:{x20VPt:81.65399932861328,x100VPt:284.3380126953125,yGain1Pt:238.09002685546875,yGain10Pt:145.90802001953125}};
const enabled={electron:{A:6.138e7,Ecrit:6.656e8,exponent:1.562,thresholdEv:3.5},hole:{A:4.181e8,Ecrit:1.181e9,exponent:1.244,thresholdEv:3.5}};
function gainSegments(){
 // PyMuPDF merges red open-circle MC markers (76 cubic segments) and the red
 // recurrence line (19 straight segments) into drawing 44. Curves are marker
 // circumferences, not the recurrence curve, and must never be averaged in.
 return gainDrawings.find(d=>d.seqno===44).items.filter(item=>item[0]==='l').map(item=>[item[1],item[2]]);
}
const sourceGain=gainSegments(),g=calibration.gain;
function referenceGain(voltage){const px=g.x20VPt+(voltage-20)/80*(g.x100VPt-g.x20VPt),ys=[];for(const[a,b]of sourceGain){if(px<Math.min(a[0],b[0])||px>Math.max(a[0],b[0])||a[0]===b[0])continue;const t=(px-a[0])/(b[0]-a[0]);ys.push(a[1]+t*(b[1]-a[1]))}if(!ys.length)throw Error('Missing Fig.7 red recurrence curve at '+voltage);const py=ys.reduce((a,b)=>a+b,0)/ys.length;return{M:10**((g.yGain1Pt-py)/(g.yGain1Pt-g.yGain10Pt)),pagePoint:{x:px,y:py}}}
const cases=[];
for(const[voltage,seqno]of[[80,66],[88,68],[96,69]]){
 const drawing=fieldDrawings.find(d=>d.seqno===seqno),points=drawing.items.flatMap(item=>item[0]==='l'?[item[1],item[2]]:[]),unique=new Map();
 for(const[x,y]of points){const values=unique.get(x)??[];values.push(y);unique.set(x,values)}
 const f=calibration.field,profile=[...unique].sort(([a],[b])=>a-b).map(([x,ys])=>({x:(x-f.xZeroPt)/(f.x046UmPt-f.xZeroPt)*.46e-6,field:(f.yZeroPt-ys.reduce((a,b)=>a+b,0)/ys.length)/(f.yZeroPt-f.y4000kVcmPt)*4000*1e5}));
 // Printed axis endpoints differ from source stroke center by < half stroke width.
 // Endpoint anchoring is a digitization rule, not an added warm-up or multiplication width.
 const rawLastX=profile.at(-1).x;profile[0].x=0;profile.at(-1).x=.46e-6;
 const input={model:'nonlocal',fieldProfile:profile,...enabled,injection:{kind:'electron'},gridPoints:voltage===96?801:201,refine:true,relativeTolerance:.005,residualTolerance:1e-8};
 const result=runNonlocal(input),reference=referenceGain(voltage),fieldUncertainty=drawing.width/2/(f.yZeroPt-f.y4000kVcmPt)*4000*1e5;
 const fieldSensitivity=[-1,1].map(sign=>{const r=runNonlocal({...input,fieldProfile:profile.map(point=>({...point,field:Math.max(0,point.field+sign*fieldUncertainty)}))});return{offsetV_m:sign*fieldUncertainty,status:r.status,M:r.probe?.M??null,gridChange:r.diagnostics?.relativeGridChange}});
 const yScale=g.yGain1Pt-g.yGain10Pt,xScale=(g.x100VPt-g.x20VPt)/80,halfGainStroke=.5*gainDrawings.find(d=>d.seqno===44).width;
 const left=referenceGain(voltage-.01),right=referenceGain(voltage+.01),slope=(Math.log10(right.M)-Math.log10(left.M))/.02;
 const logTolerance=halfGainStroke/yScale+Math.abs(slope)*halfGainStroke/xScale;
 const withinStroke=result.probe?.M!==null&&Math.abs(Math.log10(result.probe?.M/reference.M))<=logTolerance;
 cases.push({reverseBiasV:voltage,sourceField:{pdfPage:3,figure:'Fig.1',drawingSeqno:seqno,style:drawing.dashes,rawLastX,anchoredLastX:.46e-6,coordinateUnit:'um',fieldUnit:'kV/cm',halfStrokeUncertaintyV_m:fieldUncertainty,endpointRule:'anchor source curve endpoint to printed 0.46 um axis endpoint; shift within half source stroke',baselineRule:'retain source centerline value; no arbitrary flattening or field correction'},reference:{...reference,pdfPage:9,figure:'Fig.7 red recurrence curve, Ref.5 device',drawingSeqno:44},input,result,fieldSensitivity,comparison:{status:result.status,modelGain:result.probe?.M??null,sourceGain:reference.M,relativeDifference:result.probe?.M?result.probe.M/reference.M-1:null,sourceLog10StrokeTolerance:logTolerance,withinOutputStrokeTolerance:withinStroke,verdict:result.status!=='converged'?'numerical_grid_not_converged':withinStroke?'within_source_output_stroke':'outside_source_output_stroke'},scope:'conditional on vector-digitized Fig.1 source fields; original Poisson-Fermi and incomplete ionization not recomputed'});
}
const sourceGainCurve=sourceGain.flatMap(pair=>pair.map(point=>({voltageV:20+(point[0]-g.x20VPt)/(g.x100VPt-g.x20VPt)*80,M:10**((g.yGain1Pt-point[1])/(g.yGain1Pt-g.yGain10Pt))})));
const output={source:'GaN Part II, Fig.1 Ref.5 fields and Fig.7 Ref.5 red recurrence curve',calibration,physicalInputs:{enabledSI:enabled,fieldDomainM:[0,.46e-6],reverseBiasV:[80,88,96]},numericalSettings:{sourceRecurrenceLineSegments:19,excludedCubicMCCircleSegments:76,coarseFineByVoltage:{80:[201,401],88:[201,401],96:[801,1601]},relativeTolerance:.005,residualTolerance:1e-8},criterion:'Output source half stroke propagated in log10(M) and x voltage, only after numerical grid convergence. Field half-stroke uniform offsets are a sensitivity envelope, not statistical confidence.',sourceGainCurve,cases};
fs.writeFileSync(path.join(HERE,'gain_source_field_comparison.json'),JSON.stringify(output,null,2));
console.log(JSON.stringify(cases.map(c=>({V:c.reverseBiasV,...c.comparison,totalFieldDrop:c.result.totalVoltage,gridChange:c.result.diagnostics?.relativeGridChange})),null,2));
