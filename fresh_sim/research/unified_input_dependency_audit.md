# 입력 화면 통일 전 의존성 감사

2026-11-04. 사용자 요청에 따라 기존 계산 코어·서비스·Figure 어댑터를 읽어 확인한 기록이다. 이 문서는 구현 전 위험 목록이며, 각 항목이 이미 UI에서 해결됐다는 뜻은 아니다. 과학 계산은 변경하지 않았다.

## 결론

필드 입력 → 하나의 입력 객체 → JSON 직렬화 → 기존 `/api/run` 실행은 현재 구조에서 가능하다. 단, `service.mjs`의 `modelDescriptions.required`만으로 폼을 만들면 충분하지 않다. 이 목록에는 중첩 필수값, 조건부 입력, 배타 관계, 배열 크기, 명시적 closure 등이 모두 들어 있지 않다. 예를 들어 `optics.closure`, `optics.spectrumMode`, `circuit.interpolation`은 코어가 명시적으로 확인한다.

Figure는 같은 입력 객체를 로드하는 동작이어야 한다. Figure 선택 여부가 지원 기능·필수 조건을 바꾸어서는 안 된다. 모델/계산 종류 선택이 조건을 결정하고, Figure는 그 선택과 값을 함께 채운다. 물리 입력을 임의의 0·1·상수로 채워 빈 폼을 실행 가능하게 만들면 안 된다.

## 공통 불변 조건

- 실제 입력 원본은 필드 상태 하나다. JSON 미리보기는 그 상태에서 생성하며 계산·저장도 같은 스냅샷을 사용한다. 편집 가능한 JSON과 필드의 마지막 변경 시각을 비교해 임의로 우선순위를 정하지 않는다.
- 빈 숫자는 누락이다. `Number('')` 또는 `Number(null)`의 0 변환을 허용하지 않는다. 명시적으로 입력한 0, 명시적 null, 생략은 구분한다. `false`도 누락으로 판단하지 않는다.
- 비활성 배타 분기의 값은 계산 입력에서 제거한다. 숨겼지만 직렬화에 남는 값, 이전 모델의 잔여 값, null로 대신 남긴 값도 `Object.hasOwn` 검사에 걸릴 수 있다.
- 한 경로에 하나의 필드만 대응시킨다. `FormData`를 `Object.fromEntries`로 바꾸면 중복 이름 중 뒤 값이 조용히 덮어써진다. 폼 이름·직렬화 경로의 고유성 검사가 필요하다.
- 배열의 행 추가·삭제 후 경로를 다시 매긴다. 좌표·파장·시간·에너지 축은 엄격 증가이고, 같은 좌표를 복수 행으로 입력하면 실행 전 차단한다. 곡선 이름과 축 이름도 구별 가능해야 한다.
- `__proto__`, `prototype`, `constructor` 같은 경로·키는 생성/가져오기에서 거부한다. 임의 객체 프로퍼티 편집기를 만들 경우 prototype 오염 경로가 생기지 않게 한다.
- 수치 해석 코어의 검증은 최종 판정으로 유지한다. UI는 더 이른 오류 안내를 제공하되 물리식을 복제해 별도 결과를 계산하지 않는다.
- 실행 직후 필드를 바꾸면 결과는 이전 입력의 결과다. 입력 revision과 응답 revision을 비교해 오래된 결과를 표시하고, 여러 실행의 늦은 응답이 최신 결과를 덮어쓰지 않게 한다.

## 모델별 필수·배타·연동 입력

| 모델 | 필수 입력 묶음 | 조건부·배타·크기 의존성 |
|---|---|---|
| `local` | 전자/정공 A·Ecrit·exponent, 폭, E 범위, V 범위, points, probeField | exponent는 양수이고 물리 유효질량이 아님. 속도는 선택값이며 각 입력이 있을 때만 통과시간 계산. 단자 전압과 증배층 전압을 혼동하지 않음. |
| `coefficients` | 전자/정공 법칙, E 범위·상세 E·points | `kind:zero`와 A/Ecrit/exponent 법칙 중 하나. zero를 선택했는데 법칙 값도 남기지 않음. 기하·속도 입력은 필요 없음. |
| `path` | enabled 전자/정공 rate, 두 dead space, 최대/상세 거리, points | trials를 지정하면 width·seed·maxEvents 모두 필수. trials 2–5000, trials×maxEvents≤2,000,000. MC를 끄면 MC 묶음을 생략. signed PDF 표시 여부는 Figure와 무관하게 고를 수 있어야 함. |
| `nonlocal` | fieldProfile, 두 enabled 법칙+thresholdEv, injection.kind, gridPoints | pair만 position 필수. generation만 generationProfile 필수. 프로파일은 0..W를 함께 덮음. refine 시 2(n−1)+1≤1601을 고려. 선택 mc가 있으면 trials·seed·사건/입자 한도 필수. |
| `device` | electrostatics 좌표·cell 유전율·cell 고정전하·양단 전위, cell μ/G/α/β, 경계 주입, II 스위치·closure·velocityModel | Ncell=Nnode−1. 수송은 매 cell physical E<0. collection 응답은 initialPairs_m3_cell와 timeEdges_s를 함께 입력. timeEdges는 0부터 증가. |
| `coupled` | device, avalanche, fieldInterpolation | `avalanche.fieldProfile`은 device에서 생성되므로 중복 입력 금지. MC가 있으면 transportLink 필수. device-mobility는 속도를 계산하므로 MC 독립 속도 입력 금지. independent만 별도 속도 입력 허용. |
| `dd` | x, ε, fixedCharge, T, ni, G, 두 contacts, solver, 명시적 closure와 II boolean | 이동도는 두 배열 또는 mobilityTables 중 정확히 하나. 이온화는 α/β 배열·ionizationLaws·ionizationTables 중 정확히 하나. traps와 recombination은 명시적 null 또는 완전한 객체. node와 cell 길이를 구분. |
| `optics` | 면적, xNodesM, spectrum, layers opticalTable, boundaryTable, collection, closure, spectrumMode | collection: specified→efficiency, cell_efficiencies→origin+Ncell개 values, not_specified→두 입력 없음. 모든 파장이 각 표 범위 안. 전체 층 두께와 x 마지막 좌표 일치. spectrum은 선적분 W/m²이며 W/m²/nm 아님. |
| `photodiode` | dd, optics, normalization.primarySource·convention | optics grid와 DD grid 동일. 광학에서 G를 공급하므로 DD.generation 직접 편집 금지/파생값 표시. specified만 primaryCurrentA 필수. optical_model 정규화는 광학 수집 조건을 확인. |
| `transient` | dd, 면적, frames, circuit, timeSolver, stationary 초기화·초기 전압, linear waveformInterpolation | frame의 time/sourceVoltageV/generationScale 필수. time은 0부터 엄격 증가. optics를 쓰면 area/grid 일치 및 DD G 파생값. R=0이면 초기 소자 전압=첫 source 전압. 측정기 조건도 circuit과 연동. |
| `circuit` | 같은 길이 time/source/current 배열, R/C/G, 초기 전압, measurement, linear interpolation | measurement none 또는 single_pole. single_pole만 양의 bandwidthHz와 initialCurrentA 필수. R=0 또는 C=0이면 초기 전압의 대수 조건을 확인. 소자 변위 전류와 외부 C 중복을 구분. |
| `contacts` | T, Nc/Nv, gap, 전자/정공 장벽, exchange | surface_velocity는 두 속도, richardson은 두 prefactor만 사용. imageLowering은 richardson에서만 가능. equilibrium은 장벽 합=gap 조건. surface flux 평가 선택 시 n_m3·p_m3 모두 필수. |
| `conditions` | table 또는 trap 중 적어도 하나 | table이면 point 또는 points 중 하나. 축 이름은 고유한 안전 식별자. 표의 차원 크기=각 축 길이. quantity와 unit 일치. trap은 T/ni·capture·Et−Ei의 완전한 묶음. |
| `energy` | W, signed E, 두 carrier 질량·초기상태·문턱·산란 표, phonon/T/gap·모드, MC 한도 | field는 scalar 또는 profile 중 하나. 문턱≥gap, injectionX∈[0,W], 표는 energy=0부터 histogram/초기 에너지까지 덮음. trials×maxSteps 및 trials×maxEvents≤2e6. |
| `inverse` | 폭, field/Me/Mh 행 | Me,Mh≥1. deltaMe/deltaMh는 한 쌍. 서로 다른 주입의 같은 조건 데이터인지 사용자가 확인해야 함. |
| `sweep` | 단일 모델 base, metrics, axis 또는 cases | axis와 cases 동시 입력 금지. core는 현재 둘 다 있으면 axis가 cases를 덮음. override는 존재하는 입력 경로만 가능. 중첩 sweep/fit/compare base 불가. |
| `fit` | local/device base, parameters, rows, 예산·tolerance | parameter.path 중복 금지. 1–6개 파라미터. bounds/scale/초기값 일치. 모든 관측값에 양의 sigma, split=calibration/holdout, calibration 최소 1개. |
| `compare` | device/dd base, metrics | impactIonization은 비교기가 OFF/ON을 생성하므로 두 별도 base를 만들지 않음. 배경 입력은 한 원본만 유지. |

## 조용히 덮어쓰는 입력: 별도 처리 필요

아래는 코어가 의도적으로 연결 값을 생성하거나 우선순위를 정하는 지점이다. 일반 재귀 폼이 모든 필드를 동등하게 편집하도록 만들면 중복 값 때문에 사용자가 예상한 계산과 달라질 수 있다.

| 지점 | 현재 동작 | UI 처리 |
|---|---|---|
| `sweep.axis` + `sweep.cases` | axis가 cases 대체 | 조건 입력 방식 선택, 다른 분기는 제거/동시 로드 시 오류 |
| `conditions.point` + `conditions.points` | points가 point보다 우선 | 단일/다중 선택, 배타 입력 |
| `photodiode.optics` | dark/light의 DD generation을 생성 | DD G를 파생값으로 분명하게 표시 |
| `transient.optics` | base.generation을 교체 | 수동 G와 광학 G 선택 및 중복 차단 |
| `contactModels` | DD ni와 두 contact의 reservoir/exchange 교체 | 수동 접촉/물리 접촉 모드 선택. 중복 직접 편집 차단 |
| `contactModels.potentialConvention=external_bias_plus_built_in` | right potential을 계산 | right potential 직접 편집 금지. appliedVoltageV 필수 |
| `coupled.avalanche.fieldProfile` | device field로 교체 | 생성되는 전계를 read-only로 표시, 독립 입력 제거 |
| `coupled.transportLink=device-mobility` | MC 속도 profile 생성, scalar 속도 삭제 | velocityProfile 및 scalar 입력 둘 다 직접 편집 금지 |
| 고급 Figure 그래프 labels/log와 JSON plot | 실행 시 일부 JSON plot 키 덮음 | plot 설정도 한 상태에서 편집/미리보기/실행 |

## Figure 계산 종류와 직접 구성 폼

| Figure 종류 | 직접 입력에서 필요한 동일 조작 |
|---|---|
| coefficients | branches 1–16개의 이름·A·Ecrit·exponent, E 범위/points, inverseFieldScale/coefficientScale 또는 사용자용 단위 선택, plot |
| coefficients + ratio | 전자/정공 branch를 쌍으로 2–16개, 전계 단위 선택. 홀수 branch 불가. 샘플·carrier 의미를 column 위치에서 추정하지 않음. |
| electron_gain | 공통 전자 법칙, β=0이라는 명시적 모델 선택, 이름/폭별 곡선, E 범위, M 또는 M−1, fieldScale와 plot |
| uniform_gain | 시료/조건별 전자·정공 법칙 및 폭, electron/mixed 선택, mixed에서만 absorption과 illumination 필수, M/M−1, E 범위/단위 |
| noise | gain 범위, k별 branch. 순수 전자 주입의 β/α 정의이며 혼합·정공 주입으로 재명명하지 않음. |
| path | 기존 경로 폼+표시 단위·signed 좌표·plot. 계산 입력과 표시 좌표를 구별. |
| gain_from_field | 1–10개 voltageV/비국소 입력 case, case 추가/삭제와 nested field/profile 편집, plot |

현재 `localFigureBindings`는 coefficients의 첫 branch를 electron, 두 번째를 hole 원래 칸에 매핑한다. 원문 Figure의 두 branch가 모두 전자 방향일 수도 있으므로, 새 공통 branch 편집기는 이름/물리 의미를 보존해야 한다. branch 번호만으로 carrier를 정하면 안 된다.

## 검증 절차

1. 모든 실행 가능 Figure의 `input`을 공통 폼에 로드→다시 직렬화하여 숫자·문자열·null·배열 순서까지 같은지 비교한다. Figure 선택만으로 실행하지 않는다.
2. 직접 모드에서 동일 설정·같은 입력을 만들었을 때 동일한 계산 payload와 결과를 얻는지 검사한다. 필드를 변경하면 새 payload가 계산에 반영되는지 확인한다.
3. 조건 전환은 양방향으로 검사한다. mixed→electron, MC on→off, array→table→array, point→points, axis→cases, scalar→profile, manual contacts→contactModels 등의 잔여 필드가 없어야 한다.
4. 필수 숫자 빈칸, 명시적 0, NaN/Infinity, 숫자 문자열, 잘못된 정수/범위, null/생략을 각각 검사한다.
5. 배열 행 추가·삭제·복제 후 좌표 중복, 필드 경로 중복, node/cell 길이 불일치, 파장/에너지 표 밖 값을 검사한다.
6. 모델 변경·Figure 변경·실행 중 입력 변경·파일 가져오기를 섞어서 이전 상태/응답이 최신 상태를 덮지 않는지 검사한다. 입력 JSON 저장본은 실제 실행 payload와 같아야 한다.
7. UI 검증을 통과한 예제를 기존 계산 코어에 직접 전달해 수치 결과와 원문 재현 기준이 유지되는지 확인한다. 입력 UI 개선을 과학 검증 성공으로 부르지 않는다.

근거: `service.mjs`, `web/app.mjs`, `web/path.mjs`, `web/native-figures.mjs`, `web/advanced.mjs` 및 `core/*.mjs`의 실제 입력 검사/연결 코드. 외부 문헌·기존 프로그램은 추가 참조하지 않았다.

## 구조화 편집기 독립 검토 — 구현 중 발견 사항

`web/structured-inputs.mjs`의 초기 구현을 읽고 실제 코어 계약과 대조했다. 검토 시점의 제조 수치 입력 11개 모델과 실행 가능 Figure 18개는 구조 검증을 통과했다. 이것만으로 직접 입력의 모든 설정이 지원되거나 중복이 차단됐다고 볼 수는 없다. 다음 반례를 구현 담당자와 통합 담당자에게 전달했다.

- 유효한 fit 행에서 `overrides`를 생략하면 코어는 `{}`로 처리하지만 초기 폼 스키마는 필수·비어 있지 않은 map으로 요구했다. sweep의 baseline no-op case에도 같은 문제가 있다.
- core sweep에서 가능한 local/path base가 초기 모델 목록에서 제외돼 있었다.
- DD의 선택 `initialState`는 초기 스키마에 없어 가져오기 없이 직접 추가할 수 없었다.
- coupled 입력의 fieldProfile과 device-mobility 속도는 파생값인데 초기 폼에서는 직접 편집 필드로 남아 있었다.
- 코어가 읽지 않는 `mc.maxTotalFlightPieces`가 입력란으로 노출돼 있었다. 실제 작업 한도를 조절한다고 오해할 수 있다.
- load 경로가 reconcile을 거치지 않으면, photodiode의 예전 DD generation 같은 파생·무시 입력이 unknown-field fallback을 통해 다시 편집 가능한 값으로 나타날 수 있다.

위 목록은 초기 발견 기록이다. 아래 재검토 결과가 현재 판정이다. 이 독립 검토에서는 계산 코어·편집기 코드를 수정하지 않았다.

## 수정 후 독립 재검토 결과

| 초기 발견 사항 | 수정 후 판정 |
|---|---|
| fit/sweep overrides가 필수 또는 숫자만 허용됨 | 수정됨. 생략·빈 map·boolean·문자열·배열·객체 값을 지원하는 typed override를 확인했다. 최적화 대상 자체는 수치 파라미터라는 코어 제약을 유지한다. |
| sweep의 local/path base 누락 | 스키마에 두 모델이 추가됨. |
| DD initialState 누락 및 trapOccupancy null 불가 | 수정됨. 선택 초기상태를 직접 입력할 수 있고 트랩이 없을 때의 명시적 null 입력이 검증을 통과한다. |
| coupled 전계·속도, photodiode 생성·접촉의 중복 | 새 입력에서는 파생 필드를 직접 입력하지 않는다. 가져온 JSON은 값을 조용히 지우지 않고 추가 필드로 보여 주며, 충돌 필드를 제거하기 전 실행을 차단하는 방식을 확인했다. |
| 존재하지 않는 maxTotalFlightPieces 제어 | 새 입력 스키마에서 제거됨. |
| ANY 타입 선택 직후 빈 값 때문에 다른 타입으로 바뀜 | 수정됨. 실제 DOM 조작에서 boolean→number→boolean 선택이 유지되고, 숫자 빈칸은 거부되며 명시적 0은 유지됨을 확인했다. |
| 배열 삭제 시 이전 행의 타입·초안 기억이 다른 행에 적용될 위험 | 수정됨. 행 삭제 후 남은 false 값이 boolean으로 유지되는 상호작용을 확인했다. |
| inactive 분기 필드가 가져오기에 남아 무시될 위험 | 수정됨. 예를 들어 measurement none에 대역폭·초기전류가 남아 있으면 실행 전 제거 요청 오류를 반환하고, 제거 후 같은 회로 입력이 검증을 통과한다. |

실행 가능 원문 Figure **18개 모두**에 대해 공통 구조화 편집기의 실제 DOM에 로드→read를 수행하여 원래 payload와 동일하게 직렬화되는 것을 독립 확인했다. 파생 전계·속도를 제거한 coupled 입력, DD 명시 초기상태의 null 점유율, boolean/빈 override를 가진 sweep 입력도 검증을 통과했다.

이 감사에서 남은 차단 결함은 발견하지 않았다. 다만 UI 사전 검사가 모든 물리·수치 제약을 대체하지는 않는다. 표 밖 보간, 접촉 상세 조건, 공핍·수렴·발산·작업 한도 등의 최종 판단은 기존 코어에서 수행한다. 모든 수치 파라미터를 채워도 해가 존재하거나 논문이 재현된다는 보장은 없다. 화면 배치의 실제 브라우저 시각 검증과 전체 회귀 테스트는 통합 담당자의 별도 결과를 따른다.

