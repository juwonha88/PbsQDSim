# 리간드 생성 및 계산 준비 업데이트

## 전달 파일

- `output/presentation/QD-Structure-Builder.html`: Python·서버 없이 열리는 단일 HTML.
- `output/structures/ligands/`: 각 리간드의 XYZ 및 결합/전하/생성 기록 JSON.
- `output/structures/PbS-7nm-EDT-monoanion-6-candidate.xyz`: 전체 코어에 EDT monoanion 6개를 단일점 부착한 기하학적 후보. 전체 전하·스핀 미정, 최적화·DFT 미실행.

## 추가 기능

1. EDT 중성 / monoanion / dianion 선택 시 사전에 생성한 3D 좌표를 즉시 로드한다. 독립 분자의 ETKDGv3 conformer 8개를 만들고 MMFF94s 수렴 구조 중 최저 에너지를 선택했다. 이는 전역 최저 에너지 보장이나 DFT 계산이 아니다. 소스: RDKit 공식 https://www.rdkit.org/docs/GettingStartedInPython.html
2. OLA 약어의 의미가 미정이므로 올레산·올레이트·올레일아민을 화학명으로 구분해 제공한다. 특정 후보를 시료의 OLA로 자동 확정하지 않는다.
3. FPA-S는 개환 후 수소·전하·결합 상태가 미정이다. 그림에서 자동 추정하지 않았다. 확인된 SMILES로 Python 생성기를 실행하거나 XYZ/단일 리간드 JSON을 입력할 수 있다. 라디칼 SMILES는 현재 생성기가 거부한다.
4. 표면 Pb를 deterministic farthest-point 방식으로 분산 선택하고 60도 간격 회전을 시도한다. 기존 원자와 1.2 Å 미만 접촉은 거부한다. 일부만 배치되면 실제 배치 개수/요청 개수를 표시한다. 이 방법은 에너지 최소화·이배위 결합·가교 네트워크 생성을 하지 않는다.
5. 계산 준비 화면에서 정수 전하, 다중도, 수치 조건, 산화·리간드 설명을 입력하고 CP2K ENERGY 또는 GEO_OPT 패키지를 저장한다. 전체 좌표가 입력에 포함된다. 고정 원자는 선택사항이다. 미입력 전하를 0으로 대체하지 않는다.
6. basis 함수 수와 전자 수를 검증한다. 밀집 N² 행렬 1개 크기는 참고값이며 peak RAM 예측이 아니다. 기본 3953원자 코어는 DZVP basis 51389개다. 16 GB PC에서 전체 계산이 가능하다고 검증한 상태가 아니다.

## 계산 실행

CP2K ZIP을 새 작업 폴더에 풀고 프로젝트 루트에서 실행한다.

```powershell
backend/.venv/Scripts/python.exe analysis/dft_workflow.py run output/dft/new-job --threads 2 --timeout-seconds 3600
```

GEO_OPT는 SCF 수렴 및 정상 종료에 더해 `GEOMETRY OPTIMIZATION COMPLETED` 문구를 요구한다. 반복 제한으로 종료하면 `failed`다. PBE/GTH·SOC 미포함이며 수치 수렴·상대론적 처리·분산력 처리 등 연구용 조건 검증이 남아 있다. 비교 종의 raw 총 에너지 차이를 곧바로 결합/산화 안정성으로 해석하지 않는다.

## 재생성

```powershell
backend/.venv/Scripts/python.exe analysis/generate_ligands.py
backend/.venv/Scripts/python.exe analysis/generate_cp2k_catalog.py
node scripts/export-EDT-candidate.mjs
build-structure.cmd
```

Custom SMILES는 `generate_ligands.py --smiles ... --key ... --species ... --label ... --charge ... --anchor ... --direction ... --output ...`로 지정한다. anchor/direction은 SMILES 원자 순서의 1-based 번호이며 서로 달라야 한다. 생성된 단일 ligand JSON을 HTML에서 입력하면 된다.

별도의 메인 소자 화면 파일 변경이 동시 발견되어 독립 구조용 진입점/타입 검사/빌드를 사용했다. 기존 App.tsx·DeviceWorkbench·device.worker 변경은 덮어쓰지 않았다.

## 검증

- 구조/배치/계산 준비 Node 테스트 6개 및 관련 Python 테스트 8개 통과.
- 전달 HTML을 오프라인 Edge에서 직접 열어 EDT 6개 배치, 4007원자 유지, 전하/스핀 오류 거부, 고정 원자 및 GEO_OPT ZIP 저장, 모바일 레이아웃을 확인했다.
- UI와 같은 TypeScript 입력 생성기로 물 분자의 CP2K GEO_OPT를 생성해 실제 엔진에서 실행했다. 의도적으로 MAX_ITER=1로 제한했고 정상 프로세스 종료/SCF 수렴과 별개로 구조 미수렴을 failed로 판정하는 것을 확인했다. 이는 PbS 최적화 결과가 아니다. 로그: `tmp/cp2k-ui-geoopt-smoke/`.
