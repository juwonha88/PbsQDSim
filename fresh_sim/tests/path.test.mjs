import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathAt,runPath,runAvalanche,samplePath,seeded} from '../core/path.mjs';
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
test('shifted path is zero before dead space, normalized and has correct mean',()=>{
  const rate=2,dead=.3;
  assert.deepEqual(pathAt(.29,rate,dead),{pdf:0,cdf:0});
  close(pathAt(dead,rate,dead).pdf,rate);close(pathAt(dead,rate,dead).cdf,0);
  close(pathAt(dead+1/rate,rate,dead).cdf,1-Math.exp(-1));
  const n=200000,dx=10/n;
  let area=0,first=0;
  // Integrate the smooth portion using midpoints, avoiding the jump at d.
  for(let i=0;i<n;i++){const z=dead+(i+.5)*dx,pdf=pathAt(z,rate,dead).pdf;area+=pdf*dx;first+=z*pdf*dx;}
  close(area,1,1e-8);close(first,dead+1/rate,3e-8);
});
test('inverse-CDF sampling has expected shifted mean and variance',()=>{
  const random=seeded(12345),n=100000,rate=3,dead=.2;
  let sum=0,sum2=0;
  for(let i=0;i<n;i++){const z=samplePath(rate,dead,random);assert.ok(z>=dead);sum+=z;sum2+=z*z;}
  close(sum/n,dead+1/rate,.004);close(sum2/n-(sum/n)**2,1/rate**2,.004);
});
test('dead spaces wider than slab forbid all avalanche events',()=>{
  const p={width:1,rateElectron:100,rateHole:100,deadElectron:1,deadHole:1,trials:50,seed:5,maxEvents:100};
  for(const kind of ['electron','hole']){const m=runAvalanche(p,kind);assert.equal(m.mean,1);assert.equal(m.F,1);assert.equal(m.standardError,0);}
});
test('zero-dead-space RPL agrees statistically with local pure-electron Yule limit',()=>{
  // hole dead space > W forbids feedback; electron events form a Yule process.
  const p={width:1,rateElectron:.7,rateHole:1,deadElectron:0,deadHole:2,trials:5000,seed:3409,maxEvents:400};
  const m=runAvalanche(p,'electron'),expected=Math.exp(.7);
  assert.equal(m.censored,0);assert.ok(Math.abs(m.mean-expected)<5*m.standardError);
  close(m.F,2-1/expected,.09);
});
test('censored paths never yield selected-completer gain or noise estimates',()=>{
  const p={width:1,rateElectron:100,rateHole:100,deadElectron:0,deadHole:0,trials:10,seed:3,maxEvents:1};
  const m=runAvalanche(p,'electron');assert.ok(m.censored>0);assert.equal(m.mean,null);assert.equal(m.F,null);assert.equal(m.standardError,null);
});
test('path enabled coefficient differs from inverse mean, and finite tail is preserved',()=>{
  const r=runPath({model:'path',rateElectron:1e7,rateHole:2e7,deadElectron:1e-7,deadHole:2e-7,width:1e-6,pathMax:2e-7,probeDistance:1e-7,points:20});
  close(r.probe.meanElectron,2e-7);close(r.probe.inverseMeanElectron,5e6);assert.ok(r.path.at(-1).cdfElectron<1);assert.ok(!('mc' in r));
});
test('resource bounds and missing inputs reject instead of inventing values',()=>{
  const p={model:'path',rateElectron:1,rateHole:1,deadElectron:0,deadHole:0,width:1,pathMax:2,probeDistance:1,points:5,trials:5000,seed:1,maxEvents:10000};
  assert.throws(()=>runPath(p),/2000000/);assert.throws(()=>runPath({...p,trials:null,deadElectron:undefined}),/deadElectron/);
});
