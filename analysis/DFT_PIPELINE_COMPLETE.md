# DFT 파이프라인 구현 범위와 실행

## 실행 파일

- 현재 PC: 프로젝트 루트의 `start-dft.cmd`.
- Python 미설치 Windows PC: `output/portable/QD-DFT-Windows-x64.zip`을 풀고 그 안의 `QD-DFT/start-dft.cmd`.
- 구조 편집·결과 열람만: `output/presentation/QD-Structure-Builder.html` 또는 휴대용 폴더의 `open-offline.cmd`.

계산 서비스는 127.0.0.1에만 바인딩한다. 원격 서버 유지나 계정은 필요 없다. 휴대용 폴더에는 독립된 Python 런타임·필요 패키지·CP2K Windows 실행 파일을 포함한다. 폴더 전체를 함께 옮겨야 한다. 현재 PC에서 검증했으며 다른 CPU/Windows 조합에서의 호환성까지 검증한 것은 아니다.

## 연결된 단계

1. 전체 rocksalt PbS cuboctahedron 원자 구조 생성. 목표 7 nm, 직경 정의/격자 중심/격자상수 입력. 이산 원자가 경계에 정확히 닿지 않을 수 있다.
2. QD 코어·리간드·산화 후보를 따로 표시. 패시베이션 모드에서 코어를 투명하게 하고 리간드 결합 및 부착 연결선을 표시한다. 점선 부착선은 배치 표시이며 배위결합의 계산 증명이 아니다.
3. O/OH 산화 후보의 수동 배치. O–H 거리 입력. 산화상태와 전체 전하는 자동 할당하지 않는다.
4. 내장 리간드 3D 초기 구조, XYZ/JSON 입력 또는 로컬 RDKit SMILES 생성. EDT 세 가지 양성자화 상태와 이름이 명시된 올레산/올레이트/올레일아민 제공. OLA 약어를 특정 화학종으로 자동 확정하지 않는다. FPA-S는 확인된 최종 구조를 입력한다.
5. 단일점 부착, 자동 분산 배치, 두 부착점 rigid fit. 두 번째 목표점 오차가 0.3 Å를 넘거나 기존 원자와 1.2 Å 미만 접촉하면 거부한다. 이는 화학적 안정성 판정이 아니다. 두 부착점 배치는 자동 표면 분산 대신 Pb 쌍을 직접 지정한다.
6. 프로젝트 JSON 저장/복원. 좌표·그룹·배치 이력·리간드 구조 및 표시 설정 보존. 결과 수렴을 저장 프로젝트의 문자열만으로 인증하지 않는다.
7. 전하·다중도·basis 차원·요청 궤도 수 검증. PBE/GTH ENERGY 또는 GEO_OPT 입력 생성. 코어 내부/전체 고정은 선택사항이며 전체 원자를 제거하는 기능이 아니다.
8. 로컬 작업 시작/중단/로그/실행 기록. 작업당 입력·엔진 해시, SCF·구조 수렴, 종료 상태, 시간을 보존한다. 서비스 재시작 시 실행 중으로 남은 기록은 중단 상태로 처리하며 자동 재실행하지 않는다.
9. GEO_OPT 선택 시 구조 수렴 후 최종 XYZ를 추출하고 같은 전체 원자 구조의 ENERGY/PDOS 단계로 진행한다. 최적화 미수렴·시간 제한·중단 시 다음 단계를 실행하지 않는다.
10. 원소별 PDOS 및 코어 내부/표면/리간드/산화 후보의 LDOS를 파싱한다. 각 계산의 Fermi 기준 그래프, KS gap, 준위별 영역 투영 비율과 CSV/JSON을 제공한다. 최종 구조를 뷰어에 적용할 수 있다.
11. 여러 결과를 불러와 모델별 표를 비교하고, 실제 결과 JSON을 오프라인 HTML에서 열 수 있다. 원시 에너지·KS gap의 차이를 자동으로 패시베이션 성공 또는 트랩 여부로 판정하지 않는다. 각 계산의 Fermi 0점은 진공 정렬이 아니다.
12. 전체 구조와 외부 장비용 Python 표준 라이브러리 실행 코드를 ZIP으로 내보낸다. 외부 장비에서 CP2K_EXECUTABLE과 CP2K_DATA_DIR을 설정하고 `python dft_pipeline.py . --threads ... --timeout-seconds ...`로 같은 순서를 실행한다.

## 7 nm 계산 자원

기본 bare core는 3,953원자, DZVP basis 51,389개다. 16 GB PC에서 production 계산이 가능하다고 검증하지 않았다. 로컬 서비스는 보수적으로 basis 12,000개를 기본 실행 상한으로 두며 큰 전체 모델의 외부 실행 ZIP을 제공한다. 이 상한 또는 밀집 행렬 1개 크기는 정확한 peak RAM 예측이 아니다. 적합한 외부 장비에서는 환경 변수 QD_LOCAL_MAX_BASIS를 명시해 로컬 서비스 기준을 변경하거나 독립 CLI를 사용할 수 있다. 7 nm 모델을 작은 QD로 자동 교체하지 않는다.

## 과학적 범위

- PbS의 production DFT 결과는 아직 생성하지 않았다. 최종 산화량/종/원자 배치, OLA 화학종, 개환 FPA-S의 수소·전하·결합 형태, 표면 피복도와 전하 균형이 확정되지 않았다. 입력 기능으로 사용자가 이를 지정할 수 있다.
- 현재 설정은 PBE/GTH이며 SOC, hybrid functional, 광학 exciton/TDDFT, 캐리어 포획률 계산은 포함하지 않는다. PbS 준위 해석에 필요한 수치 수렴과 상대론적 처리 검토가 남아 있다.
- MMFF94s는 독립 유기 리간드의 초기 conformer 생성에만 사용한다. PbS 표면 최적화에 전용 없이 적용하지 않는다. 현재 SMILES 분자 생성기는 라디칼을 거부한다. 명시적 XYZ와 전하·다중도 입력은 가능하지만 특별한 broken-symmetry 초기화는 구현 범위가 아니다.
- 영역 투영 비율은 국소화의 참고값이며 실공간 IPR, 결함 포획률, 충격이온화의 증명이 아니다. 트랩·어발란체 및 1st exciton peak 기원에 대한 자동 결론을 만들지 않는다.

## 검증 기록

- 실제 CP2K 물 분자: GEO_OPT 수렴 → 최종 XYZ → ENERGY 및 kind/LDOS → 분석 → result.json 완료. `tmp/pipeline-real-water/` 및 휴대용 `examples/WATER-engine-verification-NOT-PbS.json`. 낮은 비용의 기능 검증 조건이며 논문용 benchmark가 아니다.
- 실제 UI: 4,007원자 EDT 후보의 저장·복원, 패시베이션 레이어, 큰 모델 실행 제한, custom SMILES 생성, 물 분자 실제 로컬 실행, 결과 차트/JSON 및 오프라인 모바일 열람 통과. `scripts/check-pipeline-ui.mjs`.
- 실제 CP2K 프로세스 중단과 cancelled 기록 저장 검증. Windows reader lock에 대한 atomic 상태 파일 교체 재시도 포함. `scripts/check-cancel-engine.py`.
- 휴대용 Python/API/RDKit/CP2K를 시스템 Python 경로 없이 검증. `scripts/check-portable.py`.
- 관련 Python/Node 테스트, 독립 구조 앱 타입 검사·빌드·lint 통과. 별도 소자 화면의 동시 수정은 덮어쓰지 않았다.

공식 API 근거: https://manual.cp2k.org/cp2k-2025_2-branch/CP2K_INPUT/MOTION/GEO_OPT.html ; https://manual.cp2k.org/cp2k-2025_2-branch/CP2K_INPUT/FORCE_EVAL/DFT/PRINT/PDOS/LDOS.html ; https://www.rdkit.org/docs/GettingStartedInPython.html
