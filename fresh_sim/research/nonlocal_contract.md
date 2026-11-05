# 비국소 hard-threshold recurrence·RPL 계산 계약

2026-11-03. 신규 `core/nonlocal.mjs`의 과학·입출력 계약이다. 허용된 `로직참고용` 자료에서 방법을 선택했다. 기존 프로그램·기존 재현 수치는 사용하지 않았다. PbS 물성 기본값이나 검증용 곡선의 보정값을 넣지 않았다.

## 1. 근거와 실제 완료 범위

- GaN Part II (*Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II: Application to avalanche photodetectors*, DOI 10.1063/1.3213364), printed 063719-6 / PDF p7의 Eq.(1): 위치 의존 first-ionization PDF, hard threshold, enabled coefficient와 survival. printed 063719-7 / PDF p8의 Eq.(2)–(4): bulk/enabled 구분·균일 전계 변환·ballistic dead space·독립 전계 지수. 같은 페이지 Eq.(5)–(9): 총 carrier count의 recurrence와 pair/경계 주입 정규화.
- *Nonlocal impact ionization and avalanche multiplication*, DOI 10.1088/0022-3727/43/24/243001, printed pp3–4 / PDF pp4–5의 Eq.(5)–(11): ballistic 근사, hazard/survival, shifted exponential, z/y recurrence와 국소 극한. printed p10 / PDF p11: RPL의 경로 난수·다수 시행 방법. printed p7 / PDF p8: F=〈M²〉/〈M〉². printed pp10–11 / PDF pp11–12: 일정 drift velocity 가정과 확산/공간-시간 상관의 한계. printed p14 / PDF p15에는 유도전류 척도 qv/w를 명시한다.
- GaAs full-band MC 논문 printed pp7890–7891 / PDF pp7–8: primary/secondary 경로와 dead space가 다를 수 있음을 설명한다. 본 구현은 이 효과를 계산하는 full-band 모델이 아니라, Part II의 **equal-reset hard-threshold 선택**이다.

완료: 외부 비균일 전계 → 독립 e/h enabled 계수 → 누적 전기적 일 기반 dead space → 첫 경로 PDF/CDF/탈출 survival → 결정적 recurrence → 위치별 평균 증배, G(x) 평균 → 동일 경로법의 RPL mean/F/이득분포 → 입력 속도에 따른 planar Ramo impulse. 격자·잔차·표본·전하·잘림 상태를 함께 반환한다.

미포함: 실제 full-band·포논·뜨거운 자손 분포, self-consistent 공간전하 feedback, trap/contact gain, 외부 회로·계측기 convolution, 실제 PbS 산란률 추정, SPAD quenching. 다른 신규 코어가 이를 다루더라도 이 모듈이 계산한 것으로 합치지 않는다.

원문 시각 대조 완료: 
onlocal_source_rendered/partII-p07.png, partII-p08.png, eview-p05.png, eview-p08.png, eview-p15.png를 직접 확인했다. Eq.(1)의 step/survival, Eq.(2)의 bulk 변환 부호, Eq.(5)–(9)의 1/2 정규화, review Eq.(14)의 moment 잡음, qv/w 및 임계 이상에서도 유한 시행이 가능한 설명을 대조했다. manifest에 원본 페이지를 기록했다. 추가 수식 수정은 필요하지 않았다.

## 2. 필수 입력과 API

내보내는 함수:

```text
runNonlocal(input)       결정적 평균 recurrence + 첫 경로
runNonlocalMc(input)     RPL 시행 통계, 선택적 impulse
bulkToEnabled(bulk,deadSpace)
enabledToBulk(enabled,deadSpace)
```

공통 입력:

```text
model: 'nonlocal'
fieldProfile: [{x [m], field [V/m]}]
  2..2001개, x0=0, 엄격 증가, 끝 x=W>0, field>=0
  구간 선형 전계 크기이며 재료 경계별 별도 물성은 아직 없음

electron, hole 각각 {A [m^-1], Ecrit [V/m], exponent [1], thresholdEv [eV]}
  A,Ecrit,thresholdEv >=0, exponent>0; 전자/정공 모두 명시
  A,Ecrit,exponent는 enabled coefficient 법칙의 파라미터
  exponent와 threshold는 유효질량이 아님

injection: {kind:'electron'|'hole'|'pair'|'generation',position? [m]}
  electron: x=0 경계 고정
  hole: x=W 경계 고정
  pair: position 필수, 0<=position<=W
  generation: G(x)로 생성한 내부 e/h pair 평균

generationProfile: [{x [m],weight [relative generation density]}]
  generation일 때 필수; 0..W 전체 포함, 비음수 구간 선형, 양의 적분

gridPoints: 5..1601 정수
refine: true이면 N→2(N−1)+1 한 번 비교, 상한 1601
relativeTolerance: 양수, 생략 시 수치 기준 0.01
residualTolerance: 양수, 생략 시 수치 기준 1e-8
```

위 tolerance 기본값은 **수치 검사 기준**이며 재료 물성이나 논문 재현 오차를 뜻하지 않는다. 전계 지수·문턱·속도를 1로 채우는 기본값은 없다. Ecrit=0은 사용자가 명시적으로 선택한 일정 enabled coefficient 모델이다. E=0,Ecrit=0,A>0의 0/0 계수는 거부한다. A=0은 명시적인 해당 carrier의 II OFF이며, 다른 이득 메커니즘을 대신하지 않는다.

### 좌표와 field 부호: 통합 시 필수 주의

이 모듈에서 `field`는 **전자 진행방향으로 얻는 비음수 전계 크기**다. 전자 +x, 정공 −x로 이동한다. 이는 signed physical electric field가 아니다. 같은 x축의 물리 전계는 Ephysical=−field이다.

신규 device 코어는 Ephysical<0에서 전자 +x/정공 −x 수송을 지원하고, energy 코어는 signed physical field를 쓴다. 따라서 device→nonlocal 연결은 Ephysical<=0의 지원 방향을 확인한 뒤 **field=−Ephysical**로 명시적으로 변환해야 한다. `abs(E)`로 전계 반전을 숨기지 않는다. 셀 중심 전계와 이 모듈의 구간 선형 node profile 사이의 보간/보존 정책도 adapter가 기록해야 한다. 이 모듈 자체에는 Poisson adapter를 두지 않는다. 통합 `core/coupled.mjs`의 `cell-centre-linear` adapter가 이 부호 변환과 경계 최근접값 보간을 수행하며 원래 전압과 mapped field 적분 차이를 반환한다.

## 3. 경로 법칙과 비균일 전계의 근사

전자/정공 enabled coefficient:

\[
a_s(E)=A_s\exp[-(E_{c,s}/E)^{m_s}].
\]

초기 또는 직전 이온화 위치 x에서 각각 cold reset한다. 진행 방향에 따라 처음 다음 조건을 만족하는 위치 xd를 구한다.

\[
\int_x^{x_d}|E(u)|\,|du|=E_{th,s}[\mathrm{eV}].
\]

좌변 단위는 V이며 에너지 eV 숫자를 쓰므로 추가 q를 곱하지 않는다. J로 표현하면 q∫E dl=Eth[J]다. 균일 전계에서는 d=Eth[eV]/E[V/m]다. 이것은 원문의 ballistic threshold를 비균일 장에 누적 work로 적용한 **명시적 근사**다. 포논 냉각이나 초기 고에너지 분포를 계산하지 않는다. 경계 전에 문턱에 못 도달하면 이온화 확률 0·탈출 survival 1이다.

구간 선형 원본 전계를 정확히 적분한 누적 potential과 monotone bisection으로 xd를 구한다. 전계 0 plateau에서도 진행방향으로 처음 도달한 edge를 선택한다. 부동소수점 오차 범위의 경계 비교만 상대 tolerance를 적용한다.

문턱 이후 첫 경로:

\[
S(x\to s)=\exp[-\int_{x_d}^{s}a_s(E(u))|du|],\quad
h(x,s)=a_s(E(s))S(x\to s).
\]

Part II의 η는 진행 경로의 거리 변수로 식에 x+η 또는 x−η가 나타난다. 본 계약의 s는 절대 위치이며, 전자는 s=x+η, 정공은 s=x−η로 변환한다. 두 표기의 좌표를 혼용하지 않는다. 각 recurrence mesh cell의 활성 구간에서 enabled hazard를 midpoint 값으로 근사한다. 길이 L·상수 hazard a의 사건 질량은 S_in[1−exp(−aL)]로 적분한다. 해당 cell에서 첫 사건 위치의 조건부 기대값을 사용해 양 끝 격자점으로 선형 분배한다. 확률 질량은 원래 첫 사건 질량이고 **소자 내부에서 강제 재정규화하지 않는다**. 탈출 survival과 사건 질량의 합이 1인지 검사한다.

`path.samples[].pdf`는 좌표의 enabled coefficient×그 좌표까지의 근사 survival이다. 실제 recurrence에 쓰인 cell 확률은 `eventMass`다. midpoint hazard 모델이므로 임의 샘플의 PDF를 단순 trapezoid 적분한 값과 cell mass가 비트 단위로 같아야 하는 계약은 아니다. 질량·탈출 확률 및 격자 수렴으로 검사한다.

## 4. bulk/enabled 변환의 정의와 제약

균일 전계·동일 hard threshold PDF에서 평균 첫 경로는 d+1/a_en이고 bulk는 그 역수다.

\[
a_{bulk}={1\over d+1/a_{en}},\quad
{1\over a_{en}}={1\over a_{bulk}}-d.
\]

`bulkToEnabled`는 bulk*d<1을 요구하며 0은 0으로 반환한다. 경계 이상이면 음수 또는 무한 enabled 값을 만들지 않고 거부한다. `enabledToBulk`는 overflow를 피하도록 1/(1/a_en+d)로 평가한다.

**비균일 전계의 각 위치에서 이 관계를 자동 적용하지 않는다.** 일반적인 이력 의존 경로의 effective/bulk 계수와 local enabled hazard는 동일한 숫자가 아니다. 본 계산 입력은 enabled 파라미터이며 Part I bulk 표를 자동 대입하지 않는다.

## 5. recurrence의 count·charge 정규화

z(x),y(x)는 각각 초기 전자/정공을 포함한 모든 후손의 **총 전자+정공 수**의 평균이다.

\[
z(x)=S_e(exit|x)+\int h_e(x,s)[2z(s)+y(s)]ds,
\]
\[
y(x)=S_h(exit|x)+\int h_h(x,s)[z(s)+2y(s)]ds.
\]

2N 미지수의 선형계로 풀며 boundary z(W)=1,y(0)=1은 경로의 탈출 항으로 유지된다. pair gain은 [z(x)+y(x)]/2다. 원문의 순수 전자 경계 주입 Me=[z(0)+1]/2, 순수 정공 경계 주입 Mh=[y(W)+1]/2다. z나 y 자체를 M로 출력하면 2배 정규화 오류다.

출력 profile의 `MeEquivalent(x)=(z(x)+1)/2`, `MhEquivalent(x)=(y(x)+1)/2`는 **pair-equivalent count**이며 내부 단일 carrier의 실제 유도전하가 아니다. 내부 단일 전자·정공의 planar Ramo 전하는 다음과 같이 별도 표시한다.

\[
Q_e/q=(z-1)/2+(W-x)/W,\quad Q_h/q=(y-1)/2+x/W.
\]

쌍으로 더하면 Qpair/q=[z+y]/2다. API의 단일 carrier 주입은 경계로 고정해 이 차이를 숨기지 않는다.

G(x) 평균은 ∫G(x)Mpair(x)dx/∫G(x)dx다. 원래 G knot와 recurrence grid의 합집합에서 piecewise-linear G·M의 곱을 정확 적분한다. 1+증배 초과분의 평균으로 계산해 II OFF일 때 부동소수점 분자/분모 오차로 baseline이 1에서 벗어나지 않도록 한다. G의 단순 배율 변경은 gain을 바꾸지 않는다. 이 모델에 없는 trap/space-charge 강도 의존성을 만들어내지 않는다.

## 6. 결정적 출력과 실패 상태

`runNonlocal`:

- `probe.M`: 선택 주입의 평균 증배. `probe.z/y/Mpair/MeEquivalent/MhEquivalent`, 내부 단일 carrier Ramo 전하, 선택적 G 적분값.
- `profile[]`: x,field,alphaEnabled,betaEnabled,z,y,Mpair,MeEquivalent,MhEquivalent,electronExitSurvival,holeExitSurvival.
- `path.electron/hole`: from,deadSpace,deadEnd,exitSurvival,eventProbability,conditionalMeanFirstEventDistance,meanDistanceToEventOrExit,normalizationError,samples[]. samples는 x,distance,workEv,enabledCoefficient,pdf,eventMass,cdf,survival.
- conditionalMeanFirstEventDistance는 소자 내부에서 첫 II가 일어난 경우에 한정한 평균이다(사건이 없으면 null). meanDistanceToEventOrExit는 첫 사건 또는 경계까지 이동한 거리의 평균이며 탈출 경로를 포함한다. 어느 것도 무한 bulk의 1/α라고 표시하지 않는다.
- generation 선택 시 `probe.M`는 G 평균이고 `path`는 별도 중앙 위치의 예시 경로다. 이를 같은 관측량으로 혼합하지 않도록 `path.positionNote`에 명시한다.
- `width`,`totalVoltage`: ∫field dx의 양의 전압 크기. 실제 signed bias나 contact voltage partition이 아니다.
- `trace`,`assumptions`,`input`,`version`.

`diagnostics`: recurrence 상대/절대 잔차, 질량 정규화 오차, 최소 pivot, 실제/초기 grid 수, coarse/fine z와 y 및 선택 M의 최대 상대 변화, 검사 tolerance와 상태.

| status | 의미 |
|---|---|
| converged | 요청한 두-grid 비교와 선형계 잔차 기준 통과. continuum 해·실험 재현 증명이 아님 |
| computed_grid_unchecked | refine 미요청, 수치 계산만 완료 |
| grid_not_converged | coarse/fine 차이가 지정 기준보다 큼 |
| grid_check_incomplete | 201점 한도 또는 fine solve 실패로 비교 미완료 |
| residual_not_converged | 잔차 기준 미달 |
| singular_or_ill_conditioned | 이산 선형계의 pivot 실패, 유한 평균 미반환 |
| nonphysical_or_supercritical_discrete_solution | 유한 양의 count 해 조건 미달, M 미반환 |

마지막 두 상태를 continuum avalanche breakdown의 엄밀한 전압 판정이라고 부르지 않는다. singular/negative 이산 해에는 `probe:null`, 빈 profile을 반환한다. 결과가 나온 경우라도 grid 상태를 가리지 않는다.

## 7. RPL·F·시간 impulse

`runNonlocalMc`는 공통 입력에 다음 설정이 필요하다.

```text
mc: {
  trials: 2..20000,
  seed: 0..2^32−1 정수,
  maxEvents: 1..100000 (시행별),
  maxParticles: 3..100000 (active queue),
  maxTotalParticles?: 10..1000000 (전체 처리 예산, 기본 200000),
  velocityElectron?, velocityHole? [m/s] (양수, 둘 다 필요),
  velocityProfile?: [{x [m],velocityElectron [m/s],velocityHole [m/s]}],
  timeBins?: 5..1000,
  maxTime?: 양수 [s] (속도 입력 시만)
}
```

숫자 예산은 자원 한도이고 물성 가정이 아니다. 전자/정공 속도는 평균 M/F를 계산할 때 필요 없으며, 시간 출력에만 필요하다. scalar 두 값을 함께 제공하거나 velocityProfile을 선택한다. profile은 2–2001개의 엄격 증가 x, 정확한 0..W 영역, 양의 유한 전자·정공 속도가 모두 필요하다. scalar와 profile의 동시 입력, 한 carrier 속도만 제공, 속도 없이 timeBins/maxTime 요청은 거부한다. 속도를 1로 대체하지 않는다.

난수 U∈(0,1)에서 τ=−ln(U)를 샘플하고 문턱 이후 누적 cell hazard가 τ에 도달한 **연속 위치**에서 이온화한다. 경계를 먼저 만나면 탈출한다. 이온화 후 incident carrier+새 e/h 모두 해당 위치에서 각각 cold reset한다. G 선택 시 piecewise-linear density의 적분 CDF를 역산해 원래 G에서 pair 위치를 샘플한다.

경계 단일 carrier 또는 내부 pair의 시행별 M=1+II 사건 수다. 각 trajectory segment의 거리/W를 더한 Ramo charge와 독립 검산한다. 통계:

- `statistics.M`, `MStandardError`, `sampleVariance`, `secondMoment`.
- `statistics.F=mean(M_trial²)/mean(M_trial)²`.
- `FApproxStandardError`: 시행 모멘트의 delta-method 근사이며 정확한 신뢰구간 아님.
- `gainDistribution[]`: gain,count,probability. 유한 표본의 이득 분포.
- `impulse`: timeBins와 속도가 있으면 전부 끝난 가장 늦은 시각까지 시간창 자동 확장. bin별 mean charge/q 및 current[A], binWidth,maxEndTime,integratedChargeOverQ. 각 segment의 qv/W 전류를 bin overlap으로 적분하므로 시간 bin을 바꿔 전하를 잃지 않는다. velocityProfile에서는 각 flight를 profile knot에서 나누고 각 piece의 midpoint 선형 보간 속도 v로 Δt=Δx/v, ΔQ/q=Δx/W를 계산한다. profile 시간 적분은 midpoint 근사이므로 knot를 세분화해 시간 수렴을 별도로 확인해야 한다. diagnostics.velocityProfileRefinementChecked는 자동 검사하지 않은 false 상태로 남긴다.
- `trace`: 경로 샘플링·시행 증배·M/F·Ramo 전하의 계산식과 결과.

전체 flight piece 처리 한도는 1,000,000개이며 과도한 시간 profile 분할의 메모리·실행 폭증을 막는 수치 자원 한도다. diagnostics의 processedFlightPieces/flightPieceLimit와 flight_piece_limit 종료 사유로 노출한다. 양의 길이의 시간 increment가 0으로 underflow하거나 유한 시간을 만들지 못하면 numeric_time_range로 검열해 잘못된 zero-time 전류를 만들지 않는다. 한 시행이라도 event/particle/time/전체 처리·flight piece 한도에 걸리면 `status:'truncated_statistics_withheld'`로 두고 **statistics,impulse,gainDistribution은 null**이다. 완료한 시행만 평균내 생존자 편향을 숨기지 않는다. 완료 수·잘림 수·사유·최대 처리 수를 diagnostics에 남긴다. charge residual은 완료한 시행만의 값이며 완료 시행이 없으면 null이다.

전부 완료해도 `completed_mc_grid_unchecked`다. 단일 grid·seed의 MC 완료는 grid/통계 수렴이 아니다. 임계 이상에서도 일부 또는 유한 표본 전체의 branching이 종료할 수 있으므로, MC 완료만으로 모집단의 유한 평균·분산이나 below-breakdown을 증명하지 않는다. `F`는 순수 multiplication의 시행 분포이며 전체 detector noise·trap gain·dark current noise가 아니다. impulse는 prescribed drift speed와 평행 전극 weighting의 intrinsic response이고 실제 측정 회로 응답이 아니다. 원문의 일정 속도 가정에서 공간별 입력 v(x)를 사용하는 것은 사용자가 공급한 drift closure의 명시적 수치 확장이다. full-band의 속도/이온화 위치 상관이나 diffusion을 계산한 것이 아니다. 시간·자원 한도가 작동하지 않는 조건에서 속도 입력을 바꿔도 난수 호출은 추가되지 않아 같은 seed의 사건 수·M/F·gainDistribution이 정확히 유지된다. 모든 속도를 절반으로 줄이면 시간은 두 배, 적분 charge는 동일하다.

## 8. 출력 가능한 그래프와 논문 방법의 관계

| 그래프 종류 | 데이터 경로 | 완료·한계 |
|---|---|---|
| 비균일 E(x), enabled α(x),β(x) | profile | 입력 전계 기반, Poisson을 자체로 풀지 않음 |
| 첫 ionization path PDF/CDF/survival | path.*.samples | 원문 shifted/hard-threshold 방법, 실제 full-band 경로와 동일 주장 금지 |
| 위치별 pair 평균 M(x), boundary Me/Mh | profile/probe | deterministic recurrence 완료 |
| 생성 분포별 평균 M | probe.generation | G 적분·가중 완료 |
| 시행별 gain 분포 | RPL gainDistribution | 유한 표본과 잘림 상태 표시 |
| F(M), M(V), 두께·속도 변화 | 여러 실행의 statistics/probe | 개별 계산 가능. sweep/fit/UI 연결은 통합 계층 책임 |
| 시간 I(t), 누적 Q | RPL impulse | 명시적 scalar 또는 공간별 e/h drift speeds, charge 보존. 전자/정공 속도 변화는 시간만 바꿈 |

원문의 GaN/GaAs 수치를 기본값으로 이식하지 않았다. 그래프 **종류와 방법**의 구현이며 특정 PbS 곡선을 재현했다고 표시하지 않는다. 온도 의존 계수나 intensity feedback은 이 모듈에 없고, 사용자가 조건별 물성을 제공할 때만 다른 실행을 비교한다.

## 9. 구현 검사

`node --test fresh_sim/tests/nonlocal.test.mjs`에서 16개 검사 통과:

1. 모든 주입의 exact II OFF baseline·count·survival.
2. zero-dead 국소 해 및 단일 carrier 지수 증배 극한.
3. 한 세대만 가능한 hard-dead 모델의 독립 해석 평균·탈출 확률.
4. 비균일 전계의 정확한 누적 work와 방향 반전 대칭.
5. uniform bulk/enabled 변환 및 부적합 입력 거부.
6. G 배율 불변·pair/Ramo 정규화.
7. grid 미검사·한도·미수렴·비물리 이산 해 처리.
8. no-II impulse 전하 보존·속도 절반일 때 시간 두 배.
9. 한 세대 Bernoulli M/F의 독립 모멘트와 RPL 통계·seed 재현.
10. 잘린 RPL 시행의 통계 미반환.
11. 비균일 전계+G에서 deterministic/MC 평균 일치와 impulse 전하 보존.
12. 큰 enabled×deadSpace에서 overflow 없는 변환.
13. 0 전계 plateau의 정공 threshold 첫 도달 위치·negative field 거부.
14. 공간별 속도의 piece별 통과시간·Ramo 전하, 선형 속도 v(x)의 독립 로그 적분 극한으로 knot 수렴 검사.
15. 동일 seed에서 scalar/profile 간 사건 gain·F 정확 불변, 속도 배율에 따른 시간 변화·전하 보존.
16. profile 영역·양의 두 속도·scalar 배타 검증과 global time 한도의 통계 검열.

이 테스트는 수치 구현 검사이며 검증용 PbS 논문에 대한 새 피팅이나 실험 재현 판정이 아니다. 이전 실패 fixture·평가 결과는 변경하지 않았다.




### 소자 속도 adapter 인계

`runNonlocalMc`에 `mc.velocityProfile`을 넣으면 `diagnostics.velocityModel='piecewise_linear_midpoint'`, `velocityProfilePoints`, `processedFlightPieces`가 기록된다. 통합 coupled 계층은 device에서 계산한 전자/정공 cell drift speed μ|E|를 node-profile로 명시적으로 보간하고 경계에서는 최근접 cell 값을 유지할 수 있다. 그 경우 원래 scalar 속도 두 필드를 제거한 실제 전달 입력을 결과에 보존해야 한다. 여기서 v(x)를 시간 closure에 반영해도 지정된 공간 경로법의 hazard가 속도 의존으로 바뀌지는 않는다. 실제 hot-carrier speed/ionization correlation을 모델링한 것으로 주장하지 않는다.

