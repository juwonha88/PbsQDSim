import test from 'node:test';
import assert from 'node:assert/strict';
import {bernoulli,solveDd,runDd} from '../core/dd.mjs';
const Q=1.602176634e-19,EPS0=8.8541878128e-12,KB=1.380649e-23;
function close(a,b,rtol=1e-7,atol=0){assert.ok(Math.abs(a-b)<=atol+rtol*Math.abs(b),`${a} != ${b}`);}
function base(N=11){const x=Array.from({length:N},(_,i)=>i*1e-6/(N-1)),edge=Array(N-1),node=Array(N),ni=1e16;
 return{model:'dd',closure:'nondegenerate_uniform_band_sg',x,epsilonRelative:edge.fill(10),fixedCharge:node.fill(0),
 mobilityElectron:Array(N-1).fill(1e-3),mobilityHole:Array(N-1).fill(1e-3),temperatureK:300,intrinsicDensity:Array(N).fill(ni),generation:Array(N).fill(0),
 contacts:{left:{potential:0,nEq:ni,pEq:ni,sElectron:1e3,sHole:1e3},right:{potential:0,nEq:ni,pEq:ni,sElectron:1e3,sHole:1e3}},
 traps:null,recombination:null,impactIonization:false,alpha:Array(N-1).fill(0),beta:Array(N-1).fill(0),solver:{maxIterations:1500,tolerance:1e-10,damping:.4}};
}
function converged(r){assert.equal(r.status,'converged',`${r.status}: ${r.diagnostics.reason}; residual=${r.probe.maxRelativeResidual}`);}

test('SG Bernoulli function has zero limit, detailed-balance identity and finite strong-field limits',()=>{
 assert.equal(bernoulli(0),1);close(bernoulli(1e-8),1-5e-9,1e-15);
 for(const z of [.1,1,10])close(bernoulli(-z),Math.exp(z)*bernoulli(z),2e-15);
 assert.equal(bernoulli(1000),0);assert.equal(bernoulli(-1000),1000);
});

test('thermal equilibrium has no current, neutral charge and an actual zero-iteration residual',()=>{
 const p=base(),before=structuredClone(p),r=runDd(p);converged(r);assert.equal(r.probe.iterations,0);
 close(r.probe.currentDensity,0,0,1e-15);assert.equal(r.diagnostics.carrierSpaceChargeIncluded,true);
 assert.deepEqual(p,before);assert.deepEqual(r.state.n,p.intrinsicDensity);assert.equal(r.state.trapOccupancy,null);
 assert.ok(r.probe.maxRelativeResidual<=p.solver.tolerance);
});

test('bipolar diffusion with finite Robin exchange matches an independent quadratic solution',()=>{
 const p=base(),G=1e22,L=1e-6,s=p.contacts.left.sElectron,D=1e-3*KB*300/Q;
 p.x=p.x.map((_,i)=>(i/(p.x.length-1))**1.3*L);
 p.generation.fill(G);p.solver.damping=1;
 const r=solveDd(p);converged(r);
 for(let i=0;i<p.x.length;i++){
  const expected=1e16+G*L/(2*s)+G*p.x[i]*(L-p.x[i])/(2*D);
  close(r.state.n[i],expected,2e-12);close(r.state.p[i],expected,2e-12);
 }
 close(r.boundaryParticleFlux_m2_s.right.electron,G*L/2,1e-10);
 close(r.boundaryParticleFlux_m2_s.left.electron,-G*L/2,1e-10);
 assert.ok(r.diagnostics.maxElectronResidual_m2_s/(G*L)<1e-9);
 close(r.probe.generatedPairFlux_m2_s,G*L);
});

test('uniform-band SG equilibrium preserves Boltzmann carrier profiles without artificial diffusion current',()=>{
 const p=base(),vt=KB*300/Q,voltage=.03;
 p.contacts.right.potential=voltage;p.contacts.right.nEq=1e16*Math.exp(voltage/vt);p.contacts.right.pEq=1e16*Math.exp(-voltage/vt);
 p.initialState={potential:p.x.map(x=>voltage*x/1e-6),n:p.x.map(x=>1e16*Math.exp(voltage*x/1e-6/vt)),p:p.x.map(x=>1e16*Math.exp(-voltage*x/1e-6/vt)),trapOccupancy:null};
 // Explicit fixed charge neutralizes the chosen equilibrium mobile charge, yielding exactly linear potential.
 p.fixedCharge=p.initialState.n.map((n,i)=>Q*(n-p.initialState.p[i]));
 const r=solveDd(p);converged(r);assert.equal(r.probe.iterations,0);
 assert.ok(Math.max(...r.fieldProfile.map(v=>Math.abs(v.currentDensity)))<1e-9);
});

test('self-consistent mobile charge screens supplied fixed charge and satisfies Gauss law',()=>{
 const p=base(21),ni=1e20,rho=Q*1e19;
 p.intrinsicDensity.fill(ni);for(const c of Object.values(p.contacts)){c.nEq=ni;c.pEq=ni;}
 p.fixedCharge.fill(rho);p.solver.damping=.15;
 const r=solveDd(p);converged(r);
 const maximumPotential=Math.max(...r.state.potential),unscreened=rho*(1e-6)**2/(8*10*EPS0);
 assert.ok(maximumPotential>0&&maximumPotential<unscreened);
 assert.ok(r.state.n.some((n,i)=>Math.abs(n-r.state.p[i])>1e15));
 assert.ok(r.diagnostics.poissonRelativeResidual<1e-10);
 close(r.boundaryDisplacement_C_m2.right-r.boundaryDisplacement_C_m2.left,r.diagnostics.chargeIntegral_C_m2,1e-10,1e-20);
});

test('stationary trap occupancy and charge use supplied rates and donor/acceptor definitions',()=>{
 for(const type of ['acceptor','donor']){
  const p=base(),Nt=1e18,ni=1e16,cn=1e-14,cp=2e-14;
  p.traps={type,density:Array(p.x.length).fill(Nt),captureElectron:cn,captureHole:cp,emissionElectron:cn*ni,emissionHole:cp*ni};
  p.fixedCharge.fill(type==='acceptor'?Q*Nt/2:-Q*Nt/2);
  const r=solveDd(p);converged(r);r.state.trapOccupancy.forEach(f=>close(f,.5));
  r.rhoNode_C_m3.forEach(v=>close(v,0,0,1e-15));
  assert.ok(r.profile.every(v=>Math.abs(v.electronTrapCaptureNet)<1e4&&Math.abs(v.holeTrapCaptureNet)<1e4));
 }
});

test('explicit bulk recombination is zero at np=ni squared and generates below equilibrium',()=>{
 const p=base();p.recombination={bimolecular:1e-15,augerElectron:1e-40,augerHole:2e-40};
 const r=solveDd(p);converged(r);close(r.probe.integratedBulkRecombination_m2_s,0,0,1e-10);
 const lower=base();lower.recombination=p.recombination;for(const c of Object.values(lower.contacts)){c.nEq=1e15;c.pEq=1e15;}
 const a=solveDd(lower);converged(a);assert.ok(a.probe.integratedBulkRecombination_m2_s<0);
});

test('BE storage with reflecting contacts preserves a known uniform optical injection increment',()=>{
 const p=base(),dt=1e-8,G=1e22;
 for(const c of Object.values(p.contacts)){c.sElectron=0;c.sHole=0;}
 const previous={n:Array(p.x.length).fill(1e16),p:Array(p.x.length).fill(1e16),potential:Array(p.x.length).fill(0),trapOccupancy:null};
 const before=structuredClone(previous);p.generation.fill(G);p.solver.damping=1;
 const r=solveDd(p,{previousState:previous,dt});converged(r);
 r.state.n.forEach(n=>close(n,1e16+dt*G,1e-12));r.state.p.forEach(n=>close(n,1e16+dt*G,1e-12));
 assert.deepEqual(previous,before);assert.equal(r.diagnostics.transient,true);
 assert.ok(Math.abs(r.diagnostics.chargeContinuityError_A_m2)<1e-12);
});

test('BE trap kinetics retains trap memory and balances electron capture against trap charge',()=>{
 const p=base(),N=p.x.length,n0=1e18,Nt=1e16,dt=1e-5,cn=1e-14;
 p.intrinsicDensity.fill(n0);for(const c of Object.values(p.contacts)){c.nEq=n0;c.pEq=n0;c.sElectron=0;c.sHole=0;}
 p.traps={type:'acceptor',density:Array(N).fill(Nt),captureElectron:cn,captureHole:0,emissionElectron:0,emissionHole:0};
 const previous={n:Array(N).fill(n0),p:Array(N).fill(n0),potential:Array(N).fill(0),trapOccupancy:Array(N).fill(0)};
 p.solver.damping=.25;
 const r=solveDd(p,{previousState:previous,dt});converged(r);
 let lo=0,hi=1;for(let k=0;k<80;k++){const f=(lo+hi)/2,n=n0-Nt*f;const rhs=dt*cn*n/(1+dt*cn*n);if(f<rhs)lo=f;else hi=f;}const expected=(lo+hi)/2;
 for(let i=0;i<N;i++){close(r.state.trapOccupancy[i],expected,3e-6);close(r.state.n[i]+Nt*r.state.trapOccupancy[i],n0,3e-8);close(r.state.p[i],n0,3e-8);}
 assert.ok(expected<.2); // Steady occupancy would incorrectly be 1 for this capture-only trap.
 assert.ok(Math.abs(r.diagnostics.chargeContinuityError_A_m2)<1e-6);
});

test('BE terminal current includes endpoint half-volume displacement and satisfies charge continuity',()=>{
 const p=base(9),old=solveDd(p);converged(old);p.contacts.right.potential=.03;p.mobilityHole.fill(2e-3);p.solver.damping=.25;
 const dt=1e-8,r=solveDd(p,{previousState:old.state,dt});converged(r);
 const totalLeft=r.probe.currentDensityLeft_A_m2+(r.boundaryDisplacement_C_m2.left-old.boundaryDisplacement_C_m2.left)/dt;
 const totalRight=r.probe.currentDensityRight_A_m2+(r.boundaryDisplacement_C_m2.right-old.boundaryDisplacement_C_m2.right)/dt;
 close(totalLeft,totalRight,2e-8,1e-8);
 close(r.boundaryCurrents_A_m2.left.total,totalLeft,1e-12);close(r.boundaryCurrents_A_m2.right.total,totalRight,1e-12);
 assert.ok(Math.abs(r.diagnostics.gaussBalanceError_C_m2)<1e-15);
});

test('local II is an explicit same-input switch with paired source and self-consistent field feedback',()=>{
 const p=base();p.contacts.right.potential=.03;p.generation.fill(1e22);p.alpha.fill(2e4);p.beta.fill(1e4);p.solver.damping=.25;
 const before=structuredClone(p),off=solveDd(p);converged(off);p.impactIonization=true;const on=solveDd(p);converged(on);
 assert.equal(off.probe.integratedIIGeneration_m2_s,0);assert.ok(on.probe.integratedIIGeneration_m2_s>0);
 assert.equal(Object.hasOwn(on.probe,'multiplication'),false);
 const onInput=structuredClone(on.input);onInput.impactIonization=false;assert.deepEqual(onInput,before);
 assert.ok(on.diagnostics.maxRelativeResidual<=p.solver.tolerance);
});

test('both voltage signs are allowed and no absolute field replacement is applied',()=>{
 for(const voltage of [-.02,.02]){const p=base();p.contacts.right.potential=voltage;const r=solveDd(p);converged(r);
  const integral=r.fieldProfile.reduce((s,v,i)=>s+v.field*(p.x[i+1]-p.x[i]),0);close(integral,-voltage,1e-10);
  assert.ok(r.probe.currentDensity*voltage<0);
 }
});

test('iteration exhaustion is reported honestly and required material closures are not filled implicitly',()=>{
 const p=base();p.generation.fill(1e23);p.solver.maxIterations=1;p.solver.damping=.1;p.solver.tolerance=1e-14;
 const r=solveDd(p);assert.equal(r.status,'not_converged');assert.equal(r.converged,false);assert.equal(r.diagnostics.termination,'iteration_limit');
 assert.ok(r.probe.maxRelativeResidual>p.solver.tolerance);
 const missing=base();delete missing.traps;assert.throws(()=>solveDd(missing),/traps/);
 const hetero=base();hetero.intrinsicDensity[2]*=2;assert.throws(()=>solveDd(hetero),/uniform-band/);
 assert.throws(()=>solveDd(base(),{dt:1e-8}),/previousState/);
});

function mobilityTable(values){return {quantity:'mobility',unit:'m2/(V*s)',axes:[{name:'temperatureK',unit:'K',values:[300,400]},{name:'fieldMagnitudeV_m',unit:'V/m',values:[0,1e5]}],values};}
function useMobilityTables(p,electron,hole){delete p.mobilityElectron;delete p.mobilityHole;p.mobilityTables={electron,hole};return p;}

test('field/temperature mobility tables are evaluated at the final self-consistent field rather than the initial field',()=>{
 const p=base(15),ni=1e20;p.temperatureK=350;p.intrinsicDensity.fill(ni);p.fixedCharge.fill(Q*1e19);
 for(const c of Object.values(p.contacts)){c.nEq=ni;c.pEq=ni;}p.contacts.right.potential=.02;p.solver.damping=.15;
 useMobilityTables(p,mobilityTable([[1e-3,2e-3],[3e-3,4e-3]]),mobilityTable([[.5e-3,1e-3],[1.5e-3,2e-3]]));
 const before=structuredClone(p),r=solveDd(p);converged(r);assert.deepEqual(p,before);
 assert.ok(r.fieldProfile.some(e=>Math.abs(e.fieldMagnitude_V_m-2e4)>100));
 for(const e of r.fieldProfile){const expected=2e-3+1e-3*e.fieldMagnitude_V_m/1e5;close(e.mobilityElectron_m2_Vs,expected,1e-12);close(e.mobilityHole_m2_Vs,expected/2,1e-12);}
 assert.equal(r.diagnostics.mobilityModel,'explicit condition tables');assert.ok(r.diagnostics.maxRelativeResidual<=p.solver.tolerance);
});

test('independent generalized ionization exponents follow the current physical field and II-off retains supplied laws',()=>{
 const p=base();delete p.alpha;delete p.beta;p.contacts.right.potential=.03;p.generation.fill(1e22);p.impactIonization=true;
 p.ionizationLaws={electron:{A:5e4,Ecrit:2e4,exponent:1.4},hole:{A:2e4,Ecrit:4e4,exponent:1.6}};
 const r=solveDd(p);converged(r);assert.ok(r.probe.integratedIIGeneration_m2_s>0);
 for(const e of r.fieldProfile){const F=Math.abs(e.field);close(e.alpha_per_m,5e4*Math.exp(-((2e4/F)**1.4)),1e-12);close(e.beta_per_m,2e4*Math.exp(-((4e4/F)**1.6)),1e-12);close(e.generationII,e.alpha_per_m*Math.abs(e.electronParticleFlux)+e.beta_per_m*Math.abs(e.holeParticleFlux),1e-12);}
 const offInput=structuredClone(p);offInput.impactIonization=false;const off=solveDd(offInput);converged(off);
 assert.equal(off.probe.integratedIIGeneration_m2_s,0);assert.deepEqual(off.input.ionizationLaws,p.ionizationLaws);
 off.fieldProfile.forEach(e=>{assert.equal(e.alpha_per_m,0);assert.equal(e.beta_per_m,0);assert.ok(e.suppliedAlpha_per_m>0&&e.suppliedBeta_per_m>0);});
 const missingExponent=structuredClone(p);delete missingExponent.ionizationLaws.hole.exponent;assert.throws(()=>solveDd(missingExponent),/exponent/);
});

test('ionization tables are separate explicit coefficients and ambiguous material inputs are rejected',()=>{
 const p=base();delete p.alpha;delete p.beta;p.contacts.right.potential=.02;p.generation.fill(1e22);p.impactIonization=true;
 const table=value=>({quantity:'ionizationCoefficient',unit:'1/m',axes:[{name:'fieldMagnitudeV_m',unit:'V/m',values:[0,1e6]}],values:[value,value]});
 p.ionizationTables={electron:table(1e4),hole:table(2e4)};const r=solveDd(p);converged(r);
 r.fieldProfile.forEach(e=>{close(e.alpha_per_m,1e4,1e-12);close(e.beta_per_m,2e4,1e-12);});
 const ambiguous=structuredClone(p);ambiguous.alpha=Array(p.x.length-1).fill(0);assert.throws(()=>solveDd(ambiguous),/exclusively/);
 const mobilityAmbiguous=base();mobilityAmbiguous.mobilityTables={electron:mobilityTable([[1e-3,1e-3],[1e-3,1e-3]]),hole:mobilityTable([[1e-3,1e-3],[1e-3,1e-3]])};assert.throws(()=>solveDd(mobilityAmbiguous),/exclusively/);
 const wrongAxis=useMobilityTables(base(),mobilityTable([[1e-3,1e-3],[1e-3,1e-3]]),mobilityTable([[1e-3,1e-3],[1e-3,1e-3]]));wrongAxis.mobilityTables.electron.axes[1].unit='V/cm';assert.throws(()=>solveDd(wrongAxis),/axes/);
});

test('table-domain and zero-mobility failures are explicit initially and preserve the last valid state during iteration',()=>{
 const table=(upper,mu)=>({quantity:'mobility',unit:'m2/(V*s)',axes:[{name:'fieldMagnitudeV_m',unit:'V/m',values:[0,upper]}],values:[mu,mu]});
 const outside=useMobilityTables(base(),table(1e4,1e-3),table(1e4,1e-3));outside.contacts.right.potential=.03;
 assert.throws(()=>solveDd(outside),/범위/);
 const zero=useMobilityTables(base(),table(1e5,0),table(1e5,1e-3));assert.throws(()=>solveDd(zero),/mobility/);
 const later=useMobilityTables(base(),table(1,1e-3),table(1,1e-3));later.fixedCharge.fill(Q*1e19);
 const before=structuredClone(later),r=solveDd(later);assert.equal(r.status,'not_converged');assert.equal(r.diagnostics.termination,'numerical_failure');assert.match(r.diagnostics.reason,/범위/);
 assert.deepEqual(later,before);assert.ok(r.state.potential.every(v=>v===0));r.fieldProfile.forEach(e=>close(e.mobilityElectron_m2_Vs,1e-3,1e-12));
});
