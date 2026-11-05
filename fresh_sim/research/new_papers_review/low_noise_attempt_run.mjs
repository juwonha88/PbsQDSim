import{readFile,writeFile,mkdir}from'node:fs/promises';
import{runDepletionApd}from'../../core/depletion-apd.mjs';import{chart}from'../graph_validation/svg.mjs';
const H=new URL('./',import.meta.url),O=new URL('../graph_validation/low-noise-attempt/',import.meta.url),c=JSON.parse(await readFile(new URL('cases.json',H))),cv=JSON.parse(await readFile(new URL('low_noise_cv_audit/reference.json',H))),ref=JSON.parse(await readFile(new URL('low_noise_attempt_reference.json',H)));
await mkdir(O,{recursive:true});
const coefficientRegions=[{fieldMin:0,fieldMax:5e7,...c.lowNoise.low},{fieldMin:5e7,fieldMax:6.5e7,...c.lowNoise.high}];
const physical=Object.entries({P1:1.5e-6,N1:1.44e-6}).map(([name,widthM])=>({name,widthM,injection:name==='P1'?'electron':'hole',pCladdingWidthM:name==='P1'?300e-9:200e-9,nCladdingWidthM:name==='P1'?200e-9:300e-9,epsilonRelative:11.7,backgroundDopingM3:1.5e22,pCladdingDopingM3:2e24,nCladdingDopingM3:2e24,junctionAreaM2:cv.sourceValues.areaM2,boundaryMode:'zero_bias_capacitance',capacitanceAtZeroF:cv.rows.find(r=>r.sample===name&&r.requestedV===0).capacitanceF}));
const common={model:'depletion_apd',voltageMin:0,voltageMax:70,points:281,gridCells:301,gridTolerance:.01,coefficientRegions};
const entries=[];
for(const [figure,observable]of [['2a','photocurrent'],['2b','gain'],['3b','gain_minus_one']]){
 const branches=physical.map(p=>({...p,...(observable==='photocurrent'?{absorptionMInv:1.5e7,electronDiffusionLengthM:264e-9,holeDiffusionLengthM:100e-9,frontBoundary:'absorbing',backBoundary:'absorbing',measuredPhotocurrentAtZeroA:ref.zeroCurrentAnchors.find(r=>r.sample===p.name).currentA}:{})}));
 const plot={title:'Al0.75 Fig.'+figure+' — conditional attempt',xLabel:'Reverse bias [V]',yLabel:observable==='photocurrent'?'Current [A]':observable==='gain'?'M':'M - 1',xMin:figure==='3b'?20:0,xMax:figure==='3b'?70:75,yMin:observable==='gain'?0:observable==='photocurrent'?1e-9:.01,yMax:observable==='gain'?50:observable==='photocurrent'?1e-4:100,logY:observable!=='gain'};
 const input={...common,observable,branches,...(observable==='photocurrent'?{collectionIntervals:128,collectionTolerance:.001}:{}),plot};
 const result=runDepletionApd(input);
 const item={id:'low_noise_fig'+figure+'_attempt',title:'[조건부 시도·미재현] Al0.75 · Fig.'+figure,available:true,validationStatus:'conditional_attempt',sourceImage:'low-noise-attempt/'+(figure==='3b'?'fig3b-source.png':'fig2-source.png'),note:'원문 계수·폭·도핑과 영상 추출 C(0)로 만든 축약 모델입니다. 전체 C–V 전계 검증이 미완료여서 원문 재현 성공 예제가 아닙니다. '+(observable==='photocurrent'?'이상 흡수 접촉 경계는 원문 미확인 가정이며, 0V 측정 광전류로 진폭을 보정했습니다. ':'광량·수집·확산 입력은 증배 계산에 요구하지 않습니다. ')+'두께 200/300nm의 원문 그림/본문 불일치도 기록했습니다. 필드를 바꿔 같은 코어로 재계산합니다.',input};
 entries.push(item);await writeFile(new URL('fig'+figure+'-computed.json',O),JSON.stringify(result,null,2));await writeFile(new URL('fig'+figure+'.svg',O),chart({...plot,series:result.series}));
}
await writeFile(new URL('../low-noise-attempt-presets.json',O),JSON.stringify(entries,null,2));
const comparison=[];
function at(rows,V,key){const i=rows.findIndex(r=>r.voltage>=V);if(i<0)return null;if(i===0)return rows[0][key];const a=rows[i-1],b=rows[i];if(a[key]===null||b[key]===null)return null;return a[key]+(b[key]-a[key])*(V-a.voltage)/(b.voltage-a.voltage);}
for(const entry of entries){const f=entry.id.match(/fig(2a|2b|3b)/)[1],result=runDepletionApd(entry.input),rows=[];for(const p of ref['fig'+f]){const data=result.details.find(d=>d.name===p.sample).rows,key=f==='2a'?'photocurrentA':'M';let predicted=at(data,p.voltage,key);if(predicted!==null&&f==='3b')predicted-=1;const pixelY=value=>p.frame[5]-(p.mode==='log'?Math.log10(value):value-p.frame[6])/(p.frame[7]-p.frame[6])*(p.frame[5]-p.frame[4]);
 const halfV=(p.halfWidthPixels+3)/(p.frame[1]-p.frame[0])*(p.frame[3]-p.frame[2]),values=[p.voltage-halfV,p.voltage+halfV].map(V=>at(data,V,key)).map(v=>v===null?null:f==='3b'?v-1:v),sourceLow=p.mode==='log'?p.value/10**((p.halfHeightPixels+3)/(p.frame[5]-p.frame[4])*(p.frame[7]-p.frame[6])):p.value-(p.halfHeightPixels+3)/(p.frame[5]-p.frame[4])*(p.frame[7]-p.frame[6]),sourceHigh=p.mode==='log'?p.value*10**((p.halfHeightPixels+3)/(p.frame[5]-p.frame[4])*(p.frame[7]-p.frame[6])):p.value+(p.halfHeightPixels+3)/(p.frame[5]-p.frame[4])*(p.frame[7]-p.frame[6]);
 rows.push({...p,role:f==='2a'&&Math.abs(p.voltage)<=halfV?'calibration_anchor':'comparison',predicted,relativeError:predicted===null?null:predicted/p.value-1,pass:values.every(v=>v!==null)&&Math.max(...values)>=sourceLow&&Math.min(...values)<=sourceHigh});}
 comparison.push({figure:f,markers:rows,summary:['P1','N1'].map(sample=>{const r=rows.filter(r=>r.sample===sample&&r.role==='comparison');return{sample,count:r.length,pass:r.filter(p=>p.pass).length,unavailable:r.filter(p=>p.predicted===null).length};}),calibration:result.details.map(d=>({sample:d.name,...d.calibration})),status:result.status});}
await writeFile(new URL('low_noise_attempt_comparison.json',H),JSON.stringify(comparison,null,2));
console.log(JSON.stringify(comparison.map(({figure,summary,calibration,status})=>({figure,summary,calibration,status})),null,2));


