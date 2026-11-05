# 신규 시뮬레이터 v0.2

처음 합의한 여섯 산출 범위에 대해 계산 모듈과 연결을 추가했습니다. 원래 프로그램을 복사하지 않았으며, 무시하기로 한 `FPA_SWIR_simulation_priorities.xlsx`도 구현 근거로 사용하지 않았습니다. 과거 PbS 재현 실패는 기능별로 기록했고 이번 단계에서 그 데이터에 맞춘 추가 피팅은 하지 않았습니다.

## 실행과 화면

설치 없는 Windows ZIP은 전체 압축 해제 후 `START.cmd`를 실행합니다. 개발 폴더에서는 `node server.mjs`로 시작하고 출력된 로컬 주소를 엽니다. 아래쪽 **확장 계산**에서 모델을 선택합니다.

입력 설정은 JSON으로 명시합니다. 입력 단위·필수값·예제를 확인하고 직접 수정한 뒤 실행하세요. 기본 입력은 공란이며 **가정 예제 넣기**를 누를 때만 합성 입력을 채웁니다. 필수 물성을 임의 1로 채우지 않습니다. 입력 JSON 파일을 읽거나 저장할 수 있습니다.

결과에서 데이터 배열을 선택하고 X/Y축을 지정하면 위치별·시간별·에너지별 그래프를 그릴 수 있습니다. 수동 축 이름/단위, 로그축, 수치표, 계산 과정, 적용 조건, CSV·JSON·SVG 저장을 지원합니다. 계산 중 입력 변경과 이전 결과의 상태를 구분하고, 중단 버튼은 worker 계산을 실제로 종료합니다.

## 모델과 계산 범위

| 화면 모델 | 입력 | 대표 결과 |
|---|---|---|
| 기존 국소 증배 | 전자·정공 A/특성 전계/독립 지수, 폭·전압 | α(E), β(E), k(E), Me/Mh(V), 국소 F(M) |
| 기존 경로 분포 | enabled rate와 dead space | 첫 경로 PDF/CDF, 평균과 역평균, 선택 MC |
| 비국소 증배 | 비균일 field profile, e/h enabled law·threshold, 주입/G(x), 격자 | 위치별 recurrence M, 첫 PDF/survival, RPL M/F·분포·Ramo impulse |
| 고정 전하 소자 | cell별 ε/고정전하/μ/G/αβ, 전극 전위·주입 | 전위·전계, n/p, 국소 II 생성, 전류·M·통과시간·수지 |
| 소자→비국소 연결 | 위 두 모델과 명시적 전계 보간/속도 연결 | 같은 배경장의 국소/비국소 결과, 보간 전압 차이, μ|E| 기반 시간 경로 |
| 에너지 MC | 유효질량·초기 위치/방향/에너지, signed E, 산란율 표, 포논·문턱·Eg | 시간 가중 P(ε), 속도, 최초 II/무이온화/검열, 포논 경쟁·에너지 수지 |
| 계수 역산 | 같은 조건의 순수 Me/Mh와 폭 | 국소 유효 αβk, 입력 delta의 corner 민감도 |
| 조건 탐색 | base와 명시적 axis/cases, metric 경로 | 전압·두께·온도·광생성 등 사용자가 지정한 조건별 결과·실패 상태 |
| II OFF/ON | 같은 device base | II 스위치만 바꾼 전류·증배·생성 차이 |
| 사용자 피팅 | base, 추정 경로/범위, 보정/holdout 자료, sigma | 보정해·별도 평가, 경계·국소 Fisher·상관/식별성 |

예: nonlocal은 `profile`의 x/Mpair, `path.electron.samples`의 distance/pdf/cdf, `mc.gainDistribution`의 gain/probability, `mc.impulse.samples`의 time/currentA를 선택합니다. energy는 `electron.histogram` 또는 `hole.histogram`의 energyEv/pdfPerEv를 선택합니다. device는 `profile`의 x/field, x/potential, x/generationII를 선택합니다. sweep의 scalar metric은 `probe.multiplication`처럼 명시합니다.

## 논문 방법과 임의 단순화를 구분하는 기준

- 비국소 코어는 참고 Part II의 hard-threshold hazard·recurrence·주입 정규화와 review의 RPL 방식을 사용합니다. bulk와 enabled는 별개이며 uniform 변환의 정의역을 검사합니다.
- 비균일 전계의 dead space는 누적 work의 ballistic 확장입니다. 냉각 MC를 풀었다고 표시하지 않습니다.
- 소자 코어는 지정 고정 전하의 Poisson과 low-photocurrent drift closure입니다. 원문의 전체 Poisson–Fermi·불완전 도펀트 이온화·자기일관 screening을 구현한 것으로 부르지 않습니다.
- 에너지 코어는 review의 simple MC 방식에 입력된 산란율을 사용합니다. GaAs 논문에서 명시한 excess/3 선택은 cascade 모드에만 적용합니다. 실제 full-band DOS·결정운동량 분포·PbS 산란율 예측이 아닙니다.
- 시간 응답은 planar weighting과 지정 drift 속도의 유도전류입니다. 연결 모델은 `transportLink:'device-mobility'`로 같은 μ|E| 속도 profile을 전달할 수 있습니다. 셀/속도 profile의 수치 보간 오차와 미검사 상태를 그대로 반환합니다.
- 온도는 에너지 모델에서 명시한 Bose-scaled rate에 반영할 수 있습니다. 표에 이미 온도가 포함된 tabulated rate는 온도만 바꿔 자동으로 재해석하지 않습니다. 다른 모델의 μ(T)·A(T)·흡수 변화 등은 조건 입력으로 직접 제공해야 합니다.
- 현재 고정장 모델의 광세기 선형성은 그 가정의 결과입니다. 실제 실험의 intensity independence나 II 기원을 입증하지 않습니다.

**미포함:** 자기일관 mobile-space-charge DD/Fermi, diffusion·trap/SRH/contact-barrier/tunnelling, 실제 광학 흡수·자유전하 해리, 외부 RC/계측기 응답, GaN full-band·방향별 포논, 초기 hot-carrier quantum yield. 뒤의 두 항목은 처음부터 제외한 범위입니다. 나머지는 허용 원문에 충분한 모델/입력 조건이 없어서 임의 모델을 대체하지 않았습니다.

## 수치 상태와 불확실성

Recurrence는 선형계 잔차와 coarse/fine 격자 변화를 별도로 보고합니다. MC가 끝났다는 사실은 격자 수렴을 뜻하지 않습니다. 자원·시간·rate table 범위 등에서 한 시행이라도 잘리면 무조건 평균/잡음 통계를 숨기지 않고 무효 상태와 원인을 보고합니다. 시간창은 완료한 경로의 끝까지 확장하고 유도전하 적분을 검산합니다.

피팅은 명시한 sigma를 사용하고 holdout을 최적화에 넣지 않습니다. 단일 시작의 국소 탐색이며 전역 유일성을 보장하지 않습니다. 경계·비식별 해에는 신뢰구간을 제공하지 않습니다. optimizer 예산과 최종 진단 계산을 구분합니다.

고정 전하 모델은 이동 전하를 Poisson에 되먹임하지 않으므로 `omittedMobileCharge`와 관련 수지 값을 확인해야 합니다. 실제로 screening이 크면 이 closure를 적용할 수 없습니다. 결과가 유한하다는 이유만으로 실제 소자의 모델 적합성을 인정하지 않습니다.

## 참고 논문 방식의 그래프 예제

`research/method_figures/nonlocal_methods.png`에는 Part II Table II의 **GaN enabled 계수**를 SI로 바꿔 계산한 계수·두께별 M·첫 경로 PDF·F(M)가 있습니다. 이는 원문 방법으로 만든 계산 예제이며 원래 장치 그림 전체를 같은 숫자로 재현한 판정은 아닙니다. PbS 값으로 사용하지 않습니다.

`transport_methods.png`는 명시적 가정 입력의 Poisson·에너지 분포·시간응답 예제입니다. 생성 설정과 원본 수치 배열은 같은 폴더의 `method_scenarios.json`에 있습니다.

같은 폴더의 `GaN-enabled-method-example.json`은 확장 계산에서 파일로 불러와 실행할 수 있는 입력입니다. GaN 계수와 명시적 균일 전계·폭 시나리오이며 PbS 논문 재현 입력이 아닙니다.

원문 수식·페이지·적용 범위는 `research/nonlocal_contract.md`, `device_contract.md`, `energy_contract.md`에 기록했습니다. 실제 관련 페이지를 렌더링해 대조했습니다.

## MCP와 검증 기록

MCP stdio: `node mcp.mjs`. `models_describe`, `sources_index`, 기존 두 계산 도구와 `simulation_run`, `job_submit`, `job_status`, `job_cancel`을 지원합니다. `simulation_run`의 `input`에 화면과 같은 설정을 넘깁니다. 전송 계약은 2025-06-18 호환 범위이며 최신 모든 revision 지원을 주장하지 않습니다.

`validation/issues_by_feature.json`에 기존 재현 문제 12개를 기능별 관측·원인 미확인·구현 대응으로 나눴습니다. 과거 holdout은 이미 본 개발 자료입니다. 기능 구현 뒤 새 일괄 검증을 할 때 같은 점을 새 독립 실험으로 세지 않습니다.

실행 검사: `node --test tests/*.test.mjs`. UI의 실제 브라우저 배치·다운로드 검사는 컴퓨터 사용 도구가 Edge 접근을 거부해 수행하지 못했습니다. HTTP 모듈·worker·API·MCP·패키지 동작 검사와 과학 출력 이미지 시각 검사는 구분해서 기록합니다.
