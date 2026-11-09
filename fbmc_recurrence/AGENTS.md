# 독립 수송·재귀 연구 앱

- 후속 작업 전 `research/COMPLETION_CONTRACT.md`, `COMPLETION_RESULTS.md`, `MODEL_AUDIT.md`를 읽는다. 현재 Γ 검증은 실패다. `core/validation-status.mjs`의 실패를 실행 증거 없이 성공으로 바꾸지 않는다. 확보된 자료의 미구현과 실제 미확보 자료를 구별한다.

- 사용자 승인한 독립 개발 대상이다. 기존 fresh_sim을 실행하거나 import해서 동작하지 않는다.
- 절차: 출처 확인 → 수식·단위·조건 계약 → 코어 → 독립 검산·오류 검사 → UI/HTTP/취소/독립 실행 → 쉬운 설명서 갱신.
- 과학 근거: FBMC/ 지정 논문 및 사용자가 후속 승인한 조사 자료. 다른 재료 값을 섞거나 필수 값을 1로 자동 채우지 않는다.
- 원문법칙·유효 MC·full-band를 구분한다. full-band 엔진/데이터·실제 PbS 검증이 없으면 명시한다.
- 예제는 일반 입력을 채우고 동일 코어를 실행한다. 저장된 계산값을 재생하여 재현이라고 주장하지 않는다.
- 기존 검산 코드는 research/migration_manifest.json에 원본 해시를 기록한 복사본만 사용한다. 루트 구형 backend/frontend는 재사용하지 않는다.
- 수송, 기대 자손 커널, 재귀 엔진을 분리한다. 파일 계약·단위·확률합·세 자손·censoring·calibration 정보를 검사한다.
- source-component 검사, 수치 회귀, MC 통계, 논문 그래프, 실제 재료 검증을 구별한다. 중단된 시행을 정상 탈출로 정규화하지 않는다.
- 코드 수정 후 관련 검사를 실행하고, 앱 분리 smoke test와 사용자 설명서를 실제 기능에 맞춘다. ZIP·commit·push는 요청 시만 한다.
