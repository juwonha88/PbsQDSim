# v0.2 구현·수치·연동 검사

2026-11-03. PbS 검증 곡선을 다시 피팅하거나 맞춘 검사가 아니다. 기존 재현 문제는 `issues_by_feature.json`의 12개 항목으로 보존했다. 사용자 지시대로 기능 구현을 우선했다.

`node --test fresh_sim/tests/*.test.mjs`: **97개 통과, 0개 실패**. 검사에는 기존 출처·계수 검산과 새 Poisson·drift·recurrence/RPL·에너지·역산·추정·연결·worker가 포함된다.

- Poisson의 해석 포물선·유전체 displacement·비균일 mesh, drift의 국소 해석 극한·주입/생성/전류 수지·임계 구분.
- recurrence의 II-off·국소 극한·한 세대 확률, 비균일 work, bulk/enabled, 위치/G weighting·격자·잔차.
- RPL의 Bernoulli 평균/분산, recurrence 독립 일치, 잘린 경로 처리, Ramo 전하 적분과 scalar/profile 속도·시간 배율.
- energy의 독립 탄도 해, field mirror, elastic/phonon/II 에너지 수지, Bose scaling, rate 범위·입자·시간 검열, maxStep 수렴.
- inverse의 알려진 극한·불균형 큰 gain, fit의 합성회복·known Fisher·holdout 배제·비식별/경계 구간 미반환·budget, breakdown 조건 보존.
- coupling의 signed E→path F와 전압 보간 오차 보존·입력 불변·device μ|E| 속도 전달.
- worker의 직접 코어와 동일한 결과, 진행/대기 중단, 실패 상태, HTTP 모델·예제·async job, MCP 공통 코어.

확장 예제 8개를 같은 서비스로 실행했다. 모두 명시적인 가정 입력이며 측정 PbS 파라미터가 아니다. 과학 입력·기대값을 바꿔 과거 실패를 통과시킨 적이 없다.

참고 논문의 GaN 계수를 사용한 방법 그래프와 합성 field/energy/time 그래프를 PNG/SVG로 생성해 시각 확인했다. 이는 원본 모든 장치 그래프의 수치 재현 판정이 아니다. `research/method_figures/`에 설정과 배열을 함께 저장했다.

브라우저 host가 없고 native Edge 접근도 컴퓨터 사용 도구에서 거부되어 화면 배치·모바일·실제 브라우저 다운로드 동작의 시각 QA는 수행하지 못했다. JS 구문·HTTP 모듈·API 검사를 브라우저 시각 QA라고 표시하지 않는다.

포터블 검사는 `portable/smoke-test.mjs`로 별도 수행하며 최신 결과는 `distribution/portable-smoke-report.json`에 기록한다. 번들 Node를 사용하고 원래 workspace/Node PATH 없이 한글·공백 폴더에서 검산한다.

원문에 없는 physics를 조용히 넣지 않기 위해 고정장/단순 밴드/지정 산란율 범위를 유지했다. 남은 실제 물리·입력 제약은 `research/implementation_status.json` 및 각 모델 계약 문서에 있다. 새로운 일괄 실험 검증은 후속 단계다.
