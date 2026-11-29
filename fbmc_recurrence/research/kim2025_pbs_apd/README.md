# Kim et al. PbS CQD APD의 J–V 기반 유효 모델

[결과 PDF](Kim2025_PbS_APD_report.pdf) · [앱 입력 JSON](Kim2025_app_input.json) · [전압별 계산표](model_results.csv)

[Kim et al., Nature Nanotechnology (2025)](https://doi.org/10.1038/s41565-024-01831-x)의 보충그림 6a에서 940 nm 전자·정공 선택 소자의 광·암 J–V를 추출했다. 공통 증배층 두께 585 nm와 균일 전계를 가정해 유효 이온화 계수를 구하고, −12~−25 V에서 같은 `fbmc_recurrence` 코어로 격자 재귀와 무작위 경로 MC를 실행했다. 6b의 저자 증배곡선과 표 1의 계수는 비교 자료다. 원문에 보고된 암잡음은 조건이 일치하는 실측 초과잡음계수 (F)를 제공하지 않는다.

앱의 3번 재귀 또는 4번 초과잡음에 `Kim2025_app_input.json`을 열고 계산을 실행하면 M 또는 F를 확인할 수 있다. PDF의 MC는 아래 연구 스크립트로 실행한 결과다.

## 재실행

저장소 루트에서 Node.js 22 이상과 Python의 NumPy, SciPy, Pillow, Matplotlib를 사용한다. PDF 빌드에는 맑은 고딕 글꼴이 설치된 Windows를 사용했다. 추출기는 저장소에 포함된 보충 PDF의 SHA-256을 검사한다.

```powershell
cd fbmc_recurrence/research/kim2025_pbs_apd
python extract_source.py input
node run_simulation.mjs
python extract_source.py comparison
python build_report.py
```

시뮬레이션은 `simulation_inputs.json`에서 6a 판독값만 읽는다. `figS6b_reported_comparison_only.csv`는 계산 후 보고서를 만들 때 사용한다. `model_runs.json`에는 MC 시드, 중단 여부, 재귀 진단, 입력 해시 및 실행 시점의 Git 커밋을 기록한다. 저전압 전자 암전류 판독에 따른 일차전류 민감도는 결과 PDF에 실었다.
