# High Gain 원문 그래프 계산 시도

2026-11-04. 기존 계산 코어를 사용해 실제로 대조한 결과다. 물리 파라미터 재피팅, 외부 인용 논문 수치 가져오기, 시뮬레이션 코어 변경은 하지 않았다.

## 재현 확인한 부분

| Figure | 계산할 수 있는 구성요소 | 독립 원문 지점 | 결과 |
|---|---|---:|---|
| Fig.2(e) | McIntyre 국소 참조선 k=0..0.1 (0.01 간격), k=0.5 | 37/37 | 영상 판독 허용폭 내 |
| Fig.3(e) | McIntyre 국소 참조선 k=0, 0.01, 0.5 | 17/17 | 영상 판독 허용폭 내 |

계산은 제품의 `paper_figure` → `noiseFromGains`와 같은 공유 코어를 사용한다. `k=β/α`, 순수 전자 주입의 F(M) 참조선이다. 직접 k 입력 방식으로도 같은 값을 지정할 수 있다. 새 과학 모델이나 논문 전용 계산 경로가 필요하지 않다.

**이는 측정된 PIN3/4/5 또는 SACM APD의 저잡음을 재현했다는 뜻이 아니다.** Si/InP 비교 측정값과 RPL 재료 예측도 포함하지 않는다. 메뉴에 등록한다면 반드시 'McIntyre 참조선만'이라는 범위를 이름과 설명에 표시해야 한다.

| 기존 코어 계산 | 원문 Fig.2(e) |
|---|---|
| ![계산](fig2e-calculated.svg) | ![원문](fig2e-source.png) |

| 기존 코어 계산 | 원문 Fig.3(e) |
|---|---|
| ![계산](fig3e-calculated.svg) | ![원문](fig3e-source.png) |

## 독립 추출 방법과 이전 실패의 원인

`extract_reference.py`는 시뮬레이터나 잡음 공식을 import하지 않는다. 원문의 축과 눈으로 확인한 고정 영역에서 회색/검은색 선을 추출한다. Fig.2(e)는 색상 측정 표식 뒤쪽, x=1518..1555 픽셀에서 11개 회색 점선이 모두 따로 보이는 열만 사용하고 위아래 순서로 k를 배정한다. 큰 k=0.5 점선은 왼쪽의 독립 영역을 사용한다. Fig.3(e)는 각 참조선의 가려지지 않은 고정 영역에서 가장 가까운 대시를 찾으며, 사용한 실제 x 좌표로 M을 환산한다.

판정 허용폭은 측정한 선 두께 반폭+축/중심 판독 3픽셀이다. 실험 신뢰구간이 아니다. 비교값과 모든 원문 foreground run을 `reference.json`, 오차를 `comparison.json`에 남겼다.

첫 시도는 Fig.2(e)의 x=1574 열에서 원문 `k=0`, `k=0.1` 글자의 회색 anti-alias 픽셀을 선으로 잘못 읽었다. 선이 빠진 열에 글자 run이 들어오면 '11개 run' 조건만으로는 안전하지 않았다. [해당 열의 확대 감사 이미지](fig2e-column-audit.png)에서 이 중첩을 확인한 뒤, 글자 영역에 들어가지 않는 고정 x 범위로 제한했다. 최초 실패 기록은 `reference-first-pass.json`, `comparison-first-pass.json`에 보존했다. 식이나 k를 변경해서 맞춘 것이 아니다.

## 시도하지 못한 원문 측정 곡선과 남은 이유

- Fig.2(d)의 k=0 증배 참조선도 α(E)와 실제 전압–전계 관계가 필요하다. 이번 보충자료는 층 구조를 제공하지만 Al0.85 계수 [16]를 제공하지 않는다. Al0.75 계수로 대체하지 않았다.
- Fig.2(e)의 PIN 측정 잡음과 Fig.3(e)의 SACM 측정 잡음에는 물질별 경로 분포/문턱·계수 해석이 필요하다. 원문도 저증배 F가 McIntyre 선을 따르지 않는다고 설명한다. 참조선을 측정 재현으로 바꾸어 부를 수 없다.
- Fig.3(c)의 SACM 증배는 C–V 기반 실제 E(x,V)와 Al0.85 계수가 부족하다. 새 Table S1의 PIN5 1020nm를 실제 SACM의 1100nm 대신 쓰지 않는다.
- Fig.3(d)의 QE와 M의 관계는 QE가 이득에 비례한다는 정규화 검사로는 확인할 수 있다. 하지만 원문 M=3.6@54V 자체가 RPL 기반 정규화 기준이므로, 이를 재입력해 QE를 맞추는 일을 독립적인 증배·스펙트럼 예측으로 등록하지 않았다.
- Table S1의 UID는 수치적인 무도핑 0으로 해석하지 않았다. 층별 유전율·잔류 도핑과 단자 경계가 없는 상태에서 Poisson 입력을 임의값으로 채우지 않았다.

## 실행과 통합

`fresh_sim`에서 다음을 실행한다.

1. `.venv/Scripts/python.exe research/new_papers_review/high_gain_attempt/extract_reference.py`
2. `node research/new_papers_review/high_gain_attempt/validate_reference.mjs`
3. `node --test research/new_papers_review/high_gain_attempt/reference.test.mjs`

`candidate-presets.json`의 두 입력은 기존 공통 매개변수 UI로 실행할 수 있는 후보이며, 이 작업에서는 registry/UI를 변경하지 않았다. 통합 시 sourceImage의 파일을 graph_validation 자산 폴더로 복사하고 경로를 조정해야 한다. 원본 PDF는 기존 high_gain/source.json과 high_gain_supplement/source.json에서 추적한다. ZIP은 만들지 않았다.
