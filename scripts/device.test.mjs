import {test} from 'node:test'
import assert from 'node:assert/strict'
import {solvePdd,defaultPdd,runMc,exampleCoeff,fitPairs,fitRatios,bernoulli,parsePairs,compareJv} from '../frontend/src/lib/device.ts'
import {multiplication,chynoweth} from '../frontend/src/lib/physics.ts'
const width=800,w=8e-7,fields=[5,7,9,11,13,15]
const sample=fields.map(v=>{const f=v/w,m=multiplication(chynoweth(f,exampleCoeff.aa,exampleCoeff.ba),chynoweth(f,exampleCoeff.ab,exampleCoeff.bb),w);return{v,me:m.electron,mh:m.hole}})
test('legacy two-step and forward paths recover independent injected parameters',()=>{for(const mode of ['two-step','forward']){const fit=fitPairs(sample,width,mode);assert.ok(fit.valid);for(const k of Object.keys(exampleCoeff))assert.ok(Math.abs(fit.params[k]/exampleCoeff[k]-1)<1e-6);assert.ok(fit.rmse<1e-8)}assert.throws(()=>parsePairs('V,ratio\n10,1\n20,40'))})
test('ratio fit estimates A only with fixed B and k; does not relabel ratio as M',()=>{const ref=multiplication(chynoweth(10/w,exampleCoeff.aa,exampleCoeff.ba),chynoweth(10/w,exampleCoeff.ab,exampleCoeff.bb),w).electron;const rows=sample.map(r=>({v:r.v,ratio:r.me/ref}));const fit=fitRatios(rows,width,10,exampleCoeff.ba,.1);assert.ok(Math.abs(fit.a/exampleCoeff.aa-1)<1e-5);assert.ok(fit.rmse<1e-5);assert.equal(fit.k,.1)})
test('SG Bernoulli identity and equilibrium detailed balance',()=>{for(const x of [-100,-1,-1e-8,0,1e-8,1,100])assert.ok(Math.abs(bernoulli(-x)-Math.exp(x)*bernoulli(x))<1e-10*Math.max(1,bernoulli(-x)));const eq=solvePdd({...defaultPdd,voltage:0});assert.ok(eq.converged);assert.ok(Math.abs(eq.current)<1e-20);const r=solvePdd(defaultPdd);assert.ok(r.converged);const q=1.602176634e-19,expected=-q*(defaultPdd.mun*defaultPdd.nl+defaultPdd.mup*defaultPdd.pl)*defaultPdd.voltage/(defaultPdd.width*1e-7);assert.ok(Math.abs(r.current/expected-1)<1e-9);assert.ok(r.currentError<1e-9)})
test('illuminated trapped PDD conserves total electrode current and responds to generation',()=>{const light=solvePdd({...defaultPdd,generation:1e18,nt:1e14});assert.ok(light.converged);assert.ok(light.currentError<.001);assert.ok(light.rows.every(r=>r.ft>=0&&r.ft<=1&&r.n>0&&r.p>0));assert.ok(Math.abs(light.current)>Math.abs(solvePdd(defaultPdd).current));const coarse=solvePdd({...defaultPdd,generation:1e18,nt:1e14,nodes:31});assert.ok(coarse.converged);assert.ok(Math.abs(light.current/coarse.current-1)<.03)})
const baseMc={width,trials:15000,seed:19,injection:'electron',coeff:{aa:2e6,ba:0,ab:0,bb:0},deadNm:0,velocityN:1e5,velocityP:1e5,cap:20000,field:[{x:0,field:2e7},{x:800,field:2e7}]}
test('RPL mean and excess noise agree with pure-electron analytic avalanche; integrated Ramo charge agrees',()=>{const r=runMc(baseMc),mean=Math.exp(1.6),F=2-1/mean;assert.ok(r.valid);assert.ok(Math.abs(r.mean-mean)<5*r.se);assert.ok(Math.abs(r.excessNoise-F)<.08);const dt=r.responseWindowNs/r.response.length*1e-9,charge=r.response.reduce((s,p)=>s+p.currentPerElectron*dt,0)/1.602176634e-19;assert.ok(Math.abs(charge-r.mean)<1e-7);assert.equal(runMc({...baseMc,trials:100}).mean,runMc({...baseMc,trials:100}).mean)})
test('both-carrier feedback agrees with McIntyre and runaway never reports biased mean',()=>{const r=runMc({...baseMc,coeff:{aa:1e6,ba:0,ab:2e5,bb:0}}),expected=multiplication(1e6,2e5,w).electron;assert.ok(r.valid);assert.ok(Math.abs(r.mean-expected)<5*r.se);const cut=runMc({...baseMc,trials:100,cap:100,coeff:{aa:1e8,ba:0,ab:1e8,bb:0}});assert.equal(cut.valid,false);assert.equal(cut.mean,null);assert.equal(cut.excessNoise,null);assert.ok(cut.truncated>0)})
test('optically generated pair is counted once and hard dead space can suppress events',()=>{
 const alpha=1e6,beta=2e5,position=400,r=runMc({...baseMc,injection:'pair',primaryXNm:position,coeff:{aa:alpha,ba:0,ab:beta,bb:0}})
 const expected=multiplication(alpha,beta,w).electron*Math.exp(-(alpha-beta)*position*1e-9)
 assert.ok(r.valid);assert.ok(Math.abs(r.mean-expected)<5*r.se)
 const dt=r.responseWindowNs/r.response.length*1e-9,charge=r.response.reduce((s,p)=>s+p.currentPerElectron*dt,0)/1.602176634e-19
 assert.ok(Math.abs(r.inducedChargeGain-r.mean)<1e-6)
 assert.ok(Math.abs(charge/r.mean-r.responseCapturedFraction)<1e-6)
 assert.ok(r.responseCapturedFraction>0&&r.responseCapturedFraction<=1+1e-10)
 const no=runMc({...baseMc,injection:'pair',primaryXNm:400,trials:100,deadNm:1000});assert.equal(no.mean,1);assert.equal(no.excessNoise,1)
})
test('JV holdout is excluded from fitting and predictions are tested separately',()=>{
 const base={...defaultPdd,nodes:31,generation:1e18,nt:3e13}
 const rows=[3,5,8,10,12].map((v,i)=>({v,dark:solvePdd({...base,voltage:v,generation:0}).current,light:solvePdd({...base,voltage:v}).current,holdout:i===4?1:0}))
 const a=compareJv(rows,base,1e-10,[1e12,1e15],[1e4,1e7]);assert.ok(a.trap.valid);assert.ok(Math.abs(a.trap.value/base.nt-1)<.001)
 const altered=rows.map(r=>r.holdout?{...r,dark:r.dark*2,light:r.light*2}:r)
 const b=compareJv(altered,base,1e-10,[1e12,1e15],[1e4,1e7]);assert.equal(a.trap.value,b.trap.value);assert.ok(b.trap.validationScore>.1);assert.ok(a.trap.validationScore<1e-10)
})
