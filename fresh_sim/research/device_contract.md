# 소자 전계·국소 수송 계약

구현: `core/device.mjs`. 기존 프로그램·FPA_SWIR 엑셀·검증 PbS 곡선을 읽거나 튜닝하지 않았다. 필수 재료 입력을 1 또는 다른 재료 상수로 보충하지 않는다.

## 원문 근거와 구현 범위

- **Moresco et al., Theory of high field carrier transport and impact ionization in wurtzite GaN, Part II**, 허용 PDF p.3/인쇄 063719-2, II.A: 낮은 광전류에서 광생성 전하의 screening과 gain의 광세기 의존을 무시하고, 시작 시 Poisson–Fermi로 전기장을 계산해 고정한다. PDF p.4/인쇄 063719-3, II.B: 실제 장치 전계에는 불완전 도펀트 이온화와 가능한 측정 도핑 분포를 포함한다.
- **Nonlocal impact ionization and avalanche multiplication**, 허용 PDF p.3/인쇄 p.2, Eqs.(1)–(4): 전자 +x/정공 −x 좌표, 국소 α/β와 주입 위치에 따른 증배. PDF pp.11–12/인쇄 pp.10–11: 확산을 생략한 일정 속도 시간응답 모델과 속도·경로 상관 및 확산을 무시하는 한계.
- 위 다섯 페이지를 `device_source_rendered/`에 렌더링하고 직접 시각 대조했다. 정확한 원본 파일명·페이지는 그 폴더의 `manifest.json`에 있다.

아래 유한체적 Poisson과 국소 연속식의 셀별 적분은 이 개념의 **명시적 수학적 축소·유도**다. 원문의 Poisson–Fermi 코드나 full-band MC를 복제한 것이 아니다. `v=μ|E|`는 사용자가 선택하는 이동도 기반 운동학적 closure이며, 논문의 포화속도 법칙이나 실제 PbS 고전계 속도를 재현한다고 주장하지 않는다.

이 모듈은 **고정 전하 Poisson + 고정 전계·단방향·국소 drift**다. Fermi 통계, 도펀트 이온화 계산, 이동 전하의 Poisson 피드백, 확산, SRH·트랩·재결합, 접촉 장벽, 터널링, 자기일관 drift–diffusion은 미구현이다. 필요한 세부 closure가 허용 원문에서 확인되지 않아 임의 추가하지 않았다. GaN 물성을 PbS 기본값으로 가져오지 않았다.

## 입력 API

`solvePoisson(electrostatics)`의 필수 입력:

```text
electrostatics = {
  x_m: N+1개의 엄격히 증가하는 절점 좌표,
  relativePermittivity_cell: N개의 양수,
  fixedCharge_C_m3_cell: N개의 부호 있는 고정 전하밀도,
  leftVoltage_V: 유한수,
  rightVoltage_V: 유한수
}
```

`solveDriftDevice(input)`과 UI/MCP용 `runDevice(input)`의 필수 입력:

```text
input = {
  electrostatics,
  closure: "fixed_charge_unidirectional_local_drift",
  velocityModel: "linear_mobility",
  electronMobility_m2_Vs_cell: N개의 양수,
  holeMobility_m2_Vs_cell: N개의 양수,
  primaryGeneration_m3_s_cell: N개의 음이 아닌 자유 쌍 생성률,
  electronInjection_m2_s: 왼쪽 경계의 유입 전자 입자유속,
  holeInjection_m2_s: 오른쪽 경계의 유입 정공 입자유속,
  alpha_per_m_cell: N개의 음이 아닌 국소 전자 계수,
  beta_per_m_cell: N개의 음이 아닌 국소 정공 계수,
  impactIonization: 명시적 boolean
}
```

내부 단위는 SI다. α/β는 확인한 모델·물성으로 계산해 공급하며 bulk/enabled/nonlocal을 혼용하지 않는다. 공간 상수를 쓰더라도 모든 셀 값을 명시한다. 명시적 `impactIonization:false`인 **II-off 비교에 한해** 유효 α/β를 0으로 두고 원래 공급값은 별도 보존한다.

수송 좌표는 E<0, 전자 +x, 정공 −x, 관습적 전류 J<0이다. 모든 셀에서 E<0이어야 하며 0·반전·양의 전계는 명시적 오류다. Poisson 단독 계산은 어느 부호든 가능하다. 반대 방향 수송을 추후 구현할 때는 좌표·주입·캐리어를 함께 변환해야 한다.

## 계산과 진단

```text
E_i = -(phi_(i+1)-phi_i)/dx_i
D_i = epsilon0 epsilon_r,i E_i
D_i-D_(i-1) = (rho_(i-1) dx_(i-1)+rho_i dx_i)/2

df_n/dx = G_primary + alpha f_n + beta f_p
df_p/dx = -(G_primary + alpha f_n + beta f_p)
S = f_n+f_p = constant, J = -q S
G_II = alpha f_n + beta f_p = (alpha |Jn|+beta |Jp|)/q
n = f_n/(mu_n |E|), p = f_p/(mu_p |E|)
```

Poisson은 비균일 mesh, 셀별 ε·고정 ρ, 양단 Dirichlet V의 삼중대각 직접해법이다. 유전율을 단순 평균해 균일 E로 바꾸지 않는다. 전위는 절점 값, E/D는 셀 평균이다. 경계 D는 끝 셀 절반의 전하를 가감해 복원하고 `D_right-D_left=∫rho dx`를 확인한다. Poisson 잔차·Gauss 수지·전압 적분 오차를 출력한다. 직접해법이므로 가상의 반복 횟수나 자기일관 수렴을 주장하지 않는다.

전자·정공의 양의 입자유속 f_n/f_p에 대해, 셀 안의 계수·일차 생성률을 일정하게 두고 `df_n/dx=(α−β)f_n+βS+G`를 지수함수로 정확히 적분한다. α≈β의 가제 특이점은 expm1과 급수로 평가한다. 양단 유입 유속으로 S를 구하고 셀 평균 유속·밀도도 동일한 적분식으로 산출한다. 확산 flux나 임의 누설전류를 섞지 않는다.

큰 순수 정공 이득에서 `1-B` 차가 반올림으로 사라지는 문제는 ∫(α−β)dx 부호에 따라 전달식 계산 방향을 바꿔 방지한다. 물리 좌표·출력은 바꾸지 않는다. feedback 적분 B≥1이면 `breakdown`, 부동소수점 범위 초과면 `numerical_limit`다. 음의 M나 최대값으로 clipping한 결과를 정상 출력하지 않는다.

`M=S/(f_n(left)+f_p(right)+∫G_primary dx)`다. 광흡수·해리·EQE·트랩 이득을 포함한 측정 비율과 자동 동일시하지 않는다. 일차 source가 0이면 M은 null이다. `status:'solved'`는 직접 계산 종료이며 실험 검증이나 자기일관성의 증명이 아니다.

고정장 가정의 한계는 생략한 자유전하 `q(p−n)`, 그 셀 적분과 D의 상대 척도로 확인할 수 있다. 이는 Poisson 피드백이 아니다. 연속식 잔차, 위치별 전류 차이, 양 캐리어의 생성·탈출 수지도 출력한다.

## 시간 출력

양 캐리어 통과시간은 `Σdx/(μ|E|)`다. 속도를 1로 고정하지 않는다. 동일 고정장·국소 계수에서 μ를 두 배로 하면 시간·밀도는 반이 되지만 M은 같다는 점을 검사한다.

추가 API `driftCollectionResponse(input)`는 전계·이동도에 더해 `initialPairs_m3_cell`과 `timeEdges_s`를 필수로 받는다. 시간 bin은 0에서 시작해 엄격히 증가한다. 셀 내부에 균일하던 쌍의 **II-off** drift에서 위치와 출구 도착시각의 선형 관계로 bin별 회수 수를 정확히 적분한다. `runDevice`에 두 입력을 함께 주면 response가 반환되며 하나만 주면 오류다.

**이는 접점 회수유속이며 Ramo 유도전류·변위전류·외부 RC 응답·증배 impulse response·소자 대역폭이 아니다.** II-on 정상 결과와 함께 반환돼도 response는 II-off의 별도 관측량이다. 시간창 밖 미회수 수·비율을 보존하고 창 안에서 강제 재규격화하지 않는다.

## UI/MCP 출력 API

`runDevice` → `{model:'device',input,status,probe,profile,trace,assumptions,diagnostics,response,details}`.

- probe: multiplication, signed/magnitude current [A/m²], 양 캐리어 transit [s], maxField [V/m], integratedIIPairs [m⁻²s⁻¹].
- profile: 셀 중앙 x [m], field [V/m], potential [V], n/p [m⁻³], generationPrimary/II [m⁻³s⁻¹], recombination=0(명시적 제외), alpha/beta [m⁻¹], 속도 [m/s], 부호 있는 전류 [A/m²], omittedMobileCharge [C/m³].
- trace: `{label,formula,substitution,value,unit}`. 전위식, source 적분, GII, J, M, 양 캐리어 통과시간.
- diagnostics: Poisson·연속식 잔차, Gauss·전압·쌍 수지, 전류의 위치별 차이, feedback 적분, 미포함 물리.
- details.electrostatics: 실제 절점·셀 배열. profile의 potential은 절점 평균, n/p는 셀 평균이므로 모두 동일 위치의 점값이 아니다.
- response: 선택적 II-off 회수 bin과 tail 진단. 요청하지 않으면 null.

## 처음 여섯 우선순위의 범위

| 항목 | 이 모듈에서 구현 | 남은 범위 |
|---|---|---|
| 전계·증배 영역과 M(V) | 층별 ε/고정 전하 E(x), 위치별 GII, 국소 M | 자기일관 전계·도펀트 활성화·실제 접촉 |
| 이동도·속도·응답 | 명시 μE, 통과시간, II-off 회수시간 | 고전계 속도식·확산·유도전류·회로 |
| α/β·유효 범위 | 셀별 공급·유효값 보존, 임의 1 금지 | 계수 식별·비국소 enabled는 별도 |
| II-off/on | 같은 전계·G·주입에서 II만 전환 | 실험 holdout·메커니즘 판별은 별도 |
| 고에너지·냉각 경쟁 | 이 모듈의 기능 아님 | energy MC와 전계 전달 |
| F(M)·온도/두께/광세기/시간 | 두께·G 변경, 회수시간 | F(M), 재료 온도식, screening, 측정 응답 |

## 다른 신규 코어와의 결합

공통 전계 표현은 `{edges_m:x_m,field_V_m_cell,generation_m3_s_cell,electronSpeed_m_s_cell,holeSpeed_m_s_cell,coordinateConvention}`을 권한다. 셀 G의 확률질량은 G_i dx_i다. n/p를 생성확률로 쓰지 않는다.

- Nonlocal의 electron+x 좌표로 전달하는 가속 전계는 여기의 **−E**다. Energy MC에는 원래 **부호 있는 E**를 전달한다. 부호·좌표를 API에 기록한다.
- Bulk α/β를 enabled 계수로 자동 해석하지 않는다. μE 속도를 에너지 MC의 ballistic·산란 속도로 대체하지 않는다.
- 셀 전계를 점열 선형 API로 투영하면 유전율 경계의 E 점프가 평활화된다. 공통 셀 API를 추가하거나, 투영을 명시하고 전압 적분 오차·mesh 수렴을 확인한다. 오차를 감추려고 전계를 강제 재정규화하지 않는다.
- 비균일 μE를 전역 평균해 일정 속도 MC에 넣지 않는다. `dt=∫dx/v(x)`를 별도 계약으로 구현하거나 일정 속도 조건에 한정한다.
- Device→energy/nonlocal의 일방향 전달은 low-photocurrent frozen-field 결합이다. MC 전하를 Poisson으로 되돌리는 자기일관 갱신과 다르다.

## 수치 검증

`node --test fresh_sim/tests/device-new.test.mjs`: 14개 통과. 비균일 mesh의 균일전하 해석해, 층별 ε의 D 보존, 임의 G·양단 주입의 II-off, 독립 국소 증배식, α=β 극한, breakdown, 순수 정공 exp(50), μ와 시간/밀도, II-off/on 동일 배경, source=0, 필수 입력·전계 부호, 회수 적분·tail, 셀 분할 불변, wrapper 입력 보존을 검사했다.

이는 수치·수학 검증이며 PbS 논문 곡선 재현 판정이 아니다.
