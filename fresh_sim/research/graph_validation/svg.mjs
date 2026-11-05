// Presentation only: accepts computed/source rows, contains no physical model.
export function chart({title,xLabel,yLabel,xMin,xMax,yMin,yMax,logX=false,logY=false,legendRight=false,series=[]}){
 const W=720,H=510,L=85,R=25,T=55,B=80,pw=W-L-R,ph=H-T-B;
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const transform=(n,log)=>log?Math.log10(n):n,tx=n=>L+pw*(transform(n,logX)-transform(xMin,logX))/(transform(xMax,logX)-transform(xMin,logX)),ty=n=>T+ph*(1-(transform(n,logY)-transform(yMin,logY))/(transform(yMax,logY)-transform(yMin,logY)));
 let s=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="white"/><style>text{font-family:Arial,sans-serif;font-size:13px;fill:#17232e}</style><defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs><text x="${W/2}" y="27" text-anchor="middle" style="font-size:17px">${esc(title)}</text>`;
 for(let i=0;i<=5;i++){
  const fx=transform(xMin,logX)+(transform(xMax,logX)-transform(xMin,logX))*i/5,fy=transform(yMin,logY)+(transform(yMax,logY)-transform(yMin,logY))*i/5;
  const x=logX?10**fx:fx,y=logY?10**fy:fy,px=tx(x),py=ty(y),label=n=>Number(n.toPrecision(3)).toString();
  s+=`<path d="M${px},${T}V${T+ph} M${L},${py}H${L+pw}" stroke="#e2e6ea" fill="none"/><text x="${px}" y="${T+ph+22}" text-anchor="middle">${esc(label(x))}</text><text x="${L-10}" y="${py+4}" text-anchor="end">${esc(label(y))}</text>`;
 }
 s+=`<rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#17232e"/><g clip-path="url(#plot)">`;
 const colors=['#c2272d','#2854a1','#138246','#82289c','#af6710','#138b91'];
 series.forEach((line,i)=>{
  const color=line.color??colors[i%colors.length],pts=line.rows.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&(!logX||p.x>0)&&(!logY||p.y>0));
  if(line.dots)s+=pts.filter(p=>p.x>=xMin&&p.x<=xMax&&p.y>=yMin&&p.y<=yMax).map(p=>`<circle cx="${tx(p.x)}" cy="${ty(p.y)}" r="2.2" fill="${color}"/>`).join('');
  else{
   // Clip actual segments as well as using SVG clipPath, for static renderers.
   let d='';for(let j=1;j<pts.length;j++){
    const ax=tx(pts[j-1].x),ay=ty(pts[j-1].y),dx=tx(pts[j].x)-ax,dy=ty(pts[j].y)-ay;
    let lo=0,hi=1,visible=true;
    for(const [p,q]of [[-dx,ax-L],[dx,L+pw-ax],[-dy,ay-T],[dy,T+ph-ay]]){
     if(p===0){if(q<0)visible=false;continue;}
     const r=q/p;if(p<0)lo=Math.max(lo,r);else hi=Math.min(hi,r);
    }
    if(visible&&lo<=hi)d+=`M${ax+lo*dx},${ay+lo*dy}L${ax+hi*dx},${ay+hi*dy}`;
   }
   s+=`<path d="${d}" stroke="${color}" stroke-width="1.8" ${line.dashed?'stroke-dasharray="5 3"':''} fill="none"/>`;
  }
 });s+='</g>';
 series.filter(l=>l.label).forEach((line,i)=>{s+=`<text x="${legendRight?L+pw*.55:L+9}" y="${T+18+i*16}" style="font-size:11px;fill:${line.color??colors[i%colors.length]}">${esc(line.label)}</text>`;});
 s+=`<text x="${L+pw/2}" y="${H-21}" text-anchor="middle">${esc(xLabel)}</text><text transform="translate(20 ${T+ph/2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text></svg>`;return s;
}
