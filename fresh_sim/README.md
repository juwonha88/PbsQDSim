> GitHub 작업 인수인계와 최신 상태: [FRESH_SIM_HANDOFF.md](../FRESH_SIM_HANDOFF.md). 이전 UI·Figure 수 관련 설명은 인수인계와 최신 검증 기록을 우선 확인하세요.

# 논문 시뮬레이션 — 신규 구현

[원문 그래프 비교 검증](research/graph_validation/원문그래프_비교검증.md) · [현재 기능 안내](GUIDE-current.md)

공개 예제는 `로직참고용` 논문의 확인된 실제 물리값만 사용합니다. 완전한 입력을 확보하지 못한 기능에는 예제를 제공하지 않습니다. 합성 입력은 수치 테스트 내부에만 있습니다.

프로그램 실행: `start.cmd` 또는 `node server.mjs`, 접속: http://127.0.0.1:4317

기존 세 모듈 각각의 **논문 Figure 목록**에서 항목을 고르면 그 입력 폼의 파라미터와 그래프 종류·축 설정이 채워집니다. 기존 **계산 실행** 버튼을 눌러 같은 결과 자리에서 그래프를 확인하세요. 별도 Figure 계산 화면은 없습니다. 각 모듈에서 계산 가능한 항목만 표시하며 숫자·JSON을 수정해 재실행할 수 있습니다.

원문 비교 재실행: `검증실행.cmd` 또는 `node research/graph_validation/run_all.mjs`

[예제 출처와 수치 변환](research/paper_example_manifest.md) · [기존 PbS 검증 결과](validation/재현검증_결과.md)

계산 기능의 존재와 원문 그래프 재현 성공은 별개입니다. 최신 비교 문서의 개별 판정을 확인하세요. 이전 GUIDE-v0.2.md와 method_figures는 당시 기록이며, 그 조합 시나리오를 논문 재현 예제로 사용하지 않습니다. 배포 ZIP은 갱신하지 않았습니다.
