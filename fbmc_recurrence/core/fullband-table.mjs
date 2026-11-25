// Periodic reciprocal primitive-cell tables. Spatial 1D, reciprocal-space 3D.
// Freudenthal tetrahedra: affine E(k), v=(1/hbar) grad_k E. Not an effective mass.
export const Q=1.602176634e-19,HBAR=1.054571817e-34,KB=1.380649e-23,EPS0=8.8541878128e-12;
export const add=(a,b)=>a.length===3?[a[0]+b[0],a[1]+b[1],a[2]+b[2]]:a.map((x,i)=>x+b[i]);
export const sub=(a,b)=>a.length===3?[a[0]-b[0],a[1]-b[1],a[2]-b[2]]:a.map((x,i)=>x-b[i]);
export const scale=(a,s)=>a.length===3?[a[0]*s,a[1]*s,a[2]*s]:a.map(x=>x*s);
export const dot=(a,b)=>a.length===3?a[0]*b[0]+a[1]*b[1]+a[2]*b[2]:a.reduce((s,x,i)=>s+x*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>Math.hypot(...a),mat=(a,v)=>a.map(r=>dot(r,v));
export function inverse(a){const d=dot(a[0],cross(a[1],a[2]));if(!Number.isFinite(d)||Math.abs(d)<1e-100)throw Error('material.reciprocalBasisPerM: singular matrix');const cols=[scale(cross(a[1],a[2]),1/d),scale(cross(a[2],a[0]),1/d),scale(cross(a[0],a[1]),1/d)];return {matrix:cols[0].map((_,i)=>cols.map(c=>c[i])),det:d};}
const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],edges=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]],mod=(x,n)=>((x%n)+n)%n;
export class FullBandTable{
 constructor(data,{maxGeometryChecks=4e7,surfaceSearch='indexed',surfaceGeometry='cached_basis',separateGamma=false}={}){
  if(!['cached_basis','legacy'].includes(surfaceGeometry))throw Error('surfaceGeometry: cached_basis / legacy');this.surfaceGeometry=surfaceGeometry;
  if(!['indexed','full_scan'].includes(surfaceSearch))throw Error('surfaceSearch: indexed / full_scan');this.surfaceSearch=surfaceSearch;this.fullScanEquivalentChecks=0;this.surfaceQueries=0;
  if(data?.schema!=='fullband-periodic-tetra/v1')throw Error('material.schema: fullband-periodic-tetra/v1 required');
  const n=data.gridSize;if(!Number.isInteger(n)||n<3||n>21)throw Error('material.gridSize: 3..21');
  if(!Array.isArray(data.bands)||data.bands.length<2||data.bands.length>16)throw Error('material.bands: 2..16 bands');
  if(!Array.isArray(data.reciprocalBasisPerM)||data.reciprocalBasisPerM.length!==3||data.reciprocalBasisPerM.some(r=>!Array.isArray(r)||r.length!==3||r.some(x=>!Number.isFinite(x))))throw Error('material.reciprocalBasisPerM: finite 3x3 matrix required');
  this.data=data;this.n=n;this.m=n-1;this.h=1/(n-1);this.B=data.reciprocalBasisPerM;const inv=inverse(this.B);this.inv=inv.matrix;this.volume=Math.abs(inv.det);this.checks=0;this.limit=maxGeometryChecks;this.surfaces=new Map();this.densities=new Map();this.shifts=[];for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)this.shifts.push(mat(this.B,[i,j,k]));this.directImageQ2=Math.min(...this.shifts.map(v=>dot(v,v)).filter(x=>x>0))/4;this.tets=[];this.gammaTets=[];this.bySpecies={electron:[],hole:[]};
  data.bands.forEach((b,band)=>{if(!['electron','hole'].includes(b.species)||b.energiesEv?.length!==n**3||b.energiesEv.some(e=>!Number.isFinite(e)||e< -1e-9))throw Error('material.bands: invalid species or energy table');
   // Periodic equality is a contract, not silently repaired by the runtime.
   for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let axis=0;axis<3;axis++){const a=[i,j,0],z=[i,j,n-1];if(axis===0){a.splice(0,3,0,i,j);z.splice(0,3,n-1,i,j);}if(axis===1){a.splice(0,3,i,0,j);z.splice(0,3,i,n-1,j);}if(Math.abs(b.energiesEv[this.index(a)]-b.energiesEv[this.index(z)])>1e-8)throw Error('material.bands: nonperiodic end faces');}
   this.bySpecies[b.species].push(band);
   for(let i=0;i<this.m;i++)for(let j=0;j<this.m;j++)for(let k=0;k<this.m;k++)for(const p of permutations){const base=[i,j,k],v=[base,[...base],[...base],base.map(x=>x+1)];v[1][p[0]]++;v[2][p[0]]++;v[2][p[1]]++;const E=v.map(a=>b.energiesEv[this.index(a)]),g=[0,0,0];for(let q=0;q<3;q++)g[p[q]]=(E[q+1]-E[q])/this.h;const gn=norm(g);if(gn<1e-12)throw Error('material.bands: flat tetrahedron unsupported (singular DOS); refine the band table');const collection=separateGamma&&band===0&&v.some(point=>point.every(x=>x===this.m/2))?this.gammaTets:this.tets;collection.push({band,species:b.species,vertices:v.map(a=>a.map(x=>-.5+x*this.h)),energies:E,gradient:g,gn,min:Math.min(...E),max:Math.max(...E)});}
  });if(!this.bySpecies.electron.length||!this.bySpecies.hole.length)throw Error('material.bands: electron and hole bands required');
  // Exact energy-interval search, not energy quantization: candidates are still
  // tested against their original min/max and integrated at the requested E.
  // Insertion order preserves the reference summation and RNG selection order.
  this.energyIndex=new Map();this.indexStepEv=.1;
  if(surfaceSearch==='indexed')for(const t of this.tets)for(let j=Math.floor(t.min/this.indexStepEv);j<=Math.floor(t.max/this.indexStepEv);j++)for(const group of ['s'+t.species,'b'+t.band]){const key=group+':'+j;if(!this.energyIndex.has(key))this.energyIndex.set(key,[]);this.energyIndex.get(key).push(t);}
 }
 index(v){return (v[0]*this.n+v[1])*this.n+v[2];}
 locate(band,u,du=[0,0,0]){
  if(!Number.isInteger(band)||!this.data.bands[band]||!Array.isArray(u)||u.length!==3||u.some(x=>!Number.isFinite(x)))throw Error('band/u: invalid full-band state');
  const eps=this.h*1e-9,probe=u.map((x,i)=>x+Math.sign(du[i])*eps),cell=probe.map(x=>Math.floor((x+.5)/this.h)),f=u.map((x,i)=>(x+.5)/this.h-cell[i]),p=[0,1,2].sort((a,b)=>((probe[b]+.5)/this.h-cell[b])-((probe[a]+.5)/this.h-cell[a]));
  const v=[cell,[...cell],[...cell],cell.map(x=>x+1)];v[1][p[0]]++;v[2][p[0]]++;v[2][p[1]]++;
  const ids=v.map(a=>a.map(x=>mod(x,this.m))),E=ids.map(a=>this.data.bands[band].energiesEv[this.index(a)]),g=[0,0,0];for(let q=0;q<3;q++)g[p[q]]=(E[q+1]-E[q])/this.h;
  const bary=[1-f[p[0]],f[p[0]]-f[p[1]],f[p[1]]-f[p[2]],f[p[2]]],db=[-du[p[0]]/this.h,(du[p[0]]-du[p[1]])/this.h,(du[p[1]]-du[p[2]])/this.h,du[p[2]]/this.h];
  if(bary.some(x=>x< -1e-7||x>1+1e-7))throw Error('tetrahedron location failure');
  const velocity=[0,1,2].map(i=>Q/HBAR*dot(this.inv.map(r=>r[i]),g));
  const faceTime=Math.min(...db.map((v,i)=>v<0?Math.max(0,bary[i])/-v:Infinity));
  return {band,energy:dot(bary,E),velocity,gradient:g,faceTime,bary,vertices:ids.map((ijk,i)=>({ijk,u:ijk.map(x=>-.5+x*this.h),weight:Math.max(0,bary[i])}))};
 }
 surface(species,E,bandOnly=null){
  if(!Number.isFinite(E)||E<=0)return {triangles:[],weight:0,dosEvM3:0};const key=species+':'+bandOnly+':'+E.toPrecision(13);if(this.surfaces.has(key))return this.surfaces.get(key);
  const triangles=[];let total=0;
  const candidates=this.surfaceSearch==='full_scan'?this.tets:(this.energyIndex.get((bandOnly===null?'s'+species:'b'+bandOnly)+':'+Math.floor(E/this.indexStepEv))??[]);this.fullScanEquivalentChecks+=this.tets.length;this.surfaceQueries++;
  for(const t of candidates){if(++this.checks>this.limit)throw Error('surface_work_limit');if(t.species!==species||(bandOnly!==null&&t.band!==bandOnly)||E<t.min||E>t.max)continue;
   const pts=[];const unique=v=>{for(const p of pts){const x=p[0]-v[0],y=p[1]-v[1],z=p[2]-v[2];if(x*x+y*y+z*z<1e-22)return false;}return true;};
   for(const[a,b]of edges){const ea=t.energies[a],eb=t.energies[b];if(ea===eb){if(Math.abs(E-ea)<1e-12)for(const v of [t.vertices[a],t.vertices[b]])if(unique(v))pts.push(v);continue;}const z=(E-ea)/(eb-ea);if(z<0||z>1)continue;const P=t.vertices[a],R=t.vertices[b],v=[P[0]+(R[0]-P[0])*z,P[1]+(R[1]-P[1])*z,P[2]+(R[2]-P[2])*z];if(unique(v))pts.push(v);}
   if(pts.length<3)continue;const center=scale(pts.reduce((a,b)=>add(a,b),[0,0,0]),1/pts.length);let basis=t.tangentBasis;
   if(!basis||this.surfaceGeometry==='legacy'){const normal=scale(t.gradient,1/t.gn),a0=cross(normal,Math.abs(normal[0])<.9?[1,0,0]:[0,1,0]),axis=scale(a0,1/norm(a0));basis=[axis,cross(normal,axis)];if(this.surfaceGeometry!=='legacy')t.tangentBasis=basis;}
   const [axis,axis2]=basis;
   if(this.surfaceGeometry==='legacy')pts.sort((a,b)=>Math.atan2(dot(sub(a,center),axis2),dot(sub(a,center),axis))-Math.atan2(dot(sub(b,center),axis2),dot(sub(b,center),axis)));
   else{const angles=new Map(pts.map(p=>[p,Math.atan2(dot(sub(p,center),axis2),dot(sub(p,center),axis))]));pts.sort((a,b)=>angles.get(a)-angles.get(b));}
   for(let i=1;i<pts.length-1;i++){const vs=[pts[0],pts[i],pts[i+1]],weight=norm(cross(sub(vs[1],vs[0]),sub(vs[2],vs[0])))/(2*t.gn);if(weight>0){total+=weight;triangles.push({band:t.band,vertices:vs,weight});}}
  }
  const value={triangles,weight:total,dosEvM3:total*this.volume/(2*Math.PI)**3};if(this.surfaces.size>=64)this.surfaces.delete(this.surfaces.keys().next().value);this.surfaces.set(key,value);return value;
 }
 density(species,E){if(E<=0)return 0;const h=.025,z=E/h,i=Math.floor(z),get=j=>{const key=species+':'+j;if(!this.densities.has(key))this.densities.set(key,this.surface(species,j*h).dosEvM3);return this.densities.get(key);};return get(i)*(1-(z-i))+get(i+1)*(z-i);}
 sample(species,E,random,bandOnly=null){const s=this.surface(species,E,bandOnly);if(!(s.weight>0))throw Error('energy_shell_unavailable');let r=random()*s.weight,t=s.triangles.at(-1);for(const a of s.triangles){r-=a.weight;if(r<=0){t=a;break;}}const a=Math.sqrt(random()),b=random(),weights=[1-a,a*(1-b),a*b];return {species,band:t.band,u:t.vertices.reduce((s,v,i)=>add(s,scale(v,weights[i])),[0,0,0])};}
 sampleFlux(species,E,random,direction){const surface=this.surface(species,E),candidates=surface.triangles.map(t=>{const center=scale(t.vertices.reduce((a,b)=>add(a,b),[0,0,0]),1/3),vx=this.locate(t.band,center).velocity[0];return {t,weight:t.weight*Math.max(0,direction*vx)};}),sum=candidates.reduce((s,c)=>s+c.weight,0);if(!(sum>0))throw Error('incoming_flux_shell_unavailable');let r=random()*sum,chosen=candidates.at(-1).t;for(const c of candidates){r-=c.weight;if(r<=0){chosen=c.t;break;}}const a=Math.sqrt(random()),b=random(),weights=[1-a,a*(1-b),a*b];return {species,band:chosen.band,u:chosen.vertices.reduce((s,v,i)=>add(s,scale(v,weights[i])),[0,0,0])};}
 polar(species,band,u,E,{collectPoints=true}={}){
  const s=this.surface(species,E,band),points=[],wrapped=u.map(x=>mod(x+.5,1)-.5),B=this.B;let total=0;
  for(const t of s.triangles)for(const w of [[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]]){
   const [p0,p1,p2]=t.vertices,x=p0[0]*w[0]+p1[0]*w[1]+p2[0]*w[2],y=p0[1]*w[0]+p1[1]*w[1]+p2[1]*w[2],z=p0[2]*w[0]+p1[2]*w[1]+p2[2]*w[2],d0=x-wrapped[0],d1=y-wrapped[1],d2=z-wrapped[2];
   const qx=B[0][0]*d0+B[0][1]*d1+B[0][2]*d2,qy=B[1][0]*d0+B[1][1]*d1+B[1][2]*d2,qz=B[2][0]*d0+B[2][1]*d1+B[2][2]*d2;let q2=qx*qx+qy*qy+qz*qz;
   if(q2>=this.directImageQ2)for(const shift of this.shifts){const a=qx-shift[0],b=qy-shift[1],c=qz-shift[2];q2=Math.min(q2,a*a+b*b+c*c);}if(!(q2>0))throw Error('singular_polar_transfer');const weight=t.weight/3/q2;total+=weight;if(collectPoints)points.push({species,band:t.band,u:[x,y,z],weight});
  }return {points,integralJ:total*this.volume/(2*Math.PI)**3/Q};
 }
}
