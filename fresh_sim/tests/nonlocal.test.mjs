import {test} from 'node:test';import assert from 'node:assert/strict';
import {runNonlocal,bulkToEnabled,enabledToBulk} from '../core/nonlocal.mjs';
import {multiplication} from '../core/local.mjs';
const W=1e-6,E=1e7;
const cp=(A,thresholdEv=0)=>({A,Ecrit:0,exponent:1.7,thresholdEv});
const base=(extra={})=>({model:'nonlocal',fieldProfile:[{x:0,field:E},{x:W,field:E}],electron:cp(3e5),hole:cp(8e4),injection:{kind:'electron'},gridPoints:51,refine:true,relativeTolerance:.001,...extra});
function near(a,b,tol){assert.ok(Math.abs(a-b)<=tol,`${a} versus ${b}, tol ${tol}`);}
test('zero II preserves exact source count normalization for every supported injection',()=>{
 for(const injection of [{kind:'electron'},{kind:'hole'},{kind:'pair',position:W*.37},{kind:'generation'}]){
  const r=runNonlocal(base({electron:cp(0,3),hole:cp(0,2),injection,generationProfile:[{x:0,weight:1},{x:W,weight:3}]}));
  assert.equal(r.status,'converged');assert.equal(r.probe.M,1);
  for(const row of r.profile){assert.equal(row.z,1);assert.equal(row.y,1);assert.equal(row.Mpair,1);}
  assert.equal(r.path.electron.exitSurvival,1);assert.equal(r.path.electron.eventProbability,0);
 }
});
test('zero dead space converges to independent local pure-injection limits',()=>{
 const r=runNonlocal(base());const expected=multiplication(3e5,8e4,W);
 near(r.probe.M,expected.Me,2e-5);
 const h=runNonlocal(base({injection:{kind:'hole'}}));near(h.probe.M,expected.Mh,2e-5);
 const single=runNonlocal(base({electron:cp(4e5),hole:cp(0)}));near(single.probe.M,Math.exp(.4),2e-5);
 near(r.path.electron.exitSurvival,Math.exp(-.3),3e-15);
});
test('one-generation hard dead-space has independently known mean and retained escape mass',()=>{
 const r=runNonlocal(base({electron:cp(2e6,E*W*.6),hole:cp(0),gridPoints:51}));
 near(r.probe.M,2-Math.exp(-.8),1e-10);
 near(r.path.electron.deadSpace,.6*W,1e-18);near(r.path.electron.eventProbability,1-Math.exp(-.8),1e-12);
 near(r.path.electron.exitSurvival+r.path.electron.eventProbability,1,1e-14);
 near(r.path.electron.conditionalMeanFirstEventDistance,.6*W+1/2e6-.4*W/Math.expm1(.8),1e-18);
 near(r.path.electron.meanDistanceToEventOrExit,.6*W+(1-Math.exp(-.8))/2e6,1e-18);
 assert.ok(r.path.electron.samples.filter(p=>p.distance<.6*W-1e-18).every(p=>p.cdf===0));
});
test('nonuniform field dead-space integrates work rather than using start or mean field',()=>{
 const r=runNonlocal(base({fieldProfile:[{x:0,field:E},{x:W,field:2*E}],electron:cp(2e6,.875*E*W),hole:cp(0)}));
 near(r.totalVoltage,15,1e-12);const d=(Math.sqrt(2.75)-1)*W;near(r.path.electron.deadEnd,d,1e-18);
 near(r.probe.M,2-Math.exp(-2e6*(W-d)),1e-10);
 const reverse=runNonlocal(base({fieldProfile:[{x:0,field:2*E},{x:W,field:E}],electron:cp(0),hole:cp(2e6,.875*E*W),injection:{kind:'hole'}}));
 near(reverse.probe.M,r.probe.M,1e-10);near(reverse.path.hole.deadSpace,d,1e-18);
});
test('bulk versus enabled conversions preserve uniform first-path mean and reject incompatible definitions',()=>{
 const en=bulkToEnabled(4e5,5e-7);assert.equal(en,5e5);near(enabledToBulk(en,5e-7),4e5,1e-10);
 assert.equal(bulkToEnabled(0,1),0);assert.equal(enabledToBulk(0,1),0);
 assert.throws(()=>bulkToEnabled(2e6,5e-7));assert.throws(()=>bulkToEnabled(3e6,5e-7));
});
test('pair and G(x) weighting retain normalized meaning and charge geometry',()=>{
 const pair=runNonlocal(base({injection:{kind:'pair',position:W*.37}}));
 near(pair.probe.ramoElectronChargeOverQ+pair.probe.ramoHoleChargeOverQ,pair.probe.M,1e-12);
 const g=runNonlocal(base({injection:{kind:'generation'},generationProfile:[{x:0,weight:1},{x:W*.31,weight:3},{x:W,weight:2}]}));
 const scaled=runNonlocal(base({injection:{kind:'generation'},generationProfile:[{x:0,weight:10},{x:W*.31,weight:30},{x:W,weight:20}]}));
 near(g.probe.M,scaled.probe.M,1e-13);
 assert.ok(g.probe.M>=Math.min(...g.profile.map(p=>p.Mpair)));assert.ok(g.probe.M<=Math.max(...g.profile.map(p=>p.Mpair)));
 assert.throws(()=>runNonlocal(base({injection:{kind:'generation'},generationProfile:[{x:0,weight:0},{x:W,weight:0}]})));
});
test('grid status is honest and supercritical solutions are not displayed as finite gain',()=>{
 assert.equal(runNonlocal(base({refine:false})).status,'computed_grid_unchecked');
 const extended=runNonlocal(base({gridPoints:201}));assert.equal(extended.diagnostics.gridPoints,401);assert.notEqual(extended.diagnostics.refinementStatus,'point_limit');
 const stringent=runNonlocal(base({gridPoints:5,relativeTolerance:1e-12}));assert.equal(stringent.status,'grid_not_converged');
 const bad=runNonlocal(base({electron:cp(2e6),hole:cp(2e6)}));assert.notEqual(bad.status,'converged');assert.equal(bad.probe,null);
 assert.throws(()=>runNonlocal(base({gridPoints:1602})));assert.throws(()=>runNonlocal(base({hole:{A:1,Ecrit:1,thresholdEv:1}})));
});


test('RPL no-II charge and Ramo impulse obey the source normalization; velocity controls time only',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const input=base({electron:cp(0,2),hole:cp(0,3),injection:{kind:'pair',position:.3*W},mc:{trials:20,seed:123,maxEvents:100,maxParticles:100,velocityElectron:200,velocityHole:100,timeBins:60}});
 const r=runNonlocalMc(input);assert.equal(r.statistics.M,1);assert.equal(r.statistics.F,1);
 near(r.impulse.integratedChargeOverQ,1,1e-13);near(r.impulse.maxEndTime,.7*W/200,1e-20);assert.ok(r.diagnostics.maxChargeBalanceError<1e-12);
 const slower=runNonlocalMc({...input,mc:{...input.mc,velocityElectron:100,velocityHole:50}});
 assert.equal(slower.statistics.M,1);near(slower.impulse.maxEndTime,2*r.impulse.maxEndTime,1e-20);near(slower.impulse.integratedChargeOverQ,1,1e-13);
 assert.throws(()=>runNonlocalMc({...input,mc:{trials:2,seed:1,maxEvents:10,maxParticles:10,timeBins:20}}));
});
test('RPL one-generation Bernoulli multiplication matches independent moments',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const input=base({electron:cp(2e6,E*W*.6),hole:cp(0),gridPoints:31,mc:{trials:6000,seed:9182,maxEvents:100,maxParticles:100}});
 const r=runNonlocalMc(input),p=1-Math.exp(-.8),mean=1+p,F=(1+3*p)/(mean*mean);
 assert.equal(r.status,'completed_mc_grid_unchecked');near(r.gainDistribution.reduce((s,p)=>s+p.probability,0),1,1e-14);assert.ok(Math.abs(r.statistics.M-mean)<5*r.statistics.MStandardError);
 assert.ok(Math.abs(r.statistics.F-F)<5*r.statistics.FApproxStandardError);assert.ok(r.diagnostics.maxChargeBalanceError<1e-12);
 const repeated=runNonlocalMc(input);assert.deepEqual(repeated.statistics,r.statistics);
});
test('RPL truncation never returns survivor-biased gain or noise statistics',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const r=runNonlocalMc(base({electron:cp(1e8),hole:cp(1e8),mc:{trials:10,seed:777,maxEvents:3,maxParticles:12}}));
 assert.equal(r.status,'truncated_statistics_withheld');assert.equal(r.statistics,null);assert.equal(r.impulse,null);assert.equal(r.gainDistribution,null);assert.ok(r.diagnostics.truncatedTrials>0); const global=runNonlocalMc(base({electron:cp(0),hole:cp(0),mc:{trials:20,seed:3,maxEvents:10,maxParticles:10,maxTotalParticles:10}}));
 assert.equal(global.status,'truncated_statistics_withheld');assert.equal(global.statistics,null);assert.equal(global.diagnostics.completedTrials,10);assert.equal(global.diagnostics.truncationReasons.total_particle_limit,10);
 const time=runNonlocalMc(base({electron:cp(0),hole:cp(0),mc:{trials:2,seed:3,maxEvents:10,maxParticles:10,velocityElectron:1,velocityHole:1,maxTime:W/2,timeBins:20}}));
 assert.equal(time.status,'truncated_statistics_withheld');assert.equal(time.statistics,null);assert.equal(time.impulse,null);assert.equal(time.diagnostics.maxChargeBalanceError,null);
});

test('nonuniform-field RPL mean independently agrees with deterministic recurrence under G(x)',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const input=base({fieldProfile:[{x:0,field:E},{x:W*.4,field:1.8*E},{x:W,field:1.2*E}],electron:{A:1e6,Ecrit:1.2e7,exponent:1.4,thresholdEv:2},hole:{A:2e5,Ecrit:1e7,exponent:1.8,thresholdEv:1},injection:{kind:'generation'},generationProfile:[{x:0,weight:0},{x:W*.3,weight:2},{x:W,weight:0}],gridPoints:51,mc:{trials:5000,seed:88372,maxEvents:1000,maxParticles:1000,velocityElectron:2000,velocityHole:1000,timeBins:70}});
 const deterministic=runNonlocal(input),mc=runNonlocalMc(input);
 assert.equal(mc.status,'completed_mc_grid_unchecked');assert.ok(Math.abs(mc.statistics.M-deterministic.probe.M)<5*mc.statistics.MStandardError+.001);
 near(mc.impulse.integratedChargeOverQ,mc.statistics.M,1e-12);assert.ok(mc.diagnostics.maxChargeBalanceError<1e-12);
});

test('uniform conversion remains finite without overflowing enabled times dead-space',()=>{
 near(enabledToBulk(1e308,1e3),.001,1e-18);
});
test('hole integrated-work inversion returns first reached edge of a zero-field plateau',()=>{
 const input=base({fieldProfile:[{x:0,field:0},{x:W*.2,field:0},{x:W,field:E}],electron:{A:0,Ecrit:E,exponent:1,thresholdEv:0},hole:{A:1e6,Ecrit:E,exponent:1,thresholdEv:4},injection:{kind:'hole'}});
 const r=runNonlocal(input);near(r.path.hole.deadEnd,W*.2,1e-18);near(r.path.hole.deadSpace,W*.8,1e-18);near(r.probe.M,1,1e-12);
 assert.throws(()=>runNonlocal(base({fieldProfile:[{x:0,field:-E},{x:W,field:-E}]})));
});



test('spatial drift-speed pieces conserve Ramo charge and approach the analytic linear-speed transit integral',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const input=base({electron:cp(0),hole:cp(0),mc:{trials:20,seed:319,maxEvents:100,maxParticles:100,timeBins:60,velocityProfile:[{x:0,velocityElectron:100,velocityHole:50},{x:.4*W,velocityElectron:300,velocityHole:100},{x:W,velocityElectron:200,velocityHole:150}]}});
 const electron=runNonlocalMc(input);near(electron.impulse.maxEndTime,.4*W/200+.6*W/250,1e-20);near(electron.impulse.integratedChargeOverQ,1,1e-13);
 const hole=runNonlocalMc({...input,injection:{kind:'hole'}});near(hole.impulse.maxEndTime,.4*W/75+.6*W/125,1e-20);near(hole.impulse.integratedChargeOverQ,1,1e-13);
 const linear=n=>Array.from({length:n},(_,i)=>({x:W*i/(n-1),velocityElectron:100+200*i/(n-1),velocityHole:50+100*i/(n-1)}));
 const coarse=runNonlocalMc({...input,mc:{...input.mc,velocityProfile:linear(2)}}),fine=runNonlocalMc({...input,mc:{...input.mc,velocityProfile:linear(201)}}),exact=W*Math.log(3)/200;
 assert.ok(Math.abs(fine.impulse.maxEndTime-exact)<Math.abs(coarse.impulse.maxEndTime-exact)/1000);assert.equal(fine.diagnostics.velocityProfileRefinementChecked,false);
});
test('velocity profile preserves seeded event gains exactly and scaling speeds changes time without charge loss',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const profile=[{x:0,velocityElectron:200,velocityHole:100},{x:.35*W,velocityElectron:120,velocityHole:80},{x:W,velocityElectron:500,velocityHole:300}];
 const input=base({electron:cp(2e6,E*W*.6),hole:cp(0),mc:{trials:1000,seed:883211,maxEvents:100,maxParticles:100,timeBins:75}});
 const scalar=runNonlocalMc({...input,mc:{...input.mc,velocityElectron:200,velocityHole:100}}),spatial=runNonlocalMc({...input,mc:{...input.mc,velocityProfile:profile}}),slower=runNonlocalMc({...input,mc:{...input.mc,velocityProfile:profile.map(p=>({...p,velocityElectron:p.velocityElectron/2,velocityHole:p.velocityHole/2}))}});
 assert.deepEqual(spatial.statistics,scalar.statistics);assert.deepEqual(spatial.gainDistribution,scalar.gainDistribution);assert.deepEqual(slower.statistics,spatial.statistics);
 near(spatial.impulse.integratedChargeOverQ,spatial.statistics.M,1e-12);near(slower.impulse.integratedChargeOverQ,spatial.statistics.M,1e-12);near(slower.impulse.maxEndTime,2*spatial.impulse.maxEndTime,1e-20);
 assert.ok(spatial.diagnostics.maxChargeBalanceError<1e-12);
});
test('velocity profile validates explicit domains and censors globally late flight pieces without survivor statistics',async()=>{
 const {runNonlocalMc}=await import('../core/nonlocal.mjs');
 const profile=[{x:0,velocityElectron:1,velocityHole:1},{x:.5*W,velocityElectron:1,velocityHole:1},{x:W,velocityElectron:100,velocityHole:100}];
 const input=base({electron:cp(0),hole:cp(0),mc:{trials:4,seed:42,maxEvents:10,maxParticles:10,velocityProfile:profile,timeBins:20,maxTime:W*.4}});
 const r=runNonlocalMc(input);assert.equal(r.status,'truncated_statistics_withheld');assert.equal(r.statistics,null);assert.equal(r.impulse,null);assert.equal(r.diagnostics.truncationReasons.time_limit,4);
 for(const speed of [1e-320]){
  const extreme=runNonlocalMc({...input,mc:{...input.mc,maxTime:undefined,velocityProfile:profile.map(p=>({...p,velocityElectron:speed,velocityHole:speed}))}});
  assert.equal(extreme.status,'truncated_statistics_withheld');assert.equal(extreme.impulse,null);assert.equal(extreme.diagnostics.truncationReasons.numeric_time_range,4);
 }
 assert.throws(()=>runNonlocalMc({...input,mc:{...input.mc,velocityElectron:1,velocityHole:1}}));
 for(const broken of [profile.map((p,i)=>i===0?{...p,x:W*.1}:p),profile.map((p,i)=>i===2?{...p,x:W*.9}:p),profile.map((p,i)=>i===1?{...p,x:0}:p),profile.map((p,i)=>i===1?{...p,velocityElectron:0}:p),profile.map((p,i)=>i===1?{...p,velocityHole:-1}:p),profile.map((p,i)=>i===1?{x:p.x,velocityElectron:1}:p)])assert.throws(()=>runNonlocalMc({...input,mc:{...input.mc,velocityProfile:broken}}));
});

