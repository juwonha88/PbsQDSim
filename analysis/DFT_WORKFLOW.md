# 전체 QD 계산 도구

확정 범위: 직경 7 nm cuboctahedral PbS 전체, OLA / 1,2-EDT / FPA-S 비교. FPA-S는 365 nm UV 개환 상태. 산화 표면이 비교 대상이며, 산화량·원자 배치·결합 전하 상태는 아직 미정이다.

`whole_qd_pending.json`에 미정 입력은 null로 남겼다. 현재 이 파일로 계산 준비를 실행하면 누락 항목을 알리고 중단한다. 산화물이나 리간드 원자를 자동으로 만들어 실험 구조로 취급하지 않는다.

## 실행

프로젝트 루트에서 Python 환경을 사용한다. 사용자에게 전달하는 기존 HTML과는 별도인 실제 계산 도구다.

```powershell
backend/.venv/Scripts/python.exe analysis/dft_workflow.py inspect path/to/model.xyz
backend/.venv/Scripts/python.exe analysis/dft_workflow.py prepare path/to/model.json output/dft/new-job
backend/.venv/Scripts/python.exe analysis/dft_workflow.py run output/dft/new-job --threads 2 --timeout-seconds 3600
```

JSON의 xyz 경로는 JSON 파일 기준이다. 모든 XYZ 좌표는 Å 단위다. kinds에는 각 원소의 CP2K BASIS_MOLOPT basis와 GTH_POTENTIALS potential 이름을 명시한다. potential은 qN 원자가전자 접미사를 포함해야 한다. charge와 multiplicity는 실제 흡착체·QD의 상태를 바탕으로 입력한다.

실행은 shell 없이 CP2K 프로세스를 호출한다. 입력 및 엔진 SHA256, SCF 수렴 여부, 총 에너지, 종료 코드, 실행 시간을 run.json에 기록한다. 이미 실행한 폴더는 덮어쓰지 않는다. 입력 설정은 model.json과 original.xyz로 보존한다.

`build-core`는 이상적인 rocksalt 격자를 (100)/(111) 면으로 잘라 bare core를 만드는 도구다. 격자상수·직경 정의·중심을 명시해야 한다. vertex는 대향 꼭짓점 거리, 100-facet은 대향 (100) 면 거리다. 실제 이산 원자 구조는 목표 경계에 꼭 닿지 않을 수 있다. 결과는 **미최적화 bare core**이며 산화·리간드가 없는 상태로 표시한다. 클라이언트의 최종 표면 모델로 자동 채택하지 않는다.

## 현재 계산 설정의 범위

생성기는 비주기 경계, cubic WAVELET Poisson, PBE/GTH, OT-SCF, PDOS 출력을 사용한다. ENERGY 단일점 및 GEO_OPT 구조 최적화 입력을 지원한다. SOC, hybrid functional, 광학 exciton 계산은 포함하지 않는다. 격자 cutoff·vacuum·basis·수렴 조건은 계산자가 입력하고 수렴성을 검증해야 한다. 현재 preset을 PbS 정밀 계산의 검증된 조건으로 간주하면 안 된다. 최신 기능은 `DFT_NEXT_STAGE.md`를 참조한다.

리간드 비교는 (1) 동일한 산화 표면에서 전자 상태가 어떻게 달라지는지와 (2) 산화가 일어날 가능성/장벽이 달라지는지를 구분해야 한다. 현재 자료의 72 h 노출 결과는 (2)의 동기가 되지만 단일점 DOS만으로 산화 반응 속도나 억제를 증명하지 못한다. 서로 다른 조성의 원시 총 에너지끼리 빼서 결합 에너지나 산화 안정성으로 해석하지 않는다.

전체 7 nm 계산의 RAM·시간은 아직 산정하지 않았다. 이 도구의 설치·작동 검증은 전체 QD 계산 가능 자원을 보장하지 않는다. PDOS 준위 하나만으로 실제 trap을 확정하지 않으며, 일관된 에너지 정렬·국소화 분석·수치 수렴과 실험 비교가 추가로 필요하다.
