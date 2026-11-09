# FBMC·충격이온화 재귀 증배 — 통합 계획과 근거 검토

> **2026-11-09 후속 구현 현황:** 독립 앱 6번에 3D E(k) local-EPM full-band 연구 수송·산란·직접 분기·선택적 커널 재귀를 구현했다. 새 논문은 `research_questions/sources/S18_Dolgos_2012_random_k.pdf`, 밴드 근거는 S19 Cohen 1966이다. 원문 full-band 보정 재현 및 PbS 예측은 미검증이다. [최신 단계별 설명](../fbmc_recurrence/FULLBAND_GUIDE.md)과 [검사·한계 기록](../fbmc_recurrence/research/FULLBAND_REVIEW.md)을 따른다. 아래 계획의 미구현 서술은 해당 시점 기록으로 보존한다.

## 최신 결정 · 2026-11-09: 누락 입력 감사와 독립 프로그램 준비

**후속 구현 반영:** [독립 앱](../fbmc_recurrence/README.md)을 만들었다. 자체 실행기/서버, 원문법칙 재귀, 유효 MC의 독립 자료 생성, 커널 파일 재귀, 연결 비교, S18 물성식이 실행된다. 전체 full-band 엔진의 완성을 뜻하지 않는다. 아래의 '아직 앱 미생성' 서술은 조사 당시 상태이며, 현재 구현 범위·검사·시각 검사 한계는 `fbmc_recurrence/research/IMPLEMENTATION.md`를 따른다. 기존 4번을 삭제하지 않았다.

이 절이 아래 2026-11-06 상태보다 우선한다. 사용자는 추가 문헌 조사 및 **기존 시뮬레이터와 분리해 사용하는 FBMC·재귀 프로그램**을 승인했다. 새 문헌은 먼저 근거 후보로 검토하며, 기존 4번 예제의 물성에 조용히 섞지 않는다. 이번 작업은 입력 확보·기준 연구 선정·분리 설계와 독립 수치 점검이다. full-band 엔진의 제작·실험 검증 완료를 선언하지 않는다.

### A. 조사 결과와 기준 연구 선택

**판단:** GaAs를 첫 미시 수송 기준 재료로 유지한다. GaN Part II는 원문법칙 재귀 회귀 검산에 유지하고, 실제 미시 수송과 축약 모델의 차이는 **S16/S15의 GaAs p-i-n 연구**를 기준으로 본다. 자손과 이온화율 입력을 보완할 자료로 **S18 Dolgos 2012**를 새로 확보했다. 단, 서로 다른 논문의 보정된 산란율을 무조건 결합하지 않는다.

| 자료 | 이번에 확인한 것 | 확보 상태 / 채택 범위 |
|---|---|---|
| S01 GaN Part I, 사용자 원본 | §II의 NL-EPM 밴드·DFPT 포논·전이 모델 필요 | PDF 확보. 식의 서술과 실제 수치 격자 데이터는 다름. 첫 완성 FBMC 기준으로 삼기에는 입력 재구성 부담이 큼 |
| S02 GaN Part II, 사용자 원본 | Table II·식 (1)–(9), Fig.1/7 조건 | 원문법칙 재귀 검산에 사용. full-band 수송 자료의 대체물이 아님 |
| S14 Dolgos 2011, DOI 10.1063/1.3652844 | §II, Appendix A/B의 GaAs 수송 구조·산란식·보정값 | PDF 확보. GaAs 모델 재구성의 상세 참고. 해당 논문의 SPAD 관측량을 선형 gain과 혼동하지 않음 |
| S16 Pilotto SISPAD 2020, DOI 10.23919/SISPAD49475.2020.9241632 | 출생 위치별 II, 자손 출생 에너지·역방향 이동 비교 | 4쪽 PDF 로컬 확보. **모델 연결의 기준 연구**로 선정. 원시 전계·이벤트·보정 데이터는 미확보 |
| S15 Pilotto IEEE JQE 2022, DOI 10.1109/JQE.2022.3200728 | 같은 문제의 확장 연구 | 기관 PDF 주소를 11/09 재시도했으나 HTTP 403. 검색에 노출된 원문 텍스트는 확인했지만 로컬 PDF·전체 식의 시각 검토 완료로 기록하지 않음 |
| S17 Frontiers 2022, DOI 10.3389/fphy.2022.944206 | NLHD/RPL 연결, 데이터 제공 문구 | PDF 확보. raw data는 저자가 제공한다는 설명이며, 다운로드 가능한 원시 데이터·코드를 확보했다는 뜻은 아님 |
| **S18 Dolgos 2012**, DOI **10.1063/1.3699313** | 이온화율 및 자손 에너지 근사의 식·표 | **기관 공개 PDF 7쪽 신규 확보**, PDF 4–6쪽을 이미지로 확인. 입력 보완 후보로 채택하되 완성된 수송 재료 세트로 승인하지 않음 |

신규 자료: [저자 기관 PDF](https://iis-people.ee.ethz.ch/~schenk/Dolgos2012_1.pdf), [로컬 PDF](research_questions/audit_20261109/Dolgos2012_random_k.pdf). SHA-256은 `da012be6cc7ffa5886c640cb39312db95233c2c42de35aa7ba21d1b00dfb106b`이다. 다른 기존 PDF도 manifest의 해시로 식별한다.

### B. 필요한 입력별 감사표

여기서 **있음**은 논문에 수식·값이 있다는 뜻이며, 바로 실행 가능한 수치 파일을 확보했다는 뜻과 구별한다. **재구성 필요**는 계산으로 만들 수 있는 항목, **미확보**는 현재 확인된 자료만으로 채우지 않은 항목이다.

| 필요한 입력 | GaN S01/S02 | GaAs S14 및 새 S18 | GaAs 기준 연구 S16/S15 | 다음 조치 |
|---|---|---|---|---|
| 재료·결정 방향·온도·에너지 기준 | 본문에서 확인 가능 | 본문에서 확인 가능 | 본문/그림에서 확인 가능 | 혼합하지 않고 material/model ID별 고정 |
| 전체 Eₙ(k), 속도, k 격자·대칭 | S01에 방법 있음, 원시 배열 미확보 | S14 §II.A에 방법·참고문헌 있음, 원시 배열 미확보 | S16 §II에 EPM·spin-orbit 출처 있음, 배열 미확보 | 공개 GaAs EPM 파라미터 후보 확보. 모델 대조 후 재구성 또는 저자 배열 확보, 밴드·DOS 수렴 검사 |
| 포논 에너지·상태별 산란율 | S01의 DFPT/rigid pseudoion 재구성 필요 | S14 Table I/II 및 식에 정보 있음. DOS·전이 상태가 있어야 계산 가능 | S16는 보정 사실을 설명하나 전체 수치 세트 미확보 | 동일 논문 계열의 보정값·DOS·상태 선택 규칙을 함께 확보 |
| 전자·정공 II율 WII(E) [s⁻¹] | 그림·식에서 구현 재구성 필요 | **S18 식 (9)–(12), Tables I/II로 수치 평가 가능** | 산란 보정 데이터·표본 미확보 | 우선 단위·구간·적용 범위를 독립 검사. 보정 계열 일치 전 결합 금지 |
| 자손의 결합 에너지·방향 분포 | 원문 전이 확률의 재구성 필요 | S14/S18의 DOS 기반 RKA 식 있음. S18 Table III 및 식 (15)–(17)은 간단한 에너지 배분 근사 제공 | 출생 에너지 효과는 확인되나 원시 joint sample 미확보 | 근사와 full joint distribution을 별도 모델로 둠. 방향·최종 밴드 선택까지 확보 |
| 위치별 E(s,V), 영역·접촉 | S02 Fig.1에서 조건부 판독 가능 | S14의 SPAD 구조·정의 있음 | TCAD 전계의 raw 배열 미확보 | 원시 표 우선, 그림 판독은 오차를 기록한 조건부 입력으로 구별. V/W 치환 금지 |
| 최초·이차 전하의 출생 조건 | S02의 cold/reset 가정 있음 | S14의 초기 전자 10 meV 등 조건과 RKA 자손 구별 가능 | 출생 위치·에너지 효과 비교 존재 | optical/injected/II-daughter를 같은 초기값으로 합치지 않음 |
| 검증 출력과 불확실성 | 재귀식·Fig.7의 조건부 비교 가능 | 물성 곡선·SPAD 관측량 있음 | II profile·gain·noise 그림은 있으나 원시 표/MC 오차 미확보 | 입력 보정에 쓰지 않은 조건과 별도 비교, 숫자 파일 요청 목록 작성 |

정리하면 **빈칸이 전부 논문 부재 때문에 생긴 것은 아니다.** 일부는 원문의 식으로 수치 재구성이 필요한 상태이고, 일부는 raw data나 보정값을 아직 확보하지 못한 상태이며, 나머지는 코드·수치 검증의 구현 과제다. 이 세 종류를 `missing_inputs.json`에서 구분한다.

### C. 신규 S18에서 얻은 입력과 독립 점검

S18의 GaAs II율은 3개 에너지 구간의 Keldysh 식으로 주어진다. 에너지 eV, 원문 시간 단위 ps를 SI로 변환해야 한다. Table III의 선형식은 **같은 종류의 자손 두 개의 에너지 합**이고, 한 자손의 에너지나 세 자손의 동일 분배가 아니다. 식 (16)/(17)의 확률 배분과 에너지 보존을 별도 검산했다.

독립 검사: [check_dolgos2012.mjs](research_questions/audit_20261109/check_dolgos2012.mjs), [실행 결과](research_questions/audit_20261109/dolgos2012_checks.json).

- GaAs에서 E=4 eV, 난수 r=0.5의 배분은 같은 종류의 두 자손 각각 0.4495 eV, 다른 종류 자손 1.681 eV이며 밴드갭 1.42 eV를 포함한 합은 4 eV다.
- 3–6 eV에서 무작위 대입 1,000회 에너지 합 검사를 수행했다. 이것은 대수 검산이지 MC·실험 검증이 아니다.
- 문턱 E=1.42 eV에 선형식을 넣으면 에너지 합이 −0.004 eV가 된다. 따라서 전 구간 무조건 사용하거나 음수를 0으로 잘라서는 안 된다. 단순 비음수 조건의 하한 약 1.43143 eV도 물리적 정확성의 보증은 아니다. 문턱 부근은 DOS 기반 규칙 등 일관된 별도 처리가 필요하다.
- 반올림된 표 값으로 구간 경계에서 최대 약 0.75%의 rate 차이를 확인했다. 임의의 연속화 보정을 추가하지 않았다.
- 원문은 II율의 크기가 포논 보정에 의존함을 설명한다. S18의 rate와 S16의 다른 보정 산란 모델을 합쳐 원문 재현이라고 주장하지 않는다.

이 결과는 현재 `fresh_sim`에 자동 적용하지 않았다. 기존 예제의 출처 범위를 지키고, 독립 프로그램의 재료 모델 후보 자료로만 보존한다.

### D. 기준 문제와 통과 순서

**기준 연구 선정**과 **실행 가능한 benchmark 확정**을 구별한다. 기준 연구는 S16/S15의 선형 GaAs p-i-n이다. 그러나 해당 원시 전계·수송 모델이 미완성이므로, 지금 바로 완전 재현 benchmark라고 부르지 않는다.

1. **R0 입력 단위·분배 검사:** S18의 식/표를 독립 평가하고 에너지 보존·문턱 범위를 확인. 이번에 대수 점검까지 수행.
2. **R1 미시 재료 세트 완성:** 밴드·DOS·포논·II·자손 모델을 한 calibration ID로 묶는다. 출처와 미확보 항목을 전부 채워야 실제 수송 실행 승인. 원본 세트가 없으면 재구성한 별도 모델로 명명.
3. **B0 재귀 회귀 검산:** 기존 GaN 100 nm fixture를 유지. 미시 GaAs 모델의 물성으로 쓰지 않음.
4. **B1 bulk 검증:** 선택한 재료 세트의 drift velocity·에너지 분포·II율/계수 확인. 무한/주기 bulk와 유한 소자의 경계 조건을 구별.
5. **B2 첫 소자 비교:** S16의 명목 100 nm GaAs에서 낮은 gain 조건 5.5 V를 먼저, 6.6 V를 비교 조건으로 검토한다. PDF 3쪽 Fig.6/8의 출생 위치별 e/h II profile과 PDF 2쪽 Fig.4의 gain을 대상으로 한다. 실제 E(s,V)를 확보하기 전 V/W로 대신 돌리지 않는다. S15의 6.6/7.2 V 그림은 별도 조건이므로 섞지 않는다.
6. **B3 같은 모델의 직접 MC ↔ 재귀:** 독립 seed로 kernel 학습·직접 cascade를 분리. kernel 통계 오차, 직접 MC 오차, 상태 격자 오차를 함께 평가. 단순 평균 근접만으로 1% 인증하지 않는다.
7. **B4 PbS/FPA-S 적용:** 자체 재료 데이터 및 400/800 nm 전계·광생성·EQE/J 정의를 연결. GaAs/GaN이 맞았다고 PbS를 검증한 것으로 처리하지 않음.

문헌의 편차와 그림 판독 오차를 고려한 허용오차는 기준 곡선을 확보한 뒤 정한다. 기존의 확률합/선형해 1e-10 수준은 수치 기준이며, 물리 재현에 같은 허용오차를 부과하지 않는다.

### E. 추가 확보 목록과 파일 형식

S17의 데이터 제공 문구는 저자에게 요청할 근거지만 코드·원시 표를 이미 받은 것은 아니다. 이번에는 **연락을 보내지 않았다.** 나중에 수동 요청하거나 공개 보충자료를 찾을 때 필요한 목록은 다음과 같다.

- `field.csv`: `bias_V, position_m, E_physical_V_m`, 좌표 원점·전자/정공 이동 방향·영역·전위 적분·온도·접촉 조건.
- `bands`: k 좌표·단위·BZ/대칭 가중치·band index·E/eV·v/m·s⁻¹, 에너지 0의 정의, reciprocal lattice, 밴드갭·spin-orbit·cutoff/격자 수렴 정보.
- `transitions`: 초기/최종 band·valley·상태, phonon energy/eV, mechanism, rate/s⁻¹, 방출/흡수 온도 반영 방식, 최종 상태 표본 규칙.
- `ionization`: 초기 상태와 총 II율, 3개 자손의 joint 상태 표본 또는 조건부 sampler, 에너지·운동량 보존 근사, 보정 파라미터·출처·적용 범위.
- `events`: birth kind/species/x/E/k 또는 방향, 첫 II/좌우 탈출/censored, endpoint x/t, 자손 3개, induced charge, seed·trial·종료 이유. 성공한 이벤트만 남긴 표는 사용하지 않음.
- `reference.csv`: bias, M, F, uncertainty, trials, 판정 정의, 전자/정공/광쌍 주입 구분, 원본 또는 digitized 구분. calibration에 사용한 점과 검증용 점을 분리.
- 공통 `manifest`: 논문/DOI/표·식·파일 경로·SHA-256·version·license·사용한 calibration ID. 파일 사이 에너지·시간·위치 단위를 교차 확인.

밴드/DOS 구축 후보로 [UltimateEPM의 공식 저장소](https://github.com/RemiHelleboid/UltimateEPM)를 확인했다. README는 GaAs와 SOC를 지원한다고 설명하지만, S14의 nonlocal EPM과 같은 수치 결과인지 확인하지 않았고 코드를 실행·채택하지 않았다. 밴드 생성 도구 후보이지 APD용 완성 FBMC 코드가 아니다. [ViennaEMC](https://github.com/ViennaTools/ViennaEMC)는 공개 EMC 참고 후보지만, 확인한 README의 예제를 GaAs full-band 전자·정공 II 엔진으로 간주하지 않는다. 재사용 여부는 출처·모델·라이선스·검산을 확인한 뒤 결정한다.

추가 확보: UltimateEPM commit `422350f20079f4cda7867597633679be36d7c71c`의 GaAs `material.yaml`, `epm/chel.yaml`, `epm/potz-vogl.yaml` 및 LICENSE를 연구 후보로 저장했다. 경로·고정 URL·해시는 [ultimate_epm_candidate.json](research_questions/audit_20261109/ultimate_epm_candidate.json)에 있다. potz-vogl 파일에는 nonlocal/SOC 파라미터도 있지만, 이름만으로 S14/S16과 같은 Hamiltonian·단위·보정이라고 승인하지 않는다. 확인한 같은 commit의 GaAs `electron_phonon/`와 `impact_ionization/` 경로는 404였으므로 완성된 수송 물성 세트는 확보하지 못했다. 이는 다른 경로나 문헌에 자료가 전혀 없다는 증명은 아니다.

### F. 기존 앱과 분리하는 구조 — 사용자 요구 반영

**해석과 결정:** 기존 시뮬레이터와 별도 실행하는 하나의 연구 프로그램 안에서, FBMC 수송과 재귀를 독립 엔진으로 제공한다. 서로 연결 가능해야 하지만, 기존 1·2·3·4번 화면에 의존해서만 실행되는 형태를 최종 결과물로 삼지 않는다.

계획 디렉터리는 `dft/fbmc_recurrence/`이며 아직 완성 앱을 생성·이동한 상태는 아니다.

```text
fbmc_recurrence/
  start.cmd / launcher       # 전용 실행기, 자체 서버·포트
  web/                      # 수송 / 재귀 / 연결 검증 화면
  transport/                # effective와 full-band의 명확한 구분
  recurrence/               # 원문 law 및 MC 기대 자손·전하 연산자
  bridge/                   # first-event dataset ↔ T,r 변환
  materials/                # 출처·단위·calibration별 버전 데이터
  schemas/                  # 입력·kernel·결과의 독립 계약
  examples/                 # 실제 실행 입력과 별도 비교 기준값
  tests/ / artifacts/       # 수치·물리·UI·원문 재현 구분
  GUIDE.md                  # 쉬운 단계별 설명서
```

- **수송 엔진:** 단독으로 첫 사건·자손·경계 탈출 자료를 저장할 수 있어야 한다. full-band 자료가 없을 때 포물선 모델로 몰래 대체하지 않는다.
- **재귀 엔진:** 저장된 커널을 읽어 단독 실행할 수 있어야 한다. 논문 law를 직접 쓰는 검산 경로와 MC 커널 경로를 구별한다.
- **연결 검증:** 모델·field·boundary·calibration·schema ID가 다른 자료의 혼합을 거부한다. `T` 행 합은 3P(II), 확률합은 exit+II+censored로 검사하고 reward는 유도 전하로 전달한다.
- 서버/UI는 Node 기반의 독립 진입점으로 준비할 수 있다. 밴드 전처리의 Python/수치 라이브러리는 별도 단계로 관리한다. 고비용 수송 엔진의 언어는 실제 profile 후 정하며 외부 DFT를 매 실행마다 요구하는 구조는 피한다.
- `fresh_sim` 실행이나 폴더가 없어도 실행되는지 최종 smoke test를 수행한다. `../fresh_sim` import, 공유 중인 server process, 원본 PC 절대경로를 최종 실행 의존성으로 남기지 않는다.
- 현재 4번은 마이그레이션 검산용으로 보존한다. 독립판과 결과가 일치하고 자체 실행 검사가 끝난 뒤 기존 앱에서 제거/안내 전환한다. 이번 조사에서 기존 앱 기능을 삭제하지 않았다.
- 완료 조건: 독립 실행·UI 자동완성·source manifest·실행 로그·설명서·검사 통과와 미완료 물리 범위가 함께 남아야 한다. ZIP은 요청 시에만 제작한다.

### G. 이번 작업에서 실제로 한 일과 아직 안 한 일

실행한 일: 기존 세 논문/후속 후보의 누락 입력 감사, S18 공개 PDF 다운로드·hash·표 이미지 확인, 독립 식/분배 대수 검산, 기준 연구·raw data 요구 목록·분리 계약 확정. 자료와 결과는 `research_questions/audit_20261109/`에 보존했다.

하지 않은 일: 실제 full-band 수송 실행, 새 소자의 gain 재현, 후보 코드의 빌드/성능 검증, 저자 연락, 새 독립 앱 완성, 기존 앱의 삭제·이동, 새 ZIP·commit·push. 따라서 이번 결과는 제작 완료 보고가 아니라 구현의 입력을 구체화한 연구·설계 결과다.

---

갱신: 2026-11-06. **앞으로는 이 문서를 연구 근거의 진입점으로 읽는다.** 사용자 승인 후 `fresh_sim`에 초기 실행 모듈을 구현했다. 원문법칙 재귀 검산과 균일전계 유효 수송 MC→자손 커널→평균 전하 재귀→독립 직접 MC가 실행되며, full-band 구현 완료를 뜻하지 않는다. 조작법·계산 단계·현재 한계는 [쉬운 설명서](../fresh_sim/BRANCHING_GUIDE.md)에 정리했다. 초기 계획·근거 조사·의뢰인 답변·신규 SPAD 논문 검토는 아래에 유지한다. 이전 계획 문서는 `research_questions/archive_plans/`에 역사 기록으로 보존한다. 원문 PDF·채팅·실행 예제는 근거 자료이므로 그대로 둔다.

### 초기 구현 반영 상태 · 2026-11-06

- 앱 경로: 별도 **4번 수송 MC · 재귀 증배**. 사용자 후속 요청으로 3번 모델 목록에서 분리했다. 3번과 입력·결과·실행·중단 상태가 독립이며 일반 필드→자동 JSON→기존 worker/service 실행을 사용한다. 기존 시뮬레이터의 물리 모델을 교체하지 않는다.
- `law`: GaN Table II의 원문 계수·hard threshold·같은 최초 사건 커널을 사용한 동시 재귀. `M^(r)`, 위치별 z/y/Mpair, 첫 0·1·2회 값과 가중 대입, 최초 II/탈출 경로, 직접 선형해·격자 검사를 제공한다. 100 nm fixture는 설명용 수치 검산이고 실제 Figure 7 소자 재현이 아니다.
- `effective_mc`: 질량·에너지별 산란율·출처를 모두 입력한 균일전계 유효 포물선 모델. 위치×에너지×방향×전자/정공 상태별 첫 비행에서 joint daughters와 유도 전하를 추출하고, 선형 투영한 기대 자손 연산자 및 reward로 평균을 반복 계산한다. 독립 난수의 직접 전체 분기는 연속 자손 상태를 그대로 사용한다.
- 원문 계수·질량·산란율을 1로 자동 채우지 않는다. MC 재료 예제는 근거 데이터 확보 전 공란이다. 수치 테스트의 합성 물성은 테스트 파일 안에만 둔다.
- 미수렴·도달 가능한 커널의 censoring·직접 분기 잘림은 별도 상태이고 전체 평균을 임의로 보정하지 않는다. 커널 행 합은 3P(II)이며 1로 재정규화하지 않는다.
- 미구현/미검증: full-band 데이터 엔진, 재료별 joint daughter law, 비균일전계 MC, MC 광생성 분포 평균, MC 상태 격자 refinement·학습 커널 불확실성·1% 동등성 판정, J/EQE 기준비 연결, 실제 재료 물리·원문 full-band Figure 검증, 시간 파형/noise/jitter. 따라서 §0의 최종 목표 전체가 완료된 것은 아니다.
- 실행 검사: `node --test tests/branching.test.mjs tests/branching-http.test.mjs`. 기존 폼의 자동완성→직접 수정→기존 계산 실행 회귀 검사는 `tests/native-workspaces.test.mjs`에 포함한다.

> **최신 결정:** 수송 MC에서 출생 상태·첫 사건·자손 상태·전하 기여를 추출하고, 이를 재귀 연산자로 연결하는 파이프라인을 아래 §0에 확정했다. 이후 절은 원문법칙 검산과 기존 요구의 상세 근거다. §0은 설계 논리의 확정이지 미확보 재료 데이터나 미구현 엔진의 검증 완료를 뜻하지 않는다. 같은 문서 안에서 설계 결정, 문헌 사실, 독립 도출, 실제 실행 검산을 구분한다.

## 0. 추가 연구를 반영한 최종 파이프라인 논리

### 0.1 결론과 전체 흐름

**결정:** 논문 α/β 곡선을 다시 피팅하는 것을 새 파이프라인의 핵심으로 삼지 않는다. 입력된 재료 수송 모델이 발생시키는 이동·산란·이온화 사건에서 **조건부 분기 연산자**를 만들고, 재귀식으로 평균 수집 전하와 증배를 계산한다. 같은 물리 모델의 직접 avalanche MC를 독립 실행해 축약 오차를 검증한다. 실제 측정과의 비교는 그 다음 층이다.

```mermaid
flowchart TD
  A[재료 데이터와 물리 모델의 출처·범위 감사] --> B[구조·외부 전계·광생성·주입 조건]
  B --> C[수송 MC의 이동·산란·이온화]
  C --> D[출생 상태별 첫 II·경계 탈출·자손 상태·전하 기여]
  D --> E[공통 분기 연산자와 재귀 평균해]
  B --> F[별도 seed의 직접 avalanche MC]
  C --> F
  E --> G[직접 MC와 재귀해 동등성·상태 축약 검사]
  F --> G
  G --> H[광생성 분포 평균과 수집 전하 수율]
  H --> I[측정 J·EQE 기준비 및 보정에 쓰지 않은 조건 비교]
  G --> J[통과한 조건에서만 빠른 재귀·RPL 사용]
```

두 계산 경로의 이동·산란·자손 생성 물리는 공유하되, 난수 표본과 평가 조건은 분리한다. 직접 MC와 재귀식이 맞는 것은 **축약 계산의 검증**이고, 실험이 맞는 것은 **물리 모델의 검증**이다. 그래프가 비슷하다는 것만으로 두 검증을 합치지 않는다.

이 구조의 수학적 정식화는 §0.5의 우리 설계 도출이다. 특정 논문에 동일한 소프트웨어 구조가 그대로 구현되어 있다고 주장하지 않는다.

### 0.2 새로 확인한 원 연구와 결정 이유

| 출처 | 확인한 결과 | 채택한 결정 |
|---|---|---|
| **S15**, Pilotto et al., IEEE JQE58(5),4500411(2022), DOI10.1109/JQE.2022.3200728, Sec.III/Figs.5–11 | FBMC에서 추출한 비국소 계수를 넣어도 높은 gain의 얇은 소자에서 축약 모델과 차이가 남는다. 출생 에너지와 역방향 이동을 분석한다. | α/β 또는 위치 PDF만 넘기면 충분하다고 가정하지 않는다. 상태 보존과 직접 비교를 gate로 둔다. |
| **S16**, 같은 연구진 SISPAD2020,pp.133–136, Eq.(3),Figs.6/8/9 | 생성 위치별 사건 집계와 역방향 II를 구분해 분석한다. | 출생 위치를 합쳐 버리지 않고, drift 반대편의 first-II도 원자료에 보존한다. |
| **S17**, Pilotto et al., Front.Phys.10:944206(2022), Sec.4–5/Fig.14 | FBMC로 비국소 모델을 검증하고 빠른 NLHD/RPL을 사용하는 모델 체계를 실제 비교한다. | 미시 모델→축약→대규모 조건 탐색이라는 순서를 채택한다. X-ray 생성/시간 모델의 수치를 SWIR 소자에 이식하지 않는다. |

S15는 공개된 저자 논문 본문(Sec.II/III 및 결론)을 웹으로 확인했지만 repository PDF 다운로드는 실패했다. 이를 로컬 PDF까지 확인한 것으로 기록하지 않는다. S16은 PDF4쪽 전체를 읽고 pp.3–4를 이미지로 확인했다. S17은 Sec.2–5와 pp.10–11의 그림·식을 확인했다. 출처 링크·해시·검토 범위는 §12와 manifest에 남긴다.

이 결론은 '간단한 재귀식이 쓸모없다'는 뜻이 아니다. **어느 상태를 버려도 되는지 확인한 뒤 사용하는 축약 모델이 필요하다**는 판단이다.

### 0.3 재료와 엔진을 먼저 구분한다

| 계산 경로 | 입력의 성격 | 허용하는 결과 이름 |
|---|---|---|
| 원문 law 검산 | GaN enabled A/Ecrit/m/threshold | 원문법칙 기반 재귀 검산. 미시적으로 산출한 계수라고 하지 않음 |
| 유효 수송 MC | 명시한 분산/유효질량·에너지/상태별 산란율·II율·자손 배분 | 해당 가정의 effective MC와 MC 유도 재귀. 실제 FBMC라고 하지 않음 |
| full-band MC | 3D 밴드/속도·상태 전이·유효 범위와 원문 근사의 일관된 재료 데이터 | 해당 재료·모델의 FBMC와 MC 유도 재귀. 모든 과정이 first-principles라고 일반화하지 않음 |
| FPA-S 적용 | 실제 또는 제약된 고에너지 상태·산란·광생성·전계·수집 조건 | 증거 수준에 따라 조건부 시나리오/모델 예측/실험 검증을 구분 |

단순히 파라미터 파일에 PbS라고 쓰거나 GaN/GaAs의 값을 넣어 실제 FPA-S를 계산했다고 하지 않는다. 이동도 한 값만으로 고에너지 포논·II율과 자손 배분을 정할 수 없다. 그것들을 자유롭게 맞춘 MC는 여전히 유효 모델이며, fitting의 비유일성을 보고해야 한다.

**순서 결정:** GaN100nm 재귀 검산을 먼저 유지한다. 첫 미시 수송 benchmark는 선형 APD와 MC→비국소 연결을 직접 다룬 GaAs S15/S16을 우선 대상으로 삼고, S14 SPAD triggering은 후속으로 둔다. 이는 GaN full-band까지 쉽게 구현할 수 있다는 주장이 아니다. GaN의 KI/상태 데이터가 확보되면 별도 재료 backend로 검증한다. FPA-S는 그 다음 단계이며, 원문 재료가 검증됐다고 자동 승인하지 않는다.

미시 재료 데이터가 없으면 그 경로의 실행은 중단한다. 가상 rate로 인터페이스를 시험할 수는 있지만 manufactured fixture 또는 가정 시나리오로만 표시한다. empty backend를 성공한 FBMC 기능처럼 노출하지 않는다.

### 0.4 출생 상태와 첫 사건 자료의 정의

MC가 시작되는 상태를 q로 둔다. 장·접촉·온도가 고정되고 carrier 간 상호작용을 무시하는 범위에서, **q를 알면 이후의 확률 법칙이 정해지도록** 상태를 정의해야 한다.

- full-band 기본 상태: carrier종, 위치 s, band와3D k. coherent KI가 필요한 모델이면 복소 진폭/위상 규약 등 이후 전이에 필요한 상태도 포함한다.
- 유효 MC: carrier종, 위치, 에너지, 이동 방향/각도 및 사용 모델이 요구하는 valley 등.
- optical primary, 외부 injection, II daughter의 출생 종류·에너지·방향은 별도 metadata로 보존한다. 물리적으로 동일한 q라면 같은 법칙을 사용하되, 이 세 집단의 조건부 분포가 같은지는 검사한다.

한 kernel 표본은 **출생→첫 II 또는 첫 경계 탈출**까지만 추적한다. II가 일어나면 원래 hot carrier를 종료하고 대체되는 세 자손의 상태(q1,q2,q3)를 같은 위치·시각에 기록한다. 이 표본 생성에서는 자손의 전체 cascade까지 재귀 호출하지 않는다. 후속 상태는 다음 kernel 조회에서 처리한다.

필수 기록:

```text
dataset/model/field/boundary/version ID
initial q, birth kind, trial/seed ID
endpoint: first_II / left_exit / right_exit / unsupported_loss / censored
first endpoint position/time; signed displacement; arc length
first-flight induced charge and energy budget
II event: joint daughter states, species and birth time
numerical error, rate-range exit and termination reason
```

발생 위치를 drift 방향으로 정렬한 histogram과 실제 시간상 첫 사건은 다를 수 있다. 역방향 이동·재방문을 보존한다. 소자 밖 unbounded 첫 사건 거리만 얻은 뒤 다른W의 경계를 덧씌우면, 경계를 먼저 통과했던 경로를 잘못 포함할 수 있다. **W/경계/전계가 바뀌면 stopped-flight kernel을 재생성하거나 그 경계를 정확히 반영하는 검증된 조회기를 사용한다.**

### 0.5 첫 사건 자료를 재귀식으로 연결하는 수학

이 절은 조건부 기대값과 전하 회계로부터의 **독립 도출**이다. 새 경험식을 fitting한 것이 아니다. carrier 간 상호작용/공간전하 피드백이 없고, 자손 이후의 물리가 출생 상태로 결정되며, terminal 신호가 경로별로 합산된다고 가정한다.

상태를 a,b bin으로 이산화한다. 한 상태a에서 독립적으로 시작한 표본이 N_a개일 때,

```text
P_II(a)    = first-II 표본 수 / N_a
P_exit(a)  = 좌/우 경계 탈출 수 / N_a
P_cens(a)  = 관측/자원/범위 한도 중단 수 / N_a
P_loss(a)  = 모델이 별도로 정의한 loss endpoint 수 / N_a

T_ab = (1/N_a) Σ[first-II 표본] Σ[j=1..3] w_b(q_j)
r_a  = (1/N_a) Σ[모든 완결 표본] Q_first-flight / q_elementary

g_a = r_a + Σ_b T_ab g_b
(I−T)g = r
```

w_b는 자손 상태를 보존하는 이산화/보간 가중치이며 각 자손에 대해 합1이다. T는 **자손 기대 개수 연산자**이므로 확률행렬이 아니다. 완결된 세 자손 사건에서 `Σ_b T_ab = 3 P_II(a)`다. 이를1로 정규화하면 증배를 제거하는 오류가 된다. endpoint probability는 `P_II+P_exit+P_loss+P_cens=1`을 만족해야 한다. 초기 지원 범위는 P_loss=P_cens=0인 경우다. 후속 loss 모델은 물리적 terminal reward와 상태를 별도로 정하기 전 사용하지 않는다.

Q_first-flight는 그 carrier의 출생부터 첫 사건/탈출까지의 단자 유도전하다. fully depleted 이상 평행판에서 오른쪽 단자 신호를 전자+s 이동에 양으로 정하면,

```text
phi_w(s)=s/W
Q_first-flight/q = −(q_s/q)[phi_w(s_end)−phi_w(s_birth)]
```

역방향 구간은 부호를 포함한다. weighting potential은 수송을 만드는 실제 전위와 다르다. 단순 평행판/완전 공핍 조건이 아니면 적합한 weighting 모델/일반화된 Ramo 조건을 먼저 검증해야 한다. 복잡한 BHJ에 무조건s/W를 적용하지 않는다.

g_a는 '초기 carrier상태a에서 기대하는 전체 수집 신호의 Q/q'다. 먼저 optical/injection 상태에서 시작한 flight를 적분하고 이후 자손에 g를 연결한다. 이 최초 source projection은 II자손 출생분포와 구분한다.

같은T에 terminal reward를 다르게 주면 캐리어 수, 전하, 일부 사건 수의 기대값을 각각 계산할 수 있다. 다만 기존 z/y의 '최종 후손 수'와 측정 단자 전하를 항상 같은 양으로 부르지 않는다.

**기존 식으로의 환원:** 단방향·cold reset·완전 수집이면 a=(종,s)로 줄어 T가 `[[2Ke,Ke],[Kh,2Kh]]`가 된다. terminal count reward는Se/Sh이고 기존 z/y 재귀를 얻는다. 이 조건에서 내부 pair의 g_e(s)+g_h(s)는[z(s)+y(s)]/2와 같다. 일반 backscattering/loss 모델에서는 단자전하를 먼저 계산해 그 등식의 조건을 확인한다.

### 0.6 상태 축약과 계산 비용에 대한 결정

full-state를 모두 촘촘한dense matrix로 만들면 실용적이지 않을 수 있다. 따라서 **reference MC의 상태 계약은 충분하게 유지하고, 빠른 재귀용 상태만 검증하며 줄인다.**

| 축약 단계 | 보존 상태 | 승인 조건 |
|---|---|---|
| L0 | 종+위치, cold/reset law | GaN 원문법칙 검산에 사용. 실제 MC와의 동등성은 별도 검사 |
| L1 | 종+위치+출생 에너지+방향, 필요시band/valley | birth-class별/holdout 조건의 직접 MC 전하와 일치해야 함 |
| L2 | 각도/3Dk/추가상태를 더 세분화 | L1의 bin 내부 이력 차이와 tail 영향을 줄여 검증 |
| 축약 실패 | 직접 MC 결과만 유지 | 빠른 모델이 검증됐다고 표시하지 않음 |

같은bin 안에서도 optical/II 출생, 높은/낮은에너지, 방향 등에 따라 미래 분기/전하가 다르면 필요한 상태가 빠진 것이다. 조건부 test를 하고 bin/상태를 확장한다. 단순히 gain만 다시 fitting해서 차이를 숨기지 않는다. 모든 결과를 하나의α(E),β(E)로 되돌릴 필요는 없다.

새로운 상태bin으로 들어가는 자손과 드문 고에너지tail도 coverage를 검사한다. 출현빈도가 낮다고 자동 삭제하지 않는다. 드물어도 증배 기여가 클 수 있기 때문이다. 충분한 표본/범위와 직접 MC 교차검증을 확보하지 못하면 '상태/통계 coverage 미확정'으로 둔다. 속도 향상은 benchmark 후 판단하며 몇배 빨라진다고 선약하지 않는다.

geometry/W,field profile,V,T,재료/수송 모델,경계,상태격자,seed 정책과 sampling budget을 kernel manifest/hash에 묶는다. 다른400/800nm나bias에 낡은 finite-device kernel을 재사용하지 않는다.

### 0.7 통계·종료·임계 처리

first-II만 모아 정규화한 PDF는 `P(first II | 소자 안에서 II 발생)`다. 전체 N_a를 분모로 하는 unconditional event mass와 boundary escape를 같이 보존해야 한다. 경계탈출은 이 문제의 실제 endpoint이고, 계산예산 중단은 미확정 censor다. exit를 단순한 통계 censor로 취급해 이온화 질량을 부풀리지 않는다.

초기 승인 규칙은 unsupported loss/censored가 없는 범위의 완결 kernel이다. 자원 한도 표본을 버리거나 완료표본으로 재정규화해 gain을 반환하지 않는다. 예산을 늘려도 불충분하면 미확정으로 둔다. 향후 검증된 상하한/competing-event 처리가 있을 때만 예외를 추가한다.

각 출생 상태에서 독립 first-flight 실험을 구성한다. 전체cascade에서 모은 자손은 root history 안에서 상관이 있으므로 각 자손을 독립표본으로 세어 SE를 줄이면 안 된다. 그런자료를 사용할 경우 root-history 단위 resampling/상관 처리가 필요하다. 직접 검증 MC는 kernel 생성과 분리된 seed pool을 사용한다.

유한 기대해는 source에서 도달 가능한 subcritical 연산자에 대해 검사한다. 큰resolvent `(I−T)^−1`에서는 작은 kernel 오차도 커진다. 1차 도출은 `delta g ≈ (I−T)^−1(delta r + delta T g)`다. 따라서 solver residual1e-10이 MC유도물리정확도1e-10을 의미하지 않는다. near-critical은 비용한도/상태범위/통계불확실성 때문에 승인할 수 없는 별도영역으로 남길 수 있다.

평균 신호만 필요하고 field가 외부고정이면 cascade를 계보순으로 계산해도 경로합을 만들 수 있다. 하지만 live population threshold,상호작용,quenching 등을 계산할 때는 공통시간/event ordering이 필요하다. 기존stack의길이를동시개체수로해석하지않는다.

### 0.8 직접 MC와 재귀의 검증을 세 층으로 분리한다

| 검증 층 | 비교 내용 | 통과가 의미하는 것 |
|---|---|---|
| 수학/수치 | 고정kernel의반복해·직접해·독립극한·전하보존 | 같은방정식을정확히푸는지 |
| 축약/통계 | 충분한상태의직접MC와재귀,RPL과재귀 | kernel추출·상태축약·통계처리가같은물리를유지하는지 |
| 재료/실험 | source에근거한수송모델과별도실험조건 | 모델의실제설명력과적용범위 |

기존 GaN의확률합1e-10/residual1e-10/동일kernel직접해차1e-9/grid1e-3는 첫 층 기준으로 유지한다. MC기반kernel에는별도로표본·상태이산화오차가있다.

**초기 공학적 목표(문헌 보장치가 아닌 설계 기준):** 일반 subcritical benchmark에서 MC-재귀 평균전하 차이의95%구간이 기준평균의±1% 안에 들어오는지 검사한다. 수치/격자기여는그보다작은0.1%수준으로분리하고, 직접MC통계구간이너무넓으면동등성통과가아닌표본부족이다. heavy tail/상관/작은표본이면단순정규SE의coverage를가정하지않고history단위분포와재표본화를검토한다. 예산상불가능한점은미확정이다. 실험허용오차는측정/판독오차로따로정한다.

검사조건은경계/내부생성,100nm GaN law fixture,확보된GaAs여러폭·전계,hot/cold birth,역방향허용/강제단방향의ablation,II-off,field knot/격자와state-bin refinement를포함한다. 차이가크면축약실패를기록하고후속물리를증가시킨다. 같은최종gain만맞는지보다출생별event/escape/전하도같이검사한다.

### 0.9 물리 보정과 독립 예측의 구획

재료별로 하나의 model/parameter set을 정하고,모든두께/bias에공통사용한다. source가허용한조건부온도법칙등은명시한다. 각곡선마다다른phonon/II계수를골라맞추는모델은이번목표가아니다.

1. 밴드/수송·산란 입력을출처와유효범위로정한다. source방법의검증을먼저한다.
2. 보정이필요하면사용한v(E),α/β또는다른독립자료와자유parameter를기록한다. 보정에쓴관측량을독립검증이라고부르지않는다.
3. kernel은MC에서추출하며실험M을맞추는추가자유parameter를두지않는다. 상태축약오차는정확도문제로처리한다.
4. directMC와recurrence에대해보정에쓰지않은두께/전계/주입을검증한다. 같은geometry를다시계산하는수치일치와새geometry예측을구분한다.
5. 사용자자료가EQE비/J한종류뿐이면미시적율여러개가동시에식별된다고주장하지않는다. 가능한parameter family/감도와필요한추가실험을보고한다.

우리소자에서II가있는모델이측정을맞추는것과II만이가능한메커니즘이라는것은다르다. trap/contact/수집변화를동일자료에서반례로검토해야한다. 아직그대안모델이없다면기작입증을완료했다고하지않는다.

### 0.10 광생성과 EQE까지의 완전한 연결

optical data로흡수확률 A_abs(λ)와조건부출생상태분포 B_opt(q_e,q_h|V,λ)를정한다. 자유전하생성수율η_free는흡수와구분한다. 원자료가깊이profile이면일반적분으로사용하고,단순Beer–Lambert는명시한가정일때만사용한다.

```text
Y_Q,on(V,lambda) = E_Bopt[g_e(q_e)+g_h(q_h)]
EQE_model,on = A_abs(lambda) eta_free(V,lambda) Y_Q,on
J_ph,model = q Phi_inc,area EQE_model,on
R_model(V;Vref) = EQE_model,on(V)/EQE_model,on(Vref)
```

Y_Q는입력free pair당기대단자전하(Q/q)다. 완전수집/비증배시1이고그조건에서M과연결된다. 수집손실등이있는경우이를곧바로'순수증배M'이라고라벨링하지않는다. 곱식은한흡수사건의분리/출생/신호정의를구분한우리측정모형이며,다중광자·비선형/feedback범위까지일반화하지않는다.

같은전계·광생성·접촉에서II만OFF로둔Y_Q,off도계산가능한범위에서검산한다. `Y_on/Y_off`는주어진모형내II ON/OFF효과이며실험에서II만을분리한측정이라는뜻이아니다. OFF가0/불명확하면그비를반환하지않는다. η_free/수집이bias에따라바뀌면EQE비는그영향도포함한다. 외부측정의증배후J를B_opt의절대입력으로되돌려넣지않는다.

### 0.11 구현 단위·데이터 계약·실행 경계

| 단위 | 책임 / 필수 산출물 |
|---|---|
| material provider | 모델 종류/범위/원문/단위/parameter hash,band/rate/final-state interface. source없는값자동보충금지 |
| transport flight | q에서firstendpoint와세자손상태·reward·에너지잔차,검증된RNG |
| direct avalanche | 독립root history를완결,전하합/계보·종료사유. 필요전시간정보저장 |
| kernel builder | 상태별rawcounts/probability/expectedoffspring/reward/통계오차·coverage |
| recurrence | sparse가능연산자,finite-mean/잔차/grid/state검사,iteration trace |
| optical/measurement | birth분포·절대flux와평균신호분리,EQE/J·Vref정의 |
| validation | 수치/축약/실험판정을별도로저장,seed/출처/버전·holdout보존 |

핵심kernel dataset은`scenario+material+field+boundaries+birth-state bins+raw event counts+joint daughters+reward+sampling/termination+hash`를보존한다. 단지PDF그림하나를저장하는것과다르다. 물리입력이변경되면유효cache인지검사하고재생성한다. 큰데이터를HTTP1MB JSON에담지않고ID/manifest와별도array파일로참조한다.

UI는같은앱의통일된폼에`원문law 검산 / 수송MC 유도 / full-band`를명시적으로구분하는설정으로설계한다. law모드의A/Ecrit와MC모드의산란데이터를동시에권위입력으로받지않는다. Figure선택은동일폼을채우는preset이고미시적계산을생략한기성곡선재생이아니다. 신규미시엔진언어/가속은데이터와benchmark후결정하며,기존JS재귀모듈에물리없는stub을완성기능으로넣지않는다.

### 0.12 이번에 실제로 검산한 것과 아직 실행하지 않은 것

[연결 수학 검산 스크립트](research_questions/audit_branching_bridge.mjs)와[실행 기록](research_questions/branching_bridge_audit.json)을추가했다. 기존5점GaN first-event 가중치에서 T를만들고,terminal count reward와first-flight 전하reward를각각풀어비교했다.

- count기대값과전달예제반복해의최대차: 약8.21×10^-12.
- 완전수집pair의전하수율과기존(z+y)/2의최대차: 약4.44×10^-16.
- 같은primary first-II확률0.2에cold/hot자손의향후분기확률만다른**인공수학반례**에서는기대후손수가약1.5714와2.0으로달라졌다. 첫II위치/확률만으로후속증배가유일하게정해지지않음을확인하는목적이며재료데이터가아니다.
- incomplete row의확률을재정규화하지않아야한다는회계예도기록했다.

이검산은연결식의부호/계수/환원을확인한것이다. FBMC엔진,MC추출kernel,상태축약성능,GaAs/PbS예측을구현/실행한것이아니다. 실제이행순서는`GaN law 검산유지 → 확보된미시데이터/backend검증 → 직접MC → first-flight kernel → recurrence/charge교차검증 → holdout/실험`으로정한다.

**닫힌 문제:** 무엇을추출해어떤식으로재귀에넘길지,기존식과어떻게연결되는지,어느검증을거쳐야하는지,관측EQE와어떻게연결되는지.

**실제 데이터 대기:** GaAs/GaN중선택backend의충분한미시입력,사용자E/G/law·출생/수집조건,Vref정당화와실측불확도. 설계논리가완결되어도이숫자들은생성되지않는다. 미확보입력은시나리오/제한표시로유지한다.

### 0.13 temp.md 제안의 채택·수정 사항

`temp.md`는 검토 입력으로 보존하며 구현 스펙의 정본은 이 절과 §0.1–0.12다.

- 시간순 birth/exit와 finite-window triggering의 분리는 후속 SPAD 경로에 채택한다. 현재 평균 전하 경로에는 무조건 event queue를 요구하지 않는다.
- 'RPL에 band data를 연결하면 FBMC'라는 표현은 충분하지 않다. 밴드 속도·상태별 사건·최종 상태 선택·자손 법칙까지 일관된 backend가 필요하다.
- 원문의30개 triggering에서 initial carrier를 제외한 II-tagged carrier만 센다는 해석은 원문으로 유일하게 확정되지 않았다. 후속 개발은 total live/태그별 live를 모두 기록하고 count convention·threshold sensitivity를 명시해야 한다. ID 유지 방식으로 물리적 동일 입자의 집계가 바뀌어서는 안 된다.
- first-II 위치 PDF만 기존 cold-reset 재귀식에 대입하는 연결은 일반 해법으로 채택하지 않는다. birth-state와offspring/reward를보존하고축약검사를한다.
- Fig.9를먼저그리는것보다현재소자관측량에맞는평균전하/응답비와독립검증을우선한다. SPAD triggering은별도관측량이다.

## 1. 현재 결정과 준비도

**단계A:** 기존 `fresh_sim` 앱 안에 별도 **1D 충격이온화 재귀 증배 모드**로 원문law 검산을 유지한다. **전체개발목표는 §0의 수송MC→상태를보존한재귀 연결**로 확장했다. 기존 시뮬레이터 전체를 full-band 엔진으로 변형하지 않는다. 같은 앱 안의 모듈과 별도 프로젝트는 다른 개념이다. law재귀 자체에는 Python/DFT/GPU가 필요없지만 미시엔진은 별도 데이터·수치실행 경계를 갖는다.

**이행 목표:** GaN 수치 검산 → 미시수송 모델/원문 검증 → MC유도kernel/재귀 동등성 → FPA-S/PbS QD·유기 매트릭스 소자의 조건부 메커니즘 평가. 시간·잡음·SPAD breakdown 확률은 후속이며, 실제 FBMC는 데이터가 확보된 재료 backend에서만 진행한다.

확정 사항:

- 입자는 원자 이온이 아니라 전자·정공이다. 전자 사건은 `e→2e+h`, 정공 사건은 `h→e+2h`이며 사건당 순증가 e/h 한 쌍이다.
- 공간은 넓은 평면 소자의 수직 두께 방향1D. 3축 계산/합산은 하지 않는다. y(x),z(x)는 후손 평균 함수다. UI에서는 공간 s와 후손 z(s),y(s)를 구분한다.
- W는 입력값이며 400nm/800nm 사용자 시나리오를 고려한다. 광활성층 전체에서 수송과 증배를 허용하되 실제 II 위치는 전계·dead-space·hazard가 결정한다.
- 사용자 메커니즘은 내부에서 엑시톤 분리 후 **자유 전자·정공**이 이동·이온화하는 가설이다. 분리 전 엑시톤을 자유 carrier와 같은 입자로 처리하지 않는다.
- 외부 E(s,V)를 우선 받고 초기 시나리오는 균일장이다. field profile과 균일 E 입력은 배타적 모드로 설계한다. 단자 전압과 활성층 내부 적분 전압은 구분한다.
- 출력은 평균 gain, 반복 M과 변화량, 위치별 z/y/Mpair, first-II/escape 확률, 초기 수치 대입, 수렴/미해결 진단이다. 시간/noise/실험 breakdown은 초기 범위 밖이다.
- 측정 관측량은 기준전압 대비 **EQE 응답비**다. 아래 §4의 조건 없이는 순수 II gain과 같은 것으로 취급하지 않는다.

**준비도:** GaN 수치 검산용 계산 모드의 상세 설계로 진행할 근거는 있다. FPA-S 절대 gain 예측은 law·전계·생성분포·primary 기준이 미확보여서 준비되지 않았다. 사용자가 수동 검토 후 착수할 수 있도록 gate를 §11에 유지한다. 이번 통합은 구현 착수나 실험 메커니즘의 승인과 다르다.

## 2. 논문·코드가 이미 제공하는 것

### 2.1 GaN Part I/II

S01 Part I은 NL-EPM 밴드·파동함수, DFPT 포논, 상태별 산란과 KI 밴드 간 전이를 포함해 bulk 수송·이온화를 계산한다. S02 Part II는 그 수송 모델을1D APD에 적용하고, 추가로 hard-threshold/equal-reset 재귀 모델을 제시한다. **Part II의 재귀 모델을 구현하는 데 Part I FBMC 전체가 선행되어야 하는 것은 아니다.**

S02의 enabled law는 `a_en(E)=A exp[−(Ecrit/E)^m]`이며 m은 전계 의존 지수다. 질량이 아니다. S01 bulk 표와 S02 enabled 표는 다른 입력이다. GaN 상수를 PbS 물성으로 사용하지 않는다.

| S02 Table II, Γ-A | A [m^-1] | Ecrit [V/m] | m | effective threshold [eV] |
|---|---:|---:|---:|---:|
| 전자 | 6.138×10^7 | 6.656×10^8 | 1.562 | 3.5 |
| 정공 | 4.181×10^8 | 1.181×10^9 | 1.244 | 3.5 |

출처는 S02 PDF p.8/인쇄 p.7 Eq.(4),Table II. cm^-1와V/cm→SI는 각각×100이다. 균일4MV/cm에서 a_en≈6.69753×10^6m^-1, b_en≈8.94008×10^6m^-1, d=8.75nm다. 유효 threshold와 GaN Eg=3.52eV 또는 k별 미시적 II onset을 같은 숫자로 강제하지 않는다.

### 2.2 기존 코드와 전달 예제

- `fresh_sim/core/nonlocal.mjs`: 같은 hard-threshold 재귀를 선형 연립방정식으로 푼다. 경계 e/h, 내부pair, generation 평균, 격자 refinement와 residual을 제공한다.
- `FBMC/GaN_PartII_recurrence_worked_example/gan_part2_recurrence.mjs`: Picard 반복으로 중간 z/y·gain을 보여주는 전달 예제다.
- 같은 GaN law/4MV/cm/100nm의5·21·101·201점에서 gain 차이는 약4.2×10^-12 이내였다. **동일 커널의 수치 동등성**이며 실제 소자 재현이나 모든 비균일 조건 검증은 아니다.
- 예제 W=100nm는 설명용으로 설정된 값이다. source Figure의 실제 소자 구조라고 표시하거나 원문 Fig.7 재현 배지를 부여하지 않는다.

원문 자체도 모든 실험을 재현한 것은 아니다. S02의 McClintock A는 정보 부족으로 유보했고 Limb의 명목300nm 구조는 계산과 실험 breakdown이 달라 추가 정보 필요성을 논의한다. S01의 일부 drift velocity 실측 불일치도 남는다.

## 3. 재귀 모듈의 수식·입력·출력 계약

### 3.1 경로와 평균

새 carrier가 출발해서 전계 일이 threshold에 도달할 때까지는 II가 불가능하고, 이후 enabled hazard를 적용한다. 균일장에서는 d=Ei[eV]/E[V/m], `h(l)=0(l<d)`, `h(l)=a_en exp[−a_en(l−d)](l≥d)`다. 비균일장에서는 출발점부터 전계 일을 적분한다. 현재 모델은 drift 방향이 고정된 비음수 전계 크기를 사용하므로 전계 반전/확산/3D 궤적은 범위 밖이다.

행별 first-event 가중치 Ke/Kh와 무II 탈출 Se/Sh를 만든다. 각 행은 `ΣK+S=1`이어야 한다.

```text
z^(r+1) = Se + Ke [2z^(r)+y^(r)]
y^(r+1) = Sh + Kh [z^(r)+2y^(r)]
u=[z,y]^T,  B=[[2Ke,Ke],[Kh,2Kh]],  u^(0)=1
u^(r+1)=S+Bu^(r),  직접해 (I−B)u=S
Mpair(s)=[z(s)+y(s)]/2
Me=[z(0)+1]/2,  Mh=[y(W)+1]/2
```

z/y는 초기 carrier를 포함한 후손 수 평균이고 경계 z(W)=1,y(0)=1이다. 이전 z/y를 동시에 사용하는 Jacobi 방식이어야 전달한 분기깊이 trace와 대응한다. r은 **허용한 분기 깊이**이며 시간·실제 총충돌 횟수가 아니다. 실제 사건 트리는 추가 난수 표본이 있어야 한다.

선형 보간의 자기 노드 가중치는 실제로 dead-space 안에서 II가 발생했다는 뜻이 아니다. 실제 사건 위치와 solution interpolation weight를 구분한다. first-II 위치·전계축 변위·실제 arc length도 다르다.

hard-threshold 분포 아래에서 `E[L]=d+1/a_en`, `1/a_en=1/a_bulk−d`가 도출된다. 이것을 모든 FBMC 분포에 대한 항등식으로 일반화하지 않는다. 두 표의 독립 피팅도 모든 전계에서 정확히 같아야 하는 것은 아니다. 변환 분모가0/음수면 clipping하지 않고 적용범위를 조사한다.

### 3.2 입력과 배타/필수 규칙

| 영역 | 필드/조건 |
|---|---|
| 물리 범위 | material/source,온도·방향·유효 범위. 재료명만 바꾸고 타재료 law를 남기지 않음 |
| 두께·전계 | W>0, 균일E 또는0..W를 덮는 profile,원점·drift방향·내부전압 정의. 모드 배타 |
| law | e/h 각각 A,Ecrit,m,threshold,enabled/bulk 명시. 미확보 필수값은1로 대체하지 않음 |
| 주입 | electron/hole/pair/generation 중 1개. pair는 위치, generation은 비음수 profile과 양의 적분 필수 |
| 수치 | gridPoints,반복/잔차/격자 tolerance,반복한도,refinement,trace상세도·예산 |
| 측정 비교 | light/dark J,EQE,파장·flux,Vref,DC/AC·보정 상태. gain 계산 필수 입력과 분리 |
| 선택 전류 환산 | 정의된 primary와 필요시 면적/시간창. 증배후전류를 다시입력으로 쓰지 않음 |

수동 입력/논문 프리셋은 같은 폼·요청·계산 경로를 사용한다. JSON은 폼에서 조립하며 필수 직접 편집을 요구하지 않는다. inactive stale 필드는 미전송하고 중복/필수/단위 오류는 해당 입력으로 이동해 표시한다.

### 3.3 진단과 출력

반복 change와 실제 residual을 별도로 검사한다. 직접해 교차검산·확률 보존·격자 수렴·비음수성도 구분한다. spectral radius 추정은 관련 branching operator의 보조 진단일 뿐 실험 breakdown 판정이 아니다. near-critical에서 도달가능 부분공간·조건수·격자오차도 고려한다.

미수렴/overflow/입자·시간한도/비물리/격자미확인을 분리한다. 최종 gain을 확정할 수 없으면 null과 사유를 주고 truncated-depth trace만 별도로 표시한다. 실패한 시행/경로를 버려 survivor bias를 만들지 않는다.

출력: 최종 선택M/Me/Mh·공간 z/y/Mpair, iteration M/change/residual·증분, first-II/escape/dead-space·정규화오차, 선택확률행과 수치대입, 적용가정·단위·입력/코드hash·종료사유. '12회 trace'는 문맥상 **1·2회**로 잠정 해석했고 r=12도 검산값을 보존했다. 표시요구의 정확한 의미만 최종 확인한다.

## 4. 측정 EQE비·광전류와 모델 M의 연결

같은bias/온도/단위/부호로 `Jph=Jlight−Jdark`를 정의한다. magnitude는 차감 후 표시한다. EQE가 이미 lock-in/차감 결과이면 dark를 다시 빼지 않는다. DC Iph/P와 AC dI/dP는 비선형에서 다를 수 있어 측정 정의를 받는다.

단색광의 fraction EQE는 `EQE=Jph hc/(qλP_area)`다. %는fraction과 구분한다. 같은λ/flux/조사영역의 DC 조건에서는 EQE비가Jph비와 같고, 광입력이 다르면 photon flux로 정규화한다(S12/S13).

```text
R_EQE(V;Vref)=EQE(V)/EQE(Vref)
EQE(V)=EQE_primary(V) M_eff(V)        [조건부 분해]
R_EQE=[EQE_primary(V)/EQE_primary(Vref)] × [M_eff(V)/M_eff(Vref)]
```

따라서 기준전압에II가 없더라도 primary 분리·수집이 달라지면 R_EQE≠M_eff다. 초기에는 측정R_EQE,계산M_eff,계산R_model=M_eff(V)/M_eff(Vref)를 별도 표시한다. 독립primary가 없으면 순수II기여를 확정하지 않는다.

Vref 후보는 응답 plateau·광세기 선형성/ratio 일관성·여러파장/두께·대조/II-off수집모델로 제약할 수 있다. 한 근거만으로 모든 대안메커니즘이 배제되지는 않는다. 후보숫자·선정이유를 기록하고 fitting에 맞춰 사후 이동하지 않는다.

내부생성은 단일통과·상수흡수에서 `gλ(s)=γλ exp(−γλs)`로 가정할 수 있다. 깊이에 일정한 η_free라면 `G_free=η_free(V) Cλ gλ`의 일정인자는 완전수집 가정의 `M_G=∫gMpair/∫g`에서 상쇄된다. **깊이에 일정하다는 것과 전압에 일정하다는 것은 다르다.** 총J만으로 깊이분포를 복원할 수 없고 반사·다층간섭·위치별수집은 별도다.

1550–1600nm의 파장별 γ/profile은 아직 없다. 사용자가 허용한 명시적 가정값은 감도분석 시나리오로 사용할 수 있지만, GaN 광학값의 PbS 이식이나 논문재현/실제재료예측으로 표시하지 않는다.

완전수집·평행판·같은정의의 primary에서 `R_pair=|I_primary|/q`, `N_pair=|Q_primary|/q`, 전류밀도는I=J A_dev다. q=1.602176634×10^-19C(S06). 한pair의 두carrier 유도전하는 q(W−s)/W와qs/W로 합q다(S10 적용도출). 2q로 나누지 않는다. gain은 저주입에서 절대flux와독립이고 전류크기는출력규모를 정한다. dark전체를M배하거나 측정후전류를입력으로다시증배하지 않는다.

## 5. 수치 검산과 승인 기준

고정 GaN/4MV/cm/100nm worked fixture이며 실제Fig.7 구조가 아니다. [검산 스크립트](research_questions/verify_q20.mjs), [결과](research_questions/q20_verification.json). 루트에서 `node FBMC/research_questions/verify_q20.mjs`로 재실행한다.

| 검산 | 값/기준 |
|---|---|
| 고정201점 Me/Mh | 2.490416468825803 / 2.9264036150098156 |
| 5점 첫반복 Me/Mh | 1.4572732947968208 / 1.5577067849439055 |
| 5점 두번째 Me/Mh | 1.8056918438211236 / 2.023044643367461 |
| 참고 5점r=12 Me/Mh | 2.5492045147473394 / 3.00601522925687 |
| 201점 반복잔차/확률합오차 | 약4.86×10^-13 / 약3.55×10^-15 |
| 같은201커널 직접해 gain상대차 | e/h 모두약1.2×10^-12 이내 |
| 201→401 후 Me | 2.490384363325095 |
| refinement 선택gain/공통profile 정규화최대변화 | 약2.11×10^-5, 기준10^-3 통과 |
| II-off | 모든허용주입에서M=1 |

초기 기준: 확률합오차≤10^-10,반복상대잔차≤10^-10,동일kernel 직접해와상대차≤10^-9,격자변화≤10^-3. vector residual은 `max_i |u−S−Bu|/max(1,|u_i|)`로 제안하며 iterate change와절대잔차도기록한다. profile은같은물리좌표에서비교하고 분모max(1,|fine|)는혼합절대/상대지표임을밝힌다.

201점 regression과refinement는별도다. 자동401점결과가201점golden과같아야하는것은아니다. 표시8자리값을1e-10정밀도정답으로취급하지않고 full-precision값과검증tolerance를사용한다. near-critical의수치한계/비물리해/중단을실험breakdown으로부르지않는다.

추가검증: α/β=0,dead-space가경계를초과,국소극한,β=0에서exp(αW),비균일전계/반사쌍/knot불일치,생성분포scale불변,수치예산/오류,manual/preset동일성,필수·배타필드오류이동,취소,실제브라우저QA와기존전체회귀. 원문curve허용오차는측정/판독오차로별도정한다.

## 6. 새 논문 S14에서 얻을 정보

**Dolgos, Meier, Schenk, Witzigmann (2011), J. Appl. Phys.110,084507, DOI [10.1063/1.3652844](https://doi.org/10.1063/1.3652844).** 사용자 제공 PDF11쪽(표지포함), 본문10쪽. **GaAs**,300K,55–500nm PIN의Geiger모드다. PbS·GaN 재료표가 아니며800nm는이논문의검토폭밖이다. 본문텍스트를읽고PDF pp.7–9의수식/기준/그림을이미지로확인했다.

### 6.1 당장 가져올 수 있는 판단

- **gain·breakdown확률·PDE·jitter를구분해야한다.** S14 Eq.(1)의PDE=ηq Pc Pb에서Pb는주입carrier의avalanche triggering probability다. EQE비나평균gain M이아니다. 평균M만으로Pb나jitter가정해지지않는다.
- **분기 후 에너지 reset은모델선택이다.** S14 Eqs.(15)–(17)는RKA로부터계산한secondary-energy량을활용해에너지를나누며 cold reset/equal1/3과다르다. 현재재귀의equal-reset을유지할수는있지만GaN/PbS미시수송과동등하다고주장하지않는다.
- **FBMC도근사·보정을포함할수있다.** 이논문은full-band에너지/DOS와valley별근사산란,RKA/CMA II,실험calibration을쓴다. full-band라는명칭이항상모든행렬원소계산·운동량보존·parameter-free를뜻하지않는다. 2009GaN과동일모델이아니다.
- **수송속도만맞아도II가맞는것은아니다.** Sec.II D는phonon/deformation-potential변화가high-energy tail과II에민감하다고논의한다. 사용자MC는mobility/drift보정만으로II law를확정하지말아야한다.

### 6.2 후속기능에 유용한 사건 정의

| 항목 | S14 원문내용 | 우리에게 필요한 구분 |
|---|---|---|
| 주입 | PDF p.8/인쇄p.7 Sec.III: p-side전자1개,Γ6 valley,10meV,t=0 | 내부광생성pair/높은초기에너지와다름. 메타데이터로보존 |
| triggering사건 | depletion영역안의total charged-carrier수가30초과 | 영역내동시개체수와누적II횟수/최종gain을혼동하지않음 |
| 관측창 | breakdown없으면500ps에종료 | 완전소멸과관측창내미발생/자원중단을분리 |
| 반복수 | 10^4회 independent numerical experiments | 확률/시간분포는표본수·성공수와함께보고 |
| Pb | 사건도달빈도에따른확률 | 정의된threshold/time window에서의finite-window확률. 영구self-sustaining과동치보장없음 |
| Vb | PDF p.9/인쇄p.8: Pb(Vb)=10^-3 | 운영상기준. 평균재귀의divergence/실험전압기준과다름 |
| Vex | Vr−Vb | 두께비교시고정Vr/고정Vex/고정E를구분 |
| tb,jitter | 사건도달시간의평균과σ=sqrt(E[tb²]−E[tb]²) | 도달하지않은시행은tb가없다. 후속구현에서는hit조건부통계·실패/미확정수를명시해야함 |
| current환산 | 55nm와Ref.14 saturation speed에서약**5.4µA** | 텍스트추출mA는오독. 페이지이미지의µA확인. 다른W/속도/전극에일반화금지 |

원문도near-breakdown시간곡선의peak를작은성공표본의낮은통계로설명한다. 원문의30개/500ps는참고기준이지FPA-S기본물리상수가아니다. 실제검출threshold·quenching·회로·공간전하조건을별도검증해야한다. 논문은tunneling을계산에서제외하고작은초기charge에서space-charge가중요하지않을것으로가정한다. 이가정이전체Geiger방전이나사용자BHJ에서도성립한다는뜻이아니다.

### 6.3 가벼운 FBMC 경로의 참고가 되는 구현법

S14 Sec.II A–C는3D k-space의full-band E/DOS를쓰면서실공간은1D1nm mesh를사용한다. k mesh는0.01×2π/a,IW87,125 cubes와48배대칭이다. box내선형에너지/일정velocity,저에너지Γ6<0.4eV의analytic nonparabolic처리,사전energy-interval검색목록을쓴다. 자유비행은산란·kbox경계·실공간경계·ensemble timestep중최소시간으로진행한다. Appendix A/B는valley할당과IW경계box가중치를설명한다.

Eq.(5)의phonon rate는valley/DOS기반효율근사이고,II는RKA(random-k,운동량보존조건을완화)와CMA(constant matrix approximation,보정계수)로고차원적분을에너지DOS적분으로줄인다(Eqs.(13)/(14)). 최종k상태선택도별도필요하다. 이방법을2009GaN의k별full matrix/KI와무차별혼합하면안된다.

추가입력은full3D밴드/속도/DOS·valley map,phonon에너지/전이parameter,II prefactor와보정실험,secondary-energy처리/최종상태sampler,device E와주입·threshold/time정의다. 본문의그림/몇개fitparameter만으로데이터셋이완결되지는않는다. S14TableII의N,D,Λii는calibrated점추정이지현재폼의A/Ecrit/m가아니다. 단위도산란율s^-1와거리당계수m^-1를구분해야한다.

**수동감사항목:** Eq.(15)의동종secondary2개인자와Eq.(16)의mean정의,Eq.(17)의random split은원문그대로기록하되단위정규화된단일입자PDF라고임의해석하지않는다. 구현전분포정규화·factor2·양의에너지·Eg비용과총에너지보존을확인해야한다. '원문이secondary분포를모두정확샘플한다'고설명하지않는다.

### 6.4 새로 보강된 불확실성 정보

S14 PDF p.8/인쇄p.7은Fig.7/8의전체길이2σ bar를68%confidence interval이라고설명한다. 이는시뮬레이션관측량의error bar이며TableII parameter covariance를제공한것과다르다. 실제통계모형/σ추정은후속검증대상이다.

독립Bernoulli검산으로N=10^4,p=10^-3이면기대hit10회,표준오차sqrt[p(1−p)/N]≈3.16×10^-4로상대약31.6%다. 따라서Vb의희귀확률기준부근에서표본오차가크다는점을반영해야한다. 이값은원문의추가보고값이아니라직접계산이다. 0hit이어도p=0이입증된것은아니다. 독립동일Bernoulli가정에서단측95%상한은1−0.05^(1/N)≈2.995×10^-4다. [계산기록](research_questions/spad_statistical_checks.json).

### 6.5 Figure별 활용 수준

| Figure | 얻는정보 | 현재계획과의관계 |
|---|---|---|
| 1–4 | GaAs밴드·DOS·phonon rate | 후속재료엔진의전처리/검산대상. 재귀gain의즉시입력표아님 |
| 5 | phonon/II경쟁 | energy-MC calibration과tail민감도참고. 곡선만으로최종상태커널복원불가 |
| 6 | secondary energy | cold/equal-split가정비교참고. source-specific근사 |
| 7–8 | v(E),α/β보정·error bars | 수송과II를별도검증하는방법,Q17/Q22보강 |
| 9 | Pb(Vr),Pb(Vex),55/250/500nm | 후속stochastictriggering검증. 현재평균재귀로재현됐다고하지않음 |
| 10 | tb와jitter,같은폭조건 | 후속시간모델검증. 현재iteration축으로대체불가 |

폭이작을수록일부SPAD특성이유리하다는원문결론은**고정excess bias**,GaAs·검토폭·tunneling제외조건이다. 이로부터PbS400/800nm의고정전계/고정단자V 평균gain순서를바로결론낼수없다. PDE·시간jitter·excess-noise factor F도서로다른관측량이다.

## 7. Q01–Q22 최신 판정표

이표가기존질문문서의미해결상태보다우선한다. 채택은요구/가정의선택이며실험정당화와구분한다.

| Q | 최신판정 | 근거/남은조건 |
|---|---|---|
| 01 입자 | 해결 | 의뢰인e/h확인,S02/S03반응식 |
| 02 좌표 | 해결 | 의뢰인함수기호/공간1D확인,S02Eqs.(5)–(9) |
| 03 목표 | 채택 | GaN검산우선→원문조건검증→자기소자설명 |
| 04 gain | 조건부 | EQE기준비로확정. primary수집변화와II비를§4에서분리 |
| 05 광전류유형 | 부분해결 | light/dark보유확인. 실제파일·EQE차감상태·DC/AC필요 |
| 06 primary/Vref | 미해결 | 후보숫자·선정근거미제공. no-II만으로primary불변아님 |
| 07 단위/자료 | 형식채택 | J/EQE제공가능. 광flux/조건/면적받아야함 |
| 08 주입 | 가설로채택 | 내부free-pair. 실제분리/수집/II메커니즘은검증대상 |
| 09 G분포 | 조건부 | 논문값또는명시가정값허용. 실제1550–1600nm흡수미확보 |
| 10 APD가정 | 조건부 | low-injection/fixedE/reset준용. 사용자소자타당성미검증 |
| 11 W | 채택 | 전체활성층400/800nm입력,넓은평면중앙1D근사 |
| 12 E입력 | 채택 | 외부profile우선,좌표/부호/적분전압기록. Poisson연결별도감사 |
| 13 uniformE | 가정으로채택 | scalar또는상수profile. 내부ΔV와단자V구분필요 |
| 14 law | GaN만확보 | sourceenabled표;FPA-S입력칸은미확보값을대체하지않음 |
| 15 reset | 검증계획채택 | 출생조건별first-II/escape자료필요.S14secondary모델이비교근거추가 |
| 16 순서 | 해결 | GaN→FPA-S/PbS.100nm는수치/UI검산용 |
| 17 추출자료 | 요청형식확보 | §8.한M/EQE비만으로α/β일반적유일추출불가 |
| 18 표시 | 채택 | 평균trace/공간profile/확률.1·2회vs12회표기만최종확인 |
| 19 기능범위 | 해결 | 평균/수렴우선;noise는2차moment확장가능,시간/triggering후속 |
| 20 오차 | 수치기준채택 | §5.실험/원문허용오차는별도미확정 |
| 21 방향결합 | 해결 | 1D만,3방향gain곱/합없음 |
| 22 불확도 | 형식확보·값미확보 | §9. S14관측량bar와parameter불확도구분 |

한M의계수비유일성예:국소/균일/dead=0극한에서(αW,βW)=(ln2,0)와(0.5,0.5)는모두Me=2이나Mh는1과2다. 이는재료값이아닌독립수학반례다. 여러두께/주입/noise와E·threshold제약이필요하며충분성은식별성감사로확인한다(S04및조건부기대값도출).

## 8. 준비할 데이터: Q17의 실행 가능한 요청 형식

UTF-8 CSV또는같은열의XLSX를사용하고시편/조건ID로연결한다. 아래는헤더정의이며실제값이없으면unavailable로표시한다. 첫제출은대표400/800nm의J/EQE와metadata부터가능하다.

| 파일 | 필요한열/내용 |
|---|---|
| specimens | specimen_id,material_label,thickness_m,area_m2,temperature_K,illumination_side,electrode_stack,batch_id |
| measurement_metadata | 부호,Vref후보/이유,DC/lock-in·주파수/변조,보정/차감,반복,스캔방향,측정일 |
| jv_light_dark | specimen_id,condition_id,bias_V,wavelength_nm,irradiance_W_m2,temperature_K,J_light_A_m2,J_dark_A_m2,repeat_id |
| eqe | specimen_id,condition_id,bias_V,wavelength_nm,EQE_fraction,repeat_id,signal_definition,dark_correction_state |
| field_profile | specimen_id,field_case_id,bias_V,s_m,E_V_m；각bias에서여러s행,uniform이면0/W끝점가능 |
| field_metadata | 원점,e/h drift방향,signed/magnitude,균일가정,internal_voltage_V/정의,source |
| generation_profile | case_id,wavelength_nm,s_m,relative_G_free；또는별도절대G_m3_s |
| absorption | material_id,wavelength_nm,absorption_per_m,source；reflection/광학stack필요시추가 |
| ionization_parameters | material_id,species,direction,T_K,law_type,A_per_m,Ecrit_V_m,exponent,threshold_eV,coefficient_kind,valid_E_min_V_m,valid_E_max_V_m,source |

EQE%로줄경우열이름을EQE_percent로명시한다. 면적/단위가없으면J에서총I/입자율을만들지않는다. dark는같은bias/온도/장비조건으로매칭하고보간시범위/오차를남긴다. 광조사면적과J정규화면적이같은지기록한다. field bias는조건라벨일수있어∫Eds와무조건같다고검사하지않고내부ΔV정의와비교한다. s는0..W를덮고엄격증가해야한다.

계수추출용권장추가자료:400/800nm와추가두께,전자/정공우세주입/조사면·파장변화의근거,공통조건M/noise,광세기/온도별응답,대조/II-off수집모델,별도holdout. 같은단자V만비교하면E와W가함께달라지므로동일전계비교와구분한다. 모든fitparameter를동시에자유화하면상관/비식별성문제가있다. 첫버전자동fitting은아직범위로확정하지않았다.

후속MC로reset을검토할raw history형식:

```csv
case_id,trial_id,carrier_id,parent_id,species,birth_kind,birth_s_m,birth_energy_eV,birth_time_s,end_kind,first_ii_s_m,first_ii_time_s,projected_distance_m,arc_length_m,exit_s_m,stop_reason
```

optical primary/II daughter/injection,출생종·위치·에너지·전계/온도를분리한다. first-II/경계탈출/censored/자원중단을별도집계하고확률합을보존한다. 총PDF만비슷하다고equal-reset을승인하지않는다. S14같은시간triggering확장에는추가로N_region(t),threshold/time_window와hit시간을저장한다.

## 9. 불확실성 자료와 수동 감사

S01/S02TableII는확인한표상point estimate이며±σ/covariance가없다. S04TableI/II도계수점추정/비교이고III/IV의상하한은전계·gain·relative dead-space의운전범위다. S14Fig7/8의error bar는관측량이며TableIIfitparameter의covariance가아니다. 없는σ를0또는임의10%로채우지않는다.

요청파일형식:

```csv
specimen_id,quantity,estimate,unit,standard_uncertainty,uncertainty_type,coverage_factor,distribution,repeat_count,source
fit_id,parameter_i,parameter_j,covariance,unit_i,unit_j
figure_id,curve_id,x,y,x_unit,y_unit,pixel_or_digitization_uncertainty,method,source
```

각각별도테이블이다. 제조사허용오차/반복SD/평균SE/확장불확도는구분한다. fitting은사용원시자료·잔차·가중치·고정변수·변환공간과상관을보존한다. digitization오차는실험오차전체가아니다. min/max시나리오범위를자동95%CI로부르지않는다(S07/S08).

기준EQE를공유하면ratio점간상관이생긴다. R=a/b의1차전파는 `u(R)^2=u(a)^2/b²+a²u(b)^2/b⁴−2a cov(a,b)/b³`다. cov=0을무근거가정하지않고기준응답이0근처면비율불안정을표시한다. near-critical에서는선형전파유효성도재검토한다.

보존한중요감사항목:

- **GaN흡수서술:** S02PDFp.6/인쇄p.5의γ≈2×10^5cm^-1와'첫50nm에서거의전부흡수'는단순단일통과Beer–Lambert와맞지않는다. γ=2×10^7m^-1에서50nm는1/e길이,흡수63.21%,100nm86.47%,95%깊이약149.8nm다. 원문숫자는수정하지않고pure injection정당화의추가조건을확인한다.
- **KI인쇄식:** S01Eq.(10)의결합합안C_n표기는페이지에서도확인했다. 향후FBMC에서는C_m형식과위상/gauge/규격을원참고문헌으로감사해야한다. 현재재귀엔진에는이식하지않는다.
- **새SPAD의µA:** S14PDFp.9의5.4µA를추출텍스트의mA로복사하지않는다. 영역내30개기준·누적II30회·단자전류threshold는서로다르다.
- **source와근사:** GaN bulk/enabled,거리율m^-1/사건율s^-1,고에너지quantum yield/단자EQE,시간jitter/excess-noise F를구분한다.

[독립scalar검산](research_questions/audit_calculations.py), [결과](research_questions/audit_calculations.json)는GaN계수/흡수·전하환산·계수식별성반례를재실행한다. 임의수치는검산/감도용이며public paper preset이아니다.

## 10. 실제 FBMC를 나중에 만들 경우의 별도 경계

2009GaN급FBMC에는3D E_n(k),파동함수/위상,phonon분산·편극,상태별산란과최종상태sampler,screening/CoulombII,KI가필요하다. S01의13,708bricks/20-node보간과3,402rate평가점은다른망이다. S14는다른GaAs근사경로를제시하지만재료데이터공백을자동해결하지않는다. 고대칭선그림이나평균rate만으로원문fullkernel을복원할수없다.

현재스택:Node v26.13.0,프로젝트Node≥22/ESM,순수JS웹,NodeHTTP/service/worker. 기존energy는포물선밴드·energy-rate·isotropic산란/equal-split선택이며FBMC가아니다. 기존jobs는동시2/대기4/120초,약1MB입력제한으로대형FBMC에그대로부적합하다. CPU i7-1065G7(4코어8스레드),RAM약15.77GiB,GPU MX250/Iris Plus；CUDA/성능은미검증이다. 시스템Python3.14.3,기존venv3.12.15에NumPy/SciPy등은있으나Numba/h5py없음. 툴체인/WSL이즉시사용가능한상태는확인하지못했다. 모두당시조회이며성능예측은아니다.

따라서향후FBMC는전처리/재료dataset/독립수치엔진을분리하고Python기준구현+벤치마크후Numba/C++가속,NodeUI/장시간job/checkpoint를검토한다. 이것은**현재1D재귀모듈의선행필수작업이아니다**. ABINIT설치만으로fulltransport/II가생기지않는다. 공식후보자료:[DFPT안내](https://docs.abinit.org/tutorial/),[e-ph전처리](https://docs.abinit.org/tutorial/eph_intro/).

PbS QD/유기매트릭스는국소화·hopping·계면·트랩이있을수있어전체막에Bloch-k를적용할근거가별도로필요하다. GaN/GaAs재현후재료명/밴드갭만바꾸는적용은하지않는다. `내 논문 관련/`은목적공유배경으로만취급하며물성/수식/실험증거로자동사용하지않는다.

## 11. 통합 구현 순서·의존성과 착수 gate

| 단계 | 작업과완료기준 |
|---|---|
| P0 요구 | e/h·1D·평균범위확정완료. trace횟수/초기관측량세부확인 |
| P1 입력감사 | GaNfixture완결. 사용자Vref,J/EQE,field,광학/law는제공대기/조건부로표시 |
| P2 수식/API설계 | 공통kernel/새반복solver·trace예산·직접해검산·상태/schema확정 |
| P3 계산구현 | 확률/수렴/격자/독립식/직접해검증통과 |
| P4 UI | 기존폼과일관된새모드,manual/preset동일,오류이동/취소/실제브라우저QA |
| P5 원문검증 | 조건·sourcehash·좌우MD/CSV·오차,수치fixture와원문device를구분 |
| P6 사용자소자 | 부족물성/식별성/수집가정이정당화된범위에서평가 |
| P7 후속 | 필요시2차moment noise,MC트리/triggering,시간/jitter,실제FBMC를별도계획 |

공통화후보는core/nonlocal kernel이며새trace물리를UI/MCP에복제하지않는다. service/modelDescriptions/hash,persist,worker/jobs,structured-inputs,input-errors,native-figures/plot과회귀의존성을확인한다. 코어를fixture에맞추기위해변경하지않고source/독립검산후변경한다. 기존실행결과/다른작업자의변경을무단으로되돌리지않는다.

Gate상태:

- G1 입자/차원: **해결**.
- G2 gain/주입/수집: **부분해결**,EQE비와순수II동치미확정.
- G3 물리입력: **GaN수치검산한정해결**,사용자물성미확보.
- G4 전류연결: **부분해결**,실측/primary/Vref정당화필요.
- G5 출력범위: **해결**,표시세부1·2회/12회만확인.
- G6 검증: **수치기준해결**,실험/원문허용오차미확정.
- G7 공통kernel/API/UI설계: **논리 설계 완료(§0)**. 실제 backend 데이터, 파일별 세부 schema·예산은 구현 단계에서 검증해야 하며 기존 코드가 구현됐다는 뜻은 아님.
- G8 의미를바꾸는blocker없음: **범위별판정필요**.

원문/사용자소자미재현을가상입력으로닫아전체gate를통과시키지않는다. 수동확인후선택된범위만구현한다. 매작업ZIP은만들지않고사용자요청시에만제작한다. 현재FBMC는Gitallowlist로추적제외상태이며이번검토에서Git설정/commit/push를하지않았다.

## 12. 출처·감사 자료·수동 확인 진입점

[출처manifest](research_questions/sources_manifest.json)에원본경로/URL/SHA-256/검토범위를기록했다. 아래S01/S02/S14는FBMC폴더의사용자제공PDF다. 링크된HTML/PDF사본은오프라인확인용이며단위/수식의새구현이아니다. 모든자료를전페이지완전검증했다는의미는아니다.

| ID | 자료와수동확인위치 |
|---|---|
| S01 | GaN Part I,DOI10.1063/1.3213363.Sec.II B–D,Eq.(13),TableII,Figs.6–14 |
| S02 | GaN Part II,DOI10.1063/1.3213364.PDFpp.3–9,특히p.8/인쇄p.7재귀식/계수 |
| S03 | [Hayat1992저자PDF](https://people.bu.edu/teich/pdfs/IEEE-ED-39-546-1992.pdf) · [로컬](research_questions/sources/S03_Hayat_1992.pdf).PDFpp.1–3/인쇄546–548,Eq.(1)–(20).스캔이미지확인 |
| S04 | [Saleh2000저자PDF](https://people.bu.edu/teich/pdfs/IEEE-ED-47-625-2000.pdf) · [로컬](research_questions/sources/S04_Saleh_2000.pdf).PDFpp.2–3/인쇄626–627,평균/2차moment·추출；p.5/629계수표/운전범위 |
| S05 | [HamamatsuSiAPD기술자료](https://www.hamamatsu.com/content/dam/hamamatsu-photonics/sites/documents/99_SALES_LIBRARY/ssd/si-apd_kapd9007e.pdf) · [로컬](research_questions/sources/S05_Hamamatsu_Si_APD_2025.pdf).PDFpp.2–3,5.일차/암전류·전압강하·시간응답구분 |
| S06 | [NIST정확한기본전하](https://physics.nist.gov/cuu/Constants/Value/e.html),Numericalvalue/exact |
| S07 | [NISTTN1297AppendixA](https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-appendix-law-propagation-uncertainty),A.1–A.3/Eq.(A-3) |
| S08 | [NISTTN1297Sec.7](https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-7-reporting-uncertainty),7.2–7.4 |
| S09 | [Kahraman1992 시간/주파수 응답](https://people.bu.edu/teich/pdfs/IEEE-ED-39-553-1992.pdf) · [로컬](research_questions/sources/S09_Time_frequency_1992.pdf). PDF p.1 제목/초록만 확인. 상세 solver 근거로 미사용 |
| S10 | [Ramo1939원잡지](https://www.worldradiohistory.com/Archive-IRE/30s/IRE-1939-09.pdf) · [로컬전체호](research_questions/sources/S10_IRE_1939_09_original_issue.pdf).전체호PDFpp.58–59/인쇄584–585,Eq.(1),평행판예제 |
| S11 | [COMSOLII공식설명](https://doc.comsol.com/6.3/doc/com.comsol.help.semicond/semicond_ug_semiconductor.6.31.html),첫문단e/h정의 |
| S12 | [AnsysAPDEQE정의](https://optics.ansys.com/hc/en-us/articles/360042454814-Avalanche-photodetector).웹확인,로컬다운로드실패기록유지 |
| S13 | [HamamatsuQE/responsivity정의](https://hub.hamamatsu.com/us/en/technical-notes/detector-selection/the-wits-guide-to-selecting-a-photodetector.html),Photodiodes항목 |
| S14 | Dolgos2011GaAsSPAD,DOI10.1063/1.3652844.PDFpp.2–10본문,특히pp.7–9/인쇄6–8；p.11참고문헌 |
| S15 | Pilotto/Esseni/Selmi/Palestri2022,JQE58(5),4500411,[DOI](https://doi.org/10.1109/JQE.2022.3200728) · [저자 논문 본문](https://www.researchgate.net/publication/362865470_Accurate_Nonlocal_Impact_Ionization_Models_for_Conventional_and_Staircase_Avalanche_Photodiodes_derived_by_Full_Band_Monte_Carlo_Transport_Simulations). Sec.II/III,Figs.5–11,결론. Repository PDF 접근 실패, 로컬 PDF/수식 이미지 확인으로 기록하지 않음 |
| S16 | Pilotto etal.,SISPAD2020,pp.133–136,[공개 원 논문](https://in4.iue.tuwien.ac.at/pdfs/sispad2020/SISPAD2020_7-2.pdf) · [로컬](research_questions/sources/S16_Pilotto_SISPAD_2020.pdf),[DOI](https://doi.org/10.23919/SISPAD49475.2020.9241632). PDF4쪽,특히p.3Eq.(3)/Figs.6/8과p.4Fig.9/결론 |
| S17 | Pilotto etal.,Front.Phys.10:944206(2022),[공식 원 연구](https://www.frontiersin.org/journals/physics/articles/10.3389/fphy.2022.944206/full) · [로컬](research_questions/sources/S17_Frontiers_2022.pdf). Sec.2–5,특히PDFpp.10–11/Fig.14. X-ray/SAM 특수조건과원문자체의실험한계를구분 |

추가연구확인이미지: [S16 출생/역방향 사례](research_questions/evidence/S16-p3.png),[S16 gain/noise와축약한계](research_questions/evidence/S16-p4.png),[S17 RPL/전하·시간](research_questions/evidence/S17-p10.png),[S17 모델체계/Fig.14](research_questions/evidence/S17-p11.png). 핵심설계결정의수학적검산은 §0.12를따른다.

확인용이미지: [GaN재귀/계수](research_questions/evidence/part2-page8.png),[GaN흡수문단](research_questions/evidence/part2-page6-full.png),[Hayat후손정의](research_questions/evidence/S03_Hayat_1992-p2.png),[2차moment](research_questions/evidence/S03_Hayat_1992-p3.png),[Saleh평균/noise](research_questions/evidence/S04_Saleh_2000-p3.png),[Saleh표](research_questions/evidence/S04-p5-tables.png),[Ramo원식](research_questions/evidence/S10-p58.png),[새SPADII/secondary](research_questions/evidence/S14-p7.png),[새SPADcalibration/조건](research_questions/evidence/S14-p8.png),[새SPAD확률/시간/µA](research_questions/evidence/S14-p9.png).

수동검토결정은이문서에`질문/절ID → 출처위치 → 확인한내용 → 가정/반례 → 채택/조건부/보류 → 영향받는입력/수식/테스트 → 남은blocker`순으로추가한다. 소자관련아이디어는배경으로,실측사실·문헌사실·독립도출·설계제안은분리한다. 기존대화/예제의주장을새검산으로확인한범위를넘어검증완료라고표시하지않는다.
