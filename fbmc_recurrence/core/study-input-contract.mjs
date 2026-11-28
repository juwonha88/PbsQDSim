import {columns} from './study-tables.mjs';

export const sectionTables=[
 ['Samples','Measurements','Field','DeviceField','Ionization','Coefficients'],
 ['Samples','Field','Generation','Ionization','Coefficients','DeviceField','Measurements'],
 ['Samples','Measurements','Field','Generation','Ionization','Coefficients','DeviceField'],
 ['Samples','Measurements','Noise','Response','Field','Generation','Ionization','Coefficients','DeviceField','DarkJV','Alternative'],
 ['RateLaw','RateTable','Ionization','Coefficients','Samples','DeviceField','Field','Measurements'],
 ['Samples','Measurements','Field','Generation','Ionization','Coefficients','DeviceField']
];
export const sectionPresets=[
 [['selective','선택 주입 전류 판독'],['selective-check','국소 역산 · 가정 검산'],['amplitude-roundtrip','재귀 A 복원 · 가정 검산']],
 [['mc-pbs','400/800 nm · 내부 광생성 MC']],
 [['eqe','데이터 set.pptx · EQE 판독'],['recurrence-pbs','400/800 nm · 재귀 검산']],
 [['noise-pbs','400/800 nm · 초과잡음 예측'],['mqw-noise','GaAs/GaAsBi Fig. 7 · 초과잡음 원문 비교']],
 [['rates-pbs','PbS · 율과 계수 가정 검산'],['gan','GaN Part I · Bertazzi et al. (2009)']],
 [['gan-part2-first','GaN Part II Fig. 6 · 4 MV/cm'],['gan-part2-gain','GaN Part II Fig. 7 · 80/88 V'],
  ['pbs-part2','PbS 400/800 nm · 첫 이온화 및 증배 가정']]
];
export const sectionSettings=[
 [['referenceV','electronSampleId','holeSampleId','localInverse'],['assumeDark','electronDarkFactor','holeDarkFactor','assumeReferencePrimary','fitNonlocal','fitRoundTrip','materialId','fitMinFactor','fitMaxFactor','fitElectronInitialA','fitHoleInitialA','fitHoldoutBiasV','fitGridPoints']],
 [['sampleId','materialId','gridPoints','trials','mcPrecision'],['seed','wavelengthNm','referenceV','compareRelative']],
 [['sampleId','referenceV','materialId','compareRelative'],['gridPoints','refine','gridTolerance','wavelengthNm','compareMC','trials','mcPrecision','seed','matchTemperatureK','matchOpticalPowerW']],
 [['sampleId','noiseMinHz','noiseMaxHz','referenceV'],['materialId','gridPoints','refine','gridTolerance','wavelengthNm','compareRelative','matchTemperatureK','matchOpticalPowerW','noiseLocalReference','noiseMqwReference']],
 [['materialId','fieldMin','fieldMax','probeEnergyEv'],['equivalentBulk','wavelengthNm','sampleId']],
 [['part2Mode','sampleId','firstStartNm','firstCarrier'],['materialId','firstSigned','firstDistanceUnit','firstDensityUnit',
  'reverseBiasMagnitude','gainLog','referenceV','compareRelative','wavelengthNm','gridPoints','refine','gridTolerance',
  'compareMC','trials','seed','matchTemperatureK','matchOpticalPowerW']]
];

const fieldKeys=['sample_id','bias_V','x_nm'];
const materialKeys=['material_id','carrier'];
export const rowIdentity={
 Samples:['sample_id'],Measurements:['sample_id','bias_V','wavelength_nm','temperature_K','optical_power_W'],
 Field:fieldKeys,DeviceField:fieldKeys,Generation:['sample_id','bias_V','wavelength_nm','x_nm'],
 Ionization:materialKeys,Coefficients:[...materialKeys,'field_V_per_m'],
 RateLaw:materialKeys,RateTable:[...materialKeys,'energy_eV','band_id','kx','ky','kz'],
 Noise:['measurement_id','frequency_Hz','repeat'],Response:['measurement_id','frequency_Hz'],
 DarkJV:['sample_id','temperature_K','bias_V'],
 Alternative:['sample_id','bias_V','wavelength_nm','temperature_K','optical_power_W','model','split']
};
export const recordFields=Object.fromEntries(Object.entries(columns).map(([table,keys])=>
 [table,keys.filter(key=>!['source','provenance','panel','slide'].includes(key))]));

const length={nm:1,um:1e3,m:1e9},volt={V:1,mV:1e-3},frequency={Hz:1,kHz:1e3,MHz:1e6,GHz:1e9};
const field={ 'V/m':1,'V/cm':100,'kV/cm':1e5,'MV/cm':1e8};
const distanceRate={'m^-1':1,'cm^-1':100,'1/m':1,'1/cm':100};
const timeRate={'s^-1':1,'ps^-1':1e12,'1/s':1,'1/ps':1e12};
const energy={eV:1,meV:1e-3},scalar={'1':1};
export const inputUnits={
 bias_V:volt,active_layer_voltage_V:volt,wavelength_nm:length,thickness_nm:length,x_nm:length,
 eqe_percent:{'%':1,fraction:100},temperature_K:{K:1},optical_power_W:{W:1,mW:1e-3,uW:1e-6,nW:1e-9},
 light_current_A:{A:1,mA:1e-3,uA:1e-6,nA:1e-9},dark_current_A:{A:1,mA:1e-3,uA:1e-6,nA:1e-9},
 net_current_A:{A:1,mA:1e-3,uA:1e-6,nA:1e-9},primary_current_A:{A:1,mA:1e-3,uA:1e-6,nA:1e-9},
 light_J_A_cm2:{'A/cm2':1,'mA/cm2':1e-3,'uA/cm2':1e-6,'A/nm2':1e14},
 dark_J_A_cm2:{'A/cm2':1,'mA/cm2':1e-3,'uA/cm2':1e-6,'A/nm2':1e14},
 net_J_A_cm2:{'A/cm2':1,'mA/cm2':1e-3,'uA/cm2':1e-6,'A/nm2':1e14},
 primary_J_A_cm2:{'A/cm2':1,'mA/cm2':1e-3,'uA/cm2':1e-6,'A/nm2':1e14},
 area_cm2:{cm2:1,mm2:1e-2,m2:1e4},uncertainty:scalar,selection_gain:scalar,
 field_V_per_m:field,Ecrit_V_per_m:field,field_min_V_per_m:field,field_max_V_per_m:field,A_per_m:distanceRate,coefficient_per_m:distanceRate,
 relative_free_pair_generation:scalar,exponent:scalar,weight:scalar,prediction:scalar,
 threshold_eV:energy,energy_eV:energy,energy_min_eV:energy,energy_max_eV:energy,
 rate_s_inv:timeRate,W0_s_inv:timeRate,
 // k values are kept on the scale declared in the separate k_unit field.
 kx:scalar,ky:scalar,kz:scalar,frequency_Hz:frequency,response_dB:{dB:1},
 light_A_sqrt_Hz:{'A/sqrtHz':1,'pA/sqrtHz':1e-12,'nA/sqrtHz':1e-9,'uA/sqrtHz':1e-6},
 dark_A_sqrt_Hz:{'A/sqrtHz':1,'pA/sqrtHz':1e-12,'nA/sqrtHz':1e-9,'uA/sqrtHz':1e-6}
};

const id={kind:'id'};
const number=(unit,min=-Infinity,max=Infinity,integer=false)=>({kind:'number',unit,min,max,integer});
const flag=words=>({kind:'flag',words});
const choice=(...values)=>({kind:'choice',values});
export const settingRules={
 referenceV:number('V'),sampleId:id,materialId:id,electronSampleId:id,holeSampleId:id,
 localInverse:flag('국소.*(?:경계|주입)|localInverse'),
 assumeDark:flag('암전류.*가정|assumeDark'),assumeReferencePrimary:flag('일차 전류.*가정|assumeReferencePrimary'),
 electronDarkFactor:number('1',1+Number.EPSILON),holeDarkFactor:number('1',1+Number.EPSILON),
 fitNonlocal:flag('비국소.*적합|fitNonlocal'),fitMinFactor:number('1',Number.MIN_VALUE),fitMaxFactor:number('1',Number.MIN_VALUE),
 fitRoundTrip:flag('정방향.*복원|fitRoundTrip'),fitElectronInitialA:number('m^-1',Number.MIN_VALUE),fitHoleInitialA:number('m^-1',Number.MIN_VALUE),
 fitHoldoutBiasV:number('V'),fitGridPoints:number('1',5,201,true),
 gridPoints:number('1',5,201,true),trials:number('1',2,20000,true),seed:number('1',0,4294967295,true),
 mcPrecision:flag('정밀.*(검산|배치)|mcPrecision'),
 wavelengthNm:number('nm',Number.MIN_VALUE),gridTolerance:number('1',Number.MIN_VALUE,1),
 matchTemperatureK:number('K',Number.MIN_VALUE),matchOpticalPowerW:number('W',0),
 compareRelative:flag('일차.*일정.*(?:비교|가정)|compareRelative'),compareMC:flag('MC.*비교|compareMC'),
 refine:flag('격자.*세분화|refine'),noiseMinHz:number('Hz',0),noiseMaxHz:number('Hz',Number.MIN_VALUE),
 noiseLocalReference:flag('국소.*잡음.*참조|noiseLocalReference'),
 fieldMin:number('V/m',Number.MIN_VALUE),fieldMax:number('V/m',Number.MIN_VALUE),
 probeEnergyEv:number('eV',0),equivalentBulk:flag('등가.*(?:벌크|bulk)|equivalentBulk'),
 part2Mode:choice('both','first','gain'),firstCarrier:choice('both','electron','hole'),firstStartNm:number('nm',0),
 firstDistanceUnit:choice('nm','um'),firstDensityUnit:choice('m','um'),
 firstSigned:flag('원문.*부호|firstSigned'),reverseBiasMagnitude:flag('역바이어스.*크기|reverseBiasMagnitude'),
 gainLog:flag('로그.*증배|gainLog')
};
export const sectionTask=[
 '전자·정공 경계 주입의 전류에서 증배와 국소 α·β·k 역산',
 '깊이별 내부 광생성에서 비국소 Monte Carlo 증배',
 '실측 EQE·증배와 이온화 재귀 비교',
 '광·암 ASD 및 일차 전류에 기반한 실측 초과잡음과 모델 비교',
 '재료별 에너지당 이온화율 입력과 전계별 이온화 계수',
 '전계·문턱 이후 계수에서 첫 이온화 확률밀도와 전압별 평균 증배'
];
