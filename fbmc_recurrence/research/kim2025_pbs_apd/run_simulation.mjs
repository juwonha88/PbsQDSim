import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

import {inversePair} from '../../core/study-measurements.mjs';
import {multiplication} from '../../core/local.mjs';
import {runNonlocalMc,summarizeMcGains} from '../../core/nonlocal.mjs';
import {runBranching} from '../../core/branching.mjs';
import {makeWorkbook,loadWorkbook} from '../../study-files.mjs';

const file=name=>new URL(name,import.meta.url);
const inputBytes=readFileSync(file('simulation_inputs.json'));
const source=JSON.parse(inputBytes);
assert.match(source.source,/SI Fig\. 6a,/);
assert.equal(source.current_rows.length,44);
const width=source.thickness_nm*1e-9;
const carrierNames=['electron','hole'];
const lookup=(carrier,v)=>source.current_rows.find(r=>r.carrier===carrier&&r.reverse_bias_V===v);
const net=(carrier,v)=>{const row=lookup(carrier,v);return row.abs_light_mA_cm2-row.abs_dark_mA_cm2;};
const median=values=>{const sorted=values.toSorted((a,b)=>a-b),i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;};
const refVoltages=[4,5,6,7],calibrationVoltages=[12,14,16,18,20,22,24,25];
const refs=Object.fromEntries(carrierNames.map(c=>[c,median(refVoltages.map(v=>net(c,v)))]));
const zeroDarkRef=median(refVoltages.map(v=>lookup('electron',v).abs_light_mA_cm2));
const voltages=Array.from({length:14},(_,i)=>12+i);

function deriveNodes(reference){
  return calibrationVoltages.map(v=>{
    const Me=net('electron',v)/reference.electron,Mh=net('hole',v)/reference.hole;
    const a=inversePair(Me,Mh,width);
    return {reverse_bias_V:v,field_V_per_m:v/width,Me_proxy:Me,Mh_proxy:Mh,alpha_per_m:a.alpha_per_m,beta_per_m:a.beta_per_m,k:a.k};
  });
}
const nodes=deriveNodes(refs);
const alternative=deriveNodes({...refs,electron:zeroDarkRef});
const sourceNote='Kim et al. DOI 10.1038/s41565-024-01831-x SI Fig. 6a digitized J-V; local inversion at even voltages and 25 V only';
const material='Kim2025-S6a-local';
const tables={Samples:carrierNames.map(c=>({sample_id:`Kim2025-${c}`,material_id:material,thickness_nm:source.thickness_nm,
  injection_type:c,source:sourceNote,provenance:'585 nm common effective width assumed for selector devices'})),
  Field:voltages.flatMap(v=>carrierNames.map(c=>({sample_id:`Kim2025-${c}`,bias_V:-v,field_model:'terminal_voltage_assumption',source:'Uniform terminal voltage / 585 nm assumption'}))),
  Coefficients:carrierNames.flatMap(c=>nodes.map(n=>({material_id:material,carrier:c,field_V_per_m:n.field_V_per_m,coefficient_per_m:n[c==='electron'?'alpha_per_m':'beta_per_m'],
    coefficient_definition:'local',threshold_eV:0,source:sourceNote,provenance:'Effective coefficient from selected-device net J / median low-bias net J'})))};
const work=makeWorkbook(tables);
writeFileSync(file('Kim2025_app_input.xlsx'),work);
const roundTrip=loadWorkbook(work);
assert.equal(roundTrip.Coefficients.length,16);
const tableFor=c=>tables.Coefficients.filter(x=>x.carrier===c).map(r=>({field:r.field_V_per_m,value:r.coefficient_per_m}));
const settings={wavelengthNm:source.wavelength_nm,gridPoints:101,gridTolerance:.003,refine:true};
writeFileSync(file('Kim2025_app_input.json'),JSON.stringify({tables,settings},null,2));

function interpolated(rows,v,key){
  const hi=rows.findIndex(r=>r.reverse_bias_V>=v);
  const b=rows[hi];
  if(v===b.reverse_bias_V)return b[key];
  const a=rows[hi-1],t=(v-a.reverse_bias_V)/(b.reverse_bias_V-a.reverse_bias_V);
  return a[key]+t*(b[key]-a[key]);
}

const output=[],batches=[];
for(const v of voltages){
  const field=v/width;
  const alpha=interpolated(nodes,v,'alpha_per_m'),beta=interpolated(nodes,v,'beta_per_m');
  const analytic=multiplication(alpha,beta,width);
  const sensitivity=multiplication(interpolated(alternative,v,'alpha_per_m'),interpolated(alternative,v,'beta_per_m'),width);
  assert.equal(analytic.status,'ok');
  for(const [species,carrier] of carrierNames.entries()){
    const shared={fieldProfile:[{x:0,field},{x:width,field}],electron:{table:tableFor('electron'),thresholdEv:0},
      hole:{table:tableFor('hole'),thresholdEv:0},injection:{kind:carrier}};
    const rec=runBranching({...shared,model:'branching',backend:'law',secondMoment:true,gridPoints:settings.gridPoints,
      refine:true,relativeTolerance:settings.gridTolerance,maxIterations:2000,iterationTolerance:1e-12,residualTolerance:1e-12});
    assert.equal(rec.status,'converged',JSON.stringify(rec.diagnostics));
    assert.ok(rec.probe?.M>0&&rec.moments?.F>=1);
    const Mformula=analytic[species?'Mh':'Me'],Fformula=analytic[species?'Fh':'Fe'];
    const histogram=new Map(),nBatches=carrier==='hole'&&v>=24?80:20,trials=2500;
    let truncated=0;
    for(let batch=0;batch<nBatches;batch++){
      const seed=2026112900+v*1000+species*100+batch;
      const sim=runNonlocalMc({...shared,model:'nonlocal',gridPoints:5,
        mc:{trials,seed,maxEvents:100000,maxParticles:100000,maxTotalParticles:1000000}});
      truncated+=sim.diagnostics.truncatedTrials;
      for(const {gain,count} of sim.gainDistribution??[])histogram.set(gain,(histogram.get(gain)??0)+count);
      batches.push({reverse_bias_V:v,carrier,batch,seed,status:sim.status,...sim.diagnostics});
    }
    const stats=truncated?null:summarizeMcGains(histogram,nBatches*trials).statistics;
    output.push({reverse_bias_V:v,bias_V:-v,carrier,role:calibrationVoltages.includes(v)?'calibration':'held_out_raw_JV',field_V_per_m:field,
      alpha_per_m:alpha,beta_per_m:beta,k:beta/alpha,Jph_mA_cm2:net(carrier,v),J0_mA_cm2:refs[carrier],M_raw_JV_proxy:net(carrier,v)/refs[carrier],
      M_rec:rec.probe.M,F_rec:rec.moments.F,M_local_check:Mformula,F_local_check:Fformula,
      rec_status:rec.status,rec_diag:rec.diagnostics,
      M_mc:stats?.M??null,F_mc:stats?.F??null,M_mc_se:stats?.MStandardError??null,F_mc_se:stats?.FApproxStandardError??null,
      mc_trials:nBatches*trials,mc_truncated:truncated,M_alt_zero_e_dark:sensitivity[species?'Mh':'Me'],F_alt_zero_e_dark:sensitivity[species?'Fh':'Fe']});
  }
  console.log(`Finished bias ${-v} V, M_e=${output.at(-2).M_rec.toFixed(3)}, M_h=${output.at(-1).M_rec.toFixed(3)}.`);
}

const appPath=file('../../..');
const safePath=fileURLToPath(appPath).replaceAll('\\','/').replace(/\/$/,'');
const repoCommit=execFileSync('git',['-c',`safe.directory=${safePath}`,'rev-parse','HEAD'],{cwd:appPath,encoding:'utf8'}).trim();
const result={model:'Local effective J-V inversion, existing fbmc_recurrence branching law and RPL MC engines',
  reportOnlySourceOutputsRead:false,inputSHA256:createHash('sha256').update(inputBytes).digest('hex'),repoCommit,node:process.version,
  calibrationVoltages,refVoltages,baseline_mA_cm2:refs,zeroElectronDarkBaseline_mA_cm2:zeroDarkRef,settings,coefficients:nodes,alternateCoefficients:alternative,
  output,batches};
writeFileSync(file('model_runs.json'),JSON.stringify(result,null,2));
const csvRows=output.map(({rec_diag,...r})=>({...r,grid_change:rec_diag?.relativeGridChange??null}));
const keys=Object.keys(csvRows[0]);
writeFileSync(file('model_results.csv'),keys.join(',')+'\n'+csvRows.map(r=>keys.map(k=>JSON.stringify(r[k]??'')).join(',')).join('\n')+'\n');
