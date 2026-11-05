# 유효 에너지 수송 Monte Carlo 계약

2026-11-03. 허용된 `로직참고용` 논문과 신규 추출물만 사용한다. full-band GaN/GaAs 계산이나 PbS의 실제 산란률을 예측하는 구현이 아니다.

## 근거와 선택

- *Nonlocal impact ionization and avalanche multiplication*, PDF p11 / printed p10: simple Monte Carlo는 single parabolic band, momentum-randomizing optical phonons, 전계에서의 에너지·운동량 획득과 포논 양자별 에너지 손실·획득을 포함한다. 원문은 이 근사의 밴드구조 단순화도 명시한다.
- 같은 review PDF p12 / printed p11 Eq.(15): N=[exp(ħω/kBT)−1]⁻¹, absorption∝N, emission∝N+1. `boseScaled` 입력은 사용자가 준 emission/absorption base rates에 이 인자만 곱한다. `tabulated` 입력은 이미 해당 온도에서의 전체 rates라서 다시 곱하지 않는다.
- *Full band Monte Carlo modeling of impact ionization, avalanche multiplication, and noise in submicron GaAs p+-i-n+ diodes*, PDF p7–8 / printed pp7890–7891: 이온화 후 excess energy가 final states로 분배됨을 설명하고 “assumed to be equal to 1/3 of the excess energy”라고 명시한다. 본 유효 모델은 이 선택을 `equalSplitCascade`로만 제공한다. incident carrier와 새 e/h 각 kinetic energy=(ε−Eg)/3. 실제 full-band 상태/DOS/결정운동량 보존을 풀지 않고 포물선밴드에서 방향을 isotropic 샘플링한다.
- InAs APD 논문 PDF pp6–7의 낮은 산란과 낮은 이온화 문턱 논의는 두 과정 경쟁이 중요함을 보여준다. 해당 InAs 물성은 입력 기본값으로 이식하지 않는다.
- Part I full-band 논문은 k-dependent band/phonon/II rates를 계산한다. 본 구현의 에너지 평균 rate table은 그와 동일한 상세 모델이 아니다. 임의 Keldysh/문턱 shape를 만들어 넣지 않는다.

## 입력

`runEnergy(input)` / `model:'energy'`:

```text
width [m]
field [V/m]: signed number 또는 [{x [m],field [V/m]}] (0..width 전체 포함, 구간 선형)
electron, hole 각각:
  massKg >0 (유효질량, field exponent와 별개)
  initialEnergyEv >=0
  injectionX [m] (0..width)
  initialDirection: 'alongForce' | 'positiveX' | 'negativeX' | 'isotropic'
  thresholdEv >= bandgapEv
  rates: [{energyEv,elastic,emission,absorption,ionization}] 모두 필수, rates 단위 s^-1
phononEnergyEv >0
temperatureK >=0
phononMode: 'tabulated' | 'boseScaled'
bandgapEv >0
ionizationMode: 'stopAtFirst' | 'equalSplitCascade'
trials, seed, maxTime [s], maxStep [s], maxEvents, maxSteps,
maxParticles (cascade 필수), energyMaxEv, bins
```

rate table은 energyEv=0에서 시작, 오름차순·비음수·유한값이며 에너지 구간 내 선형 보간한다. 표 밖을 끝점 상수로 외삽하지 않는다. 표 범위를 벗어나면 해당 시행은 `rate_table_out_of_range`로 잘림 처리한다. ε<ħω에서 emission=0, ε<threshold에서 II=0이라는 에너지 허용 조건을 적용한다. 문턱 이상의 νII 곡선은 입력 표 그대로 사용한다.

physical field E>0이면 전자는 −x, 정공은 +x로 가속된다. 초기 위치·방향을 사용자가 명시한다. E=0이고 양의 초기 에너지일 때 `alongForce`는 정의할 수 없어 거부한다.

## 수치 알고리즘과 제한

1. 3D 포물선 kinetic energy ε=mv²/(2q), 좌표는 x 방향 1D 소자.
2. global majorant rate로 exponential candidate time을 샘플하고 self-scattering thinning을 수행한다. 표 사이에서도 선형 rates 총합이 majorant를 넘지 않는다.
3. free flight는 최대 maxStep으로 분할한다. 균일 field에서는 analytic acceleration, 구간선형 field에서는 velocity-Verlet과 field potential 적분을 사용한다. 후자는 maxStep 수렴 검사가 필요하다.
4. 광학포논 사건은 ±ħω, elastic은 kinetic energy 보존. 산란 후 방향은 isotropic. II는 Eg를 비용으로 기록하고 remaining energy를 보존한다. `stopAtFirst`는 그 사건에서 종료하여 daughter spectrum/증배율을 예측하지 않는다.
5. `equalSplitCascade`는 incident + 새 e/h를 각각 (ε−Eg)/3에서 isotropic 재시작한다. 모든 자손의 시간은 동일한 시행의 global time이다.
6. 한도: trials≤2000, maxEvents≤10000, maxSteps≤100000, bins≤400, maxParticles≤10000, trials×maxSteps≤2,000,000, trials×maxEvents≤2,000,000. 모든 정수와 자원 한도는 명시 입력이다.

## 출력 해석

- 전자/정공 **주입별** 통계. time-weighted energy PDF는 유한 소자에서 종료 전 머문 carrier-time의 조건부 occupancy이다. bulk 정상상태 P(ε), 원문 Fig.13 재현, equilibrium distribution으로 부르지 않는다. cascade는 모든 tracked descendants의 체류시간을 포함한다.
- 평균 signed drift velocity=총 x displacement / 총 carrier residence time. 순수 주입별로 여러 species가 섞이면 별도 species 통계도 제공한다.
- primary first-II의 실제 이동 경로와 projected distance, 무II 탈출 수, 수집·시간 한도·표 범위 이탈 수를 나눈다. II가 난 경로만 평균낸 값은 조건부로 표시한다.
- 실제 사건 수와 time-integrated expected rate exposure, phonon cooling power, Eg 비용, escaped/stopped/stored kinetic energy, field work와 에너지 잔차를 반환한다.
- 시행 단위 표준오차를 반환한다. 하나라도 잘린 시행이면 무조건 전체 평균을 완료 경로로 대체하지 않고 해당 요약 통계는 null이다. 부분 occupancy는 `partial` 상태로 명시한다.
- seed·원래 입력·수식·가정·종료 사유를 함께 반환한다. 물성표의 출처·온도 적합성은 사용자가 제공해야 한다.
