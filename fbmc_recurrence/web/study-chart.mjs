import {chartTitle,fieldLabel,formatValue} from './study-display.mjs';

const palette=['#077a73','#ad482a','#2a5a9b','#8a4791','#8a6b16','#29718e','#a44363','#4b6d31','#745a46','#4e5c72'];
const svgNS='http://www.w3.org/2000/svg';
export function drawChart(host,definition,rows){
 host.replaceChildren();
 if(!definition||!rows.length){host.textContent='선택한 그래프에 데이터가 없습니다.';return null;}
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
  const values=groupRows.filter(r=>valid(r[x],logX)).map(r=>({x:r[x],y:valid(r[y],logY)?r[y]:null,error:errorKey?r[errorKey]:null})).sort((a,b)=>a.x-b.x);
  const reference=y==='M_reference'||(groupRows.every(r=>r.provenance==='figure_digitized')&&
   ['GaNFig12','RateVsEnergy','FirstIonization'].includes(definition.table));
  const legend=groupLabel?formatValue(groupLabel):'';
  if(values.some(p=>p.y!==null))series.push({label:definition.legendGroupOnly&&legend?legend:[legend,fieldLabel(y)].filter(Boolean).join(' · '),
   values,reference,points:definition.points===true||definition.pointsBy?.includes(y)||(definition.pointsOnlyGroupPrefix&&groupLabel.startsWith(definition.pointsOnlyGroupPrefix))});
 }
 if(!series.length){host.textContent='유효한 수치가 없습니다. 빈 값의 사유는 결과 표에서 확인하세요. 로그축은 0을 표시하지 않습니다.';return null;}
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
 const svg=node('svg',{xmlns:svgNS,viewBox:'0 0 '+w+' '+h,width:w,height:h,role:'img','aria-label':title,'font-family':'system-ui, sans-serif'});
 svg.append(node('rect',{width:w,height:h,fill:'#fff'}),node('text',{x:left,y:23,fill:'#193a4b','font-size':17,'font-weight':700},title));
 const limitX=logX?v=>10**v:v=>v,limitY=logY?v=>10**v:v=>v;
 const fmt=v=>Math.abs(v)>=1e4||(v!==0&&Math.abs(v)<.01)?v.toExponential(2):Number(v.toPrecision(4)).toString();
 if(definition.band?.every(Number.isFinite)&&(!logX||definition.band[0]>0)){
  const a=Math.max(left,X(definition.band[0])),b=Math.min(right,X(definition.band[1]));
  if(b>a)svg.append(node('rect',{x:a,y:top,width:b-a,height:bottom-top,fill:'#e4f2ef'}));
 }
 for(let i=0;i<=5;i++){
  const x=left+(right-left)*i/5,y=bottom-(bottom-top)*i/5;
  svg.append(node('path',{d:'M'+x+' '+top+' V'+bottom+' M'+left+' '+y+' H'+right,stroke:'#dce7ea',fill:'none'}),
   node('text',{x,y:bottom+21,'text-anchor':'middle','font-size':12,fill:'#3d5664'},fmt(limitX(x0+(x1-x0)*i/5))),
   node('text',{x:left-9,y:y+4,'text-anchor':'end','font-size':12,fill:'#3d5664'},fmt(limitY(y0+(y1-y0)*i/5))));
 }
 svg.append(node('path',{d:'M'+left+' '+top+' V'+bottom+' H'+right,stroke:'#6a818d',fill:'none'}),
  node('text',{x:(left+right)/2,y:bottom+43,'text-anchor':'middle','font-size':13,fill:'#193a4b'},fieldLabel(x)+(logX?' (log)':'')),
  node('text',{x:20,y:(top+bottom)/2,transform:'rotate(-90 20 '+((top+bottom)/2)+')','text-anchor':'middle','font-size':13,fill:'#193a4b'},ys.length>2?fieldLabel(ys[0]).replace(/^(전자|정공) /,'')+(logY?' (log)':''):ys.map(fieldLabel).join(' / ')+(logY?' (log)':'')));
 for(const [i,s] of series.entries()){
  const color=palette[i%palette.length],dash=s.reference||i>=palette.length?{'stroke-dasharray':'5 3'}:{};
  let segments=[],segment=[];
  for(const p of s.values){
   if(p.y===null){if(segment.length)segments.push(segment);segment=[];}
   else segment.push(p);
  }
  if(segment.length)segments.push(segment);
  for(const part of segments){
   if(!s.points&&part.length>1)svg.append(node('polyline',{points:part.map(p=>X(p.x)+','+Y(p.y)).join(' '),stroke:color,'stroke-width':2,fill:'none',...dash}));
   for(const p of part)if(s.points||part.length<24){
    if(Number.isFinite(p.error)&&p.error>0&&!logY){
     const a=Y(p.y-p.error),b=Y(p.y+p.error),xx=X(p.x);
     svg.append(node('path',{d:'M'+xx+' '+a+' V'+b+' M'+(xx-4)+' '+a+' h8 M'+(xx-4)+' '+b+' h8',stroke:color,fill:'none'}));
    }
    const point=node('circle',{cx:X(p.x),cy:Y(p.y),r:3.5,fill:color});
    point.append(node('title',{},s.label+' · '+fmt(p.x)+' / '+fmt(p.y)));
    svg.append(point);
   }
  }
  const xx=left+(i%2)*425,yy=390+22*Math.floor(i/2);
  const legend=node('text',{x:xx+22,y:yy,'font-size':11.5,fill:'#293e47'},s.label.length>57?s.label.slice(0,56)+'…':s.label);
  legend.append(node('title',{},s.label));
  const mark=s.points?node('circle',{cx:xx+8,cy:yy-4,r:3.5,fill:color}):
   node('path',{d:'M'+xx+' '+(yy-4)+' h16',stroke:color,'stroke-width':3,...dash});
  svg.append(mark,legend);
 }
 host.append(svg);
 return svg;
}
