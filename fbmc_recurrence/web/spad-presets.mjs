// Saleh et al. 2000, p.629 Table I DSMT All Devices; thresholds p.631.
const law={
  electron:{A:5.81e8,Ecrit:2.17e8,exponent:.94,thresholdEv:1.7,speedMps:1e5},
  hole:{A:3.17e8,Ecrit:2.09e8,exponent:.95,thresholdEv:1.4,speedMps:8e4}
};
const fieldsByWidth=[
  [55,[5,6,7,8,9,10,11,12]],
  [250,[3,3.4,3.8,4.2,4.6,5,5.4,5.8]],
  [500,[2.4,2.8,3,3.2,3.4,3.6,3.8,4.2]]
];
export function spadExamples(){
  const common={seed:20261124,trials:10000,threshold:30,windowS:500e-12,maxEvents:10000,impactIonization:true};
  const examples=fieldsByWidth.map(([nm,fields])=>({
    id:'dolgos_rpl_'+nm,title:'Fig. 9·10 판정 조건 · GaAs RPL · '+nm+' nm',
    input:{model:'spad_rpl',...common,...structuredClone(law),widthM:nm*1e-9,biasesV:fields.map(f=>Number((f*nm*.01).toFixed(6)))},
    note:'Dolgos Fig. 9·10의 두께·시행·판정 조건. 계수는 Saleh Table I의 GaAs DSMT이며, 전자·정공 속도 100·80 km/s와 균일전계 전압 격자는 검산 가정입니다. 55 nm는 Saleh 표의 두께 범위 밖입니다.'
  }));
  examples.push({id:'dolgos_fb_55',title:'Fig. 9·10 판정기 연결 · GaAs full-band · 55 nm 소표본',
    input:{model:'spad_fb',...common,widthM:55e-9,biasesV:[3,5],trials:2,materialId:'gaas_n7',initialEnergyEv:.01,phonons:true,maxStepS:2e-15,maxEnergyStepEv:.05,maxSteps:20000,maxGeometryChecks:40000000,daughterDivisions:8},
    note:'Dolgos의 10 meV 단일 전자와 관측창을 사용합니다. local-EPM 표, 주입 k 분포, 산란 및 자손 에너지 모형에 차이가 있습니다. 전압당 2회는 연결 확인용이며 원문 10,000회와 다릅니다.'});
  const dos=structuredClone(examples.at(-1));
  dos.id='dolgos_fb_dos_55';dos.title='Fig. 9·10 판정 · 2011 DOS 기반 이온화율·에너지 분배 · 55 nm';
  delete dos.input.daughterDivisions;
  dos.input.dosKernel={dosStepEv:.10,divisions:8,prefactorElectron:.03,prefactorHole:1000};
  dos.note+=' 2011년 식 (13)–(17), Table II를 사용합니다. 밴드별 local-EPM DOS 근사이며 원문의 보정 DOS는 미확보입니다. 0.10 eV와 적분 8분할은 검산용 설정입니다.';
  examples.splice(examples.length-1,0,dos);
  const hybrid=structuredClone(dos);
  hybrid.id='dolgos_gamma_fb_55';hybrid.title='Fig. 9·10 · 저에너지 Γ 해석 수송 · 55 nm 검산';
  hybrid.input.gammaAngularDivisions=4;
  hybrid.note+=' 0.4 eV 아래 Γ 영역은 S22 해석식입니다. 바깥 격자와의 연결 구간은 수치 근사이며 valley별 보정과 원문 재현은 미완료입니다.';
  examples.splice(examples.length-1,0,hybrid);
  return examples;
}
