# 자기일관 전하·전계·수송 및 트랩 계약

구현은 `core/dd.mjs`, 개발 검산은 `tests/dd-new.test.mjs`다. 기존 프로그램·기존 물성 기본값·FPA_SWIR 엑셀을 재사용하지 않았다. ZIP이나 배포 묶음은 만들지 않았다.

## 출처와 새 수학적 확장

- 검증용 PbS 논문의 Supplementary Note 1, 보충 PDF p.9/인쇄 p.8은 carrier continuity와 Poisson의 결합, drift–diffusion, Fermi–Dirac, 수정 Onsager 재결합, Poole–Frenkel 이동도, 비국소 처리 및 터널링을 명시한다. 이 페이지는 이전 `validation/rendered/supplement-p09.png`로 시각 대조했다.
- 로직 참고용 GaN Part II의 PDF pp.3–4는 전기장 계산과 도펀트 이온화를 설명하지만, 낮은 광전류에서 광생성 전하의 screening을 생략한다. 이번 이동전하·트랩 전하 피드백은 그 고정장 가정보다 확장된 기능이다.
- 사용자가 추가 구현을 요청한 뒤 **단일 밴드 재료의 비축퇴 drift–diffusion/Einstein closure, Scharfetter–Gummel(SG) 지수적합 이산화, 단일 포획·방출 트랩, 명시적 bimolecular/Auger, Robin 접점, backward Euler(BE)**를 선택했다. 아래 식은 명시한 closure의 수학적 구현이며, 허용 논문에 동일 코드나 완전한 파라미터가 실려 있다는 뜻이 아니다.

현재 구현은 Fermi–Dirac·Onsager·Poole–Frenkel·양자 터널링·열방정식·헤테로 밴드 경계를 재현하지 않는다. μ·계수의 온도/전계 의존성은 명시한 표/법칙에 한해 현재 전계에서 평가하며 새로운 물성 함수를 생성하지 않는다. 실제 CQD/ZnO 이종접합을 단일 밴드 재료로 처리해 논문 재현 성공이라 표시해서는 안 된다.

**공개 물리 예제 상태: `paper_example_unavailable`.** 현재 확인한 허용 자료에는 이 DD closure의 모든 물성·트랩·접점·생성률·오차를 독립적으로 고정할 완전한 입력이 없다. 개발 테스트의 합성 값은 수학 검산용이며 사용자 예제로 제공하지 않는다. 누락값을 1 또는 타 재료 상수로 채우지 않는다.

## 필수 입력

```text
{
 model: "dd",
 closure: "nondegenerate_uniform_band_sg",
 x: N개 증가하는 절점 [m],
 epsilonRelative: N−1개 상대유전율 (>0),
 fixedCharge: N개 고정 전하밀도 [C/m³],
 mobilityElectron, mobilityHole: N−1개 [m²/(V·s)] (>0),
 temperatureK: 균일 온도 [K] (>0),
 intrinsicDensity: N개 [m⁻³] (>=0, 모두 같은 값),
 generation: N개 일차 자유 전자·정공 쌍 생성률 [m⁻³s⁻¹] (>=0),
 contacts: {
  left:  {potential [V], nEq [m⁻³], pEq [m⁻³], sElectron [m/s], sHole [m/s]},
  right: {potential [V], nEq [m⁻³], pEq [m⁻³], sElectron [m/s], sHole [m/s]}
 },
 traps: null 또는 아래의 완전한 트랩 객체,
 recombination: null 또는 {bimolecular, augerElectron, augerHole},
 impactIonization: true 또는 false,
 alpha, beta: N−1개 국소 이온화 계수 [m⁻¹] (>=0),
 solver: {maxIterations, tolerance, damping}
}
```

좌표 절점은 3–501개, solver 반복수는 1–20000이다. tolerance는 0보다 크고 1보다 작으며 damping은 0보다 크고 1 이하다. 모두 명시한다. 수치 제한과 damping은 재료 물성이 아니다. 양·음·반전·영 전계 모두 SG로 처리하며 전계에 절댓값을 취해 수송 방향을 숨기지 않는다.

고정 밴드 가장자리와 균일 온도를 쓰므로 intrinsicDensity가 공간마다 다르면 오류다. 헤테로 재료의 다른 ni를 입력하는 것만으로 밴드 경계를 구현한 것으로 취급하지 않는다. ε·μ의 공간 변화는 입력할 수 있으나 전자친화도·밴드 오프셋 변화는 아니다.

### 현재 전계·온도에 따른 물성 선택

이동도는 위의 `mobilityElectron/mobilityHole` 배열 쌍 또는 `mobilityTables:{electron,hole}` 중 정확히 한 방식을 지정한다. 둘을 함께 주거나 모두 생략하면 오류다. 표의 quantity는 `mobility`, 단위는 `m2/(V*s)`다. 보간된 이동도는 엄격히 양수여야 한다.

이온화 계수는 `alpha/beta` 배열 쌍, `ionizationLaws:{electron,hole}`, `ionizationTables:{electron,hole}` 중 정확히 하나다. 법칙의 양 캐리어 객체는 각각 `{A,Ecrit,exponent}`를 모두 명시하며 다음 일반화식을 사용한다.

```text
alpha(|E|) = Ae exp[-(Ee/|E|)^me]
beta (|E|) = Ah exp[-(Eh/|E|)^mh]
```

이는 로직 참고용 Part I Eq.(13)의 함수 형태다. me/mh를 1로 보충하거나 유효질량으로 해석하지 않는다. A는 m⁻¹, Ecrit는 V/m, exponent는 양의 무차원이다. GaN 표의 물성값을 자동 입력하지 않는다. 이온화 표의 quantity는 `ionizationCoefficient`, 단위는 `1/m`다.

모든 DD 물성 표의 허용 축은 `temperatureK` [K]와 `fieldMagnitudeV_m` [V/m]뿐이다. 축은 하나 또는 두 개이며 고유 이름·증가 좌표·완전한 tensor 값은 `evaluateConditionTable` 계약을 따른다. 온도 축은 양수, 전계 크기 축은 0 이상이다. 단위 변환·범위 밖 외삽·경계 clamp는 없다.

매 SG 조립과 최종 잔차 평가에서 **그때의 자기일관 절점 전위가 만드는 edge |E|**로 μ/α/β를 다시 구한다. SG 자체는 부호 있는 전위를 유지하므로 전계 방향을 지우지 않는다. 법칙/표의 공급 α/β와 II 스위치 이후의 유효 α/β를 별도 출력한다. II-off에서도 선언한 물성은 현재 E에서 평가하므로, 표의 범위는 off 계산 조건도 포함해야 한다.

초기 수치 상태가 표 범위 밖이면 명시적 입력 오류다. 반복 중 범위를 벗어나거나 보간 μ=0이 되면 마지막 유효 상태를 보존하고 `not_converged`, `diagnostics.termination='numerical_failure'`와 원인을 반환한다. 범위를 맞추려고 전위·전계·물성을 잘라내지 않는다. 양의 전계에서 법칙 지수의 부동소수점 underflow로 계수가 0이 되면 해당 edge와 개수를 진단에 표시한다.

트랩 객체는 다음을 전부 명시한다. Nt는 절점별, 나머지 계수와 종류는 이 단일 트랩에 공통이다.

```text
{
 density: N개 Nt [m⁻³] (>=0),
 captureElectron, captureHole: cn, cp [m³/s] (>=0),
 emissionElectron, emissionHole: en, ep [s⁻¹] (>=0),
 type: "acceptor" 또는 "donor"
}
```

모든 포획·방출 계수가 0이면 점유율이 정해지지 않아 거부한다. 열평형을 가정할 때의 en/ep와 ni·트랩 에너지 관계는 접점/조건 helper에서 별도로 구성한다. DD는 명시된 비평형 방출률도 계산할 수 있으므로 임의 열평형 값을 덮어쓰지 않는다.

B [m³/s], Cn/Cp [m⁶/s]는 `recombination` 객체에 전부 명시하거나 객체 전체를 null로 둔다. traps/recombination 키를 생략하면 오류다. II-off는 명시적 스위치에 한해 유효 α/β를 0으로 두며 원래 공급 배열은 입력에 보존한다.

## 연속식·Poisson·SG

전자/정공 입자유속 Γn/Γp는 모두 **+x 방향을 양수**로 정의한다.

```text
rho = rho_fixed + q(p−n) + rho_trap
−d(epsilon dphi/dx)/dx = rho, E = −dphi/dx
Vt = kB T/q, Dn = mu_n Vt, Dp = mu_p Vt
B(z) = z/expm1(z), z = (phi_(i+1)−phi_i)/Vt
Gamma_n = Dn/dx [n_i B(−z) − n_(i+1) B(z)]
Gamma_p = Dp/dx [p_i B(z) − p_(i+1) B(−z)]
J = q(Gamma_p−Gamma_n)
G_II,edge = alpha |Gamma_n| + beta |Gamma_p|
dn/dt + dGamma_n/dx = G + G_II − Rbulk − Rn,trap
dp/dt + dGamma_p/dx = G + G_II − Rbulk − Rp,trap
```

SG는 한 edge에서 일정 전계/μ를 가정해 drift와 diffusion을 함께 지수 적합한 식이다. B(0)=1의 가제 특이점은 급수로, 큰 인수는 overflow를 피하는 동치식으로 평가한다. 밀도나 전위를 임의 절단하지 않는다.

절점 control volume은 양 끝에서 반 셀, 내부에서 인접 두 셀 폭의 절반 합이다. 고정/이동/트랩 전하가 모두 Poisson에 들어간다. G/R/storage도 경계 반 셀을 포함한다. edge II source는 해당 반 셀 폭으로 가중해 절점으로 옮겨 총 생성량을 보존한다. II는 공급된 **국소** 계수와 실제 SG 전류를 사용하며, 비국소 이력이나 에너지 MC를 자동 대신하지 않는다.

## 트랩·bulk 반응

```text
df/dt = cn n(1−f) + ep(1−f) − en f − cp p f
Rn,trap = Nt [cn n(1−f) − en f]
Rp,trap = Nt [cp p f − ep(1−f)]
rho_trap = −q Nt f              (acceptor)
rho_trap = +q Nt (1−f)          (donor)
Rbulk = (B + Cn n + Cp p)(np−ni²)
```

정상상태에서는 `f=(cn n+ep)/(cn n+cp p+en+ep)`이며 Rn=Rp다. 이것이 단일 포획·방출 준위의 SRH형 정상 반응이다. np<ni² 또는 비평형 방출률에서는 순생성이 가능하므로 반응을 0 이상으로 강제 자르지 않는다.

## finite Robin 접점

각 캐리어의 바깥 방향 입자유속은 `s(density−density_eq)`다. 따라서 +x 입자유속은:

```text
left:  Gamma = s(density_eq−density_left)
right: Gamma = s(density_right−density_eq)
```

양 캐리어에 같은 방향 규약을 사용하며 관습적 전류에서 전자에만 −q를 곱한다. s=0은 반사 접점이다. 양단 반사·반응 없음·정상 source≠0처럼 해가 없거나 유일하지 않은 경우 성공값을 꾸미지 않는다. 접점 장벽·Richardson 상수·Schottky 보정은 별도 helper가 명시적 입력으로 계산하며 이 코어가 생성하지 않는다.

## Gummel 반복과 실제 잔차

현재 n/p/f의 전하로 Poisson을 풀고, 갱신 전위의 SG 계수로 전자와 정공의 양의 M-matrix를 차례로 푼다. 트랩 점유율도 현재 n/p로 갱신한다. 사용자가 정한 convex damping을 전위·밀도 갱신에 적용한다. 물리 변수 clipping은 없다.

매 반복에서 **실제 비선형 Poisson·전자 연속식·정공 연속식 잔차**를 다시 평가한다. 상대 잔차의 분모는 상쇄 전 SG 항·접점·반응·storage 항의 크기 합이며 무차원 1이나 임의 밀도 바닥을 넣지 않는다. 절대 잔차와 전역 전류/전하 수지도 별도로 반환하므로 source에 비해 상대오차가 충분한지는 확인할 수 있다.

`status`는 `converged` 또는 `not_converged`, 실패 사유는 `diagnostics.termination`의 iteration_limit/numerical_failure다. 행렬 특이성·음의 밀도·수치범위 초과·반복 한도는 숨기지 않는다. 초기 추정이 이미 실제 잔차를 만족하면 반복수 0도 가능하다. history는 실제 계산한 잔차다.

## BE 시간 단계 hook

```text
solveDd(input, {previousState, dt})
previousState = {n:[N], p:[N], potential:[N], trapOccupancy:[N] 또는 null}
```

두 옵션은 함께 명시하며 dt>0이다. 전자·정공 연속식에 `(density−previousDensity)/dt`를 포함한다. 트랩도 즉시 정상 점유로 바꾸지 않고:

```text
f_new = (f_previous/dt + cn n_new + ep)
        / (1/dt + cn n_new + cp p_new + en + ep)
```

를 자기일관 반복 안에서 사용한다. 입자 포획량과 트랩 전하 변화가 함께 포함돼 국소·전체 전하 보존이 성립한다. root의 시간 적응·외부 회로는 이 단계의 수렴 실패를 받아 dt를 조절해야 한다.

BE hook은 단계 사이에 geometry, ε, fixedCharge, trap Nt/type이 동일하다고 가정한다. 입력은 generation·접점 전압 및 일관된 rate 변경을 지원한다. 구조/고정전하/유전율 자체를 바꿀 때 필요한 추가 저장전하·이전 물성 상태는 이 bare state 계약에 없으므로 자동 처리했다고 주장하지 않는다.

수치 초기상태를 명시할 때는 `input.initialState`에 같은 state 구조를 준다. 미지정 시 접점 reservoir의 log 보간(0이 있으면 선형 보간)과 선형 전위를 초기 추정으로만 사용한다. 재료 물성·장벽·관측값을 만드는 기본값이 아니다. 입력과 이전 상태는 변경하지 않는다.

## 경계 변위전류와 출력 계약

```text
Dedge = epsilon Eedge
Dleft_boundary = Dedge_first − rho_first CV_first
Dright_boundary = Dedge_last + rho_last CV_last
Jtotal_boundary = Jconduction_boundary + (Dnew_boundary−Dold_boundary)/dt
```

단순한 마지막 edge의 D를 쓰면 접점 반 셀 저장전하를 빠뜨린다. 위 복원은 `Dright−Dleft=Σrho CV`를 유지한다. 따라서 `Jright−Jleft+dQ/dt`와 양단 total current 차이를 검사할 수 있다. 전류의 +x 규약을 유지하며, 오른쪽에서 소자 안으로 들어가는 회로 전류는 root에서 `I_into_right=−area*Jtotal_right`로 변환한다.

`runDd(input)`는 정상 `solveDd` wrapper다. 결과는 model/input/status/converged/probe/profile/trace/assumptions/diagnostics와 다음을 포함한다.

- state: n, p, potential, trapOccupancy. 다음 시간 단계에 그대로 전달 가능.
- profile: 절점 x, potential, n/p, rho, 점유율, 일차/II 생성, bulk 반응, 양 캐리어 trap sink, storage.
- fieldProfile: edge 중앙 x, 부호 있는 field, fieldMagnitude_V_m, displacement, +x 전자/정공 입자유속, 관습적 전류밀도, edge II 생성. 현재 전계에서의 mobilityElectron_m2_Vs/mobilityHole_m2_Vs, 유효 alpha_per_m/beta_per_m, 공급 suppliedAlpha_per_m/suppliedBeta_per_m 및 underflow도 제공한다.
- boundaryParticleFlux_m2_s.left/right: electron/hole 입자유속과 `currentDensity` [A/m²].
- boundaryCurrents_A_m2.left/right: conduction, displacement, total. 정상상태 displacement는 0.
- controlVolumeWidths_m, rhoNode_C_m3, edgeDisplacement_C_m2, boundaryDisplacement_C_m2, boundaryField_V_m.
- probe.currentDensity/currentDensity_A_m2: 오른쪽 관습적 **conduction** 전류밀도. 좌/우 값, 생성·II·bulk/trap 적분, chargeIntegral, maxField, 실제 잔차·반복수도 제공한다.

총전류나 광생성 적분의 비를 자동 avalanche M이라고 부르지 않는다. dark/contact 주입을 분리한 측정 비율 정의는 별도 dark/light 계산과 calibration 계약이 필요하다.

trace에는 첫 edge의 실제 물성 입력/표 보간 corner 가중합/일반화 계수식 대입을 함께 반환한다. 첫 edge 예시임을 라벨에 명시하고 나머지 edge의 값은 fieldProfile에서 보존한다.

## 검증과 남은 한계

`node --test fresh_sim/tests/dd-new.test.mjs`: 17개 통과. Bernoulli 평형 항등식, 열평형 0전류, 비균일 mesh에서 독립 포물선 diffusion/finite Robin 해, Boltzmann SG 평형, 이동전하 screening/Gauss, donor/acceptor 점유·전하, bulk 반응의 상세평형·순생성, BE 광주입 정확해, capture-only 트랩의 기억·독립 scalar 해·전하 보존, 경계 반 셀 변위전류, II 스위치, 양/음 전압, 미수렴·누락 입력을 검사했다. 추가 네 검사는 최종 자기일관 전계에서의 T/|E| 이동도, 독립 me/mh 법칙, 이온화 표·배타 입력·축 단위, 초기/반복 중 표 범위 이탈과 마지막 유효 상태 보존을 다룬다. 합성 자료는 모두 개발 검산용이다.

강한 장벽·고농도·매우 stiff 트랩·breakdown 부근에서 단일 damping Gummel이 수렴한다는 보장은 없다. 실패를 정상 값으로 바꾸지 않는다. 물성·공간·시간 수렴, 실제 장치·계측 조건과 독립 재현은 별도 평가해야 한다.
