# 계산과 데이터의 범위

## 현재 계산

- `avalanche.py`: 균일 전계, 국소 이온화, 순수 전자/정공 주입의 McIntyre 증배 및 해석적 역산. SI 단위.
- `frontend/src/lib/physics.ts`: 브라우저용 같은 증배식, Chynoweth, 단일 수명 광전도 점검, 3-site 전자 투과율, EQE 비율.
- 두 모델의 40배 일치는 가정에 따른 정규화 예시. 실제 데이터를 피팅하거나 기원을 판별한 결과가 아님.
- Poisson–drift–diffusion/TMM/에너지 수송/실제 원자구조 DFT는 미구현. 완성된 기원 입증으로 해석하지 않음.

## 단위와 극한

내부 W는 m, E는 V/m, α·β는 m⁻¹. 화면의 cm⁻¹는 m⁻¹/100, kV/cm는 V/m/100000.

전자 주입 at x=0, 전자 수집 at x=W. D=1−α∫₀ᵂexp[−(α−β)x]dx.
Mₑ=1/D, Mₕ=exp[−(α−β)W]/D. D≤0이면 유한 정상상태 없음.
β=0에서 Mₑ=exp(αW), α=β에서 M=1/(1−αW).
역산은 k=(Mₕ−1)/(Mₑ−1) 및 α=ln(Mₑ/Mₕ)/[(1−k)W].
이 식들은 실제 hybrid의 분포 광생성/혼합 주입을 자동으로 설명하지 않음.

## 이미지 추출

`digitize_spectra.py`: 자료.png의 상단 FPA-S 시료3만 추출. 빨강 −10V, 주황 −15V, 노랑 −20V. 범례 영역은 제외. 3픽셀 위치 변화 약 ±2.23 %p.

`digitize_comparison.py`:
- FPA-S.png: 256×171 저해상도 그래프. 세 파랑 곡선의 EQE 순서로 −20/−15/−10V 구별. 곡선이 합쳐지는 곳은 결측 처리. 2픽셀 위치 변화 약 ±10.71 %p.
- PbS QD data(1 year).pdf **PDF 파일의 53번째 쪽**, 좌하단 UV(X). 같은 시료 5-1의 회색 −10V, 빨강 −20V만 추출. 다른 시료/UV는 섞지 않음. 렌더링 1.5배, 3픽셀 위치 변화 약 ±2.05 %p.
- PDF 53쪽을 `tmp/client_slides/ola_page53.png`로 1.5배 렌더링한 뒤 재현 가능.
- 색상 추출값은 원측정값이 아니며, 촬영/축/추출 오차가 있음. 반올림된 소수는 측정 정밀도를 뜻하지 않음.
- 작은 분모 마스킹; 비율은 동일 파장·같은 그림의 두 전압끼리 계산.
- 자료별 두께·광세기·조성 순서·UV·시료 ID 일치가 미확인. 두 자료 차이를 FPA-S의 인과 효과로 단정하지 않음.
- 이미지의 약 6배와 의뢰인 보고 40배는 혼합하지 않음. 현재 이미지에서 40배를 재현하도록 수정하지 않음.
- ‘민감도 범위’는 각 EQE에 ±픽셀오차를 적용한 비율들의 구간 중앙값; 통계적 신뢰구간이 아님.

## 양자 모형

3-site tight binding (QD–bridge–QD) + left QD에 연결된 side trap.
ΓL=ΓR=0.08 eV, trap=-0.10 eV, trap η=0.01 eV. Bridge는 실수 onsite; trap의 broadening은 추가 손실 저장소.
retarded G를 계산하고 T=ΓLΓR|G13|². 수치는 가상의 예시이며 FPA-S 분자에서 추출하지 않음.
입사 전자 에너지와 광자 에너지를 동일시하지 않음. exciton 생성·포획률·충격이온화·전극 광주입은 계산하지 않음.

## 원본 계산

기존 코드와 출력은 보존. `audit_legacy.py`가 읽기 전용으로 기본 극한 실패를 기록.
새 발표 앱은 검증한 대체 모듈을 사용. 기존 k=0.3과 계수를 물성으로 채택하지 않음.

## 검사

```powershell
uv run --directory backend pytest ../analysis/tests -q
uv run --directory backend python ../analysis/audit_legacy.py
node --test scripts/physics.test.mjs
npm.cmd run build --prefix frontend
npm.cmd run lint --prefix frontend
node scripts/check-offline.mjs
```

브라우저 검사는 Edge에서 offline file:// 실행, 탭, 매개변수 변화, CSV 입출력·검증, 전체화면, SVG/요약 저장, 모바일 가로 넘침, 외부 요청·JS 오류를 확인.
