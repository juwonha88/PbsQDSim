import test from 'node:test';
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {runBranching} from '../core/branching.mjs';
import {runStudy} from '../core/study.mjs';
import {studyPreset} from '../core/study-presets.mjs';
import {inputSheets,decodeTable,encodeTable,columns} from '../core/study-tables.mjs';
import {loadWorkbook,makeWorkbook,loadEqeDeck} from '../study-files.mjs';
import {readFile} from 'node:fs/promises';
import {walkthrough} from '../web/study-walkthrough.mjs';

function run(section,name,override={}){
 const p=studyPreset(name);
 return runStudy({section,...p,settings:{...p.settings,...override}});
}
function close(v,expected,eps=1e-8){assert.ok(Math.abs(v-expected)<=eps*Math.max(1,Math.abs(expected)),v+' / '+expected);}
test('PPT case keeps unconfirmed panels separate and returns a reference ratio while withholding unprovided simulation',()=>{
 const r=run(3,'eqe'),row=r.tables.Gains.find(x=>x.sample_id==='FPA-S-A'&&x.wavelength_nm===1550&&x.bias_V===-20);
 close(row.eqe_ratio,1.7170608841666426);assert.equal(row.Msim,null);assert.equal(row.thickness_nm,null);
 const example=walkthrough(r,'Gains',row);
 assert.equal(example.steps.length,1);
 assert.equal(example.steps[0].value,row.eqe_ratio);
 assert.equal(example.steps[0].substitution.children[0].tag,'mfrac');
 assert.match(example.statuses.join(' '),/전계/);
 assert.ok(r.tables.Diagnostics.some(x=>x.sample_id==='FPA-S-A'&&x.reason));
 assert.equal(r.tables.Measurements.length,26);
});
test('selected injection provides local inverse only with matching fields, and suppresses k near unity',()=>{
 const {tables,settings}=studyPreset('selective');
 for(const s of tables.Samples)s.thickness_nm=800;
 const samples=tables.Samples;
 tables.Field=samples.map(s=>({sample_id:s.sample_id,bias_V:-20,active_layer_voltage_V:20}));
 tables.Measurements=samples.map(({sample_id},i)=>({sample_id,bias_V:-20,wavelength_nm:1550,light_J_A_cm2:i?2:4,dark_J_A_cm2:i?.5:1,primary_J_A_cm2:1}));
 const r=runStudy({section:1,tables,settings:{...settings,localInverse:true}});
 const x=r.tables.Coefficients[0];
 close(x.Me,3);close(x.Mh,1.5);close(x.k,.25);
 assert.deepEqual(walkthrough(r,'Coefficients',x).steps.map(s=>s.value),
  [3,3,1.5,1.5,x.inverse_delta_per_m,x.alpha_per_m,x.beta_per_m,x.k]);
 assert.equal(x.coefficient_definition,'local');
 tables.Field[1].active_layer_voltage_V=19;
 assert.equal(runStudy({section:1,tables,settings:{...settings,localInverse:true}}).tables.Coefficients[0].k,null);
 tables.Field[1].active_layer_voltage_V=20;
 for(const s of tables.Measurements){s.light_J_A_cm2=1.000000001;s.dark_J_A_cm2=0;s.uncertainty=1e-4;}
 assert.equal(runStudy({section:1,tables,settings:{...settings,localInverse:true}}).tables.Coefficients[0].k,null);
});
test('paired nonlocal fit estimates amplitudes from calibration rows and reserves the holdout',()=>{
 const {tables,settings}=studyPreset('assumed'),material=settings.materialId,law=e=>({A:e.A_per_m,Ecrit:e.Ecrit_V_per_m,exponent:e.exponent,thresholdEv:e.threshold_eV});
 tables.Samples=['electron','hole'].map(injection_type=>({sample_id:injection_type,material_id:material,injection_type,thickness_nm:800}));
 tables.Generation=[];
 tables.Field=tables.Samples.flatMap(({sample_id})=>[-26,-30,-32].map(bias_V=>({sample_id,bias_V,active_layer_voltage_V:-bias_V})));
 const W=800e-9;
 tables.Measurements=tables.Field.map(({sample_id,bias_V})=>{
  const field=-bias_V/W,r=runBranching({model:'branching',backend:'law',fieldProfile:[{x:0,field},{x:W,field}],
   electron:law(tables.Ionization[0]),hole:law(tables.Ionization[1]),injection:{kind:sample_id},gridPoints:21,refine:false,
   maxIterations:1000,iterationTolerance:1e-9,residualTolerance:1e-9});
  return {sample_id,bias_V,wavelength_nm:1550,light_current_A:r.probe.M+1,dark_current_A:1,primary_current_A:1,uncertainty:.02,
   split:bias_V===-32?'holdout':'calibration'};
 });
 const fit=runStudy({section:1,tables,settings:{...settings,electronSampleId:'electron',holeSampleId:'hole',fitNonlocal:true,fitGridPoints:21}});
 close(fit.tables.Fit[0].electron_A_per_m,2e6);close(fit.tables.Fit[0].hole_A_per_m,2e5);
 assert.equal(fit.tables.FitConditions.filter(r=>r.split==='holdout').length,1);
});
test('201-to-401 recurrence, selectable same-case MC, and no-II first/second moments',()=>{
 const p=studyPreset('assumed');
 p.tables.Samples=[p.tables.Samples[1]];
 p.tables.Field=p.tables.Field.filter(x=>x.sample_id===p.tables.Samples[0].sample_id&&x.bias_V===-20);
 p.tables.Generation=p.tables.Generation.filter(x=>x.sample_id===p.tables.Samples[0].sample_id&&x.bias_V===-20);
 const rec=runStudy({section:3,...p,settings:{...p.settings,compareMC:true,trials:100}});
 close(rec.tables.Gains[0].Msim,1.1096399878853245);
 const row=rec.tables.Gains[0];
 close(row.generation_weighted_gain_integral/row.generation_weight_integral,row.Msim);
 close(row.first_exit_e+3*row.first_II_e,row.recurrence_first_step_z);
 assert.equal(walkthrough(rec,'Gains',row).steps.at(-1).value,row.Msim);
 assert.equal(rec.tables.Gains[0].grid_points,401);
 assert.ok(rec.tables.Gains[0].M_MC_same_case>=1);
 for(const law of p.tables.Ionization)law.A_per_m=0;
 const off=runStudy({section:4,...p});
 close(off.tables.Gains[0].Msim,1);close(off.tables.Gains[0].second_moment,1);close(off.tables.Gains[0].Fsim,1);
});
test('matched measured noise squares ASD, averages the selected band and reports repeats',()=>{
 const p=studyPreset('blank');
 p.tables.Samples=[{sample_id:'s',thickness_nm:800}];
 p.tables.Measurements=[{sample_id:'s',measurement_id:'m',wavelength_nm:1550,bias_V:-20,light_current_A:3e-6,dark_current_A:1e-6,primary_current_A:1e-6}];
 const target=2*1.602176634e-19*2e-6*2*3;
 p.tables.Noise=[100,200,300].flatMap(frequency_Hz=>['a','b'].map(repeat=>({measurement_id:'m',frequency_Hz,repeat,
   light_A_sqrt_Hz:Math.sqrt(1e-24+target),dark_A_sqrt_Hz:1e-12})));
 const result=runStudy({section:4,...p,settings:{...p.settings,noiseMinHz:100,noiseMaxHz:300}});
 const x=result.tables.NoiseMeasured[0];
 close(x.Mexp,2);close(x.Fexp,3);close(x.Fexp_SE,0);assert.equal(x.n_repeats,2);
 close(x.mean_delta_A2_Hz/x.shot_noise_denominator_A2_Hz,x.Fexp);
 assert.equal(walkthrough(result,'NoiseMeasured',x).steps.at(-1).value,x.Fexp);
 p.tables.Noise=p.tables.Noise.filter(r=>!(r.repeat==='b'&&r.frequency_Hz===300));
 assert.equal(runStudy({section:4,...p,settings:{...p.settings,noiseMinHz:100,noiseMaxHz:300}}).tables.NoiseMeasured[0].Fexp,null);
 p.tables.Noise=p.tables.Noise.filter(r=>r.repeat==='a');
 delete p.tables.Measurements[0].primary_current_A;
 assert.equal(runStudy({section:4,...p,settings:{...p.settings,noiseMinHz:100,noiseMaxHz:300}}).tables.NoiseMeasured[0].Fexp,null);
});
test('Fig. 12 evaluates four published laws apart from digitized curves, and PbS preset respects the threshold',()=>{
 const gan=run(5,'gan');
 const r=gan.tables.GaNFig12.filter(x=>x.field_V_per_m===4e8&&x.provenance==='literature');
 assert.equal(r.length,4);
 for(const [i,y] of [65559.9242,82637.0368,66507.4861,63303.9313].entries())close(r[i].coefficient_per_cm,y,1e-7);
 assert.ok(gan.tables.RateVsEnergy.every(x=>x.provenance==='figure_digitized'));
 assert.equal(walkthrough(gan,'GaNFig12',r[0]).steps.at(-1).value,r[0].coefficient_per_cm);
 assert.deepEqual(walkthrough(gan,'RateVsEnergy',gan.tables.RateVsEnergy[0]).steps,[]);
 const pb=run(5,'assumed');
 const rate=pb.tables.RateVsEnergy;
 assert.ok(rate.filter(x=>x.energy_eV<=1.2).every(x=>x.rate_s_inv===0));
 close(rate.find(x=>x.energy_eV===2.2).rate_s_inv,1e12);
 const row=pb.tables.CoefficientVsBias.find(x=>x.thickness_nm===800&&x.bias_V===-20);
 close(row.alpha_per_m,264289.4111,1e-7);close(row.k,.1);
});
test('XLSX round trip preserves zeros, Unicode text, signed values and missing cells',()=>{
 const template=loadWorkbook(makeWorkbook({},true));assert.deepEqual(Object.keys(template),inputSheets);
 const p={Samples:[{sample_id:'x & 표',thickness_nm:400}],Measurements:[{sample_id:'x & 표',bias_V:-20,wavelength_nm:1550,eqe_percent:0}]};
 assert.deepEqual(loadWorkbook(makeWorkbook(p)),p);
 const rows=[{sample_id:'comma,quote"',bias_V:-20,wavelength_nm:1550,eqe_percent:0}];
 assert.deepEqual(decodeTable(encodeTable(rows,columns.Measurements),'Measurements'),rows);
 assert.throws(()=>decodeTable('sample_id,sample_id\na,b','Samples'),/중복/);
});
test('reads the supplied vector slide when available',async t=>{
 const path=new URL('../../데이터 set.pptx',import.meta.url);
 let bytes;
 try{bytes=await readFile(path);}catch(e){if(e.code==='ENOENT'){t.skip('Optional original presentation');return;}throw e;}
 const p=loadEqeDeck(bytes),r=runStudy({section:3,tables:p,settings:{referenceV:-15}});
 close(r.tables.Gains.find(x=>x.sample_id==='FPA-S-A'&&x.bias_V===-20&&x.wavelength_nm===1550).eqe_ratio,1.7170608841666426);
 assert.ok(p.Measurements.every(x=>x.provenance==='figure_digitized'&&x.slide===1));
});
test('standalone server serves only the new workspace at root and calculates every requested tab through one worker entry',async()=>{
 const child=fork(fileURLToPath(new URL('../server.mjs',import.meta.url)),[],{env:{...process.env,PORT:'0'},stdio:['ignore','ignore','pipe','ipc'],windowsHide:true});
 try{
  const [{port}]=await once(child,'message',{signal:AbortSignal.timeout(10000)});
  const base='http://127.0.0.1:'+port;
  const html=await(await fetch(base)).text();
  assert.match(html,/study\.mjs/);assert.doesNotMatch(html,/research-tools|fullband-guide/);
  for(const asset of ['study-display.mjs','study-walkthrough.mjs'])assert.equal((await fetch(base+'/'+asset)).status,200);
  for(const section of [1,2,3,4,5]){
   const p=await(await fetch(base+'/api/study/preset?id='+(section===3?'eqe':'blank'))).json();
   const r=await fetch(base+'/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'pbs_study',input:{section,...p}})});
   assert.equal(r.status,200);const data=await r.json();
   assert.equal(data.section,section);assert.equal(data.run.experimentalValidation,false);
  }
  const bytes=await(await fetch(base+'/api/study/template')).arrayBuffer();
  const restored=await fetch(base+'/api/study/import?format=xlsx',{method:'POST',body:bytes});
  assert.deepEqual(Object.keys(await restored.json()),inputSheets);
 }finally{child.kill();}
});
