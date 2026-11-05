# MQW 추가 구현·검증 진행 기록

2026-11-04. 기존 평가 이후 사용자의 기능 추가 요청에 따라 Fig.6(c) → 5(a) → 5(b) → 7 → 4 순서로 진행했다. **메뉴 추가 3개: Fig.6(c), Fig.5(a), Fig.5(b).** 기존 1번 계산창에서 입력 자동완성 후 원래 계산 실행 버튼으로 돌린다. 다섯 시료의 계수·폭과 그래프 설정을 편집할 수 있다.

## 검증 범위

Fig.6(c)는 외부 GaAs 비교선과 M=2/10 표식을 제외한 다섯 MQW k(E)를 검증했다. 27/27 독립 추출 지점이 선 두께와 축 판독 허용폭 안에 들었고 최대 세로 차이는 0.68픽셀 미만이다. 200–400 kV/cm만 계산하여 Table 2의 유효 범위 밖 외삽을 피했다.

Fig.5는 원문의 Eqs.3–7 국소·균일장 모델을 구현했다. 전자는 기존 multiplication을 사용하며 β를 0으로 놓지 않았다. 혼합 주입은 γ=8000 cm⁻¹=800000 m⁻¹와 G(x)∝exp(−γx)를 사용했다. 빛은 전자 유입 경계 x=0에서 들어오는 방향이다. Mpair(x)=Me exp[−(α−β)x]를 G(x)로 정규화해 적분한다. 균일 생성·α=β·무이온화 극한과 반대 조명 방향을 별도 검사했다. 기존 비국소 계산의 threshold=0 생성 평균과도 비교한다. **원문 측정 표식에 대한 근사 재현이며 원문 검은 RPL 선의 완전 동일성 검증은 아니다.**

영상 비교는 모델 파라미터를 맞추는 데 사용하지 않았다. Fig.5 색상 표식은 고정된 영역에서 연결 성분으로 추출했다. QW05 검은 표식은 원문 확대 영상에서 중심을 직접 읽었다. 겹친 범례/검은 피팅 선은 자동으로 분기 이름을 붙일 수 없어 보류했다. 가로·세로 표식 반폭에 각각 축·중심 판독 3픽셀을 더한 영역과 계산 선의 교차를 판정한다. 이는 실험 신뢰구간이 아니다.

| 시료 | Fig.6(c) 통과/추출 | Fig.5(a) 통과/추출 | Fig.5(b) 통과/추출 |
|---|---:|---:|---:|
| QW05 | 5/5 | 6/6 | 5/5 |
| QW20 | 5/5 | 6/6 | 5/5 |
| QW40 | 5/5 | 4/4 | 5/5 |
| QW54 | 6/6 | 4/4 | 4/4 |
| QW63 | 6/6 | 8/8 | 4/4 |

## GaAs/GaAsBi · Fig.6(c) · MQW k(E)

Table 2의 다섯 MQW 시료 k=β/α. 원문 27개 지점과 영상 판독 범위 내 일치. 외부 GaAs 비교선과 M=2/10 표식은 제외. 계수 유효 범위 200–400 kV/cm.

| 시뮬레이션 계산 | 원문 |
|---|---|
| ![계산](../graph_validation/new-papers/mqw_fig6c.svg) | ![원문](../graph_validation/new-papers/mqw_ratio-source.png) |

## GaAs/GaAsBi · Fig.5(a) · Me−1(E)

원문 Eqs.3–7 균일장·국소 모델. Table 1 폭, Table 2 계수 유지. 전자 경계 주입. 원문 측정 표식과 영상 오차 범위에서 비교했으며 검은 RPL 선 자체의 정확한 동등성은 미확인. 발산 이후는 빈 구간.

| 시뮬레이션 계산 | 원문 |
|---|---|
| ![계산](../graph_validation/new-papers/mqw_fig5_electron.svg) | ![원문](../graph_validation/new-papers/mqw_gain-field-source.png) |

## GaAs/GaAsBi · Fig.5(b) · Mmix−1(E), 980nm

원문 Eqs.3–7 균일장·국소 모델. Table 1 폭, Table 2 계수 유지. 980nm γ=8000 cm⁻¹, electron_side에서 지수 생성 분포. 원문 측정 표식과 영상 오차 범위에서 비교했으며 검은 RPL 선 자체의 정확한 동등성은 미확인. 발산 이후는 빈 구간.

| 시뮬레이션 계산 | 원문 |
|---|---|
| ![계산](../graph_validation/new-papers/mqw_fig5_mixed.svg) | ![원문](../graph_validation/new-papers/mqw_gain-field-source.png) |

## Fig.7 / Fig.4

Fig.7은 [별도 잡음 계산 기록](mqw_noise_followup.json)을 참조한다. 기존 RPL로 계산할 수 있지만 원문과의 수치 일치가 확인되지 않아 성공 예제로 등록하지 않는다. Fig.5에 쓴 dead-space 무시 근사를 잡음에 그대로 적용하면 안 된다. 특히 Fig.7 혼합 주입은 780nm이고 Fig.5의 980nm 흡수 계수를 재사용할 근거가 없다.

Fig.4는 원문에서 클래딩 공핍이 전압에 따라 변한다고 설명한다. Fig.5의 E를 단순 V/W로 치환하지 않았다. 원문에서 검증된 E(V) 또는 층별 도핑·내장전위·경계 조건이 확보되어야 한다. Fig.4의 목표 증배를 역산해 E(V)를 만드는 방법은 독립 검증이 아니므로 채택하지 않는다. 미재현 상태를 유지한다.

## 다시 실행

`node research/new_papers_review/mqw_evaluate_next.mjs` → `node research/new_papers_review/mqw_publish_next.mjs`. 원문 판독 재실행은 `.venv/Scripts/python.exe research/new_papers_review/mqw_extract_next.py`. 잡음은 `node research/new_papers_review/mqw_noise_followup.mjs`. 테스트는 `node --test tests/mqw-uniform.test.mjs tests/native-workspaces.test.mjs tests/paper-figure.test.mjs`.

입력은 [cases.json](cases.json), 추출값은 [mqw_next_reference.json](mqw_next_reference.json), 오차는 [mqw_next_comparison.json](mqw_next_comparison.json), 코어 변경 전후 SHA는 [mqw_core_changes.json](mqw_core_changes.json)에 기록했다. 기존 물리 모델을 그림에 맞추어 변경하지 않았다. 원본 검증 기준 해시는 보존하고 새 orchestration과 생성 적분 모듈의 변경을 별도로 기록했다. ZIP은 생성하지 않았다.

## Fig.7 추가 정량 결과

전계·해석별 24 seed×8000회=192000회, 전체 1536000회를 수행했고 잘린 시행은 0개였다. 아래 원문 F는 가려지지 않은 검은 QW40 선의 M≈11–13 구간에서 선형 보간했다. 계수나 문턱 에너지를 조정하지 않았다.

| E [V/m] | M ± seed SEM | 계산 F ± seed SEM | 같은 M의 원문 F | 영상 판독 허용폭 |
|---|---:|---:|---:|---:|
| 39500000 | 11.657 ± 0.049 | 4.587 ± 0.035 | 4.238 | ±0.074 |
| 39600000 | 12.746 ± 0.053 | 4.901 ± 0.049 | 4.555 | ±0.074 |

SEM은 seed 간 표준오차이며 신뢰구간 전체를 의미하지 않는다. 계수 해석·경로 분포와 reset 가정의 원문 동등성이 남아 있다. 직접 enabled 해석은 이 전계 구간에서 M≈6에 머물러 위 참조 구간과 겹치지 않는다. 이를 성공으로 바꾸기 위해 유효 전계 범위를 넘기거나 문턱을 조절하지 않았다.

| 기존 RPL 계산·원문 추출점 | 원문 Fig.7 |
|---|---|
| ![잡음 대조](../graph_validation/new-papers/mqw_fig7-check.svg) | ![원문](../graph_validation/new-papers/mqw_noise-source.png) |

각 전계의 `inputForExistingPath`는 기존 path 계산에 넣을 수 있는 입력이다. 전체 F(M) 재현 성공 프리셋은 추가하지 않았다.

## 통합 동작 확인

전체 테스트 **169/169 통과**. 기존 입력창 자동완성 후 원래 계산 버튼 실행, 입력 편집에 따른 재계산, 전체 18개 Figure의 HTTP worker 실행과 원문 이미지 경로를 포함한다. 브라우저 클릭 시각 검증은 하지 않았고, 생성 SVG는 이미지로 렌더링해 확인했다. 로그: [mqw-full-tests.txt](../../artifacts/mqw-full-tests.txt).
