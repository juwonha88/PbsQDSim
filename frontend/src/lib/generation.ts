export type GenerationPoint={x:number;weight:number}
export function generationDistribution(width:number,profile?:GenerationPoint[]){
 const points=profile??[{x:0,weight:1},{x:width,weight:1}]
 if(!Number.isFinite(width)||width<=0||points.length<2||points.some((p,i)=>!Number.isFinite(p.x)||!Number.isFinite(p.weight)||p.weight<0||(i>0&&p.x<=points[i-1].x))||points[0].x!==0||Math.abs(points.at(-1)!.x-width)>1e-6)throw new Error('Generation profile needs nonnegative weights spanning 0..W (nm)')
 const areas=[0];for(let i=1;i<points.length;i++)areas.push(areas[i-1]+(points[i].x-points[i-1].x)*(points[i].weight+points[i-1].weight)/2)
 const total=areas.at(-1)!;if(!(total>0))throw new Error('Generation profile integral must be positive')
 const integral=(x:number)=>{const xx=Math.max(0,Math.min(width,x));let i=0;while(i<points.length-2&&points[i+1].x<xx)i++;const a=points[i],b=points[i+1],dx=xx-a.x;return areas[i]+a.weight*dx+.5*(b.weight-a.weight)/(b.x-a.x)*dx*dx}
 const sample=(u:number)=>{if(!Number.isFinite(u)||u<0||u>=1)throw new Error('Sample must be in [0,1)');const target=u*total;let lo=0,hi=width;for(let i=0;i<48;i++){const mid=(lo+hi)/2;if(integral(mid)<target)lo=mid;else hi=mid}return(lo+hi)/2}
 const weightAt=(x:number)=>{let i=0;while(i<points.length-2&&points[i+1].x<x)i++;const a=points[i],b=points[i+1];return(a.weight+(b.weight-a.weight)*(x-a.x)/(b.x-a.x))*width/total}
 return{total,integral,sample,weightAt,cellWeights:(n:number)=>Array.from({length:n},(_,i)=>(integral((i+1)*width/n)-integral(i*width/n))/total*n)}
}
