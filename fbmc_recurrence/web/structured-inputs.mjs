// Presentation-only input contracts. Physical calculations and final numerical validation stay in core/.
const N=(label='',extra={})=>({type:'number',label,...extra}),S=(label='',extra={})=>({type:'string',label,...extra});
const E=(values,label='',extra={})=>({type:'enum',values,label,...extra}),B=(label='')=>({type:'boolean',label});
const O=(fields,label='',extra={})=>({type:'object',fields,label,...extra}),A=(item,label='',min=1)=>({type:'array',item,label,min});
const V=(label='',min=1)=>({type:'vector',label,min}),opt=s=>({...s,optional:true}),nullable=s=>({type:'nullable',inner:s});
const modelKeys=['branching'];
const cp=(v={})=>v.kind==='zero'?O({kind:E(['zero'],'명시적 영 계수 법칙')},'이온화 계수'):O({A:N('A [m⁻¹]'),Ecrit:N('특성 전계 [V/m]'),exponent:N('전계 의존성 지수 m (>0)')},'이온화 계수');
const carrier=()=>O({...cp().fields,thresholdEv:N('문턱 에너지 [eV]')});
const profile=()=>A(O({x:N('좌표 [m]'),field:N('전계 [V/m]')}),'전계 분포',2);
const boundary=()=>O({potential:N('전위 [V]'),nEq:N('전자 평형 밀도 [m⁻³]'),pEq:N('정공 평형 밀도 [m⁻³]'),sElectron:N('전자 교환 속도 [m/s]'),sHole:N('정공 교환 속도 [m/s]')});
const measurement=v=>O({mode:E(['none','single_pole'],'측정기 모델'),...(v?.mode==='single_pole'?{bandwidthHz:N('대역폭 [Hz]'),initialCurrentA:N('초기 측정 전류 [A]')}:{})});
const electrostatics=()=>O({x_m:V('절점 좌표 [m]',2),relativePermittivity_cell:V('셀 상대유전율'),fixedCharge_C_m3_cell:V('셀 고정 전하 [C/m³]'),leftVoltage_V:N('왼쪽 전위 [V]'),rightVoltage_V:N('오른쪽 전위 [V]')});
function contact(v={}){return O({temperatureK:N('온도 [K]'),Nc_m3:N('전자 DOS [m⁻³]'),Nv_m3:N('정공 DOS [m⁻³]'),bandgapEv:N('밴드갭 [eV]'),electronBarrierEv:N('전자 장벽 [eV]'),holeBarrierEv:N('정공 장벽 [eV]'),reservoirMode:opt(E(['equilibrium','independent'],'reservoir 모드')),gapToleranceEv:opt(N('밴드갭 수치 허용차 [eV]')),exchange:O({mode:E(['surface_velocity','richardson'],'교환 모드'),...(v.exchange?.mode==='surface_velocity'?{electron_m_s:N('전자 표면속도 [m/s]'),hole_m_s:N('정공 표면속도 [m/s]')}:v.exchange?.mode==='richardson'?{electron_A_m2_K2:N('전자 Richardson 계수 [A m⁻² K⁻²]'),hole_A_m2_K2:N('정공 Richardson 계수 [A m⁻² K⁻²]')}:{})}),imageLowering:opt(O({permittivity_F_m:N('유전율 [F/m]'),fieldMagnitude_V_m:N('전계 크기 [V/m]'),carrier:E(['electron','hole','both'],'적용 캐리어')}))});}
function contactModels(v={}){return O({potentialConvention:E(['provided_potential','external_bias_plus_built_in'],'전위 정의'),...(v.potentialConvention==='external_bias_plus_built_in'?{appliedVoltageV:N('외부 인가 전압 [V]')}:{}) ,left:contact(v.left),right:contact(v.right)});}
function conditionTable(v={}){let tensor=N('표 물성값');for(let i=0;i<(v.axes?.length||1);i++)tensor=A(tensor,'표 값 차원 '+(i+1));return O({quantity:E(['mobility','ionizationCoefficient','permittivity','trapDensity'],'물성 종류'),unit:S('물성 단위 · quantity 계약과 일치'),axes:A(O({name:S('고유 축 이름'),unit:S('축 단위'),values:V('증가하는 축 좌표')}),'물성 표 축'),values:tensor,source:opt(S('출처'))});}
const record=(label='',min=1,item=N())=>({type:'record',item,label,min});
const mc=v=>O({trials:N('시행 수'),seed:N('난수 seed'),maxEvents:N('시행당 사건 한도'),maxParticles:N('시행당 입자 한도'),maxTotalParticles:opt(N('전체 입자 한도')),velocityElectron:opt(N('전자 속도 [m/s]')),velocityHole:opt(N('정공 속도 [m/s]')),velocityProfile:opt(A(O({x:N('좌표 [m]'),velocityElectron:N('전자 속도 [m/s]'),velocityHole:N('정공 속도 [m/s]')}),'속도 분포',2)),timeBins:opt(N('시간 bin 수')),maxTime:opt(N('최대 시간 [s]'))});
function nonlocal(v={}){return O({model:E(['nonlocal'],'모델'),fieldProfile:profile(),electron:carrier(),hole:carrier(),injection:O({kind:E(['electron','hole','pair','generation'],'주입 방식'),...(v.injection?.kind==='pair'?{position:N('광쌍 주입 위치 [m]')}:{})}),...(v.injection?.kind==='generation'?{generationProfile:A(O({x:N('좌표 [m]'),weight:N('생성 가중치')}),'생성 분포',2)}:{}),gridPoints:N('공간 격자 수'),refine:opt(B('격자 세분화 검사')),relativeTolerance:opt(N('상대 격자 허용차')),residualTolerance:opt(N('잔차 허용차')),mc:opt(mc(v.mc))});}
function device(){return O({model:E(['device'],'모델'),closure:E(['fixed_charge_unidirectional_local_drift'],'수송 closure'),velocityModel:E(['linear_mobility'],'속도 법칙'),electrostatics:electrostatics(),electronMobility_m2_Vs_cell:V('셀 전자 이동도 [m²/(V·s)]'),holeMobility_m2_Vs_cell:V('셀 정공 이동도 [m²/(V·s)]'),primaryGeneration_m3_s_cell:V('셀 자유 쌍 생성률 [m⁻³s⁻¹]'),electronInjection_m2_s:N('전자 유입 [m⁻²s⁻¹]'),holeInjection_m2_s:N('정공 유입 [m⁻²s⁻¹]'),alpha_per_m_cell:V('셀 α [m⁻¹]'),beta_per_m_cell:V('셀 β [m⁻¹]'),impactIonization:B('충돌 이온화 사용'),initialPairs_m3_cell:opt(V('셀 초기 광쌍 밀도 [m⁻³]')),timeEdges_s:opt(V('수집 시간 경계 [s]',2))});}
const selectionGroup=(label,options)=>({label,options});
function dd(v={},derived={}){
 const fields={model:E(['dd'],'모델'),closure:E(['nondegenerate_uniform_band_sg'],'DD closure'),x:V('절점 좌표 [m]',3),epsilonRelative:V('셀 상대유전율'),fixedCharge:V('절점 고정 전하 [C/m³]'),temperatureK:N('온도 [K]'),...(!derived.contacts?{intrinsicDensity:V('절점 고유 밀도 [m⁻³]')}:{}) ,...(!derived.generation?{generation:V('절점 자유 쌍 생성률 [m⁻³s⁻¹]')}:{}) ,contacts:O({left:boundary(),right:boundary()}),traps:nullable(O({density:V('절점 트랩 밀도 [m⁻³]'),captureElectron:N('전자 포획 계수 [m³/s]'),captureHole:N('정공 포획 계수 [m³/s]'),emissionElectron:N('전자 방출률 [s⁻¹]'),emissionHole:N('정공 방출률 [s⁻¹]'),type:E(['acceptor','donor'],'트랩 종류')})),recombination:nullable(O({bimolecular:N('B [m³/s]'),augerElectron:N('Cn [m⁶/s]'),augerHole:N('Cp [m⁶/s]')})),impactIonization:B('충돌 이온화 사용'),solver:O({maxIterations:N('최대 반복수'),tolerance:N('수렴 허용차'),damping:N('감쇠 계수')}),initialState:opt(O({potential:V('초기 절점 전위 [V]'),n:V('초기 전자 밀도 [m⁻³]'),p:V('초기 정공 밀도 [m⁻³]'),trapOccupancy:nullable(V('초기 트랩 점유율'))}))};
 if(derived.contacts){for(const side of ['left','right'])fields.contacts.fields[side]=O({potential:N('전위 [V]')});if(derived.builtIn)delete fields.contacts.fields.right.fields.potential;}
 return O(fields,'DD 입력',{groups:[selectionGroup('이동도 입력 방식 · 정확히 하나',[{id:'arrays',label:'셀 배열',fields:{mobilityElectron:V('셀 전자 이동도 [m²/(V·s)]'),mobilityHole:V('셀 정공 이동도 [m²/(V·s)]')}},{id:'tables',label:'조건별 물성 표',fields:{mobilityTables:O({electron:conditionTable(v.mobilityTables?.electron),hole:conditionTable(v.mobilityTables?.hole)})}}]),selectionGroup('이온화 계수 입력 방식 · 정확히 하나',[{id:'arrays',label:'셀 배열',fields:{alpha:V('셀 α [m⁻¹]'),beta:V('셀 β [m⁻¹]')}},{id:'laws',label:'전계 계수식',fields:{ionizationLaws:O({electron:cp(),hole:cp()})}},{id:'tables',label:'조건별 물성 표',fields:{ionizationTables:O({electron:conditionTable(v.ionizationTables?.electron),hole:conditionTable(v.ionizationTables?.hole)})}}])]});
}
function optics(v={}){return O({model:E(['optics'],'모델'),closure:E(['incoherent_beer_lambert'],'광학 closure'),areaM2:N('광 조사 면적 [m²]'),spectrumMode:E(['discrete_lines'],'스펙트럼 정의'),spectrum:A(O({wavelengthNm:N('파장 [nm]'),powerDensityWm2:N('선에 적분된 irradiance [W/m²]')}),'입사 스펙트럼'),layers:A(O({name:opt(S('층 이름')),thicknessM:N('층 두께 [m]'),opticalTable:A(O({wavelengthNm:N('파장 [nm]'),alphaPerM:N('흡수 계수 [m⁻¹]'),freeYield:N('자유 쌍 수율 [0..1]')}),'광학 물성')}),'광학 층'),boundaryTable:A(O({wavelengthNm:N('파장 [nm]'),frontReflectance:N('앞면 외부 반사율'),internalFrontReflectance:N('앞면 내부 반사율'),backReflectance:N('뒷면 반사율')}),'광학 경계'),xNodesM:V('절점 좌표 [m]',2),collection:O({mode:E(['not_specified','specified','cell_efficiencies'],'수집 효율 정의'),...(v.collection?.mode==='specified'?{efficiency:N('수집 효율 [0..1]')}:v.collection?.mode==='cell_efficiencies'?{values:V('셀별 수집 효율 [0..1]'),origin:E(['user','solver'],'효율 출처')}:{})}),measurements:opt(A(O({voltageV:N('전압 [V]'),...(v.measurementCurrentMode==='current_density'?{darkCurrentDensityAm2:N('암전류 밀도 [A/m²]'),lightCurrentDensityAm2:N('광전류 밀도 [A/m²]'),primaryCurrentDensityAm2:opt(N('일차 전류 밀도 [A/m²]'))}:{darkCurrentA:N('암전류 [A]'),lightCurrentA:N('광조건 전류 [A]'),primaryCurrentA:opt(N('일차 전류 [A]'))})}),'측정 전류')),photocurrentConvention:opt(E(['signed','magnitude'],'광전류 부호 정의')),measurementPrimarySource:opt(E(['row','optical_model'],'일차 전류 출처')),measurementCurrentMode:opt(E(['current','current_density'],'측정 전류/밀도') )});}
function energy(v={}){const carrier=()=>O({massKg:N('유효질량 [kg]'),initialEnergyEv:N('초기 에너지 [eV]'),thresholdEv:N('이온화 문턱 [eV]'),injectionX:N('주입 좌표 [m]'),initialDirection:E(['alongForce','positiveX','negativeX','isotropic'],'초기 방향'),rates:A(O({energyEv:N('에너지 [eV]'),elastic:N('탄성 산란률 [s⁻¹]'),emission:N('포논 방출률 [s⁻¹]'),absorption:N('포논 흡수률 [s⁻¹]'),ionization:N('이온화 사건률 [s⁻¹]')}),'에너지별 사건률',2)});return O({width:N('소자 폭 [m]'),field:{type:'union',choices:[{label:'균일 signed 전계 [V/m]',schema:N()},{label:'좌표별 전계 분포',schema:profile()}]},electron:carrier(),hole:carrier(),phononEnergyEv:N('포논 에너지 [eV]'),temperatureK:N('온도 [K]'),phononMode:E(['tabulated','boseScaled'],'포논률 정의'),bandgapEv:N('밴드갭 [eV]'),ionizationMode:E(['stopAtFirst','equalSplitCascade'],'이온화 후 처리'),...(v.ionizationMode==='equalSplitCascade'?{maxParticles:N('최대 입자 수')}:{}) ,trials:N('시행 수'),seed:N('난수 seed'),maxTime:N('최대 시간 [s]'),maxStep:N('최대 시간 스텝 [s]'),maxEvents:N('사건 한도'),maxSteps:N('스텝 한도'),energyMaxEv:N('에너지 상한 [eV]'),bins:N('에너지 bin 수')});}
const plot=()=>O({title:S('그래프 제목'),xLabel:S('가로축 제목·단위'),yLabel:S('세로축 제목·단위'),xMin:N('가로축 최소'),xMax:N('가로축 최대'),yMin:N('세로축 최소'),yMax:N('세로축 최대'),logX:opt(B('가로축 로그')),logY:opt(B('세로축 로그')),legendRight:opt(B('범례 오른쪽'))},'그래프 설정');
function figure(v={}){
 let fields={kind:E(['coefficients','noise','electron_gain','uniform_gain','path','gain_from_field'],'계산 종류'),plot:plot()};
 if(v.kind==='coefficients')fields={...fields,quantity:opt(E(['ratio'],'계수 대신 β/α 비율')),fieldMin:N('최소 전계 [V/m]'),fieldMax:N('최대 전계 [V/m]'),points:N('지점 수'),...(v.quantity==='ratio'?{fieldScale:N('전계 표시 배율')}:{inverseFieldScale:N('역전계 표시 배율'),coefficientScale:N('계수 표시 배율')}),branches:A(O({name:S('곡선 이름'),parameters:cp()}),'계수 곡선')};
 if(v.kind==='noise')fields={...fields,gainMin:N('최소 증배율 M'),gainMax:N('최대 증배율 M'),points:N('지점 수'),branches:A(O({name:S('곡선 이름'),k:N('k=β/α')}),'국소 잡음 곡선')};
 if(v.kind==='electron_gain')fields={...fields,electron:cp(),fieldMin:N('최소 전계 [V/m]'),fieldMax:N('최대 전계 [V/m]'),points:N('지점 수'),fieldScale:N('전계 표시 배율'),subtractOne:B('M−1 표시'),branches:A(O({name:S('곡선 이름'),widthM:N('증배 폭 [m]')}),'전자 전용 곡선')};
 if(v.kind==='uniform_gain')fields={...fields,injection:E(['electron','mixed'],'주입 방식'),...(v.injection==='mixed'?{absorption:N('흡수 계수 [m⁻¹]'),illumination:E(['electron_side','hole_side'],'조명 방향')}:{}) ,fieldMin:N('최소 전계 [V/m]'),fieldMax:N('최대 전계 [V/m]'),points:N('지점 수'),fieldScale:N('전계 표시 배율'),subtractOne:B('M−1 표시'),branches:A(O({name:S('곡선 이름'),widthM:N('증배 폭 [m]'),electron:cp(),hole:cp()}),'전자·정공 계수 쌍')};
 if(v.kind==='path')fields={...fields,path:modelSchema('path',v.path),distanceScale:N('거리 표시 배율'),densityScale:N('PDF 표시 배율')};
 if(v.kind==='gain_from_field')fields={...fields,cases:A(O({voltageV:N('표시 전압 [V]'),input:{type:'model',models:['nonlocal']}}),'전압별 실제 전계 입력')};
 return O(fields);
}
function depletion(v={}){
 const photo=v.observable==='photocurrent';
 const branch={name:S('시료 이름'),injection:E(['electron','hole'],'주입 캐리어'),widthM:N('약도핑 영역 폭 [m]'),pCladdingWidthM:N('p 클래딩 폭 [m]'),nCladdingWidthM:N('n 클래딩 폭 [m]'),epsilonRelative:N('상대 유전율'),backgroundDopingM3:N('p형 배경 도핑 [m⁻³]'),pCladdingDopingM3:N('p 클래딩 도핑 [m⁻³]'),nCladdingDopingM3:N('n 클래딩 도핑 [m⁻³]'),junctionAreaM2:N('접합 면적 [m²]'),boundaryMode:E(['zero_bias_capacitance','specified_built_in'],'전계 경계 조건 · C0/내장전위 중 하나'),capacitanceAtZeroF:opt(N('0V 실측 C [F] · C0 모드에서 필수')),builtInVoltageV:opt(N('내장전위 [V] · 직접 모드에서 필수'))};
 if(photo)Object.assign(branch,{absorptionMInv:N('흡수 계수 gamma [m⁻¹]'),electronDiffusionLengthM:N('전자 확산 길이 [m]'),holeDiffusionLengthM:N('정공 확산 길이 [m]'),frontBoundary:E(['absorbing','reflecting'],'입사면 접촉 한계 · 원문 미확인 가정'),backBoundary:E(['absorbing','reflecting'],'뒷면 접촉 한계 · 원문 미확인 가정'),measuredPhotocurrentAtZeroA:N('0V 실측 광전류 [A] · 진폭 보정 기준')});
 return O({observable:E(['photocurrent','gain','gain_minus_one'],'표시 결과 · 조건부 모델'),voltageMin:N('최소 역바이어스 [V]'),voltageMax:N('최대 역바이어스 [V]'),points:N('전압 지점 수'),gridCells:N('공핍 영역 기본 셀 수'),gridTolerance:N('격자 세분화 상대 허용차'),...(photo?{collectionIntervals:N('확산 수집 적분 수 · 짝수'),collectionTolerance:N('수집 적분 세분화 상대 허용차')}:{}),coefficientRegions:A(O({fieldMin:N('구간 시작 전계 [V/m]'),fieldMax:N('구간 끝 전계 [V/m]'),electron:cp(),hole:cp()}),'전계 구간별 계수식 · 경계에서 위 구간 선택'),branches:A(O(branch),'시료별 구조·전계 경계 조건'),plot:plot()});
}
export function modelSchema(model,v={}){
 let s;
 switch(model){
 case'first_ionization':{s=modelSchema('fullband',v);for(const k of ['model','kernelTraining','boundaryBirth','maxParticles','daughterDivisions','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates'])delete s.fields[k];s.fields.injection=O({kind:E(['electron','hole'],'첫 비행 캐리어')});s.fields.trials=N('첫 비행 시행 수 [1..100000]');Object.assign(s.fields,{probePositionM:N('출발 위치 [m] · 경계/내부'),birthConvention:E(['inward_flux','isotropic_shell'],'출생 k 분포 규약'),positionBins:N('위치 bin 수 [2..200]')});break;}
 case'eqe_ratio':s=O({sample:S('시료·패널 이름'),wavelengthNm:N('비교 파장 [nm]'),referenceV:N('기준 전압 [V] · 부호 포함'),conditions:A(O({biasV:N('측정 전압 [V]'),eqePercent:N('암전류 차감 EQE [%]')}),'동일 파장 측정값')});break;
 case'linear_gain':s=O({electron:carrier(),hole:carrier(),conditions:A(O({biasV:N('외부 바이어스 [V] · 부호 포함'),fieldProfile:profile(),generationProfile:A(O({x:N('두께 방향 위치 [m]'),weight:N('자유 쌍 생성 분포 · 상대 가중치')}),'내부 생성 분포',2)}),'전압별 입력'),gridPoints:N('공간 격자 수'),trials:N('전압당 시행 수'),seed:N('난수 seed'),maxEvents:N('시행당 II 사건 한도'),maxParticles:N('동시 대기 입자 한도'),maxTotalParticles:N('전압당 누적 입자 한도'),tailThreshold:N('큰 증배 사건을 셀 기준 m*')});break;
 case'spad_rpl':case'spad_fb':{
  const common={widthM:N('공핍·흡수 경계 사이 두께 [m]'),biasesV:V('역전압 크기 목록 [V] · 오름차순'),threshold:N('동시 생존 II 생성 전하 문턱 · 초과 판정'),windowS:N('시행 관측창 [s]'),trials:N('전압당 시행 수'),seed:N('난수 seed'),maxEvents:N('시행당 사건 한도'),impactIonization:B('충격이온화 활성화'),maxRuntimeMs:opt(N('전체 계산 한도 [ms]'))};
  if(model==='spad_rpl'){
    const ion=label=>O({...carrier().fields,speedMps:N('이동 속도 크기 [m/s]')},label);
    s=O({...common,electron:ion('전자 · 활성화 후 계수'),hole:ion('정공 · 활성화 후 계수')});
  }else{
    const fb=modelSchema('fullband',{}).fields;
    s=O({...common,...Object.fromEntries(['materialId','initialEnergyEv','phonons','maxStepS','maxEnergyStepEv','maxSteps','maxGeometryChecks',...(v.dosKernel?[]:['daughterDivisions'])].map(k=>[k,fb[k]]))});
  }
  if(model==='spad_fb')s.fields.gammaAngularDivisions=opt(N('해석적 Γ 영역 사용 · 각도 분할 수 [1..32]'));
  if(model==='spad_fb')s.fields.dosKernel=opt(O({dosStepEv:N('DOS·율 표 간격 [eV]'),divisions:N('에너지 적분 삼각형 분할'),prefactorElectron:N('전자 Λ [nm⁹ eV/ps]'),prefactorHole:N('정공 Λ [nm⁹ eV/ps]')},'Dolgos 2011 RKA/CMA · 밴드별 DOS 사용'));
  delete s.fields.widthM;delete s.fields.biasesV;
  s.groups=[selectionGroup('전계 입력 · 정확히 하나',[
    {id:'uniform',label:'균일 전계 Vr/W',fields:{widthM:common.widthM,biasesV:common.biasesV}},
    {id:'external',label:'전압별 외부 공핍층 전계',fields:{fieldCases:A(O({biasV:N('역바이어스 크기 [V]'),edgesM:V('공핍층 셀 경계 좌표 [m]',2),fieldsVpm:V('각 셀의 전계 크기 [V/m]')}),'전압별 전계 표')}}
  ])];
  break;
 }
 case'bulk_transport':{s=modelSchema('fullband',v);for(const k of ['model','widthM','fieldVpm','kernelTraining','boundaryBirth','maxParticles','daughterDivisions','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates'])delete s.fields[k];s.fields.injection=O({kind:E(['electron','hole'],'bulk 캐리어')});s.fields.trials=N('독립 궤적 수 [1..512]');s.fields.maxTimeS=N('전체 관찰 시간 [s] · 평형화 포함');s.fields.warmupS=N('평균에서 제외할 평형화 시간 [s]');s.fields.pathMeasurement=opt(O({lengthDefinition:E(['axial_separation','drift_projection','trajectory_length'],'사건 사이 거리 규약'),dosStepEv:N('2011 DOS 에너지 간격 [eV]'),divisions:N('자손 에너지 적분 분할 수')},'Fig. 8 연속 II 거리 측정 · 충격이온화 켬 필요'));s.groups=[selectionGroup('전계 지정 · 정확히 하나',[{id:'scalar',label:'단일 전계',fields:{fieldVpm:N('균일 전계 [V/m]')}},{id:'scan',label:'전계 목록 → 곡선',fields:{fieldValuesVpm:V('증가하는 전계 목록 [V/m]',2)}}])];break;}
 case'fullband':s=O({gammaAngularDivisions:opt(N('해석적 Γ 영역 사용 · 각도 분할 수 [1..32]')),maxRuntimeMs:opt(N('전체 실행 한도 [ms] · 기본 90000')),...((v.injection?.kind&&v.injection.kind!=='pair')?{boundaryBirth:E(['inward_flux','isotropic_shell'],'경계 출생 규약')} : {}),materialId:E(['gaas_n7','gaas_n9','gaas_n13'],'GaAs E(k) 밴드 표 · 미검증 연구 모델'),widthM:N('광활성층 두께 [m]'),fieldVpm:N('균일 전계 크기 [V/m] · 실제 E 방향은 −x'),injection:O({kind:E(['electron','hole','pair'],'주입 종류'),...(v.injection?.kind==='pair'?{positionM:N('광쌍 생성 위치 [m]')}:{})}),initialEnergyEv:N('출생 운동 에너지 [eV]'),phonons:B('음향·비극성·극성 포논 산란'),impactIonization:B('충격이온화와 직접 자손 분기'),ionizationCarriers:E(['both','electron','hole'],'II 적용 캐리어'),trials:N('독립 분기 시행 수 [1..200]'),seed:N('난수 seed'),maxTimeS:N('입자당 시간 한도 [s]'),maxStepS:N('최대 시간 스텝 [s]'),maxEnergyStepEv:N('스텝당 최대 전계 에너지 변화 [eV]'),maxSteps:N('입자당 스텝 한도'),maxParticles:N('시행당 누적 입자 한도'),maxGeometryChecks:N('요청 전체 밴드 기하 연산 한도'),daughterDivisions:N('자손 에너지 삼각 구적 분할 수 [2..32]'),kernelTraining:B('추가로 상태 커널 생성 → 평균 재귀 실행 · 검증 전'),...(v.kernelTraining?{kernelSpacePoints:N('커널 공간 격자 수 [2..9]'),samplesPerState:N('커널 상태당 시행 수 [1..32]'),sourceSamples:N('출발 분포 평균 표본 수 [1..512]'),sourceMode:opt(E(['continuous_first_flight','vertex_projection'],'출발 처리 · 기본 직접 첫 비행 적분')),maxKernelStates:N('커널 상태 수 한도 [16..256]')}:{})});break;
 case'transport':{s=modelSchema('branching',{...v,backend:'effective_mc'});for(const key of ['model','maxIterations','iterationTolerance','residualTolerance'])delete s.fields[key];s.fields.backend=E(['effective_mc'],'유효 수송 MC · full-band 아님');break;}
 case'source_components':s=O({energyMinEv:N('에너지 시작 [eV]'),energyMaxEv:N('에너지 끝 [eV] · 7 이하'),points:N('계산 지점 수'),probeEnergyEv:N('자손 배분을 볼 에너지 [eV]'),splitRandom:N('자손 둘의 배분 비 r [0..1]')});break;
 case'branching':{
  const rate=A(O({energyEv:N('에너지 [eV]'),elastic:N('탄성 산란율 [s⁻¹]'),emission:N('포논 방출률 [s⁻¹]'),absorption:N('포논 흡수율 [s⁻¹]'),ionization:N('이온화율 [s⁻¹]')}),'에너지별 산란율 · 외삽 금지',2);
  const material=()=>O({massKg:N('유효질량 [kg]'),thresholdEv:N('이온화 문턱 [eV]'),rates:rate});
  const birth=()=>O({energyEv:N('출생 운동 에너지 [eV]'),mu:N('초기 방향 cosθ [-1..1]')});
  const isMc=v.backend==='effective_mc';
  s=O({backend:E(['law','effective_mc'],'계산 경로 · 원문 법칙 / 유효 수송 MC'),fieldProfile:profile(),injection:O({kind:E(isMc?['electron','hole','pair']:['electron','hole','pair','generation'],'주입 방식'),...(v.injection?.kind==='pair'?{position:N('출생 위치 [m]')}:{})}),gridPoints:N('공간 격자 수'),maxIterations:N('허용 분기 깊이'),iterationTolerance:N('반복 변화량 허용차'),residualTolerance:N('방정식 잔차 허용차'),
   ...(isMc?{transport:O({source:S('물성·산란율 출처 / 가정'),temperatureK:N('산란율 표의 온도 [K]'),bandgapEv:N('밴드갭 [eV]'),phononEnergyEv:N('포논 에너지 [eV]'),daughterMode:E(['equal_split'],'자손 에너지 분배 · 유효 근사'),electron:material(),hole:material()}),birth:O({electron:birth(),hole:birth()}),energyNodesEv:V('출생 에너지 격자 [eV] · 0부터',2),directionCosines:V('방향 격자 · -1..1',2),samplesPerState:N('상태별 첫 사건 시행 수'),directTrials:N('독립 전체 분기 MC 시행 수'),seed:N('난수 seed [정수]'),maxFlightTimeS:N('한 비행 시간 한도 [s]'),maxFlightSteps:N('한 비행 사건 한도'),maxParticles:N('독립 MC 시행당 누적 입자 한도')}:
   {electron:carrier(),hole:carrier(),...(v.injection?.kind==='generation'?{generationProfile:A(O({x:N('좌표 [m]'),weight:N('광쌍 생성 가중치')}),'생성 분포',2)}:{}),refine:opt(B('공간 격자 세분화 검사')),relativeTolerance:opt(N('격자 변화량 허용차')),provenance:opt(S('파라미터 출처'))})});break;
 }
 case'coefficients':s=O({electron:{type:'law',label:'전자 계수 법칙'},hole:{type:'law',label:'정공 계수 법칙'},fieldMin:N('최소 전계 [V/m]'),fieldMax:N('최대 전계 [V/m]'),probeField:N('상세 전계 [V/m]'),points:N('지점 수')});break;
 case'nonlocal':s=nonlocal(v);break;case'device':s=device();break;case'dd':s=dd(v);break;case'optics':s=optics(v);break;
 case'coupled':s=O({device:{type:'model',models:['device']},avalanche:{type:'model',models:['nonlocal'],deriveField:true,deriveVelocity:v.transportLink==='device-mobility'},fieldInterpolation:E(['cell-centre-linear'],'전계 보간'),transportLink:opt(E(['device-mobility','independent'],'MC 속도 연결'))});break;
 case'contacts':s=O({contact:contact(v.contact),surface:opt(O({n_m3:N('표면 전자 밀도 [m⁻³]'),p_m3:N('표면 정공 밀도 [m⁻³]')}))});break;
 case'conditions':s=O({table:opt(conditionTable(v.table)),trap:opt(O({temperatureK:N('온도 [K]'),ni_m3:N('고유 밀도 [m⁻³]'),trapEnergyFromIntrinsicEv:N('트랩−intrinsic 에너지 [eV]'),captureElectron_m3_s:N('전자 포획 [m³/s]'),captureHole_m3_s:N('정공 포획 [m³/s]')}))},'',{groups:v.table?[selectionGroup('표를 평가할 좌표',[{id:'point',label:'단일 좌표',fields:{point:record('축 이름별 좌표')}},{id:'points',label:'여러 좌표',fields:{points:A(record('축 이름별 좌표'),'좌표 목록')}}])]:[]});break;
 case'energy':s=energy(v);break;
 case'inverse':s=O({width:N('증배 폭 [m]'),rows:A(O({field:N('전계 [V/m]'),Me:N('전자 주입 증배'),Mh:N('정공 주입 증배'),deltaMe:opt(N('Me 오차폭')),deltaMh:opt(N('Mh 오차폭'))}),'동일 조건별 이득')});break;
 case'circuit':s=O({timeSeconds:V('시간 [s]',2),sourceVoltageV:V('인가 전압 [V]',2),prescribedDeviceCurrentA:V('지정 소자 전류 [A]',2),seriesResistanceOhm:N('직렬 저항 [Ω]'),parallelCapacitanceF:N('외부 병렬 용량 [F]'),shuntConductanceS:N('병렬 전도도 [S]'),initialVoltageV:N('초기 전압 [V]'),interpolation:E(['linear'],'구동 보간'),measurement:measurement(v.measurement)});break;
 case'photodiode':case'transient':{
  const derived={contacts:Boolean(v.contactModels),builtIn:v.contactModels?.potentialConvention==='external_bias_plus_built_in',generation:model==='photodiode'||Boolean(v.optics)};
  s=O({dd:dd(v.dd,derived),optics:model==='photodiode'?optics(v.optics):opt(optics(v.optics)),contactModels:opt(contactModels(v.contactModels))});
  if(model==='photodiode')s.fields.normalization=O({primarySource:E(['none','specified','optical_model','ii_off_reference'],'일차 전류 출처'),convention:E(['signed','magnitude'],'광전류 부호'),...(v.normalization?.primarySource==='specified'?{primaryCurrentA:N('일차 전류 [A]')}:{})});
  else Object.assign(s.fields,{areaM2:N('면적 [m²]'),frames:A(O({time:N('시간 [s]'),sourceVoltageV:N('인가 전압 [V]'),generationScale:N('광 생성 배율')}),'구동 프레임',2),circuit:O({seriesResistanceOhm:N('직렬 저항 [Ω]'),parallelCapacitanceF:N('외부 병렬 용량 [F]'),shuntConductanceS:N('병렬 전도도 [S]'),measurement:measurement(v.circuit?.measurement)}),timeSolver:O({minStep:N('최소 시간 스텝 [s]'),maxSubdivisions:N('최대 분할 수'),maxAcceptedSteps:N('허용 스텝 한도'),maxDeviceSolves:N('DD 계산 한도'),maxCircuitIterations:N('회로 반복 한도'),circuitToleranceA:N('KCL 허용차 [A]'),voltageBracketV:V('회로 전압 탐색 [min,max] [V]',2)}),initialization:E(['stationary'],'초기화'),waveformInterpolation:E(['linear'],'파형 보간'),initialDeviceVoltageV:N('초기 소자 전압 [V]')});break;
 }
 case'sweep':s=O({base:{type:'model',models:modelKeys.filter(k=>!['sweep','fit','compare'].includes(k))},metrics:A(S('수치 결과 경로'),'관측량')},'',{groups:[selectionGroup('조건 지정 방식 · 정확히 하나',[{id:'axis',label:'한 매개변수 탐색',fields:{axis:O({path:S('입력 경로'),values:A({type:'any'},'탐색 값')})}},{id:'cases',label:'여러 조건 조합',fields:{cases:A(O({label:opt(S('조건 이름')),overrides:opt(record('입력 경로별 값',0,{type:'any'}))}),'조건 목록')}}])]});break;
 case'compare':s=O({base:{type:'model',models:['device','dd']},metrics:A(S('수치 결과 경로'),'관측량')});break;
 case'fit':s=O({base:{type:'model',models:['local','device']},parameters:A(O({path:S('입력 경로'),min:N('하한'),max:N('상한'),scale:E(['linear','log'],'탐색 척도')}),'추정 매개변수'),rows:A(O({split:E(['calibration','holdout'],'자료 분할'),overrides:opt(record('입력 경로별 조건',0,{type:'any'})),observed:record('결과 경로별 관측값'),sigma:record('같은 결과 경로별 표준편차')}),'관측 자료'),maxEvaluations:N('목적함수 평가 한도'),tolerance:N('수렴 허용차')});break;
 case'path':s=O({rateElectron:N('전자 enabled 계수 [m⁻¹]'),rateHole:N('정공 enabled 계수 [m⁻¹]'),deadElectron:N('전자 dead space [m]'),deadHole:N('정공 dead space [m]'),pathMax:N('최대 경로 [m]'),probeDistance:N('상세 거리 [m]'),points:N('지점 수'),width:opt(N('MC 증배 폭 [m]')),trials:opt(N('MC 시행 수')),seed:opt(N('MC seed')),maxEvents:opt(N('MC 사건 한도'))});break;
 case'local':s=O({electron:cp(),hole:cp(),width:N('폭 [m]'),fieldMin:N('최소 전계 [V/m]'),fieldMax:N('최대 전계 [V/m]'),voltageMin:N('최소 증배영역 전압 [V]'),voltageMax:N('최대 증배영역 전압 [V]'),points:N('지점 수'),probeField:N('상세 전계 [V/m]'),velocityElectron:opt(N('전자 속도 [m/s]')),velocityHole:opt(N('정공 속도 [m/s]'))});break;
 case'paper_figure':s=figure(v);break;
 case'depletion_apd':s=depletion(v);break;
 default:throw Error('입력 폼을 지원하지 않는 모델: '+model);
 }
 return {...s,fields:{model:E([model],'계산 모델'),...s.fields}};
}
function blank(s){switch(s.type){case'object':return Object.fromEntries(Object.entries(s.fields).filter(([,s])=>!s.optional).map(([k,s])=>[k,k==='model'&&s.values?.length===1?s.values[0]:blank(s)]));case'law':return blank(cp());case'array':return Array.from({length:s.min??1},()=>blank(s.item));case'vector':return [];case'model':return {model:s.models.length===1?s.models[0]:''};case'record':return{};case'any':return undefined;case'literal':return s.value;case'boolean':return '';case'nullable':return '';default:return '';}}
export function modelTemplate(model){const value=blank(modelSchema(model));value.model=model;return value;}
function infer(v){if(v===null)return nullable(S());if(Array.isArray(v))return v.every(n=>typeof n==='number')?V():A(v.length?infer(v[0]):N());if(v&&typeof v==='object')return O(Object.fromEntries(Object.entries(v).map(([k,v])=>[k,infer(v)])));return typeof v==='number'?N():typeof v==='boolean'?B():S();}
function safeKey(k){return typeof k==='string'&&k.trim()!==''&&!k.split(/[.\[\]]/).some(p=>['__proto__','prototype','constructor'].includes(p));}
function exclusive(o,sets,path,required=false){const present=sets.filter(keys=>keys.some(k=>Object.hasOwn(o,k)));if(present.length>1)throw Error(path+': 두 입력 방식을 동시에 지정할 수 없습니다.');if(required&&present.length!==1)throw Error(path+': 입력 방식을 하나 선택하세요.');for(const keys of present)if(keys.some(k=>!Object.hasOwn(o,k)))throw Error(path+': '+keys.join(' / ')+'를 모두 지정하세요.');}
export function validateDependencies(input,{partial=false}={}){
 const sequence=(rows,key,path)=>{if(!Array.isArray(rows)||rows.length<2)return;const values=rows.map(r=>key?r?.[key]:r);if(!values.every(v=>typeof v==='number'&&Number.isFinite(v)))return;for(let i=1;i<values.length;i++)if(values[i]<=values[i-1])throw Error(path+': 좌표는 중복 없이 엄격히 증가해야 합니다.');};
 const length=(o,key,n,path)=>{if(Array.isArray(o[key])&&o[key].length!==n)throw Error(path+'.'+key+': '+n+'개 값이 필요합니다.');};
 function visit(o,path='입력',depth=0,derivedVelocity=false){
  if(depth>24)throw Error('입력 중첩은 24단계 이하로 지정하세요.');
  if(!o||typeof o!=='object')return;if(Array.isArray(o)){o.forEach((v,i)=>visit(v,path+'['+i+']',depth+1,derivedVelocity));return;}
  for(const k of Object.keys(o))if(!safeKey(k))throw Error(path+': 안전하지 않은 필드 이름');
  if(o.model==='branching'){
   const inactive=o.backend==='effective_mc'?['electron','hole','refine','relativeTolerance','generationProfile','provenance']:['transport','birth','energyNodesEv','directionCosines','samplesPerState','directTrials','seed','maxFlightTimeS','maxFlightSteps','maxParticles'];
   for(const k of inactive)if(Object.hasOwn(o,k))throw Error(path+'.'+k+': 선택한 계산 경로와 중복 작성 불가합니다.');
   if(o.injection?.kind!=='pair'&&o.injection?.position!==undefined)throw Error(path+'.injection.position: pair에서만 사용합니다.');
   if(o.injection?.kind!=='generation'&&o.generationProfile!==undefined)throw Error(path+'.generationProfile: generation에서만 사용합니다.');
   if(o.refine===true&&!(o.relativeTolerance>0))throw Error(path+'.relativeTolerance: 격자 검사 시 필수입니다.');
  }
  if(o.model==='dd'){exclusive(o,[['mobilityElectron','mobilityHole'],['mobilityTables']],path+' 이동도',!partial);exclusive(o,[['alpha','beta'],['ionizationLaws'],['ionizationTables']],path+' 이온화 계수',!partial);}
  if(o.model==='spad_fb'&&o.dosKernel&&o.daughterDivisions!==undefined)throw Error('daughterDivisions: DOS 에너지 분배와 중복 작성할 수 없습니다.');
  if(['spad_rpl','spad_fb'].includes(o.model))exclusive(o,[['widthM','biasesV'],['fieldCases']],path+' 전계 지정',!partial);
  if(o.model==='bulk_transport')exclusive(o,[['fieldVpm'],['fieldValuesVpm']],path+' field input',!partial);
  if(o.model==='sweep')exclusive(o,[['axis'],['cases']],path+' 탐색 조건',!partial);
  if(o.model==='depletion_apd'&&!partial){
   for(const[b,p]of (o.branches??[]).entries()){
    const prefix=path+'.branches['+b+']';
    if(p.boundaryMode==='zero_bias_capacitance'){if(p.builtInVoltageV!==undefined)throw Error(prefix+'.builtInVoltageV: C0와 내장전위는 중복 작성 불가합니다.');if(!(p.capacitanceAtZeroF>0))throw Error(prefix+'.capacitanceAtZeroF: C0는 필수이며 0 초과여야 합니다.');}
    else if(p.boundaryMode==='specified_built_in'){if(p.capacitanceAtZeroF!==undefined)throw Error(prefix+'.capacitanceAtZeroF: C0와 내장전위는 중복 작성 불가합니다.');if(!(p.builtInVoltageV>0))throw Error(prefix+'.builtInVoltageV: 내장전위는 필수이며 0 초과여야 합니다.');}
   }
   const names=o.branches?.map(b=>b.name)??[];if(new Set(names).size!==names.length)throw Error(path+'.branches: 시료 이름 중복 작성 불가합니다.');
   if(o.observable!=='photocurrent'&&(o.collectionIntervals!==undefined||o.collectionTolerance!==undefined))throw Error(path+'.collectionIntervals: 증배 계산에서는 수집 적분 입력을 제거하세요.');
   if(o.observable!=='photocurrent')for(const[b,p]of (o.branches??[]).entries())for(const key of ['absorptionMInv','electronDiffusionLengthM','holeDiffusionLengthM','frontBoundary','backBoundary','measuredPhotocurrentAtZeroA'])if(p[key]!==undefined)throw Error(path+'.branches['+b+'].'+key+': 증배 계산에서 적용되지 않는 수집 입력을 제거하세요.');
  }
  if(o.model==='conditions'){exclusive(o,[['point'],['points']],path+' 평가 좌표');if(!partial&&!o.table&&!o.trap)throw Error('물성 표 또는 트랩 열평형 입력을 선택하세요.');}
  if(o.velocityProfile&&(Object.hasOwn(o,'velocityElectron')||Object.hasOwn(o,'velocityHole')))throw Error(path+': 속도 분포와 scalar 속도를 동시에 지정할 수 없습니다.');
  if(o.kind==='zero'&&['A','Ecrit','exponent'].some(k=>Object.hasOwn(o,k)))throw Error(path+': 영 계수 법칙과 일반 계수식을 동시에 입력할 수 없습니다.');
  if(!partial){
   for(const k of ['x','x_m','xNodesM','timeSeconds','timeEdges_s'])sequence(o[k],null,path+'.'+k);
   for(const [k,axis]of [['fieldProfile','x'],['generationProfile','x'],['velocityProfile','x'],['rates','energyEv'],['opticalTable','wavelengthNm'],['boundaryTable','wavelengthNm'],['spectrum','wavelengthNm'],['frames','time']])sequence(o[k],axis,path+'.'+k);
   for(const k of ['points','gridPoints','trials','seed','maxEvents','maxParticles','maxTotalParticles','maxIterations','maxEvaluations','maxSteps','bins','timeBins','maxSubdivisions','maxAcceptedSteps','maxDeviceSolves','maxCircuitIterations'])if(typeof o[k]==='number'&&(!Number.isInteger(o[k])||o[k]<(k==='seed'||k==='maxSubdivisions'?0:1)))throw Error(path+'.'+k+': 유효한 정수가 필요합니다.');
   if(o.fieldMin!==undefined&&o.fieldMax!==undefined&&!(o.fieldMax>o.fieldMin))throw Error(path+': 전계 최댓값은 최솟값보다 커야 합니다.');
   if(o.gainMin!==undefined&&o.gainMax!==undefined&&!(o.gainMax>o.gainMin))throw Error(path+': 증배 범위 최댓값은 최솟값보다 커야 합니다.');
   if(o.xMin!==undefined){if(!(o.xMax>o.xMin&&o.yMax>o.yMin)||o.logX&&o.xMin<=0||o.logY&&o.yMin<=0)throw Error(path+': 그래프 범위와 로그축 조건을 확인하세요.');}
   if(o.exponent!==undefined&&!(o.exponent>0))throw Error(path+'.exponent: 전계 지수는 양수여야 합니다.');
   if(o.model==='dd'&&Array.isArray(o.x)){const n=o.x.length;for(const k of ['fixedCharge','intrinsicDensity','generation'])length(o,k,n,path);for(const k of ['epsilonRelative','mobilityElectron','mobilityHole','alpha','beta'])length(o,k,n-1,path);if(o.traps)length(o.traps,'density',n,path+'.traps');if(o.initialState)for(const k of ['potential','n','p','trapOccupancy'])length(o.initialState,k,n,path+'.initialState');}
   if(o.model==='device'&&Array.isArray(o.electrostatics?.x_m)){const n=o.electrostatics.x_m.length-1;for(const k of ['relativePermittivity_cell','fixedCharge_C_m3_cell'])length(o.electrostatics,k,n,path+'.electrostatics');for(const k of ['electronMobility_m2_Vs_cell','holeMobility_m2_Vs_cell','primaryGeneration_m3_s_cell','alpha_per_m_cell','beta_per_m_cell','initialPairs_m3_cell'])length(o,k,n,path);exclusive(o,[['initialPairs_m3_cell','timeEdges_s']],path+' 수집 응답');}
   if(o.model==='nonlocal'&&Array.isArray(o.fieldProfile)&&o.fieldProfile.length){const W=o.fieldProfile.at(-1).x;if(o.fieldProfile[0].x!==0)throw Error(path+'.fieldProfile: 0에서 시작해야 합니다.');if(o.injection?.kind==='pair'&&(o.injection.position<0||o.injection.position>W))throw Error(path+'.injection.position: 0..W 범위여야 합니다.');if(o.injection?.kind==='generation'&&(o.generationProfile?.[0]?.x!==0||o.generationProfile?.at(-1)?.x!==W))throw Error(path+'.generationProfile: 전계와 같은 0..W 범위를 덮어야 합니다.');if(o.mc?.velocityProfile&&(o.mc.velocityProfile[0]?.x!==0||o.mc.velocityProfile.at(-1)?.x!==W))throw Error(path+'.mc.velocityProfile: 0..W 범위를 덮어야 합니다.');}
   if(o.model==='nonlocal'){if(o.injection?.kind!=='pair'&&o.injection?.position!==undefined)throw Error(path+'.injection.position: pair 주입에서만 사용하므로 추가 필드를 제거하세요.');if(o.injection?.kind!=='generation'&&o.generationProfile!==undefined)throw Error(path+'.generationProfile: generation 주입에서만 사용하므로 추가 필드를 제거하세요.');}
   if(o.mode==='none'&&(o.bandwidthHz!==undefined||o.initialCurrentA!==undefined))throw Error(path+': none 측정기에서 사용하지 않는 대역폭·초기 전류 필드를 제거하세요.');
   if(o.mode==='surface_velocity'&&['electron_A_m2_K2','hole_A_m2_K2'].some(k=>o[k]!==undefined)||o.mode==='richardson'&&['electron_m_s','hole_m_s'].some(k=>o[k]!==undefined))throw Error(path+': 다른 교환 방식의 필드를 제거하세요.');
   if(o.imageLowering&&o.exchange?.mode!=='richardson')throw Error(path+': imageLowering은 Richardson 교환에서만 사용합니다.');
   if(o.primarySource&&o.primarySource!=='specified'&&o.primaryCurrentA!==undefined)throw Error(path+'.primaryCurrentA: specified 정규화에서만 사용하므로 추가 필드를 제거하세요.');
   if(o.mode==='not_specified'&&(o.efficiency!==undefined||o.values!==undefined||o.origin!==undefined)||o.mode==='specified'&&(o.values!==undefined||o.origin!==undefined)||o.mode==='cell_efficiencies'&&o.efficiency!==undefined)throw Error(path+': 다른 수집 효율 방식의 필드를 제거하세요.');
   if(o.model==='dd'&&o.initialState){if(!o.traps&&o.initialState.trapOccupancy!==null)throw Error(path+'.initialState.trapOccupancy: traps=null이면 명시적 null이어야 합니다.');if(o.traps&&!Array.isArray(o.initialState.trapOccupancy))throw Error(path+'.initialState.trapOccupancy: 트랩을 사용할 때는 절점별 배열이 필요합니다.');}
   if(o.model==='inverse')for(const row of o.rows??[])if((row.deltaMe!==undefined)!==(row.deltaMh!==undefined))throw Error(path+': deltaMe와 deltaMh는 함께 입력하세요.');
   if(o.model==='transient'&&o.optics&&o.areaM2!==o.optics.areaM2)throw Error(path+': transient와 optics의 면적을 일치시키세요.');
   if(o.velocityElectron!==undefined||o.velocityHole!==undefined)if(o.velocityElectron===undefined||o.velocityHole===undefined){if(path.endsWith('.mc'))throw Error(path+': 전자·정공 속도를 모두 입력하세요.');}
   if(path.endsWith('.mc')&&!derivedVelocity&&(o.timeBins!==undefined||o.maxTime!==undefined)&&!o.velocityProfile&&!(o.velocityElectron!==undefined&&o.velocityHole!==undefined))throw Error(path+': 시간 출력에는 전자·정공 속도 또는 속도 분포가 필요합니다.');
   if(o.model==='path'&&o.trials!==undefined){for(const k of ['width','seed','maxEvents'])if(o[k]===undefined)throw Error(path+'.'+k+': MC 사용 시 필수입니다.');if(o.trials*o.maxEvents>2e6)throw Error(path+': trials × maxEvents ≤ 2,000,000이어야 합니다.');}
   if(o.model==='energy'&&(o.trials*o.maxSteps>2e6||o.trials*o.maxEvents>2e6))throw Error(path+': MC trials×작업 한도가 2,000,000을 넘습니다.');
   if(o.model==='circuit'&&Array.isArray(o.timeSeconds)){length(o,'sourceVoltageV',o.timeSeconds.length,path);length(o,'prescribedDeviceCurrentA',o.timeSeconds.length,path);if(o.timeSeconds[0]!==0)throw Error(path+'.timeSeconds: 0에서 시작해야 합니다.');}
   if(Array.isArray(o.branches)){const names=o.branches.map(b=>b.name);if(new Set(names).size!==names.length)throw Error(path+': 곡선 이름은 고유해야 합니다.');if(o.quantity==='ratio'&&o.branches.length%2)throw Error(path+': 계수비에는 전자·정공 곡선 쌍이 필요합니다.');}
   if(Array.isArray(o.axes)){const names=o.axes.map(a=>a.name);if(new Set(names).size!==names.length)throw Error(path+': 축 이름은 고유해야 합니다.');for(const axis of o.axes)sequence(axis.values,null,path+'.axes.'+axis.name);const shape=(values,d)=>{if(d===o.axes.length)return;if(!Array.isArray(values)||values.length!==o.axes[d].values?.length)throw Error(path+'.values: 각 축의 좌표 수와 표 차원 길이가 다릅니다.');values.forEach(v=>shape(v,d+1));};shape(o.values,0);}
   if(o.model==='optics'&&Array.isArray(o.xNodesM)){const W=o.layers?.reduce((s,l)=>s+l.thicknessM,0);if(o.xNodesM[0]!==0||Math.abs(o.xNodesM.at(-1)-W)>1e-12*Math.max(W,Number.MIN_VALUE))throw Error(path+': 광학 격자는 0부터 전체 층 두께까지 덮어야 합니다.');if(o.collection?.mode==='cell_efficiencies')length(o.collection,'values',o.xNodesM.length-1,path+'.collection');}
   if(o.model==='fit'){const names=o.parameters?.map(p=>p.path)??[];if(new Set(names).size!==names.length)throw Error(path+': 추정 매개변수 경로가 중복되었습니다.');if(!o.rows?.some(r=>r.split==='calibration'))throw Error(path+': calibration 행이 필요합니다.');for(const r of o.rows??[])for(const k of Object.keys(r.observed??{}))if(!(r.sigma?.[k]>0))throw Error(path+': 관측량 '+k+'의 양의 sigma가 필요합니다.');}
   if(o.model==='coupled'){if(o.avalanche?.fieldProfile!==undefined)throw Error(path+'.avalanche.fieldProfile: 소자 전계에서 생성되므로 추가 필드를 제거하세요.');if(o.avalanche?.mc&&!o.transportLink)throw Error(path+'.transportLink: MC 속도 연결 방식을 선택하세요.');if(o.transportLink==='device-mobility'&&['velocityElectron','velocityHole','velocityProfile'].some(k=>o.avalanche?.mc?.[k]!==undefined))throw Error(path+': device-mobility에서는 별도 MC 속도를 제거하세요.');}
   if(['photodiode','transient'].includes(o.model)&&o.dd){
    if((o.model==='photodiode'||o.optics)&&o.dd.generation!==undefined)throw Error(path+'.dd.generation: 광학에서 생성하므로 추가 필드를 제거하세요.');
    if(o.optics&&Array.isArray(o.dd.x)&&JSON.stringify(o.dd.x)!==JSON.stringify(o.optics.xNodesM))throw Error(path+': DD와 광학 격자를 일치시키세요.');
    if(o.contactModels){if(o.dd.intrinsicDensity!==undefined)throw Error(path+'.dd.intrinsicDensity: contactModels에서 생성하므로 추가 필드를 제거하세요.');for(const side of ['left','right'])if(['nEq','pEq','sElectron','sHole'].some(k=>o.dd.contacts?.[side]?.[k]!==undefined))throw Error(path+'.dd.contacts.'+side+': 평형 밀도·교환 속도는 contactModels에서 생성하므로 추가 필드를 제거하세요.');if(o.contactModels.potentialConvention==='external_bias_plus_built_in'&&o.dd.contacts?.right?.potential!==undefined)throw Error(path+'.dd.contacts.right.potential: 내장전위와 외부 바이어스에서 생성하므로 추가 필드를 제거하세요.');}
   }
  }
  for(const [k,v]of Object.entries(o))visit(v,path+'.'+k,depth+1,derivedVelocity||o.model==='coupled'&&k==='avalanche'&&o.transportLink==='device-mobility');
 }
 visit(input);return input;
}
function actualSchema(s,value){if(s.type!=='model')return s;const schema=modelSchema(value?.model,value);if(s.deriveField)delete schema.fields.fieldProfile;if(s.deriveVelocity&&schema.fields.mc){for(const key of ['velocityElectron','velocityHole','velocityProfile'])delete schema.fields.mc.fields[key];}return schema;}
function validateNode(s,v,path){
 if(v===undefined){if(s.optional)return;throw Error(path+': 필수 입력입니다.');}
 switch(s.type){
 case'number':if(typeof v!=='number'||!Number.isFinite(v))throw Error(path+': 유한한 숫자를 입력하세요.');break;
 case'boolean':if(typeof v!=='boolean')throw Error(path+': 사용/미사용을 명시하세요.');break;
 case'string':if(typeof v!=='string'||!s.allowEmpty&&!v.trim())throw Error(path+': 텍스트를 입력하세요.');break;
 case'enum':if(!s.values.includes(v))throw Error(path+': 설정을 선택하세요.');break;
 case'nullable':if(v!==null)validateNode(s.inner,v,path);break;
 case'law':validateNode(cp(v),v,path);break;
 case'any':{if(v===null||typeof v==='string'||typeof v==='boolean')break;if(typeof v==='number'){if(!Number.isFinite(v))throw Error(path+': 유한한 숫자가 필요합니다.');break;}if(Array.isArray(v)){v.forEach((n,i)=>validateNode(s,n,path+'['+i+']'));break;}if(v&&typeof v==='object'){for(const[k,n]of Object.entries(v)){if(!safeKey(k))throw Error(path+': 안전하지 않은 이름');validateNode(s,n,path+'.'+k);}break;}throw Error(path+': 값 종류를 선택하고 입력하세요.');}
 case'literal':if(v!==s.value)throw Error(path+': literal 값이 일치하지 않습니다.');break;
 case'union':{const chosen=Array.isArray(v)?s.choices.find(c=>['array','vector'].includes(c.schema.type)):s.choices.find(c=>c.schema.type==='number');if(!chosen)throw Error(path+': 입력 종류를 확인하세요.');validateNode(chosen.schema,v,path);break;}
 case'vector':if(!Array.isArray(v)||v.length<(s.min??1)||v.some(n=>typeof n!=='number'||!Number.isFinite(n)))throw Error(path+': 숫자를 공백 또는 쉼표로 구분해 '+(s.min??1)+'개 이상 입력하세요.');break;
 case'array':if(!Array.isArray(v)||v.length<(s.min??1))throw Error(path+': '+(s.min??1)+'개 이상 행이 필요합니다.');v.forEach((r,i)=>validateNode(s.item,r,path+'['+i+']'));break;
 case'model':if(!s.models.includes(v?.model))throw Error(path+': 하위 계산 모델을 선택하세요.');validateNode(actualSchema(s,v),v,path);break;
 case'record':if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length<(s.min??1))throw Error(path+': 이름과 값을 '+(s.min??1)+'쌍 이상 입력하세요.');for(const[k,n]of Object.entries(v)){if(!safeKey(k))throw Error(path+': 유효한 고유 이름이 필요합니다.');validateNode(s.item,n,path+'.'+k);}break;
 case'object':{
  if(!v||typeof v!=='object'||Array.isArray(v))throw Error(path+': 입력 묶음이 필요합니다.');
  const fields={...s.fields};for(const group of s.groups??[]){const active=group.options.filter(o=>Object.keys(o.fields).some(k=>Object.hasOwn(v,k)));if(active.length!==1&&!(v.model==='conditions'&&!v.table))throw Error(path+' '+group.label+': 입력 방식을 하나 선택하세요.');for(const o of active)Object.assign(fields,o.fields);}
  for(const[k,child]of Object.entries(fields))validateNode(child,v[k],path+'.'+k);for(const[k,val]of Object.entries(v))if(!fields[k])validateNode(infer(val),val,path+'.'+k);break;
 }
 }
}
export function validateStructuredInput(value){validateNode(modelSchema(value.model,value),value,value.model);validateDependencies(value);return structuredClone(value);}
// Strict import: JSON.parse alone silently overwrites duplicate property names.
export function parseUniqueJson(text){
 const tokens=String(text).match(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|\S/g)??[];let i=0;
 function value(){const t=tokens[i++];if(t==='{'){const keys=new Set();if(tokens[i]==='}'){i++;return;}while(i<tokens.length){const raw=tokens[i++];if(!raw?.startsWith('"'))throw Error('JSON 객체의 필드 이름을 확인하세요.');const key=JSON.parse(raw);if(keys.has(key))throw Error('JSON 중복 필드: '+key);if(!safeKey(key))throw Error('JSON 필드 이름을 확인하세요: '+key);keys.add(key);if(tokens[i++]!==':')throw Error('JSON 구분자를 확인하세요.');value();const end=tokens[i++];if(end==='}')return;if(end!==',')throw Error('JSON 객체 구분자를 확인하세요.');}throw Error('JSON 객체가 끝나지 않았습니다.');}if(t==='['){if(tokens[i]===']'){i++;return;}while(i<tokens.length){value();const end=tokens[i++];if(end===']')return;if(end!==',')throw Error('JSON 배열 구분자를 확인하세요.');}throw Error('JSON 배열이 끝나지 않았습니다.');}if(t===undefined||/[{}\[\]:,]/.test(t[0])&&!t.startsWith('"'))throw Error('JSON 값을 확인하세요.');}
 value();if(i!==tokens.length)throw Error('JSON 끝의 추가 내용을 확인하세요.');const result=JSON.parse(text);validateDependencies(result,{partial:true});return result;
}
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
export class StructuredInputEditor{
 constructor(container,{onChange=()=>{}}={}){this.container=container;this.onChange=onChange;this.value={};this.errors=[];this.drafts=new Map();this.unionModes=new Map();this.anyNodes=new Map();}
 load(value){validateDependencies(value,{partial:true});this.value=structuredClone(value);this.drafts.clear();this.unionModes.clear();this.render();}
 read(){for(const {schema,path}of this.anyNodes.values())validateNode(schema,this.at(path),path.join('.'));return validateStructuredInput(this.value);}
 snapshot(){return structuredClone(this.value);}
 draft(){return {input:this.snapshot(),modes:[...this.unionModes],optional:[...this.drafts]};}
 loadDraft(draft){this.load(draft.input);this.unionModes=new Map(draft.modes??[]);this.drafts=new Map(draft.optional??[]);this.render();}
 forgetBelow(path,includeSelf=false){for(const key of this.unionModes.keys()){let pointer;try{pointer=JSON.parse(key.slice(key.indexOf(':')+1));}catch{continue;}if(path.every((part,i)=>pointer[i]===part)&&(pointer.length>path.length||includeSelf))this.unionModes.delete(key);}const prefix=path.join('.');for(const key of this.drafts.keys())if(key.startsWith(prefix+'.')||includeSelf&&key===prefix)this.drafts.delete(key);}
 changed(){this.onChange(this.snapshot());}
 render(){this.container.replaceChildren();this.errors=[];this.anyNodes.clear();this.renderNode(modelSchema(this.value.model,this.value),this.value,[],this.container);}
 at(path){return path.reduce((o,k)=>o?.[k],this.value);}
 set(path,value){if(!path.length)this.value=value;else{let parent=this.value;for(let i=0;i<path.length-1;i++){const key=path[i];if(!parent[key]||typeof parent[key]!=='object')parent[key]=typeof path[i+1]==='number'?[]:{};parent=parent[key];}if(value===undefined)delete parent[path.at(-1)];else parent[path.at(-1)]=value;}}
 control(tag,path){const e=node(tag);e.dataset.path=path.join('.');e.dataset.pointer=JSON.stringify(path);e.setAttribute('aria-label',path.join('.'));return e;}
 choose(select,values,current){select.append(node('option','선택하세요'));select.options[0].value='';for(const[v,label]of values){const o=node('option',label);o.value=v;select.append(o);}select.value=current??'';}
 renderNode(schema,value,path,host){
  const s=schema,label=s.label||String(path.at(-1)??'계산 입력'),mark=s.optional?'선택':'필수';
  if(s.optional){const wrapper=node('div');wrapper.dataset.fieldPath=path.join('.');wrapper.className='structured-optional';const l=node('label',label+' · 선택 입력 사용'),toggle=this.control('input',[...path,'enabled']);toggle.type='checkbox';toggle.checked=value!==undefined;l.append(toggle);wrapper.append(l);host.append(wrapper);toggle.addEventListener('change',()=>{if(toggle.checked)this.set(path,this.drafts.has(path.join('.'))?structuredClone(this.drafts.get(path.join('.'))):blank({...s,optional:false}));else{this.drafts.set(path.join('.'),structuredClone(this.at(path)));this.set(path,undefined);}this.reconcile();this.render();this.changed();});if(value!==undefined)this.renderNode({...s,optional:false},value,path,wrapper);return;}
  if(s.type==='any'){
   const key='any:'+JSON.stringify(path),current=this.unionModes.get(key)??(value===undefined?'':value===null?'null':Array.isArray(value)?value.every(n=>typeof n==='number')?'vector':'array':typeof value==='object'?'object':typeof value);
   const schemas={number:N('숫자'),string:S('텍스트',{allowEmpty:true}),boolean:B('참/거짓'),vector:V('숫자 배열',0),array:A({type:'any'},'여러 값 배열',0),object:record('객체 필드',0,{type:'any'}),null:{type:'literal',value:null}};
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-group';box.append(node('legend',label+' · 값 종류'));host.append(box);const select=this.control('select',[...path,'valueType']);this.choose(select,[['number','숫자'],['string','텍스트'],['boolean','참/거짓'],['vector','숫자 배열'],['array','혼합 배열'],['object','객체'],['null','명시적 null']],current);box.append(select);select.addEventListener('change',()=>{this.forgetBelow(path,true);this.unionModes.set(key,select.value);this.set(path,select.value?blank(schemas[select.value]):undefined);this.render();this.changed();});if(schemas[current]){this.anyNodes.set(key,{schema:schemas[current],path});this.renderNode(schemas[current],value,path,box);}return;
  }
  if(s.type==='literal'){host.append(node('output',s.value===null?'명시적 null':String(s.value)));return;}
  if(s.type==='object'){
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-group';box.append(node('legend',label));host.append(box);const v=value&&typeof value==='object'?value:{};
   const known=new Set(Object.keys(s.fields));for(const group of s.groups??[])for(const o of group.options)for(const key of Object.keys(o.fields))known.add(key);
   for(const[k,child]of Object.entries(s.fields))this.renderNode(child,v[k],[...path,k],box);
   for(const group of s.groups??[]){const block=node('fieldset');block.className='structured-choice-group';block.append(node('legend',group.label));const select=this.control('select',[...path,'choice_'+group.label]);const active=group.options.find(o=>Object.keys(o.fields).some(k=>Object.hasOwn(v,k)));this.choose(select,group.options.map(o=>[o.id,o.label]),active?.id);block.append(select);select.addEventListener('change',()=>{const target=this.at(path);for(const o of group.options)for(const key of Object.keys(o.fields)){this.forgetBelow([...path,key],true);delete target[key];}const o=group.options.find(o=>o.id===select.value);if(o)for(const[key,ss]of Object.entries(o.fields))target[key]=blank(ss);this.render();this.changed();});if(active)for(const[key,ss]of Object.entries(active.fields))this.renderNode(ss,v[key],[...path,key],block);box.append(block);}
   for(const[k,val]of Object.entries(v))if(!known.has(k)){const extra=node('div');extra.className='structured-additional';extra.append(node('p','추가 입력 · '+k+' · 코어 계약 적용 여부를 확인하세요.'));this.renderNode(infer(val),val,[...path,k],extra);const remove=node('button','추가 필드 제거');remove.type='button';remove.addEventListener('click',()=>{this.set([...path,k],undefined);this.render();this.changed();});extra.append(remove);box.append(extra);}return;
  }
  if(s.type==='law'){
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-group';box.append(node('legend',label));host.append(box);const select=this.control('select',[...path,'lawMode']);this.choose(select,[['generalized','일반화 전계 계수식'],['zero','명시적 영 계수 · 0']],value?.kind==='zero'?'zero':'generalized');box.append(select);select.addEventListener('change',()=>{this.set(path,select.value==='zero'?{kind:'zero'}:blank(cp()));this.render();this.changed();});this.renderNode(cp(value),value,path,box);return;
  }
  if(s.type==='model'){
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-group';box.append(node('legend',label));host.append(box);const select=this.control('select',[...path,'model']);this.choose(select,s.models.map(m=>[m,m]),value?.model);box.append(select);select.addEventListener('change',()=>{this.set(path,select.value?blank(actualSchema(s,{model:select.value})):{model:''});this.forgetBelow(path,true);this.render();this.changed();});if(s.models.includes(value?.model)){const child=actualSchema(s,value);const fields={...child.fields},displayValue={...value};delete fields.model;delete displayValue.model;if(s.deriveField)box.append(node('p','전계는 상위 소자 계산에서 생성됩니다. 별도 전계 분포를 중복 입력하지 않습니다.'));if(s.deriveVelocity)box.append(node('p','MC 속도는 소자의 이동도와 전계에서 생성됩니다.'));this.renderNode({...child,fields},displayValue,path,box);}return;
  }
  if(s.type==='array'){
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-array';box.append(node('legend',label+' · '+mark));host.append(box);const rows=Array.isArray(value)?value:[];
   rows.forEach((row,i)=>{const block=node('div');block.className='structured-row';this.renderNode(s.item,row,[...path,i],block);const remove=node('button','행 삭제');remove.type='button';remove.addEventListener('click',()=>{this.at(path).splice(i,1);this.forgetBelow(path);this.render();this.changed();});block.append(remove);box.append(block);});const add=node('button','행 추가');add.type='button';add.addEventListener('click',()=>{if(!Array.isArray(this.at(path)))this.set(path,[]);this.at(path).push(blank(s.item));this.forgetBelow(path);this.render();this.changed();});box.append(add);return;
  }
  if(s.type==='record'){
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-record';box.append(node('legend',label+' · 고유 이름 / 값'));host.append(box);
   for(const[k,v]of Object.entries(value??{})){const row=node('div');row.className='structured-record-row';row.append(node('span',k));this.renderNode(s.item,v,[...path,k],row);const remove=node('button','삭제');remove.type='button';remove.addEventListener('click',()=>{delete this.at(path)[k];this.render();this.changed();});row.append(remove);box.append(row);}
   const keyInput=this.control('input',[...path,'newKey']);keyInput.type='text';keyInput.placeholder='필드/축/결과 경로';const add=node('button','이름 추가');add.type='button';const error=node('p');error.className='structured-field-error';add.addEventListener('click',()=>{const key=keyInput.value.trim();if(!safeKey(key)){error.textContent='안전한 고유 이름을 입력하세요.';return;}if(Object.hasOwn(this.at(path)??{},key)){error.textContent='이미 존재하는 이름입니다. 기존 값을 수정하세요.';return;}if(!this.at(path))this.set(path,{});this.at(path)[key]=blank(s.item);this.render();this.changed();});box.append(keyInput,add,error);return;
  }
  if(s.type==='nullable'||s.type==='union'){
   const box=node('fieldset');box.dataset.fieldPath=path.join('.');box.className='structured-group';box.append(node('legend',label+' · '+mark));host.append(box);const select=this.control('select',[...path,'variant']);
   if(s.type==='nullable'){const key='nullable:'+JSON.stringify(path),mode=this.unionModes.get(key)??(value===null?'null':value!==undefined&&value!==''?'value':'');this.choose(select,[['null','없음 · 명시적 null'],['value','계수 입력']],mode);select.addEventListener('change',()=>{this.unionModes.set(key,select.value);this.set(path,select.value==='null'?null:select.value==='value'?blank(s.inner):'');this.render();this.changed();});if(mode==='value')this.renderNode(s.inner,value,path,box);}
   else{const current=Array.isArray(value)?1:typeof value==='number'?0:this.unionModes.get(path.join('.'))??'';this.choose(select,s.choices.map((c,i)=>[String(i),c.label]),String(current));select.addEventListener('change',()=>{const c=s.choices[Number(select.value)];this.unionModes.set(path.join('.'),select.value===''?'':Number(select.value));this.set(path,select.value===''?'':blank(c.schema));this.render();this.changed();});if(current!=='')this.renderNode(s.choices[current].schema,value,path,box);}return;
  }
  const l=node('label',label+' · '+mark);l.className='structured-field';l.dataset.fieldPath=path.join('.');host.append(l);
  if(path.at(-1)==='model'&&s.type==='enum'&&s.values.length===1){l.append(node('output',value??s.values[0]));return;}
  if(s.type==='vector'){const input=this.control('textarea',path);input.rows=3;input.placeholder='숫자를 공백, 쉼표 또는 줄바꿈으로 구분';input.value=Array.isArray(value)?value.join('\n'):String(value??'');l.append(input);input.addEventListener('input',()=>{const tokens=input.value.trim().split(/[\s,]+/).filter(Boolean),numbers=tokens.map(Number);this.set(path,tokens.length&&numbers.every(Number.isFinite)?numbers:input.value.trim()?input.value:[]);this.changed();});return;}
  const input=this.control(s.type==='enum'||s.type==='boolean'?'select':'input',path);input.required=true;
  if(s.type==='enum')this.choose(input,s.values.map(v=>[v,v]),value);
  else if(s.type==='boolean')this.choose(input,[['true','사용 · true'],['false','미사용 · false']],value===true?'true':value===false?'false':'');
  else{input.type=s.type==='number'?'number':'text';if(s.type==='number')input.step='any';input.value=value??'';}
  l.append(input);input.addEventListener(s.type==='enum'||s.type==='boolean'?'change':'input',()=>{let v=input.value;if(s.type==='number')v=v.trim()===''?'':Number(v);if(s.type==='boolean')v=v==='true'?true:v==='false'?false:'';this.set(path,v);if(s.type==='enum'||(s.type==='boolean'&&path.at(-1)==='kernelTraining')){this.reconcile(path);this.render();}this.changed();});
 }
 reconcile(changedPath=[]){
  // Rebuild only conditional schema keys; retain values for all still applicable inputs.
  const prune=(schema,value,path)=>{
   if(!value||typeof value!=='object')return;
   if(schema.type==='model'){if(value.model)prune(actualSchema(schema,value),value,path);return;}
   if(schema.type==='nullable'){if(value!==null)prune(schema.inner,value,path);return;}
   if(schema.type==='array'){value.forEach((v,i)=>prune(schema.item,v,[...path,i]));return;}
   if(schema.type!=='object')return;
   const fields={...schema.fields};for(const group of schema.groups??[])for(const option of group.options)if(Object.keys(option.fields).some(k=>Object.hasOwn(value,k)))Object.assign(fields,option.fields);
   if(value.model==='branching')for(const key of ['electron','hole','refine','relativeTolerance','generationProfile','provenance','transport','birth','energyNodesEv','directionCosines','samplesPerState','directTrials','seed','maxFlightTimeS','maxFlightSteps','maxParticles'])if(!fields[key])delete value[key];
   if(value.model==='spad_fb'&&value.dosKernel)delete value.daughterDivisions;
   if(value.model==='fullband')for(const key of ['boundaryBirth','kernelSpacePoints','samplesPerState','sourceSamples','sourceMode','maxKernelStates'])if(!fields[key])delete value[key];
   if(path.at(-1)==='injection'&&Object.hasOwn(value,'positionM')&&!fields.positionM)delete value.positionM;
   // Known conditional leaves must not survive a mode switch as a second source.
   const conditional=['position','generationProfile','bandwidthHz','initialCurrentA','efficiency','values','origin','electron_m_s','hole_m_s','electron_A_m2_K2','hole_A_m2_K2','appliedVoltageV','primaryCurrentA','maxParticles'];
   const objectKey=path.at(-1);
   for(const key of conditional)if(Object.hasOwn(value,key)&&!fields[key]&&(['injection','collection','measurement','exchange','normalization','contactModels'].includes(objectKey)||key==='generationProfile'||key==='maxParticles'))delete value[key];
   if(changedPath.length===path.length+1&&changedPath.at(-1)==='kind'&&path.every((part,i)=>changedPath[i]===part)&&value.model==='paper_figure'){for(const key of Object.keys(value))if(!['model','kind','plot'].includes(key))delete value[key];}
   if(value.model==='paper_figure'&&value.kind==='coefficients'){for(const key of ['fieldScale','inverseFieldScale','coefficientScale'])if(!fields[key])delete value[key];}
   if(value.model==='paper_figure'&&value.kind==='uniform_gain'&&value.injection!=='mixed'){delete value.absorption;delete value.illumination;}
   for(const[key,ss]of Object.entries(fields)){if(!Object.hasOwn(value,key)&&!ss.optional)value[key]=blank(ss);if(Object.hasOwn(value,key))prune(ss,value[key],[...path,key]);}
  };
  prune(modelSchema(this.value.model,this.value),this.value,[]);
  if(['photodiode','transient'].includes(this.value.model)){
   const d=this.value.dd;if(d){if(this.value.model==='photodiode'||this.value.optics)delete d.generation;if(this.value.contactModels){delete d.intrinsicDensity;for(const side of ['left','right'])for(const key of ['nEq','pEq','sElectron','sHole'])delete d.contacts?.[side]?.[key];if(this.value.contactModels.potentialConvention==='external_bias_plus_built_in')delete d.contacts?.right?.potential;}}
  }
  if(this.value.model==='coupled'){
   const a=this.value.avalanche;if(a){delete a.fieldProfile;if(this.value.transportLink==='device-mobility'&&a.mc)for(const key of ['velocityElectron','velocityHole','velocityProfile'])delete a.mc[key];}
  }
  if(this.value.model==='conditions'&&!this.value.table){delete this.value.point;delete this.value.points;}
  if(this.value.model==='depletion_apd'){
   if(changedPath.length===1&&changedPath[0]==='observable'&&this.value.plot){this.value.plot.yLabel=this.value.observable==='photocurrent'?'Current [A]':this.value.observable==='gain'?'M':'M - 1';this.value.plot.logY=this.value.observable!=='gain';this.value.plot.yMin='';this.value.plot.yMax='';}
   for(const b of this.value.branches??[]){
    if(this.value.observable!=='photocurrent')for(const key of ['absorptionMInv','electronDiffusionLengthM','holeDiffusionLengthM','frontBoundary','backBoundary','measuredPhotocurrentAtZeroA'])delete b[key];
   }
   if(this.value.observable!=='photocurrent'){delete this.value.collectionIntervals;delete this.value.collectionTolerance;}
   if(changedPath.at(-1)==='boundaryMode'){const branch=this.at(changedPath.slice(0,-1));if(branch.boundaryMode==='zero_bias_capacitance'){delete branch.builtInVoltageV;branch.capacitanceAtZeroF??='';}else if(branch.boundaryMode==='specified_built_in'){delete branch.capacitanceAtZeroF;branch.builtInVoltageV??='';}}
  }
 }
}
