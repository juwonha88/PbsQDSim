// Illustrative laws explicitly authorized by the user's 2026-11-10 request.
// No PbS/P3HT/N2200/FPA-S parameter calibration or Nature reproduction claim.
import {writeFile,mkdir} from 'node:fs/promises';
import {execute} from '../../service.mjs';
const dir=new URL('./',import.meta.url);await mkdir(dir,{recursive:true});
const electron={A:2e6,Ecrit:4e7,exponent:1.5,thresholdEv:1.2};
const hole={A:2e5,Ecrit:4e7,exponent:1.5,thresholdEv:1.2};
const requests=[],rows=[];
for(const widthM of [400e-9,800e-9])for(const fieldVpm of [1e7,2e7,3e7,4e7]){
 const input={model:'branching',backend:'law',fieldProfile:[{x:0,field:fieldVpm},{x:widthM,field:fieldVpm}],electron,hole,injection:{kind:'generation'},generationProfile:[{x:0,weight:1},{x:widthM,weight:1}],gridPoints:201,refine:true,relativeTolerance:1e-3,maxIterations:2000,iterationTolerance:1e-10,residualTolerance:1e-10,provenance:'ASSUMED pedagogical effective law, 2026-11-10. NOT measured PbS/FPA-S/P3HT/N2200 constants. NOT Nature paper reproduction. Uniform internal generation and complete collection; no trapping/hopping/contact/thermal dynamics.'};
 const request={operation:'recurrence',input};requests.push(request);const r=await execute(request,{persist:true});
 if(r.status!=='converged'||!Number.isFinite(r.probe?.M))throw Error('Scenario numerical convergence failed');
 rows.push({widthM,fieldVpm,activeLayerVoltageV:widthM*fieldVpm,status:r.status,M:r.probe.M,request,diagnostics:r.diagnostics,run:r.run});
}
const off=structuredClone(requests.at(-1));off.input.electron.A=0;off.input.hole.A=0;const offResult=await execute(off,{persist:true});
if(Math.abs(offResult.probe.M-1)>1e-10)throw Error('II-off fixture failed');
const nature=[{ligand:'EthaneDT',dNm:3.86,n:152,VBR:12.7,EthEv:.437,ai:.13,anPerNm:.25,ae:.5,m:3.7,Mtable:1.364,pbar:.792},{ligand:'PropaneDT',dNm:4.06,n:144,VBR:21.3,EthEv:.224,ai:.13,anPerNm:.18,ae:.5,m:3.7,Mtable:2.366,pbar:.452},{ligand:'PentaneDT',dNm:4.30,n:136,VBR:25.2,EthEv:.189,ai:.13,anPerNm:.17,ae:.5,m:3.7,Mtable:3.629,pbar:.285}].map(r=>({...r,Mliteral:r.ai*Math.exp(-r.EthEv)*r.VBR/(1-(1/r.VBR)**r.m),log10Jliteral_mA_cm2:Math.log10(r.ae)+r.n*(Math.log10(r.Mtable)-r.anPerNm*r.dNm/Math.LN10+Math.log10(r.pbar))}));
await writeFile(new URL('scenario_results.json',dir),JSON.stringify({classification:'ASSUMPTION_ONLY_NOT_MATERIAL_VALIDATION',law:{electron,hole},rows,iiOff:{M:offResult.probe.M,status:offResult.status,run:offResult.run},natureLiteralAudit:{source:'DOI 10.1038/s41565-024-01831-x SI PDF pp.33,35,36; printed numbers only, no dimensional endorsement',j0_mA_cm2:1,rows:nature},limitations:['No measured material parameter set.','Current Γ-mesh failure is not repaired or used by this law calculation.','Numerical convergence is not evidence for physical avalanche.','Nature SI literal calculation is an audit, not paper simulation reproduction.']},null,2));
await writeFile(new URL('assumed_800nm_32V.request.json',dir),JSON.stringify(requests.at(-1),null,2));
await writeFile(new URL('scenario_summary.csv',dir),'width_nm,field_V_m,active_layer_voltage_V,status,M\n'+rows.map(r=>[r.widthM*1e9,r.fieldVpm,r.activeLayerVoltageV,r.status,r.M].join(',')).join('\n')+'\n');
console.log(JSON.stringify({rows:rows.map(({diagnostics,run,...r})=>r),iiOff:offResult.probe.M,natureLiteralAudit:nature},null,2));
