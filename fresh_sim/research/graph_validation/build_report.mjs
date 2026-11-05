import {readFile,writeFile,access,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const here=new URL('./',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,here),'utf8'));
const gan=await read('gan_partI/comparison.json'),review=await read('review/comparison.json'),inas=await read('inas/comparison.json'),path=await read('gan_partII/comparison.json'),gain=await read('gan_partII/gain_source_field_comparison.json'),inventory=await read('figure_inventory.json');
const percent=n=>(n*100).toFixed(3)+'%',number=n=>Number(n).toPrecision(7),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const coreHash=createHash('sha256');for(const file of (await readdir(new URL('../../core/',here))).filter(n=>n.endsWith('.mjs')).sort()){coreHash.update(file);coreHash.update(await readFile(new URL('../../core/'+file,here)));}
const provenance={generatedUtc:new Date().toISOString(),node:process.version,implementationSHA256:coreHash.digest('hex'),fittingPerformed:false,sourcePaperCount:inventory.papers.length,sourceFigureCount:inventory.figures.length,overall:'partial_graph_validation; full_simulator_equivalence_not_established'};
let md='',html='';const images=[];
function heading(s,level=2){md+='\n'+'#'.repeat(level)+' '+s+'\n\n';html+=`<h${level}>${esc(s)}</h${level}>`;}
function paragraph(s){md+=s+'\n\n';html+=`<p>${esc(s)}</p>`;}
function table(head,rows){md+='| '+head.join(' | ')+' |\n|'+head.map(()=>'---').join('|')+'|\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n')+'\n\n';html+='<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
function pair(left,right,leftLabel='현재 시뮬레이션 계산',rightLabel='논문 원문'){
 images.push(left,right);md+=`| ${leftLabel} | ${rightLabel} |\n|---|---|\n| ![${leftLabel}](${left}) | ![${rightLabel}](${right}) |\n\n`;
 html+=`<div class="pair"><figure><figcaption>${esc(leftLabel)}</figcaption><a href="${left}"><img src="${left}" alt="${esc(leftLabel)}"/></a></figure><figure><figcaption>${esc(rightLabel)}</figcaption><a href="${right}"><img src="${right}" alt="${esc(rightLabel)}"/></a></figure></div>`;
}
function unavailable(right,reason){images.push(right);md+=`| 현재 시뮬레이션 | 논문 원문 |\n|---|---|\n| **재현되지 않음.** ${reason} | ![원문](${right}) |\n\n`;html+=`<div class="pair"><div class="missing"><strong>재현되지 않음</strong><p>${esc(reason)}</p></div><figure><figcaption>논문 원문</figcaption><a href="${right}"><img src="${right}" alt="원문"/></a></figure></div>`;}
heading('원문 그래프 비교 검증',1);
paragraph('결론: 현재 구현의 전체 논문 동등성은 입증되지 않았습니다. 원문에서 가져온 수식의 일부 기준선은 재현되지만, 불일치·원문 입력 부족·미구현 그래프도 확인했습니다. 아래의 통과는 지정한 곡선·조건·판독 해상도에 한정하며, 논문의 모든 물리 또는 PbS 실험 예측이 검증되었다는 뜻이 아닙니다.');
paragraph('기존 158개 테스트는 수치 보존·해석 극한·수렴 처리·API 동작을 검사했습니다. 이번 검증은 원문 PDF의 선분/삽입 이미지에서 독립 추출한 곡선과 실제 코어 결과를 비교합니다. 원문 표나 계수를 그래프에 맞추는 피팅은 하지 않았습니다.');
heading('직접 재실행');
md+='`fresh_sim/검증실행.cmd`를 더블클릭하거나, `fresh_sim`에서 다음 명령을 실행합니다.\n\n```powershell\nnode research/graph_validation/run_all.mjs\n```\n\n';html+='<p><code>fresh_sim/검증실행.cmd</code>를 실행하거나 다음 명령을 사용하세요.</p><pre>node research/graph_validation/run_all.mjs</pre>';
paragraph('개발 폴더에서는 Node.js 22 이상과 원본 로직참고용 PDF 5개를 사용하고 원본 해시가 다르면 중단합니다. 공유 패키지는 포함된 Node와 독립 추출 좌표를 사용하며, 원본 PDF는 재검사하지 않고 고정 참조 파일을 패키지 manifest 해시와 대조합니다. npm/Python 설치 없이 현재 코어로 SVG·JSON·이 MD·HTML을 다시 생성합니다. 전체 실행은 높은 격자와 민감도 계산 때문에 수십 초 걸릴 수 있습니다. 실행 종료 코드 0은 문서 생성 성공이며 모든 그래프 통과를 뜻하지 않습니다.');
paragraph('기준 좌표 자체를 PDF에서 다시 추출하려면 prepare.py, prepare_source.py, inspect_source.py 등 별도 Python 스크립트를 사용합니다. 이 단계에는 PyMuPDF와 일부 plotting 도구가 필요합니다. 일반 재실행에는 필요하지 않습니다.');
heading('1. GaN Part I — Fig.11·12 이온화 계수');
paragraph('PDF p10, Eq.(13)과 p11 Table II 값을 SI로 변환했습니다. 원문 plotted lines는 FBMC 결과이고 표의 식은 그 피팅입니다. 따라서 식의 정확한 평가와 plotted curve의 정확한 일치는 별개입니다. Fig.11에서는 with-tunnelling 전자/정공 선만, Fig.12에서는 방향별 네 선을 비교합니다. 터널링 계산 자체를 구현한 것은 아닙니다.');
paragraph('비교 기준은 PDF y축 좌표 최대 2pt 및 95백분위 1pt 이내입니다. 이는 미리 코드에 선언한 그래픽 판독/근사식 비교 기준이며 실험 오차나 통계 신뢰구간은 아닙니다. Fig.11과 Fig.12의 Γ–A 선은 같은 결과의 반복 표시이므로 독립 검증 두 건으로 세지 않습니다.');
for(const f of gan.figures){
 heading(f.id,3);pair(`gan_partI/${f.id}-simulation.svg`,`gan_partI/${f.id}-source.png`,'현재 코어 선 + 독립 추출 원문 점','원문 PDF crop');
 table(['곡선','최대 상대 차이','최대 / P95 축 차이(pt)','판정'],f.curves.map(c=>[c.name,percent(c.metrics.maxRelativeError),c.metrics.maxAxisErrorPt.toFixed(3)+' / '+c.metrics.p95AxisErrorPt.toFixed(3),c.metrics.passed?'그래픽 기준 내':'기준 밖 — 미재현']));
}
paragraph('Γ–A 전자는 최대 약 6.5% 차이로 통과하지 못했습니다. 원문 표의 A·Ecrit·지수를 바꿔 맞추지 않았습니다. 수식 검산에서는 코어 계산 오류가 확인되지 않았지만, 표 피팅을 평가한 값과 원문 곡선 사이 차이는 남습니다. 정확한 원인은 원문 raw FBMC 자료 없이는 확정할 수 없습니다.');
heading('2. 비국소 리뷰 — Fig.5(a) 국소 F(M) 기준선');
pair('review/fig5a-simulation.svg','review/fig5a-source.png');
paragraph(`PDF p8, Eq.(13a)의 국소 기준선 k=0..1, 간격 0.1을 비교했습니다. ${review.curves.filter(c=>c.metrics.passed).length}/11 선이 그래픽 기준 안이고 최대 축 차이는 ${Math.max(...review.curves.map(c=>c.metrics.maxAxisErrorPt)).toFixed(3)}pt입니다. 소자 폭·재료 상수를 임의로 넣지 않고 기존 local 코어가 사용하는 gain-pair 잡음식을 그대로 호출합니다. 원문 실험 점과 비국소 잡음 감소까지 재현한 것이 아닙니다.`);
heading('3. InAs — 계수·증배·국소 잡음 기준선');
paragraph('입력은 원문 Eq.(2), Table II의 SIMS 명목 폭 및 β=0이라는 원문의 명시적 근사입니다. 원문 실선의 깨끗하게 보이는 부분을 독립 raster 좌표로 추출했습니다. 판독 범위는 선 반폭 + 축 보정 2pixel + 중심 선택 1pixel이며 수평 2pixel도 전파합니다. 이는 보수적인 그래픽 민감도 범위이지 실험 오차가 아닙니다.');
for(const [id,title] of [['fig9','Fig.9 계수 parameterization 실선'],['fig10','Fig.10 증배 — 명목 폭 근사'],['fig7','Fig.7 국소 k=0 기준선만']]){
 heading(title,3);pair(`inas/${id}-simulation.svg`,`inas/original_${id}.png`,'현재 코어 계산 선 + 독립 추출 원문 점','원문 PDF crop');
 const cases=inas.cases.filter(c=>c.id.startsWith(id+'_'));table(['대상','판독 범위 내 점','최대 상대 차이','판정'],cases.map(c=>[c.structure??c.quantity,`${c.metrics.passCount}/${c.metrics.count}`,percent(c.metrics.maxAbsRelativeError),c.metrics.withinPixelEnvelope?(c.structure?'명목 폭 근사에서 그래픽 기준 내':'그래픽 기준 내'):'불일치 — 미재현']));
}
paragraph('InAs Fig.10은 M(V)가 아니라 M(E)−1입니다. 원저자는 bias별 총 공핍 폭 W(V)를 사용했으나 완전한 수치 표가 없어 여기서는 명목 SIMS 폭을 그대로 썼습니다. P1·P3의 불일치를 폭 피팅으로 숨기지 않았습니다. P2의 부분 일치도 전체 원문 소자 재현 성공으로 부르지 않습니다. 원문 실측 InAs 비국소 F(M)는 현재 완전한 입력을 확보하지 못해 미재현입니다.');
heading('4. GaN Part II — Fig.6 signed path PDF');
pair('gan_partII/fig6_same_axes.svg','gan_partII/original_fig6_highres.png','현재 코어 + 원문 선 중첩(같은 signed 축)','원문 PDF crop');
paragraph('전자 −x / 정공 +x로 표시하고 밀도는 μm⁻¹로 변환했습니다. 원문 Table II·Eq.(1),(3),(4) 그대로 평가한 hard-threshold 경로와 원문 점선을 비교합니다. 검은 full-band MC 선은 다른 모델이라 통과 대상으로 바꿔 쓰지 않습니다. 0.4μm 관찰 창을 소자 증배 폭으로 쓰지도 않습니다.');
table(['carrier','식의 threshold 위치 |x|(nm)','원문 점선 peak 위치 |x|(nm)','식 / 원문 peak(μm⁻¹)','점별 판정'],Object.entries(path.summary).map(([name,s])=>[name,(s.printedEquationDeadSpaceUm*1000).toFixed(3),(Math.abs(s.sourcePeak.xUm)*1000).toFixed(3),s.printedTablePeakPerUm.toFixed(4)+' / '+s.sourcePeak.densityPerUm.toFixed(4),`${s.withinStroke}/${s.points} — 미재현`]));
paragraph('식으로 얻은 d=8.75nm와 원문 점선 peak 약 21nm는 일치하지 않습니다. 선 폭과 tick 보정 오차를 포함해도 onset/peak 차이가 남습니다. 표의 threshold를 바꾸거나 원문 curve를 입력 rate로 복사해 재현 성공이라고 하지 않았습니다. 이 불일치는 추가 원문 조건/raw 자료 확인이 필요한 문제로 남깁니다.');
heading('5. GaN Part II — 원문 E(x) 조건부 Fig.7 증배');
pair('gan_partII/fig1-supplied-field.svg','gan_partII/original_fig1_field.png','계산에 실제 입력한 원문 E(x) — 입력 검토','원문 Fig.1 field panel');
paragraph('Fig.1의 Ref.5 실제 field 80/88/96V 세 조건을 PDF vector에서 추출해 nonlocal recurrence에 넣었습니다. 위 field 그림은 입력 좌표 보존 검사이며 Poisson–Fermi 계산 검증이 아닙니다. 전기장 적분은 reverse bias보다 약 3.75V 큰 원문 값 그대로이며 V/W로 대체하지 않았습니다.');
pair('gan_partII/fig7-simulation.svg','gan_partII/original_fig7.png','현재 코어 3점 + 원문 recurrence 선','원문 Fig.7');
table(['bias','우리 M','원문 recurrence M','상대 차이','격자 변화 / 상태'],gain.cases.map(c=>[c.reverseBiasV+' V',number(c.result.probe.M),number(c.reference.M),percent(c.comparison.relativeDifference),percent(c.result.diagnostics.relativeGridChange)+' / '+c.result.status]));
paragraph('80/88V는 수치와 원문 선이 가깝습니다. 96V는 수렴 후에도 약 13.8% 차이여서 정밀 재현을 입증하지 못했습니다. 급경사 구간에서는 원문 x좌표 선폭이 M에 크게 전파되어 그래픽 stroke 판정은 넓어집니다. “stroke 범위 내”라는 이유만으로 이 13.8% 차이를 정확한 재현 성공이라고 표시하지 않습니다. 원문 field 반선폭을 ±균일 오프셋으로 바꾼 민감도도 JSON에 기록했으며 통계 오차바가 아닙니다.');
paragraph('원문 붉은 open-circle MC 마커의 외곽과 recurrence 직선이 하나의 PDF drawing에 합쳐져 있어 초기 추출을 수정했습니다. 최종 기준은 직선 19개만 사용하고 원마커 cubic 76개를 제외합니다. 이 수정은 정답 좌표 추출 오류를 바로잡은 것으로 물리 파라미터 피팅이 아닙니다.');
heading('6. 요청 이미지 중 현재 재현되지 않는 산란율·속도');
paragraph('바라는 그래프.png는 GaN Part I Fig.6·7, 바라는 그래프2.png는 Fig.9·10입니다. 앞서 제외했던 full-band·방향별 GaN 계산에 해당하지만 이번 감사에는 빠짐없이 포함했습니다. 현재 구현의 입력 rate 표·μ(E) 표에 이 선을 복사해 출력하는 것은 독립 재현 검증이 아니므로 그렇게 하지 않습니다.');
unavailable('gan_partI/fig6-unimplemented-source.png','밴드·k점별 전자 산란율 νII(E,k)는 미구현입니다. α(E)[m⁻¹]와 νII(E)[s⁻¹]는 다른 관측량입니다.');
unavailable('gan_partI/fig7-unimplemented-source.png','밴드·k점별 정공 산란율과 에너지 평균 rate도 원문 full-band 상태·matrix element가 필요합니다.');
unavailable('gan_partI/fig9-unimplemented-source.png','방향별 정상상태 드리프트 속도와 negative differential mobility를 현 유효밴드/지정 이동도로 독립 예측하지 못합니다.');
unavailable('gan_partI/fig10-unimplemented-source.png','dislocation scattering을 포함한 원문 속도·측정 비교는 별도 full-band 모델입니다.');
heading('7. 전체 관련 그래프 누락 감사와 남은 작업');
paragraph(`5개 논문의 고유 Figure ${inventory.figures.length}개를 목록화하고 그림이 있는 34개 페이지를 시각 확인했습니다. 아래 목록은 모든 Figure를 검토한 범위표이며, 모든 곡선을 수치 재현했다는 뜻이 아닙니다. 관련 관측량이 빠진 곳은 미구현/입력 부족/근사로 남겼습니다.`);
md+='[전체 55개 Figure별 판정·원문 페이지·누락 입력](figure_inventory.md) · [machine inventory](figure_inventory.json) · [앞선 구현 완료 표현 정정](구현범위_정정.md)\n\n';html+='<p><a href="figure_inventory.md">전체 55개 Figure 목록</a> · <a href="figure_inventory.json">machine inventory</a> · <a href="구현범위_정정.md">구현 범위 정정</a></p>';
table(['논문','Figure 수'],inventory.papers.map(p=>[p.id,p.figureCount]));
paragraph('남은 주요 공백: 원문 Poisson–Fermi와 불완전 dopant 이온화, primary/secondary의 서로 다른 경로, joint first-event h(x,t), first-II energy PDF, 실제 full-band 산란·밴드 분포 및 원문 재료별 완전한 입력입니다. 전류 I(t)나 시간가중 energy occupancy를 이 관측량으로 바꾸어 부르지 않습니다.');
heading('실제로 바꾼 내용과 증거');
paragraph('높은 증배의 격자 검증을 가능하게 nonlocal 상한을 201→1601점으로 확장했습니다. 96V는 801→1601 비교에서 약 0.0444% 변화로 기존 0.5% 수렴 기준을 만족합니다. 기존 국소 잡음식을 noiseFromGains로 공유해 검증 스크립트도 같은 코어를 호출합니다. 비교 좌표의 signed 방향·단위를 맞추고 원문 마커/선 분리를 수정했습니다. 물리 상수·폭·threshold를 그래프에 맞춰 변경하지 않았습니다.');
paragraph('수치/API 테스트와 원문 그래프 판정은 계속 별도입니다. 이번 작업은 로직참고용 PDF만을 물리 근거로 쓰며 검증용 PbS 데이터는 재피팅하지 않았습니다. 공유 ZIP은 만들지 않았습니다.');
md+='세부 실행 증거: [GaN I JSON](gan_partI/comparison.json), [review JSON](review/comparison.json), [InAs JSON](inas/comparison.json), [경로 JSON](gan_partII/comparison.json), [증배 JSON](gan_partII/gain_source_field_comparison.json), [총괄·코드 해시](summary.json).\n\n';
md+=`생성: ${provenance.generatedUtc}. Node ${provenance.node}. 코어 SHA-256: \`${provenance.implementationSHA256}\`.\n`;
for(const image of images)await access(new URL(image,here));
await writeFile(new URL('원문그래프_비교검증.md',here),md);
await writeFile(new URL('원문그래프_비교검증.html',here),'<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>원문 그래프 비교 검증</title><style>body{font-family:Segoe UI,Malgun Gothic,sans-serif;max-width:1400px;margin:28px auto;padding:0 22px;color:#17232e;line-height:1.7}h1,h2{line-height:1.3;margin-top:38px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start;margin:20px 0}figure{margin:0;border:1px solid #d9e0e7;padding:12px}img{width:100%;height:auto}figcaption{font-weight:600}table{border-collapse:collapse;width:100%;margin:15px 0}td,th{border:1px solid #ccd5df;padding:8px;text-align:left}th{background:#eef3f8}.missing{padding:22px;background:#fff0ec;border:1px solid #e1bbb0}.scroll{overflow-x:auto}pre{background:#eef3f8;padding:15px}@media(max-width:750px){.pair{grid-template-columns:1fr}}</style><main>'+html+'</main></html>');
let inv='# 전체 원문 Figure 대응 목록\n\n이 목록은 수치 재현 통과표가 아닙니다. 실행 판정은 [비교 검증](원문그래프_비교검증.md)을 확인하세요. 원문의 조건을 갖추지 못했거나 다른 물리 모델인 항목도 숨기지 않고 포함했습니다.\n\n';
for(const p of inventory.papers){inv+=`## ${p.id} — ${p.figureCount} Figures\n\n`;for(const f of inventory.figures.filter(f=>f.paperId===p.id))inv+=`### Fig.${f.figure}: ${f.title}\n\n- 원문 PDF p${f.pdfPage} / printed ${f.printedPage}: [페이지 이미지](${f.visualReview.image})\n- 대응 상태: **${f.assessment}** (${f.status})\n- 판단: ${f.reason}\n- 필요한 입력/기능: ${f.requiredInputs.join('; ')}\n- 현재 출력: ${f.outputs.join('; ')||'없음'}\n\n`;}
inv+='## 실행 결과에 따른 보충\n\nGaN Part II Fig.6은 표·식으로 평가 가능하지만 실제 점선과는 불일치했습니다. Fig.7은 Fig.1에 공개된 Ref.5 전기장 세 조건을 입력해 조건부 검증했습니다. 전체 두 소자·전압 sweep이나 Poisson–Fermi의 독립 재계산이 아닙니다. 따라서 위 사전 대응 감사의 가능성 분류보다 실제 비교 문서의 판정이 우선합니다.\n';
await writeFile(new URL('figure_inventory.md',here),inv);
await writeFile(new URL('summary.json',here),JSON.stringify({provenance,ganPartI:gan.figures.map(f=>({figure:f.id,curves:f.curves.map(c=>({name:c.name,...c.metrics}))})),review:review.curves.map(c=>({k:c.k,...c.metrics})),inas:inas.cases.map(c=>({id:c.id,status:c.status,metrics:c.metrics})),ganPath:path.summary,ganGain:gain.cases.map(c=>({biasV:c.reverseBiasV,...c.comparison,numericalGridChange:c.result.diagnostics.relativeGridChange,precisionNote:'graphical tolerance is not proof of exact gain; report relative offset separately'})),fullBandRateAndVelocity:'not_reproduced',inventorySummary:inventory.summary},null,2));
console.log('Comparison MD/HTML, complete figure inventory MD and summary.json generated. Full equivalence NOT established.');
