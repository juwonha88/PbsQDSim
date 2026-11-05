# dft 작업 진입점

현재 개발 대상은 `fresh_sim/`이다. 작업 전 [FRESH_SIM_HANDOFF.md](FRESH_SIM_HANDOFF.md)와 [fresh_sim/AGENTS.md](fresh_sim/AGENTS.md)를 읽는다.

- 최상위 `backend/`, `frontend/`, `scripts/`, `start-dev.cmd`, `start-dft.cmd` 등은 이전 구현이다. 새 시뮬레이터의 근거 또는 재사용 대상으로 취급하지 않는다.
- 과학적 근거는 사용자가 허용한 논문·데이터와 그 출처를 기록한 fresh_sim 자료로 제한한다. 새논문 폴더는 후속 대화에서 추가로 허용되었다.
- Figure 프리셋은 일반 입력 폼을 채우고 같은 계산 파이프라인을 사용해야 한다. 별도 계산이나 결과 데이터 재생으로 재현 성공을 주장하지 않는다.
- 구현 테스트 통과, 수식 동등성, 원문 그래프 재현, 물리적 예측 타당성을 구분한다. 미재현·조건부·참조선 전용 상태를 숨기지 않는다.
- ZIP 제작은 사용자가 요청할 때만 한다. 원문과 기존 기록은 보존한다.
