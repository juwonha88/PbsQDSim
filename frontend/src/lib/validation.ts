import {simplex} from './device.ts'
import {solveContactSteady,runTransient,defaultContact} from './transient.ts'
import type {ContactTransport,TransientInput} from './transient.ts'
export type JointRow={v:number;dark:number;light:number;temperature:number;width:number;generation:number;holdout?:number;sigmaDark?:number;sigmaLight?:number}
export type Parameter={key:string;min:number;max:number;log:boolean}
export type JointInput={device:ContactTransport;rows:JointRow[];lowVoltage:number;background:Parameter[];ionization:Parameter[];noise:number;relativeError:number;iterations:number}
const backgroundKeys=['nt','mun','mup','cn','cp','trapEnergy','barrierLeft','barrierRight','pfN','pfP','recombination','activationN','activationP']
export const defaultJoint={lowVoltage:1,background:[{key:'nt',min:1e10,max:1e15,log:true}],ionization:[{key:'aa',min:1e4,max:1e7,log:true}],noise:1e-9,relativeError:.05,iterations:100}
export function jointExample(){
 const truth={...defaultContact,nodes:15,nt:3e12,coeff:{...defaultContact.coeff,aa:1e6}}
 const rows:JointRow[]=[.5,.8,1,3,5,7,9,6].map((v,i)=>{const temperature=[280,300,320][i%3],width=[600,800,1000][i%3],generation=[1e17,1e18,3e18][i%3],p={...truth,voltage:v,temperature,width,generation},dark=solveContactSteady({...p,generation:0,ii:v>1}),light=solveContactSteady({...p,ii:v>1});if(!dark.converged||!light.converged)throw new Error('Synthetic example did not converge');return{v,dark:dark.current/1e4,light:light.current/1e4,temperature,width,generation,holdout:i===7?1:0}})
 return{rows,device:{...truth,nt:1e13,coeff:{...truth.coeff,aa:3e6}},source:'Synthetic numerical verification; not client measurements'}
}
function apply(p:ContactTransport,parameters:Parameter[],x:number[],ii=false){let result={...p,coeff:{...p.coeff}};parameters.forEach((a,i)=>{const v=a.log?Math.exp(x[i]):x[i];if(ii)result.coeff={...result.coeff,[a.key]:v};else result={...result,[a.key]:v}});return result}
function inverse(a:number[][]){
 const n=a.length,aug=a.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>i===j?1:0)]),scale=Math.max(...a.flat().map(Math.abs),1e-300)
 for(let i=0;i<n;i++){let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(aug[j][i])>Math.abs(aug[pivot][i]))pivot=j
  if(Math.abs(aug[pivot][i])<scale*1e-10)return null
  ;[aug[i],aug[pivot]]=[aug[pivot],aug[i]];const d=aug[i][i];aug[i]=aug[i].map(v=>v/d);for(let j=0;j<n;j++)if(j!==i){const k=aug[j][i];aug[j]=aug[j].map((v,c)=>v-k*aug[i][c])}
 }
 return aug.map(r=>r.slice(n))
}
function localUncertainty(parameters:Parameter[],x:number[],predict:(x:number[])=>number[],observations:number[],sigmas:number[]){
 if(!parameters.length)return{identifiable:true,condition:1,intervals:[],correlation:[],fisher:[],covariance:[] as number[][]|null,coordinates:[],parameterKeys:[],degreesOfFreedom:observations.length,method:'No free parameters'}
 const n=x.length,columns=x.map((v,i)=>{const spec=parameters[i],lo=spec.log?Math.log(spec.min):spec.min,hi=spec.log?Math.log(spec.max):spec.max,h=Math.max(1e-6,Math.min((hi-lo)*1e-4,1e-3)),a=[...x],b=[...x];a[i]=Math.max(lo,v-h);b[i]=Math.min(hi,v+h);const pa=predict(a),pb=predict(b);return pa.map((v,k)=>(pb[k]-v)/(b[i]-a[i])/sigmas[k])})
 const fisher=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>columns[i].reduce((s,v,k)=>s+v*columns[j][k],0))),cov=inverse(fisher),norm=(a:number[][])=>Math.max(...a.map(r=>r.reduce((s,v)=>s+Math.abs(v),0)))
 const condition=cov?norm(fisher)*norm(cov):Infinity,fullRank=!!cov&&condition<1e10&&observations.length>n
 const intervals=parameters.map((p,i)=>{const value=p.log?Math.exp(x[i]):x[i],sigma=cov&&cov[i][i]>=0?Math.sqrt(cov[i][i]):null,lo=p.log?Math.log(p.min):p.min,hi=p.log?Math.log(p.max):p.max,boundary=x[i]-lo<(hi-lo)*.01||hi-x[i]<(hi-lo)*.01
  return{key:p.key,value,lower95:fullRank&&!boundary&&sigma!==null?(p.log?Math.exp(x[i]-1.96*sigma):x[i]-1.96*sigma):null,upper95:fullRank&&!boundary&&sigma!==null?(p.log?Math.exp(x[i]+1.96*sigma):x[i]+1.96*sigma):null,boundary,intervalBeyondBounds:sigma===null||x[i]-1.96*sigma<lo||x[i]+1.96*sigma>hi}
 })
 return{identifiable:fullRank&&!intervals.some(v=>v.boundary||v.intervalBeyondBounds),fullRank,condition:Number.isFinite(condition)?condition:null,intervals,fisher,covariance:cov,coordinates:x,parameterKeys:parameters.map(v=>v.key),correlation:cov?cov.map((r,i)=>r.map((v,j)=>v/Math.sqrt(cov[i][i]*cov[j][j]))):[],degreesOfFreedom:observations.length-n,method:'Local Jacobian/Fisher 95% normal approximation; supplied independent Gaussian errors; stage-conditional, no global uniqueness claim or background-error propagation into II stage'}
}
export function jointTransportFit(p:JointInput){
 if(!p.rows.length||p.rows.length>100||p.lowVoltage<=0||p.noise<=0||p.relativeError<0||!Number.isInteger(p.iterations)||p.iterations<10||p.iterations>500)throw new Error('Invalid joint fit limits')
 for(const r of p.rows)if(![r.v,r.dark,r.light,r.temperature,r.width,r.generation].every(Number.isFinite)||r.temperature<50||r.width<=0||r.generation<=0||(r.holdout!==undefined&&![0,1].includes(r.holdout))||[r.sigmaDark,r.sigmaLight].some(v=>v!==undefined&&(!Number.isFinite(v)||v<=0)))throw new Error('Each joint row requires V,Jdark,Jlight,T,W_nm,G and valid optional sigma/holdout')
 for(const [list,keys] of [[p.background,backgroundKeys],[p.ionization,['aa','ba','ab','bb']]] as [Parameter[],string[]][]){if(list.length>5||new Set(list.map(v=>v.key)).size!==list.length||list.some(v=>!keys.includes(v.key)||typeof v.log!=='boolean'||!Number.isFinite(v.min)||!Number.isFinite(v.max)||v.min>=v.max||(v.log&&v.min<=0)))throw new Error('Invalid fit parameter bounds')}
 const low=p.rows.filter(r=>!r.holdout&&Math.abs(r.v)<=p.lowVoltage),high=p.rows.filter(r=>!r.holdout&&Math.abs(r.v)>p.lowVoltage)
 if(low.length<Math.max(2,p.background.length+1)||high.length<Math.max(2,p.ionization.length+1))throw new Error('Enough low- and high-voltage training rows are required separately')
 const evaluate=(device:ContactTransport,ii:boolean,rows:JointRow[])=>rows.map(r=>{const d={...device,voltage:Math.abs(r.v),temperature:r.temperature,width:r.width,generation:r.generation,generationProfile:device.generationProfile?.map(v=>({...v,x:v.x*r.width/device.width}))},dark=solveContactSteady({...d,generation:0,ii}),light=solveContactSteady({...d,ii});if(!dark.converged||!light.converged)throw new Error('Joint PDD failed residual/convergence checks');return{...r,predDark:dark.current/1e4,predLight:light.current/1e4}})
 const fit=(parameters:Parameter[],device:ContactTransport,ii:boolean,rows:JointRow[])=>{
  const observations=rows.flatMap(r=>[r.dark,r.light]),sigmas=rows.flatMap(r=>[r.sigmaDark??Math.max(p.noise,p.relativeError*Math.abs(r.dark)),r.sigmaLight??Math.max(p.noise,p.relativeError*Math.abs(r.light))])
  const predict=(x:number[])=>evaluate(apply(device,parameters,x,ii),ii,rows).flatMap(r=>[r.predDark,r.predLight])
  const loss=(x:number[])=>{if(x.some((v,i)=>!Number.isFinite(v)||v<(parameters[i].log?Math.log(parameters[i].min):parameters[i].min)||v>(parameters[i].log?Math.log(parameters[i].max):parameters[i].max)))return 1e90;try{return predict(x).reduce((s,v,i)=>s+((v-observations[i])/sigmas[i])**2,0)}catch{return 1e90}}
  const start=parameters.map(a=>{const v=ii?device.coeff[a.key as keyof typeof device.coeff]:(device as unknown as Record<string,number>)[a.key];const value=Number.isFinite(v)?Math.max(a.min,Math.min(a.max,v)):a.log?Math.sqrt(a.min*a.max):(a.min+a.max)/2;return a.log?Math.log(value):value})
  let initial=start,best=loss(start);for(const fraction of [.2,.5,.8]){const x=parameters.map(a=>a.log?Math.log(a.min)+fraction*Math.log(a.max/a.min):a.min+fraction*(a.max-a.min)),score=loss(x);if(score<best){initial=x;best=score}}
  const result=parameters.length?simplex(loss,initial,p.iterations):{x:[],f:loss([]),terminated:true,iterations:0};if(result.f>=1e80)throw new Error('No converged fit within parameter bounds')
  const fitted={...apply(device,parameters,result.x,ii),ii},uncertainty=localUncertainty(parameters,result.x,predict,observations,sigmas)
  return{device:fitted,chiSquare:result.f,terminated:result.terminated,iterations:result.iterations,uncertainty}
 }
 const background=fit(p.background,p.device,false,low),ionization=fit(p.ionization,background.device,true,high)
 const withoutII=evaluate(background.device,false,p.rows),withII=evaluate(ionization.device,true,p.rows)
 const score=(rows:typeof withII)=>rows.reduce((s,r)=>s+((r.predDark-r.dark)/(r.sigmaDark??Math.max(p.noise,p.relativeError*Math.abs(r.dark))))**2+((r.predLight-r.light)/(r.sigmaLight??Math.max(p.noise,p.relativeError*Math.abs(r.light))))**2,0)
 return{background,ionization,withoutII,withII,highVoltageScores:{withoutII:score(withoutII.filter(r=>Math.abs(r.v)>p.lowVoltage&&!r.holdout)),withII:score(withII.filter(r=>Math.abs(r.v)>p.lowVoltage&&!r.holdout))},holdoutScores:{withoutII:withII.some(r=>r.holdout)?score(withoutII.filter(r=>r.holdout)):null,withII:withII.some(r=>r.holdout)?score(withII.filter(r=>r.holdout)):null},coverage:{temperatures:[...new Set(p.rows.map(r=>r.temperature))],widths:[...new Set(p.rows.map(r=>r.width))],generationRates:[...new Set(p.rows.map(r=>r.generation))]},inputs:p,notes:'Low-voltage background frozen identically for both models; II parameters fit only to high-voltage training rows. Uncertainty is local and stage conditional.'}
}
export type GridInput={mode:'steady'|'transient';input:TransientInput;tolerance:number;maxNodes:number}
export function automaticGrid(p:GridInput){
 if(!['steady','transient'].includes(p.mode)||!Number.isFinite(p.tolerance)||p.tolerance<=0||!Number.isInteger(p.maxNodes)||p.maxNodes>151||p.maxNodes<=p.input.device.nodes)throw new Error('Refined grid limit must exceed initial cells and be at most 151')
 const records:{nodes:number;currentOrGain:number;equationResidual:number;change:number|null;profileChange:number|null}[]=[]
 type GridResult=ReturnType<typeof solveContactSteady>|ReturnType<typeof runTransient>
 let previous:GridResult|null=null,last:GridResult|null=null
 for(let nodes=p.input.device.nodes;;nodes=Math.min(p.maxNodes,nodes*2)){
  const device={...p.input.device,nodes},result=p.mode==='steady'?solveContactSteady(device):runTransient({...p.input,device})
  if('converged' in result&&!result.converged)throw new Error('Grid solve failed equation residual checks')
  const profile='profile' in result?result.profile:result.finalProfile,value='current' in result?result.current:result.windowGain??0
  let change:number|null=null,profileChange:number|null=null
  if(previous){const pv='current' in previous?previous.current:previous.windowGain??0,pp='profile' in previous?previous.profile:previous.finalProfile;change=Math.abs(value-pv)/Math.max(Math.abs(value),Math.abs(pv),1e-12)
   const interp=(x:number)=>{let i=0;while(i<profile.length-2&&profile[i+1].x<x)i++;const a=profile[i],b=profile[i+1];return a.potential+(b.potential-a.potential)*(x-a.x)/(b.x-a.x)}
   profileChange=Math.max(...pp.map(r=>Math.abs(interp(r.x)-r.potential)))/Math.max(.025,Math.abs(device.voltage))
   if('rows' in previous&&'rows' in result){const a=previous.rows,b=result.rows,scale=Math.max(...b.map(r=>Math.abs(r.current)),1e-15);change=Math.max(change,...a.map((r,i)=>Math.abs(r.current-b[i].current)/scale))}
  }
  const residual='residual' in result?Math.max(result.residual.poisson,result.residual.electron,result.residual.hole,result.residual.trap):result.equationResidual
  records.push({nodes,currentOrGain:value,equationResidual:residual,change,profileChange});last=result
  if(previous&&change!==null&&profileChange!==null&&change<p.tolerance&&profileChange<p.tolerance)return{passed:true,records,result:last,inputs:p}
  if(nodes===p.maxNodes)break;previous=result
 }
 return{passed:false,records,result:last,inputs:p}
}
