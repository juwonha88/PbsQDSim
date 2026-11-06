// Public examples contain source values, never manufactured regression inputs.
import {coefficient} from '../core/local.mjs';
const bulkA={electron:{A:2.0496e8,Ecrit:1.27e9,exponent:1.07},hole:{A:2.0415e8,Ecrit:9.141e8,exponent:1.41}};
const enabled={electron:{A:6.138e7,Ecrit:6.656e8,exponent:1.562},hole:{A:4.181e8,Ecrit:1.181e9,exponent:1.244}};
export const PAPER_EXAMPLES={
 coefficients:{model:'coefficients',...bulkA,fieldMin:1e9/5.5,fieldMax:4e8,probeField:4e8,points:301,_source:{paper:'GaN Part I',pdfPages:[10,11],figure:'Figs.11–12',table:'Table II, Gamma–A',temperatureK:300}},
 path:{model:'path',rateElectron:coefficient(4e8,enabled.electron),rateHole:coefficient(4e8,enabled.hole),deadElectron:3.5/4e8,deadHole:3.5/4e8,pathMax:400e-9,probeDistance:100e-9,points:401,_source:{paper:'GaN Part II',pdfPage:8,figure:'Fig.6 uniform 4 MV/cm',table:'Table II',thresholdEv:3.5}}
};
const partI='Theory of high field carrier transport and impact ionization in wurtzite GaN. Part I- A full band Monte Carlo model.pdf';
const partII='Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II- Application to avalanche photodetectors.pdf';
export const PAPER_EXAMPLE_INFO={
 coefficients:{available:true,title:'GaN Part I · Γ–A bulk coefficient fit',sources:[{file:partI,pages:'PDF10–11',location:'Figs.11–12; Eq.(13); Table II'}],physicalParameters:{material:'wurtzite GaN',direction:'Gamma–A',temperatureK:300,electron:bulkA.electron,hole:bulkA.hole,SIConversion:'A[cm^-1]×100→m^-1, characteristic field[V/cm]×100→V/m',fieldRange:'source inverse-field axis 2.5..5.5 ×10^-7 cm/V'},numericalSettings:{points:301,probe:'source field-domain endpoint 4e8 V/m'},scope:'원문 표의 bulk 계수식을 평가합니다. 원문 full-band/BTBT 코드의 재실행이나 PbS 재료 예측은 아닙니다.'},
 path:{available:true,title:'GaN Part II · uniform 4 MV/cm hard-threshold path',sources:[{file:partII,pages:'PDF8',location:'Fig.6; Table II; Eqs.(2)–(4)'}],physicalParameters:{material:'wurtzite GaN',fieldV_m:4e8,enabledLaw:enabled,thresholdEv:3.5,deadSpaceM:3.5/4e8,pathWindowM:400e-9,derivation:'lambda=A exp[-(Ecrit/E)^m]; d=Eth[eV]/E[V/m]'},numericalSettings:{points:401,probeDistanceM:100e-9},scope:'원문 표·식 평가와 Fig.6 점선의 peak/threshold가 불일치하여 그래프 재현 완료로 판정하지 않습니다. 0.4 µm는 경로 관찰 범위이며 소자 증배 폭이 아닙니다. MC 속도나 유한 소자 폭을 임의로 추가하지 않습니다.'}
};
const missing={
 branching:'GaN 100 nm는 승인된 수치검산 fixture이며 실제 논문 소자 Figure 기본 예제가 아닙니다. 확장 계산의 검산 입력 버튼을 사용하세요. 유효 MC의 재료 산란율은 별도 확보가 필요합니다.',
 depletion_apd:'공핍 접합의 C0 추정·확산 경계·광전류 보정은 조건부 시도입니다. 원문 전체 재현을 검증한 기본 예제가 아니며, 별도 Figure 목록에서 미재현 상태를 명시합니다.',
 paper_figure:'논문 Figure 목록에서 원문 입력을 선택하세요.',
 local:'원문의 bulk 계수와 다른 소자의 폭·평균 전기장을 조합하지 않습니다. 같은 조건의 실제 geometry/field 입력이 미확정입니다.',
 nonlocal:'균일 4 MV/cm 경로 그림과 별도 Poisson–Fermi 소자의 폭을 합치지 않습니다. 같은 조건의 유한 영역 field/geometry 입력이 미확정입니다.',
 device:'이온화 전하·이동도·주입·경계 조건을 모두 같은 원문 조건에서 확정하지 못했습니다.',
 energy:'완전한 밴드/산란율 표와 초기 조건이 같은 원문 설정으로 확보되지 않아 rate나 질량을 합성하지 않습니다.',
 inverse:'같은 균일 전계·폭·주입 조건의 Me/Mh 수치 쌍이 미확정입니다.',
 fit:'독립 관측값·오차 sigma·모델 조건이 모두 확보되지 않아 피팅용 관측을 합성하지 않습니다.',
 compare:'같은 원문에서 배경 물성과 접촉 조건을 고정한 II OFF/ON 입력이 미확정입니다.',
 coupled:'같은 원문 조건의 charge/transport/nonlocal 입력 전체를 확보하지 못했습니다.',
 dd:'원문은 Poisson–Fermi/TCAD를 사용하지만 이 SG closure에 필요한 DOS·평형 밀도·접촉 교환·트랩 수치가 모두 주어지지 않았습니다.',
 optics:'흡수계수 스펙트럼·자유전하 수율·반사율·조사 조건의 완전한 동일 원문 조합이 없습니다.',
 photodiode:'광학·접촉·자기일관 수송·일차 전류 기준의 완전한 동일 원문 조합이 없습니다.',
 transient:'트랩 속도·접촉 교환·펄스·초기 상태·회로 입력이 같은 원문 설정으로 확보되지 않았습니다.',
 circuit:'원문의 Rs/Cp/계측 대역폭과 초기 조건이 모두 제시되지 않아 임의 값을 넣지 않습니다.',
 contacts:'원문 접촉의 DOS·장벽 쌍·교환 계수를 완전히 확정하지 못했습니다.',
 conditions:'측정된 다조건 물성 표를 합성하여 예제로 제공하지 않습니다.'
};
for(const [model,reason]of Object.entries(missing))PAPER_EXAMPLE_INFO[model]={available:false,title:'논문 입력 미확정',reason,sources:[],physicalParameters:{},numericalSettings:{}};
PAPER_EXAMPLE_INFO.coefficients.scope+=' 원문 그래프 정량 비교에서 Γ–A 전자는 최대 약 6.5% 차이가 있어 그래프 재현 완료로 판정하지 않습니다.';
PAPER_EXAMPLES.sweep={model:'sweep',base:structuredClone(PAPER_EXAMPLES.coefficients),axis:{path:'probeField',values:[2e8,2.5e8,3e8,3.5e8,4e8]},metrics:['probe.alpha','probe.beta','probe.k']};
PAPER_EXAMPLE_INFO.sweep={...PAPER_EXAMPLE_INFO.coefficients,title:'GaN bulk law field-domain sampling',numericalSettings:{fieldSamplesV_m:[2e8,2.5e8,3e8,3.5e8,4e8],note:'numerical sampling points inside the published field axis, not independent experimental observations'}};
