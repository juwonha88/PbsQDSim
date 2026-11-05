import {useEffect,useRef} from 'react'
import type {AtomPosition} from './lib/structure'
import {modelCenter,atomColors} from './lib/structure'
export type Layers={core:boolean;ligands:boolean;oxygen:boolean;frame:boolean;mode:'atoms'|'passivation'}
export type Link={a:number;b:number;placement?:boolean}
export default function QDViewer({atoms,selected,onSelect,surfaceOnly,layers,links}:{atoms:AtomPosition[];selected:number;onSelect:(n:number)=>void;surfaceOnly:boolean;layers:Layers;links:Link[]}){
 const canvas=useRef<HTMLCanvasElement>(null),angle=useRef({x:.35,y:.65,zoom:1}),drag=useRef<{x:number;y:number;move:number}|null>(null),projected=useRef<{x:number;y:number;index:number;r:number}[]>([]),drawRef=useRef<()=>void>(()=>{})
 useEffect(()=>{
  const el=canvas.current!,ctx=el.getContext('2d')!
  function draw(){const box=el.getBoundingClientRect(),dpr=window.devicePixelRatio||1;el.width=box.width*dpr;el.height=box.height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);const w=box.width,h=box.height;ctx.clearRect(0,0,w,h)
   const origin=modelCenter(atoms);let radius=1;for(const a of atoms)radius=Math.max(radius,Math.hypot(a.x-origin[0],a.y-origin[1],a.z-origin[2]));const scale=Math.min(w,h)*.37/radius*angle.current.zoom,{x:ax,y:ay}=angle.current
   const transform=(a:{x:number;y:number;z:number})=>{const px=a.x-origin[0],py=a.y-origin[1],pz=a.z-origin[2],x=px*Math.cos(ay)+pz*Math.sin(ay),z=-px*Math.sin(ay)+pz*Math.cos(ay);return {x:w/2+x*scale,y:h/2-(py*Math.cos(ax)-z*Math.sin(ax))*scale,depth:py*Math.sin(ax)+z*Math.cos(ax)}}
   const visible=(a:AtomPosition)=>a.group==='core'?layers.core&&(!surfaceOnly||a.surface):a.group?.startsWith('oxygen')||a.group?.startsWith('oxide')?layers.oxygen:layers.ligands
   const list=atoms.flatMap((a,index)=>visible(a)?[{a,index,...transform(a),r:Math.max(1.1,Math.min(8,scale*(a.element==='Pb'?1.05:.8)))}]:[]).sort((a,b)=>a.depth-b.depth)
   projected.current=list.map(({x,y,index,r})=>({x,y,index,r}))
   if(layers.frame){const core=atoms.filter(a=>a.group==='core');if(core.length){let r=0;for(const a of core)r=Math.max(r,Math.abs(a.x-origin[0]),Math.abs(a.y-origin[1]),Math.abs(a.z-origin[2]));const vertices:{x:number;y:number;z:number}[]=[];for(let zero=0;zero<3;zero++)for(const i of [-1,1])for(const j of [-1,1]){const p=[0,0,0],axes=[0,1,2].filter(a=>a!==zero);p[axes[0]]=i*r;p[axes[1]]=j*r;vertices.push({x:p[0]+origin[0],y:p[1]+origin[1],z:p[2]+origin[2]})}ctx.strokeStyle='#6c98cf55';ctx.lineWidth=1;for(let i=0;i<vertices.length;i++)for(let j=i+1;j<vertices.length;j++){const a=vertices[i],b=vertices[j];if(Math.abs(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)-Math.SQRT2*r)<1e-5){const p=transform(a),q=transform(b);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()}}}}
   for(const link of links){const a=atoms[link.a],b=atoms[link.b];if(!a||!b||!visible(a)||!visible(b))continue;if(a.element==='H'||b.element==='H')continue;const p=transform(a),q=transform(b);ctx.strokeStyle=link.placement?'#96c2fb77':'#b0c2dbb0';ctx.lineWidth=link.placement?1:1.5;ctx.setLineDash(link.placement?[3,3]:[]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()}ctx.setLineDash([])
   for(const {a,index,x,y,r,depth} of list){ctx.globalAlpha=(.55+.45*(depth/radius+1)/2)*(layers.mode==='passivation'&&a.group==='core'?.28:1);ctx.fillStyle=atomColors[a.element]??'#b49cdb';ctx.beginPath();ctx.arc(x,y,layers.mode==='passivation'&&a.group==='core'?r*.75:r,0,Math.PI*2);ctx.fill();if(index===selected){ctx.globalAlpha=1;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,r+4,0,Math.PI*2);ctx.stroke()}}
   ctx.globalAlpha=1;ctx.fillStyle='#99abc6';ctx.font='11px sans-serif';ctx.fillText('회전: 드래그  ·  확대: 휠  ·  원자 선택: 클릭',20,h-20)
  }
  drawRef.current=draw;const observer=new ResizeObserver(draw);observer.observe(el);draw();return()=>observer.disconnect()
 },[atoms,selected,surfaceOnly,layers,links])
 return <canvas ref={canvas} aria-label="QD 3D 구조" onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,move:0};e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{const d=drag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;angle.current.y+=dx*.008;angle.current.x+=dy*.008;d.move+=Math.abs(dx)+Math.abs(dy);d.x=e.clientX;d.y=e.clientY;drawRef.current()}} onPointerUp={e=>{if(drag.current&&drag.current.move<5){const rect=e.currentTarget.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,hit=[...projected.current].reverse().find(p=>Math.hypot(x-p.x,y-p.y)<Math.max(p.r+3,6));if(hit)onSelect(hit.index)}drag.current=null}} onPointerCancel={()=>{drag.current=null}} onWheel={e=>{angle.current.zoom=Math.max(.4,Math.min(4,angle.current.zoom*(e.deltaY>0?.92:1.08)));drawRef.current()}}/>
}
