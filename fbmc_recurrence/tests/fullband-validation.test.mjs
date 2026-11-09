import test from 'node:test';import assert from 'node:assert/strict';
import {FullBandTable,Q,add,sub,scale,mat} from '../core/fullband-table.mjs';
import {loadMaterial,runFullBand,rng} from '../core/fullband.mjs';
import {fullbandFixtures} from './fixtures/fullband.mjs';
test('energy interval index preserves every triangle and DOS against an independent full scan',()=>{
 const data=loadMaterial('gaas_n7'),a=new FullBandTable(data),b=new FullBandTable(data,{surfaceSearch:'full_scan',surfaceGeometry:'legacy'});
 for(const species of ['electron','hole'])for(const E of [.01,.035,.1,.4,1,1.42,1.82,3,4.5,6.999])for(const band of [null,a.bySpecies[species][0]])assert.deepEqual(a.surface(species,E,band),b.surface(species,E,band));
 assert.ok(a.checks<b.checks/3);assert.equal(a.fullScanEquivalentChecks,b.checks);
});
test('search optimization preserves fixed-seed phonon flight outcomes, not only plotted curves',()=>{
 const p={...fullbandFixtures()[1].input,widthM:1e-8,injection:{kind:'pair',positionM:5e-9},trials:1,initialEnergyEv:.4};
 const a=runFullBand(p),b=runFullBand(p,{surfaceSearch:'full_scan',surfaceGeometry:'legacy'});
 for(const k of ['trials','flights','path','direct'])assert.deepEqual(a[k],b[k]);assert.deepEqual(a.diagnostics.eventCounts,b.diagnostics.eventCounts);assert.equal(a.diagnostics.maxWorkResidualEv,b.diagnostics.maxWorkResidualEv);
});
function manufacturedBand(){const n=3,energies=[];for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++)energies.push([i,j,k].reduce((s,x,d)=>s+[1,Math.SQRT2,Math.sqrt(3)][d]*(1-Math.cos(2*Math.PI*(-.5+x/2))),0));return {schema:'fullband-periodic-tetra/v1',gridSize:n,reciprocalBasisPerM:[[1e10,0,0],[0,1e10,0],[0,0,1e10]],bands:['electron','hole'].map(species=>({species,energiesEv:energies}))};}
test('geometric DOS agrees with independent simplex divided-difference formula and integrates one state per band',()=>{
 const t=new FullBandTable(manufacturedBand()),factor=t.volume/(2*Math.PI)**3,volume=t.h**3/6;
 for(const E of [.17,.7,1.9,3.13,5.37,7.77]){let expected=0;for(const tet of t.tets.filter(t=>t.species==='electron')){if(E<=tet.min||E>=tet.max)continue;const es=tet.energies;expected+=volume*3*es.reduce((sum,e,i)=>sum+Math.max(0,E-e)**2/es.reduce((d,f,j)=>j===i?d:d*(f-e),1),0);}const observed=t.surface('electron',E).dosEvM3/factor;assert.ok(Math.abs(observed-expected)<1e-10,JSON.stringify({E,observed,expected}));}
 const nodes=[...new Set(t.data.bands[0].energiesEv)].sort((a,b)=>a-b);let integral=0;
 for(let i=0;i<nodes.length-1;i++){const lo=nodes[i],hi=nodes[i+1],mid=(lo+hi)/2,h=(hi-lo)/2;if(h<1e-12)continue;for(const z of [-1/Math.sqrt(3),1/Math.sqrt(3)])integral+=h*t.surface('electron',mid+h*z).dosEvM3/factor;}
 assert.ok(Math.abs(integral-1)<1e-10,'integrated states per band='+integral);
});
test('scalar polar quadrature and rate-only allocation optimization preserve the previous vector reference',()=>{
 const t=new FullBandTable(loadMaterial('gaas_n7')),state=t.sample('electron',.4,()=>.37),E=.435,s=t.surface('electron',E,state.band),wrapped=state.u.map(x=>((x+.5)%1+1)%1-.5);let total=0;const points=[];
 for(const triangle of s.triangles)for(const w of [[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]]){const v=triangle.vertices.reduce((sum,p,i)=>add(sum,scale(p,w[i])),[0,0,0]),physical=mat(t.B,sub(v,wrapped));let q2=Infinity;for(const shift of t.shifts){const a=physical[0]-shift[0],b=physical[1]-shift[1],c=physical[2]-shift[2];q2=Math.min(q2,a*a+b*b+c*c);}const weight=triangle.weight/3/q2;total+=weight;points.push({species:'electron',band:state.band,u:v,weight});}
 const full=t.polar('electron',state.band,state.u,E),rate=t.polar('electron',state.band,state.u,E,{collectPoints:false});assert.deepEqual(full.points,points);assert.equal(full.integralJ,total*t.volume/(2*Math.PI)**3/Q);assert.equal(rate.integralJ,full.integralJ);assert.equal(rate.points.length,0);
});
test('long MC streams retain unsigned 32-bit PRNG state beyond the floating-point accumulation limit',()=>{
 const random=rng(42);for(let i=0;i<6000000;i++){const actual=random();if(i<8||i===5999999){let x=Number((42n+BigInt(i+1)*0x6D2B79F5n)&0xffffffffn);x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);const expected=((x^(x>>>14))>>>0)/4294967296;assert.equal(actual,expected);}}
});
