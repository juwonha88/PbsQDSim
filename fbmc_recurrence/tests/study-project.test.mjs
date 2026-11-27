import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runStudyProject} from '../core/study-project.mjs';
import {loadStudyProjectWorkbook,makeWorkbook,readSelectiveSweep,readWorkbookSheets} from '../study-files.mjs';
import {mergeInputDraft} from '../core/study-input-draft.mjs';
import {studyPreset} from '../core/study-presets.mjs';

test('standard workbooks preserve explicit source and custom workbooks use column mapping',()=>{
 const canonical=makeWorkbook({Samples:[{sample_id:'s',thickness_nm:800}]});
 const {tables}=loadStudyProjectWorkbook(canonical,'raw.xlsx');
 assert.equal(tables.Samples[0].source,'raw.xlsx · Samples');
 const raw=makeWorkbook({RawData:[{Voltage:-20,Signal:2}]});
 assert.deepEqual(loadStudyProjectWorkbook(raw,'free.xlsx'),{needsMapping:true,sheets:['RawData']});
});

test('known workbook shares source coefficients and recomputes downstream after a source edit',async t=>{
 let bytes;
 try{bytes=await readFile(new URL('../data set.xlsx',import.meta.url)).catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return readFile(new URL('../../../../data set.xlsx',import.meta.url));
 });}
 catch(e){if(e.code==='ENOENT'){t.skip('Optional experimental workbook');return;}throw e;}
 const imported=loadStudyProjectWorkbook(bytes,'data set.xlsx');
 if(imported.kind!=='selective-workbook'){t.skip('Workbook uses a different source layout');return;}
 const {kind,source,summary,tables}=imported;
 const raw=readSelectiveSweep(readWorkbookSheets(bytes)).raw.find(r=>r.bias_V===-20);
 assert.equal(tables.Measurements.find(r=>r.sample_id==='electron'&&r.bias_V===-20).light_J_A_cm2,raw.electron_light);
 const input={section:3,project:{kind,source,summary},tables,settings:{...imported.settings,gridPoints:41,refine:false}};
 const orig=runStudyProject(input);
 const valid=orig.tables.Gains.find(r=>r.bias_V< -10&&r.Msim>1);
 assert.ok(valid);
 const node=orig.tables.LinkedCoefficients.find(r=>r.bias_V===valid.bias_V);
 assert.ok(node.source.includes('Excel'));
 assert.ok(orig.tables.InputAudit.some(r=>r.table==='Coefficients'&&r.carrier==='electron'&&r.field_V_per_m===node.field_V_per_m&&r.coefficient_per_m===node.alpha_per_m));
 const revised=structuredClone(input);
 revised.tables.Measurements.find(r=>r.sample_id==='electron'&&r.bias_V===valid.bias_V).light_J_A_cm2*=1.05;
 const updated=runStudyProject(revised);
 assert.notEqual(updated.tables.Gains.find(r=>r.bias_V===valid.bias_V).Msim,valid.Msim);
 assert.notEqual(updated.tables.LinkedCoefficients.find(r=>r.bias_V===valid.bias_V).alpha_per_m,node.alpha_per_m);
 const reference={runId:'measured-recurrence-3',rows:orig.tables.Gains.filter(r=>Number.isFinite(r.Msim))};
 const downstream=runStudyProject({...input,section:4,recurrenceReference:reference});
 const noise=downstream.tables.Gains.find(r=>r.bias_V===valid.bias_V&&Number.isFinite(r.Fsim));
 assert.equal(noise.Msim,valid.Msim);
 assert.equal(noise.upstream_run_id,reference.runId);
 assert.equal(noise.M_origin,'3번 재귀 증배');
 assert.equal(downstream.tables.NoiseMeasured.length,0);
 const changedNoise=runStudyProject({...revised,section:4,recurrenceReference:reference});
 const changed=changedNoise.tables.Gains.find(r=>r.bias_V===valid.bias_V);
 assert.notEqual(changed.Fsim,noise.Fsim);
 assert.match(changed.M_origin_reason,/재료·계수/);
});

test('a supplied depth profile can replace an assumed uniform profile while real conflicts remain reviewable',()=>{
 const input={tables:{Generation:[{sample_id:'s',bias_V:-20,wavelength_nm:1550,generation_model:'uniform',provenance:'assumed'}]},settings:{}};
 const draft={tables:{Generation:[0,800].map(x_nm=>({sample_id:'s',bias_V:-20,wavelength_nm:1550,x_nm,
  relative_free_pair_generation:1,provenance:'provided'}))},settings:{}};
 const result=mergeInputDraft(input,draft);
 assert.equal(result.issues.length,0);
 assert.equal(result.tables.Generation.length,2);
 assert.ok(result.tables.Generation.every(r=>r.provenance==='provided'));
 const conflict=structuredClone(draft);
 conflict.tables.Generation[0].relative_free_pair_generation=2;
 assert.equal(mergeInputDraft(result,conflict).issues.length,1);
});

test('combined research workbook preserves EQE cells and evaluates 600/800 nm at the requested bias',async t=>{
 let bytes;
 try{bytes=await readFile(new URL('../../data set (1).xlsx',import.meta.url));}
 catch(error){if(error.code==='ENOENT'){t.skip('실험 원본은 선택 사항입니다.');return;}throw error;}
 const {kind,source,summary,tables,settings}=loadStudyProjectWorkbook(bytes,'data set (1).xlsx');
 assert.equal(summary.eqeRows,1313);
 assert.equal(summary.eqeWavelengths,101);
 const observed=tables.Measurements.find(r=>r.sample_id==='FPA-S(1)'&&r.bias_V===-10&&r.wavelength_nm===1550);
 assert.equal(observed.eqe_percent,105.61534);
 assert.equal(observed.panel,'C28');
 assert.equal(tables.Samples.find(r=>r.sample_id==='FPA-S(1)').thickness_nm,undefined);
 const input={section:3,project:{kind,source,summary},tables,settings:{...settings,gridPoints:41,refine:false,projectApplyThreshold:true}};
 const r=runStudyProject(input);
 assert.equal(r.tables.EqeSpectrum.length,303);
 assert.equal(r.tables.Evaluation.filter(row=>Number.isFinite(row.Msim)).length,2);
 assert.equal(r.tables.Evaluation.find(row=>row.thickness_nm===800).Msim,1);
 assert.deepEqual(r.tables.ThresholdSensitivity.map(row=>Math.round(row.dead_e_nm)),[12,18,16,24]);
 assert.ok(r.computedInput.tables.Coefficients.every(row=>row.threshold_eV===0));
 assert.match(r.tables.Workflow[0].reason,/enabled/);
 const other=runStudyProject({...input,settings:{...input.settings,wavelengthNm:1600}});
 assert.equal(other.tables.Evaluation.find(r=>r.sample_id==='FPA-S(1)').eqe_percent,71.69761);
 assert.equal(other.tables.Evaluation.filter(row=>Number.isFinite(row.Msim)).length,0);
});

test('project applies assumed threshold only to an explicit enabled pair and recomputes recurrence',()=>{
 const preset=studyPreset('recurrence-pbs');
 const input={section:3,project:{},...preset,settings:{...preset.settings,gridPoints:41,refine:false,
  projectEvaluationV:-20,projectThresholdMinEv:.2,projectThresholdEv:.3,projectBandgapEv:.8}};
 const off=runStudyProject(input);
 const on=runStudyProject({...input,settings:{...input.settings,projectApplyThreshold:true}});
 assert.ok(on.computedInput.tables.Ionization.every(row=>row.threshold_eV===.3&&row.source.includes('0.3 eV')));
 assert.equal(off.computedInput.tables.Ionization[0].threshold_eV,1.2);
 assert.notEqual(on.tables.Gains.find(r=>r.bias_V===-20).Msim,off.tables.Gains.find(r=>r.bias_V===-20).Msim);
 assert.match(on.tables.Workflow[0].reason,/밴드갭/);
});
