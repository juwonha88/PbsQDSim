// Paper conditions, not successful figure reproduction presets.
export function bulkTransportExamples(){return ['electron','hole'].map(species=>{const input={...fullbandExamples()[0].input,model:'bulk_transport',injection:{kind:species},fieldVpm:1e6,impactIonization:false,ionizationCarriers:'both',trials:4,maxTimeS:6e-13,warmupS:2e-13};for(const k of ['kernelTraining','maxParticles','daughterDivisions','boundaryBirth','widthM'])delete input[k];return {id:'bulk_s16_'+species,title:'Pilotto Fig.1 축 조건 · '+species+' · 10⁴ V/cm · 모델 검증 실패',input,note:'S16 p.2 Fig.1, 300 K와 전계 축 10⁴ V/cm를 사용한 bulk 수송 검사입니다. 원문 보정 물성 및 곡선 재현은 미완료입니다. 출생 10 meV는 S14의 별도 규약이고, 관찰·평형화 시간과 궤적 수는 수치 설정이며 수렴 검증이 필요합니다. II를 끈 분포의 속도·에너지만 측정합니다.'};});}
export function firstIonizationExamples(){return fullbandExamples().map(e=>{const input={...structuredClone(e.input),model:'first_ionization',probePositionM:0,birthConvention:'inward_flux',positionBins:20,trials:4};for(const k of ['kernelTraining','maxParticles','daughterDivisions','boundaryBirth'])delete input[k];return {...e,id:'first_'+e.id,input,title:e.title+' · 첫 II 계수',note:e.note+' 여기서는 S16 Eqs.(3),(6)의 공간 계수를 추출합니다. 일차 출생 전자의 첫 II만 사용하며 표본 수 4은 기능 확인용입니다.'};});}
export function fullbandExamples(){const input={model:'fullband',materialId:'gaas_n7',widthM:1e-7,fieldVpm:5.2e7,initialEnergyEv:.01,injection:{kind:'electron'},boundaryBirth:'inward_flux',trials:2,seed:42,maxTimeS:4e-12,maxStepS:2e-15,maxEnergyStepEv:.05,maxSteps:10000,maxParticles:200,maxGeometryChecks:40000000,daughterDivisions:8,impactIonization:true,ionizationCarriers:'electron',phonons:true,kernelTraining:false};return [4,6,10].map((reverseV,i)=>({id:'gaas_s16_'+reverseV,title:'Pilotto 2020 Fig.10'+['a','b','c'][i]+' 조건 · 100 nm / '+reverseV+' V · 모델 검증 실패',input:{...structuredClone(input),fieldVpm:(reverseV+1.2)/1e-7},note:'S16 PDF p.4 Fig.10: 100 nm, Vrev='+reverseV+' V, hole II off. Vbi=1.2 V는 같은 원문 p.2 Fig.4. 균일 전계 F=(Vrev+Vbi)/W로 근사합니다. 10 meV 전자 출생은 S14 Dolgos 2011 p.8 III절의 별도 규약입니다. 밴드/산란 보정은 원문과 다르며 재현 성공 예제가 아닙니다. 단일 조건 수송으로, Fig.10의 α(x|x′) 곡선을 직접 생성하지 않습니다.'}));}

export function bulkSweepExamples(){
  const sweeps=bulkTransportExamples().map(example=>{
    const input={...structuredClone(example.input),fieldValuesVpm:[1e4,1e5,1e6,1e7]};
    delete input.fieldVpm;
    return {...example,id:example.id+'_sweep',title:example.title+' / 전계 목록',input,
      note:example.note+' 전계 목록은 원문 가로축에서 선택했습니다. 수치 수렴은 미검증입니다.'};
  });

  const velocity=structuredClone(sweeps[0]);
  velocity.id='bulk_s14_gamma_velocity';
  velocity.title='Dolgos Fig. 7(a) · Γ 전자 이동 속도 · 세 전계';
  Object.assign(velocity.input,{gammaAngularDivisions:4,fieldValuesVpm:[1e5,4e5,1e6],
    trials:8,maxTimeS:2e-12,warmupS:5e-13});
  velocity.note='S14 Fig. 7(a)의 세 전계에서 국소 EPM과 해석적 Γ를 연결해 평균 이동 속도를 구합니다. 표본 8개와 관찰 시간은 탐색 조건입니다.';

  const paths=['electron','hole'].map(species=>{
    const example=structuredClone(velocity);
    example.id='bulk_s14_paths_'+species;
    example.title='Dolgos Fig. 8 · 연속 II 거리 · '+species;
    Object.assign(example.input,{injection:{kind:species},fieldValuesVpm:[5e7,8e7],
      impactIonization:true,trials:1,maxTimeS:1e-12,warmupS:2e-13,
      pathMeasurement:{lengthDefinition:'axial_separation',dosStepEv:.1,divisions:8}});
    example.note='S22 p.91 및 S23 p.117의 동일 종 추적을 적용합니다. 미확정 시행이 있거나 완전한 사건 사이 구간이 없으면 계수가 비어 있습니다.';
    return example;
  });

  const measured=structuredClone(paths[1]);
  measured.id='bulk_s14_hole_15ps';
  measured.title='Dolgos Fig. 8(b) · 정공 평균 거리 검산 · 15 ps';
  delete measured.input.fieldValuesVpm;
  Object.assign(measured.input,{fieldVpm:8e7,warmupS:5e-12,maxTimeS:15e-12,maxRuntimeMs:105000,maxSteps:30000});
  measured.note='5 ps 평형화 후 10 ps 동안 정공 계보 하나를 추적합니다. 관측된 구간 수와 평균 거리로 계수를 계산합니다. 원문 장시간 통계와의 일치는 미검증입니다.';
  const longerPaths=[];
  for(const [species,ps,panel] of [['electron',15,'a'],['hole',30,'b']]){
    for(const field of [5e7,8e7]){
      const example=structuredClone(measured);
      example.id='bulk_fig8_'+species+'_'+field+'_'+ps;
      example.title='Dolgos Fig. 8('+panel+') · '+(species==='electron'?'전자':'정공')+' · '+(field/1e7)+'×10⁷ V/m · '+ps+' ps';
      Object.assign(example.input,{injection:{kind:species},fieldVpm:field,maxTimeS:ps===15?15e-12:30e-12,maxRuntimeMs:30000});
      example.note='단일 궤적 저장·재개로 실행합니다. 첫 5 ps를 제외합니다. 전계·관찰 시간·시드는 비교용으로 정한 값이며 원문의 장시간 계산과 차이가 있습니다.';
      longerPaths.push(example);
    }
  }
  return [...sweeps,velocity,...paths,measured,...longerPaths];
}
