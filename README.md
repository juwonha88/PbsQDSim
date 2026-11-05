# QD Simulator v0.3

## 실행

`output/presentation/QD-Simulator.html`을 Chrome 또는 Edge에서 더블클릭합니다. Python·Node.js·인터넷·서버는 필요하지 않습니다.

기존 설명형 버전은 `output/presentation/Research-Workbench-Overview.html`로 보관했습니다. 기본 버전은 입력·실행·결과 중심의 시뮬레이션 도구입니다.

## 사용

1. 상단에서 증배 계산 / EQE 분석 / 이온화 계수 / 양자 수송 모듈 선택.
2. 왼쪽 패널에 파라미터 입력.
3. 계산 실행 또는 분석 실행 클릭 (입력란에서 Enter 가능).
4. 오른쪽 그래프와 결과표 확인. 결과 CSV·설정 JSON·그래프 SVG 저장.

입력 수정 전의 결과는 새 실행 전까지 유지되며 '실행 대기'로 표시됩니다. 모듈별 입력과 결과는 전환 시 유지됩니다. 새로고침하면 초기화됩니다.

CSV 형식은 `wavelength_nm,eqe_low,eqe_high`. 저전압 −10 V, 고전압 −20 V, EQE 단위 % 기준으로 가져옵니다. 최대 3 MB. 업로드 데이터는 서버로 보내지 않습니다.

## 계산 범위

- 증배: 순수 전자 주입·균일 전계 McIntyre + Chynoweth 시나리오, 또는 단일 수명 광전도 이득.
- 이온화 계수: 순수 전자/정공의 절대 증배율에서 α,β,k 역산하고 정방향 검산.
- EQE: 기존 근사 데이터 또는 사용자 CSV의 전압별 비율. 결측·작은 분모 제외, 무보간.
- 양자 수송: 유효 해밀토니안의 3-site + side trap. FPA-S 원자구조 DFT 또는 실제 exciton 계산이 아님.
- 모델 실행이 실험의 충격이온화 기원을 입증하는 것은 아님. 전체 소자 DD/TMM/주입·트랩 동역학은 미구현.

출처·검증 내역은 `analysis/README.md` 등 내부 문서에서 관리하며 앱에는 표시하지 않습니다.
수정 엑셀의 OLA 측정값 100개 지점(800–1800 nm, −5/−10/−15/−20 V)을 연결했습니다. 파장이 누락된 1행은 추정하지 않고 제외했습니다. FPA-S는 기존 근사 데이터로 유지하며 측정 원자료 대기 중입니다.

## 개발과 빌드

- Node.js 26.13.0 / npm 11.20.0.
- React + TypeScript + Vite + Tailwind CSS, 오프라인 SVG 그래프.
- 설치: `npm.cmd ci --prefix frontend`
- 개발: `start-dev.cmd` → http://127.0.0.1:5173
- 배포: `build-presentation.cmd` → 단일 HTML 갱신 후 열기.

## 검증

```powershell
node --test scripts/physics.test.mjs scripts/simulator.test.mjs
uv run --directory backend pytest ../analysis/tests -q
npm.cmd run build --prefix frontend
npm.cmd run lint --prefix frontend
node scripts/check-simulator.mjs
```

브라우저 검사는 Microsoft Edge file:// offline, 네 모듈 계산, 입력과 결과 분리, 유효성, 파일 입출력, 전체 화면, 모바일 가로 넘침을 확인합니다.

기존 논문·이미지·채팅·과거 계산 원본은 보존했습니다.
