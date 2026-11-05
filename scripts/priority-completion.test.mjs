import test from 'node:test'
import assert from 'node:assert/strict'
import {runMc} from '../frontend/src/lib/device.ts'
import {generationDistribution} from '../frontend/src/lib/generation.ts'
import {defaultContact,defaultTransient,solveContactSteady,runTransient} from '../frontend/src/lib/transient.ts'
import {jointExample,defaultJoint,jointTransportFit,automaticGrid} from '../frontend/src/lib/validation.ts'
import {defaultEnergy,runEnergyMc} from '../frontend/src/lib/energyMc.ts'
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(a),Math.abs(b),1e-30),`${a} != ${b}`)
const mc={width:800,trials:3000,seed:2026,injection:'electron',coeff:{aa:1.7e6,ba:0,ab:3e5,bb:0},deadNm:0,velocityN:10,velocityP:10,cap:20000,field:[{x:0,field:1e7},{x:800,field:1e7}]}
test('RPL automatically expands its time window to include long avalanche tails',()=>{
 const r=runMc(mc);assert.ok(r.valid);assert.ok(r.mean>4);assert.ok(r.responseWindowNs>2.5*800e-9/10*1e9);close(r.responseCapturedFraction,1,1e-12)
 const dt=r.responseWindowNs/r.response.length*1e-9,charge=r.response.reduce((s,v)=>s+v.currentPerElectron*dt,0)/1.602176634e-19
 close(charge,r.inducedChargeGain,1e-12);close(charge,r.mean,1e-12)
 const slow=runMc({...mc,velocityN:5,velocityP:5});assert.deepEqual(r.gains,slow.gains);close(slow.meanCollectionNs,2*r.meanCollectionNs);close(slow.responseWindowNs,2*r.responseWindowNs)
})
test('spatial generation uses normalized cell integrals and an exact piecewise-linear CDF',()=>{
 const g=generationDistribution(800,[{x:0,weight:0},{x:800,weight:2}]);close(g.total,800)
 close(g.cellWeights(31).reduce((a,b)=>a+b),31);close(g.sample(.25),400)
 const n=2000,mean=Array.from({length:n},(_,i)=>g.sample((i+.5)/n)).reduce((a,b)=>a+b)/n;close(mean,2*800/3,1e-4)
 assert.throws(()=>generationDistribution(800,[{x:0,weight:0},{x:800,weight:0}]))
 const p=defaultContact,a=solveContactSteady(p),b=solveContactSteady({...p,generationProfile:[{x:0,weight:1},{x:800,weight:1}]});close(a.current,b.current,1e-12)
 const c=solveContactSteady({...p,generationProfile:[{x:0,weight:0},{x:800,weight:2}]});assert.ok(c.converged);assert.ok(c.currentError<.02);assert.ok(c.residual.electron<1e-4&&c.residual.hole<1e-4)
})
test('RPL samples optical pair creation from G(x), rather than a fixed midpoint',()=>{
 const aw=.8,expected=2*(Math.exp(aw)-1-aw)/aw**2
 const r=runMc({...mc,injection:'pair',primaryXNm:400,coeff:{aa:1e6,ba:0,ab:0,bb:0},generationProfile:[{x:0,weight:0},{x:800,weight:2}]})
 assert.ok(r.valid);assert.ok(Math.abs(r.mean-expected)<5*r.se);close(r.responseCapturedFraction,1,1e-12)
})
test('energy MC uses the same spatial optical source while conserving pair energy',()=>{
 const r=runEnergyMc({...defaultEnergy,trials:1000,injection:'pair',initialEv:.04,phononRate:0,elasticRate:0,ionizationN:0,ionizationP:0,generationProfile:[{x:0,weight:0},{x:800,weight:2}]})
 assert.ok(r.valid);assert.ok(r.energyBalanceRelative<1e-12);const mean=r.initialPositions.reduce((a,b)=>a+b)/r.initialPositions.length;assert.ok(Math.abs(mean-1600/3)<25)
})
test('implicit device/RC coupling satisfies KCL and changes measured waveform without inventing a trap lifetime',()=>{
 const circuit={areaCm2:.01,seriesOhm:1e6,capacitanceF:1e-10,bandwidthHz:1e4},r=runTransient({...defaultTransient,stepUs:2,circuit})
 assert.ok(r.valid);assert.ok(r.circuitResidualV<1e-8);assert.ok(r.equationResidual<1e-4);assert.ok(r.chargeConservationError<1e-5)
 for(const row of r.rows)close(row.voltage+row.seriesA*circuit.seriesOhm,defaultContact.voltage,1e-8)
 const on=r.rows.find(r=>r.timeUs===40);assert.ok(on.voltage<defaultContact.voltage-.001);assert.ok(on.measuredA<on.seriesA)
 const ideal=runTransient({...defaultTransient,stepUs:2,circuit:{...circuit,seriesOhm:0,capacitanceF:0,bandwidthHz:0}}),base=runTransient({...defaultTransient,stepUs:2});close(ideal.windowGain,base.windowGain,1e-12)
})
test('Poisson and continuity residuals are tested independently of small updates; automatic mesh can pass or fail',()=>{
 const good=solveContactSteady(defaultContact),bad=solveContactSteady({...defaultContact,maxIterations:1});assert.ok(good.converged);assert.ok(Math.max(good.residual.poisson,good.residual.electron,good.residual.hole,good.residual.trap)<1e-4);assert.equal(bad.converged,false);assert.ok(bad.residual.poisson>good.residual.poisson)
 const pass=automaticGrid({mode:'steady',input:defaultTransient,tolerance:.02,maxNodes:124}),fail=automaticGrid({mode:'steady',input:defaultTransient,tolerance:1e-12,maxNodes:62});assert.ok(pass.passed);assert.ok(pass.records.length>=2);assert.equal(fail.passed,false)
 const pulse=automaticGrid({mode:'transient',input:{...defaultTransient,device:{...defaultContact,nodes:15},stepUs:2},tolerance:.03,maxNodes:60});assert.ok(pulse.passed)
})
test('multicondition fit freezes low-voltage background for both models and reports weak identifiability',()=>{
 const ex=jointExample(),input={device:ex.device,rows:ex.rows,...defaultJoint},r=jointTransportFit(input)
 assert.ok(r.background.terminated&&r.ionization.terminated);close(r.background.device.nt,3e12,1e-4);close(r.ionization.device.coeff.aa,1e6,1e-4)
 const a={...r.background.device},b={...r.ionization.device};delete a.coeff;delete b.coeff;delete a.ii;delete b.ii;assert.deepEqual(a,b)
 assert.equal(r.background.device.ii,false);assert.equal(r.ionization.device.ii,true)
 assert.ok(r.highVoltageScores.withII<r.highVoltageScores.withoutII);assert.ok(Object.values(r.coverage).every(v=>v.length===3))
 assert.equal(r.background.uncertainty.identifiable,false);assert.ok(r.background.uncertainty.intervals[0].intervalBeyondBounds);assert.ok(r.ionization.uncertainty.identifiable)
 const ci=r.ionization.uncertainty.intervals[0];assert.ok(ci.lower95<1e6&&ci.upper95>1e6)
 const changed=jointTransportFit({...input,rows:ex.rows.map(row=>row.holdout?{...row,light:row.light*10}:row)});assert.equal(r.ionization.device.coeff.aa,changed.ionization.device.coeff.aa);assert.equal(r.background.device.nt,changed.background.device.nt);assert.ok(changed.holdoutScores.withII>r.holdoutScores.withII)
 const uncertain=jointTransportFit({...input,noise:input.noise*2,relativeError:input.relativeError*2}),wide=uncertain.ionization.uncertainty.intervals[0];assert.ok(wide.upper95/wide.lower95>ci.upper95/ci.lower95)
})
