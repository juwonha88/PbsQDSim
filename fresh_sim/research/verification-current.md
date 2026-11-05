# 통합 점검 · 2026-11-03

## 기존 1·2·3 화면에 Figure 자동 완성 연결

- `node --test tests/*.test.mjs`: **164/164 통과**. 출력: `artifacts/test-native-figure-integration.txt`. 후속 폼·그래프 검사는 `artifacts/test-native-workspaces.txt` 4/4 통과.
- 별도 Figure 계산 화면·JS/CSS를 제거. 기존 local/path/advanced 모듈 각각의 입력 자리에서 목록을 펼침. 해당 모듈이 계산할 수 있는 6/1/1개 항목만 표시.
- 8개 전부 HTTP→worker→현재 코어로 실행. 96V 고해상도 recurrence 포함. 저장된 문서 계산 결과를 재생하지 않음.
- 원래 app/path/advanced 모듈의 DOM 이벤트 검사: 목록 버튼·자동 채움·탭/축 선택·기존 실행 버튼·같은 결과/계산 과정 영역·수정 후 재실행 확인. 선택만으로 계산하지 않음. 기존 local 수동 입력 복원도 검사.
- path는 원래 `model:path` 실행을 유지하고 PDF 표시만 signed μm/μm⁻¹로 설정. CDF는 기존 표시를 유지. 잘못된 로그축 범위는 실행 전에 거부.
- 실제 브라우저 렌더링/클릭 검증은 수행하지 않음. DOM 상호작용과 실제 HTTP/worker 실행 검사는 분리해 수행.

## 아래는 계산 코어 추가 당시의 점검 기록

- `node --test tests/*.test.mjs`: **158/158 통과**, 실패·skip 0. 원시 출력: `artifacts/test-latest.txt`.
- 공개 예제: 계수·경로·계수 sweep만 제공. 원문 파일 SHA-256 및 manifest 물리값 일치 검사 통과. 공개 경로 입력에는 소자 폭·MC 횟수·속도를 추가하지 않음.
- DD: SG 평형·Poisson 이동/트랩 전하·연속 방정식·접촉·잔차·미수렴 상태·전계 및 온도 물성 평가 검사.
- 광학/포토다이오드: 광자 보존, dual-cell 생성률, 면적 변환, 암전류 차감, 일차 전류 누락/선택 및 정규화 검사.
- 시간/회로: 독립적인 backward Euler RC 해와 비교, 전도·변위 단자 전류 연속성, 트랩 점유율 기억, 실패 뒤 관측 누락 검사. 합성 입력은 테스트 내부에 한정.
- HTTP: 재시작한 4317 서버의 `/api/models`, `/api/examples`, `/api/example-info` 200 확인. 실제 논문 계수 입력을 `/api/run`으로 실행해 200 및 유한 α 확인.
- UI: 4개 모듈 구문 검사 및 공개 출처 로딩 테스트 통과. 실제 브라우저 렌더링·클릭 검증은 환경 제한으로 수행하지 못함.
- 원문 입력으로 만든 `paper_example_results/paper_coefficients_and_path.png`를 시각 확인. 이는 계수식/hard-threshold 근사 평가이며 원문 full-band 분포 재현 판정이 아님.

PbS 검증용 논문은 이번 작업에서 재피팅·일괄 재검증하지 않았습니다. 과거 실패와 자료 불일치 기록은 유지합니다. DD의 비축퇴 균일 밴드 closure, Beer–Lambert 광학, 유한 교환 접촉 및 외부 RC는 문서화한 수학적 확장이며 원문 TCAD/full-band와 동등하지 않습니다. ZIP은 생성·갱신하지 않았습니다.
