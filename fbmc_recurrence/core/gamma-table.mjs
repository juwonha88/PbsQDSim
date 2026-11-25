import {FullBandTable,Q,HBAR,mat,scale,add,sub,dot,cross,norm} from './fullband-table.mjs';

// Dolgos thesis S22 Table B.1 (GaAs); S14 II.A sets the analytic boundary.
export const gammaCutEv=.4, gammaMass=.063*9.1093837139e-31, gammaAlpha=1.16;
const kinetic=HBAR**2/(2*gammaMass*Q);
export const radiusAt=E=>Math.sqrt(E*(1+gammaAlpha*E)/kinetic);
const rc=radiusAt(gammaCutEv);
const kane=r=>2*kinetic*r*r/(1+Math.sqrt(1+4*gammaAlpha*kinetic*r*r));
const radialSlope=(r,E)=>2*kinetic*r/(1+2*gammaAlpha*E);
const unit=v=>scale(v,1/norm(v));
const solidAngle=(a,b,c)=>2*Math.atan2(Math.abs(dot(a,cross(b,c))),1+dot(a,b)+dot(b,c)+dot(c,a));
const center=u=>u.map(x=>x-Math.floor(x+.5));
const key=v=>v.join(',');
function direction(mu,phi){const s=Math.sqrt(Math.max(0,1-mu*mu));return [mu,s*Math.cos(phi),s*Math.sin(phi)];}
function choose(points,total,random){
  if(!(total>0))throw Error('gamma_final_state_unavailable');
  let z=random()*total;
  for(const p of points){z-=p.weight;if(z<=0&&p.weight>0)return p;}
  return points.at(-1);
}

// Replace precisely the 24 tetrahedra incident on the first conduction-band Γ
// vertex. Their complement stays in the normal tetrahedron surface search.
export class GammaTable extends FullBandTable {
  constructor(material,options={}){
    super(material,{...options,separateGamma:true});
    if(this.gammaTets.length!==24||material.bands[0].species!=='electron')throw Error('gamma_topology');
    this.cones=[];this.rays=[];this.facemap=new Map();this.shells=new Map();
    this.stats={analyticLocations:0,collarLocations:0,angularNodes:0};
    const divisions=options.angularDivisions??4;
    if(!Number.isInteger(divisions)||divisions<1||divisions>32)throw Error('angularDivisions: 1..32');
    for(const t of this.gammaTets){
      const index=t.vertices.findIndex(v=>norm(v)<1e-12);
      if(Math.abs(t.energies[index])>1e-9)throw Error('gamma_energy_origin');
      const outer=t.vertices.filter((_,i)=>i!==index),[a,b,c]=outer.map(v=>mat(this.B,v));
      const n=cross(sub(b,a),sub(c,a)),normal=scale(n,1/dot(n,a));
      const grad=this.inv[0].map((_,j)=>this.inv.reduce((s,row,i)=>s+row[j]*t.gradient[i],0));
      if(1/norm(normal)<=rc||t.energies.some((e,i)=>i!==index&&e<=gammaCutEv))throw Error('gamma_patch_not_enclosed');
      const cone={normal,grad};
      this.facemap.set(outer.map(v=>key(v.map(x=>Math.round((x+.5)*this.m)))).sort().join('|'),cone);
      this.cones.push(cone);
      const at=(i,j)=>unit(add(a,add(scale(sub(b,a),i/divisions),scale(sub(c,a),j/divisions))));
      const push=(p,q,r)=>{
        const axis=unit(add(p,add(q,r))),f=1/dot(normal,axis),ef=f*dot(grad,axis);
        this.rays.push({axis,omega:solidAngle(p,q,r),ef,end:f,slope:(ef-gammaCutEv)/(f-rc),cone});
      };
      for(let i=0;i<divisions;i++)for(let j=0;j<divisions-i;j++){
        const p=at(i,j),q=at(i+1,j),r=at(i,j+1);push(p,q,r);
        if(i+j<divisions-1)push(q,at(i+1,j+1),r);
      }
    }
    if(Math.abs(this.rays.reduce((s,r)=>s+r.omega,0)-4*Math.PI)>1e-10)throw Error('gamma_solid_angle');
    this.stats.angularNodes=this.rays.length;
    this.minImageRadius=Math.min(...this.shifts.map(norm).filter(r=>r>0))/2;
  }

  locate(band,u,du=[0,0,0]){
    const raw=super.locate(band,u,du);
    if(band!==0)return raw;
    const outer=raw.vertices.filter(v=>v.ijk.some(i=>i!==this.m/2));
    if(outer.length!==3)return raw;
    const cone=this.facemap.get(outer.map(v=>key(v.ijk)).sort().join('|'));
    if(!cone)throw Error('gamma_face_lookup');
    const k=mat(this.B,center(u)),dk=mat(this.B,du),r=norm(k),a=dot(dk,dk),b=dot(k,dk);
    const inside=r<rc*(1-1e-13)||(Math.abs(r/rc-1)<=1e-13&&b<=0);
    let E,g;
    if(inside){
      this.stats.analyticLocations++;
      E=kane(r);g=scale(k,2*kinetic/(1+2*gammaAlpha*E));
    }else{
      this.stats.collarLocations++;
      const f=dot(cone.normal,k),den=r-rc*f,axis=scale(k,1/r),s=(dot(cone.grad,k)-gammaCutEv*f)/den;
      E=gammaCutEv+(r-rc)*s;
      const ds=scale(sub(sub(cone.grad,scale(cone.normal,gammaCutEv)),scale(sub(axis,scale(cone.normal,rc)),s)),1/den);
      g=add(scale(axis,s),scale(ds,r-rc));
    }
    let faceTime=raw.faceTime;
    if(a>0){
      const disc=b*b-a*(r*r-rc*rc);
      if(disc>=0)for(const t of [(-b-Math.sqrt(disc))/a,(-b+Math.sqrt(disc))/a])if(t>1e-26)faceTime=Math.min(faceTime,t);
      if(inside&&-b/a>1e-26)faceTime=Math.min(faceTime,-b/a);
    }
    return {...raw,energy:E,velocity:scale(g,Q/HBAR),faceTime,curved:true,analyticGamma:inside};
  }

  shell(E){
    if(E<=0)return {points:[],weight:0};
    if(this.shells.has(E))return this.shells.get(E);
    const points=[];
    for(const ray of this.rays){
      if(E>ray.ef)continue;
      const low=E<=gammaCutEv,r=low?radiusAt(E):rc+(E-gammaCutEv)/ray.slope;
      const k=scale(ray.axis,r),u=mat(this.inv,k),dr=low?radialSlope(r,E):ray.slope;
      const weight=ray.omega*r*r/(dr*this.volume);
      points.push({species:'electron',band:0,u,k,weight});
    }
    const result={points,weight:points.reduce((s,p)=>s+p.weight,0)};
    if(this.shells.size>=32)this.shells.delete(this.shells.keys().next().value);
    this.shells.set(E,result);return result;
  }
  gammaWeight(E){
    if(E<=0)return 0;
    if(E<=gammaCutEv){const r=radiusAt(E);return 4*Math.PI*r*r/(radialSlope(r,E)*this.volume);}
    let total=0;
    for(const ray of this.rays)if(E<=ray.ef){
      const r=rc+(E-gammaCutEv)/ray.slope;
      total+=ray.omega*r*r/(ray.slope*this.volume);
    }
    return total;
  }
  surface(species,E,band=null){
    const raw=super.surface(species,E,band);
    if(species!=='electron'||(band!==null&&band!==0))return raw;
    // weight and triangles refer to the unmodified complement for base samplers.
    return {...raw,dosEvM3:raw.dosEvM3+this.gammaWeight(E)*this.volume/(2*Math.PI)**3};
  }
  density(species,E){return species==='electron'?this.surface(species,E).dosEvM3:super.density(species,E);}
  sample(species,E,random,band=null){
    if(species!=='electron'||(band!==null&&band!==0))return super.sample(species,E,random,band);
    const raw=super.surface(species,E,band),w=this.gammaWeight(E);
    if(!w||random()*(raw.weight+w)>=w)return super.sample(species,E,random,band);
    if(E<=gammaCutEv)return this.sphericalState(E,direction(2*random()-1,2*Math.PI*random()));
    const p=choose(this.shell(E).points,w,random);return {species,band:0,u:[...p.u]};
  }
  isotropicGamma(E,random){return this.sphericalState(E,direction(2*random()-1,2*Math.PI*random()));}
  sphericalState(E,axis){return {species:'electron',band:0,u:mat(this.inv,scale(axis,radiusAt(E)))};}
  sampleFlux(species,E,random,sign){
    if(species!=='electron')return super.sampleFlux(species,E,random,sign);
    const raw=super.surface(species,E);
    let rawW=0;
    for(const t of raw.triangles){
      const u=scale(t.vertices.reduce(add,[0,0,0]),1/3);
      rawW+=t.weight*Math.max(0,sign*this.locate(t.band,u).velocity[0]);
    }
    let w,points;
    if(E<=gammaCutEv)w=this.gammaWeight(E)*radialSlope(radiusAt(E),E)*Q/HBAR/4;
    else{
      points=this.shell(E).points.map(p=>({...p,weight:p.weight*Math.max(0,sign*this.locate(0,p.u).velocity[0])}));
      w=points.reduce((s,p)=>s+p.weight,0);
    }
    if(!w||random()*(rawW+w)>=w)return super.sampleFlux(species,E,random,sign);
    if(E<=gammaCutEv)return this.sphericalState(E,direction(sign*Math.sqrt(random()),2*Math.PI*random()));
    return {species,band:0,u:[...choose(points,w,random).u]};
  }

  polar(species,band,u,E,options={}){
    const raw=super.polar(species,band,u,E,options);
    if(species!=='electron'||band!==0||!(E>0))return raw;
    const initial=mat(this.B,center(u)),k=norm(initial),r=radiusAt(E),collect=options.collectPoints!==false;
    let w=0;
    if(E<=gammaCutEv&&k+r<this.minImageRadius&&(!collect||options.random)){
      const a=k*k+r*r,b=2*k*r,lo=(k-r)**2;
      if(lo===0)throw Error('singular_polar_transfer');
      const log=b?Math.log1p(2*b/lo):0;
      w=this.gammaWeight(E)*(b?log/(2*b):1/a);
      if(collect){
        const rand=options.random,mu=Math.max(-1,Math.min(1,b?1-lo*Math.expm1(rand()*log)/b:2*rand()-1));
        const axis=k?scale(initial,1/k):[1,0,0],v=unit(cross(axis,Math.abs(axis[0])<.9?[1,0,0]:[0,1,0])),phi=2*Math.PI*rand();
        const dir=add(scale(axis,mu),scale(add(scale(v,Math.cos(phi)),scale(cross(axis,v),Math.sin(phi))),Math.sqrt(1-mu*mu)));
        raw.points.push({...this.sphericalState(E,dir),weight:w});
      }
    }else for(const p of this.shell(E).points){
      const delta=sub(p.k,initial);
      let q2=dot(delta,delta);
      if(q2>=this.directImageQ2)for(const shift of this.shifts){
        const x=delta[0]-shift[0],y=delta[1]-shift[1],z=delta[2]-shift[2];
        q2=Math.min(q2,x*x+y*y+z*z);
      }
      if(!(q2>0))throw Error('singular_polar_transfer');
      const weight=p.weight/q2;w+=weight;
      if(collect)raw.points.push({...p,weight});
    }
    return {...raw,integralJ:raw.integralJ+w*this.volume/(2*Math.PI)**3/Q};
  }
}
