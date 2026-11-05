// Independent literal evaluation of Supplementary Note 6 / Table 3.
// This evaluator is separate from the application core and does not fit parameters.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const directory=path.dirname(fileURLToPath(import.meta.url));
const workbook=JSON.parse(fs.readFileSync(path.join(directory,'fixtures/41565_2024_1831_MOESM4_ESM (1).json'),'utf8'));
function value(sheet,cell){return Number(workbook.sheets.find(x=>x.name===sheet).cells.find(x=>x.cell===cell).value);}
const sourceRows=[
 {ligand:'EthaneDT',row:5,d_nm:3.86,n:152,vbr_V:12.7,threshold_eV:.437,localization_per_nm:.25,pbar_table:.792},
 {ligand:'PropaneDT',row:6,d_nm:4.06,n:144,vbr_V:21.3,threshold_eV:.224,localization_per_nm:.18,pbar_table:.452},
 {ligand:'PentaneDT',row:7,d_nm:4.30,n:136,vbr_V:25.2,threshold_eV:.189,localization_per_nm:.17,pbar_table:.285},
];
const rows=sourceRows.map(p=>{
 const ai=.13,exponent=3.7,ae=.5,j0_mA_cm2=1;
 const M_from_formula=ai*Math.exp(-p.threshold_eV)*p.vbr_V/(1-(1/p.vbr_V)**exponent);
 const M_published=value('Fig.3d','C'+p.row);
 const current_published_sim=value('Fig.3e','C'+p.row);
 const current_experiment=value('Fig.3e','D'+p.row);
 function calculate(pbar,M){
  const P=Math.exp(-p.localization_per_nm*p.d_nm)*pbar;
  const step_factor=M*P;
  const log10_current=Math.log10(j0_mA_cm2*ae)+p.n*Math.log10(step_factor);
  const underflow=log10_current<Math.log10(Number.MIN_VALUE);
  return {pbar_fraction:pbar,P,step_factor,log10_current,current_mA_cm2:underflow?null:10**log10_current,underflow};
 }
 return {...p,ai,exponent,ae,j0_mA_cm2,M_from_formula,M_published,M_relative_error:(M_from_formula-M_published)/M_published,
  current_published_sim,current_experiment,
  table_pbar_as_fraction_tabulated_M:calculate(p.pbar_table,M_published),
  table_pbar_as_fraction_formula_M:calculate(p.pbar_table,M_from_formula),
  figure_pbar_percent_tabulated_M:calculate(p.pbar_table/100,M_published),
  required_step_for_published_current:(current_published_sim/(j0_mA_cm2*ae))**(1/p.n)};
});
const report={
 evaluated_utc:new Date().toISOString(),
 status:'literal_published_equations_do_not_reproduce_published_values',
 arithmetic_status:'mismatch_without_fitting_or_parameter_changes',
 source_ambiguities:[
  {id:'fig3e_series_labels',detail:'Main Fig3e red Simulation approximately 125.7/372.5/39.7 and black Experiment approximately 102.9/275.6/69.8 appear opposite the XLSX Simulation/Experiment headers. Original XLSX headers and values are preserved; current_published_sim/current_experiment refer to XLSX labels only.'},
  {id:'fig3d_M_values',detail:'Main Fig3d blue M markers are approximately 1/2/3, whereas Table3 and XLSX Fig3d give 1.364/2.366/3.629. No series is silently corrected.'},
  {id:'pbar_units',detail:'XLSX Fig3d header says percent; Supplementary Table3 and main figure show unitless labels. Both interpretations are evaluated.'},
  {id:'dimensionful_exponents',detail:'The M formula omits explicit energy and voltage normalization scales. The printed localization expression has a distance factor while Table3 labels the coefficient 1/nm.'},
 ],
 visual_audit:{method:'PyMuPDF rendered pages and manual image inspection',pages:'Supplement PDF31–36 and main PDF5 plus high-resolution Fig3cde clip',formula_and_table_transcription:'confirmed'},
 formula_M:'[ai exp(-Eth)] * VBR / [1-(1/VBR)^m]',
 formula_current:'j0 ae [M exp(-an d) pbar]^n',
 energy_convention:'Eth numerical value in eV, as printed in Table 3. The paper does not provide an explicit energy scale in exp(-Eth).',
 source:{supplement:'avalanch effect, pbs qd, nature elec (2).pdf',equation_pdf_pages:[33,34,35],parameter_pdf_pages:[35,36],workbook:workbook.source,workbook_sha256:workbook.sha256},
 interpretation:'No hidden scaling or corrective fit. pbar is evaluated both as a fraction and as the percent indicated in the Fig3d source-data header. Neither interpretation resolves the discrepancy.',
 rows,
};
fs.writeFileSync(path.join(directory,'hopping_reproduction.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,rows:rows.map(r=>({ligand:r.ligand,M_formula:r.M_from_formula,M_published:r.M_published,current_formula:r.table_pbar_as_fraction_tabulated_M.current_mA_cm2,current_published:r.current_published_sim}))},null,2));
