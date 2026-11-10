# FPA-S / PbS QD : P3HT : N2200 — 필요한 자료와 재귀 모델 적용 판정

작성: 2026-11-10. 실험 담당자와 계산 담당자가 함께 읽는 자료 요청서다. **현재 혼합막의 어발란체를 검증한 문서가 아니다.** 사용자가 이번에 허용한 임의값은 아래 교육용 시나리오에만 사용했다. 앱의 물성 기본값·논문 Figure 목록은 변경하지 않았다.

## 1. 의뢰자에게 먼저 답할 내용

**재귀식이라는 계산 틀은 조건부로 적용할 수 있다. 그러나 현재 자료와 앱만으로 이 혼합막의 충격이온화 gain을 타당하게 예측한다고 말할 수는 없다.** 재귀식은 한 전하가 이동하면서 남긴 신호와 그 전하에서 태어난 자손의 미래 신호를 더하는 수학이다. 실제로 자손이 얼마나 생기는지, 중간에 잃는 전하는 얼마인지, 에너지가 유지되는지는 별도의 물리 법칙과 측정이 결정한다.

현재 판정은 세 가지다.

| 질문 | 답 |
|---|---|
| 재귀 기대값·확률합 등 수치 알고리즘이 작동하는가? | 검산된 범위에서 작동한다. 자동 테스트와 같은 커널의 직접해 비교가 근거다. 모든 재료·격자에서의 보증은 아니다. |
| 현재 GaAs full-band로 원문 논문을 재현했는가? | 아니다. 저에너지 Γ 격자 검증 실패, 원문 Hamiltonian·산란 모델 차이, 수렴 미달이 남았다. [현재 검증 판정](../COMPLETION_RESULTS.md). |
| FPA-S/PbS:P3HT:N2200에 적용하는 물리 모델이 검증됐는가? | 아니다. 고전계 수송·첫 II/손실 커널과 전계·일차 광생성/수집 기준을 제약해야 한다. GaAs 수치 검산이 성공해도 이 혼합막의 인증이 되지 않는다. |

**우선 권장:** 실측 전계·광생성 및 유효 첫 사건 법칙을 쓰는 1D 재귀 모델부터 제약한다. QD·고분자 사이의 hopping(국소 상태 사이 전하 이동)이 중요하면 site 기반 kinetic MC(전이율로 사건을 뽑는 계산)를 후보로 검토한다. 막 전체를 하나의 결정 밴드로 다루는 FBMC를 바로 적용하는 것보다 전제 확인이 먼저다. 이는 새 hopping 엔진이 이미 구현됐다는 뜻이 아니다. QD 수송에 대한 근거는 [R2], [R3]이며 해당 문헌의 수치를 이 혼합막에 이식하지 않는다.

## 2. “처음 네이처 논문”의 정체와 원본

**Kim et al., Ultrahigh-gain colloidal quantum dot infrared avalanche photodetectors**, Nature Nanotechnology 20, 237–245 (2025), 온라인 공개 2024-12-18, [DOI 10.1038/s41565-024-01831-x](https://doi.org/10.1038/s41565-024-01831-x) [R1]. Nature Electronics 논문이 아니다. 원본은 이미 있다.

- [본문 PDF](<../../../검증용 논문과 데이터/어발란치 (2).pdf>) · [보충자료 PDF](<../../../검증용 논문과 데이터/avalanch effect, pbs qd, nature elec (2).pdf>)
- 저장소 루트 기준 본문: `검증용 논문과 데이터/어발란치 (2).pdf` (11페이지)
- 보충자료: `검증용 논문과 데이터/avalanch effect, pbs qd, nature elec (2).pdf` (50페이지)
- 같은 폴더의 4개 XLSX는 Source Data다. 데이터 파일을 다시 그리는 것과 물리 모델의 전방 재현은 구분한다.

본문 p.2, 인쇄 p.238의 구조는 ITO 75 nm / ZnO 30 nm / PbS CQD 585 nm / Au 50 nm이며 짧은 thiol 리간드를 비교한다. **FPA-S/P3HT/N2200 혼합막과 같은 구조가 아니다.** 540 nm 전후의 기작 구분도 이 논문의 소자·조건에서 얻은 결과이지 다른 혼합막의 보편적인 임계 두께가 아니다. 940 nm 결과를 1550–1600 nm 소자로 그대로 옮길 수 없다.

원문 본문 Methods(PDF p.10)는 Pb vacancy/interstitial의 **Frenkel defect pair(격자 원자가 빠진 자리와 다른 위치의 원자로 구성되는 결함쌍)** 경로도 설명한다. 이것은 **exciton(광여기로 생긴 전자–정공의 결합 상태)**과 다른 개념이다. 결함 반응 장벽을 일반 전자 충격이온화 문턱으로 자동 사용하지 않는다. 의뢰자의 “엑시톤 분리 → 전하 이동 → II”와 원문의 결함 경로가 같은지부터 확인해야 한다.

### 논문의 어떤 상수가 있고, 무엇이 부족한가?

| 경로 | 원문에 있는 것 | 원문 재현을 위해 추가로 필요한 것 |
|---|---|---|
| ATLAS DD/Poisson·터널링·II | SI PDF pp.9–10 Note1/Table1: CQD Eg=1.29 eV, 전자친화도 4.16 eV, 이동도 표, 전자/정공 II 관련 수치 6.23×10⁶ / 2.71×10⁵ cm⁻¹ | 전체 ATLAS deck·버전·사용 기본값, Selberherr 전계 법칙의 의미/계수/온도 설정, 재결합·터널링·접촉·DOS·유전율·광학 조건. 표의 두 II 숫자를 전계 독립 hazard 또는 enabled 계수라고 확정할 수 없음 |
| COMSOL 전달 확률 | SI pp.31–32 Fig16: 우물 폭 2.1 nm, 실측 dot-to-dot 거리, DFT 장벽, 2.5–7 eV 균일 에너지 평균 가정 | 실제 퍼텐셜 프로파일, 영역별 유효질량·경계/입사 규약·계산 파일. 혼합막용 장벽과 경로는 새로 필요 |
| Note6 순차 증배·도약 경험식 | SI pp.33–36: d, n, VBR, Eth, ai, an, ae, m, M, 평균 전달확률 | 식의 단위·정규화·바이어스 의존성 및 실제 사용 코드. 표를 문자 그대로 넣으면 일부 보고값이 맞지 않음 |
| 현재 1번 재귀 입력 | 위 논문은 현재 GaN Part II형 재귀 입력 세트를 제공하지 않음 | 혼합막의 전자·정공 enabled A, Ecrit, m, 문턱 또는 직접 첫 II 커널. 위 α/β 표만으로 이를 결정할 수 없음 |

Table1 이동도는 **원문 단위 표기 그대로 검토할 값**이며 상식적인 크기에 맞춰 단위를 몰래 고치지 않는다. 원문에 “미기재 값은 ATLAS 기본값”이라고 되어 있어 공개 PDF만으로 동일 계산 조건이 완결되지 않는다. 기존 상세 감사는 [독립 재평가](../../../fresh_sim/research/validation_reassessment/검증용논문_물리모델_독립재평가.md)에 있다.

이번에 원문 SI pp.33,35,36을 다시 확인하고 [숫자 대입을 재실행](scenario_results.json)했다. `ai exp(-Eth) VBR/[1-(1/VBR)^m]`을 인쇄된 숫자로 계산하면 Ethane/Propane/Pentane의 M은 1.06659 / 2.21333 / 2.71185이고 Table3은 1.364 / 2.366 / 3.629다. `exp(-Eth[eV])`의 숨은 에너지 기준과 VBR의 단위/정규화도 불명확하다. Table M과 p̄를 인쇄된 전류식에 넣으면 log10(j/[mA cm⁻²])≈−58.91 / −41.81 / −41.49다. 이는 식 해석·정규화를 저자에게 확인해야 한다는 뜻이며, 논문 전체가 틀렸다는 판정은 아니다. 임의로 VBR를 V로 치환하거나 kT를 추가하지 않았다.

## 3. 재귀식이 성립하려면

상태 s는 최소한 전자/정공 종류와 위치이며 필요하면 에너지, 이동 방향, QD/고분자 도메인, 트랩 상태까지 포함한다.

`g(s) = R(s) + E[Σ자손 g(s_child) | s]`, 이산화하면 `g = R + Tg`.

- **R:** 다음 분기·손실·수집 전까지 한 입자가 만든 전극 신호. 단순 입자 수와 유도 전하 Q/q를 구별한다.
- **T:** 다음 사건에서 생기는 자손 상태의 기대 개수. 확률표처럼 행 합을 항상 1로 만들면 안 된다.
- **출발 분포:** 빛으로 자유전하가 생기는 깊이·종류·에너지 분포. 이를 평균해야 내부 생성 소자의 결과가 된다.
- **필수 전제:** 상태를 충분히 포함하면 미래가 그 상태로 결정되고, 전계·온도·배경 트랩 점유가 고정되어 각 분기의 평균을 선형 합산할 수 있어야 한다. 높은 전하밀도에서 공간전하 차폐, trap filling, bimolecular/Auger 손실이 분기 간에 의존하면 고정 T 재귀가 그대로 성립하지 않는다.
- 유한한 도달 가능 커널에서 스펙트럼 반경 ρ(T)<1은 평균 재귀가 수렴하는 충분조건이다. 수치 미수렴이나 상태/시간 한도는 실험 breakdown의 확정 판정이 아니다.
- 현재 1번 law 경로는 단방향 이동·hard dead space·완전 수집을 가정한다. 재결합·포획·역방향 hopping·이력 의존성이 크면 현 입력칸에 상수를 더 넣는 것만으로 해결되지 않는다. 현재 커널 엔진도 모든 loss/hopping 물리를 자동 제공하지 않는다.

따라서 **수학 틀은 도입 후보**, **현재 혼합막의 구체적인 kernel은 미확보**, **현재 GaAs FBMC는 그대로 대입 불가**가 명확한 답이다.

## 4. 필요한 값과 일반적인 확보 방법

‘상수’ 중 상당수는 전계·온도·위치·광세기·시간에 따라 달라지는 **함수 또는 분포**다. 아래는 선택한 모델에 필요한 항목별 목록이며 모든 항목을 첫날부터 다 측정해야 한다는 뜻은 아니다. A는 최소 재귀/측정 연결, B는 기작 구분·손실 확장, C는 미시 수송, D는 후속 시간·잡음이다. 장비 하나로 유일하게 역산된다는 보장은 없으므로 서로 다른 측정으로 교차 제약한다.

### A. 먼저 확보할 최소 자료

| 항목·단위 | 어디에 쓰는가 | 실험·계산 방법 | 대체/해석 주의 |
|---|---|---|---|
| 실제 층 순서, W [m], 면적 [m²], 두께 편차 | 경계·전계·전류밀도 | profilometer, ellipsometry, 단면 SEM/TEM; 광 조사/전극 중첩 면적 측정 | 400/800 nm는 목표값. 실제 시료값과 편차 별도 |
| 조성·질량/체적분율, QD 크기 분포, 처리 조건 | 동일 재료 정의 | 제조 기록, TEM, TGA/ICP 조성 보조, NMR/XPS/FTIR로 리간드/가교 확인 | 순수 P3HT/N2200 값이 혼합막 물성이 아님 |
| T [K], 광 λ [m], 조사면 광세기 [W m⁻²], 펄스·조사 이력 | 출발 조건·비교 | 온도 제어 probe station, 보정된 power meter/기준 photodiode, 광원 파형 측정 | 입사면 실제 광량·광점 면적·시간 기록 |
| signed E(x,V) [V m⁻¹]와 ∫E dx | 전하가 얻는 에너지·첫 II | 우선 외부 전계표. 대안은 Poisson/DD를 C–V, 접촉, 전류로 제약; electroabsorption으로 내부 전계/내장전위 보조 [R6] | C–V 한 곡선으로 국소 전계가 유일하게 측정되는 것은 아님. 단자전압 전부가 활성층에 걸리지 않을 수 있음 |
| εr(T,f), Vbi [V], 고정/공간전하 [m⁻³], 계면전하 [m⁻²] | E를 직접 주지 않을 때 필요 | LCR/impedance·기하 capacitance, electroabsorption, Kelvin probe/UPS, 온도·두께별 전기적 모델 공동 적합 | 전극 분극·트랩·주파수 분산 포함 여부 확인. 광학 n²와 저주파 ε를 혼용하지 않음 |
| n(λ), κ(λ) 또는 R/T/흡수 [무차원] | 깊이별 광흡수 Gabs [m⁻³s⁻¹] | UV–Vis–NIR+적분구, spectroscopic ellipsometry; 다층 transfer-matrix | 흡광도와 흡수율은 다름. 반사/간섭·불투명 전극 고려 |
| ηfree(x,V,λ,T), 출생 에너지/종류 분포 | Gfree=Gabs ηfree 및 초기 상태 | TA/전하 추출, 저세기 EQE와 광학·수집 모델의 공동 제약; 계면 전하이동 분광 | ηfree는 흡수율·EQE·수집률과 다름. 일정 가정은 시나리오로 명시 |
| 전자·정공 첫 II 법칙: A [m⁻¹], Ecrit [V m⁻¹], m [1], Eth [eV] 또는 K(s→s′) | 재귀 분기 생성의 핵심 | 전자/정공 선택 주입, 앞/뒤·파장별 광생성, 두께·전계·온도별 gain 및 noise/시간을 공동 역산; 검증된 미시 MC에서 추출 | gain 한 곡선으로 둘의 법칙·문턱을 유일하게 알 수 없음. m은 질량이 아님. enabled/bulk/초당 rate 구별 |
| Jlight/Jdark(V,λ,P,T), EQE와 오차, 비증배 Vref | 예측과 측정 비교·일차 기준 | SMU·저잡음 전류계, monochromator/보정 광원, dark/light 동일 측정 조건 | 암전류 미차감 EQE는 바로 gain으로 쓰지 않음. 낮은 전압에서 수집이 덜 됐을 가능성 확인 |

여기서 전계 프로파일과 생성분포를 독립적으로 이미 제공하면 ε·전극 일함수 등을 1번 재귀에 모두 다시 넣을 필요는 없다. 반대로 그것들을 계산으로 만들려면 그 하위 모델의 입력이 추가된다. 현재 1번에 들어가는 것은 E, 두 캐리어 법칙, 주입/생성분포, 수치 설정이다.

### B. 충격이온화와 다른 증폭/손실 기작을 구분할 자료

| 항목·단위 | 확보 방법 | 판단의 한계 |
|---|---|---|
| μe,h(E,T,n) [m² V⁻¹s⁻¹] | 전자/정공 단독 소자의 온도·두께별 SCLC, TOF, photo/MIS-CELIV, TPC와 수송 모델 교차 검증 [R4] | OFET의 평면 이동도와 두께 방향 이동도 구별. μ=qτ/m*에서 hopping의 고에너지 τ를 정할 수 없음 |
| trap DOS Nt(E) [m⁻³eV⁻¹], 포획/방출율 [s⁻¹]·단면적 [m²] | 온도/주파수 admittance, thermally stimulated current, DLTS 적용 가능성 평가, transient current/TA, 모델 적합 | trap-filled-limit 전압 하나로 모든 trap 밀도/에너지를 확정하지 않음. 장벽·도핑·접촉 검증 필요 |
| 재결합 수명/율, bimolecular B [m³s⁻¹], Auger C [m⁶s⁻¹] | fluence 의존 TA/TRPL, TPV·charge extraction, density-dependent 모델 | PL decay는 자유 전하 수명과 동일하지 않음. 지수 fitting의 빠른 성분을 곧 II/트랩으로 단정하지 않음 |
| 수집 확률·contact injection·Rc/Rs | 선택 접촉 소자, UPS/Kelvin, 온도·극성·두께별 JV, 접촉 변경 대조 | 전극에서 보충된 전하에 의한 photoconductive gain과 II 구분 |
| 전자친화도·IP/HOMO/LUMO·준위 offset [eV] | UPS/XPS, inverse PES/검증된 CV·광학 결합, 계면 포함 DFT | 광학 gap=수송 gap=II 문턱이 아님. 고립 분자 계산만으로 계면 dipole까지 확정하지 않음 |
| tunnelling 장벽 [eV], 폭 [m], field enhancement | 구조/분광 제약 + JV(T), 두께·극성별 자료를 BTBT/TAT/접촉 모델과 공동 비교 | Fowler–Nordheim 등의 직선화 하나만으로 기작 확정 불가 |
| 열저항·열용량·실제 활성층 온도 | 펄스/DC 비교, thermoreflectance/Raman thermometry 또는 적절한 열 모델 | stage 온도와 자가발열 시 활성층 온도 구별 |

SCLC는 저비용 시작점이지만 단일 JV의 단순 제곱식 적합만으로 확정하지 않는다. 유기반도체 공동측정 연구 [R4]가 두께·전극 및 분석법 민감성을 보여준다. 특정 장비를 보유하지 않으면 가능한 기법으로 시작하고 식별 안 되는 값은 범위로 남긴다.

### C. 미시 MC를 원할 때 추가되는 자료

| 묶음 | 필요한 함수/분포·단위 | 실험·계산 경로 |
|---|---|---|
| QD/고분자 네트워크 | QD 반경·간격·장벽 폭 분포 [m], 도메인 크기·연결성·배향, 체적분율 | TEM/STEM, GISAXS/SAXS, GIWAXS, AFM; 구조 기반 coarse-graining/MD. 분해능·화학 contrast 한계 명시 |
| hopping state | 각 site 전자/정공 준위, disorder 폭 [eV], localization length [m], charging energy [eV] | 실제 표면/리간드를 포함한 DFT, 분광·온도/밀도별 수송 공동 적합 [R2,R3] |
| 전이율 | 전자 결합 Hij [eV], 재배열 λij [eV], 에너지차 ΔGij, attempt frequency [s⁻¹] 또는 kᵢⱼ(F,T) [s⁻¹] | DFT의 중성/하전 구조 및 dimer coupling, 환경 분극/MD, TA·hopping kinetics. Marcus 또는 Miller–Abrahams 적용 조건 선택 [R2] |
| hot carrier와 II | energy relaxation Wloss(E) [s⁻¹], phonon spectra [eV], II 생성율 Wii(E,환경) [s⁻¹], 문턱·자손 에너지/위치/종류 분포 | 초고속 TA·여기 에너지/fluence 변화, 시간분해 광전류, many-body/전자-포논 계산, 고전계 독립 측정 공동 제약 |
| 진짜 결정 FBMC를 채택한다면 | 각 재료/영역의 Eₙ(k), DOS·속도, phonon dispersion/coupling, ε∞/εs·밀도·음속, 모든 전이율·자손 kernel, 계면 전이 | DFT/GW/검증된 tight-binding·전자-포논 및 II 행렬원소. SOC·표면·유한 크기·배향/계면 포함 여부 명시. 단순 bulk PbS 한 세트로 혼합막 전체를 대체하지 않음 |
| 원문 결함 경로까지 채택한다면 | vacancy/interstitial formation/migration/reaction energies [eV], 전하상태별 반응율·밀도 | 구조를 명시한 DFT, NEB·하전 결함 보정·온도 의존 반응 모델 + operando 구조/분광/안정성 자료 |

보통의 hopping은 에너지를 환경에 넘기며 일어난다. 전계가 한 일 qEΔx를 다음 QD까지 모두 운동에너지로 누적한다고 자동 가정할 수 없다. **냉각·도약·II의 경쟁 시간**을 제약해야 한다. TA의 광학 MEG(고에너지 광자에서 여러 exciton 생성)와 전계 구동 avalanche도 같은 측정이 아니다. TA yield는 다광자 여기·트리온·신호 비선형성 등을 분리해야 한다 [R5].

### D. 후속 시간·잡음까지 예측할 때

전극 weighting field, 속도/대기시간 분포, 재귀 기대값이 아닌 전체 자손 분포·상관, R/C·부하·증폭기 transfer function, 광펄스 파형·IRF, noise PSD/ASD·측정 대역·배경잡음, 실험 breakdown/quench 정의가 필요하다. 평균 gain만으로 excess noise·jitter를 유일하게 예측하지 못한다. 현재 버전의 완료 범위와 혼동하지 않는다.

## 5. 재료별로 무엇을 측정해야 하나?

| 대상 | 우선 확인 | 이유 |
|---|---|---|
| FPA-S | 정확한 구조/분자량·치환도, QD 결합/가교 밀도·잔류량, 광처리/열처리·두께, 처리 전후 XPS/FTIR·준위·수송·trap | ‘FPA-S’라는 약어만으로 보편 물성을 정할 수 없음. MRS 초록 [R7]은 관련 가교 개념을 소개하지만 고전계 II 입력 세트를 주지 않음 |
| PbS QD | 크기/분산·흡수/PL·표면 조성/산화·리간드 피복·간격, 처리 후 trap/전자·정공 수송 | bulk PbS와 양자구속 QD 고체가 다르며 리간드·가교로 상태/결합이 달라짐 |
| P3HT | 분자량/분산·regioregularity, 배향/결정성·산화/도핑·수직 정공 수송·실제 계면 준위 | 정공 경로가 neat-film/OFET 문헌값과 다를 수 있음 |
| N2200 | 분자량/분산·packing·전자 수송·trap·계면 준위·처리 조건 | 전자 경로 및 QD→고분자 전하이동을 결정 |
| 최종 혼합막 | 상분리/연결성, 수직 μe/h·ε·nκ·loss·전계·고전계 분기 | 최종 예측 입력은 성분 상수의 단순 질량평균이 아님. neat film은 대조군/계산 제약용 |

권장 대조군은 가능한 범위에서 QD-only, P3HT:N2200, 가교 전후 동일 혼합막, 전자/정공 단독 소자, 400/800 nm다. 배합·QD batch·노광·열이력을 맞추고 독립 제조 시료를 반복한다. 대조군 개수/온도 점 수는 장비·안정성·통계 목표에 맞춰 사전 결정한다.

## 6. “그냥 일반값을 넣어 돌려보기”의 허용 범위와 실제 실행

**가능하다. 다만 알려지지 않은 혼합막 물성을 일반 PbS/P3HT/N2200 상수라고 포장하지 않는다.** q·h·kB 같은 보편 상수는 정해진 값을 사용한다. 다른 시료의 ε·준위·이동도는 출처·시료 차이와 범위를 표시한 탐색 prior(잠정 범위)로 쓸 수 있다. 이 혼합막의 II·hot carrier relaxation·자손 법칙은 범용 숫자가 아니며 아직 확보하지 못했다.

이번에는 모델 동작을 보여주기 위해 **모든 II 계수를 의도적으로 가정**했다. 논문값·문헌 일반값이라고 주장하지 않는다.

| 교육용 입력 | 값·의미 |
|---|---|
| enabled 전자 A / 정공 A | 2×10⁶ / 2×10⁵ m⁻¹, 가정 |
| 전자·정공 Ecrit / exponent / Eth | 4×10⁷ V/m / 1.5 / 1.2 eV, 모두 가정 |
| law | a(E)=A exp[−(Ecrit/E)^m], 기존 1번의 동일 계산 코어 |
| 두께·전계 | 400/800 nm, 1/2/3/4×10⁷ V/m. 사용자가 제시한 두께 조건의 탐색 |
| 광생성·수집 | 두께 전체 균일 자유전하 생성·완전 수집 가정. trap/hopping/접촉·열 효과 미포함 |
| 수치 | 201→401점, 허용변화 10⁻³, 반복/잔차 10⁻¹⁰ |

**실제 실행 결과**(계수 fitting 없이 계산):

| E [V/m] | 400 nm: 활성층 전위차 / 평균 M | 800 nm: 활성층 전위차 / 평균 M |
|---|---|---|
| 1×10⁷ | 4 V / 1.000072 | 8 V / 1.000213 |
| 2×10⁷ | 8 V / 1.018910 | 16 V / 1.045661 |
| 3×10⁷ | 12 V / 1.079447 | 24 V / 1.191074 |
| 4×10⁷ | 16 V / 1.150336 | 32 V / 1.374878 |

각 점은 **가정한 law 안에서 수치 수렴**, II-off는 M=1이었다. 활성층 전위차 EW를 단자 바이어스로 동일시하지 않는다. 같은 전계에서 더 두꺼우면 사건 기회가 늘어나는 이 가정 모델의 결과이지, 실제 800 nm 소자가 더 높은 gain이라는 실험 결론이 아니다.

![교육용 가정 law 실행 결과](scenario_plot.png)

실행 방법:

1. `fbmc_recurrence/start.cmd` → 1번 원문 재귀.
2. 입력 불러오기에서 [가정 시나리오 요청 JSON](assumed_800nm_32V.request.json)을 선택한다. 일반 입력이 채워지는지 확인한다.
3. provenance의 ASSUMED 표시와 표의 입력을 확인하고 계산 실행한다. 평균 M≈1.374878을 확인한다.
4. 두께·전계를 바꿀 때 fieldProfile과 generationProfile 양쪽 끝 좌표를 일치시킨다. 다른 물리 모델이 자동 추가되는 것은 아니다.
5. 같은 8조건 전체 재실행은 저장소 루트에서 `node fbmc_recurrence/research/material_requirements/run_scenarios.mjs`다. [원시 결과](scenario_results.json)와 [CSV](scenario_summary.csv)에 입력·상태·진단·코드 해시가 있다. 앱 UI/MCP 프리셋 목록에는 등록하지 않았다.

이것은 **네이처 논문과 관련된 질문을 탐색하기 위한 별도 가정 모델 시연**이다. 네이처의 ATLAS/COMSOL/DFT 모델이나 실측 곡선의 재현이 아니다. 가정 예제를 허용해도, 원문 식의 불명확성을 임의로 고쳐 ‘논문 기반 재현 성공’이라고 하지 않는다. 실제 혼합막 예측으로 전환하려면 아래 gate를 통과해야 한다.

## 7. 의뢰자가 우선 전달하면 좋은 파일

우선순위는 다음 다섯 묶음이다. 가공 그래프만이 아니라 원시 수치·단위·측정 오차·처리 이력을 함께 받는다.

1. **소자/시료표:** sample_id, QD batch/크기, FPA-S 정체/처리, 배합, 층 순서·두께/오차, 면적, 접촉, 온도.
2. **전기·광학 측정:** sample_id, bias_V, Jlight_A_m2, Jdark_A_m2, λ_m, irradiance_W_m2, T_K, sweep/pulse 조건; EQE는 암전류 처리 정의와 원시 광량을 함께.
3. **광학/생성:** 각 층 nκ(λ) 또는 R/T, Gfree(x) 또는 그 제약 자료·가정. wavelength와 depth는 구별된 열로.
4. **전계:** sample_id, bias_V, x_m, signed_E_V_m, 원점·전극·전자/정공 방향, 활성층 전위차·계산/측정 출처. 균일 가정이면 Vactive를 정한 근거.
5. **기작 제약:** 가능한 전자/정공 단독 주입·두께/온도/광세기 의존 gain, 시간/잡음, 수직 수송·trap 자료. 각 값의 source와 유효 조건을 기록.

최소 입력값 목록의 양식은 [parameter_register.csv](parameter_register.csv)다. 비어 있는 value는 미확보이며 0이나 1이 아니다. 이미 E·G를 제공하면 그 하위 모델의 모든 상수를 따로 구할 필요는 없다.

## 8. gain 정의와 물리 타당성 통과 조건

`Jph=Jlight−Jdark`, `EQE_net=Jph/(q Φincident)`이다. 같은 광량에서 실측 기준비 `EQE_net(V)/EQE_net(Vref)`를 쓸 수 있지만, **Vref에서 증배가 없고 생성·분리·수집 효율 변화가 제약되어야** 이 비를 충격이온화 M으로 해석할 수 있다. 보통 개념적으로 `EQE(V)=ηabs(V) ηfree(V) C(V) MII(V)`이며 공간 평균에서는 이 항들이 x에 따라 결합되므로 독립 스칼라 곱은 근사다. 분리·수집 상승, 접촉 주입, photogating도 EQE비를 높인다.

고정 전계·선형 신호 가정에서 단위면적 전류는 `Jph=q ∫Gfree(x) gpair(x) dx`로 연결한다. gpair는 자유전하 한 쌍당 평균 수집 전하 Q/q다. 완전 수집 II-off에서만 gpair=1이며, 재결합·불완전 수집이면 그렇지 않다. raw photon absorption을 seed 수로 쓰려면 자유전하 수율을 별도로 적용해야 한다.

실제 타당성 주장 전에:

1. 전계·광량·두께·dark subtraction·기준 전압과 손실을 독립적으로 제약한다.
2. 일부 자료로 유효 kernel/법칙을 정하고 **사용하지 않은 두께·전압·온도·광세기**를 동일 계수로 예측한다. 400 nm 적합→800 nm 검증 등 분리를 사전 정한다.
3. 전하·에너지·확률 보존, 격자/시간/표본 수렴을 관측량별로 확인한다.
4. gain뿐 아니라 가능한 noise/펄스/수집·온도 자료도 비교하고, trap/contact/tunnelling 대안도 검토한다. 모델이 의도적으로 II만 허용할 때 II-off에서 M=1이라는 사실만으로 실제 기작을 증명하지 않는다.
5. 허용차는 측정·입력·판독 오차로 사전 정하고, 민감도/식별 불가능한 매개변수 범위를 보고한다. 동일 gain을 만드는 여러 계수 조합을 숨기지 않는다.

**현재 결론:** 최소 law의 계산 시연은 가능하고 이번에 실제 실행했다. 네이처 논문 전체 재현과 FPA-S 혼합막의 II 기작 입증·절대 gain 예측은 아직 불가하다. 다음 우선 과제는 모든 원자 상수를 무작정 수집하는 것이 아니라 **고전계 전하 분기·손실을 제약할 데이터와 비증배 기준을 확보하는 것**이다.

## 9. 근거와 확인 범위

- **[R1]** [Kim et al., Nature Nanotechnology (2025)](https://doi.org/10.1038/s41565-024-01831-x). 본문 PDF pp.1–2,10; SI PDF pp.9–10,31–36을 직접 읽었고 핵심 식/표 페이지를 이 폴더 PNG로 보존. 장비·원문 수치의 직접 근거. 제안한 혼합막의 II 입력을 제공한 논문은 아님.
- **[R2]** [Yazdani et al., Charge transport in semiconductors assembled from nanocrystal quantum dots, Nature Communications 11 (2020)](https://doi.org/10.1038/s41467-020-16560-7). DFT의 재배열·결합 및 순차 전하전이 모델을 쓰는 PbS QD 수송 근거. 웹 원문 검색 결과·PubMed 초록 확인; 이 논문의 수치를 채택하지 않음.
- **[R3]** [Charge Carrier Hopping Dynamics in Homogeneously Broadened PbS Quantum Dot Solids, Nano Letters (2017)](https://doi.org/10.1021/acs.nanolett.6b04201). 실험 hopping dynamics와 kinetic MC를 연결한 연구. PubMed 초록 확인. 임의 혼합막의 고전계 II율을 이 논문으로 결정하지 않음.
- **[R4]** [Blakesley et al., Towards reliable charge-mobility benchmark measurements for organic semiconductors, Organic Electronics 15 (2014) 1263–1272](https://doi.org/10.1016/j.orgel.2014.02.008). SCLC 공동측정·분석 연구. 초록과 [NPL 공개 원문 경로](https://empir.npl.co.uk/vamas/wp-content/uploads/sites/60/2020/04/2014_reliable_charge_mobility_benchmark_measurements.pdf) 검색 확인. 여기서는 특정 이동도 숫자를 인용하지 않음.
- **[R5]** [Karki et al., Multiple exciton generation in nano-crystals revisited, Scientific Reports 3, 2287 (2013)](https://doi.org/10.1038/srep02287), [저자 프리프린트](https://arxiv.org/abs/1302.6711). TA 신호 스케일로 MEG yield를 단순 추정할 때의 한계. 초록 확인. 광학 MEG를 전계 avalanche와 동일시하지 않음.
- **[R6]** [Malliaras et al., Photovoltaic measurement of the built-in potential in organic light emitting diodes and photodiodes (1998)](https://research.ibm.com/publications/photovoltaic-measurement-of-the-built-in-potential-in-organic-light-emitting-diodes-and-photodiodes). 저자 기관의 논문 초록 확인. electroabsorption 대조 및 온도에 따른 compensation voltage 해석의 한계. 본 혼합막 E(x)의 유일 복원법이라는 뜻이 아님.
- **[R7]** [MRS 2026 학회 초록: FPA-S 기반 PbS QD/P3HT/N2200](https://www.mrs.org/meetings-events/annual-meetings/archive/meeting/presentations/view/2026-mrs-spring-meeting/2026-mrs-spring-meeting-4431733). 해당 조합·가교 개념을 소개한 관련 공개 초록. 의뢰자의 시료와 동일하다고 확정하지 않으며, 수치·소자 성능·II 상수는 채택하지 않음.
- **[R8]** GaN Part II, DOI [10.1063/1.3213364](https://doi.org/10.1063/1.3213364), 로컬 `FBMC/` 원문 및 기존 감사. enabled 법칙·dead space·재귀 알고리즘의 출처. GaN 계수는 FPA-S 물성으로 사용하지 않음.

측정 방법 표와 최소 자료 우선순위는 이 자료들 및 모델의 입력 의존성을 종합한 **이번 검토의 제안**이다. 모든 방법이 의뢰자의 막에서 이미 검증됐거나 특정 장비로 모든 값을 직접 측정할 수 있다는 의미가 아니다. 추가 논문은 이번에 PDF를 새로 보관했다고 주장하지 않으며 접근/확인 범위를 위에 명시했다.
