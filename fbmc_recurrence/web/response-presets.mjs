// Slide 1 vector vertices, see scripts/read_eqe_slide.py. Voltage, EQE at 1550 and 1600 nm (%).
const panels=[
  ['FPA-S · 적색 패널 A (image2.emf)',[[-20,593.09,393.36],[-15,345.41,236.30],[-10,105.66,71.72],[-5,17.47,10.77]]],
  ['FPA-S · 적색 패널 B (image3.emf)',[[-20,381.32,362.26],[-15,126.04,95.85],[-10,54.34,37.55],[-5,9.81,8.87]]],
  ['OLA · 보라색 대조군 (image4.emf)',[[-20,31.66,41.64],[-15,19.07,25.24],[-10,14.99,19.75],[-5,9.09,12.33],[-1,6.79,9.67]]]
];
export function responseExamples(){
  const list=[];
  for(const [i,[sample,rows]] of panels.entries())for(const [j,wavelengthNm] of [1550,1600].entries()){
    list.push({id:'slide_eqe_'+i+'_'+wavelengthNm,title:sample+' · '+wavelengthNm+' nm',
      input:{model:'eqe_ratio',sample,wavelengthNm,referenceV:-10,conditions:rows.map(row=>({biasV:row[0],eqePercent:row[j+1]}))},
      note:'데이터 set.pptx p.1의 벡터 곡선에서 읽은 근사값입니다. 암전류 차감 완료. 기준 후보 −10 V를 −15 V 등으로 바꿀 수 있습니다. 적색 두 패널은 독립 입력이며 정확한 두께와 시료 ID는 미확인입니다.'});
  }
  const w=800e-9;
  list.push({id:'assumed_internal_linear',title:'내부 광생성 · 800 nm 가정 입력 · 시료 물성 미검증',
    input:{model:'linear_gain',electron:{A:2e6,Ecrit:4e7,exponent:1.5,thresholdEv:1.2},hole:{A:2e5,Ecrit:4e7,exponent:1.5,thresholdEv:1.2},
      conditions:[-5,-10,-15,-20].map(biasV=>({biasV,fieldProfile:[{x:0,field:-biasV/w},{x:w,field:-biasV/w}],generationProfile:[{x:0,weight:1},{x:w,weight:1}]})),
      gridPoints:51,trials:10000,seed:20261124,maxEvents:1000,maxParticles:1000,maxTotalParticles:200000,tailThreshold:2},
    note:'research/material_requirements의 기존 가정 법칙으로, 800 nm와 균일 내부 생성을 가정합니다. PPT 시료의 실측 두께·전계·이온화율을 대입한 사례가 아닙니다. 전압마다 외부 전계 및 깊이별 자유전하 생성 분포를 입력할 수 있습니다.'});
  return list;
}
