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
import {fieldHelp,formulaHelp,settingHelp} from '../web/study-help.mjs';
import {drawChart} from '../web/study-chart.mjs';
import {sectionSettings} from '../core/study-input-contract.mjs';
import {dom,Element} from './fixtures/dom.mjs';

function run(section,name,override={}){
 const p=studyPreset(name);
 return runStudy({section,...p,settings:{...p.settings,...override}});
}
function close(v,expected,eps=1e-8){assert.ok(Math.abs(v-expected)<=eps*Math.max(1,Math.abs(expected)),v+' / '+expected);}
test('study help covers editable fields and distinguishes notation used in current and gain equations',()=>{
 for(const key of new Set(Object.values(columns).flat()))assert.ok(fieldHelp(key),key);
 for(const key of new Set(sectionSettings.flat(2)))assert.ok(settingHelp(key),key);
 assert.match(fieldHelp('light_J_A_cm2'),/10¹⁴/);
 const result=run(1,'selective-check'),row=result.tables.Coefficients.find(r=>r.k>0);
 const terms=walkthrough(result,'Coefficients',row).steps.flatMap(s=>formulaHelp(s.equation).terms);
 assert.ok(terms.some(([symbol,help])=>symbol==='k'&&help.includes('β/α')));
 assert.ok(terms.some(([symbol,help])=>symbol==='W'&&help.includes('m로 환산')));
});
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
test('section 3 renders separate model and measured gain axes and selects their respective formulas',()=>{
 const p=studyPreset('recurrence-pbs'),sample_id=p.tables.Samples[1].sample_id;
 p.settings={...p.settings,sampleId:sample_id,gridPoints:21,refine:false};
 p.tables.Measurements=[{sample_id,bias_V:-20,wavelength_nm:1550,light_current_A:3e-6,dark_current_A:1e-6,primary_current_A:1e-6}];
 const result=runStudy({section:3,...p}),[model,measured]=result.charts;
 assert.deepEqual([model.ys,measured.ys],[['Msim'],['Mexp']]);
 const prior=globalThis.document;
 globalThis.document=dom('advanced').document;
 try{
  const host=new Element('div'),row=result.tables.Gains.find(r=>r.bias_V===-20);
  for(const [chart,key,label] of [[model,'Msim','모델 증배 (M_sim)'],[measured,'Mexp','실측 증배 (M_exp)']]){
   const svg=drawChart(host,chart,[row]);
   assert.equal(svg.querySelectorAll('text').find(node=>node.getAttribute('transform')?.startsWith('rotate')).textContent,label);
   assert.equal(walkthrough(result,'Gains',row,key).steps.at(-1).value,row[key]);
  }
  const eqeOnly=run(3,'eqe');
  assert.equal(drawChart(host,eqeOnly.charts[1],eqeOnly.tables.Gains),null);
  assert.match(host.textContent,/실측 증배 \(M_exp\)/);
 }finally{globalThis.document=prior;}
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
test('forward recurrence recovers hidden amplitudes from distinct guesses and replays the held-out bias',()=>{
 const r=run(1,'amplitude-roundtrip');
 const [e,h]=r.tables.FitLaws;
 assert.notEqual(e.initial_A_per_m,e.forward_A_per_m);assert.notEqual(h.initial_A_per_m,h.forward_A_per_m);
 close(e.A_per_m,2e6,1e-7);close(h.A_per_m,2e5,1e-7);
 assert.equal(r.tables.Measurements.length,0);
 assert.equal(r.tables.Fit[0].calibration_pairs,2);
 const held=r.tables.FitConditions.find(row=>row.split==='holdout');
 assert.equal(held.bias_V,-20);close(held.Me_sim,held.Me_observed,1e-9);close(held.Mh_sim,held.Mh_observed,1e-9);
 assert.ok(r.tables.FitSpatial.every(row=>Math.abs(row.k-.1)<1e-8));
 for(const row of r.tables.FitRecurrence){
  close(row.survival+row.event_probability,1,1e-10);
  close(row.recurrence_value,row.survival+row.weighted_descendants,1e-9);
  assert.ok(walkthrough(r,'FitRecurrence',row).steps.length);
 }
 const missing=run(1,'amplitude-roundtrip',{fitHoldoutBiasV:-19});
 assert.match(missing.tables.Fit[0].reason,/검증용/);
 const flat=studyPreset('amplitude-roundtrip');
 for(const law of flat.tables.Ionization)law.threshold_eV=500;
 const unresolved=runStudy({section:1,...flat});
 assert.match(unresolved.tables.Fit[0].reason,/독립적으로 구분/);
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
 const first=rec.tables.FirstEvent.find(p=>p.cdf>0);
 assert.equal(walkthrough(rec,'FirstEvent',first).steps[0].value,first.cdf);
 const depth=rec.tables.Spatial[0];
 assert.equal(walkthrough(rec,'Spatial',depth).steps.find(s=>s.title==='전하쌍 증배 구하기').value,depth.Mpair);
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
 const psd=result.tables.NoisePSD[0];
 assert.equal(walkthrough(result,'NoisePSD',psd).steps[0].value,psd.delta_A2_Hz);
 assert.equal(walkthrough(result,'NoisePSD',psd,'Sdark_A2_Hz',true).steps[0].value,psd.Sdark_A2_Hz);
 assert.equal(result.tables.NoiseBandAverages.length,2);
 assert.ok(result.tables.NoiseBandAverages.every(r=>r.noise_band_steps===2&&r.noise_band_integral_A2===r.mean_delta_A2_Hz*200));
 p.tables.Noise=p.tables.Noise.filter(r=>!(r.repeat==='b'&&r.frequency_Hz===300));
 assert.equal(runStudy({section:4,...p,settings:{...p.settings,noiseMinHz:100,noiseMaxHz:300}}).tables.NoiseMeasured[0].Fexp,null);
 p.tables.Noise=p.tables.Noise.filter(r=>r.repeat==='a');
 delete p.tables.Measurements[0].primary_current_A;
 assert.equal(runStudy({section:4,...p,settings:{...p.settings,noiseMinHz:100,noiseMaxHz:300}}).tables.NoiseMeasured[0].Fexp,null);
});
test('study MC pools five reproducible batches and passes them to the recurrence comparison',()=>{
 const p=studyPreset('mc-pbs'),sample=p.tables.Samples[1].sample_id;
 p.settings={...p.settings,sampleId:sample,gridPoints:11,refine:false,compareMC:true};
 p.tables.Field=p.tables.Field.filter(row=>row.sample_id===sample&&row.bias_V===-20);
 p.tables.Generation=p.tables.Generation.filter(row=>row.sample_id===sample&&row.bias_V===-20);
 const standard=runStudy({section:2,...p});
 assert.equal(standard.tables.MCBatches.length,1);
 assert.equal(standard.tables.Gains[0].mc_trials,10000);
 p.settings.mcPrecision=true;
 const precise=runStudy({section:2,...p}),paired=runStudy({section:3,...p});
 const gain=precise.tables.Gains[0],comparison=paired.tables.Gains[0];
 assert.deepEqual(precise.tables.MCBatches.map(row=>row.seed),[20261124,20261125,20261126,20261127,20261128]);
 assert.ok(precise.tables.MCBatches.every(row=>row.mc_completed_trials===10000&&row.mc_truncated_trials===0&&
  row.mc_particle_budget===700000&&row.mc_event_limit===3000));
 assert.deepEqual(precise.tables.MCBatches,paired.tables.MCBatches);
 assert.equal(gain.mc_completed_trials,50000);
 assert.equal(comparison.MC_same_case_trials,50000);
 assert.equal(comparison.M_MC_same_case,gain.Msim);
 assert.equal(comparison.F_MC_same_case,gain.Fsim);
 const distribution=precise.tables.GainDistribution;
 assert.equal(distribution.reduce((n,row)=>n+row.count,0),50000);
 const mean=distribution.reduce((s,row)=>s+row.count*row.gain,0)/50000;
 const second=distribution.reduce((s,row)=>s+row.count*row.gain**2,0)/50000;
 close(gain.Msim,mean);
 close(gain.Fsim,second/mean**2);
 close(gain.MC_SE,Math.sqrt((second-mean**2)/49999));
});
test('Fig. 7 computes QW40 without using measurements as fit targets and compares the overlapping paper line',()=>{
 const r=run(4,'mqw-noise');
 assert.equal(r.tables.NoiseMeasured.length,0);
 assert.ok(r.tables.NoiseVsGain.some(row=>row.curve_kind==='paper_measured'&&row.wavelength_nm===780));
 const models=r.tables.NoiseVsGain.filter(row=>row.curve_kind==='model');
 assert.ok(models.length>=10&&models.every(row=>row.M>1&&row.F>=1));
 const match=r.tables.NoisePaperComparison.filter(row=>Number.isFinite(row.F_residual));
 assert.equal(match.length,2);
 assert.ok(match.every(row=>row.F_residual>row.reference_reading_tolerance));
 const comparison=walkthrough(r,'NoisePaperComparison',match[0],'F_residual',true);
 assert.equal(comparison.steps.at(-1).value,match[0].F_residual);
 assert.doesNotThrow(()=>comparison.steps.forEach(row=>formulaHelp(row.equation)));
 const point=models.find(row=>row.M>10);
 assert.match(walkthrough(r,'NoiseVsGain',point,'F',true).context.find(([key])=>key==='alpha_source')[1],/Table 2/);
 assert.ok(walkthrough(r,'NoiseVsGain',point,'F',true).steps.some(row=>row.title==='자손 수의 제곱평균 구하기'));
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
 let bytes;
 for(const path of ['../데이터 set (2).pptx','../../데이터 set.pptx','../../../../데이터 set.pptx']){
  try{bytes=await readFile(new URL(path,import.meta.url));break;}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 if(!bytes){t.skip('Optional original presentation');return;}
 const p=loadEqeDeck(bytes),r=runStudy({section:3,tables:p,settings:{referenceV:-15}});
 close(r.tables.Gains.find(x=>x.sample_id==='FPA-S-A'&&x.bias_V===-20&&x.wavelength_nm===1550).eqe_ratio,1.7170608841666426);
 assert.ok(p.Measurements.every(x=>x.provenance==='figure_digitized'&&x.slide===1));
});
test('Part II 4 MV/cm first event uses the 8.75 nm dead space and reports source curves separately',()=>{
 const result=run(6,'gan-part2-first');
 const calculated=result.tables.FirstIonization.filter(row=>row.method==='hard_threshold_uniform');
 assert.ok(result.tables.FirstIonization.some(row=>row.method==='hardThreshold'&&row.provenance==='figure_digitized'));
 assert.ok(result.tables.FirstIonization.some(row=>row.method==='fullBandMonteCarlo'&&row.provenance==='figure_digitized'));
 assert.ok(!result.tables.GainVsBias.length);
 for(const carrier of ['electron','hole']){
  const rows=calculated.filter(row=>row.carrier===carrier);
  const positive=rows.filter(row=>row.pdf_per_m>0).sort((a,b)=>a.distance_nm-b.distance_nm)[0];
  close(positive.distance_nm,8.75,1e-9);
  close(positive.pdf_per_um,positive.pdf_per_m*1e-6);
  assert.ok(rows.every(row=>carrier==='electron'?row.plot_distance_um<=0:row.plot_distance_um>=0));
  close(rows.reduce((sum,row)=>sum+row.event_mass,0)+positive.exit_survival,1,1e-10);
  assert.equal(walkthrough(result,'FirstIonization',positive).steps.length,4);
 }
 const edited=studyPreset('gan-part2-first');
 edited.settings.firstStartNm=200;
 edited.settings.firstCarrier='electron';
 edited.tables.Field[0].field_V_per_m=2e8;
 const changed=runStudy({section:6,...edited});
 assert.ok(changed.tables.FirstIonization.length>0);
 assert.ok(changed.tables.FirstIonization.every(row=>row.carrier==='electron'&&row.method==='path_hazard_midpoint'));
 const first=changed.tables.FirstIonization.find(row=>row.pdf_per_m>0);
 assert.ok(first.dead_space_nm>8.75&&first.dead_space_nm<17.5);
 edited.tables.Ionization[0].field_min_V_per_m=3e8;
 const outside=runStudy({section:6,...edited});
 assert.equal(outside.tables.FirstIonization.length,0);
 assert.ok(outside.tables.Diagnostics.some(row=>/유효 범위/.test(row.reason??'')));
});
test('Part II gain uses only the supplied two original fields and reproduces the agreed fixture values',()=>{
 const result=run(6,'gan-part2-gain');
 assert.deepEqual(result.tables.GainVsBias.map(r=>r.bias_V),[-88,-80]);
 close(result.tables.GainVsBias[0].Msim,2.864016963725197);
 close(result.tables.GainVsBias[1].Msim,1.7257107177403828);
 assert.ok(result.tables.GainVsBias.every(r=>r.M_reference>0&&r.M_reference!==r.Msim));
 assert.ok(result.tables.Sources.some(r=>r.table==='GainVsBias'&&r.provenance==='figure_digitized'));
 assert.ok(result.tables.Diagnostics.some(r=>r.status==='fbmc_input_required'));
});
test('Part II PbS scenarios retain distinct thickness, optional RPL, and the no-ionization limit',()=>{
 const p=studyPreset('pbs-part2');
 for(const name of ['Field','Generation'])p.tables[name]=p.tables[name].filter(r=>r.bias_V===-20);
 const result=runStudy({section:6,tables:p.tables,settings:{...p.settings,compareMC:true,trials:32}});
 const gains=result.tables.GainVsBias;
 close(gains.find(r=>r.thickness_nm===400).Msim,1.2150032536566064);
 close(gains.find(r=>r.thickness_nm===800).Msim,1.1096399878853245);
 assert.ok(gains.every(r=>r.M_MC_same_case>=1&&r.MC_same_case_trials===32&&r.MC_same_case_censored===0));
 for(const row of p.tables.Ionization)row.A_per_m=0;
 const zero=runStudy({section:6,tables:p.tables,settings:{...p.settings,sampleId:'가정-800'}});
 close(zero.tables.GainVsBias[0].Msim,1);
 assert.ok(zero.tables.FirstIonization.every(r=>r.pdf_per_m===0&&r.exit_survival===1&&r.cdf===0));
});
test('first ionization and recurrence consume a local coefficient table with zero dead space',()=>{
 const sample_id='800nm-internal',material_id='test-local';
 const tables={
  Samples:[{sample_id,material_id,thickness_nm:800,injection_type:'internal_pair'}],
  Field:[{sample_id,bias_V:-20,field_model:'terminal_voltage_assumption'}],
  Generation:[{sample_id,bias_V:-20,wavelength_nm:1550,generation_model:'uniform'}],
  Coefficients:['electron','hole'].flatMap(carrier=>[20/(800*1e-9),3e7].map(field_V_per_m=>({
   material_id,carrier,field_V_per_m,coefficient_per_m:carrier==='electron'?1e6:2e5,
   coefficient_definition:'local',threshold_eV:0
  })))
 };
 const result=runStudy({section:6,tables,settings:{gridPoints:41}});
 const rows=result.tables.FirstIonization;
 assert.ok(rows.length>0);
 assert.ok(rows.every(r=>r.method==='local_uniform'&&r.coefficient_definition==='local'&&r.dead_space_nm===0));
 const electron=rows.find(r=>r.carrier==='electron');
 close(electron.pdf_per_m,1e6);
 close(electron.exit_survival,Math.exp(-.4));
 close(electron.event_probability+electron.exit_survival,1);
 assert.ok(result.tables.GainVsBias[0].Msim>1);
});
test('Part II EQE import emits experimental curves and leaves physics outputs waiting for inputs',()=>{
 const r=run(6,'eqe');
 assert.equal(r.tables.Measurements.length,26);
 assert.equal(r.tables.FirstIonization.length,0);
 assert.ok(r.tables.GainVsBias.every(row=>row.Msim===null));
 const a=r.tables.GainVsBias.find(row=>row.sample_id==='FPA-S-A'&&row.bias_V===-20&&row.wavelength_nm===1550);
 close(a.eqe_ratio,593.09/345.41);
 assert.ok(r.tables.Diagnostics.some(row=>/전계/.test(row.reason??'')));
});
test('standalone server serves only the new workspace at root and calculates every requested tab through one worker entry',async()=>{
 const child=fork(fileURLToPath(new URL('../server.mjs',import.meta.url)),[],{env:{...process.env,PORT:'0'},stdio:['ignore','ignore','pipe','ipc'],windowsHide:true});
 try{
  const [{port}]=await once(child,'message',{signal:AbortSignal.timeout(10000)});
  const base='http://127.0.0.1:'+port;
  const html=await(await fetch(base)).text();
  assert.match(html,/study\.mjs/);assert.doesNotMatch(html,/research-tools|fullband-guide/);
  for(const asset of ['study-display.mjs','study-walkthrough.mjs','study-help.mjs'])assert.equal((await fetch(base+'/'+asset)).status,200);
  const catalog=await(await fetch(base+'/api/study/catalog')).json();
  assert.equal(catalog.length,6);
  assert.ok(catalog[0].some(([id])=>id==='amplitude-roundtrip'));
  for(const id of new Set(catalog.flat().map(([id])=>id))){
   const example=await fetch(base+'/api/study/preset?id='+encodeURIComponent(id));
   assert.equal(example.status,200,id);
   assert.ok((await example.json()).tables,id);
  }
  for(const section of [1,2,3,4,5,6]){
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
