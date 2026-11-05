# PbS QD 논문 재현 계약: Fig. 3c–e와 hopping 모델

상태: 원문 텍스트·XLSX 조사, 보충 PDF pp.31–36 전체 및 메인 PDF p.5의 렌더 이미지 시각 확인, 독립 산술 평가 완료. 표시식·Table3 수치의 판독은 이미지와 일치했다. 메인 그림과 XLSX의 표기 불일치도 발견했다. 기존 프로그램의 수식·결과·기대값은 사용하지 않았다.

## 1. 범위와 출처

- 과학 근거: `검증용 논문과 데이터` 안의 논문 PDF 2개와 XLSX 4개만 사용.
- 보충 PDF `avalanch effect, pbs qd, nature elec (2).pdf`, PDF pp.31–36 (인쇄 pp.30–35).
- 메인 PDF `어발란치 (2).pdf`, PDF p.5의 Fig.3와 설명.
- 원자료: `41565_2024_1831_MOESM4_ESM (1).xlsx`, `Fig.3.c`, `Fig.3d`, `Fig.3e`, 셀 B5:D7.
- 원본 해시: `source_manifest.json`. 원문 셀: `fixtures/41565_2024_1831_MOESM4_ESM (1).json`.
- 독립 평가기: `reproduce_hopping.mjs`; 결과: `hopping_reproduction.json`. 앱 계산 코어를 호출하지 않고, 파라미터를 피팅하지 않는다.

## 2. 관측량 계약

| 그림 | x | y | 재현에 필요한 구분 |
|---|---|---|---|
| Fig3c | dot-to-dot distance [nm] | threshold energy [meV] | DFT로 얻은 문턱. 단순 소자 avalanche M과 다름. |
| Fig3d | dot-to-dot distance [nm] | multiplication factor 및 effective hopping probability [%] | 표의 미시적 M과 장치 전체 M_e/M_h, 측정 광이득을 구분. |
| Fig3e | dot-to-dot distance [nm] | 계산·실험 전류밀도 [mA/cm²] | 원문 최대 동작전압에서 비교. 그림 설명의 조사광은 940 nm, 24 μW. 시트 헤더와 그래프 범례의 시리즈 대응 불일치가 있어 아래 참조. |

XLSX 숫자를 그대로 그리는 것은 데이터 시각화이지 모델 재현이 아니다. 각 그림의 독립 입력으로 결과를 계산해야 재현 평가로 인정한다.

## 3. 논문에서 제시한 hopping 설정

보충 pp.31–32, Fig.S16:

- CQD well 폭 2.1 nm.
- ligand barrier 폭은 d_DtoD−2.1 nm.
- barrier 높이는 DFT work function에서 얻음.
- COMSOL 다중 potential-well, envelope-function single-particle Schrödinger 및 BenDaniel–Duke 경계.
- mesh 0.05 nm.
- 2.5–7.0 eV 구간에서 균일한 입사 에너지 분포를 가정하고 pbar=(Eub−Elb)^−1∫p(E)dE를 계산.

이 에너지 분포는 이 논문의 근사이므로 동일 모델에서 명시적으로 사용할 수 있다. 실제 PbS 캐리어 에너지 분포를 독립 예측했다고 해석하면 안 된다. COMSOL 입력 모델, well 개수, 유효질량·영역별 mass 설정, 입사/출사 경계의 완전한 설정은 이 절만으로 확인되지 않았다. 따라서 p(E)와 pbar를 처음부터 독립적으로 재현하는 계약은 아직 완전하지 않다.

## 4. 전류 모델의 문자 그대로의 계약

보충 p.33:

```text
M = [a_i exp(-Eth)] VBR / [1 - (1/VBR)^m]
P = exp(-a_n d_DtoD) exp(-W/kT)
```

보충 pp.34–35:

```text
sigma_(n+1) = sigma_n P M
j_f = j_0 a_e M^n product(P_i) = j_0 a_e M^n P^n
P^n ≈ [exp(-a_n d_DtoD) pbar]^n
```

따라서 전류 평가식은 `j_f=j_0 a_e [M exp(-a_n d_DtoD) pbar]^n`이다. 실제 원문의 `j_0`는 처음에는 전자 flux 단위 e/(m²·s)로 설명되지만 뒤에서는 1 mA/cm²로 설정한다. 아래 평가에서는 논문이 직접 제시한 후자의 전류밀도 정규화를 따른다.

`exp(-Eth)`는 에너지 척도가 생략되어 차원적으로 완결된 지수 표현이 아니다. 아래 수치 평가는 Table3에 적힌 eV 숫자를 그대로 대입한 경우로 한정한다. 식의 VBR와 1/VBR에도 정규화 전압 척도가 명시되지 않았다. 이를 임의로 보완하지 않는다.

보충 p.34의 인쇄식 `a_n=Σ rho_norm(i,j,k)^2 d_(i,j,k)`도 정규화 전하를 무차원으로 읽으면 길이 차원을 갖지만 Table3의 a_n 단위는 1/nm이다. 누락된 역수·정규화 등이 있는지 확인해야 하며, 임의 수정해 값을 만들지 않는다.

## 5. Table3의 독립 입력과 발표값

| 항목 | EthaneDT | PropaneDT | PentaneDT |
|---|---:|---:|---:|
| d_DtoD [nm] | 3.86 | 4.06 | 4.30 |
| 층 두께 [nm] | 585 | 585 | 585 |
| n | 152 | 144 | 136 |
| VBR [V] | 12.7 | 21.3 | 25.2 |
| Work function [eV] | 3.46 | 3.40 | 3.40 |
| Eth [eV] | 0.437 | 0.224 | 0.189 |
| a_i | 0.13 | 0.13 | 0.13 |
| a_n [1/nm] | 0.25 | 0.18 | 0.17 |
| a_e | 0.5 | 0.5 | 0.5 |
| m | 3.7 | 3.7 | 3.7 |
| 발표 M | 1.364 | 2.366 | 3.629 |
| 발표 pbar | 0.792 | 0.452 | 0.285 |

논문은 a_e가 실험에 맞춘 무차원 계수이며 모델의 일부 파라미터가 실험 전류에 최적화되었다고 설명한다. 따라서 Fig3e 자체는 모든 입력이 독립 측정으로 고정된 외삽 예측이 아니다. 또한 XLSX Fig3d는 pbar 헤더에 [%]를 붙였으나 Table3 행에는 단위를 붙이지 않았다. 양 해석을 모두 평가하고 임의로 하나를 확정하지 않는다.

## 6. 미피팅 산술 평가 결과

`node fresh_sim/validation/reproduce_hopping.mjs` 실행. 기대값은 Fig3d/e의 원문 fixture를 읽는다. ai/ae/m 등을 역추정하거나 수정하지 않았다.

| 결과 | EthaneDT | PropaneDT | PentaneDT |
|---|---:|---:|---:|
| 표시식으로 계산한 M | 1.06658672 | 2.21333053 | 2.71184630 |
| 발표 M | 1.364 | 2.366 | 3.629 |
| M 상대 차이 | −21.80% | −6.45% | −25.27% |
| pbar를 fraction으로 해석한 P | 0.30173869 | 0.21764867 | 0.13720679 |
| 발표 M을 사용한 MP | 0.41157158 | 0.51495676 | 0.49792343 |
| 발표 M 사용 j_f [mA/cm²] | 1.24356×10^-59 | 1.56301×10^-42 | 3.25896×10^-42 |
| XLSX Fig3e의 Simulation 헤더 아래 값 | 102.9 | 275.6 | 69.8 |
| XLSX Fig3e의 Experiment 헤더 아래 값 | 125.68963 | 372.53719 | 39.66766 |

M을 발표값으로 직접 주어도 MP가 1보다 작고 n이 136–152이므로 전류는 반복 단계마다 감소한다. 식의 M을 사용하면 더 작다. pbar를 Fig3d 헤더대로 percent로 해석해 100으로 나누면 전류는 추가로 10^(-2n) 감소하므로 불일치가 해결되지 않는다.

즉 현재 판독한 표시식·표의 값으로는 발표 M 및 Fig3e 계산점을 재현하지 못한다. 이는 반올림 수준의 차이나 수치 수렴 문제로 볼 수 없다. 논문이 틀렸다고 최종 단정하는 대신 식의 누락·정규화·파라미터 표기·계산 설정을 미확인 사항으로 남긴다.

### 그림과 source-data의 시리즈 불일치

메인 p.5 Fig3e에서 범례는 빨강 삼각형=Simulation, 검정 사각형=Experiment다. 그러나 그림상 검정 사각형의 약 103/276/70이 XLSX의 **Simulation** 열과 대응하고, 빨강 삼각형의 약 126/373/40이 XLSX의 **Experiment** 열과 대응한다. 이를 자동으로 뒤집어 고치지 않는다. 평가 JSON의 `current_published_sim`/`current_experiment`는 XLSX 헤더를 문자 그대로 옮긴 키이며 원문 범례와 합의된 진실값이라는 의미가 아니다.

고해상도 clip `rendered/main-fig3-cde.png`에서 Fig3e의 위 시리즈 반전 대응을 다시 확인했다. Fig3d도 그림의 파란 M 점이 약 1/2/3인 반면 XLSX 및 Table3는 1.364/2.366/3.629이다. 그림 좌표 근삿값은 새 수치 fixture로 대체하지 않았다. 어느 쪽 시리즈를 채택해도 Fig3e와 문자 그대로의 전류식 사이의 수십 자릿수 차이는 해소되지 않는다.

산술 불일치와 출처 불일치는 별개 판정이다. 산술 결과는 `arithmetic_status`, 원문 그림·헤더·단위의 모순은 `source_ambiguities`에 나누어 기록한다. Figure3d/e의 단일 기대 시리즈를 임의 확정하지 않았다.

극소 전류가 float 범위를 벗어나면 결과 파일은 `current_mA_cm2=null`, `underflow=true`와 `log10_current`를 보존한다. 0으로 치환해 일치 또는 정상값으로 처리하지 않는다.

## 7. 구현·검증 판정

현재 확보한 정보에서 **Fig3c–e 중 독립 입력과 완전한 설정만으로 재현 성공을 확인한 그래프는 없다.**

- Fig3c: 문턱값은 제공되지만 해당 DFT 계산의 독립 재실행은 이번 hopping 산술만으로 수행할 수 없다.
- Fig3d: 제공된 M을 입력으로 표시하는 것은 가능하나 표시식으로 M이 일치하지 않는다. pbar 재계산에는 COMSOL 설정과 percent 규약 확인이 필요하다.
- Fig3e: 주어진 전류식·표의 값으로 발표 계산점을 재현하지 못했다.

재현 기준을 통과시키기 위해 앱 코어 또는 기대값을 바꾸지 않는다. 현재 식을 일반적인 물리 기반 PbS 전류 예측 기능으로 승격하지 않는다. 완전한 설정이 확보되면 독립 평가기를 먼저 갱신·재검토한 뒤 구현한다.

필요한 추가 확인은 (1) M의 정확한 계산식과 에너지·전압 정규화 척도, (2) ai/m의 실제 사용값과 최적화 과정, (3) pbar의 percent/fraction 규약, (4) j_f 계산 코드와 유효 단계수·정규화, (5) COMSOL well 개수·mass·입출사 경계 조건, (6) Fig3d/e 그림과 source-data의 실제 값·시리즈 대응, (7) a_n 산출식의 단위다.
