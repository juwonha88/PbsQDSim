# 수송 MC · 재귀 연구실 — 독립 앱

**현재 GaAs 모델은 저에너지 Γ 격자 검증에 실패한 상태입니다.** [완성 판정·논문 비교·직접 실행법](research/COMPLETION_RESULTS.md)을 먼저 읽으세요. 계산 기능의 실행 성공과 원문 재현 성공을 구별합니다.

1. Node.js 22 이상이 있는 Windows에서 **start.cmd**를 실행합니다.
2. 새 브라우저의 예제를 선택하고 **계산 실행**을 누릅니다.
3. **test.cmd**로 자동 검사를 실행할 수 있습니다.

## 문서 안내

동료가 전체를 검토할 때는 **GUIDE → COMPLETION_RESULTS → TEST_GUIDE** 순서로 읽으세요. 수식·구현 근거를 감사할 때만 상세 문서를 추가로 읽으면 됩니다.

| 문서 | 역할 | 읽을 때 |
|---|---|---|
| [GUIDE](GUIDE.md) | 현재 8개 탭의 사용법·개념·결과 읽기 | 처음 사용하는 사람 |
| [COMPLETION_RESULTS](research/COMPLETION_RESULTS.md) | 현재 검증 판정·원문 비교·미완료 원인 | 테스트 전 한계 확인, 검토 결과 비교 |
| [TEST_GUIDE](TEST_GUIDE.md) | 조작 순서·기대 결과·오류 검사·보고 양식 | 앱을 실제로 테스트하는 사람 |
| [FULLBAND_GUIDE](FULLBAND_GUIDE.md) | 6~8번의 밴드·산란·분기·관측량 계산 상세 | 계산 과정을 더 알고 싶은 사람 |
| [MODEL_AUDIT](research/MODEL_AUDIT.md) | 논문과 구현의 수식·물성·가정 차이 | 과학적 근거를 검토하는 사람 |
| [COMPLETION_CONTRACT](research/COMPLETION_CONTRACT.md) | 구현 전 고정한 C1~C9 완성 기준 | 검증 기준을 검토하는 사람 |
| [혼합막 자료 요청·적용 판정](research/material_requirements/README.md) | FPA-S/PbS:P3HT:N2200의 필요 물성·측정법·네이처 논문 입력 부족·명시적 가정 시연 | 실험 담당자와 실제 재료 적용을 준비하는 사람 |
| [IMPLEMENTATION](research/IMPLEMENTATION.md) | 개발 단계의 기록과 당시 검증 범위 | 개발 이력이 필요한 사람. 현재 판정은 COMPLETION_RESULTS 우선 |

자동 테스트의 최신 실행 결과는 [검사 로그](artifacts/acceptance-tests.txt)에서 확인합니다. 로그의 통과 개수와 물리 모델 검증 판정은 서로 다릅니다. 연구 기록·원문·수치 증거는 보존하며 일반 사용 설명서와 구분합니다.

원문법칙 재귀, 유효 수송 MC, 커널 파일 재귀, 연결 비교와 논문 물성식이 실행됩니다. **6번은 3D E(k) 수송·분기와 커널 재귀, 7번은 첫 II 공간 계수, 8번은 bulk v(E)·에너지와 전계 스캔**입니다. 기존 fresh_sim은 필요하지 않습니다. GaAs local-EPM 혼합 물성은 검증 실패 항목이 남아 있으며 실제 PbS 예측은 제공하지 않습니다. 유효질량 모델로 자동 대체하지 않습니다.

설치 없는 실행파일 패키지/ZIP을 만든 상태는 아닙니다. 현재는 Node 런타임을 사용하는 소스 앱입니다.
