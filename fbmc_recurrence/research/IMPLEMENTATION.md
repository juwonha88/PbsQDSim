# 구현 범위와 개발 절차 이행 기록

> **1.2 최신:** 완료 기준을 구현 전에 `COMPLETION_CONTRACT.md`로 고정하고, 실제 판정·원문 그림·실행 패킷을 `COMPLETION_RESULTS.md`에 모았다. Γ 격자 검증 실패, 시간/통계 미수렴을 확인했다. source 적분 편향은 수정했지만 전체 물리 모델은 미완료다. 아래 초기판의 31개/미구현 기록은 당시 기록이다. 현재 개수는 acceptance-tests.txt를 따른다.

> **후속 구현:** 6번에 3D periodic E(k) full-band 연구 엔진과 직접 분기, 선택적 상태 커널→재귀를 추가했다. GaAs local-EPM/no-SOC 혼합 물성의 논문 그래프 재현은 미완료다. 최신 계약·사용법·한계는 `../FULLBAND_GUIDE.md`, 최신 자동 검사 로그는 `../artifacts/acceptance-tests.txt`를 따른다. 아래 31개 검사 및 full-band 미구현 서술은 초기 독립판의 역사 기록이다.

최종 자동 검사: **31개 통과, 실패 0개, 생략 0개**. 로그는 `artifacts/acceptance-tests.txt`다. 전하 부호 상쇄로 0이 나와도 자손 수 평균이 미수렴이면 최종 전하 평균을 승인하지 않는 검사도 포함했다.

## 적용한 루틴

사용자가 지정한 `fresh_sim/AGENTS.md`를 읽고, 사용자 후속 지시의 독립 실행 요구에 맞춰 이 폴더의 `AGENTS.md`에 절차를 구체화했다. 원문/기존 데이터는 보존하고, 구형 루트 backend/frontend를 읽거나 복사하지 않았다.

1. **근거:** GaN Part II Table II/식 (1)–(9), Fig.1/7 및 Dolgos 2012 Tables I–III/식 (9)–(17). GaN 100 nm는 수치 검산, Fig.7 80/88 V는 전계 판독에 조건부인 비교.
2. **계약:** SI 입력, 전계 지수와 질량 구분, enabled/bulk/rate 구분. `offspring-reward/v1`은 확률합·3P(II) 자손 수·도달 가능한 censoring·모델 식별자를 검사.
3. **코어 분리:** transport는 재귀 없이 데이터를 생성하고, kernel은 파일만으로 재귀를 계산한다. bridge는 두 엔진을 순서대로 호출한다. UI/MCP에는 과학식을 복제하지 않았다.
4. **보수적 이식:** 이전 검산 사본의 원본 SHA-256을 `migration_manifest.json`에 기록했다. 새 runtime은 ../fresh_sim import가 없고, source-component·커널 solver·phase 분리를 추가했다.
5. **수치:** 고정 GaN 기준·중간 단계·격자 변화·직접 선형해·II-off, 에너지 합, 비영 II 자손 수, censoring·초임계 미수렴 검사를 수행한다.
6. **연동:** worker 작업 한도/취소, HTTP, MCP, JSON 파일 왕복, 실행 당시 입력과 결과의 짝, 독립 폴더 복사 실행을 검사한다.
7. **사용자 문서:** GUIDE는 개념부터 실제 단계, TEST_GUIDE는 버튼과 기대 수치를 설명한다. 전문용어가 처음 등장할 때 괄호로 뜻을 설명했다.

## 구현된 실제 기능

| 기능 | 상태 |
|---|---|
| 별도 start.cmd/서버/자동 빈 포트/준비 후 브라우저 열기 | 구현 |
| GaN law 재귀 및 6개 편집 가능한 일반 입력 예제 | 구현 |
| 유효 포물선·균일전계 첫 사건 및 독립 직접 cascade | 구현, 재료/격자/커널 통계 검증 미완료 |
| 기대 자손/전하 커널 JSON 저장·불러오기 | 구현 |
| 수송과 별개의 커널 재귀/직접 선형해 비교 | 구현 |
| 같은 물리 모델의 직접 MC와 재귀 비교 | 구현, 통계적 동등성 인증은 미완료 |
| Dolgos 2012 GaAs rate·자손 에너지 근사 | 구현, 물성식 평가이며 수송 모델로 자동 적용하지 않음 |
| 필수 오류 위치 표시·입력/실행/CSV/SVG 저장 | 구현 |
| 실제 full-band 밴드/전이 엔진 | 미구현. 파라미터 사본을 넣었다고 구현됐다고 하지 않음 |
| 실제 PbS/FPA-S 예측, 새 MC의 비균일 전계·광생성 평균 | 미구현 |
| 시간 응답·noise·breakdown probability·jitter | 미구현 |

새 폴더와 사용 가능한 앱의 완성은 위 구현 범위에 한한다. 초기 연구 목표인 실제 FBMC/PbS 물리 모델까지 완료했다고 보고하지 않는다.

## UI 검사의 한계

DOM 이벤트를 통해 일반 폼 자동완성→직접 수정→Run→그래프, 오류 위치 표시, 탭별 초안, 파일→수송→커널→재귀를 검사했다. 실제 서버·worker·MCP와 폴더 분리 실행도 검사했다.

실제 브라우저 시각 검사는 시도했지만 browser host unavailable 후 Windows 도구가 현재 URL을 확인하지 못해 보안 정책으로 중단했다. 이를 우회하거나 실제 브라우저 검사 완료로 기록하지 않는다. 직접 확인 항목은 TEST_GUIDE에 있다.

## 근거 파일

- GaN 원문 조건 및 추출 좌표: `gan_source_extraction.json`. 비교 계산의 이전 기록: `gan_validation.json`.
- 코드 복사의 원본·사본 기록: `migration_manifest.json`.
- Dolgos 2012 원문: https://doi.org/10.1063/1.3699313 및 https://iis-people.ee.ethz.ch/~schenk/Dolgos2012_1.pdf. 이 앱에 PDF를 필수 실행 파일로 포함하지 않는다.
- 원문 PDF·누락 입력 감사의 로컬 연구 자료는 기존 `FBMC/`에 보존한다. 새 앱은 해당 폴더 없이 실행된다.
