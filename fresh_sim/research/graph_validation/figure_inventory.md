# 전체 원문 Figure 대응 목록

이 목록은 수치 재현 통과표가 아닙니다. 실행 판정은 [비교 검증](원문그래프_비교검증.md)을 확인하세요. 원문의 조건을 갖추지 못했거나 다른 물리 모델인 항목도 숨기지 않고 포함했습니다.

## gaas — 11 Figures

### Fig.1: 전자·정공 평균 drift velocity 대 전계

- 원문 PDF p3 / printed 7886: [페이지 이미지](rendered/gaas-p03.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 일반 parabolic energy MC의 유한 소자 drift 및 supplied μ(E) 표는 가능하지만 원문의 full-band steady-state 속도·측정 비교는 별도다.
- 필요한 입력/기능: GaAs full-band states or validated effective masses/rate tables; phonon and impurity scattering versus energy; bulk steady-state boundary/initial conditions
- 현재 출력: energy.electron/hole.driftVelocity; sweep(field)

### Fig.2: 전자 에너지별 II·phonon scattering rate와 Keldysh 비교

- 원문 PDF p4 / printed 7887: [페이지 이미지](rendered/gaas-p04.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: νII(ε)[s^-1]는 α(E)[m^-1]가 아니다. TableII의 band별 power-law와 full-band 통합 phonon rate를 현재 core가 유도하지 않는다.
- 필요한 입력/기능: TableII band-specific Pj,threshold,gamma; band occupancy/DOS integration; complete phonon scattering model; previous Keldysh model parameters
- 현재 출력: energy rate table input/exposure only; no band-resolved rate generator

### Fig.3: 역전계에 따른 bulk α·β와 실험

- 원문 PDF p4 / printed 7887: [페이지 이미지](rendered/gaas-p04.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 일반 계수함수 평가는 있으나 이 논문의 full-band bulk reciprocal-path 계수를 자동 생성하는 구현과 완전한 원 계수식은 없다.
- 필요한 입력/기능: GaAs full-band bulk collision statistics or published complete bulk fits; measurement point data and definitions
- 현재 출력: coefficients curves; energy first-path means are conditional

### Fig.4: 0.1 μm PIN 소자의 전기장 profile

- 원문 PDF p4 / printed 7887: [페이지 이미지](rendered/gaas-p04.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 고정 전하 Poisson으로 같은 종류의 장은 계산할 수 있지만 source-matched ε·전체 charged geometry가 확정되지 않았다. W만 넣은 V/W로 대체하지 않는다.
- 필요한 입력/기능: GaAs dielectric constant; full cladding geometry and ionized-charge/depletion boundaries; source-matched boundary potentials
- 현재 출력: device.profile.field; dd field/potential

### Fig.5: 전자·정공 주입 M 대 바이어스, W=0.1/0.2 μm

- 원문 PDF p5 / printed 7888: [페이지 이미지](rendered/gaas-p05.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: hard-reset recurrence/RPL 또는 유효 MC로 근사 곡선은 가능하나 full-band 및 초기/자손 에너지와 실제 field가 다르다.
- 필요한 입력/기능: source-matched fields for each bias/width; GaAs collision law and injected/daughter energies; cladding/depletion and measurement curves
- 현재 출력: nonlocal.probe.M; RPL statistics.M; sweep bias

### Fig.6: 전자 주입 F 대 평균 M

- 원문 PDF p5 / printed 7888: [페이지 이미지](rendered/gaas-p05.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: F의 모멘트 정의와 RPL은 구현됐지만 원 full-band noise 곡선을 동일하게 만드는 물성·경로 조건은 확보되지 않았다.
- 필요한 입력/기능: source GaAs field/path law versus bias; same widths and injection/daughter distributions; experimental samples
- 현재 출력: mc.statistics.M/F; gainDistribution; sweep

### Fig.7: 정공 주입 F 대 평균 M

- 원문 PDF p5 / printed 7888: [페이지 이미지](rendered/gaas-p05.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: F의 모멘트 정의와 RPL은 구현됐지만 원 full-band noise 곡선을 동일하게 만드는 물성·경로 조건은 확보되지 않았다.
- 필요한 입력/기능: source GaAs field/path law versus bias; same widths and injection/daughter distributions; experimental samples
- 현재 출력: mc.statistics.M/F; gainDistribution; sweep

### Fig.8: 전자·정공 first-ionization path PDF

- 원문 PDF p6 / printed 7889: [페이지 이미지](rendered/gaas-p06.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: shifted exponential PDF는 있으나 원문은 soft onset과 finite rate의 full-band PDF다. energy MC는 현재 path 평균만 내며 원래 PDF와 같은 관측량을 직접 반환하지 않는다.
- 필요한 입력/기능: GaAs soft-threshold full-band PDF or complete calibrated scattering data; bulk first-collision sampling ensemble
- 현재 출력: path/path.electron/hole.samples; energy firstIonization.path summary only

### Fig.9: 평균 impact-ionization energy 대 전계

- 원문 PDF p6 / printed 7889: [페이지 이미지](rendered/gaas-p06.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 현재 first-II 에너지 평균은 계산하지만 유효 포물선·유한 소자 조건이다. full-band collision-weighted source 평균의 독립 재현이 아니다.
- 필요한 입력/기능: GaAs band-resolved rates/DOS or validated effective table; same cold-reset collision ensemble; unbounded/bulk sampling conditions
- 현재 출력: electron/hole.firstIonization.energyEv.mean; sweep(field)

### Fig.10: 전자·정공 II-event energy PDF

- 원문 PDF p6 / printed 7889: [페이지 이미지](rendered/gaas-p06.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: energy.histogram은 체류시간 가중 occupancy P(ε)이고 II-event PDF가 아니다. 평균만으로 Fig10의 PDF를 만들 수 없다.
- 필요한 입력/기능: event-energy histogram output; GaAs source rates and full-band states; first-event ensemble/censor accounting
- 현재 출력: firstIonization.energyEv mean/SEM only; no event-energy histogram

### Fig.11: primary와 secondary 전자의 경로 PDF 차이

- 원문 PDF p7 / printed 7890: [페이지 이미지](rendered/gaas-p07.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: nonlocal는 equal cold reset이므로 두 PDF가 원리상 같아진다. energy cascade는 excess/3 근사를 쓰지만 현재 primary first-II summary만 내고 secondary PDF를 반환하지 않는다.
- 필요한 입력/기능: separate descendant first-path sampling; post-II excess-energy distribution and band/DOS state selection; GaAs scattering model
- 현재 출력: no separated primary/secondary first-path histograms

## inas — 10 Figures

### Fig.1: P1/P2/P3 전자 Me 대 reverse voltage

- 원문 PDF p3 / printed 2633: [페이지 이미지](rendered/inas-p03.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: Eq2의 α는 공개되어 있으나 실제 W(V),field mapping을 nominal width나 임의 상수로 대신하면 측정 Me(V) 재현이 아니다.
- 필요한 입력/기능: SIMS/depletion-derived W(V) for each diode; actual internal field and built-in voltage; source injection purity/geometry
- 현재 출력: local.voltage Me; nonlocal.probe.M; sweep

### Fig.2: N1/N2/N3의 근사 Mh 및 mixed-primary M

- 원문 PDF p3 / printed 2633: [페이지 이미지](rendered/inas-p03.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 근사 Mh에 injection contamination이 있다고 원문이 명시한다. 순수 정공 이득과 mixed M을 같은 곡선으로 바꾸지 않는다.
- 필요한 입력/기능: actual mixed carrier-generation/extraction fractions; n-i-p optical absorption across three regions; device field/depletion profiles
- 현재 출력: pair/G(x) and pure boundary injection results

### Fig.3: P3/P2 전자 excess noise F(M), 면적별 측정

- 원문 PDF p3 / printed 2633: [페이지 이미지](rendered/inas-p03.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: local reference k=0/1 곡선은 식으로 평가 가능하지만 실제 F<2의 measured curves와 면적 의존성을 local formula만으로 재현하지 못한다.
- 필요한 입력/기능: InAs nonlocal path/dead-space law; radius-dependent injection contamination; measurement noise normalization
- 현재 출력: local Fe/Fh; mc.statistics.F

### Fig.4: 정공 우세·mixed injection F(M)

- 원문 PDF p3 / printed 2633: [페이지 이미지](rendered/inas-p03.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 원문의 mixed/impure injection을 pure-hole local k 값 하나로 바꾸는 것은 허용되지 않는다.
- 필요한 입력/기능: true electron/hole/pair mixture with spatial generation; N2/N3 field/dead-space parameters; radius/source measurement contamination
- 현재 출력: F moments and local reference identities

### Fig.5: P3 Me/Mh/Mmixed 및 이전 모델 비교

- 원문 PDF p4 / printed 2634: [페이지 이미지](rendered/inas-p04.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 서로 다른 문헌·외삽·주입 조건의 비교 그림이며 새 InAs Eq2 하나로 전체 line family를 재현할 수 없다.
- 필요한 입력/기능: each cited model coefficient set and extrapolation rule; P3 field/W(V); uniform mixed-generation profile and exact previous MC model
- 현재 출력: generic Me/Mh/G(x) calculations

### Fig.6: InAs·HgCdTe·InAlAs multiplication 비교

- 원문 PDF p4 / printed 2634: [페이지 이미지](rendered/inas-p04.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 다른 재료의 비교이며 cutoff wavelength만으로 그 재료의 avalanche 법칙을 채울 수 없다.
- 필요한 입력/기능: material-specific α/β,path,field/depletion and optical conditions for all materials
- 현재 출력: generic M curves only

### Fig.7: 저잡음 측정·고정 αd 이론·local reference F(M)

- 원문 PDF p5 / printed 2635: [페이지 이미지](rendered/inas-p05.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 고정 αd 이론과 local reference는 이론 component이나 source β=0와 αd를 enabled coefficient에 그대로 혼합하면 안 된다. 실제 material curves는 입력 부족.
- 필요한 입력/기능: proper bulk/enabled αd conversion; InAs/HgCdTe/InAlAs source path definitions; source source-specific injection purity
- 현재 출력: F versus mean M from multiple runs

### Fig.8: F의 peak/fall 및 αd 대 M, material/model 비교

- 원문 PDF p6 / printed 2636: [페이지 이미지](rendered/inas-p06.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: RPL의 같은 종류 경향은 가능하지만 caption의 arbitrary k=0 GaAs case를 InAs 실제 물성이나 β-independent source 재현으로 바꿀 수 없다.
- 필요한 입력/기능: GaAs nonlocal α and threshold from cited model; source e-APD injection/field mapping; complete HgCdTe reference data
- 현재 출력: mc.statistics.M/F; uniform bulk/enabled conversion

### Fig.9: InAs Eq2 α와 타 재료/이전 모델 계수 비교

- 원문 PDF p6 / printed 2636: [페이지 이미지](rendered/inas-p06.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 이 논문의 parameterized α line만 Eq2로 완전 평가 가능하다. 타 재료 선/기존 model points까지 재현했다는 뜻은 아니다.
- 필요한 입력/기능: other papers complete α/β curves and source measured samples
- 현재 출력: coefficients.rows electron α; inverse-field rendering

### Fig.10: P1/P2/P3 measured/modelled Me−1 대 전계

- 원문 PDF p7 / printed 2637: [페이지 이미지](rendered/inas-p07.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: x축은 전압이 아니라 electric field다. Eq2 계수식이 있어도 W(E)를 nominal constant로 대체하면 source model과 다르다.
- 필요한 입력/기능: depletion W(E) for P1/P2/P3 from SIMS/CV; precise field conversion and source observations
- 현재 출력: Me=exp[α(E)W(E)] at β=0

## review — 13 Figures

### Fig.1: Al0.6Ga0.4As 폭별 effective α 대 역전계

- 원문 PDF p4 / printed 3: [페이지 이미지](rendered/review-p04.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: bulk/enabled/측정에서 역산한 effective α의 정의가 다르다. 관측 α만을 모든 폭의 local coefficient로 동일시하지 않는다.
- 필요한 입력/기능: paired Me/Mh source data; enabled α/β and dead space versus field; actual fields/widths and envelope law
- 현재 출력: inverse rows and hard-threshold width effects

### Fig.2: GaAs first-ionization path PDF, 600/900 kV/cm

- 원문 PDF p5 / printed 4: [페이지 이미지](rendered/review-p05.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: GaAs Fig8과 같은 데이터를 재수록한 그림이다. hard step/exponential onset은 source의 soft peak 전체를 재현하지 못한다.
- 필요한 입력/기능: source soft first-path PDF or complete full-band scattering ensemble
- 현재 출력: hard-threshold path samples; energy first-path summary

### Fig.3: GaAs PIN gain distribution P(M)

- 원문 PDF p6 / printed 5: [페이지 이미지](rendered/review-p06.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 분포를 반환하는 RPL은 있지만 width와 mean gain만으로 전체 P(M)를 결정할 수 없다. 이 그림은 실제 500 nm 출처이나 다른 GaN/PbS 예제 폭의 근거가 아니다.
- 필요한 입력/기능: GaAs source field/path laws, injection and daughter-energy rules; same mean gain ≈5 without fitting solely to mean
- 현재 출력: mc.gainDistribution (nonlocal); scalar moments in path

### Fig.4: phase-sensitive avalanche gain/noise 측정 회로

- 원문 PDF p7 / printed 6: [페이지 이미지](rendered/review-p07.png)
- 대응 상태: **수치 재현 대상 아님** (not_numeric_target)
- 판단: 측정 블록도다. 현재 R/C readout이 이 phase-sensitive instrumentation을 그대로 모사하는 것은 아니다.
- 필요한 입력/기능: TIA,filters,amplifier,attenuator,lock-in,square-law detector transfer/noise data
- 현재 출력: generic external series-R/shunt-C only

### Fig.5: GaAs pin/nip F(M), local reference k-family

- 원문 PDF p8 / printed 7: [페이지 이미지](rendered/review-p08.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: dimensionless McIntyre reference lines는 Eq13으로 재현 가능하나 폭별 measured nonlocal noise는 다른 조건이다.
- 필요한 입력/기능: GaAs measured points/path/field for each width
- 현재 출력: local Fe/Fh; RPL moments

### Fig.6: Si pure/mixed injection F(M), local/nonlocal 비교

- 원문 PDF p8 / printed 7: [페이지 이미지](rendered/review-p08.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 임의 G 또는 pure-electron만으로 mixed-primary source curve를 대체하지 않는다. source-specific closure inputs가 부족하다.
- 필요한 입력/기능: Si enabled coefficients/dead spaces; actual mixed injection profile; field/bias for each width
- 현재 출력: boundary and G(x) injection M/F

### Fig.7: Al0.8Ga0.2As 폭별 pure-electron F(M)

- 원문 PDF p9 / printed 8: [페이지 이미지](rendered/review-p09.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 폭 축소에 따른 잡음 경향 기능은 있으나 width 범위만으로 source material prediction이 생기지 않는다.
- 필요한 입력/기능: source material α/β/dead-space versus field; field for each width; pure injection and observation data
- 현재 출력: statistics.M/F; sweeps

### Fig.8: 4H-SiC의 230/365 nm 주입에 따른 F(M)

- 원문 PDF p10 / printed 9: [페이지 이미지](rendered/review-p10.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: k_eff는 측정에 맞춘 local equivalent이며 실제 β/α라고 자동 입력하면 안 된다.
- 필요한 입력/기능: SiC absorption/collection and impure injection fractions; nonlocal coefficient/dead-space field laws
- 현재 출력: G(x), boundary injection M/F; analytic references

### Fig.9: first path PDF: MC·lucky drift·Fokker–Planck 비교

- 원문 PDF p10 / printed 9: [페이지 이미지](rendered/review-p10.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: 세 방법 비교 중 lucky-drift와 Fokker–Planck는 없다. 단일 exponential PDF나 finite occupancy histogram은 이 비교를 대체하지 않는다.
- 필요한 입력/기능: lucky-drift solver; augmented Fokker–Planck solver; complete simple-material rates and threshold; first-path histogram
- 현재 출력: only hard-threshold path or effective MC summaries

### Fig.10: Fokker–Planck의 joint first-event h(x,t)

- 원문 PDF p12 / printed 11: [페이지 이미지](rendered/review-p12.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: 평균 II generation GII(x,t)나 I(t)는 first-event joint PDF가 아니다. 현재 출력만으로 3D ridge를 구성할 수 없다.
- 필요한 입력/기능: Fokker–Planck PDE and coefficients; joint first-event density output; source velocity/diffusion correlation
- 현재 출력: no joint first-II x,time histogram or FP equation

### Fig.11: simple-MC first-event h(ζ,τ) contour

- 원문 PDF p13 / printed 12: [페이지 이미지](rendered/review-p13.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: 유효 energy MC는 underlying trajectories를 계산하지만 joint first-event 출력이 없다. v(x) prescribed RPL은 history-conditioned velocity enhancement를 자동 재현하지 않는다.
- 필요한 입력/기능: joint event sample storage/histogram; same GaAs simple-MC rates/mass/phonon/threshold; source initial ensemble
- 현재 출력: firstIonization time/path mean only; no joint histogram

### Fig.12: diffusion별 scaled current impulse와 constant-speed 근사

- 원문 PDF p13 / printed 12: [페이지 이미지](rendered/review-p13.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: constant-speed/Ramo impulse 및 DD diffusion 시간응답은 가능하지만 source FP/joint-event dispersion family와 같은 모델은 아니다. 독립 D를 μE/Einstein과 무근거로 섞지 않는다.
- 필요한 입력/기능: source h(x,t) or space-time correlation model; drift speed v and diffusion D closure; source field/path/material and current scaling
- 현재 출력: mc.impulse; transient terminal current

### Fig.13: Al0.6Ga0.4As M−1(V)의 온도 의존

- 원문 PDF p14 / printed 13: [페이지 이미지](rendered/review-p14.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: 조건별 표와 Bose factor만으로 실제 재료의 온도 법칙이 자동 생성되지 않는다. 원문 온도 범위만 넣어 curve family를 예측할 수 없다.
- 필요한 입력/기능: material-specific α/β/dead-space or scattering versus T; actual fields and widths; measured temperature values for each curve
- 현재 출력: supplied T-dependent tables/rates; sweep

## ganI — 14 Figures

### Fig.1: wurtzite GaN electronic band structure

- 원문 PDF p3 / printed 063718-2: [페이지 이미지](rendered/ganI-p03.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다.
- 필요한 입력/기능: NL-EPM Hamiltonian/form factors and full k-space eigenproblem
- 현재 출력: 없음

### Fig.2: wurtzite GaN phonon dispersion

- 원문 PDF p4 / printed 063718-3: [페이지 이미지](rendered/ganI-p04.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다.
- 필요한 입력/기능: DFPT dynamical matrices/phonon eigenvectors and dispersion
- 현재 출력: 없음

### Fig.3: intervalley deformation potential 대 angle

- 원문 PDF p4 / printed 063718-3: [페이지 이미지](rendered/ganI-p04.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다.
- 필요한 입력/기능: band wavefunctions, phonon displacements, anisotropic DP matrix elements
- 현재 출력: 없음

### Fig.4: electron phonon DP/LO-POP rate 대 에너지

- 원문 PDF p5 / printed 063718-4: [페이지 이미지](rendered/ganI-p05.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다.
- 필요한 입력/기능: full-band DP/POP matrix integration; same GaN phonon/DOS/wavefunction data
- 현재 출력: supplied effective rate table only

### Fig.5: hole phonon DP/LO-POP rate 대 에너지

- 원문 PDF p5 / printed 063718-4: [페이지 이미지](rendered/ganI-p05.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다.
- 필요한 입력/기능: full-band DP/POP matrix integration; same GaN phonon/DOS/wavefunction data
- 현재 출력: supplied effective rate table only

### Fig.6: k·conduction-band별 전자 impact-ionization rate

- 원문 PDF p7 / printed 063718-6: [페이지 이미지](rendered/ganI-p07.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다. 사용자가 보여준 rate screenshot의 전자 panel에 해당한다. α(E) 계수로 바꾸어 답하지 않는다.
- 필요한 입력/기능: eight conduction bands/wavefunctions; screened Coulomb matrix elements and energy/momentum conserving integration
- 현재 출력: effective νII table input only; no band/k resolved scatter

### Fig.7: k·valence-band별 정공 impact-ionization rate

- 원문 PDF p7 / printed 063718-6: [페이지 이미지](rendered/ganI-p07.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다. rate screenshot의 정공 panel은 Fig6이 아니라 Fig7이다.
- 필요한 입력/기능: six valence bands and full II matrix integration
- 현재 출력: effective νII table input only

### Fig.8: valence bands와 interband tunnelling probability amplitude

- 원문 PDF p8 / printed 063718-7: [페이지 이미지](rendered/ganI-p08.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다. scalar contact image-force 또는 DD drift와는 다른 band-to-band dynamics다.
- 필요한 입력/기능: Krieger–Iafrate multiband quantum evolution; wavefunction coupling along k trajectory
- 현재 출력: 없음

### Fig.9: Γ–M/Γ–A 전자·정공 drift velocity 대 전계

- 원문 PDF p9 / printed 063718-8: [페이지 이미지](rendered/ganI-p09.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다. 처방된 μ(E)로 선을 그리는 것과 full-band v(E) 예측을 구분한다.
- 필요한 입력/기능: anisotropic full-band transport; impurity/phonon/II/interband scattering; actual directional source rates
- 현재 출력: effective MC drift or supplied μ(E)/v(x) only

### Fig.10: 전자 v(E) 측정과 dislocation-scattering 계산 비교

- 원문 PDF p9 / printed 063718-8: [페이지 이미지](rendered/ganI-p09.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다. low-field velocity screenshot에 해당하며 source defect scattering law를 μ=상수로 대체하지 않는다.
- 필요한 입력/기능: GaN direction-specific full-band rates; dislocation scattering with measured defect density; measurement datasets
- 현재 출력: user tabulated drift closure, not a calculated dislocation model

### Fig.11: Γ–A bulk α·β의 BTBT 포함/미포함 비교

- 원문 PDF p10 / printed 063718-9: [페이지 이미지](rendered/ganI-p10.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: TableII는 BTBT 포함 fit를 평가할 수 있게 하지만 미포함 두 curve의 별도 완전 파라미터와 actual tunnelling solver는 없다. 전체 네 curve 비교가 완료된 것은 아니다.
- 필요한 입력/기능: without-tunnelling source curves or full-band model; raw fitted-vs-FBMC target arrays for numerical comparison
- 현재 출력: Eq13 Γ–A fit evaluation with BTBT provenance

### Fig.12: Γ–A·Γ–M bulk α·β 네 fitting law

- 원문 PDF p10 / printed 063718-9: [페이지 이미지](rendered/ganI-p10.png)
- 대응 상태: **재현가능(명시한 식/곡선 부분만)** (reproducible_component)
- 판단: 4개 published fit law는 carrier/direction별 A,Ecrit,m으로 평가 가능하다. 이는 제외된 full-band/방향별 microscopics의 재계산이나 측정 검증이 아니다.
- 필요한 입력/기능: no missing parameters for Eq13/TableII fit evaluation; source FBMC curve samples still needed for fit-vs-graph error evaluation
- 현재 출력: runCoefficients for Γ–A and Γ–M; same physical domain

### Fig.13: BTBT 유무별 hole energy distribution

- 원문 PDF p11 / printed 063718-10: [페이지 이미지](rendered/ganI-p11.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: GaN full-band·포논·결정 방향별 세부 계산은 사용자 제외 범위다. generic parabolic/rate-table 또는 prescribed velocity는 원 full-band predictor가 아니다. 현재 occupancy는 DOS×f의 AU bulk distribution과 다르며 with/without BTBT 비교가 아니다.
- 필요한 입력/기능: GaN DOS times nonequilibrium distribution; multiband tunnelling; bulk steady-state ensemble
- 현재 출력: finite-device time-weighted energy occupancy only

### Fig.14: 고에너지 주입 quantum yield

- 원문 PDF p11 / printed 063718-10: [페이지 이미지](rendered/ganI-p11.png)
- 대응 상태: **사용자 제외** (excluded_by_user)
- 판단: 사용자가 마지막 두 우선순위에서 Fig14 quantum yield를 명시적으로 제외했다. energy cascade pair count를 이 yield로 재명명하지 않는다.
- 필요한 입력/기능: full energy-relaxation/cascade conditional quantum-yield definition
- 현재 출력: 없음

## ganII — 7 Figures

### Fig.1: APD E(x,V)와 위치별 k-space distribution

- 원문 PDF p3 / printed 063719-2: [페이지 이미지](rendered/ganII-p03.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 전계 panel은 supplied charge/closure로 근사 가능하나 partial dopant Fermi 통계와 k-space cloud가 없다. 후자는 사용자 full-band 제외 범위다.
- 필요한 입력/기능: Poisson–Fermi and partial dopant-ionization parameters; full device fields for each bias; full-band k-space ensemble
- 현재 출력: field/potential profiles only; no k-space cloud

### Fig.2: gain Monte Carlo running convergence 대 시행 수

- 원문 PDF p4 / printed 063719-3: [페이지 이미지](rendered/ganII-p04.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: RPL 시행 수 sweep은 가능하지만 source의 FBMC gain samples와 같지 않다. 동일 mean만 맞춰 convergence trace가 검증됐다고 하지 않는다.
- 필요한 입력/기능: source field/geometry and microscopic model; same bias conditions and primary injection; running-prefix statistic or repeated-count evaluation
- 현재 출력: RPL mean/SEM at explicit trial counts; no original FBMC running trace

### Fig.3: 여러 실제 GaN APD의 measured Me/Mh(V)

- 원문 PDF p5 / printed 063719-4: [페이지 이미지](rendered/ganII-p05.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: experimental compilation이다. TableI의 nominal width 하나만으로 각 source device를 재현할 수 없다.
- 필요한 입력/기능: each real device full ionized doping/field and source injection; measured data arrays; definition of breakdown for each dataset
- 현재 출력: generic Me/Mh sweeps

### Fig.4: measured gain와 full-band model 비교

- 원문 PDF p5 / printed 063719-4: [페이지 이미지](rendered/ganII-p05.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 현재 DD는 비축퇴 single-band이고 recurrence는 hard-reset law다. 이 결과를 source FBMC 계산으로 부를 수 없다.
- 필요한 입력/기능: complete same-device Poisson–Fermi fields; partial ionization/SIMS data; injection energy partition, band model and experimental data
- 현재 출력: conditional reduced-device/recurrence gain only

### Fig.5: reverse bias의 ionized dopant concentration profile

- 원문 PDF p6 / printed 063719-5: [페이지 이미지](rendered/ganII-p06.png)
- 대응 상태: **미구현** (not_implemented)
- 판단: 표준 SRH trap occupation은 acceptor/donor의 Fermi incomplete ionization과 동일하지 않다. fixed dopant array를 출력하는 것은 이 source 계산의 재현이 아니다.
- 필요한 입력/기능: dopant energy/degeneracy and Fermi occupation solver; source DOS,bands,SIMS background and contact electrostatics
- 현재 출력: fixed ionized-charge input; mobile/trap charge output only

### Fig.6: signed electron/hole path: FBMC와 hard-threshold 비교

- 원문 PDF p8 / printed 063719-7: [페이지 이미지](rendered/ganII-p08.png)
- 대응 상태: **근사만** (approximation_only)
- 판단: 4MV/cm hard-threshold dashed curves는 TableII와 Eq1/3/4로 재현 가능하다. solid FBMC의 softened onset은 같은 모델이 아니며 window±0.4μm를 device width로 바꾸지 않는다.
- 필요한 입력/기능: no missing parameters for dashed hard-threshold component; full-band soft PDF for solid curve
- 현재 출력: published enabled law→λ,d→path PDF; signed display transform required

### Fig.7: 원 구조의 FBMC·recurrence Me(V) 일치

- 원문 PDF p9 / printed 063719-8: [페이지 이미지](rendered/ganII-p09.png)
- 대응 상태: **입력부족** (insufficient_inputs)
- 판단: recurrence 방법과 TableII enabled law는 구현돼 있으나 완전한 field/input sets가 없다. 0.1/0.3μm와 uniform4MV/cm를 임의 결합해 Fig7이라고 하면 안 된다.
- 필요한 입력/기능: source Poisson–Fermi E(x,V) for Ref5/6 devices; effective multiplication widths and partial ionization; source initial carrier energy/injection
- 현재 출력: deterministic recurrence and RPL pure electron gain

## 실행 결과에 따른 보충

GaN Part II Fig.6은 표·식으로 평가 가능하지만 실제 점선과는 불일치했습니다. Fig.7은 Fig.1에 공개된 Ref.5 전기장 세 조건을 입력해 조건부 검증했습니다. 전체 두 소자·전압 sweep이나 Poisson–Fermi의 독립 재계산이 아닙니다. 따라서 위 사전 대응 감사의 가능성 분류보다 실제 비교 문서의 판정이 우선합니다.
