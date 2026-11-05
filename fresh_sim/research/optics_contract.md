# 광 생성과 일차 전류 계약

2026-11-03. 신규 구현. 과학 자료는 지정된 검증 PDF와 신규 추출물만 참고하며, 기존 프로그램·FPA 엑셀·이전 구현을 사용하지 않는다.

## 원문에서 확인한 범위

- 메인 논문 `어발란치 (2).pdf` PDF p10 Characterization: 940 nm laser, irradiance 24 μW/cm², illumination area 0.15 cm²를 각각 명시한다. 총광파워와 단위면적 irradiance를 구분해야 한다.
- 보충 PDF p44 / Supplementary Fig19: 측정 absorption과 전압별 EQE를 별도로 제시하고, 전기장이 carrier extraction을 개선한다는 해석을 한다. 따라서 absorption을 곧 collection efficiency나 avalanche M으로 대체하지 않는다.
- 보충 PDF p9 / Supplementary Note1: optical absorption properties를 실험에서 추출했다는 설명과 ATLAS 모델을 제시한다. 전체 광학 상수·층간 반사·광생성 덱이 공개된 것으로 간주하지 않는다.
- 아래 Beer–Lambert 모델과 보존형 격자 매핑은 **명시적인 표준 수학 closure**다. 저자의 ATLAS 광학 설정 또는 논문 absorption curve를 그대로 재현하는 구현이라고 주장하지 않는다.

## 입력 API

```text
runOptics({
  model:'optics', closure:'incoherent_beer_lambert',
  areaM2: 양의 면적,
  spectrumMode:'discrete_lines',
  spectrum:[{wavelengthNm, powerDensityWm2}],
  layers:[{name,thicknessM,opticalTable:[{wavelengthNm,alphaPerM,freeYield}]}],
  boundaryTable:[{wavelengthNm,frontReflectance,internalFrontReflectance,backReflectance}],
  xNodesM:[0,...,전체층두께],
  collection:{mode:'not_specified'}
    또는 {mode:'specified',efficiency:0..1}
    또는 {mode:'cell_efficiencies',values:[각 cell의 0..1],origin:'user'|'solver'},
  measurements?:[{voltageV,darkCurrentA,lightCurrentA,primaryCurrentA?}],
  photocurrentConvention?:'signed'|'magnitude',
  measurementPrimarySource?:'row'|'optical_model'
  measurementCurrentMode?:'current'|'current_density'
})
```

- spectrum의 각 powerDensityWm2는 해당 line에 적분된 irradiance W/m²다. W/m²/nm를 그대로 넣지 않는다. line별 광자수를 계산한 뒤 합한다. 파장 적분의 bin 폭을 추정하지 않는다.
- optical/boundary table은 파장 선형 보간만 사용한다. 1점 table은 그 파장에서만 허용한다. 범위 밖 외삽은 금지한다.
- α≥0, freeYield는 흡수된 photon 하나가 free pair 하나로 분리될 확률 0..1이다. exciton dissociation·collection·II는 서로 구분하며 yield=1을 자동으로 넣지 않는다.
- 앞면 외부 입사 반사율과 소자 내부에서 돌아오는 빛의 앞면 반사율은 별도 입력이다. 뒤 반사율도 필수다. 원하지 않는 반사는 사용자가 0으로 명시한다.
- collection 미지정 시 primaryCurrentA는 null이다. q × 생성 pair rate는 별도의 generationChargeEquivalentA이며 수집 전류라고 부르지 않는다. solver-origin cell efficiency는 전달받은 결과일 뿐 이 모듈에서 수송을 풀지 않는다.

## 광학 closure와 보존

λ별 photon energy Eγ=hc/λ, incident photon flux Φinc=Pdensity/Eγ.
τ(x)=∫₀ˣ α(s)ds, T=exp(−τ(W)), Rf=외부 앞면 반사, Ri=내부 앞면 반사, Rb=뒤 반사.

```text
F0 = Φinc(1−Rf)/(1−Ri Rb T²)
Φforward(x) = F0 exp(−τ(x))
Φbackward(x) = Rb F0 exp(−2τ(W)+τ(x))
Gfree(x) = yield(x) α(x) [Φforward(x)+Φbackward(x)]
Φreflected = Rf Φinc
ΦfrontEscape = (1−Ri) Rb F0 T²
ΦbackEscape = (1−Rb) F0 T
Φinc = Φreflected + ΦfrontEscape + ΦbackEscape + ∫α(Φforward+Φbackward)dx
```

이는 incoherent intensity의 왕복 기하급수다. 위상 간섭·편광·층 내부 Fresnel 경계 반사·TMM·산란광을 포함하지 않는다. 제공한 세 경계 반사율은 유효 boundary coefficients다. τ=0이고 Ri Rb=1인 완전 폐쇄 cavity는 유한 정상 F0가 정의되지 않으므로 오류로 반환한다. 0/0을 0으로 바꾸지 않는다.

각 cell과 layer 경계의 교차 구간에 지수함수를 정확 적분한다. node 값은 인접 midpoint로 정의한 dual control volume 안의 생성 pair를 정확 적분하고 그 부피로 나눈 평균이다. node dual volume·cell volume 적분은 모두 원래 생성량과 일치한다. nodal 값은 점에서의 정확 G(x)와 다른 control-volume 평균이다.

## 일차 전류와 관측 정규화

```text
generationChargeEquivalentA = q area ∫Gfree dx
primaryCurrentA = q area Σcell ηcollection,cell ∫cell Gfree dx
signed photocurrent = Ilight−Idark
Mexp,signed = (Ilight−Idark)/Iprimary
Mexp,magnitude = |Ilight−Idark|/|Iprimary|
```

photocurrentConvention이 없으면 Mexp는 null이다. 측정 primaryCurrentA가 없거나 0이면 1로 대체하지 않는다. optical_model source를 명시한 경우에만 계산한 일차 수집 전류를 분모로 쓴다. 광·암전류의 결측과 매우 작은 분모의 민감도는 사용자에게 드러낸다. 부호와 음수 정규화도 숨기지 않는다. 이 정규화가 II 기원 또는 absolute avalanche gain의 독립 입증은 아니다.

current mode는 필드 이름 그대로 A를 받는다. `measurementCurrentMode:'current_density'`를 명시하면 각 측정 row는 darkCurrentDensityAm2, lightCurrentDensityAm2, primaryCurrentDensityAm2를 A/m²로 받고, 입력 areaM2를 곱하여 I=JA로 변환한다. mA/cm² 등을 이름만 보고 추측하지 않는다. `normalizationSensitivityMagnitudePerA=|1/Iprimary|`를 함께 반환해 작은 분모 민감도를 수치로 드러내며 임의의 noise floor를 만들지 않는다.

## 출력·한도

`spectrum`, `layers`, `cells`, `nodes`, `profile`(pointwise), `measurements`, `probe`, `diagnostics`, `trace`, `assumptions`, 원래 `input`을 반환한다. 소자 연동용 배열은 `generationFree_m3_s_cell`, `generationFree_m3_s_node`, `dualWidthsM`, `xNodesM`다. diagnostics는 line별 photon/energy balance, cell/node pair 보존 잔차를 포함한다.

한도: spectral lines≤300, layers≤50, x nodes≤2001, table rows≤2000, measurements≤2001, 2×lines×layers×nodes≤2,000,000. 한도 초과는 오류다. 불확실한 material spectrum·반사율·yield·collection은 자동 보정하지 않는다.
