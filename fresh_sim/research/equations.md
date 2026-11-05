# 신규 시뮬레이터 수식 감사

2026-11-03. 과학 근거는 `로직참고용` PDF 5개로 한정했다. 기존 코드·과거 결과·이전 구현 문서는 사용하지 않았다. 원본 해시는 `sources.json`에 기록했다.

검토 방법: 새 Node PDF stream extractor로 본문과 PDF page tree를 읽었다. PDF의 text font mapping 일부가 불완전하여 그리스 문자와 수학 기호에 제어 문자가 남는다. 아래 식은 본문 정의, 위치 관계, 숫자와 식 번호를 함께 대조해 전사했다. **전체 PDF 페이지 렌더링 검토는 아직 수행하지 않았다.** 추출물은 `extracted/`에 있다. PDF 페이지 번호는 표지 포함 1-based이고 논문 인쇄 페이지와 다르다.

## 1. 필수 수정: 이온화 계수의 전계 지수

근거: *Theory of high field carrier transport and impact ionization in wurtzite GaN. Part I: A full band Monte Carlo model*, J. Appl. Phys. 106, 063718 (2009), DOI 10.1063/1.3213363.

논문 printed 063718-9 / PDF p10, Eq. (13):

\[
\alpha(E)=A_e\exp[-(\mathcal E_e/E)^{m_e}],\qquad
\beta(E)=A_h\exp[-(\mathcal E_h/E)^{m_h}].
\]

- A: 이온화 계수 크기, 원문 cm⁻¹.
- 𝓔: 특성 전계, 원문 V/cm. 에너지나 유효질량이 아니다.
- m: 무차원 **전계 의존 지수**. 유효질량과 별개다.
- m=1은 이 식의 특수한 경우다. 모델 계약에서 명시적으로 선택하거나 논문 값이 1인 경우에만 사용한다.
- A, 𝓔를 SI로 바꿀 때 각각 ×100: cm⁻¹→m⁻¹, V/cm→V/m. m은 변하지 않는다.

Table II, printed 063718-10 / PDF p11:

| 방향 | A_e (cm⁻¹) | 𝓔_e (V/cm) | m_e | A_h (cm⁻¹) | 𝓔_h (V/cm) | m_h |
|---|---:|---:|---:|---:|---:|---:|
| Γ–A | 2.0496×10⁶ | 1.27×10⁷ | 1.07 | 2.0415×10⁶ | 9.141×10⁶ | 1.41 |
| Γ–M | 1.127×10⁶ | 1.132×10⁷ | 1.00 | 1.514×10⁶ | 8.179×10⁶ | 1.615 |

**이미지의 1.41과 1.615는 정공 지수의 두 방향 값이다. 전자·정공 지수에 각각 대응하는 두 숫자로 읽으면 틀린다.** 전자 지수는 1.07/1.00이다. Γ–A 계수는 300 K, wurtzite GaN 방향별 결과다. PbS QD 기본 물성값으로 넣지 않는다. 식을 평가하는 수치 검사 fixture로만 쓸 수 있다.

독립 PowerShell Math 평가 fixture(구현 코어 미사용): E=3.5×10⁶ V/cm =3.5×10⁸ V/m, Γ–A.

- α=38638.2169872542 cm⁻¹ =3.86382169872542×10⁶ m⁻¹.
- β=42523.871190361 cm⁻¹ =4.25238711903610×10⁶ m⁻¹.
- k=β/α=1.10056504947908. k를 항상 0–1로 제한하면 이 사례를 잘못 거부한다.

이는 **논문 표의 수식 평가 검산**이며 그래프 추출·측정 결과 재현 검증이 아니다.

## 2. Part I의 bulk 계수와 Part II의 enabled 계수 구분

근거: *Theory ... Part II: Application to avalanche photodetectors*, J. Appl. Phys. 106, 063719 (2009), DOI 10.1063/1.3213364.

Part II printed 063719-7 / PDF p8, Table II는 **enabled** ionization coefficients의 fitting parameters이다. Part I Table II와 섞지 않는다.

| carrier | A_en (cm⁻¹) | 𝓔_en (V/cm) | m_en | threshold (eV) |
|---|---:|---:|---:|---:|
| electron | 6.138×10⁵ | 6.656×10⁶ | 1.562 | 3.5 |
| hole | 4.181×10⁶ | 1.181×10⁷ | 1.244 | 3.5 |

Part II는 hard-threshold model과 recurrence approach를 비교하며, 원래 전기장은 Poisson–Fermi code와 incomplete ionization 조건으로 계산했다고 설명한다(printed 063719-8 / PDF p9). 따라서 표 계수만 입력하고 E=V/W로 둔 결과가 원래 APD 곡선과 동일하다고 주장할 수 없다.

## 3. 국소 증배와 주입 조건

근거: *Nonlocal impact ionization and avalanche multiplication*, J. Phys. D: Appl. Phys. 43 (2010) 243001, DOI 10.1088/0022-3727/43/24/243001. printed p2 / PDF p3, Eqs. (1)–(4).

좌표는 전자가 x=0에서 x=w 방향으로 진행하고 정공은 반대 방향이다. α,β는 길이 역수이며 전자·정공 각각의 이온화율이다. 국소 모델은 이 계수가 local field를 즉시 따른다고 가정한다.

균일 전계·균일 계수에서 Δ=α−β:

\[
M_e={\alpha-\beta\over\alpha e^{(\beta-\alpha)w}-\beta},\qquad
M_h={\alpha-\beta\over\alpha-\beta e^{(\alpha-\beta)w}}.
\]

- M_e: x=0의 순수 전자 주입. M_h: x=w의 순수 정공 주입.
- 분모가 0에 접근하면 breakdown이며 그 이후 유한 음의 M를 정상 결과로 내면 안 된다.
- α≈β 극한은 두 값 모두 1/(1−αw), αw<1에서만 유한한 below-breakdown 해다.
- β=0에서 M_e=exp(αw), M_h=1. α=0은 대칭적으로 처리한다.
- α=β=0이면 avalanche multiplication은 1이다. 일반 소자 광전류 비율이나 트랩 이득 전체가 1이라는 뜻은 아니다.
- M_e와 M_h가 동일 조건에서 알려진 경우에만 Eq. (4) inverse를 고려한다. 단일 M(V) 곡선에서 α,β를 유일하게 얻을 수 있다고 가정하지 않는다.
- k는 이 문맥에서 β/α이며 α=0에서는 정의되지 않는다.

## 4. 경로 길이·dead space: 검증된 모델

같은 review, printed p3 / PDF p4, Eqs. (5),(6); printed p4 / PDF p5, Eq. (7).

전기장을 F로 쓸 때 ballistic dead-space 근사는:

\[
d={E_T\over qF}.
\]

원문은 이를 매우 거친 추정으로 설명한다. 에너지를 J로 넣으면 q가 필요하고, threshold 숫자를 eV로 입력할 때는 d[m]=E_T[eV]/F[V/m]로 단위를 처리한다. 포논 손실·획득으로 실제 분포는 달라질 수 있다. d를 항상 이 식으로 자동 결정하기보다 사용자가 측정/피팅한 d를 직접 입력할 수 있어야 한다.

처음 이온화까지 경로의 hazard a(x)와 PDF h(x)는:

\[
h(x)=a(x)\exp[-\int_0^x a(s)\,ds].
\]

hard dead space 뒤 일정한 enabled coefficient a_en을 두는 원문 Eq. (7):

\[
h(x)=0\ (x<d),\qquad h(x)=a_{en}e^{-a_{en}(x-d)}\ (x\ge d).
\]

이로부터 도출되는(원문에 직접 숫자로 제시된 결과가 아닌) 계산 항목:

- CDF=0 (x<d), 1−exp[−a_en(x−d)] (x≥d).
- 평균 경로=d+1/a_en, 분산=1/a_en².
- 유한 소자 내 첫 이온화 확률=1−exp[−a_en max(w−d,0)]. 나머지는 경계까지 무이온화 탈출 확률이다.
- 첫 이온화 PDF를 소자 길이에 맞춰 강제 재정규화하면 탈출 확률을 잃으므로 금지한다.
- 샘플 경로=d−ln(U)/a_en (0<U<1).
- bulk의 1/α와 위 평균을 자동으로 동일시하지 않는다. bulk/effective/enabled의 정의를 기록한다.

**두 지수의 차 형태 `ab/(b−a)[exp(−a(x−d))−exp(−b(x−d))]`는 이번 허용 자료에서 아직 확인하지 못했다.** 수학적으로 정규화되는 함수라는 이유만으로 논문 기반 모델로 추가하지 않는다.

## 5. F(M) 정의·허용 범위

동일 review, printed p5 / PDF p6 Eq. (13a),(13b): 국소 모델, 순수 주입에서

\[
F_e=kM_e+(2-1/M_e)(1-k),\quad
F_h=M_h/k+(2-1/M_h)(1-1/k).
\]

Eq. (13b)의 k=0은 직접 나누지 말고 해당 해의 극한 또는 금지 조건으로 처리한다. 비국소 경로·dead space 모델의 잡음에 이 국소식을 그대로 적용하지 않는다.

printed p7 / PDF p8에서 비국소 잡음은 사건별 M의 moment로 설명한다:

\[
F=\langle M^2\rangle/\langle M\rangle^2.
\]

MC 표본 추정치는 finite-sample uncertainty가 있으므로 표본 수·seed·표준오차 또는 반복 seed 변화를 함께 기록한다. photon counting, thermal dark current, trap/injection gain을 섞은 전체 전류 잡음으로 이 F를 표시하지 않는다.

## 6. RPL와 시간응답의 한계

review printed p10 / PDF p11의 RPL 설명은 경로 PDF에서 난수를 샘플해 이온화 사건을 구성하고 다수 trial의 통계를 계산하는 방법이다. 동일 가정 아래 표본 증가에 따라 recurrence 접근과 같은 결과를 얻는다고 설명한다.

다만 *Full band Monte Carlo modeling of impact ionization, avalanche multiplication, and noise in submicron GaAs p+-i-n+ diodes*, J. Appl. Phys. 87, 7885 (2000)의 printed 7890–7891 / PDF pp7–8은 primary/secondary 경로 분포가 다르고 secondary dead space가 더 짧아지는 것을 보여준다. 모든 이온화 후 같은 냉각된 PDF를 재사용하는 모델은 명시적 equal-reset hard-threshold 가정으로 한정해야 한다.

review printed pp10–11 / PDF pp11–12는 일정한 drift velocity 가정의 시간응답 모델과 그 한계도 논한다. 속도를 임의로 1로 놓고 응답 시간을 보고하지 않는다. 경로와 속도의 상관·확산을 생략한 모델이면 그 가정을 표시한다.

## 7. 이번 단계에서 아직 주장할 수 없는 것

- PbS QD의 모든 A, 𝓔, m, enabled coefficients, dead spaces, 산란률이 확인되었다는 주장.
- GaN/GaAs/InAs 물성을 PbS QD에 이식한 예측.
- 전기장 profile이 E=V/W라는 근사와 실제 self-consistent device field의 동등성.
- local model의 수식 평가 통과가 PbS 논문 결과 재현 성공이라는 주장.
- full-band·포논·결정 방향별 GaN 시뮬레이션, Fig.14 quantum yield 구현. 사용자 제외 범위다.

검증용 데이터에서 필요한 PbS 물성을 확인하고 식 계약을 추가한 뒤 소자 모델 확대를 판단해야 한다.
