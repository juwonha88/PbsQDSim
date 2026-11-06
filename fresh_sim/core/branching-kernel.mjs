// First-moment branching/reward algebra. No material laws in this module.
import {solveLinear} from './nonlocal.mjs';
export function number(value,path,min=0,strict=false){if(typeof value!=='number'||!Number.isFinite(value)||(strict?value<=min:value<min))throw Error(`${path}: ${min}${strict?' 초과':' 이상'}의 유한한 숫자가 필요합니다.`);return value;}
export function integer(value,path,min,max){if(!Number.isInteger(value)||value<min||value>max)throw Error(`${path}: ${min}..${max} 정수가 필요합니다.`);return value;}
export const relative=(a,b)=>Math.abs(a-b)/Math.max(1,Math.abs(b));
export function advance(rows,rhs,values){return rows.map((row,i)=>rhs[i]+row.reduce((s,t)=>s+t.weight*values[t.to],0));}
export function residual(rows,rhs,values){const next=advance(rows,rhs,values);return Math.max(...next.map((v,i)=>relative(v,values[i])));}
export function iterate(rows,rhs,initial,options,{onStep=()=>{}}={}){
  const maxIterations=integer(options.maxIterations,'maxIterations',1,20000),tol=number(options.iterationTolerance,'iterationTolerance',0,true),rtol=number(options.residualTolerance,'residualTolerance',0,true);
  let values=[...initial],status='iteration_limit',change=null,steps=0;
  const operationsPerStep=rows.reduce((s,row)=>s+row.length,0);
  onStep(0,values,{relativeChange:null,residual:residual(rows,rhs,values)});
  for(let step=1;step<=maxIterations;step++){
    if(operationsPerStep*step>6e7){status='iteration_work_limit';break;}
    const next=advance(rows,rhs,values);if(next.some(v=>!Number.isFinite(v)||Math.abs(v)>1e100)){status='overflow_without_convergence';break;}
    change=Math.max(...next.map((v,i)=>relative(v,values[i])));values=next;steps=step;
    const r=residual(rows,rhs,values);onStep(step,values,{relativeChange:change,residual:r});
    if(change<=tol&&r<=rtol){status='converged';break;}
  }
  return {status,values:status==='converged'?values:null,lastValues:values,steps,relativeChange:change,residual:residual(rows,rhs,values)};
}
export function expectedSystem(rows,rhs){
  const n=rows.length,matrix=Array.from({length:n},(_,i)=>{const r=Array(n).fill(0);r[i]=1;for(const t of rows[i])r[t.to]-=t.weight;return r;});
  return solveLinear(matrix,rhs);
}
export function reachable(rows,source){
  const seen=new Set(source.filter(s=>s.weight>0).map(s=>s.to)),queue=[...seen];
  for(let i=0;i<queue.length;i++)for(const t of rows[queue[i]]??[])if(t.weight>0&&!seen.has(t.to)){seen.add(t.to);queue.push(t.to);}
  return [...seen].sort((a,b)=>a-b);
}
export function moments(values){
  if(!values.length)return null;const mean=values.reduce((a,b)=>a+b,0)/values.length,variance=values.length>1?values.reduce((a,b)=>a+(b-mean)**2,0)/(values.length-1):null;
  return {mean,standardError:variance===null?null:Math.sqrt(variance/values.length),sampleVariance:variance,trials:values.length};
}
