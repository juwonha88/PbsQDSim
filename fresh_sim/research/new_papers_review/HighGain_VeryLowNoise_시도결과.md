# High Gain / Very low noise 재현 시도와 입력 오류 안내

2026-11-04. 기존 공통 매개변수창을 사용한다. High Gain은 수학 참조선 2개를 등록했고, Very low noise Fig.2(a,b), Fig.3(b)는 **조건부 시도·미재현** 3개로 등록했다. 측정 그래프 전체를 재현했다고 표시하지 않는다.

## 실행 위치

- 1번 계산창 → 논문 Figure 목록 → High Gain Fig.2(e) / Fig.3(e) 국소 잡음 참조선. 직접 입력에서도 같은 noise 모드·k·M 범위·그래프 축을 조작한다.
- 3번 확장 계산 → 논문 Figure 목록 → [조건부 시도·미재현] Al0.75 Fig.2a / 2b / 3b. 직접 입력에서는 **조건부 공핍 접합 · 증배·광전류** 모델을 선택한다. JSON을 직접 작성하지 않고 같은 필드를 사용한다.
- C0/내장전위 중 경계 조건 하나만 지정한다. 광전류 모드에서만 흡수·확산·접촉 경계·0V 진폭 기준·수집 적분 설정을 요구한다. 증배 모드로 바꾸면 비활성 수집 입력을 제거한다.

## High Gain: 확인한 범위

Fig.2(e)의 k=0–0.1(0.01 간격), 0.5의 12개 참조선은 37/37 지점, Fig.3(e)의 k=0/0.01/0.5 참조선은 17/17 지점이 원문 영상 판독 허용폭 안에 들었다. 총 **54/54**이다. 기존 noiseFromGains를 실행하며 관측값으로 k를 역피팅하지 않았다.

원문의 PIN/SACM 실측 저잡음, Si/InP 비교 점, RPL 미시 모델은 여기서 재현하지 않는다. 새 Supplement의 Table S1은 구조 근거를 보강하지만 Al0.85 계수와 실제 SACM C–V 전계는 여전히 없으므로 증배/측정 잡음 성공 항목을 만들지 않았다. [독립 참조선 검증](high_gain_attempt/HighGain_시도결과.md)과 [보충자료 재평가](HighGain_보충자료_VeryLowNoise_Fig2_재평가.md)를 참조한다.

| Fig.2e 계산 | 원문 |
|---|---|
| ![계산](../graph_validation/high_gain_attempt/fig2e-calculated.svg) | ![원문](../graph_validation/high_gain_attempt/fig2e-source.png) |

| Fig.3e 계산 | 원문 |
|---|---|
| ![계산](../graph_validation/high_gain_attempt/fig3e-calculated.svg) | ![원문](../graph_validation/high_gain_attempt/fig3e-source.png) |

## Very low noise: 사용한 근거와 가정

폭 P1=1500nm/N1=1440nm, p형 배경 1.5×10¹⁶cm⁻³, 클래딩 2×10¹⁸cm⁻³, εr=11.7과 Eq.(2),(3)의 구간별 계수를 유지했다. front 클래딩300nm, back200nm는 Fig.1(a) 도식에서 읽었고 본문의 양쪽300nm 서술과의 불일치를 기록했다. 계산 전압에서 공핍이 200nm를 넘지 않는지 검사한다.

내장전위를 0이나 임의 값으로 채우지 않았다. Fig.1(c)의 독립 추출 C(0), 직경240μm 면적에서 공핍 근사의 Ubi=qN(εA/C0)²/[2ε(1+N/Nclad)]를 사용했다. P1≈1.356V/N1≈1.481V다. 여러 C–V 지점은 이 단순 모델과 일치하지 않으므로 전계 전체가 검증됐다는 뜻은 아니다. M 곡선을 맞추기 위해 도핑·폭·전압축을 조정하지 않았다. [독립 C–V 감사](low_noise_attempt_audit.md)를 참조한다.

유한 p/n 클래딩 공핍을 포함해 p→n 좌표에서 전자/정공 주입을 구분했다. 계수는 각 셀의 실제 전계로 선택하고 500kV/cm 경계를 분할했다. **peak 전계 자체가 650kV/cm를 넘으면 계산값을 보고하지 않는다.** Fig.3(b)는 원문 설명대로 국소·dead-space 없음이며 잡음 Fig.4의 3.6eV를 가져오지 않았다.

Fig.2(a)는 γ=1.5×10⁵cm⁻¹, Le=264nm/Lh=100nm를 사용한다. 이상 흡수 접촉(sinh) 경계는 원문에 확정되지 않은 수학적 한계 가정이다. 사용자가 reflecting(cosh) 한계와 비교할 수 있다. 같은 유효 확산 길이를 중성 구간에 적용하고, 공핍 구간 수집을 완전 수집으로 둔다. 20nm InGaAs 접촉층의 광학·표면 물성은 새로 만들지 않았다.

원문의 광량은 미확정이므로 절대 전류는 Fig.2(a) 0V 측정점으로 진폭을 보정했다. 이는 독립적인 절대 광전류 예측이 아니다. 보정점은 아래 비교 통계에서 제외한다. Iphoto≈Iprimary×M_boundary는 순수 경계 주입 근사이며, 공핍 구간에서 직접 생성된 쌍의 위치별 Mpair를 적분하지 않았다. 광생성이 99% front라는 사실만으로 수집된 광전류도 99% front라고 단정할 수 없다.

## 원문 표식 대조 결과

영상의 표식 반폭에 축·중심 판독 3픽셀을 더한 영역과 계산선의 교차로 판정했다. 빈 원의 색상 호가 red/green 선으로 끊긴 경우 x중심과 표식 크기만으로 합쳤다. 합성 데이터나 예측값으로 원문 좌표를 고르지 않았다. 판독 허용폭은 실험 오차 막대가 아니다.

| Figure | 시료 | 판독 범위 내 / 비교점 | 계산 불가점 포함 수 |
|---|---|---:|---:|
| 2a | P1 | 3/21 | 0 |
| 2a | N1 | 13/15 | 0 |
| 2b | P1 | 10/16 | 0 |
| 2b | N1 | 0/7 | 3 |
| 3b | P1 | 16/16 | 0 |
| 3b | N1 | 8/10 | 0 |

**전체 재현 성공 판정은 아니다.** Fig.3(b)의 P1 비교점은 판독 범위 내에 들었지만, 이것만으로 원문의 검은 RPL 선 전체 동등성을 증명하지 않는다. Fig.2(a) P1의 일차 수집/광전류 차이가 크다. N1의 높은 증배 구간은 차이가 남고 일부는 계수 유효 전계 범위 밖이다. 파라미터를 재피팅해 실패를 숨기지 않았다.

### Fig.2a

| 공통 계산창과 같은 코어의 결과 | 원문 |
|---|---|
| ![계산](../graph_validation/low-noise-attempt/fig2a.svg) | ![원문](../graph_validation/low-noise-attempt/fig2-source.png) |

### Fig.2b

| 공통 계산창과 같은 코어의 결과 | 원문 |
|---|---|
| ![계산](../graph_validation/low-noise-attempt/fig2b.svg) | ![원문](../graph_validation/low-noise-attempt/fig2-source.png) |

### Fig.3b

| 공통 계산창과 같은 코어의 결과 | 원문 |
|---|---|
| ![계산](../graph_validation/low-noise-attempt/fig3b.svg) | ![원문](../graph_validation/low-noise-attempt/fig3b-source.png) |

## 수치·입력 검증

새 local cell transfer는 균일장·순수/동일 계수 극한, 독립 미세 적분, 캐리어/좌표 반전과 대조했다. 공핍 전하 중성·전위 적분·C0 복원도 검사했다. 격자 세분화와 수집 적분 세분화를 검사하고 η가 [0,1] 밖이거나 미수렴이면 유효 결과로 반환하지 않는다. 0V 보정 기준도 결과와 같은 fine 격자를 사용한다. 재현 오차와 소프트웨어/수학 검사 통과는 구별한다.

입력 오류는 첫 해당 필드/묶음으로 **즉시 스크롤·포커스**하고 빨간 테두리와 `필수입니다` / `중복 작성 불가 또는 입력 방식 충돌입니다`를 표시한다. 접힌 항목은 펼치고, 수정하면 표시를 지운다. 빈 배열·중복 곡선명·C0/내장전위 충돌·그래프 축·파일 가져오기 오류도 공통 처리한다. 네트워크 실패를 물리 필드 오류로 표시하지 않는다.

재실행: `node research/new_papers_review/low_noise_attempt_run.mjs`, `node research/new_papers_review/publish_high_low_attempt_report.mjs`. 원문 추출 재실행은 `.venv/Scripts/python.exe research/new_papers_review/low_noise_attempt_extract.py`. 입력은 [조건부 프리셋](../graph_validation/low-noise-attempt-presets.json), 수치 오차는 [대조 JSON](low_noise_attempt_comparison.json), 원문 좌표는 [참조 JSON](low_noise_attempt_reference.json)에 있다.

전체 회귀 로그: [high-low-and-field-errors-full-tests.txt](../../artifacts/high-low-and-field-errors-full-tests.txt). 실제 브라우저 클릭/배치 시각 검증은 수행하지 않았다. 웹 모듈 DOM 상호작용·HTTP worker 계산과 렌더링한 과학 SVG를 검증했다. ZIP은 생성하지 않았다.

## 추가 자료 추적과 통합 확인

Very low noise Fig.3(a)의 Al0.85 비교선 참고문헌 [30]은 High Gain [16]과 같은 JLT 40, 4758–4764(2022) 논문이다. 향후 영상 계수 추출을 검토할 근거는 있지만 그 비교선에는 RA/DA 분기 표시가 없고 High Gain은 RA 시료다. 이를 확정된 재료 입력으로 자동 대입하지 않았다.

전체 회귀 테스트 **200/200 통과**. 기존 Figure와 이번 5개 항목을 포함한 23개 입력의 필드 왕복·HTTP 계산·원문 이미지 응답을 검사했다. 수집 확률 범위/적분 수렴, peak 전계 유효성, 0V fine 격자 보정과 비활성 입력 충돌을 함께 검사했다. 표시 결과 종류를 바꾸면 세로축 단위를 갱신하고 이전 단위의 축 범위를 비워 다시 지정하게 한다.
