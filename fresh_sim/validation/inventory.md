# PbS QD 검증 자료 목록과 사용 경계

2026-11-03. 검증 폴더 안의 PDF 2개와 XLSX 4개만 조사했다. 기존 프로그램·과거 추출 자료·기존 검증 결과는 사용하지 않았다. 이 문서는 데이터 조사 결과이며 물리 모델의 재현 성공 보고서가 아니다.

후속 업데이트: 아래는 최초 자료 목록 당시의 상태다. 이후 관련 원문 페이지를 렌더링·대조했고 Fig6b 고정 수치화·분할·실제 홀드아웃 평가와 Table3 산술 평가를 수행했다. 최신 결과는 `재현검증_결과.md`, `paper_contract.md`, `avalanche_contract.md`를 따른다. 최초 목록의 '시각 대조 미완료/분할 미지정' 문구는 해당 초기 단계의 기록이며 최신 상태가 아니다.

## 출처와 추출물

원본 SHA256, 파일 크기, 시트 이름·차원·비어 있지 않은 셀 수는 `source_manifest.json`에 기록했다. XLSX 4개, 19개 시트에서 89,229개 셀을 추출했다. `fixtures/*.json`은 원본 셀 주소와 문자 표현을 유지한 값이다. 피팅·보간·평활화·단위 변환을 하지 않았다. 수치도 OOXML 문자열로 보존했다. 셀 서식·색·병합 의미를 데이터 의미로 해석하지 않았다. 수식 셀은 발견되지 않았다.

`extract_workbooks.ps1`은 .NET ZIP/XML을 사용한다. Windows PowerShell 5에서 한글 경로를 읽기 위해 스크립트는 UTF-8 BOM으로 저장했다. 실행 예: `powershell -NoProfile -ExecutionPolicy Bypass -File fresh_sim/validation/extract_workbooks.ps1`. 실행 정책은 새 프로세스에만 적용된다.

PDF는 새로운 Node 기반 FlateDecode/CMap 추출기 `extract-pdf-unicode.mjs`로 읽었다. PDF Pages tree를 순회한 페이지 순서를 사용한다. 아래 위치는 **표지 포함 1부터 세는 PDF 페이지**다. 줄바꿈·첨자·일부 특수문자는 완전하지 않으므로 구현에 사용하는 수식은 원본 페이지에서 추가 시각 대조해야 한다. 텍스트 추출만으로 그림의 곡선 좌표는 만들지 않았다.

| 파일 | 내용·페이지 |
|---|---|
| `어발란치 (2).pdf` | 메인 논문, 11 PDF pages. Ultrahigh-gain colloidal quantum dot infrared avalanche photodetectors, Nature Nanotechnology 20 (2025), DOI 10.1038/s41565-024-01831-x |
| `avalanch effect, pbs qd, nature elec (2).pdf` | 같은 논문의 supplementary information, 50 PDF pages. 파일명에 nature elec이라고 적혀 있어도 출판물을 Nature Electronics로 해석하지 않는다. |

## XLSX와 목표 관측량 대응

| 원본 XLSX의 MOESM 번호 | 시트 | 실제 헤더·검증 활용 |
|---|---|---|
| 2 | Fig1b | Voltage [V], Activation energy [eV], Dark current [A]. 전압에 따른 기원 변화 관측. |
| 2 | Fig1c | Temperature [K], VB/VB@300K, 360/495/585 nm. 헤더가 비율처럼 적혔지만 데이터에 0과 음수가 있으므로 실제 축 정의를 원본 그림에서 확인하기 전 비율로 사용 금지. |
| 2 | Fig1d | Thickness [nm], Voltage [V], Amplification contribution [%], VBR,T와 VBR,A. 두께별 임계전압·증폭 기여 검증. |
| 3 | Fig2b | GISAXS Qz/Qy 변환 자료. 직접 avalanche 모델 피팅 대상은 아님. |
| 3 | Fig2c | Inter-dot spacing [nm], Azimuthally integrated intensity [Arb. Unit]. 구조 분포. |
| 3 | Fig2d-1 / Fig2d-2 | Binding energy [eV], intensity, C1s/Pb 성분 자료. 직접 II 계수로 변환하지 않는다. |
| 3 | Fig2f / Fig2f inset | Wavelength [nm], intensity/normalized intensity. PL·흡수 구분은 메인 그림 확인 필요. |
| 3 | Fig2g | Voltage [V], Inorm [%], 리간드별 자료. normalized current를 절대 M으로 간주하지 않는다. |
| 4 | Fig.3.c | Dot-to-dot distance [nm], Eth [meV]. 세 점 3.86/4.06/4.3 nm → 437/224/189 meV. |
| 4 | Fig.3d | Dot-to-dot distance [nm], Multiplication factor, Effective hopping probability [%]. M=1.364/2.366/3.629, hopping=0.792/0.452/0.285 **percent**. |
| 4 | Fig.3e | Dot-to-dot distance [nm], Simulation, Experiment. 시트만으로 y 단위가 없으므로 원문 Fig3e 정의를 연결해야 함. |
| 5 | Fig4a | 리간드별 Time [s], Normalized Current [%]. 시료별 시간축이 다르고 첫 세 trace와 OctaneDT의 시간 범위가 다르다. |
| 5 | Fig4b | Dot-to-dot distance [nm], Noise current [nA], Detectivity [Jones], Carrier mobility [cm2/Vs]. 이동도·잡음 검증. |
| 5 | Fig4c | Dot-to-dot distance [nm], Gain, Detectivity [Jones], Bandwidth [Hz]. 이 gain을 M_e/M_h와 자동 등치하지 않는다. |
| 5 | Fig4d | Voltage [V], Detectivity [10^13 Jones]. 숫자에 10^13 배 스케일이 붙어 있다. |
| 5 | Fig4e | Light intensity [W], Current density [mA/cm2]. W를 W/cm²로 임의 해석하지 않는다. |
| 5 | Fig4f | Time [us], Current [mA], 10/50/200 kHz. 10/50 kHz trace는 시간 열 B를 공유하고 200 kHz는 E열이다. |

직접적인 α(E), β(E), M_e(V), M_h(V), F(M), ionization path-length 분포 표는 이 XLSX 19개 시트에서 찾지 못했다. 메인 그림만 수록한 데이터 파일이라는 점을 고려해 supplementary curve 검증은 별도 digitization 작업이 필요하다.

## 원문에서 확인한 시뮬레이션 조건

보충 PDF p.9 (인쇄 p.8), Supplementary Note 1:

- 2D ATLAS, drift–diffusion/Fermi–Dirac, 수정 geminate Onsager recombination.
- Poole–Frenkel mobility, nonlocal 처리, band-to-band 및 trap-assisted tunnelling, Selberherr impact ionization.
- 일반 grid 0.5 nm, CQD/ZnO 부근 580–590 nm 구간 0.36 nm fine grid.
- Table1에 없는 물성에는 ATLAS 기본값 사용. 따라서 표만으로 원 논문의 전체 입력 덱을 결정할 수 없다.

보충 PDF pp.9–10, Supplementary Table1에 인쇄된 값:

| 항목 | CQD | ZnO | 인쇄 단위 |
|---|---:|---:|---|
| Bandgap | 1.29 | 3.37 | eV |
| Electron affinity | 4.16 | 4 | eV |
| Electron mobility | 0.04 | 60 | m²/(V·s) |
| Hole mobility | 0.008 | 10 | m²/(V·s) |
| Electron impact ionization coefficient α | 6.23×10^6 | 1.25×10^6 | cm^-1 |
| Hole impact ionization coefficient β | 2.71×10^5 | 3.2×10^3 | cm^-1 |

이 값은 텍스트 추출로 판독했으며 수식·표의 시각 대조 완료 상태는 아니다. 특히 이동도 단위는 Fig4b의 cm²/(V·s)와 다르게 인쇄돼 있으므로 오타라고 단정하거나 같은 물성으로 합치지 않는다. 단일 α/β 숫자를 Chynoweth의 A/B/전계 지수 전체라고 해석하지 않는다. 자동 기본값으로 프로그램에 넣지 않는다.

보충 PDF p.14 (인쇄 p.13), Supplementary Fig6 및 설명:

- 전자·정공 개시 장치의 M을 구분한다. M은 multiplied current와 photocurrent의 비율로 설명한다.
- 전자 개시 M_n은 약 12 V 이후 증가해 25 V에서 39, 정공 M_p는 25 V에서 약 3이라고 서술한다.
- 이 두 문장만으로 전체 곡선 또는 독립적인 α/β 전계 의존성을 재현했다고 볼 수 없다. 차단층·주입·실제 활성 폭·baseline 정의를 함께 확인해야 한다.
- p.15는 이 M_n/M_p로 Okuto–Crowell/Chynoweth 모델에 따라 계수를 계산했다고 설명한다. 전체 계수식·피팅 파라미터가 이 설명만으로 모두 주어진 것은 아니다.

보충 PDF pp.31–36 (인쇄 pp.30–35): hopping/전송 확률·전류 모델과 표가 있다. 미시적 multiplication, 장치 전체 gain, 주입별 avalanche M을 섞지 않도록 별도 모델 계약이 필요하다. 이 부분의 완전한 구현 계약은 아직 작성하지 않았다.

## 독립 검증을 위한 다음 조건

1. 원자료 표와 모델 출력의 관측량 정의가 같을 때만 비교한다. 공통 x축이라는 이유만으로 M, EQE ratio, current gain을 서로 대체하지 않는다.
2. 실제 피팅에 들어가기 전에 fixture와 condition 단위 train/holdout 분할을 고정한다. 현재 추출물에는 train/holdout을 아직 지정하지 않았다.
3. 허용 오차는 측정·digitization 오차를 확인한 뒤 사전 지정한다. 지금 수치를 보고 통과 기준을 만들지 않았다.
4. 첫 신규 구현의 일반화 계수·국소 증배·경로 모델은 수치/해석 검증을 먼저 하고 실제 PbS 재현은 별도로 평가한다. 현재 자료만으로 누락 물성을 1 또는 타 재료 상수로 채우지 않는다.
5. 논문 검증 데이터와 보고서는 개발 전용이다. 제품 UI에 논문 검증 메뉴를 추가하지 않는다.
