# QD Simulator v0.8

`output/presentation/QD-Device-Simulator.html`을 더블클릭합니다. 브라우저에서 로컬 계산하며 Python·서버·인터넷은 필요하지 않습니다.

**중간 계산 과정**: 계산 후 결과 아래에서 수식·실제 대입값·결과와 단위를 볼 수 있습니다. 전압·소자 내부 위치·암/조명·II 포함 여부를 선택하고 계산 과정을 저장합니다. 기존 α·β·k 도구에도 역산/fit 수치를 추가했습니다. [표시 안내](중간계산_표시안내.md).

메인은 **논문 검증 / 내 실측 분석** 두 선택으로 통합했습니다. 기본 숫자 입력은 두께·전압 시작/끝/간격·온도이며, 물성은 저장 시료 설정에서 가져옵니다. **계산 실행** 한 번으로 입력 확인 → 자료별 추정 → 전기장/전하 수송 → MC → 검사를 연결합니다.

- **논문 검증:** 기존 PbS 논문 그래프 추출값의 학습/검증 비교. 기본 검증 오차 전자 약 22.49%, 정공 약 2.95%. GaAs MC 논문의 입출력 구성은 참고했지만 full-band 수치 재현을 추가한 것은 아닙니다.
- **내 실측 분석:** OLA 1650 nm 원자료가 기본 탑재되어 있습니다. CSV의 ratio/EQE/Mn·Mp/Jdark·Jlight를 구분합니다. EQE 비율과 절대 이온화 gain을 구분합니다.
- **시료 설정:** 트랩·접촉·재료·MC 조건을 한 번 저장하고 재사용합니다. 초기 물성은 가정값입니다. 시간 응답·측정 회로·에너지 MC는 같은 실행에 선택적으로 포함합니다.
- **α·β·k 도구:** 기존 Forward/Two-step 계산을 유지했습니다. 적용 버튼으로 메인에 계수와 두께를 넘기며, 가져온 계수를 임의로 다시 맞추지 않도록 실측 재피팅을 해제합니다.

[실행 시나리오](간소화_실행시나리오.md)에 조작 순서와 CSV 열·단위를 정리했습니다. **결과 저장**은 실제 적용한 입력·원자료·검증 구분·계수·실패 상태를 JSON에 기록합니다. 시료 설정은 브라우저 로컬 저장 및 파일 내보내기를 지원합니다. 결과 JSON을 세션 전체로 자동 복원하는 기능은 없습니다.

기존 정상상태/과도 PDD·RC·공동 추정·격자 검사의 계산 논리를 사용합니다. 개별 경로 KMC·리간드 가교는 기본 시연 경로에서 제외했습니다. **DFT는 연결하지 않습니다.** 기존 v0.6 화면은 `output/presentation/QD-Device-Simulator-v06.html`에 보존했습니다.

논문/개시별 증배율은 균일장 검증 경로, EQE/J–V/저장 물성은 유효 소자 경로를 사용합니다. 모든 자료에 임의의 동일 물리적 의미를 부여하지 않습니다. MC는 전달받은 고정 전기장을 사용합니다. 모든 PM 기원·화학 반응·실제 소자 메커니즘 입증·GaAs full-band/원 ATLAS 완전 재현은 완료한 기능으로 소개하지 않습니다.

개발: `start-dev.cmd`. 빌드: `npm.cmd run build --prefix frontend`, 배포 파일 갱신: `node scripts/package-presentation.mjs`.

현재 검증: `node --test scripts/device.test.mjs scripts/physics.test.mjs scripts/simulator.test.mjs scripts/paper-benchmark.test.mjs scripts/advanced-physics.test.mjs scripts/priority-completion.test.mjs scripts/compact-pipeline.test.mjs scripts/calculation-trace.test.mjs`, `node scripts/check-compact.mjs`, `node scripts/check-calculations.mjs`.

과거 UI 검사(check-device/check-advanced/check-priorities)는 v0.6 메뉴를 대상으로 작성된 이력입니다. 현재 화면에는 check-compact를 사용합니다. 계산 모듈의 수치 검사는 계속 유지합니다. 구조/DFT 앱은 기본 패키징 과정에서 갱신하지 않습니다.
