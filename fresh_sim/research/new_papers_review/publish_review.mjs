import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {compute} from '../../service.mjs';
import {chart} from '../graph_validation/svg.mjs';
const here=new URL('./',import.meta.url),out=new URL('../graph_validation/new-papers/',import.meta.url);
const c=JSON.parse(await readFile(new URL('cases.json',here))),v=JSON.parse(await readFile(new URL('comparison.json',here)));
await mkdir(out,{recursive:true});
const presets=[];
function add(id,title,image,note,p,min,max){presets.push({id,title,available:true,sourceImage:'new-papers/'+image,note,input:{model:'paper_figure',kind:'coefficients',fieldMin:min,fieldMax:max,points:401,inverseFieldScale:1e8,coefficientScale:.01,branches:[{name:'electron alpha',parameters:p.electron},{name:'hole beta',parameters:p.hole}],plot:{title,xLabel:'Inverse field [1e-6 cm/V]',yLabel:'Ionization coefficient [1/cm]',xMin:1e8/max,xMax:1e8/min,yMin:10,yMax:1e5,logY:true}}});}
for(const [sample,p] of Object.entries(c.mqw))add('mqw_fig6_'+sample,'GaAs/GaAsBi · Fig.6(a,b) · '+sample,'mqw_coefficients-source.png','Table 2의 유효 이온화 계수 피팅만 재현합니다. 전자 α와 정공 β를 한 그래프에 표시합니다. 벌크 비교 자료 및 MQW 미시적 메커니즘 예측은 포함하지 않습니다.',p,2e7,4e7);
add('al075_fig3_low','Al0.75Ga0.25As0.56Sb0.44 · Fig.3(a) · E<500 kV/cm','low_coefficients-source.png','저전계 구간 피팅만 사용합니다. 원문 B의 수치 단위는 V/cm로 해석해야 Fig.3(a)와 일치합니다. 흡수 계수가 아닌 충돌 이온화 계수입니다.',c.lowNoise.low,2.5e7,4.99e7);
add('al075_fig3_high','Al0.75Ga0.25As0.56Sb0.44 · Fig.3(a) · 500<E<650 kV/cm','low_coefficients-source.png','고전계 구간 피팅만 사용합니다. 500 kV/cm 경계의 연속성을 임의로 강제하지 않습니다. 다른 조성의 비교 곡선은 제외합니다.',c.lowNoise.high,5.01e7,6.49e7);
await writeFile(new URL('../new-paper-presets.json',out),JSON.stringify(presets,null,2));
let doc='# 새 논문 재현 가능성 평가\n\n2026-11-04. 새 물리 기능을 추가하지 않고 기존 계산기로 확인했다. 원본 PDF 4개, 본문 Figure 17개와 보충 Figure 9개를 검토했다. **재현 확인 및 메뉴 등록: 계수 곡선 7개 프리셋(12개 전자·정공 원문 곡선). 측정 증배·잡음 전체 재현은 확인되지 않았다.**\n\n';
doc+='## 판정 방법과 실행\n\nα(E)=A exp[−(B/E)^m]의 원문 A, B, m을 그대로 사용했다. 지수를 1로 고정하거나 물리 상수를 역으로 맞추지 않았다. cm⁻¹와 V/cm를 SI로 변환할 때 각각 100을 곱했다. 원문 계수의 m은 유효질량이 아니다. 기존 core 17개 파일의 SHA-256이 검토 시작 시점과 동일함을 확인했다.\n\n`start.cmd` → 1번 전계에서 시작하는 증배 계산 → 논문 Figure 목록 → 아래 항목 선택 → 계산 실행. 입력만 자동완성되며 기존 실행 버튼이 실제 계산한다. α와 β를 한 그래프에서 보여주므로 원문의 두 패널 배치와는 다르다.\n\n다시 검증: fresh_sim 폴더에서 `node research/new_papers_review/run_validation.mjs`, 이어서 `node research/new_papers_review/publish_review.mjs`. 원문 이미지 추출을 다시 하려면 `.venv/Scripts/python.exe research/new_papers_review/extract.py` 및 `prepare_cases.py`를 실행한다. 수치 기록은 [comparison.json](comparison.json), 원문 값·코어 해시는 [cases.json](cases.json), 픽셀 추출은 [prepare_cases.py](prepare_cases.py)에 있다.\n\n## 검증된 곡선: 왼쪽 계산, 오른쪽 원문\n\n원본 숫자 데이터가 아닌 PDF의 래스터 곡선을 독립적으로 추출했다. 판정 허용폭은 선 두께 절반+축/중심 판독 3픽셀이다. 실험 오차나 정확한 수치 동등성의 증명은 아니다. 겹친 선, 범례, 주석과 축 밖 지점은 추출에서 제외했다. 원문 표의 반올림과 영상 해상도를 포함하는 그래프 수준 검증이다.\n\n';
for(const p of presets){const r=compute(p.input);await writeFile(new URL(p.id+'.svg',out),chart({...p.input.plot,series:r.series}));doc+=`### ${p.title}\n\n${p.note}\n\n| 기존 시뮬레이션 계산 | 원문 |\n|---|---|\n| ![계산](../graph_validation/new-papers/${p.id}.svg) | ![원문](../graph_validation/${p.sourceImage}) |\n\n`;}
doc+='### 독립 추출 지점별 결과\n\n| 곡선 | 통과/추출 지점 | 최대 상대 차이 | 판정 |\n|---|---:|---:|---|\n';
for(const r of v.comparisons.filter(r=>r.paper!=='high_gain'))doc+=`| ${r.id} | ${r.metrics.passCount}/${r.metrics.count} | ${(r.metrics.maxRelativeError*100).toFixed(2)}% | ${r.status} |\n`;
doc+='\n## 전체 Figure 목록과 미재현 사유\n\n아래 미재현은 원문 데이터가 틀렸다는 뜻이 아니라 현재 입력 근거·모델·검증의 한계다. 수치가 계산된다는 사실만으로 원문 재현으로 등록하지 않았다.\n\n| 논문 / Figure | 확인 대상 및 현재 판정 | 구현 가능성 / 필요한 근거 |\n|---|---|---|\n';
const inventory=[
['High gain 1','구조·소자 이미지·전계·밴드 프로파일: 미재현','실제 층별 도핑·경계·밴드 오프셋이 필요. 소자 현미경 이미지는 수치 모델의 출력이 아님.'],
['High gain 2','C–V·QE·흡수·증배·잡음: 측정 곡선 미재현','Al0.85 조성의 계수와 실제 E(x,V), 접합 경계 및 원문의 별도 Supplement 1 필요. Al0.75 계수로 대체 불가.'],
['High gain 3','C–V·QE·증배·잡음: 미재현','실측 도핑/전계, 흡수·반사·수집·전류 정규화 필요. M=3.6@54V를 재입력해 정규화한 결과는 독립 예측이 아님.'],
['High gain 4','주파수·시간·온도 의존 응답: 미재현','기생 R/C 및 회로 경계, 온도별 이온화 계수 필요. 목표 대역폭에서 R을 역산하면 검증이 아님.'],
['High gain 5','밴드 구조·재료별 잡음 비교: 미재현','14-band k·p 등 새 물리 모델 필요. 재료별 문헌 입력도 필요.'],
['Very low noise 1','구조·dark I–V·C–V: 미재현','공칭 폭·도핑은 있지만 실제 접합 경계와 누설·재결합 모델/수명이 부족.'],
['Very low noise 2','광전류·Me/Mh(V): 미재현','455nm 흡수 계수와 확산 길이는 제공됨. TCAD의 전계/경계·정규화까지 확정해야 검증 가능.'],
['Very low noise 3(a)','Al0.75의 α,β 피팅: 재현·2개 구간 메뉴 등록','다른 조성 비교 곡선은 미등록. 500 kV/cm 경계는 원문이 엄밀히 정의하지 않음.'],
['Very low noise 3(b)','순수 주입 Me/Mh−1(V)의 RPL 피팅: 미재현','실제 전계·접합 조건 및 경로 분포를 맞추고 독립 대조해야 함. 계수 곡선의 재현만으로 증배 재현을 보장하지 않음.'],
['Very low noise 4','측정 저잡음·정공 잡음: 미재현','저잡음은 국소 모델로 불가능. 원문도 local/hard-RPL로 설명되지 않음을 명시. 새로운 경로 분포 및 실측 분포 파라미터가 필요.'],
['MQW 1','구조·TEM: 미재현','원자/재료 구조 영상 예측 모델 없음.'],
['MQW 2','dark current 및 C–V: 미재현','누설·재결합 및 실제 도핑·접합 경계 데이터 필요.'],
['MQW 3','흡수·EL·광응답 스펙트럼: 미재현','파장별 재료 함수/발광 모델 필요. 단일 흡수 입력을 전 스펙트럼으로 간주할 수 없음.'],
['MQW 4','QW40 Me/Mmix(V): 미재현','실제 E(V), 혼합 주입 생성 분포와 정규화가 필요. V/W만으로 접합 전계를 단정하지 않음.'],
['MQW 5','Me−1/Mmix−1(E): 미재현 확정 아님','표 계수·폭은 있음. 균일장/RPL 정의 및 혼합 주입 조건을 맞추어 독립 검증 필요. 계산 시도만으로 등록하지 않음.'],
['MQW 6(a,b)','5종 MQW 유효 α,β 피팅: 재현·5개 메뉴 등록','bulk GaAsBi 비교 곡선은 외부 인용의 입력이 없어 제외. 계수 피팅 재현이 MQW 미시 이론 검증은 아님.'],
['MQW 6(c)','k(E): 표 계수로 계산 가능, 독립 그래프 검증 미완료','기존 coefficients 모델에서 가능. bulk GaAs 참조 입력은 별도 필요.'],
['MQW 7','전자·혼합 주입 F(M): RPL 계산 수행, 원문 정량 동등성 미확인','bulk→enabled 변환과 직접 hazard 해석을 구분. 어느 쪽도 그림에 맞추어 선택하지 않음. 미검증이므로 메뉴 미등록.'],
['MQW 8','밴드 에너지/오프셋·미시 경로: 미재현','Bi 의존 밴드 구조와 양자우물 수송 모델 필요. 유효 αβ 입력으로 기작 자체를 예측할 수 없음.'],
['MQW SI S1.1','TEM: 미재현','영상 예측 모델 없음.'],
['MQW SI S2.1','XRD/PL: 미재현','결정 회절/발광 모델과 재료 데이터 필요.'],
['MQW SI S3.1','전류 밀도: 미재현','누설·재결합 및 실제 접합 자료 필요.'],
['MQW SI S4.1','4개 광응답 스펙트럼: 미재현','파장별 생성·수집·전계 조건 필요.'],
['MQW SI S4.2','흡수 스펙트럼: 미재현','광학 재료 함수 필요. PDF에 편집 코멘트가 남아 바이어스 조건도 확정 필요.'],
['MQW SI S5.1–S5.4 (4 Figures)','QW05/20/54/63 gain: 미재현','본문과 같은 E(V)/혼합 주입 문제. S5.1은 플롯 QW05와 캡션 QW40 불일치. S5.4(b)는 532nm 범례와 980nm 서술 불일치. 저자/원데이터 확인 필요.']
];
for(const row of inventory)doc+='| '+row.join(' | ')+' |\n';
doc+='\n## 실패·불확실성을 숨기지 않은 추가 계산\n\nLow-noise Fig.4(a)의 M=20에서 국소 모델은 모든 k≥0에 대해 F≥2−1/M=1.95이다. 원문의 F≤1.3을 어떤 양의 k를 고르더라도 재현할 수 없다. 이 부분은 단순 누락 파라미터 문제가 아니다. 반면 hard-RPL 실패가 모든 비국소 모델의 불가능성을 의미하지는 않는다. Weibull–Fréchet 등 다른 분포는 후속 연구 후보지만 이번에는 구현하지 않았다.\n\nMQW QW40은 원문의 폭 605nm, 전자 문턱 2.5eV, 정공 문턱 3eV와 표 계수로 기존 shifted-exponential 경로 계산을 수행했다(전계별 8개 seed×1000 trials). bulk→enabled 해석에서 E=3.75×10⁷ V/m일 때 M≈4.35, F≈2.25, E=3.95×10⁷일 때 M≈11.55, F≈4.72였다. 직접 hazard 해석은 같은 전계에서 각각 M≈3.42/F≈2.07, M≈6.13/F≈3.07이었다. 해석 차이가 크고 원문 noise 선의 독립 추출 검증이 완료되지 않아 재현 성공으로 보지 않았다. 상세 seed 결과와 검열 여부는 comparison.json에 기록했다.\n\nHigh-gain Fig.2(e)의 McIntyre 참조선도 추출을 시도했으나 회색 선·표식 중첩으로 일부 지점 판독이 허용폭을 벗어났다. 비교 결과를 comparison.json에 그대로 남겼으며, 참조식이 같다는 이유로 측정 데이터 재현으로 바꾸어 부르거나 메뉴에 성공 항목으로 넣지 않았다.\n\n## 후속 우선순위 평가\n\n1. **새 모델 없이 가능성이 높은 작업:** MQW Fig.6(c) 의 k(E) 독립 그래프 검증. 기존 계수 출력만 사용하므로 계산 구현 위험이 낮다. Fig.5 gain(E)는 균일장/주입 조건 확인이 먼저다.\n2. **자료가 있어야 진행 가능한 작업:** voltage-gain/C–V/photocurrent는 실제 전계·접합·광생성·정규화와 해당 논문의 보충자료를 확보한 후 기존 electrostatics/nonlocal과 대조한다. 필요한 물리값을 1이나 임의값으로 메우지 않는다.\n3. **모델 확장이 필요한 작업:** 초저잡음 분포, 온도별 이온화, 발광·XRD·밴드 구조. 원문 식과 물리 입력, 별도 독립 데이터 검증 계획이 있어야 한다. 현재 기능 범위에서 재현 가능하다고 약속할 수 없다.\n\n## 소프트웨어 동작 확인\n\n기존 회귀 테스트 164/164, 이번에 추가한 원문 계수·구간·독립 이미지 판정·코어 해시 테스트 2/2가 통과했다. 실제 웹 모듈을 사용하는 DOM 자동화로 원래 입력창 자동완성 및 원래 계산 버튼 실행을 확인했고, HTTP 서버에서 전체 15개 실행 가능 프리셋의 계산과 원문 이미지 응답을 확인했다. 실제 브라우저를 클릭한 시각 검증은 수행하지 않았다. 계산 SVG는 렌더링해 확인했다.\n\n원본 파일명·페이지 수·SHA-256은 [sources.json](sources.json)에 있다. MQW의 Supply 파일은 MQW 보충자료이며 High-gain 논문이 요구하는 Supplement 1을 대신하지 않는다. 이번에는 ZIP을 생성하지 않았다.\n';
await writeFile(new URL('새논문_재현가능성_평가.md',here),doc);
console.log(JSON.stringify({presets:presets.length,report:'research/new_papers_review/새논문_재현가능성_평가.md'}));



