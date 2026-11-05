# 논문만으로 준비할 수 있는 공개 예제

상세 수치·변환·원본 해시·payload는 `paper_example_manifest.json`에 기록했다. 과학 입력은 `로직참고용` PDF 5개만 허용한다. 검증용 PbS 논문·과거 피팅·synthetic test 값은 공개 예제에 쓰지 않는다.

## 사용 가능한 기본 예제

1. **GaN Part I Γ–A bulk 계수식**: PDF p10 Eq13/Fig11·12와 p11 TableII. 온도 300 K. 지수는 전자 1.07, 정공 1.41. A와 특성 전계는 SI로 각각 ×100 변환한다. 그림의 역전계 축은 2.5–5.5×10⁻⁷ cm/V이므로 E 범위는 **1.818181818×10⁸–4×10⁸ V/m**이다. **width 없는 coefficients-only 계산**으로 제공한다. M/F/시간응답을 얻기 위해 임의 W를 추가하지 않는다.
2. **GaN Part II Fig6 hard-threshold 경로**: PDF p8 TableII/Fig6, Eq3·4; p7 Eq1. Γ–A, 균일 **4 MV/cm**. 문턱은 전자·정공 각각 3.5 eV. 원문 표로부터 enabled λe=6.697527573519899×10⁶ m⁻¹, λh=8.940079280717585×10⁶ m⁻¹; dead space는 둘 다 8.75 nm다. 그림의 **±0.4 μm는 경로 표시 범위**이며 W가 아니다. width와 MC gain 없이 h/CDF/평균 경로를 계산한다. 원 그림의 signed electron/hole branch를 같은 양의 distance 축에 표시하면 그 좌표 변환을 명시한다.

Part I Γ–M은 같은 source table에서 A/Ecrit/m이 모두 제공되는 **추가 계수 데이터 variant**다. 전자 m=1.00, 정공 m=1.615. Γ–A/Γ–M를 섞지 않는다. 이는 full-band 결정 방향 계산을 새로 하는 기능이 아니라 이미 공개된 계수 fitting law의 평가다.

## 같이 써서는 안 되는 값

Part II TableI(PDF p4)의 0.1/0.3 μm는 각기 다른 실제 장치의 **nominal multiplication thickness**다. 같은 논문은 Poisson–Fermi·partial ionization·다른 층 구조로 실제 비균일 전계와 effective multiplication width가 정해진다고 설명한다. 이를 Fig6의 uniform 4 MV/cm와 결합해 원 논문 소자의 finite M(V) 예제로 제시할 수 없다. 기존 500 nm도 확인된 source 조건이 아니므로 쓰지 않는다.

TableII의 bulk(Part I)와 enabled(Part II)는 서로 다른 정의다. Part I 법칙의 provenance에 원래 FBMC의 band-to-band tunnelling이 포함돼 있어도, 현재 fit 평가가 tunnelling이나 full-band 계산을 구현한 것은 아니다.

## 예제 미제공으로 표시할 모델

현재 확인한 source-only 자료만으로 정확한 전체 payload가 준비되지 않은 DD·energy·optics·contact·조건별 tensor·circuit·시간회로 모델에는 **예제 미제공 / 필수 사용자 물성 필요**를 표시한다. 임의 DOS·유전율·속도·R/C·광세기·장벽·rate table로 빈 칸을 메우지 않는다. 기능 자체와 예제의 준비 여부를 구분한다.

InAs 논문 Eq2는 전자 계수와 6–50 kV/cm 범위를 텍스트에서 확인했다. 이 후보는 원문 시각 대조 및 explicit β=0 branch API 확인 후 공개할 수 있다. 알려지지 않은 정공 계수의 exponent를 1로 넣어 모양만 맞추지 않는다.

## 계산 설정의 분리

points=201/401 같은 표시 해상도, seed/trial/grid tolerance 같은 알고리즘 설정은 물성·실험 조건과 분리한다. 공개 기본 두 예제에는 gain MC를 붙이지 않으므로 source에 없는 finite-device width·속도·boundary 조건이 필요하지 않다.

`paper_example_manifest.json`의 available payload에는 width가 없으며, 물리 core는 이번 감사에서 수정하지 않았다. ZIP도 만들거나 갱신하지 않았다.
