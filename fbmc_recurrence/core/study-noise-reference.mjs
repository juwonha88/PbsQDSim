import {coefficient} from './local.mjs';
import {bulkToEnabled} from './nonlocal.mjs';

const doi='Tao et al. 2024 · DOI 10.1021/acsphotonics.4c01343';
const figure=doi+' · Fig. 7 (p. 4851)';
const sample_id='QW40-Fe',material_id='GaAs-GaAsBi-QW40',thickness_nm=605;
const laws=[['electron',2.25e7,6.05e7,1.81,2.5],['hole',1.78e7,6.40e7,2.06,3]];
const grid=[2e7,2.5e7,3e7,3.2e7,3.4e7,3.5e7,3.6e7,3.7e7,3.8e7,3.9e7,3.93e7,3.94e7,3.95e7,3.96e7,3.97e7];

export function mqwNoiseInputs(){
 const Samples=[{sample_id,material_id,thickness_nm,injection_type:'electron',
  source:doi+' · QW40 및 455 nm 전자 주입',provenance:'literature'}];
 const Field=grid.flatMap(E=>[0,thickness_nm].map(x_nm=>({sample_id,bias_V:-E*(thickness_nm*1e-9),x_nm,field_V_per_m:E,
  source:'유효 균일 전계 스캔 · Vact = E × 605 nm',provenance:'assumed'})));
 const Coefficients=laws.flatMap(([carrier,A,Ecrit,exponent,threshold_eV])=>grid.map(field_V_per_m=>({
  material_id,carrier,field_V_per_m,threshold_eV,coefficient_definition:'enabled',
  coefficient_per_m:bulkToEnabled(coefficient(field_V_per_m,{A,Ecrit,exponent}),threshold_eV/field_V_per_m),
  source:doi+' · Table 2 A,B,C 및 Fig. 7 문턱 · 균일장에서 a_enabled = α_bulk/(1−α_bulk d) 적용',provenance:'assumed'
 })));
 return {Samples,Field,Coefficients};
}

// Centers on the unresized 561 × 597 image embedded in Fig. 7. Ambiguous overlaps are omitted.
const electronMarkers=[
 ['red',[[236,342.5],[306.5,283.5],[330,266.5],[354.5,250.5],[436.5,202],[469,182.5]]],
 ['green',[[233.5,353.5],[264.5,327],[310.5,300],[340,280.5]]],
 ['blue',[[169,401.5],[203.5,370.5],[271.5,310.5],[321.5,283.5],[352.5,269],[397.5,236.5],[440.5,213.5]]]
];
const mixedMarkers=[[164.5,364.5],[188.5,332.5],[212.5,304.5],[228.5,281.5],[249,257.5],[272.5,229.5],
 [305.5,193.5],[347.5,151],[387.5,122.5],[401.5,109.5],[433.5,83]];
const gaasMarkers=[[192,290],[205,278],[218,259.5],[235.5,244.5],[257,210],[283,176],[317.5,129.5]];
const rplCenters=[[423,196.5],[456,169.5],[490,142]];
const rawPoint=([x,y],series,curve_kind)=>({M:1+(x-84)*14/474,F:1+(485-y)*5/473,series,curve_kind,
 source:figure+' · 원본 그림의 좌표 판독',provenance:'figure_digitized',paper_x_px:x,paper_y_px:y});
const rpl=()=>rplCenters.map(p=>rawPoint(p,'원문 QW40 RPL선','paper_model'));

export function mqwNoiseReference(){
 return [...electronMarkers.flatMap(([color,points])=>points.map(p=>({...rawPoint(p,'원문 QW40 전자 실측','paper_measured'),
  wavelength_nm:455,paper_marker_color:color}))),
 ...mixedMarkers.map(p=>({...rawPoint(p,'원문 QW40 혼합 실측','paper_measured'),wavelength_nm:780})),
 ...gaasMarkers.map(p=>rawPoint(p,'원문 벌크 GaAs 실측','paper_measured')), ...rpl()];
}

export function mqwNoiseComparison(gains){
 const reference=rpl();
 const tolerance=7*5/473; // Source-line width plus axis/center digitization allowance.
 return gains.filter(r=>r.sample_id===sample_id&&Number.isFinite(r.Msim)&&Number.isFinite(r.Fsim)).map(r=>{
  const hi=reference.findIndex(p=>p.M>=r.Msim);
  const covered=hi>0||(hi===0&&r.Msim===reference[0].M);
  const [lo,up]=covered?[reference[Math.max(0,hi-1)],reference[hi]]:[null,null];
  const reference_F=covered?(lo===up?lo.F:lo.F+(up.F-lo.F)*(r.Msim-lo.M)/(up.M-lo.M)):null;
  const F_residual=reference_F===null?null:r.Fsim-reference_F;
  return {sample_id,bias_V:r.bias_V,wavelength_nm:r.wavelength_nm,field_V_per_m:r.field_V_per_m,M:r.Msim,F:r.Fsim,
   reference_F,reference_lower_M:lo?.M??null,reference_upper_M:up?.M??null,reference_lower_F:lo?.F??null,reference_upper_F:up?.F??null,
   F_residual,reference_reading_tolerance:covered?tolerance:null,
   status:!covered?'판독한 원문 RPL선 구간 밖':Math.abs(F_residual)<=tolerance?'판독 허용폭 안 · 겹치는 구간만':'판독 허용폭 밖 · 수치 불일치',
   source:figure+' · QW40 전자 주입의 하단 검은 RPL선 세 점 · 동일 M에서 보간'};
 });
}
