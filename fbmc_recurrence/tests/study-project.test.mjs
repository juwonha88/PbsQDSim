import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runStudyProject} from '../core/study-project.mjs';
import {loadStudyProjectWorkbook,makeWorkbook,readSelectiveSweep,readWorkbookSheets} from '../study-files.mjs';
import {mergeInputDraft} from '../core/study-input-draft.mjs';

test('standard workbooks preserve explicit source and custom workbooks use column mapping',()=>{
 const canonical=makeWorkbook({Samples:[{sample_id:'s',thickness_nm:800}]});
 const {tables}=loadStudyProjectWorkbook(canonical,'raw.xlsx');
 assert.equal(tables.Samples[0].source,'raw.xlsx · Samples');
 const raw=makeWorkbook({RawData:[{Voltage:-20,Signal:2}]});
 assert.deepEqual(loadStudyProjectWorkbook(raw,'free.xlsx'),{needsMapping:true,sheets:['RawData']});
});

test('selective sweep maps reordered light and dark columns by header',()=>{
 const sheet={name:'h,e 기반 소자',rows:[
  {index:1,row:['Voltage','hole(dark)','hole(1550)','electron(dark)','electron(1550)']},
  {index:2,row:['-10','5','7','2','6']},
  {index:3,row:['-20','6','12','3','11']},
 ]};
 const sweep=readSelectiveSweep([sheet]);
 assert.deepEqual(sweep.sourceColumns,{voltage:'A',hole_light:'C',hole_dark:'B',electron_light:'E',electron_dark:'D'});
 assert.equal(sweep.raw[0].hole_net,6);
 assert.equal(sweep.raw[0].electron_net,8);
 sheet.rows[0].row.push('electron(1550)');
 assert.equal(readSelectiveSweep([sheet]),null);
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
