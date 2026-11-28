import {chartTitle,chartFieldLabel,fieldLabel,formatValue} from './study-display.mjs';
import {chartHelp,fieldHelp,helpTarget,pointHelp} from './study-help.mjs';

const palette=['#077a73','#ad482a','#2a5a9b','#8a4791','#8a6b16','#29718e','#a44363','#4b6d31','#745a46','#4e5c72'];
const svgNS='http://www.w3.org/2000/svg';
export function drawChart(host,definition,rows,onSelect){
 host.replaceChildren();
 if(!definition||!rows.length){host.textContent=definition?.emptyMessage??'선택한 그래프에 데이터가 없습니다.';return null;}
 const {x,ys,group,logX,logY}=definition,groups=new Map();
 for(const row of rows){
  const key=group.map(k=>row[k]).filter(v=>v!==null&&v!==undefined).join(' / ');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 const series=[];
 for(const [groupLabel,groupRows] of groups)for(const y of ys){
  const valid=(v,log)=>Number.isFinite(v)&&(!log||v>0);
  const errorKey=definition.errorBy?.[y]??definition.error;
  const values=groupRows.filter(r=>valid(r[x],logX)).map(r=>({x:r[x],y:valid(r[y],logY)?r[y]:null,error:errorKey?r[errorKey]:null,row:r})).sort((a,b)=>a.x-b.x);
  const curveKind=groupRows[0].curve_kind;
  const reference=y==='M_reference'||(groupRows.every(r=>r.provenance==='figure_digitized')&&
   ['GaNFig12','RateVsEnergy','FirstIonization'].includes(definition.table));
  const legend=groupLabel?formatValue(groupLabel):'';
  if(values.some(p=>p.y!==null))series.push({label:definition.legendGroupOnly&&legend?legend:[legend,chartFieldLabel(definition,y)].filter(Boolean).join(' · '),
   values,yKey:y,errorKey,reference,curveKind,points:['measured','paper_measured','paper_model'].includes(curveKind)||
    definition.points===true||definition.pointsBy?.includes(y)||(definition.pointsOnlyGroupPrefix&&groupLabel.startsWith(definition.pointsOnlyGroupPrefix))});
 }
 if(!series.length){host.textContent=definition.emptyMessage??'유효한 수치가 없습니다. 빈 값의 사유는 결과 표에서 확인하세요. 로그축은 0을 표시하지 않습니다.';return null;}
 const mapX=logX?Math.log10:v=>v,mapY=logY?Math.log10:v=>v;
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const s of series)for(const p of s.values)if(p.y!==null){
  const a=mapX(p.x),b=mapY(p.y),lo=Number.isFinite(p.error)&&!logY?b-p.error:b,hi=Number.isFinite(p.error)&&!logY?b+p.error:b;
  x0=Math.min(x0,a);x1=Math.max(x1,a);y0=Math.min(y0,lo);y1=Math.max(y1,hi);
 }
 function expand(a,b){return a===b?[a-(Math.abs(a)*.05||.5),b+(Math.abs(b)*.05||.5)]:[a,b];}
 [x0,x1]=expand(x0,x1);[y0,y1]=expand(y0,y1);
 const w=980,legendRows=Math.ceil(series.length/2),h=400+22*legendRows;
 const left=92,right=940,top=42,bottom=326;
 const X=v=>left+(mapX(v)-x0)/(x1-x0)*(right-left),Y=v=>bottom-(mapY(v)-y0)/(y1-y0)*(bottom-top);
 const node=(tag,attrs={},text)=>{const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;};
 const title=chartTitle(definition);
 const svg=node('svg',{xmlns:svgNS,viewBox:'0 0 '+w+' '+h,width:w,height:h,role:'group','aria-label':title,'font-family':'system-ui, sans-serif'});
 svg.append(node('desc',{},chartHelp(definition)));
 svg.append(node('rect',{width:w,height:h,fill:'#fff'}),node('text',{x:left,y:23,fill:'#193a4b','font-size':17,'font-weight':700},title));
 const limitX=logX?v=>10**v:v=>v,limitY=logY?v=>10**v:v=>v;
 const fmt=v=>Math.abs(v)>=1e4||(v!==0&&Math.abs(v)<.01)?v.toExponential(2):Number(v.toPrecision(4)).toString();
 if(definition.band?.every(Number.isFinite)&&(!logX||definition.band[0]>0)){
  const a=Math.max(left,X(definition.band[0])),b=Math.min(right,X(definition.band[1]));
  if(b>a)svg.append(helpTarget(node('rect',{x:a,y:top,width:b-a,height:bottom-top,fill:'#e4f2ef'}),
   '광−암 PSD 평균 대역 · '+definition.band.map(v=>formatValue(v)+' Hz').join(' ~ '),{toggle:true}));
 }
 for(let i=0;i<=5;i++){
  const x=left+(right-left)*i/5,y=bottom-(bottom-top)*i/5;
  svg.append(node('path',{d:'M'+x+' '+top+' V'+bottom+' M'+left+' '+y+' H'+right,stroke:'#dce7ea',fill:'none'}),
   node('text',{x,y:bottom+21,'text-anchor':'middle','font-size':12,fill:'#3d5664'},fmt(limitX(x0+(x1-x0)*i/5))),
   node('text',{x:left-9,y:y+4,'text-anchor':'end','font-size':12,fill:'#3d5664'},fmt(limitY(y0+(y1-y0)*i/5))));
 }
 const xAxis=node('text',{x:(left+right)/2,y:bottom+43,'text-anchor':'middle','font-size':13,fill:'#193a4b'},fieldLabel(x)+(logX?' (log)':''));
 const yLabel=ys.length>2?fieldLabel(ys[0]).replace(/^(전자|정공) /,''):ys.map(y=>chartFieldLabel(definition,y)).join(' / ');
 const yAxis=node('text',{x:20,y:(top+bottom)/2,transform:'rotate(-90 20 '+((top+bottom)/2)+')','text-anchor':'middle','font-size':13,fill:'#193a4b'},yLabel+(logY?' (log)':''));
 svg.append(node('path',{d:'M'+left+' '+top+' V'+bottom+' H'+right,stroke:'#6a818d',fill:'none'}),
  helpTarget(xAxis,[fieldHelp(x),logX?'로그 눈금에서는 0과 음수 값을 표시하지 않습니다.':null].filter(Boolean).join('\n'),{focus:true,toggle:true}),
  helpTarget(yAxis,[...new Set(ys.map(fieldHelp)),logY?'로그 눈금에서는 0과 음수 값을 표시하지 않습니다.':null].filter(Boolean).join('\n'),{focus:true,toggle:true}));
 const indexed=[];
 for(const [i,s] of series.entries()){
  const color=s.curveKind==='local_reference'?'#7a8791':s.curveKind==='paper_model'?'#293e47':palette[i%palette.length],
   dash=s.reference||s.curveKind==='local_reference'||i>=palette.length?{'stroke-dasharray':'5 3'}:{};
  let segments=[],segment=[];
  for(const p of s.values){
   if(p.y===null){if(segment.length)segments.push(segment);segment=[];}
   else segment.push(p);
  }
  if(segment.length)segments.push(segment);
  indexed.push(segments.flat());
  for(const part of segments){
   if(!s.points&&part.length>1)svg.append(node('polyline',{points:part.map(p=>X(p.x)+','+Y(p.y)).join(' '),stroke:color,'stroke-width':2,fill:'none','pointer-events':'none',...dash}));
   for(const p of part){
    const visible=s.points||part.length<24;
    if(Number.isFinite(p.error)&&p.error>0&&!logY){
     const a=Y(p.y-p.error),b=Y(p.y+p.error),xx=X(p.x);
     if(visible)svg.append(node('path',{d:'M'+xx+' '+a+' V'+b+' M'+(xx-4)+' '+a+' h8 M'+(xx-4)+' '+b+' h8',stroke:color,fill:'none','pointer-events':'none'}));
    }
    if(visible)svg.append(node('circle',{cx:X(p.x),cy:Y(p.y),r:3.5,fill:color,'pointer-events':'none',
     'data-export-title':s.label+' · '+fmt(p.x)+' / '+fmt(p.y)}));
    const hit=node('circle',{cx:X(p.x),cy:Y(p.y),r:7,fill:'transparent','data-chart-ui':'','aria-hidden':'true'});
    if(onSelect)hit.addEventListener('click',()=>onSelect(p.row,s.yKey));
    svg.append(helpTarget(hit,pointHelp(definition,s.yKey,p.row,s.errorKey),{toggle:true}));
   }
  }
  const xx=left+(i%2)*425,yy=390+22*Math.floor(i/2);
  const legend=node('text',{x:xx+22,y:yy,'font-size':11.5,fill:'#293e47'},s.label.length>57?s.label.slice(0,56)+'…':s.label);
  const descriptions={model:'이 실행에서 전계·생성분포·계수로 계산했습니다.',measured:'이 실행의 광·암 PSD 및 실측 전류에서 계산했습니다.',
   local_reference:'McIntyre 국소 순수 전자 주입 기준식입니다.',paper_model:'논문 QW40 RPL선에서 겹치지 않는 점을 판독했습니다.',
   paper_measured:'논문 그림에서 실측 마커를 좌표로 판독했습니다.'};
  const description=[s.label,descriptions[s.curveKind]??(s.reference?'논문 그래프에서 판독한 참조값입니다.':null),fieldHelp(s.yKey)].filter(Boolean).join('\n');
  helpTarget(legend,description,{focus:true,toggle:true});
  legend.setAttribute('data-export-title',s.label);
  const mark=s.points?node('circle',{cx:xx+8,cy:yy-4,r:3.5,fill:color}):
   node('path',{d:'M'+xx+' '+(yy-4)+' h16',stroke:color,'stroke-width':3,...dash});
  svg.append(mark,legend);
 }
 const marker=node('circle',{r:6,fill:'none',stroke:'#193a4b','stroke-width':2,visibility:'hidden','pointer-events':'none','data-chart-ui':''});
 const keyboard=node('g',{'data-chart-ui':'',role:'group','aria-label':'그래프의 데이터 탐색'});
 keyboard.append(node('rect',{x:left,y:top,width:right-left,height:bottom-top,fill:'none','pointer-events':'none'}));
 helpTarget(keyboard,'왼쪽·오른쪽 방향키로 인접한 점, 위·아래 방향키로 곡선을 고릅니다.'+(onSelect?' Enter를 누르면 해당 점의 계산이 열립니다.':''),{focus:true});
 let curve=0,index=0;
 function highlight(){
  const p=indexed[curve][index],s=series[curve];
  marker.setAttribute('cx',X(p.x));marker.setAttribute('cy',Y(p.y));marker.setAttribute('visibility','visible');
  helpTarget(keyboard,pointHelp(definition,s.yKey,p.row,s.errorKey));
  keyboard.dispatchEvent(new Event('study-help-update',{bubbles:true}));
 }
 keyboard.addEventListener('focus',highlight);
 keyboard.addEventListener('blur',()=>marker.setAttribute('visibility','hidden'));
 keyboard.addEventListener('keydown',e=>{
  const n=indexed[curve].length;
  if(onSelect&&(e.key==='Enter'||e.key===' ')){
   e.preventDefault();onSelect(indexed[curve][index].row,series[curve].yKey);return;
  }
  if(e.key==='ArrowLeft')index=Math.max(0,index-1);
  else if(e.key==='ArrowRight')index=Math.min(n-1,index+1);
  else if(e.key==='Home')index=0;
  else if(e.key==='End')index=n-1;
  else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
   curve=(curve+indexed.length+(e.key==='ArrowUp'?-1:1))%indexed.length;
   index=Math.min(index,indexed[curve].length-1);
  }else return;
  e.preventDefault();highlight();
 });
 svg.append(marker,keyboard);
 host.append(svg);
 return svg;
}
