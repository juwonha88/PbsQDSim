# 오류 수정 복사본
원본 Nano 디렉터리는 수정하지 않았다. 이 복사본은 기존 Python CLI/UI, 두 피팅 모드, 전처리·그래프 출력 구조를 보존한다.

- McIntyre 증배식 및 alpha=beta 극한 수정. 유한 정상상태가 없는 breakdown 영역은 NaN.
- 순수 주입 Mn/Mp 해석 역산과 잔차 기준 success 처리.
- 원래 L1 목적함수 유지, 양수 로그 파라미터 좌표 최적화와 해석 역산 초기값 사용.
- CSV에 k=beta/alpha 추가.
- CSV는 V,Mn,Mp[,E]이며 EQE 저전압 대비 비율을 순수 주입 Mn/Mp로 바꾸지 않는다.
- 기존 data 폴더는 호환성 예제이며 새로운 실험 자료로 검증된 데이터가 아니다.
- success는 수치 최적화 종료 판정이다. 작은 잔차도 메커니즘의 독립적 증명이 아니다.
- 고객 PC에서는 Python 설치 없이 별도 QD-Device-Simulator.html을 사용할 수 있다.
