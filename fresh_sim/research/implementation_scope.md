# 구현 우선 단계의 범위와 완료 기준

2026-11-03 사용자 지시: 기능별 기존 검증 문제를 기록하고, 허용 참고 논문의 방법을 먼저 구현한 뒤 검증용 논문을 일괄 평가한다. `FPA_SWIR_simulation_priorities.xlsx`는 사용하지 않는다. 기존 문제는 `validation/issues_by_feature.json`에 고정 기록했다.

구현할 기능은 기존 계획의 앞 여섯 범위다. **GaN full-band·방향별 밴드/포논 계산과 초기 hot-carrier quantum yield는 제외**한다. 논문에서 선택한 상수나 threshold 가정은 재료와 목적을 표시한다. 사용자 입력이 없는 PbS 상수를 자동 채우지 않는다.

| 기능 | 이번 구현 경로 | 논문 그래프와의 관계 |
|---|---|---|
| 전기장·전위·증배 영역 | 층별 ε와 명시적 전하에 대한 1D Poisson, 입력 field profile | 원문 low-photocurrent의 지정 배경장 계산 방식. 전체 Poisson–Fermi를 푼 것으로 부르지 않음 |
| 수송·증배·II 생성 | 주어진 μ/생성/주입과 고정장의 방향성 연속 수송; 국소 계수, 비국소 branching 별도 | 국소/비국소, primary/total current와 완전 수집 가정을 분리 |
| 비국소 경로·평균·분포 | integrated-work hard threshold, enabled hazard, deterministic recurrence, RPL | 위치별 h, survival, Me/Mh/Mpair 및 source의 recurrence/RPL 비교 방식 |
| 응답시간·F(M) | 사건별 이동과 planar Ramo 유도전하, 분포 moments, 종료·시간창 검사 | 고정장·주어진 drift speed 방식. 실제 측정 회로·트랩 응답으로 자동 등치하지 않음 |
| 에너지·냉각·수송 | 유효 포물선 밴드와 공급된 rate table의 event MC | 원문의 simple-MC 방식을 사용; full-band GaN 수치와 동일 모델인 것처럼 표시하지 않음 |
| α/β와 유효 범위 | 독립 전계 지수, bulk/enabled 정의·변환, 명시적 사용자 피팅·식별성 | 원문 계수 및 모델의 적용 조건 유지. fitted PbS 값의 유일성 주장 금지 |
| 다조건·II OFF/ON | 공통 배경의 switch 비교, 명시적 T/W/G/전압/속도 parameter sweep | source가 생략한 강도 의존 효과를 만들어내지 않음; 모델에 없는 T법칙을 자동 생성하지 않음 |

구현 검사에는 알려진 해석 극한, deterministic/MC 일치, 격자·표본·시간 해상도, 보존·잔차·경계/잘림 처리를 사용한다. 이 검사는 검증용 PbS 데이터를 맞추는 보정이 아니다.

원문에 완전한 형식이 없는 트랩·양자 터널링·접촉 주입·회로 모델을 임의로 만들어 '논문 방식 구현 완료'로 표시하지 않는다. 그러한 세부 사항은 source-supported closure와 구분한 명시적 미구현 영역으로 유지한다.

완료를 판단할 때 UI·MCP·CSV/JSON·그래프·수식 과정까지 연결됐는지 확인한다. 기능별 가정과 남은 범위를 기록하고 검증용 논문에 대한 새 피팅은 뒤로 미룬다. 원문 그래프와 같은 종류의 축·관측량을 출력하되, 다른 재료·누락 입력으로 같은 숫자까지 재현했다고 부르지 않는다.
