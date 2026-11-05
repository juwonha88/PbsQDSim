import { fitPairs, runMc } from './device.ts'
import { chynoweth, multiplication } from './physics.ts'

export type PaperPair = {v:number;me:number;mh:number;eligible:boolean;sensitivityM:number}
export function benchmarkPaperPairs(input:PaperPair[],width:number,trainMax:number,trials:number,seed:number) {
  const eligible=input.filter(r=>r.eligible),train=eligible.filter(r=>r.v<=trainMax),test=eligible.filter(r=>r.v>trainMax)
  if(train.length<3||test.length<1)throw new Error('학습 3개 이상, 검증 1개 이상의 전압이 필요합니다.')
  const fit=fitPairs(train,width,'forward'),w=width*1e-9
  const rows=eligible.map(r=>{
    const field=r.v/w,alpha=chynoweth(field,fit.params.aa,fit.params.ba),beta=chynoweth(field,fit.params.ab,fit.params.bb),m=multiplication(alpha,beta,w)
    if(!Number.isFinite(m.electron)||!Number.isFinite(m.hole))return{...r,holdout:r.v>trainMax,predMe:null,predMh:null,relativeMe:null,relativeMh:null,mcMe:null,mcMh:null,seMe:null,seMh:null,algorithmCheck:null}
    let mcMe:number|null=null,mcMh:number|null=null,seMe:number|null=null,seMh:number|null=null,algorithmCheck:boolean|null=null
    if(r.v>trainMax && m.electron<300 && m.hole<300){
      const base={width,trials,seed,coeff:fit.params,deadNm:0,velocityN:1,velocityP:1,cap:100000,field:[{x:0,field},{x:width,field}]}
      const e=runMc({...base,injection:'electron'}),h=runMc({...base,seed:seed+1,injection:'hole'})
      if(e.valid&&h.valid){mcMe=e.mean;mcMh=h.mean;seMe=e.se;seMh=h.se;algorithmCheck=Math.abs(mcMe!-m.electron)<=4*seMe!+1e-10&&Math.abs(mcMh!-m.hole)<=4*seMh!+1e-10}
    }
    return{...r,holdout:r.v>trainMax,predMe:m.electron,predMh:m.hole,relativeMe:(m.electron-r.me)/r.me,relativeMh:(m.hole-r.mh)/r.mh,mcMe,mcMh,seMe,seMh,algorithmCheck}
  })
  const held=rows.filter(r=>r.holdout),valid=held.filter(r=>r.relativeMe!==null&&r.relativeMh!==null)
  return{fit,rows,width,trainMax,trials,seed,trainCount:train.length,testCount:test.length,
    holdoutMapeMe:valid.length===held.length?valid.reduce((s,r)=>s+Math.abs(r.relativeMe!),0)/valid.length:null,
    holdoutMapeMh:valid.length===held.length?valid.reduce((s,r)=>s+Math.abs(r.relativeMh!),0)/valid.length:null,
    invalidPredictions:held.length-valid.length,
    status:'Uniform-field local Chynoweth approximation; fit only training voltages; MC validates numerical branching, not mechanism. Nominal width is conditional; no transient or full Atlas reproduction.'}
}
