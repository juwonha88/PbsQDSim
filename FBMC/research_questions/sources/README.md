# FBMC 근거 자료 보관

추가 확보한 S22 Dolgos 학위논문과 S23 Meier 학위논문도 이 폴더에 보관했다. S22 Table B.1, Table7.1, Appendix C에서 저에너지·산란·valley 자료를 확인했다. 이 자료를 현재 물성에 조용히 섞지 않았다. [모델 대응 감사](../../../fbmc_recurrence/research/MODEL_AUDIT.md), [실제 완성 판정](../../../fbmc_recurrence/research/COMPLETION_RESULTS.md)을 먼저 읽는다. S24 Chelikowsky–Cohen 1976은 DOI 서지를 확인했지만 공개 fulltext 요청이 HTTP401로 실패해 로컬 PDF를 확보하지 못했다.

새로 논의한 Dolgos 2012 논문은 **S18_Dolgos_2012_random_k.pdf**에 넣었다. 감사 폴더의 기존 사본은 보존했다. 밴드 생성에 사용한 Cohen–Bergstresser 1966 원문은 **S19_Cohen_Bergstresser_1966.pdf**다. 제목·주소·DOI·SHA-256은 한 단계 위 `sources_manifest.json`에 기록했다. S15처럼 원문 접근이 되지 않은 항목은 PDF가 확보됐다고 표시하지 않는다.

| 자료 | 이번 구현에서 사용한 부분 | 판단의 한계 |
|---|---|---|
| S18 Dolgos 2012, DOI 10.1063/1.3699313 | GaAs 구간별 II rate, random-k 자손 DOS 구조 | 기존 원문 full-band Hamiltonian과 동일한 보정이 아님 |
| S19 Cohen–Bergstresser 1966, DOI 10.1103/PhysRev.141.789 | Table II GaAs local pseudopotential form factors | SOC·비국소 보정 미포함 |
| 사용자 제공 Dolgos 2011 SPAD PDF, S14 | Table II 음향 변형 퍼텐셜 및 비극성 포논 파라미터 | 그 논문의 전체 산란 구현·보정을 재현했다고 주장하지 않음 |
| S20 Ioffe NSM GaAs | 격자상수·밀도·유전율·포논 에너지 | 300 K 상수, 원문 PDF 보정과 조합한 연구 가정 |
| S21 Ioffe NSM AlGaAs x=0 | [100] longitudinal 음속 | 방향 평균을 원문과 동일하게 맞췄다는 의미가 아님 |

S20·S21은 링크와 채택 수치를 manifest에 기록했다. S20 HTML 다운로드는 TLS 오류가 나서 보관하지 못했다. 원문 파일 소유·배포 조건은 각 출처에 따른다. 다른 프로젝트의 엔진 코드는 복사하지 않았다.

이번 실행 경로와 한계는 [`../../../fbmc_recurrence/FULLBAND_GUIDE.md`](../../../fbmc_recurrence/FULLBAND_GUIDE.md)를 읽는다. 수치 검산을 논문 Figure 재현 또는 PbS 물성 검증으로 해석하지 않는다.
