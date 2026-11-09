# fresh_sim 인수인계 — GitHub 작업자용

> **FBMC 문서 안내:** 독립 앱의 현재 사용·개념 설명은 [GUIDE](fbmc_recurrence/GUIDE.md)(8개 탭 전체), 직접 검사는 [TEST_GUIDE](fbmc_recurrence/TEST_GUIDE.md), 현재 물리 검증 판정은 [COMPLETION_RESULTS](fbmc_recurrence/research/COMPLETION_RESULTS.md), 수송 계산 상세는 [FULLBAND_GUIDE](fbmc_recurrence/FULLBAND_GUIDE.md)다. [README](fbmc_recurrence/README.md)에 문서별 역할이 있다. 아래 시점별 기록은 개발 이력이며 현재 기능·검증 상태의 안내로 사용하지 않는다.

> **최신 1.2 검증 결과:** `fbmc_recurrence/research/COMPLETION_RESULTS.md`가 단일 진입점이다. 구현 전에 C1~C9 조건을 고정했다. 7번 첫 II 공간 계수·8번 bulk 및 전계 스캔, source 첫 비행 적분, 실패 행/CSV 보존을 추가했다. **N7/9/13 Γ 격자 속도 검증 실패를 실제로 확인했으며 전체 완료가 아니다.** 원문 SOC/nonlocal/저에너지 연결·일반 자손 투영·논문 재현은 남아 있다. S22·S23 원문과 수치/그림/실행 패킷을 추가했다. 아래 시점별 기록보다 최신 판정이 우선한다.

> **2026-11-09 full-band 후속 구현:** 독립 앱 `fbmc_recurrence/start.cmd`의 **6번**에 3D E(k) local-EPM 수송·포논 산란·II 직접 분기·선택적 커널 재귀를 추가했다. `FULLBAND_GUIDE.md`가 최신 계산 설명이다. GaAs no-SOC 혼합 물성의 수치/기전 검사이며 **논문 그래프 재현 및 PbS 검증은 미완료**다. `FBMC/` 근거·계획도 이제 Git 범위에 포함하며 새 논문은 `FBMC/research_questions/sources/S18_Dolgos_2012_random_k.pdf`에 있다. 아래의 full-band 미구현·FBMC Git 제외 설명은 이전 시점 기록이다. ZIP은 만들지 않았다.

> **독립 앱 구현:** `fbmc_recurrence/start.cmd`가 별도 서버/포트에서 실행하는 연구 앱이다. 원문 재귀, 균일전계 유효 MC, 커널 파일 재귀, 연결 비교, Dolgos 2012 물성식을 제공한다. 실제 full-band 엔진과 검증된 PbS 모델은 미구현으로 명시한다. 기존 fresh_sim 4번은 보존했다. 독립 앱 개발 절차·완료 범위는 `fbmc_recurrence/AGENTS.md`, 쉬운 사용법은 `GUIDE.md`, 직접 검사 절차는 `TEST_GUIDE.md`, 검사 로그는 `artifacts/acceptance-tests.txt`에 있다. 이 폴더를 별도 위치로 복사해 기존 앱 없이 실행하는 검사를 포함한다.

> **2026-11-09 최신 요구:** 사용자는 최종 FBMC·재귀를 `fresh_sim`과 분리해 실행하도록 지시했다. 기존 4번은 검산용으로 유지하고, 새 독립 프로그램의 수송/재귀/데이터 연결을 분리한다. 아직 독립 앱을 완성·이동한 것은 아니다. 누락 입력 감사, 새 Dolgos 2012 자료, 기준 연구와 분리 설계는 [로컬 통합 계획](FBMC/FBMC_통합계획_근거검토.md)의 맨 위 최신 절에 있다. 추가 근거 후보를 연구했을 뿐 기존 앱 예제의 물성·계산 코어는 이번 조사에서 변경하지 않았다. 해당 FBMC 연구 파일은 기존 Git 제외 규칙 때문에 원격에 있다고 가정하지 않는다.

> **4번 예제 목록 추가:** `web/branching-presets.mjs`의 `branchingExamples()`가 검산 4종과 GaN Part II Fig.1/7의 80·88 V 원문 전계 조건 2종을 제공한다. 예제 선택은 일반 필드만 채우며 기존 Run·worker·core로 다시 계산한다. 물리 출처는 사용자 재확인에 따라 `FBMC/` PDF만 사용했다. `research/branching_examples/README.md`, 원본 SHA-256·추출 좌표의 `source_extraction.json`, `validation.json`을 확인한다. 모두 law 경로이고 full-band/유효 MC 재료 예제로 오인하지 않는다. Part I·SPAD 및 GaN 96 V 제외 이유는 UI/문서에 표시한다.

> **화면 분리 반영:** 수송 MC·재귀 증배는 별도 **4번** 화면이다. 3번 모델 목록·GaN 검산 버튼에서 분리하고, 4번에 독립 입력·결과·내보내기·실행·중단 상태를 둔다. `web/advanced.mjs`의 공통 렌더러가 서로 다른 DOM ID와 독립 상태로 3번 및 4번을 만든다. 계산 코어와 JSON 계약은 그대로이며, 기존 branching JSON은 4번에서 불러온다.

> **2026-11-06 추가:** 신규 `branching` 모듈의 코드와 설명서는 `fresh_sim/`에 있다. [BRANCHING_GUIDE.md](fresh_sim/BRANCHING_GUIDE.md)가 실행법·계산 순서·현 한계의 진입점이다. `core/branching.mjs`는 GaN 원문법칙 재귀, `core/branching-transport.mjs`는 균일전계 유효 수송 MC→커널→전하 재귀→독립 직접 MC, `core/branching-kernel.mjs`는 공통 대수다. full-band는 미구현이며 MC 상태 격자·커널 통계의 동등성 인증 및 실험 재현을 주장하지 않는다. 근거 계획은 로컬 `FBMC/FBMC_통합계획_근거검토.md`이고, `FBMC/`는 현재 Git 제외 대상이므로 GitHub에 업로드되었다고 가정하면 안 된다. 이번 변경은 로컬 작업이며 ZIP·commit·push를 새로 수행하지 않았다. 아래 과거 상태와 구별한다.

> 저장소 정리 후 상태: GitHub에는 `fresh_sim/`, `검증용 논문과 데이터/`, `로직참고용/`과 아래에 설명한 요구사항·시각 참고·인수인계 개별 파일만 남긴다. 구형 최상위 코드와 기타 파일은 Git 추적에서 제거했으며 원래 PC에는 보존한다. 원격은 `https://github.com/juwonha88/PbsQDSim.git`, 기본 브랜치는 `main`이다. 아래 최초 작성 시점의 Git 미연결 설명은 역사 기록이다. 제외된 파일은 과거 커밋에는 남아 있다.

작성 기준: 2026-11-05, `dft` 로컬 작업 상태. 이 문서는 대화의 주요 요구사항, 현재 코드 진입점, 검증 수준과 남은 문제를 함께 전달한다. 이후 코드 변경 시 관련 절도 갱신한다.

## 1. 먼저 알아야 할 것

현재 프로그램은 **`fresh_sim/`** 이다. `dft` 최상위의 동명 분야 프로그램은 이전 구현이며, 수식 오류가 있었기 때문에 사용자는 처음부터 보수적으로 다시 구현하도록 지시했다. 최상위 `backend/`, `frontend/`를 현재 앱으로 오인하지 않는다.

목표는 매개변수를 입력하고 계산을 실행하면 수치·그래프·계산 근거를 얻는 논문 연구용 시뮬레이터다. 논문 검증은 제품의 별도 계산 기능이 아니라 동일한 일반 계산 기능의 유효성을 확인하는 절차다.

사용자가 요구한 Figure 흐름은 **기존 1·2·3 입력창에서 Figure 선택 → 해당 매개변수·그래프 종류·축 설정 자동 입력 → 기존 계산 실행 버튼 → 결과 표시**다. Figure를 선택하지 않아도 같은 조작과 계산이 가능해야 한다. Figure 전용 숨은 엔진이나 논문 데이터를 그대로 그리는 우회로를 만들면 안 된다.

Git은 `dft/.git`에 `main` 브랜치로 초기화한 상태다. 아직 최초 커밋·원격 저장소 설정·push는 하지 않았다. GitHub 저장소 URL과 공개 범위는 정해지지 않았다. 이 문서는 업로드 완료를 의미하지 않는다.

## 2. 파일·폴더 관계와 보존 범위

| 위치 | 역할 / 처리 |
|---|---|
| `fresh_sim/` | 현재 소스·웹 UI·테스트·연구 기록·신규 논문. 개발의 중심 |
| `로직참고용/` | 최초 구현 수식·계산 방법의 원문 PDF 5개. 과학 근거로 보존 |
| `검증용 논문과 데이터/` | PbS QD 원문·보충자료·실험 XLSX. 최신 재평가 테스트가 원본 해시를 확인하므로 함께 보존 |
| `우선순위정리.md` | 요구 산출물 목록. **가장 아래 두 행은 사용자 지시로 제외** |
| `시뮬레이션_MCP_Agent_작업계획.md` | 초기 계획. 이 문서에서 다시 가리키는 다른 구형 파일까지 사용 허가된 것은 아님 |
| `바라는 그래프.png`, `바라는 그래프2.png`, `바라는 그래프3.png` | 사용자 희망 그래프의 시각적 참고. 수식·물성 출처로 쓰지 않음 |
| `스크린샷 2026-11-03 231626.png`, `KakaoTalk_20261103_143838388.png` | 이전 UI 요구와 수식 오류의 맥락을 보여 주는 참고 이미지 |
| `FRESH_SIM_HANDOFF.md`, `AGENTS.md`, `.gitignore` | 현재 인수인계·작업 경계·Git 제외 규칙 |
| `fresh_sim/artifacts/` | 테스트 로그와 확인 산출물. `runs/`는 실행마다 생성되는 로컬 결과 |
| `fresh_sim/distribution/`, `fresh_sim.zip` | 과거 공유용 패키지. 최신 구현과 다를 수 있으며 Git에서 제외 |
| 최상위 `backend/`, `frontend/`, `analysis/`, `data/`, `scripts/`, `tools/`, `output/` 등 | 구형 구현 또는 기타 작업물. 현재 fresh_sim 구현 근거로 사용하지 않음 |
| `FPA_SWIR_simulation_priorities.xlsx` | 사용자가 명시적으로 무시하라고 한 자료. 요구사항 기준이 아님 |

최상위에 따로 놓인 PDF·XLSX 복사본보다 위의 지정 폴더를 정본으로 취급한다. 원문 파일명과 해시는 검증 기록에 연결되어 있으므로 임의 정리·이름 변경을 피한다. `새논문`은 최초 제한 이후 사용자가 명시적으로 추가 허용한 자료다.

## 3. 실행과 테스트

Node.js 22 이상이 필요하다. 현재 런타임은 Node 내장 모듈을 쓰며 `package.json`에 외부 npm 런타임 의존성이 없다. Python은 논문 추출·감사 스크립트용이며 웹 앱 실행의 필수 조건은 아니다.

```powershell
cd fresh_sim
node server.mjs
# Windows에서는 .\start.cmd 로 브라우저와 서버 실행 가능
# 접속: http://127.0.0.1:4317
npm test
node mcp.mjs
```

`PORT` 환경변수로 서버 포트를 지정할 수 있다. MCP는 stdio 방식이다. 프로토콜 stdout에 일반 디버그 로그를 섞지 않는다. `.cmd` 실행기는 Windows 전용이며 Node 진입점은 다른 OS에서도 사용할 수 있다. 다만 아래의 원본 데이터 절대경로 문제를 먼저 해결해야 전체 테스트를 다른 컴퓨터에서 돌릴 수 있다.

원문 그래프 검증 재실행:

```powershell
node research/graph_validation/run_all.mjs
# 또는 .\검증실행.cmd
```

신규 논문 검증은 별도 연구 스크립트들도 사용한다. `research/new_papers_review/`의 `run_validation.mjs`, `mqw_evaluate_next.mjs`, `mqw_noise_followup.mjs`, `low_noise_attempt_run.mjs`와 각 publish 스크립트의 입력·출력을 먼저 읽는다. 하나의 명령이 모든 논문의 모든 검증을 대표하지 않는다. Python 스크립트를 재실행할 때 필요한 패키지는 해당 import를 확인해 설치하며, 기존 `.venv`나 `.pdf_runtime`를 공유 런타임으로 간주하지 않는다.

현재 마지막 저장된 전체 테스트 결과는 **202개 통과, 실패 0, 생략 0, 약 74.6초**다. 근거는 `fresh_sim/artifacts/advanced-ui-validation-reassessment-tests.txt`다. 이는 직전 구현에 대한 기록이며, 이 인수인계 작성 시 전체 계산 테스트를 새로 돌렸다는 뜻은 아니다.

실제 브라우저에서 모든 상호작용을 확인한 상태는 아니다. 마지막 Computer Use 시도는 URL 확인 불가로 차단되어 클릭 검증을 진행하지 못했다. DOM 하네스·HTTP·계산 테스트와 실제 브라우저 QA를 구분한다.

## 4. 코드 지도

| 파일 / 폴더 | 책임 |
|---|---|
| `server.mjs` | 로컬 HTTP 서버, 정적 UI, 모델·예제·Figure·계산 API |
| `service.mjs` | 공통 계산 dispatch, 입력/구현 해시, 계산 결과·trace·실행 기록 |
| `jobs.mjs`, `worker.mjs` | 긴 계산의 worker 실행과 취소 |
| `mcp.mjs` | 동일 service를 사용하는 MCP 진입점 |
| `core/` | 물리·수치 계산의 유일한 구현 위치 |
| `paper-figures.mjs` | 연구 산출물로부터 Figure 목록 구성, 원문 이미지 경로 연결 |
| `examples.mjs` | 출처가 확인된 일반 예제. Figure 전체 목록과는 별개 |
| `web/index.html`, `style.css` | 공통 화면 골격과 스타일 |
| `web/app.mjs`, `path.mjs`, `advanced.mjs` | 1번 전계/증배, 2번 이온화 이동거리, 3번 확장 계산 |
| `web/native-figures.mjs` | 공통 Figure 선택·일반 모드 매핑·그래프 설정 |
| `web/structured-inputs.mjs` | 확장 계산 구조화 폼, 배열/중첩 입력, JSON 조립·검증 |
| `web/input-errors.mjs` | 필드 경로별 오류 표시·펼치기·이동·포커스 |
| `tests/`, `tests/fixtures/` | Node 테스트 및 DOM/수치 하네스 |
| `research/` | 출처, 계약, 비교 그래프, 추출 데이터, 감사 스크립트와 판정 |
| `validation/` | 초기 PbS 검증 결과 등 역사 기록 |
| `portable/build.mjs` | 요청 시 Windows 공유 패키지 생성. 일상 기능 작업 때 실행하지 않음 |

`core/`의 주요 영역은 coefficients/local/path/nonlocal, device/coupled/dd, optics/photodiode, transient/circuit/contacts/conditions/energy, analysis, paper-figure/uniform-gain/depletion-apd다. UI와 MCP에서 같은 수식을 다시 구현하지 않는다.

`service.mjs`의 원문 목록은 최초 두 원본 폴더를 조사하며, 신규 논문 전체를 자동 등록하는 일반 라이브러리는 아니다. 신규 논문 근거는 해당 연구 기록과 Figure 메타데이터도 함께 확인한다.

## 5. 계산 모델의 실제 범위

- 이온화 계수의 일반형은 `α(E)=A exp[-(Ecrit/E)^m]`이며 전자·정공 지수는 독립적이다. `m=1`로 축약하는 것은 해당 원문·모델이 그렇게 정한 경우만 허용한다.
- 국소 증배·잡음, 경계/분포 주입의 균일 전계 계산, shifted-exponential 경로와 Monte Carlo, 비국소 hard-threshold/equal-reset 모델이 있다.
- 소자 전계는 고정 전하 Poisson 및 drift, 결합 계산과 1D drift-diffusion을 포함한다. DD는 Boltzmann·균일 밴드·Scharfetter–Gummel 범위이며 논문 ATLAS의 Fermi·이종접합·터널링을 대체하지 않는다.
- 광학은 비간섭 Beer–Lambert 계열, 광응답은 동일 격자 optical generation과 dark/light DD 연결이다. 과도·회로·트랩·유한 접촉 교환 및 표 기반 조건 입력도 있다.
- 에너지 수송은 유효 포물선 모델이다. full-band Monte Carlo를 구현한 것으로 주장하지 않는다. 사용자는 full-band 재현 한계 자체는 수용했다.
- `uniform-gain.mjs`는 MQW 원문 국소식에 따른 균일 전계 생성 평균 계산이다. 원문의 모든 RPL 결과와 동일한 것은 아니다.
- `depletion-apd.mjs`는 Al0.75 실험에 대해 급격한 동종접합·유한 cladding·p 배경농도를 둔 조건부 모델이다. C0 또는 명시 Ubi, 구간별 이온화 계수, gain/collection 적분·세분화·유효 전계 가드를 사용한다. PbS용 일반 모델이나 원문 TCAD 재현이 아니다.

이 마지막 모델은 0V 광전류로 I0를 보정하고 중성영역 이상 접촉 조건 등을 명시적으로 사용한다. 광학 흡수·이동도·수명·광파워를 임의 생성해서 측정 I–V를 맞춘 모델로 설명하지 않는다. 유효 범위 밖은 값을 강제로 이어 그리지 않는다.

## 6. 입력창의 유지해야 할 규칙

확장 계산도 1·2번과 같은 입력창 형태로 정렬했다. 매개변수 폼의 상태가 계산 입력의 정본이고, 수집한 값으로 JSON을 만든다. JSON 미리보기는 읽기 전용이다. 가져오기/내보내기는 가능하더라도 JSON 직접 편집이 필수인 흐름으로 되돌리지 않는다.

- Figure는 같은 일반 폼을 채운다. 선택 해제는 현재 값을 보존하고 Figure 출처 연결만 해제한다. 모드별 입력 초안도 보존한다.
- 중첩 객체, 행/벡터, optional/null, 계수 law, 중첩 모델을 필드로 조작한다. `0`, `false`, 빈칸, `null`을 섞지 않는다.
- 잘못된 필수·중복 입력은 계산 시작 시 해당 필드로 이동하고, 접힌 영역을 열고, 빨간 테두리와 설명을 표시한다. 수정 시 오류를 해제한다. 네트워크 오류를 임의 필드 오류로 표시하지 않는다.
- sweep의 축 방식과 cases 방식, conditions의 point와 points 등 서로 배타적인 입력은 동시에 받지 않는다.
- DD의 이동도 배열/표, 이온화 배열/law/표 등은 유일한 활성 출처가 있어야 한다. coupled에서 소자가 파생하는 전계·속도, photodiode에서 optics가 파생하는 generation 등을 중복 지정하지 않는다.
- depletion APD에서 C0 기반 Ubi와 직접 Ubi는 배타적이다. gain-only에는 불필요한 광수집 필드를 보내지 않는다. 관측량 변경 시 축 단위·범위도 일치시킨다.
- 경로 계산의 MC를 끄면 이전 MC 값은 요청에서 제외한다. 켜면 W/trials/seed/maxEvents 등 필수 조건을 검사한다.
- 엄격한 JSON 중복 키 검사, 알 수 없는 필드 처리, 노드/셀 배열 길이, 좌표 증가, 계산 작업량 제한을 유지한다.

최근 수정은 확장 계산의 폭·버튼·fieldset·입력 높이·라벨·실행 영역을 1·2번과 맞추고 내부 스크롤/겹친 카드 표현을 줄인 것이다. 이 UI 수정으로 과학 코어를 변경하지 않았다.

## 7. Figure 목록의 현황과 판정 해석

현재 조사 목록은 총 70개이고 **실행 가능한 프리셋은 23개**다. `available`은 실행할 수 있다는 뜻이다. 원문 곡선 전체를 정확히 재현했다는 뜻이 아니며, 각 항목의 notes/scope/validationStatus와 비교 문서가 우선한다.

| 묶음 | 실행 가능 항목 | 주의할 점 |
|---|---|---|
| 최초 로직 논문 | GaN I Fig11/12, review Fig5a, InAs Fig7/9/10, GaN II Fig6/7: 8개 | 일부 원문 차이·누락 조건이 남음 |
| 신규 계수 | MQW Fig6의 QW05/20/40/54/63: 5개, Al075 Fig3 low/high: 2개 | 계수 피팅 곡선 범위. 전체 소자 응답 재현이 아님 |
| MQW 후속 | Fig6c, Fig5 electron, Fig5 mixed: 3개 | 국소 균일 전계식. RPL 모든 곡선과 동등하다고 하지 않음 |
| HighGain | Fig2(e), Fig3(e): 2개 | McIntyre 비교 참조선 전용. 측정 PIN/SACM 잡음 재현이 아님 |
| Very low noise 후속 | Fig2(a), Fig2(b), Fig3(b): 3개 | 조건부 시도, **미재현 상태**. 일반 프리셋처럼 성공으로 표시하면 안 됨 |

최초 로직 논문도 예를 들어 GaN I 전자 ΓA 차이 약 6.5%, GaN II 경로 인쇄 임계거리 8.75nm와 원문 피크 부근의 불일치, InAs의 nominal width 근사 등 기록된 한계가 있다. GaN II 증배는 원문 E(x)의 80/88/96V 조건을 쓰며 높은 격자는 시간이 걸린다.

MQW 후속 원문 표식 비교는 Fig6c 27/27, Fig5 electron 28/28, mixed 23/23로 기록되지만 해당 수치가 전체 논문의 모든 데이터 성공을 의미하지 않는다. HighGain 참조선 비교는 37/37, 17/17이며 참조식 수준의 검증이다.

Very low noise의 기록된 비교: Fig3b P1 16/16, N1 8/10; Fig2a P1 3/21, N1 13/15; Fig2b P1 10/16, N1 0/7 및 유효 전계 밖 3점. 일부 표식 통과를 근거로 전체 측정 곡선 재현을 선언하면 안 된다.

프리셋 원본은 `research/graph_validation/`의 기본 목록과 `new-paper-presets.json`, `mqw-next-presets.json`, `high-gain-reference-presets.json`, `low-noise-attempt-presets.json` 등이다. 원문 크롭·출력 이미지·JSON은 실제 UI 및 비교 문서의 의존성이므로 `research` 전체를 생성물이라 보고 제외하지 않는다.

## 8. 원문과 검증 문서 읽기 순서

1. `research/입력폼_통합_검증.md`, `research/unified_input_dependency_audit.md`: 최신 입력폼 구조와 의존성.
2. `research/graph_validation/원문그래프_비교검증.md`, `figure_inventory.md/json`, `summary.json`: 원문과 계산 결과를 좌우 비교한 기본 기록.
3. `research/new_papers_review/새논문_재현가능성_평가.md`: 신규 논문 최초 평가. 후속 수정 안내도 읽는다.
4. 같은 폴더의 `MQW_추가구현_검증.md`, `HighGain_보충자료_VeryLowNoise_Fig2_재평가.md`, `HighGain_VeryLowNoise_시도결과.md`: 이후 구현·시도 및 한계.
5. `research/validation_reassessment/검증용논문_재현가능성_재검토.md`, `검증용논문_물리모델_독립재평가.md`: PbS 검증 자료 재검토.
6. `research/equations.md`, `nonlocal_contract.md`, `device_contract.md`, `energy_contract.md`, `dd_contract.md`, `optics_contract.md`, `contact_contract.md`: 수식과 모델 계약.
7. `research/paper_example_manifest.json/.md`, `paper-examples.mjs`: 공개 일반 예제의 출처와 변환.

`README.md`, `GUIDE-current.md`, `GUIDE-v0.2.md`, `research/method_figures/`, 초기 `validation/`에는 이전 단계 설명이 남아 있다. 특히 8개 Figure만 있다는 설명, JSON 직접 수정, Figure 해제 시 초기값 복원 등은 현재 동작과 다를 수 있다. 현재 코드·최신 검증 기록·이 인수인계의 차이를 먼저 조사한다. 과거 문서와 데이터를 맞추려고 코드를 되돌리지 않는다.

## 9. 논문별 과학적 근거와 미해결점

`로직참고용/`의 원문은 Full band Monte Carlo modeling of impact ionization, Impact Ionization in InAs Electron Avalanche Photodiodes, Nonlocal impact ionization and avalanche multiplication, GaN Theory Part I/II의 5편이다. full-band 원문의 일부 식을 사용했다고 full-band 수송 전체를 구현한 것이 되지는 않는다.

`fresh_sim/새논문/`에는 HighGain 본문·보충자료, Very low excess noise 본문, MQW 본문·보충자료의 총 5 PDF가 있다. HighGain 파일명의 `1550 nm`에는 일반 공백과 다른 thin space가 들어 있다. 문자열로 파일명을 재작성하지 말고 실제 경로를 확인한다.

- HighGain DOI: `10.1364/OPTICA.476963`. 보충자료는 표지 2쪽과 Table S1 중심이며 PIN1–5 정보가 있다. 실제 SACM 층별 전계·필요한 Al0.85 계수 전체를 해결해 주지는 않는다.
- Very low noise DOI: `10.1364/OE.500169`. Al0.75의 구간별 계수 및 유효 범위를 유지한다. HighGain의 Al0.85와 혼용하지 않는다. 인용 논문이 같다는 이유만으로 RA/DA 구조·계수를 대응시키지 않는다.
- MQW DOI: `10.1021/acsphotonics.4c01343`. 현재 확장된 것은 국소 계수·비율·균일 전계 생성 평균 쪽이다. 사용자가 관심을 보인 Fig4/5/6c/7을 모두 완전 재현한 상태는 아니다. Fig5/6c 후속 기록과 최초 평가의 나머지 장애요인을 구분한다.

`검증용 논문과 데이터/`는 PbS QD Nature Nanotechnology 논문 본문 11쪽·보충 50쪽 및 XLSX 4개, 총 19 sheet다. DOI는 `10.1038/s41565-024-01831-x`, 제목은 Ultrahigh-gain colloidal quantum dot infrared avalanche photodetectors다. PDF 두 개를 서로 독립적인 두 논문으로 해석하지 않는다.

이 PbS 데이터에 대해 최신 검토에서 새로 성공 프리셋을 추가하지 않았다. 현재 DD와 원문의 2D ATLAS/Fermi/이종접합/Onsager/PF/BTBT/TAT/Selberherr/COMSOL/DFT/hopping 범위가 다르고 필요한 입력도 부족하다. 단순 기능 누락 여부뿐 아니라 모델 동등성과 입력 식별 가능성이 문제다.

중요한 구체적 장애:

- SI Note6 인쇄 M 식의 전압 역할과 에너지 지수가 모호하다. 문자 그대로 계산한 값 약 1.0666/2.2133/2.7118은 Table S3의 1.364/2.366/3.629와 다르다. jf도 문자 그대로는 보고 수치와 큰 차이가 난다. VBR→V, Eth/kT 등으로 추측 수정하지 않는다.
- 계수 표를 상수 α/β로 해석한 breakdown 진단은 해석 오류를 보여 주는 점검이지 원문 모델의 불가능성을 증명한 결과가 아니다.
- SI16a의 기울기 1/3.7만으로 정규화 상수 없는 `y=x^(1/m)`를 만들지 않는다.
- Fig1c XLSX의 VB/VB@300K 표기와 음수/0 데이터, 기준 303K 문제를 자동 보정하지 않는다.
- TPC Octane의 H3:H3127 시간에는 반복값이 다수 있다. 순서를 재구성하거나 중복을 제거해서 원본인 것처럼 쓰지 않는다.
- Fig3 시뮬레이션 QD 거리 3.86/4.06/4.30과 Fig4 소자의 3.75/4.03/4.18/5.48을 ligand 이름만으로 합치지 않는다.

원본 데이터 후처리·재도식화는 가능할 수 있어도 매개변수 기반 forward simulation 재현과 구분해야 한다.

## 10. 절대 지켜야 할 수식·검증 원칙

- `m_e`, `m_h`가 전계 의존 지수인 식에서 이를 유효질량 `massN/massP`로 연결하지 않는다. 이전 문제의 핵심이다.
- cm^-1→m^-1, V/cm→V/m는 각각 ×100, cm^-3→m^-3는 ×10^6, nm→m는 ×10^-9다. 전류·전류밀도, 광파워·광세기, 에너지 eV·J도 구분한다.
- 이온화 계수 α/β, 광흡수 계수, 사건률 s^-1, 생성률 m^-3s^-1, bulk/enabled hazard, dead space와 단순 이동거리율은 같은 양이 아니다.
- GaN/GaAs/InAs 계수를 PbS 상수로 사용하지 않는다. `k=β/α`는 1을 넘을 수 있고 주입 방향에 따른 비율 의미도 구분한다.
- 필수 물리 입력을 1이나 임의 값으로 채우지 않는다. 공개 예제는 원문의 출처가 있는 입력만 쓴다. 수치 격자·seed·제조해답 fixture는 검증 목적으로 가능하지만 논문 예제로 내놓지 않는다.
- 실패·범위 밖은 명시하고, null을 임의의 매끄러운 외삽선으로 바꾸지 않는다. MC 중단 궤적을 버려 생존자 편향을 만들지 않는다.
- 단위 테스트·수치 수렴·독립 식 검증·원문 표식 비교·실험 예측을 각각 기록한다. 비교 문서는 왼쪽 계산, 오른쪽 원문 및 오차·조건·근거를 함께 보여 준다.
- 코어를 fixture에 맞추기 위해 바꾸지 않는다. 수식 변경은 원문 근거와 독립 재검산 후 관련 테스트·비교를 갱신한다.

## 11. GitHub 인계 시 즉시 확인할 문제

**P0: 절대경로 이식성.** `research/validation_reassessment/workbooks.json`에 기존 `C:\Users\juwon\Desktop\dft\...` 원본 경로가 기록되어 있다. `check_source_data.mjs`와 `tests/validation-reassessment.test.mjs`는 현재 `b.file`을 직접 읽는다. 다른 컴퓨터나 Linux clone에서는 이 경로 때문에 실패할 수 있다. 경로 해석은 저장소 기준 상대경로로 고치거나 clone 위치에서 인벤토리를 재생성하되, 원본 SHA와 과거 provenance를 보존한다. 테스트를 생략하거나 해시 비교를 삭제하는 방식으로 해결하지 않는다. 다른 sources JSON의 절대경로도 검색해 실행 의존성과 단순 기록을 분리한다.

**P0: 현재 소스와 옛 패키지 혼동.** 루트 `fresh_sim.zip`은 약 491MiB이고 distribution에는 중복 Node 실행 파일과 과거 ZIP이 있다. 이번 `.gitignore`에서 루트 ZIP, fresh_sim distribution/.pdf_runtime/artifacts/runs 및 research 바로 아래 ZIP을 제외했다. 원문 PDF·XLSX와 검증 근거는 이 규칙으로 제외하지 않았다. 기존 구형 폴더까지 자동으로 정리하거나 삭제하지 않았다.

**P1: 문서 버전 차이.** 현재 상태의 진입점은 이 문서다. 오래된 안내의 JSON 편집 설명과 Figure 수 등을 정리하되 역사 검증 기록은 지우지 않는다. package version `0.2.0`만으로 현재 기능을 판단하지 않는다.

**P1: 브라우저 실제 QA.** 1/2/3 수동 입력, 모든 실행 가능 프리셋, Figure 선택/해제, 필수/중복 오류 이동, 중첩 배열 수정, 모드별 초안, 취소·긴 계산을 실제 브라우저에서 확인한다. 기존 DOM 테스트만으로 이 절차를 했다고 기록하지 않는다.

GitHub 저장소 생성과 원격 연결·push는 아직 미실행이다. 원본 논문이 있는 저장소를 공개할지 여부는 저장소 범위를 정할 때 사용자가 결정해야 한다. 로컬 Git 초기화나 이 문서 작성만으로 외부 공개를 진행한 것은 아니다.

## 12. 다음 작업자의 권장 순서

1. 원본 폴더와 fresh_sim을 유지한 채 경로·파일 존재를 확인하고 위 P0 절대경로 문제부터 해결한다.
2. `npm test`를 실행해 기존 202개 테스트와 비교한다. 원문 해시 실패를 과학 코어 실패와 구분한다.
3. `start.cmd` 또는 `node server.mjs`로 세 입력창의 통일성·의존성·오류 이동을 실제로 확인한다.
4. 해당 논문의 검증 스크립트를 돌리고 좌우 비교 MD·이미지·수치 판정·코어 해시를 함께 확인한다.
5. 다음 물리 기능은 원문에 필요한 조건이 식별되는지 먼저 평가하고, 조건부 모델과 정확 재현을 구분해 제안한다. 미재현 Figure를 성공 항목으로 바꾸는 것을 우선 목표로 삼지 않는다.

`research/new_papers_review/mqw_core_changes.json` 등은 승인된 코어 변경 전후 해시의 감사 기록이다. 이전 baseline을 덮어써 실패를 감추지 않는다. 출처 추출·수치 검증·UI는 분리해서 검토할 수 있지만, 공유 코어 변경은 통합 검사한다.

사용자는 매 작업마다 공유 ZIP을 만들 필요가 없다고 명시했다. 구현·검증·문서 갱신을 끝낸 후, 사용자가 공유 패키지를 다시 요청할 때만 `portable/build.mjs`를 실행하고 최신 프리셋/정적 파일이 포함되는지 별도로 확인한다.
