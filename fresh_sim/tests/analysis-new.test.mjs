import test from 'node:test';
import assert from 'node:assert/strict';
import {invertPair,parts,withChanges,runSweep,runCompare,runFit} from '../core/analysis.mjs';
import {runCoupled} from '../core/coupled.mjs';
import {compute,computeLeaf} from '../service.mjs';

function close(a,b,tol=1e-7){assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-300),`${a} != ${b}`);}
function device(){return {model:'device',closure:'fixed_charge_unidirectional_local_drift',velocityModel:'linear_mobility',
  electrostatics:{x_m:[0,.1,1],relativePermittivity_cell:[2,5],fixedCharge_C_m3_cell:[0,0],leftVoltage_V:0,rightVoltage_V:1},
  electronMobility_m2_Vs_cell:[2,2],holeMobility_m2_Vs_cell:[3,3],primaryGeneration_m3_s_cell:[4,2],
  electronInjection_m2_s:1,holeInjection_m2_s:0,alpha_per_m_cell:[.2,.2],beta_per_m_cell:[.1,.1],impactIonization:true};}
function fit(){return {model:'fit',base:{model:'local',a:.5,b:0,x:0},
 parameters:[{path:'a',min:-10,max:10,scale:'linear'},{path:'b',min:-10,max:10,scale:'linear'}],
 rows:[-1,0,1,2].map(x=>({split:'calibration',overrides:{x},observed:{'probe.y':3*x-4},sigma:{'probe.y':.25}}))
  .concat([{split:'holdout',overrides:{x:3},observed:{'probe.y':999},sigma:{'probe.y':.5}}]),maxEvaluations:500,tolerance:1e-8};}
const linear=p=>({probe:{y:p.a*p.x+p.b}});

test('inverse coefficients have independently known zero, pure-carrier and equal limits',()=>{
 const zero=invertPair(1,1,2);assert.equal(zero.alpha,0);assert.equal(zero.beta,0);assert.equal(zero.k,null);
 close(invertPair(Math.exp(.8),1,2).alpha,.4);close(invertPair(1,Math.exp(.6),2).beta,.3);
 const equal=invertPair(2,2,2);close(equal.alpha,.25);close(equal.beta,.25);close(equal.Me,2);close(equal.Mh,2);
 const near=invertPair(2+1e-12,2,2);close(near.alpha,.25,1e-10);close(near.beta,.25,1e-10);
 assert.throws(()=>invertPair(2,2,0));assert.throws(()=>invertPair(.9,2,1));
});

test('parameter paths reject prototype pollution and mutate only explicit existing fields',()=>{
 for(const path of ['__proto__.polluted','a.constructor.prototype.polluted','a.prototype.x','a..x'])assert.throws(()=>parts(path));
 const base={a:{x:2},other:[3]};const updated=withChanges(base,{'a.x':7,'other.0':8});
 assert.deepEqual(base,{a:{x:2},other:[3]});assert.deepEqual(updated,{a:{x:7},other:[8]});
 assert.throws(()=>withChanges(base,{'a.new':4}));assert.throws(()=>withChanges(base,{'a.constructor.prototype.polluted':true}));
 assert.equal({}.polluted,undefined);
});

test('sweep changes only requested conditions and preserves null observations',()=>{
 const base={model:'local',temperature:300,width:2,aux:{fixed:11}};const before=structuredClone(base),seen=[];
 const r=runSweep({model:'sweep',base,axis:{path:'temperature',values:[250,350]},metrics:['probe.value','probe.unsupported']},p=>{
  seen.push(p);return{status:'computed',probe:{value:p.temperature*p.width,unsupported:null}};
 });
 assert.deepEqual(base,before);assert.deepEqual(seen.map(p=>p.temperature),[250,350]);
 seen.forEach(p=>{assert.equal(p.width,2);assert.deepEqual(p.aux,{fixed:11});});
 assert.deepEqual(r.rows.map(x=>x['probe.value']),[500,700]);assert.equal(r.rows[0]['probe.unsupported'],null);
 assert.throws(()=>runSweep({base,axis:{path:'missing',values:[2]},metrics:['probe.value']},()=>({probe:{value:1}})));
});

test('II comparison actually keeps background input identical and never mutates it',()=>{
 const base=device(),before=structuredClone(base),r=runCompare({model:'compare',base,metrics:['probe.multiplication','probe.currentMagnitude_A_m2']},computeLeaf);
 const off=structuredClone(r.off.input),on=structuredClone(r.on.input);assert.equal(off.impactIonization,false);assert.equal(on.impactIonization,true);
 delete off.impactIonization;delete on.impactIonization;assert.deepEqual(off,on);assert.deepEqual(base,before);
 assert.ok(r.rows.find(x=>x.metric==='probe.multiplication').difference>0);
 assert.deepEqual(r.off.details.electrostatics,r.on.details.electrostatics);
});

test('synthetic fit recovers parameters with explicit sigma; holdout does not influence calibration',()=>{
 const a=fit(),before=structuredClone(a),ra=runFit(a,linear);
 close(ra.parameters[0].value,3);close(ra.parameters[1].value,-4);assert.equal(ra.probe.identified,true);
 assert.ok(ra.probe.objective<1e-10);assert.ok(ra.probe.holdoutObjective>1e6);assert.deepEqual(a,before);
 const b=fit();b.rows.at(-1).observed['probe.y']=-1e20;const rb=runFit(b,linear);
 close(rb.parameters[0].value,ra.parameters[0].value,1e-12);close(rb.parameters[1].value,ra.parameters[1].value,1e-12);
 close(rb.probe.objective,ra.probe.objective,1e-12);
 // Known linear-regression Fisher inverse: var(slope)=sigma²/sum((x-mean)²)=.0625/5.
 close(ra.parameters[0].standardError,Math.sqrt(.0625/5),2e-6);
 const missing=fit();delete missing.rows[0].sigma;assert.throws(()=>runFit(missing,linear),/sigma/);
});

test('degenerate calibration reports unidentified parameters without invented intervals',()=>{
 const p=fit();p.rows=p.rows.filter(r=>r.split==='calibration');p.rows.forEach(r=>{r.overrides={x:0};r.observed={'probe.y':5};});
 const r=runFit(p,x=>({probe:{y:x.a+x.b}}));
 assert.equal(r.probe.identified,false);assert.equal(r.diagnostics.correlation,null);
 r.parameters.forEach(v=>{assert.equal(v.standardError,null);assert.equal(v.lower95,null);assert.equal(v.upper95,null);});
});

test('coupled field respects physical sign and reports interpolation voltage difference',()=>{
 const p={model:'coupled',device:device(),fieldInterpolation:'cell-centre-linear',avalanche:{model:'nonlocal',
  fieldProfile:[{x:0,field:99},{x:1,field:99}],
  electron:{A:0,Ecrit:1,exponent:1.3,thresholdEv:0},hole:{A:0,Ecrit:1,exponent:1.6,thresholdEv:0},
  injection:{kind:'electron'},gridPoints:21,refine:false,relativeTolerance:.01,residualTolerance:1e-8}};
 const before=structuredClone(p),r=compute(p);
 assert.deepEqual(p,before);close(r.probe.nonlocalMultiplication,1);
 assert.ok(r.probe.localMultiplication>1);assert.ok(Math.abs(r.probe.fieldVoltageDifference)>.05);
 assert.ok(r.fieldProfile.every(v=>v.field>0));
 close(r.fieldProfile[1].field,-r.device.details.electrostatics.field_V_m_cell[0]);
 close(r.probe.originalVoltage,1);assert.notEqual(r.probe.mappedVoltage,r.probe.originalVoltage);
 assert.equal(r.avalanche.input.electron.A,0);
 const reversed=structuredClone(p);reversed.device.electrostatics.rightVoltage_V=-1;
 assert.throws(()=>compute(reversed),/E<0/);
});

test('inverse remains finite when the two injection gains are extremely different',()=>{
 const width=1,Me=2,Mh=1e300,r=invertPair(Me,Mh,width);
 const expectedAlpha=(Me-1)*(Math.log(Mh)-Math.log(Me))/(Mh-Me);
 const expectedBeta=(Mh-1)*(Math.log(Mh)-Math.log(Me))/(Mh-Me);
 close(r.alpha,expectedAlpha,1e-12);close(r.beta,expectedBeta,1e-12);
 assert.ok(Number.isFinite(r.alpha)&&Number.isFinite(r.beta));
});

test('explicit evaluation budgets are never exceeded inside a simplex iteration',()=>{
 for(const maxEvaluations of [31,33]){
  const p=fit();p.base.b=.1;p.maxEvaluations=maxEvaluations;p.tolerance=1e-14;
  const r=runFit(p,linear);assert.ok(r.probe.evaluations<=maxEvaluations,`${r.probe.evaluations} > ${maxEvaluations}`);
 }
});

test('sweep retains valid rows and reports breakdown rows without discarding the sweep',()=>{
 const base=device();const r=compute({model:'sweep',base,cases:[{label:'below',overrides:{}},
  {label:'above',overrides:{alpha_per_m_cell:[2,2],beta_per_m_cell:[2,2]}}],metrics:['probe.multiplication']});
 assert.equal(r.rows.length,2);assert.ok(r.rows[0]['probe.multiplication']>1);
 assert.equal(r.rows[1].status,'breakdown');assert.equal(r.rows[1]['probe.multiplication'],null);
 assert.throws(()=>runSweep({base,axis:{path:'electrostatics.rightVoltage_V',values:[1]},metrics:['probe.misspelled']},computeLeaf));
});
