import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {basename,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {multiplication} from '../core/local.mjs';
import {interpolate} from '../core/study-fields.mjs';
import {runStudy} from '../core/study.mjs';
import {makeWorkbook,readSelectiveSweep,readWorkbookSheets} from '../study-files.mjs';

const sheetName='h,e 기반 소자';
const thicknessNm=800, width=thicknessNm*1e-9, wavelengthNm=1550;
const referenceVoltages=[-5,-10], breakdownVoltages=[-30,-40];
const carriers=['electron','hole'];
const jConversion=1e14;
const fieldSource='가정 · 단자 전압 전체가 800 nm에 걸리는 동일 균일 전계';
const generationSource='가정 · 1550 nm 자유 전하쌍의 균일 깊이 분포 및 완전 수집';

function runInverse(raw,referenceV,filename){
 const exact=raw.find(r=>r.bias_V===referenceV);
 const lo=raw.findLast(r=>r.bias_V<referenceV), hi=raw.find(r=>r.bias_V>referenceV);
 if(!exact&&(!lo||!hi))throw Error(referenceV+' V 기준 전압을 둘러싼 실측점이 필요합니다.');
 const fraction=exact?0:(referenceV-lo.bias_V)/(hi.bias_V-lo.bias_V);
 const anchor={bias_V:referenceV};
 for(const name of carriers)for(const type of ['light','dark','net']){
  const key=name+'_'+type;
  anchor[key]=exact?exact[key]:lo[key]+fraction*(hi[key]-lo[key]);
 }
 if(carriers.some(name=>anchor[name+'_net']===0))throw Error('기준 순광전류가 0입니다.');
 const reference={reference_V:referenceV,lower_bias_V:exact?.bias_V??lo.bias_V,upper_bias_V:exact?.bias_V??hi.bias_V,
  lower_excel_row:exact?.excel_row??lo.excel_row,upper_excel_row:exact?.excel_row??hi.excel_row,
  electron_net_A_nm2:anchor.electron_net,hole_net_A_nm2:anchor.hole_net,
  status:exact?'measured_point_assumed_unity':'linear_interpolation_assumed_unity'};
 const chosen=[anchor,...raw.filter(r=>r.bias_V<referenceV)];
 const Samples=carriers.map(name=>({sample_id:name,thickness_nm:thicknessNm,injection_type:name,
  source:'사용자 지정 800 nm · 전자/정공 선택 주입으로 해석',provenance:'assumed'}));
 const Field=carriers.flatMap(sample_id=>chosen.map(r=>({sample_id,bias_V:r.bias_V,field_model:'terminal_voltage_assumption',
  source:fieldSource,provenance:'assumed'})));
 const Measurements=carriers.flatMap(sample_id=>chosen.map(r=>({sample_id,bias_V:r.bias_V,wavelength_nm:wavelengthNm,
  light_J_A_cm2:r[sample_id+'_light']*jConversion,dark_J_A_cm2:r[sample_id+'_dark']*jConversion,
  source:filename+' · '+sheetName+' · '+(r.excel_row?'Excel '+r.excel_row+'행':
   '기준 '+referenceV+' V · Excel '+reference.lower_excel_row+'–'+reference.upper_excel_row+'행')+' · A/nm² → A/cm² ×10¹⁴',
  provenance:r.excel_row||exact?'measured':'assumed'})));
 const input={tables:{Samples,Field,Measurements},settings:{referenceV,assumeReferencePrimary:true,
  electronSampleId:'electron',holeSampleId:'hole',localInverse:true,wavelengthNm}};
 const result=runStudy({section:1,...input});
 const rows=result.tables.Coefficients.map(r=>({reference_V:referenceV,excel_row:raw.find(p=>p.bias_V===r.bias_V)?.excel_row??null,
  ...r,data_basis:r.bias_V===referenceV?'assumed_unity_reference':'measured_J_with_assumed_reference'}));
 return {reference,input,rows};
}

function internalGain(alpha,beta){
 const {Me,Mh,status}=multiplication(alpha,beta,width);
 if(status!=='ok')return null;
 const delta=(alpha-beta)*width;
 return delta===0?Mh:Math.abs(delta)<1e-5?Mh*Math.expm1(delta)/delta:(Me-Mh)/delta;
}

function prepareScenario(inverse,breakdownV){
 const referenceV=inverse.reference.reference_V;
 const measured=inverse.rows.filter(r=>r.status==='computed').sort((a,b)=>b.bias_V-a.bias_V);
 const end=measured.at(-1);
 if(end?.bias_V!==inverse.rows[0]?.bias_V||!end||!(end.k>0&&end.k<1)||breakdownV>=end.bias_V)
  throw Error('외삽에는 마지막 실측 전압의 유효한 국소 계수, 0<k<1, 더 큰 역방향 항복 전압이 필요합니다.');
 const materialId='FPA-S-local-r'+Math.abs(referenceV)+'-br'+Math.abs(breakdownV);
 const criticalAlpha=-Math.log(end.k)/((1-end.k)*width);
 const evaluate=bias_V=>{
  const base={reference_V:referenceV,breakdown_V:breakdownV,bias_V,field_V_per_m:Math.abs(bias_V)/width};
  if(bias_V<breakdownV)return {...base,basis:'above_assumed_breakdown',alpha_per_m:null,beta_per_m:null,k:null,uniform_local_M:null};
  if(bias_V>=end.bias_V){
   const measuredRow=measured.find(r=>r.bias_V===bias_V);
   if(!measuredRow)return {...base,basis:'unavailable',alpha_per_m:null,beta_per_m:null,k:null,uniform_local_M:null};
   const {alpha_per_m,beta_per_m,k,data_basis:basis}=measuredRow;
   return {...base,basis,alpha_per_m,beta_per_m,k,uniform_local_M:internalGain(alpha_per_m,beta_per_m)};
  }
  const t=(bias_V-end.bias_V)/(breakdownV-end.bias_V), alpha_per_m=end.alpha_per_m+t*(criticalAlpha-end.alpha_per_m);
  const beta_per_m=end.k*alpha_per_m;
  return {...base,basis:bias_V===breakdownV?'assumed_breakdown_endpoint':'linear_extrapolation_fixed_k',
   alpha_per_m,beta_per_m,k:end.k,uniform_local_M:bias_V===breakdownV?null:internalGain(alpha_per_m,beta_per_m)};
 };
 const extrapBiases=[...new Set([end.bias_V+.25*(breakdownV-end.bias_V),(end.bias_V+breakdownV)/2,
  end.bias_V+.75*(breakdownV-end.bias_V),...breakdownVoltages.filter(v=>v<end.bias_V&&v>breakdownV)])].sort((a,b)=>b-a);
 const rows=[...measured.map(r=>r.bias_V),...extrapBiases,breakdownV].map(evaluate);
 const Coefficients=rows.flatMap(r=>carriers.map(carrier=>({material_id:materialId,carrier,field_V_per_m:r.field_V_per_m,
  coefficient_per_m:carrier==='electron'?r.alpha_per_m:r.beta_per_m,coefficient_definition:'local',threshold_eV:0,
  source:r.basis+' · '+referenceV+' V 기준 · 항복 '+breakdownV+' V',provenance:'assumed'})));
 const sample_id=materialId+'-800nm';
 // Keep the full coefficient grid but use representative biases for the expensive branching runs.
 const measuredBiases=Array.from({length:5},(_,i)=>measured[Math.round(i*(measured.length-1)/4)].bias_V);
 const biases=[...new Set([...measuredBiases,...extrapBiases])];
 const Field=biases.map(bias_V=>({sample_id,bias_V,field_model:'terminal_voltage_assumption',source:fieldSource,provenance:'assumed'}));
 const Generation=biases.map(bias_V=>({sample_id,bias_V,wavelength_nm:wavelengthNm,generation_model:'uniform',
  source:generationSource,provenance:'assumed'}));
 const Samples=[{sample_id,material_id:materialId,thickness_nm:thicknessNm,injection_type:'internal_pair',
  source:'800 nm · 내부 광생성 계산용',provenance:'assumed'}];
 const input={tables:{Samples,Field,Generation,Coefficients},settings:{referenceV,materialId,sampleId:sample_id,wavelengthNm,
  gridPoints:101,refine:true,trials:10000,seed:20261124,fieldMin:Math.abs(referenceV)/width,
  fieldMax:Math.abs(breakdownV)/width,part2Mode:'both',firstStartNm:thicknessNm/2}};
 return {materialId,input,rows,targets:breakdownVoltages.map(evaluate)};
}

function summarizeStage(scenario,section,result){
 const common={scenario:scenario.materialId,section};
 if(section===5)return result.tables.CoefficientVsBias.map(r=>({...common,bias_V:r.bias_V,status:r.coefficient_status,
  field_V_per_m:r.field_V_per_m,alpha_per_m:r.alpha_per_m,beta_per_m:r.beta_per_m,k:r.k}));
 const named=section===6?'GainVsBias':'Gains';
 return result.tables[named].map(r=>{
  const diagnostics=result.tables.Diagnostics.find(d=>d.bias_V===r.bias_V&&(section!==6||!d.record));
  const first=result.tables.Diagnostics.filter(d=>d.bias_V===r.bias_V&&d.record==='first_ionization');
  return {...common,bias_V:r.bias_V,Msim:r.Msim,Fsim:r.Fsim,MC_SE:r.MC_SE,status:r.status,
   MC_censored:r.mc_truncated_trials,iteration_status:diagnostics?.iterationStatus,
   moment_status:diagnostics?.secondMomentStatus,grid_change:diagnostics?.relativeGridChange,
   first_II_e:r.first_II_e??first?.find(d=>d.carrier==='electron')?.event_probability,
   first_II_h:r.first_II_h??first?.find(d=>d.carrier==='hole')?.event_probability,
   first_status:first?.length?first.map(d=>d.status).join(' / '):undefined};
 });
}

export function analyzeSelectiveWorkbook(bytes,filename){
 const sweep=readSelectiveSweep(readWorkbookSheets(bytes));
 if(!sweep)throw Error('h,e 기반 소자 시트에서 Voltage 및 전자·정공 1550/dark 열을 확인하세요.');
 const {raw,skipped}=sweep;
 const inverses=referenceVoltages.map(v=>runInverse(raw,v,filename));
 const scenarios=inverses.flatMap(inverse=>breakdownVoltages.map(v=>prepareScenario(inverse,v)));
 const summary={
  Source:[{workbook:filename,sha256:createHash('sha256').update(bytes).digest('hex'),sheet:sheetName,raw_unit:'A/nm²',
   valid_rows:raw.length,incomplete_rows:skipped.length,thickness_nm:thicknessNm,wavelength_nm:wavelengthNm,
   field_assumption:fieldSource,generation_assumption:generationSource,
   model:'양쪽 선택 주입·국소 계수·무증배 기준 및 바이어스 독립 일차 광전류 가정',
   extrapolation:'마지막 전압의 k 고정, alpha를 국소 항복값까지 선형 외삽. 항복에서 유한 M 없음.'}],
  RawCurrentDensity:raw,SkippedRows:skipped,References:inverses.map(r=>r.reference),
  LocalInversion:inverses.flatMap(r=>r.rows),Targets:scenarios.flatMap(r=>r.targets),
  ScenarioCurves:scenarios.flatMap(r=>r.rows),StageResults:[]
 };
 return {inverses,scenarios,summary};
}

async function main(){
 const [workbook,outDir]=process.argv.slice(2);
 if(!workbook||!outDir)throw Error('사용법: node scripts/link_selective_workbook.mjs <data set.xlsx> <출력 폴더>');
 const {inverses,scenarios,summary}=analyzeSelectiveWorkbook(await readFile(workbook),basename(workbook));
 await mkdir(outDir,{recursive:true});
 const json=(name,data)=>writeFile(join(outDir,name+'.json'),JSON.stringify(data,null,2)+'\n');
 for(const inverse of inverses)await json('inverse-ref'+Math.abs(inverse.reference.reference_V),inverse.input);
 for(const scenario of scenarios){
  await json(scenario.materialId,scenario.input);
  for(const section of [2,3,4,5,6]){
   const result=runStudy({section,...scenario.input});
   summary.StageResults.push(...summarizeStage(scenario,section,result));
  }
  process.stdout.write(scenario.materialId+' · 2~6번 실행 완료\n');
 }
 await writeFile(join(outDir,'800nm_ionization_results.xlsx'),makeWorkbook(summary));
 await json('800nm_ionization_results',summary);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
