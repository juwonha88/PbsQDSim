// Conditional homojunction depletion/local-gain closure; not a replacement for the paper's TCAD deck.
// Reported inputs: OE 31 (2023) 33141–33149 Eqs.2/3 and Fig.1. Explicit C(0) calibration + contact limits.
import {finite,coefficientParameters,coefficient,grid} from './local.mjs';
const Q=1.602176634e-19,EPS0=8.8541878128e-12;
function phi1(x){return Math.abs(x)<1e-5?1+x/2+x*x/6+x**3/24+x**4/120:Math.expm1(x)/x;}
export function localCellGains(widths,alpha,beta){
 if(!Array.isArray(widths)||!widths.length||alpha.length!==widths.length||beta.length!==widths.length)throw Error('cell widths / alpha / beta length mismatch');
 let total=0;for(let i=0;i<widths.length;i++){finite(widths[i],'cell width',0,false);finite(alpha[i],'alpha');finite(beta[i],'beta');total+=(alpha[i]-beta[i])*widths[i];}
 const reverse=total<0;let A=1,B=0;
 for(let j=0;j<widths.length;j++){const i=reverse?widths.length-1-j:j,a=reverse?beta[i]:alpha[i],b=reverse?alpha[i]:beta[i],z=(a-b)*widths[i],e=Math.exp(z);A=e*A;B=e*B+b*widths[i]*phi1(z);if(!Number.isFinite(A)||!Number.isFinite(B))return{Me:null,Mh:null,status:'numerical_limit'};}
 const d=1-B;if(d<=0)return{Me:null,Mh:null,status:'breakdown'};
 const Me=reverse?1/d:A/d,Mh=reverse?A/d:1/d;
 if(!Number.isFinite(Me)||!Number.isFinite(Mh))return{Me:null,Mh:null,status:'numerical_limit'};
 return{Me,Mh,status:'ok',feedback:B};
}
export function depletionState(p,voltage){
 const eps=p.epsilonRelative*EPS0,N=p.backgroundDopingM3,Na=p.pCladdingDopingM3,Nd=p.nCladdingDopingM3,W=p.widthM;
 let builtIn;
 if(p.boundaryMode==='specified_built_in'&&p.capacitanceAtZeroF!==undefined||p.boundaryMode==='zero_bias_capacitance'&&p.builtInVoltageV!==undefined)throw Error('boundaryMode: capacitanceAtZeroF / builtInVoltageV cannot both be supplied');
 if(p.boundaryMode==='specified_built_in')builtIn=finite(p.builtInVoltageV,'builtInVoltageV',0,false);
 else if(p.boundaryMode==='zero_bias_capacitance'){
  const D=eps*finite(p.junctionAreaM2,'junctionAreaM2',0,false)/finite(p.capacitanceAtZeroF,'capacitanceAtZeroF',0,false),ratio=N/Nd;
  if(D/(1+ratio)>=W)throw Error('capacitanceAtZeroF: zero-bias calibration requires partially depleted i region');
  builtIn=Q*N*D*D/(2*eps*(1+ratio));
 }else throw Error('boundaryMode must be explicit');
 const U=finite(voltage,'reverse voltage')+builtIn,limit=Q*N*W*W/(2*eps)*(1+N/Nd);
 let lp=0,ln,d;
 if(U<=limit){d=Math.sqrt(2*eps*U/(Q*N*(1+N/Nd)));ln=N*d/Nd;}
 else{d=W;const a=Na+Na*Na/Nd,b=2*Na*W+2*Na*N*W/Nd,c=N*W*W+(N*W)**2/Nd-2*eps*U/Q;lp=-2*c/(b+Math.sqrt(b*b-4*a*c));ln=(Na*lp+N*W)/Nd;}
 if(lp>=p.pCladdingWidthM||ln>=p.nCladdingWidthM)return{status:'depletion_exits_supplied_cladding',builtIn,lp,ln,d};
 const left=d<W?W-d:-lp,right=W+ln,length=right-left;
 const profile=[];if(lp>0)profile.push({x:left,field:0},{x:0,field:Q*Na*lp/eps});else profile.push({x:left,field:0});
 const peak=Q*(Na*lp+N*d)/eps;profile.push({x:W,field:peak},{x:right,field:0});
 return{status:'ok',builtIn,lp,ln,d,left,right,length,profile,peak,totalPotential:U,capacitanceF:eps*p.junctionAreaM2/length};
}
function lawAt(regions,E){const r=regions.find((r,i)=>E>=r.fieldMin&&(E<r.fieldMax||i===regions.length-1&&E<=r.fieldMax));if(!r)throw Error('ionization_field_out_of_range');return[coefficient(E,r.electron),coefficient(E,r.hole)];}
function gain(p,s,regions,n){
 if(s.peak>regions.at(-1).fieldMax||s.profile.some(k=>k.field<regions[0].fieldMin))throw Error('ionization_field_out_of_range');
 const knots=new Set(s.profile.map(k=>k.x));for(let i=1;i<n;i++)knots.add(s.left+s.length*i/n);
 for(let i=1;i<s.profile.length;i++){const a=s.profile[i-1],b=s.profile[i];for(const r of regions){const t=(r.fieldMin-a.field)/(b.field-a.field);if(t>0&&t<1)knots.add(a.x+t*(b.x-a.x));}}
 const x=[...knots].sort((a,b)=>a-b),h=[],alpha=[],beta=[];
 for(let i=1;i<x.length;i++){const mid=(x[i-1]+x[i])/2;let j=1;while(s.profile[j].x<mid)j++;const a=s.profile[j-1],b=s.profile[j],E=a.field+(b.field-a.field)*(mid-a.x)/(b.x-a.x);const [ae,bh]=lawAt(regions,E);h.push(x[i]-x[i-1]);alpha.push(ae);beta.push(bh);}
 return localCellGains(h,alpha,beta);
}
function ratioHyperbolic(x,t,L,boundary){if(t<=0)return 1;const z=x/L,T=t/L;if(T<1e-6)return boundary==='absorbing'?x/t:1;return Math.exp(z-T)*(boundary==='absorbing'?-Math.expm1(-2*z):2+Math.expm1(-2*z))/(boundary==='absorbing'?-Math.expm1(-2*T):2+Math.expm1(-2*T));}
function simpson(f,a,b,n){if(b<=a)return 0;let sum=f(a)+f(b);for(let i=1;i<n;i++)sum+=(i%2?4:2)*f(a+(b-a)*i/n);return sum*(b-a)/(3*n);}
export function primaryCollection(p,s,n){
 const front=p.injection==='electron'?p.pCladdingWidthM:p.nCladdingWidthM,back=p.injection==='electron'?p.nCladdingWidthM:p.pCladdingWidthM,T=front+p.widthM+back;
 const start=p.injection==='electron'?front+s.left:front-s.ln,end=p.injection==='electron'?front+s.right:front+s.d+s.lp;
 const Lf=p.injection==='electron'?p.electronDiffusionLengthM:p.holeDiffusionLengthM,Lb=p.injection==='electron'?p.holeDiffusionLengthM:p.electronDiffusionLengthM,g=p.absorptionMInv;
 const G=x=>g*Math.exp(-g*x);
 return simpson(x=>G(x)*ratioHyperbolic(x,start,Lf,p.frontBoundary),0,start,n)+simpson(G,start,end,n)+simpson(x=>G(x)*ratioHyperbolic(T-x,T-end,Lb,p.backBoundary),end,T,n);
}
function checkedCollection(p,s,n,tolerance){
 const coarse=primaryCollection(p,s,n),fine=primaryCollection(p,s,2*n),change=fine===0?(coarse===0?0:Infinity):Math.abs(fine-coarse)/fine;
 return{value:fine,change,valid:Number.isFinite(fine)&&fine>=0&&fine<=1+1e-12&&change<=tolerance};
}
export function runDepletionApd(input){
 if(input.model!=='depletion_apd')throw Error('model must be depletion_apd');
 if(!['photocurrent','gain','gain_minus_one'].includes(input.observable))throw Error('observable invalid');
 for(const k of ['xMin','xMax','yMin','yMax'])finite(input.plot?.[k],'plot.'+k,-Infinity);
 if(input.plot.xMin>=input.plot.xMax||input.plot.yMin>=input.plot.yMax||input.plot.logX&&input.plot.xMin<=0||input.plot.logY&&input.plot.yMin<=0)throw Error('plot: invalid ranges or nonpositive logarithmic axis');
 const voltages=grid(input.voltageMin,input.voltageMax,input.points),n=input.gridCells,m=input.collectionIntervals,photo=input.observable==='photocurrent';
 if(!photo&&(input.collectionIntervals!==undefined||input.collectionTolerance!==undefined))throw Error('collectionIntervals: collection controls are inactive in gain-only mode');
 finite(input.gridTolerance,'gridTolerance',0,false);
 if(photo)finite(input.collectionTolerance,'collectionTolerance',0,false);
 if(!Number.isInteger(n)||n<20||n>2000||photo&&(!Number.isInteger(m)||m<8||m>1024||m%2))throw Error('gridCells 20–2000; collectionIntervals even 8–1024 for photocurrent');
 if(!Array.isArray(input.branches)||!input.branches.length||input.branches.length>8||n*input.points*input.branches.length>2000000)throw Error('branches / total grid work limit');
 if(!Array.isArray(input.coefficientRegions)||!input.coefficientRegions.length||input.coefficientRegions.length>8)throw Error('coefficientRegions: 1–8 ranges required');
 const regions=input.coefficientRegions.map((r,i)=>{finite(r.fieldMin,`coefficientRegions.${i}.fieldMin`);finite(r.fieldMax,`coefficientRegions.${i}.fieldMax`,r.fieldMin,false);if(i&&r.fieldMin!==input.coefficientRegions[i-1].fieldMax)throw Error('coefficientRegions: ranges must be contiguous, ordered and nonoverlapping');return{...r,electron:coefficientParameters(r.electron,'electron'),hole:coefficientParameters(r.hole,'hole')};});
 const series=[],details=[],trace=[],names=new Set();let incomplete=false;
 for(const[index,p]of input.branches.entries()){
  if(!p.name||names.has(p.name))throw Error(`branches.${index}.name: duplicate or blank branch name`);names.add(p.name);
  if(!photo&&['absorptionMInv','electronDiffusionLengthM','holeDiffusionLengthM','frontBoundary','backBoundary','measuredPhotocurrentAtZeroA'].some(k=>p[k]!==undefined))throw Error(p.name+': collection fields are inactive in gain-only mode');
  for(const k of ['epsilonRelative','backgroundDopingM3','pCladdingDopingM3','nCladdingDopingM3','widthM','pCladdingWidthM','nCladdingWidthM','junctionAreaM2',...(photo?['absorptionMInv','electronDiffusionLengthM','holeDiffusionLengthM','measuredPhotocurrentAtZeroA']:[])])finite(p[k],`branches.${index}.${k}`,0,false);
  if(!['electron','hole'].includes(p.injection)||photo&&(!['absorbing','reflecting'].includes(p.frontBoundary)||!['absorbing','reflecting'].includes(p.backBoundary)))throw Error('injection / explicit contact boundary required');
  const s0=depletionState(p,0);if(s0.status!=='ok')throw Error(p.name+': invalid zero-bias depletion');const cCheck=photo?checkedCollection(p,s0,m,input.collectionTolerance):null,c0=cCheck?.value??null;if(photo&&(!cCheck.valid||!(c0>0)))throw Error('collectionIntervals: zero-bias collection unresolved; refine quadrature');const g0=gain(p,s0,regions,2*n),coarse0=gain(p,s0,regions,n),M0=p.injection==='electron'?g0.Me:g0.Mh,M0coarse=p.injection==='electron'?coarse0.Me:coarse0.Mh;if(M0===null||M0coarse===null||Math.abs(M0-M0coarse)/M0>input.gridTolerance)throw Error('gridCells: zero-bias gain calibration unresolved; refine grid');
  const rows=voltages.map(voltage=>{
   const s=depletionState(p,voltage);if(s.status!=='ok'){incomplete=true;return{voltage,Me:null,Mh:null,M:null,primaryCurrentA:null,photocurrentA:null,status:s.status};}
   const checked=photo?checkedCollection(p,s,m,input.collectionTolerance):null;if(photo&&!checked.valid){incomplete=true;return{voltage,M:null,primaryCurrentA:null,photocurrentA:null,status:'collection_not_converged'};}const collected=checked?.value??null,primaryCurrentA=photo?p.measuredPhotocurrentAtZeroA/M0*collected/c0:null;
   let g,fine;try{g=gain(p,s,regions,n);fine=gain(p,s,regions,2*n);}catch(e){if(e.message!=='ionization_field_out_of_range')throw e;incomplete=true;return{voltage,M:null,primaryCurrentA,photocurrentA:null,status:e.message,peakField:s.peak};}
   let M=p.injection==='electron'?fine.Me:fine.Mh,coarse=p.injection==='electron'?g.Me:g.Mh,status=fine.status;
   const relativeGridChange=M!==null&&coarse!==null?Math.abs(M-coarse)/M:null;
   if(M!==null&&(coarse===null||relativeGridChange>input.gridTolerance)){status='grid_not_converged';M=null;}
   if(M===null)incomplete=true;
   return{voltage,Me:fine.Me,Mh:fine.Mh,M,primaryCurrentA,photocurrentA:!photo||M===null?null:primaryCurrentA*M,relativeGridChange,status,builtInVoltageV:s.builtIn,capacitanceF:s.capacitanceF,depletedWeakWidthM:s.d,pDepletionM:s.lp,nDepletionM:s.ln,peakField:s.peak};
  });
  details.push({name:p.name,calibration:{builtInVoltageV:s0.builtIn,collectionAtZero:c0,gainAtZero:M0,sourcePhotocurrentAtZeroA:p.measuredPhotocurrentAtZeroA},rows});
  const add=(label,key)=>series.push({label,rows:rows.map(r=>({x:r.voltage,y:key==='minusOne'?r.M===null?null:r.M-1:r[key]}))});
  if(input.observable==='photocurrent'){add(p.name+' photocurrent (conditional)','photocurrentA');add(p.name+' primary (conditional)','primaryCurrentA');}else add(p.name+(input.observable==='gain_minus_one'?' M-1':' M'),'gain_minus_one'===input.observable?'minusOne':'M');
  trace.push({label:p.name+' electrostatic boundary',formula:p.boundaryMode==='zero_bias_capacitance'?'Ubi=q N (epsilon A/C0)^2/[2 epsilon (1+N/Nd)]':'Ubi = specified built-in voltage',value:s0.builtIn,unit:'V',note:p.boundaryMode==='zero_bias_capacitance'?'Conditional zero-bias C-V anchor, not an explicitly reported built-in voltage.':'User specified built-in voltage.'},{label:p.name+' collection and calibration',formula:'Iprimary(V)=Iphoto(0)/M(0) * eta(V)/eta(0); Iphoto=Iprimary*M',value:c0,unit:'1',note:'Low-injection diffusion, ideal absorbing/reflecting contact limits, complete depletion collection, pure boundary injection; not original TCAD.'});
 }
 return{model:'depletion_apd',input:structuredClone(input),status:incomplete?'conditional_partial':'conditional_computed',plot:structuredClone(input.plot),series,details,trace,assumptions:['Conditional abrupt homojunction depletion model with uniform fully ionized p background and equal layer permittivity.','Finite p/n cladding depletion; no band offset, mobile-charge feedback or series resistance.','Local no-dead-space gain with piecewise source coefficients, split at coefficient boundaries and grid refinement.','Diffusion lengths and ideal contact limits specify collection; no fabricated mobility/lifetime or absolute optical power.','Absolute photocurrent amplitude calibrated at source V=0, not an independent optical-power prediction.','Photocurrent multiplies the collected primary by pure boundary-injection gain; position-dependent gain of pairs born inside depletion is not integrated. More than 99% front generation does not guarantee more than 99% front-collected contribution.','C0 anchoring does not validate the whole C-V curve. Labels must not claim full paper reproduction.']};
}
