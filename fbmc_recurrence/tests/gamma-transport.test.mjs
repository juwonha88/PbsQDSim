import test from 'node:test';
import assert from 'node:assert/strict';
import {GammaTable,gammaAlpha,gammaMass,gammaCutEv,radiusAt} from '../core/gamma-table.mjs';
import {curvedSegment} from '../core/curved-flight.mjs';
import {HBAR,Q,mat,norm,scale,dot,add,sub} from '../core/fullband-table.mjs';
import {loadMaterial,rng,firstFlight,scatteringChannels} from '../core/fullband.mjs';
import {spadExamples} from '../web/spad-presets.mjs';

const table=new GammaTable(loadMaterial('gaas_n7'));
const unit=v=>scale(v,1/norm(v));
function close(actual,expected,tol=1e-10){assert.ok(Math.abs(actual-expected)<=tol*Math.max(Math.abs(expected),1e-20),actual+' vs '+expected);}
test('S22 Gamma dispersion, Cartesian velocity, DOS including spin normalization and exact shell sampling',()=>{
 for(const E of [.01,.05,.1,.2,.4])for(const axis of [[1,0,0],[1,1,0],[1,1,1],[1,2,3]]){
  const k=scale(unit(axis),Math.sqrt(2*gammaMass*Q*E*(1+gammaAlpha*E))/HBAR);
  const here=table.locate(0,mat(table.inv,k));
  close(here.energy,E);assert.ok(norm(sub(here.velocity,scale(k,HBAR/(gammaMass*(1+2*gammaAlpha*E)))))<1e-7);
  const h=1e-7,states=e=>radiusAt(e)**3/(3*Math.PI**2);
  close(2*table.gammaWeight(E)*table.volume/(2*Math.PI)**3,(states(E+h)-states(E-h))/(2*h),2e-8);
 }
 const random=rng(925);
 for(const E of [.01,.35,.41,.65,1.7]){
  for(let i=0;i<12;i++){const s=table.sample('electron',E,random);close(table.locate(s.band,s.u).energy,E);}
 }
});
test('both joins preserve energy and collar velocities are derivatives of the same surface',()=>{
 const ray=table.rays[53],axis=ray.axis,rc=radiusAt(gammaCutEv);
 const read=(k,du)=>table.locate(0,mat(table.inv,k),du);
 for(const [r,E] of [[rc,.4],[ray.end,ray.ef]])for(const s of [-1,1]){
  const h=read(scale(axis,r*(1+s*1e-10)));close(h.energy,E,2e-8);
 }
 const k=scale(axis,(rc+ray.end)/2),h=read(k);
 const v=[0,1,2].map(i=>{
  const dk=[0,0,0];dk[i]=1000;
  return (read(add(k,dk)).energy-read(sub(k,dk)).energy)*Q/(2000*HBAR);
 });
 assert.ok(norm(sub(h.velocity,v))/norm(v)<1e-7);
});
test('polar scattering rate and angular sampler share the exact inverse-q-squared sphere measure',()=>{
 const E=.01,end=.045,k=radiusAt(E),r=radiusAt(end),u=mat(table.inv,[k,0,0]),random=rng(632);
 const angular=Math.log((k+r)/Math.abs(k-r))/(2*k*r);
 const dos=table.gammaWeight(end)*table.volume/(2*Math.PI)**3;
 const polar=table.polar('electron',0,u,end,{collectPoints:false});
 close(polar.integralJ,dos*angular/Q);
 let mu=0;const n=2000;
 for(let i=0;i<n;i++){const p=table.polar('electron',0,u,end,{random}).points.at(-1);
   const outgoing=mat(table.B,p.u);close(norm(outgoing),r);mu+=outgoing[0]/r;}
 const expected=((k*k+r*r)-1/angular)/(2*k*r);
 assert.ok(Math.abs(mu/n-expected)<.035);
 const channels=scatteringChannels(table,{species:'electron',band:0,u},E,{analyticGamma:true,phonons:true,impactIonization:false});
 assert.ok(channels.some(c=>c.kind==='acoustic'&&c.rate>0));assert.ok(!channels.some(c=>c.kind==='nonpolar'));
});
test('ballistic Gamma particle reaches the known contact time and crosses both joins with energy-work balance',()=>{
 const F=1e7,k=radiusAt(.01),p={...spadExamples().at(-1).input,fieldVpm:F,maxTimeS:4e-12,impactIonization:false,phonons:false};
 const start={species:'electron',band:0,u:mat(table.inv,[k,0,0]),x:0};
 for(const gainEv of [.025,.4,1.6]){
  const f=firstFlight(table,start,{...p,widthM:gainEv/F},rng(1));
  assert.equal(f.status,'exit',f.reason);close(table.locate(0,f.state.u).energy,.01+gainEv,1e-8);
  if(gainEv===.025)close(f.time,(radiusAt(.035)-k)*HBAR/(Q*F),1e-9);
 }
});
test('carrier turning toward a nearby contact is counted before it can reverse',()=>{
 const k=radiusAt(.1),F=1e7,u=mat(table.inv,[-k,0,0]),du=mat(table.inv,[Q*F/HBAR,0,0]);
 const t=curvedSegment(table,{band:0,u,x:1e-9},table.locate(0,u,du),du,F,k*HBAR/(Q*F),0,1e-5,.5,[]);
 assert.equal(t.face,0);close(t.dt,(k-radiusAt(.09))*HBAR/(Q*F),1e-9);
});
test('SPAD seed 44: transverse Gamma state leaves its analytic turning point without a second zero-time crossing',()=>{
 const F=6.7/55e-9;
 const du=mat(table.inv,[Q*F/HBAR,0,0]);
 const state={species:'electron',band:0,u:[-.031175164963272422,-.04255644666895017,.011381281705677745],x:7.980771730060068e-9};
 const here=table.locate(0,state.u,du);
 assert.equal(here.analyticGamma,true);
 const seg=curvedSegment(table,state,here,du,F,here.faceTime,0,55e-9,.05,[.4]);
 assert.ok(seg.dt>1e-19);
 assert.ok(seg.at(seg.dt/2).velocity[0]>0);
 assert.ok(Math.abs(seg.at(seg.dt).energy-here.energy-F*seg.distance(seg.dt))<1e-12);
 assert.equal(seg.face,null);
});
