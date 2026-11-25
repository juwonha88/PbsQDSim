import {add,scale} from './fullband-table.mjs';

// Uniform field and a single smooth k segment. x displacement follows
// dE_eV/dx = signedField. Resolve turning points and real-space faces before
// deciding whether a sampled collision happened inside the device.
export function curvedSegment(table,state,here,du,signedField,maxDt,left,right,maxEnergyStepEv,thresholds){
  const at=t=>table.locate(state.band,add(state.u,scale(du,t)),du);
  const start=here.energy,v0=here.velocity[0];
  function distance(t){
    if(!signedField)return v0*t;
    const end=at(t);
    const difference=end.energy-start;
    if(Math.abs(difference)>32*Number.EPSILON*Math.max(start,end.energy,1e-12))return difference/signedField;
    return t*(v0+4*at(t/2).velocity[0]+end.velocity[0])/6;
  }
  function firstTime(dt,predicate){
    let low=0,high=dt;
    for(let i=0;i<48;i++){const mid=(low+high)/2;if(predicate(mid))high=mid;else low=mid;}
    return high;
  }
  maxDt=Math.min(maxDt,here.faceTime);
  let dt=maxDt;
  if(signedField){
    const transformEnd=at(dt),mid=at(dt/2);
    // At a tetrahedral face the outgoing derivative may jump. Inspect the
    // interior limit when testing for a smooth turning point.
    // GammaTable already bounds an analytic Kane flight at k·dk = 0.
    // Re-bisecting a roundoff-sized velocity there can produce a zero step.
    if(!here.analyticGamma){
      const near=at(dt*(1-1e-9)),sign=Math.sign(v0||mid.velocity[0]);
      for(const [t,probe] of [[dt/2,mid],[dt*(1-1e-9),near]]){
        if(sign*probe.velocity[0]<0){dt=firstTime(t,s=>sign*at(s).velocity[0]<=0);break;}
      }
    }
    const delta=(dt===maxDt?transformEnd:at(dt)).energy-start;
    let limit=maxEnergyStepEv;
    for(const E of thresholds){const gap=(E-start)*Math.sign(delta);if(gap>1e-10)limit=Math.min(limit,gap);}
    if(Math.abs(delta)>limit)dt=firstTime(dt,s=>Math.abs(at(s).energy-start)>=limit);
  }
  const endX=state.x+distance(dt);
  let face=null;
  if(endX<=left&&endX<state.x)face=left;
  if(endX>=right&&endX>state.x)face=right;
  if(face!==null)dt=firstTime(dt,t=>face===left?state.x+distance(t)<=face:state.x+distance(t)>=face);
  return {dt,face,distance,at};
}
