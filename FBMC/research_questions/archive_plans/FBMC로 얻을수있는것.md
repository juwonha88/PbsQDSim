> Archived planning snapshot. Read [the consolidated current plan](../../FBMC_통합계획_근거검토.md) first. Relative links were updated for the archive location.

# FBMC 별도 모듈: 논문 분석과 구현 가능성 검토

검토일: 2026-11-05. 구현 전 평가 문서이며 엔진·UI·의존성을 설치하거나 변경하지 않았다. `fresh_sim`을 FBMC로 변형하지 않고 독립 모듈을 구성한다는 사용자의 최신 지시를 기준으로 한다.

## 1. 결론

별도 FBMC 엔진을 만드는 것은 가능하다. 그러나 제공된 PDF 두 편과 채팅만으로 저자와 동일한 GaN FBMC 수치 결과를 바로 복원할 수는 없다. 가장 큰 공백은 알고리즘 문법이 아니라 **3차원 밴드·파동함수·상태별 산란 및 최종 상태 전이 데이터**다. 공개된 계수 피팅을 그리는 것과 그 계수를 미시적으로 계산하는 것은 다르다.

권장 목표는 먼저 GaN 기준 재료 데이터의 확보 가능성을 판정하고, 독립적인 밴드/산란 데이터 계약과 검증 가능한 수송 엔진을 만든 뒤, Part I의 수송·이온화 통계에서 Part II의 소자 증배로 넘어가는 것이다. 재료 데이터를 만들지 못한 채 에너지 평균율·가상 밴드만 넣고 GaN FBMC 재현이라고 명명하지 않는다.

## 2. 검토한 자료와 근거 위치

- `FBMC관련채팅.md`: 요구와 기존 설명의 맥락이다. 과거 실행·검산 주장은 이번에 다시 실행해 확인한 사실로 취급하지 않는다.
- Part I: *Theory of high field carrier transport and impact ionization in wurtzite GaN. Part I: A full band Monte Carlo model*, J. Appl. Phys. 106, 063718 (2009), DOI `10.1063/1.3213363`. 제공 PDF 13쪽(표지 포함), 본문 12쪽.
- Part II: *Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II: Application to avalanche photodetectors*, J. Appl. Phys. 106, 063719 (2009), DOI `10.1063/1.3213364`. 제공 PDF 10쪽(표지 포함), 본문 9쪽.
- Part I Sec.II A–D, Eqs.(1)–(13), Tables I/II, Figs.1–14 및 Part II Sec.II–III, Eqs.(1)–(9), Tables I/II, Figs.1–7을 확인했다. 수식·그림 해석에 중요한 Part I 인쇄 pp.7/10, Part II 인쇄 pp.3/7은 페이지 렌더링으로도 확인했다.
- 현재 스택 근거: `../fresh_sim/package.json`, `server.mjs`, `service.mjs`, `jobs.mjs`, `mcp.mjs`, `core/energy.mjs`, `research/energy_contract.md` 및 로컬 환경 조회. 기존 코어는 새 엔진의 물리 구현 근거가 아닌 경계 확인용으로 읽었다.

## 3. 이 논문의 FBMC가 계산하는 것

Part I은 결정 속 전자·정공의 상태를 밴드와 3차원 파동벡터로 구분하고, 가속·산란·밴드 간 전이를 거쳐 수송과 이온화를 계산한다. Part II는 그 모델을 소자 안에 배치한다. 소자 공간을 처음부터 3D로 풀 필요는 없다. 이 논문의 APD 계산은 1D 공간과 3D k 공간을 결합한다.

기본 자유 비행 관계는 `ℏ dk/dt = q_s E`, `dr/dt = (1/ℏ)∇k E_n(k)`다. 전자 전하 부호, 정공 에너지·k 표상의 정의, 물리 전계 방향을 명시해야 한다. 정공을 음의 가전자대 곡선에 양전하만 붙여 처리하지 않는다.

### 재료 데이터 전처리

1. NL-EPM 밴드와 파동함수: Part I은 선행 Ref.30/34의 방법을 사용한다. irreducible wedge를 13,708 brick으로 나누고 20-node quadratic serendipity 요소로 에너지를 근사한다.
2. 포논: ABINIT/DFPT, 4×4×4 전자 적분 격자, 80 Hartree cutoff, Ga 3d semicore, BZ의 14점 dynamical matrix로 force constants와 분산을 계산한다. 이것만으로 모든 입력 퍼텐셜·수렴 설정이 완결되는 것은 아니다.
3. 원자 4개/unit cell의 포논 12 branch, 파동함수·포논 편극과 rigid pseudoion 결합으로 비극성 산란을 계산한다. 산란율은 IW의 3,402 k점에서 평가한다. 3,402는 전체 밴드 보간망 점수와 같은 수가 아니다.
4. 충격이온화: screened Coulomb의 direct/exchange 행렬원소, 파동벡터 의존 유전함수(RPA), 에너지·결정운동량 보존을 포함한 다차원 적분을 수행한다. 단순 Eg 문턱과 에너지 균등 분배로 대체하지 않는다.
5. KI(Krieger–Iafrate): 밴드 간 결합 X_nm과 복소 진폭의 시간발전을 계산한다. 논문은 짧은 시간 간격의 RK4로 전파행렬을 미리 만들고 k·전계·비행 구간에 따라 조회한다.

포논 산란 외에 LO-like polar optical, ionized impurity, piezoelectric을 포함하고 실측 속도 비교에는 dislocation을 추가한다. TO-like POP는 LO-like보다 매우 작다는 근거로 원문에서 제외했다. ICFE/충돌 broadening의 논의를 했지만 이 논문 자체는 통상 Fermi golden rule 방식을 채택했다. 원문이 구현하지 않은 모든 보정을 1차 개발 필수로 붙일 필요는 없다.

### 수송과 소자

- Part I: 8 conduction bands, 6 valence bands의 상태 의존 수송으로 방향별 drift velocity, α/β, 고에너지 분포, 주입 에너지별 ionization quantum yield를 얻는다.
- Part II: 약광 조건에서 Poisson–Fermi+부분 도핑 이온화로 E(x,V)를 먼저 고정한 후, 광파장·흡수에 맞는 주입과 이온화 자손을 추적한다. 광생성 전하의 전계 screening은 제외한다.
- 하나의 avalanche history를 독립 시행으로 평균한다. 원문은 gain<10에서는 일반적으로 4,000회 미만, 더 높은 gain은 최대 약 10,000회, 직접 계산 가능한 gain은 계산시간상 대략 100 수준이라고 설명한다. 이 수는 우리 구현의 보장치가 아니다.
- self-sustaining avalanche를 breakdown 기준으로 사용하나, 유한 시간 계산의 미종료 하나를 물리 breakdown으로 확정해서는 안 된다. 자원 한도·통계 불확실성과 구분해야 한다.

## 4. 얻을 수 있는 그래프와 현시점 가능성

| 목표 | 원문 | 필요한 핵심 입력 | 현재 판정 |
|---|---|---|---|
| 밴드 E_n(k), DOS·속도·방향성 | I Fig1 | 3D 밴드, 격자/대칭/에너지 기준 | 데이터 확보 후 가능. 고대칭선 이미지로 3D를 복원할 수 없음 |
| 포논 분산 | I Fig2 | force constants 또는 dynamical matrix·고유벡터 | 별도 재료 계산 필요 |
| 방향별 deformation potential | I Fig3 | 파동함수·원자 퍼텐셜·포논 편극 | PDF만으로 수치 재현 불가 |
| 전자/정공 포논 산란율 | I Fig4/5 | 상태별 결합과 최종 상태 적분 | 원문 평균곡선 추출은 비교자료만 가능 |
| 밴드·k별 이온화율 산점도 | I Fig6/7 | Coulomb·screening·최종 상태 | 핵심 신규 전처리. 에너지 평균 실선만 넣으면 동등하지 않음 |
| 밴드 전이 확률 | I Fig8 | 위상 일관된 X_nm, 밴드, 전계·궤적 | KI 수치기 개발 가능, 원문 GaN 데이터는 미확보 |
| 방향별 drift velocity·산란 영향 | I Fig9/10 | 완전한 산란 커널, 온도·불순물·결함 | 새 엔진의 초기 주요 검증 목표 |
| bulk α(E), β(E), KI ON/OFF | I Fig11/12 | 수송+II 커널, 정상상태 통계 | 미시적 산출은 조건부. Table II 피팅 자체는 이미 계산 가능한 낮은 수준의 비교 기준 |
| 고에너지 정공 분포 | I Fig13 | 정상상태 ensemble와 체류시간 통계 | 유한 소자 탈출 ensemble와 구분해서 개발 |
| 주입 에너지별 ionization quantum yield | I Fig14 | 초기 band/k 분포, 냉각·II 및 후속 상태 | EQE와 별도. 주입 ensemble·사건 집계의 세부 조건 확인 필요 |
| 위치별 k 분포와 전계 | II Fig1/5 | E(x,V), 도핑 활성화, 수송 상태 | 주어진 E(x)로 시작 가능. 자체 Poisson–Fermi는 별도 개발 |
| gain의 시행 수 수렴 | II Fig2 | 독립 avalanche histories | 엔진 검증 과정에 필수 |
| APD gain(V), breakdown | II Fig3/4 | 실제 층·도핑·접촉·주입·E(x,V) | 원문의 구조 정보 누락/불일치까지 있어 전체 성공 보장 불가 |
| 최초 이온화 거리 PDF | II Fig6 | 열평형 초기화, II까지의 변위/거리·생존 통계 | 핵심 연결 산출물. 원문의 hard-threshold 곡선과 구분 |
| 직접 FBMC vs dead-space 재귀 gain | II Fig7 | 동일한 E(x,V)와 주입, FBMC에서 추출한 경로 법칙 | 후반 통합 검증 목표 |

Noise F(M), multiplication 분포, avalanche 시간과 주파수 응답도 후속 계산 후보지만 Part II는 상세 multiplication noise 분석을 후속 연구로 미뤘다. 이 두 논문만을 근거로 noise 그래프까지 원문 검증됐다고 주장할 수 없다. 시간 파형에는 단자 유도전류 정의·전극 경계·회로 모델이 별도로 필요하다.

## 5. 중요한 허점과 채팅 내용의 정정/유보

**총 산란율만으로는 MC가 완성되지 않는다.** Γ(n,k)는 사건까지 기다리는 시간과 채널 선택을 정하지만 사건 뒤 band/k는 정하지 않는다. 각 채널의 최종 상태 확률분포 또는 이를 직접 생성하는 행렬원소 기반 sampler가 필요하다. II 뒤의 전자 2개·정공 1개의 공동분포도 같은 문제다.

**KI는 단순 밴드 번호 전환이 아니다.** 복소 진폭·위상과 band ordering/degeneracy를 다룬다. Part I Eq.(10)의 합 안에 C_n으로 인쇄된 부분은 페이지에서도 확인했다. 결합방정식으로 사용하려면 C_m 형태와의 차이를 원문 Ref.59/60 등으로 감사하고 결정해야 한다. 채팅의 수정안을 검증 없이 확정 원문으로 복사하지 않는다. RK4의 norm drift, propagator 보간의 비유니터리성, 대칭 변환 때 파동함수 gauge, 산란 시 진폭 재설정/선택 규칙도 계약으로 정해야 한다.

**공간적 경로 정의를 명시한다.** 실제 궤적 길이 ∫|v|dt, 전계축 변위, first-II 위치는 다르다. Part II Fig6는 부호 있는 위치축을 쓰며 전자는 왼쪽, 정공은 오른쪽에 그렸다. Sec.III의 재귀식 좌표에서는 전자가 +x로 이동한다. Fig1의 전계 그림은 크기처럼 표시된다. 축을 맞춘다는 이유로 전하 부호를 바꾸지 말고 관측량의 표시 변환을 명시한다.

**bulk와 enabled는 다르다.** Part I Eq.(13)·Table II는 bulk, Part II Eq.(4)·Table II는 enabled 계수다. `1/α_en = 1/α_bulk − d`는 해당 hard-threshold 분포 가정의 관계다. 두 표는 각각의 피팅이므로 모든 전계에서 대수적으로 정확히 일치한다고 강제하지 않는다. 음의 분모가 생기면 임의 clipping하지 않고 가정/범위를 조사한다.

**문턱도 서로 구분한다.** Part II의 유효 dead-space 문턱 3.5eV와 원문의 GaN Eg=3.52eV, 실제 k별 II onset 및 Fig14의 부드러운 onset은 하나의 동일한 hard cutoff가 아니다. 이 숫자를 이유로 미시적 에너지 보존식을 완화하지 않는다.

**Fig13은 DOS×nonequilibrium distribution이며 AU다.** 정규화 방식·bin 폭·체류시간·통계 오차를 명시한다. 유한 소자의 출구로 잘린 분포를 bulk 정상상태와 비교하지 않는다.

**Fig14는 단자 EQE가 아니다.** 고에너지 주입 후 냉각 과정의 II 사건 수에 관한 통계다. 다세대 사건을 어디까지 집계하는지와 initial band/k 표본을 데이터 계약에 고정해야 한다. 원문에 부족한 세부 절차는 불확실성으로 남긴다.

**원문 스스로 모든 소자를 재현하지 못했다.** McClintock A는 정보 부족으로 분석을 유보했다. Limb의 명목 300nm 구조는 계산 breakdown 110–120V와 보고값 약 80V의 차이를 논의하고 추가 구조 정보가 필요하다고 했다. GaN 전자 Γ-A drift velocity 실측과의 불일치도 Part I에서 인정한다. 우리 목표를 원문과 실험 모두의 무조건 일치로 설정하지 않는다.

채팅에 나온 coupling 전압 적분 오류·과거 검산 결과는 특정 시점의 주장이다. 이번 검토는 그 재실행/수정 작업을 포함하지 않았다. 기존 코드의 오류 여부를 새 모듈의 물리로 가져오지 않는다.

## 6. 미확보 데이터와 확보 경로

| 항목 | 현재 두 PDF에 있는 것 | 추가로 필요한 것 |
|---|---|---|
| 밴드 | 그림과 NL-EPM 방법/참고문헌 | NL-EPM 파라미터, 3D 수치 eigenvalue, wavefunction, 보간/대칭 정의 |
| 포논 | 분산 그림, 일부 계산 조건 | 퍼텐셜/격자 조건, force constants, 모드별 편극, 수렴 검증 |
| 산란 | 공식·일부 평균곡선·계산 규모 | 상태별 채널율과 최종 상태 커널, 단위/정규화 |
| II | 공식, k별 산점도, bulk 피팅 | screening, Coulomb 행렬원소/적분 설정, joint final-state sampler |
| KI | 식, 예시 궤적, RK4/lookup 설명 | gauge-consistent X_nm 또는 propagator와 오차/범위 정의 |
| 소자 | 일부 층/도핑과 전계 그림 | 실제 활성화/접촉/경계, 전계 수치배열, 온도·광주입 조건 |

선택지는 (a) 저자/공개 저장소에서 원본 데이터를 확보, (b) 원문이 인용한 NL-EPM·KI 자료까지 따라 GaN 데이터 생성기를 재구축, (c) 다른 계산법으로 데이터 생성이다. (c)는 가능한 연구 방향이지만 원문의 NL-EPM+rigid-pseudoion과 다른 물리 모델이므로 '2009년 논문 그대로 재현'과 별도로 검증한다.

ABINIT 설치만으로 수송 FBMC와 II가 자동 생성되지 않는다. 현행 ABINIT의 DFPT/e-ph 기능은 후보 전처리 도구일 뿐 원문 파이프라인 전체를 대체하지 않는다. 공식 자료: [DFPT/포논 안내](https://docs.abinit.org/tutorial/), [e-ph 데이터와 계산 흐름](https://docs.abinit.org/tutorial/eph_intro/).

## 7. 현재 시스템 확인 결과

| 항목 | 확인 상태 | 새 모듈에 대한 의미 |
|---|---|---|
| 앱 런타임 | Node v26.13.0, 프로젝트 요구 Node≥22, ESM | 새 독립 웹 진입점도 구성 가능 |
| UI | HTML/CSS/순수 JS, 자체 그래프/입력 폼 | UX 원칙 참고 가능, 기존 1/2/3 화면에 물리 엔진을 끼워 넣지 않음 |
| 실행 구조 | Node HTTP→service→worker_threads | 개념은 활용 가능. 기존 jobs는 동시 2개·대기 4개·작업 120초 제한이라 FBMC에 그대로 쓰기 부적합 |
| 입력 제한 | 기존 HTTP 약 1MB, MCP 한 줄 약 1MB | 밴드/산란 데이터를 JSON 요청에 담으면 안 됨. 데이터셋 ID+작은 설정만 전달 |
| 기존 energy | 포물선 밴드, 에너지별율, isotropic 산란, 선택적 equal-split cascade | full-band/상태별/위상 모델을 충족하지 않음. 새 FBMC 코어의 시작 코드로 간주하지 않음 |
| Python | 시스템 3.14.3, fresh_sim .venv는 3.12.15 | 새 모듈 전용 환경을 별도로 고정하는 편이 안전 |
| 수치 패키지 | 기존 .venv의 numpy/scipy/matplotlib/fitz 있음; numba/h5py/pytest 없음 | 설치하지 않았음. 새 환경에서 호환 조합 검증 필요 |
| CPU/RAM | i7-1065G7, 4코어/8스레드, 물리 RAM 약 15.77GiB | 소규모 검증·lookup 기반 수송부터. 대규모 전처리 성능은 미측정 |
| GPU | Iris Plus, GeForce MX250 | CUDA 환경/가용 VRAM/성능은 미검증. GPU를 1차 필수 조건으로 하지 않음 |
| 빌드 도구 | cmake/g++/clang++/cl은 PATH에서 미발견 | C++ 툴체인 설치 여부 전체를 단정할 수 없지만 바로 사용 가능하진 않음 |
| WSL | 실행 시 설치 필요 안내 반환 | 사용 가능한 Linux 배포판은 이번 조회에서 확인되지 않음 |
| Git | 현재 루트 allowlist가 FBMC 폴더를 제외 | 이번 검토 문서는 로컬에만 존재. 추후 Git 공유 시 !/FBMC/ 허용 및 과거 AGENTS 범위 설명 갱신 필요 |

## 8. 권장 독립 구조와 스택

**독립 `FBMC` 프로젝트 + Python 수치 엔진 + 별도 Node 웹/작업 관리**를 우선 검토한다. 기존 fresh_sim의 실행·테스트·서비스에는 의존하지 않는다. 파일 교환이 필요하면 명시적 버전의 결과 포맷만 연결한다.

```text
FBMC/
  docs/                 수식·가정·데이터 계약·검증 설계
  materials/            manifest 및 확보한 GaN 데이터
  preprocess/           band/phonon/rates/KI 데이터 생성·변환
  engine/               독립 bulk·first-II·device/cascade 계산
  web/                  입력·데이터셋 검증·진행·그래프
  runner/               장시간 작업·진행률·취소·재개
  tests/                보존법칙·통계·독립 수식 검증
  validation/           논문별 비교와 판정
```

위 구조는 제안이며 아직 만들지 않았다. Python+NumPy/SciPy로 독립 기준 구현과 수치 감사를 하고, 검증된 hot loop만 Numba CPU JIT 또는 C++로 가속한다. 특정 JIT가 모든 연산을 지원한다고 가정하지 않고 복소행렬·보간·RNG를 벤치마크한 뒤 결정한다. Numba는 CPU parallel 기능을 제공하지만 데이터 경합을 자동으로 해결해 주지는 않는다([공식 문서](https://numba.readthedocs.io/en/stable/user/parallel.html)). 새 환경의 Python/NumPy/Numba/llvmlite 지원 조합을 고정한다([설치 안내](https://numba.readthedocs.io/en/stable/user/installing.html)).

대안은 처음부터 C++ 코어와 Python 검증 스크립트를 두는 것이다. 장기 성능·배포에는 유리할 수 있지만 현재 툴체인 준비와 과학적 기준 구현이 우선이므로 첫 단계 확정안으로 삼지는 않는다. 전부 JS로도 계산기를 작성할 수 있지만 대용량 텐서·복소 선형대수·전처리 생태계를 고려하면 UI/오케스트레이션 역할이 적합하다는 판단이다. 이는 성능 실측 결론이 아니라 설계 제안이다.

재료 데이터는 작은 manifest(JSON)와 별도 HDF5/NPY 등의 바이너리 배열을 후보로 한다. 초기에는 포맷 하나를 고정하고 실제 데이터 크기·부분 읽기·배포를 비교해 결정한다. raw wavefunction과 완전한 모든 상태쌍 커널을 무조건 dense 저장하면 메모리와 Git 용량이 급증한다. symmetry, sparse/energy-shell sampler, chunked storage와 검증된 on-demand 적분을 검토하되 물리 분포가 바뀌면 안 된다.

runner는 별도 Python 프로세스와 파일 기반 job manifest/checkpoint를 관리한다. 요청은 dataset ID, 온도·전계·방향·주입·표본 수·정확도·seed를 전달하고 원자료 자체는 전달하지 않는다. 상태/진행률, cooperative cancel, 부분 결과 표시, 재개 시 데이터셋·설정·코드 해시 일치를 지원하는 구조가 필요하다. MCP는 이후 같은 service를 감싸는 얇은 인터페이스로 붙이면 되며 물리 개발의 선행 조건은 아니다.

## 9. 필요한 데이터 계약과 검증

재료 manifest에는 출처·라이선스/배포 범위, 결정구조/격자벡터/역격자 단위, 에너지 기준·band ordering, charge/hole convention, 온도·불순물 조건, BZ/IW 대칭, 격자·보간 방식, 각 산란 채널·최종 상태 kernel, KI의 gauge/정규화, 유효 에너지·전계 범위 및 해시를 기록한다. 누락된 필수 항목은 가상 기본값으로 실행하지 않는다.

수송 출력은 (1) 정상상태 bulk 통계, (2) thermal injection first-II 통계, (3) finite-device cascade 통계를 분리한다. bulk에서도 새 자손 포함 방식·가중치·재시작 규칙을 명시해야 carrier population 증가가 α 추정에 편향을 주지 않는다. first-II와 이온화 사이의 정상상태 평균 경로는 자동으로 같은 분포가 아니다.

필수 검증 항목:

1. analytic manufactured band로 속도 gradient와 자유 비행/전하 부호/주기 경계를 검증한다. 이 fixture는 논문 예제 UI로 공개하지 않는다.
2. k-grid 보간과 IW 대칭, band crossing/gauge, KI norm·시간간격·lookup 보간의 수렴을 검증한다. norm을 매번 정규화하여 오차를 숨기지 않는다.
3. 사건 대기시간·채널 비율·최종 상태 분포, 포논 상세평형, 에너지/결정운동량(mod G) 보존, II의 pair count와 전하 보존을 검증한다.
4. 표 밖 에너지·전계, majorant 위반, overflow, 입자/시간 한도는 분리 보고한다. 잘린 시행을 정상 탈출과 섞거나 버리지 않는다.
5. 정상상태 burn-in, 자기상관과 유효 표본 수, 독립 batch/seed, 표준오차·신뢰구간을 기록한다. GPU/병렬화 시 trajectory ID별 RNG 스트림과 축약 재현성도 검증한다.
6. GaN 원문 Fig4–8의 미시 데이터 → Fig9의 수송 → Fig11–14의 II/분포 → II Fig6의 경로 → II Fig2/4/7의 avalanche 순서로 검증한다. 각 단계에서 데이터가 없으면 그 다음의 정량 재현 주장을 보류한다.
7. 원문 raster digitization은 비교용 기준으로만 사용하고 출력 계산 입력으로 재생하지 않는다. 오차는 그림 판독 오차, MC 통계, 수치 격자 수렴, 물성 차이를 나누어 보고한다.

## 10. 단계별 진행안과 완료 기준

| 단계 | 작업 | 완료 기준 / 다음 단계 진입 조건 |
|---|---|---|
| 0 | 원문 수식·입력·부족 데이터 ledger, 저자 데이터/Ref.30·34·59·60 확보 가능성 조사 | GaN dataset을 만들거나 가져올 구체적 경로 확인. 불가하면 유효 모델 연구로 범위를 재정의 |
| 1 | 독립 계약·loader·수치 기준 구현 | 단위/대칭/보간/velocity/KI·확률 보존 통과. 합성 fixture를 논문 재현으로 표시하지 않음 |
| 2 | GaN bulk 수송과 산란 | 실제 데이터로 방향별 속도·분포·사건율의 수렴과 원문 비교 |
| 3 | 충격이온화와 first-II | α/β·band/k율·거리 PDF 및 오차/생존 통계. 기존 피팅을 입력해서 α 산출이라고 하지 않음 |
| 4 | 1D 고정전계 소자 avalanche | 명시 E(x,V)와 주입으로 M·시행 수 수렴·경계/자손 보존. 임계 근처 자원 제한과 breakdown 구분 |
| 5 | Poisson–Fermi/부분 이온화 및 재귀 연결 | 동일 소자 조건으로 FBMC와 축약 모델·논문 비교. 입력 부족 소자는 미재현 유지 |
| 6 | 일반 입력 UI·출처·검증 화면, 필요 시 MCP/배포 | 입력·결과·계산 근거를 일관되게 제공. 기존 fresh_sim 무변경 확인 |

GaN 검증이 PbS 적용의 자동 승인은 아니다. PbS QD/고분자 혼합막에는 국소화·hopping·계면·트랩 등의 다른 수송이 함께 존재한다. GaN의 Bloch-k 기반 엔진을 적용하려면 QD 내부/입자 간 영역별 모델의 정당성과 필요한 재료 데이터가 별도로 확보되어야 한다. 단순한 재료 이름/밴드갭 변경으로 적용하지 않는다.

이번 검토에서 엔진 구현, 패키지 설치, 기존 앱 수정, 새 계산 실험, 커밋 및 push는 하지 않았다. PDF 텍스트·페이지 렌더 중간물만 `../tmp/fbmc_review/`에 생성했고 본 문서에 분석을 정리했다.
