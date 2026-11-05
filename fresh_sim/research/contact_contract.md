# 유한 접점·조건별 물성·trap thermal helper 계약

2026-11-03. 구현: `core/contacts.mjs`, `core/conditions.mjs`. 기존 프로그램이나 새 논문 피팅 결과를 재사용하지 않았다. 실제 PbS 상수, DOS, Richardson prefactor, 표면속도를 기본값으로 채우지 않는다. 이 helper는 후속 DD 경계·SRH 입력을 명시적으로 준비하는 수학적 closure이며 원 논문의 전체 ATLAS contact/trap deck을 복제한 것이 아니다.

## 1. 허용 원문이 말하는 범위와 추가한 수학의 경계

- 검증 보충 PDF `avalanch effect, pbs qd, nature elec (2).pdf`, PDF p4 / 인쇄 p3: thermionic-emission-and-diffusion Arrhenius 해석, activation energy와 전압의 관계를 설명한다. 보고한 약 0.38 eV는 장치 전하 수송의 activation barrier이며 이를 전극 전자 Schottky barrier로 자동 대입하지 않는다.
- 같은 PDF p9–10 / 인쇄 pp8–9, Note1/Table1: Poisson·carrier continuity, Fermi–Dirac, geminate Onsager recombination, Poole–Frenkel mobility, band-to-band/trap-assisted tunnelling을 포함한 ATLAS 모델과 미제공 값의 ATLAS defaults를 명시한다. 금속 접점의 모든 DOS·장벽·열교환·trap rate가 공개됐다는 뜻이 아니다.
- 같은 PDF p11 / 인쇄 p10, Note2: DOS·Fermi level·band edge·온도와 depletion 논의를 포함한다. 이 섹션의 소자 도핑 식을 금속 contact 경계식으로 복사하지 않았다.
- 같은 PDF p35 / 인쇄 p34, Note6의 interface coefficient는 ZnO/CQD 등 접점 저항을 포함하는 유효 계수로 설명된다. 이를 SI surface velocity나 Richardson A*와 자동 등치하지 않는다.
- `로직참고용` GaN Part II, PDF pp3–4 / 인쇄 pp063719-2–3은 Poisson–Fermi·부분 도펀트 이온화에 의한 전계 계산을 설명한다. 아래 Boltzmann contact가 이 전체 통계 모델을 대체한 것으로 표시하지 않는다.

**원문에서 여기의 finite Robin/Boltzmann/Richardson/image-force/SRH helper를 한 묶음의 완전한 원문 입력 덱으로 확인한 것은 아니다.** 사용자가 요청한 DD를 위한 명시적 수학 확장으로 도입했다. full Fermi 통계·도펀트 이온화·quantum tunnelling·interface trap 접점은 미구현이며 후속 closure 없이 비슷한 이름으로 채우지 않는다.

원문 시각 대조 완료: contact_source_rendered/supplement-p04.png, p09, p10, p11, p35를 확인했다. Note6의 a_e는 원문에서 명확히 unitless라고 설명하므로 surface velocity로 변환하지 않았다. Note2 인쇄 Eq.(1)은 양의 (EF−Ev)/kT 지수를 보여주지만 금속 contact의 Boltzmann reservoir 식으로 채택하지 않았다. 따라서 아래 helper를 그 식의 직접 재현이라고 표시하지 않는다.

## 2. buildContact 입력

```text
buildContact({
  temperatureK >0,
  Nc_m3 >0, Nv_m3 >0,
  bandgapEv >0,
  electronBarrierEv >=0, holeBarrierEv >=0,
  reservoirMode?: 'equilibrium' | 'independent',
  gapToleranceEv?: 비음수 수치 허용차,
  exchange: {
    mode:'surface_velocity', electron_m_s >=0, hole_m_s >=0
  } 또는 {
    mode:'richardson', electron_A_m2_K2 >=0, hole_A_m2_K2 >=0
  },
  imageLowering?: {
    permittivity_F_m >0,
    fieldMagnitude_V_m >=0,
    carrier:'electron'|'hole'|'both'
  }
})
```

T·Nc·Nv·Eg·전자/정공 장벽·교환 입력은 모두 필수다. 하나의 contact helper는 scalar 온도를 받는다. node별 온도 모델에서 어느 contact/node 온도를 사용할지는 adapter가 명시적으로 선택·기록한다. T=300 K, DOS=1, 유효질량=1 같은 누락값 대체는 없다. 온도에 따른 Nc/Nv 법칙도 자동 생성하지 않는다.

장벽의 **원래 band-edge 정의**:

\[
\phi_n=E_c-E_{F,metal},\qquad \phi_p=E_{F,metal}-E_v.
\]

한 contact의 전자·정공이 같은 metal reservoir Fermi level을 공유하는 기본 `equilibrium` closure에서는 φn+φp=Eg를 검사한다. 생략 시 mode는 이 함수가 정의하는 equilibrium 모델이며 물성을 채우는 기본값이 아니다. 기본 gap tolerance는 max(1e-10,1e-8×Eg) eV의 수치 기준이다. supplied tolerance를 사용해도 실제 gap difference와 mass-action mismatch를 모두 노출한다.

두 독립 reservoir를 의도하면 `reservoirMode:'independent'`를 명시한다. 그 경우 합이 Eg와 달라도 계산하지만 공통 Fermi 평형으로 부르지 않고 mismatch를 보고한다. 두 contact 사이의 인가 바이어스·Dirichlet potential·내장전위를 이 함수가 work function에서 자동 유도하지 않는다.

음의 장벽·degenerate contact는 이 closure 범위 밖이므로 거부한다. 양의 장벽이라도 φ<3kBT이면 band-edge 근접 flag를 반환한다. 이 기준은 validity 경고용 진단이며 값을 바꾸는 Fermi–Dirac 보정이 아니다.

## 3. reservoir·질량작용과 finite Robin 경계

\[
n_{eq}=N_c\exp[-\phi_n/(k_BT)],\quad
p_{eq}=N_v\exp[-\phi_p/(k_BT)],
\]
\[
n_i=\sqrt{N_cN_v}\exp[-E_g/(2k_BT)].
\]

여기서 에너지는 eV, kB=1.380649×10⁻²³/q eV/K이며 q=1.602176634×10⁻¹⁹ C다. 수치 범위를 위해 density는 log 공간에서 평가한다. density underflow는 diagnostics에 남기며 양의 임의 바닥값으로 교체하지 않는다.

진단:

\[
\log{n_{eq}p_{eq}\over n_i^2}=-(\phi_n+\phi_p-E_g)/(k_BT).
\]

`diagnostics`에는 barrierSum,gapDifference,tolerance,common-Fermi 일치 여부, log ratio·상대 mismatch, nEq×pEq와 ni²[m⁻⁶], nondegeneracy와 underflow flag가 포함된다. 단순히 두 항의 floating-point product가 0이 되었다는 이유로 상세평형을 통과시키지 않고 log ratio도 남긴다.

유한 surface exchange는 outward particle flux 기준이다.

\[
\Gamma_{n,out}=s_n(n-n_{eq}),\quad
\Gamma_{p,out}=s_p(p-p_{eq}).
\]

농도가 reservoir와 같으면 순 flux 0이다. s=0은 reflecting 경계의 명시적 선택이다. conventional outward current는 전자 −qΓn,out, 정공 +qΓp,out다.

`evaluateContact(contact,{n_m3,p_m3})`가 이 flux와 conventional current를 별도로 반환한다. +x particle flux를 쓰는 DD의 mapping은:

- 왼쪽: Fn=s_n(nEq−n0), Fp=s_p(pEq−p0).
- 오른쪽: Fn=s_n(nLast−nEq), Fp=s_p(pLast−pEq).
- +x total conventional current: J=q(Fp−Fn).

DD adapter는 helper의 `nEq_m3,pEq_m3,sN_m_s,sP_m_s`를 자기 `nEq,pEq,sElectron,sHole` 입력으로 명시적으로 변환한다. 외향 flux와 +x flux를 혼동하지 않는다.

## 4. Richardson 입력과 선택적 image-force lowering

표면속도를 직접 주면 그 값 그대로 쓴다. `richardson` mode에서는 **사용자가 각 carrier의 A*** [A m⁻² K⁻²]를 제공해야 한다.

\[
\Gamma_{eq,n}=A_n^*T^2e^{-\phi_n/(k_BT)}/q,
\quad s_n={A_n^*T^2\over qN_c}.
\]

정공도 Nv,φp,Ap*로 동일한 형식이다. 유효질량으로 A*를 자동 추정하지 않는다. Γeq와 Robin의 s×neq가 일치하도록 같은 입력에서 연결한다.

image lowering은 사용자가 ε[F/m], 장벽을 낮추는 방향의 field magnitude[V/m], 적용 carrier를 명시했을 때만 Richardson 열교환에 적용한다. field를 자동 abs하거나 방향을 추정하지 않는다. planar classical image potential의 수학 유도:

\[
U(x)=q\phi-qEx-{q^2\over16\pi\epsilon x},\quad
x_m=\sqrt{q\over16\pi\epsilon E},
\]
\[
\Delta U=qEx_m+{q^2\over16\pi\epsilon x_m}
=\sqrt{q^3E\over4\pi\epsilon},
\quad\Delta\phi[\mathrm{eV}]=\sqrt{qE\over4\pi\epsilon}.
\]

여기서 Δφ는 barrier **maximum**의 변화다. 이를 reservoir Ec/Ev 자체가 바뀐 것으로 처리하면 nEq pEq=ni²가 깨질 수 있다. 이 helper는 원래 reservoir density를 유지하고 s에 exp(Δφ/kBT)를 곱해 thermal barrier φ−Δφ를 사용한다. 양방향 Robin exchange가 같은 배율로 바뀌므로 순 상세평형을 보존한다. 이것은 별도로 선언한 reversible thermal exchange closure다.

이미 공급된 surface velocity에 추가 image 보정을 몰래 곱하지 않으므로 surface_velocity+imageLowering은 거부한다. Δφ가 원래 barrier보다 크면 0으로 clamp하지 않고 barrier-free/negative-barrier closure 미지원으로 거부한다. 이론의 연속매질·평탄 금속 근사가 실제 QD 접점에 검증됐다고 주장하지 않는다.

## 5. 조건별 실제 표 보간

`evaluateConditionTable(table,point)`:

```text
table = {
  quantity: 'mobility'|'ionizationCoefficient'|'permittivity'|'trapDensity',
  unit:     'm2/(V*s)'|'1/m'|'F/m'|'1/m3', // 해당 quantity와 정확히 대응
  source?: 사용자 출처 메타데이터,
  axes:[{name,unit,values:[명시 좌표 ...]}, ...],
  values: axes 순서대로 크기가 일치하는 nested tensor
}
point={각 axis name: 평가 좌표, ...}
```

1–3축, 축당 1–2001개 좌표, 전체 1,000,000점 이하. 좌표는 엄격 증가·유한값이고 K 단위 축은 양수다. 물성은 비음수이며 ε는 양수다. 각 축 단위와 전체 물성 단위를 명시한다. field 축이 signed physical E인지 magnitude인지도 caller가 이름·데이터로 정한다. helper가 abs 변환하지 않는다.

완전한 tensor 안에서 multilinear interpolation만 수행한다. corners·가중치·원값·domain과 계산식 trace를 반환한다. 범위 밖 외삽·끝값 clamp·누락 cell의 자동 보완·경험적 μ(T,E) 함수는 없다. 단일 sample 축은 정확히 그 좌표에서만 평가할 수 있다. 흡수 스펙트럼은 별도 optics 계약을 사용하며 이 helper에 중복 구현하지 않았다.

μ(T,E), α(T/E), ε(T), Nt(T)의 **실제 표를 공급할 수 있는 능력**이며 그 물성을 논문 없이 예측하는 기능이 아니다. 조건 변경 시 table domain을 벗어나면 계산이 명시적으로 실패해야 한다.

## 6. trap thermal detailed-balance helper

```text
trapThermalParameters({
  temperatureK >0,
  ni_m3 >0,
  trapEnergyFromIntrinsicEv: 유한 signed Et−Ei,
  captureElectron_m3_s >=0,
  captureHole_m3_s >=0
})
```

표준 단일 trap·비축퇴 SRH의 **동일 통계 가중치 closure**를 명시적으로 선택한 수학 확장이다. 허용 원문의 전체 trap-assisted tunnelling 모델이나 도펀트 Fermi 점유를 복제하지 않는다.

\[
n_1=n_i e^{(E_t-E_i)/(k_BT)},\quad
p_1=n_i e^{-(E_t-E_i)/(k_BT)},
\]
\[
e_n=c_n n_1,\quad e_p=c_p p_1,\quad n_1p_1=n_i^2.
\]

ni, capture coefficients와 Et−Ei를 모두 명시해야 한다. Et−Ev 또는 Ec−Et를 Et−Ei와 같은 값으로 취급하지 않는다. DOS 비대칭에서는 Ei가 항상 midgap인 것도 아니다. 필요한 변환은 재료 모델에서 명시적으로 수행한다.

출력: `n1_m3,p1_m3,en_s,ep_s,thermalEnergyEv`, 원 입력·수식 trace·가정, 상세평형 log ratio와 mismatch, underflow·kineticsDisabled. 두 capture가 0이면 emission도 0이고 disabled 상태다. degeneracy factor·capture cross-section·thermal velocity·도펀트 통계·field/tunnelling-enhanced emission은 계산하지 않는다.

## 7. 직접 확인한 구현 검사

`node --test fresh_sim/tests/contacts-conditions.test.mjs`: 8개 통과. 모두 명시한 synthetic 수치이며 PbS 기본값이나 논문 피팅값이 아니다.

1. Boltzmann density와 공통 Fermi mass action, 필수 입력 누락 거부.
2. Robin equilibrium·outward/conventional 부호·reflecting 한계.
3. 독립 Richardson thermal flux와 s=flux/density 일치, prefactor 누락 거부.
4. image potential 최대점에서 독립 유도한 Δφ, reservoir mass action 유지, surface_velocity 중복 보정·음의 유효 barrier 거부.
5. 불일치 장벽의 independent mode와 nondegeneracy flag.
6. 제조한 bilinear 물성표의 정확 보간·단위·가중치 합.
7. 외삽·누락 tensor·물성 단위 바꾸기·0 permittivity·single-node 축 범위 거부.
8. trap 에너지 부호·n1p1=ni²·열방출, SRH 평형의 electron/hole capture–emission 각각 상쇄, capture OFF·누락 ni·지수 범위 초과 처리.

위 통과는 수학적 closure와 구현 일관성 검사다. 실제 PbS 금속 접점이나 논문 곡선의 재현 판정과 구분한다. 기존 검증 실패 fixture·피팅 결과·배포 ZIP은 변경하지 않았다.

