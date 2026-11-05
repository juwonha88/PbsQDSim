// Fixed-charge 1D electrostatics and low-photocurrent local drift transport.
// Scientific scope and derivations: ../research/device_contract.md.
export const ELEMENTARY_CHARGE_C = 1.602176634e-19;
export const VACUUM_PERMITTIVITY_F_m = 8.8541878128e-12;

function finite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${name}: finite number required`);
  return value;
}
function array(values, count, name, kind = 'finite') {
  if (!Array.isArray(values) || values.length !== count) throw new Error(`${name}: ${count} explicit values required`);
  return values.map((v, i) => {
    finite(v, `${name}[${i}]`);
    if (kind === 'positive' && v <= 0) throw new Error(`${name}[${i}]: positive value required`);
    if (kind === 'nonnegative' && v < 0) throw new Error(`${name}[${i}]: nonnegative value required`);
    return v;
  });
}
function checked(value, name) {
  if (!Number.isFinite(value)) throw new Error(`${name}: numerical range exceeded`);
  return value;
}
function ratio(error, scale) { return scale === 0 ? (error === 0 ? 0 : null) : error / scale; }
function sum(values) { return values.reduce((a, b) => a + b, 0); }
function maxabs(values) { return values.reduce((m, v) => Math.max(m, Math.abs(v)), 0); }

export function solvePoisson(input) {
  if (!input || typeof input !== 'object') throw new Error('electrostatics input required');
  if (!Array.isArray(input.x_m) || input.x_m.length < 2 || input.x_m.length > 4097) throw new Error('x_m: 2–4097 nodes required');
  const x = input.x_m.map((v, i) => finite(v, `x_m[${i}]`));
  const N = x.length - 1;
  const h = Array.from({length:N}, (_, i) => {
    const d = x[i + 1] - x[i];
    if (!(d > 0) || !Number.isFinite(d)) throw new Error('x_m: strictly increasing finite coordinates required');
    return d;
  });
  const er = array(input.relativePermittivity_cell, N, 'relativePermittivity_cell', 'positive');
  const rho = array(input.fixedCharge_C_m3_cell, N, 'fixedCharge_C_m3_cell');
  const left = finite(input.leftVoltage_V, 'leftVoltage_V');
  const right = finite(input.rightVoltage_V, 'rightVoltage_V');
  const eps = er.map(v => v * VACUUM_PERMITTIVITY_F_m);
  const conductance = eps.map((v, i) => checked(v / h[i], 'electrostatic conductance'));
  const interior = N - 1;
  const diagonal = new Array(interior), upper = new Array(interior), lower = new Array(interior), rhs = new Array(interior);
  for (let j = 0; j < interior; j++) {
    const i = j + 1;
    lower[j] = -conductance[i - 1];
    upper[j] = -conductance[i];
    diagonal[j] = conductance[i - 1] + conductance[i];
    rhs[j] = (rho[i - 1] * h[i - 1] + rho[i] * h[i]) / 2;
    if (j === 0) { rhs[j] += conductance[0] * left; lower[j]=0; }
    if (j === interior - 1) { rhs[j] += conductance[N - 1] * right; upper[j]=0; }
  }
  for (let j = 1; j < interior; j++) {
    if (!(diagonal[j - 1] > 0)) throw new Error('Poisson numerical conditioning failure');
    const factor = lower[j] / diagonal[j - 1];
    diagonal[j] -= factor * upper[j - 1];
    rhs[j] -= factor * rhs[j - 1];
  }
  const potential = new Array(N + 1);
  potential[0] = left; potential[N] = right;
  for (let j = interior - 1; j >= 0; j--) {
    if (!(diagonal[j] > 0)) throw new Error('Poisson numerical conditioning failure');
    potential[j + 1] = checked((rhs[j] - upper[j] * potential[j + 2]) / diagonal[j], 'potential');
  }
  const field = h.map((d, i) => checked(-(potential[i + 1] - potential[i]) / d, 'electric field'));
  const displacement = field.map((v, i) => checked(eps[i] * v, 'electric displacement'));
  const residuals = [];
  for (let i = 1; i < N; i++) residuals.push(displacement[i] - displacement[i - 1] - (rho[i - 1] * h[i - 1] + rho[i] * h[i]) / 2);
  const integratedCharge = sum(rho.map((v, i) => v * h[i]));
  const leftDisplacement = displacement[0] - rho[0] * h[0] / 2;
  const rightDisplacement = displacement[N - 1] + rho[N - 1] * h[N - 1] / 2;
  const gaussError = rightDisplacement - leftDisplacement - integratedCharge;
  const voltageError = -sum(field.map((v, i) => v * h[i])) - (right - left);
  const scale = Math.max(maxabs(displacement), maxabs(rho.map((v, i) => v * h[i])));
  return {
    model:'fixed_charge_poisson_1d', status:'solved', x_m:x, widths_m:h,
    potential_V:potential, field_V_m_cell:field, displacement_C_m2_cell:displacement,
    relativePermittivity_cell:er, fixedCharge_C_m3_cell:rho,
    diagnostics:{poissonResidual_C_m2:residuals, maxPoissonResidual_C_m2:maxabs(residuals),
      relativePoissonResidual:ratio(maxabs(residuals), scale), integratedFixedCharge_C_m2:integratedCharge,
      leftBoundaryDisplacement_C_m2:leftDisplacement, rightBoundaryDisplacement_C_m2:rightDisplacement,
      gaussBalanceError_C_m2:gaussError, voltageBalanceError_V:voltageError,
      carrierSpaceChargeIncluded:false, fermiStatisticsIncluded:false, dopantIonizationSolved:false},
  };
}

// phi1(z) = (exp(z)-1)/z; phi2(z) = (exp(z)-1-z)/z^2.
// Series evaluate removable singularities, not alternative physical assumptions.
function phi1(z) {
  if (Math.abs(z) < 1e-5) return 1 + z / 2 + z*z / 6 + z**3 / 24 + z**4 / 120;
  return Math.expm1(z) / z;
}
function phi2(z) {
  if (Math.abs(z) < 1e-4) return .5 + z / 6 + z*z / 24 + z**3 / 120 + z**4 / 720;
  return (Math.expm1(z) - z) / (z*z);
}
function driftInputs(input) {
  if (input.closure !== 'fixed_charge_unidirectional_local_drift') throw new Error('closure must explicitly be fixed_charge_unidirectional_local_drift');
  if (input.velocityModel !== 'linear_mobility') throw new Error('velocityModel must explicitly be linear_mobility');
  const electrostatics = solvePoisson(input.electrostatics);
  const N = electrostatics.widths_m.length;
  if (electrostatics.field_V_m_cell.some(v => !(v < 0))) throw new Error('unidirectional drift requires E<0 in every cell (electron +x, hole -x); zero/reversing field requires another transport model');
  const muN = array(input.electronMobility_m2_Vs_cell, N, 'electronMobility_m2_Vs_cell', 'positive');
  const muP = array(input.holeMobility_m2_Vs_cell, N, 'holeMobility_m2_Vs_cell', 'positive');
  const speedN = muN.map((v, i) => checked(v * -electrostatics.field_V_m_cell[i], 'electron drift speed'));
  const speedP = muP.map((v, i) => checked(v * -electrostatics.field_V_m_cell[i], 'hole drift speed'));
  if (speedN.some(v => !(v > 0)) || speedP.some(v => !(v > 0))) throw new Error('positive finite drift speeds required');
  return {electrostatics,N,muN,muP,speedN,speedP};
}

export function solveDriftDevice(input) {
  const {electrostatics:es,N,muN,muP,speedN,speedP} = driftInputs(input);
  const h = es.widths_m;
  const G = array(input.primaryGeneration_m3_s_cell, N, 'primaryGeneration_m3_s_cell', 'nonnegative');
  const suppliedAlpha = array(input.alpha_per_m_cell, N, 'alpha_per_m_cell', 'nonnegative');
  const suppliedBeta = array(input.beta_per_m_cell, N, 'beta_per_m_cell', 'nonnegative');
  if (typeof input.impactIonization !== 'boolean') throw new Error('impactIonization: explicit boolean required');
  const alpha = suppliedAlpha.map(v => input.impactIonization ? v : 0);
  const beta = suppliedBeta.map(v => input.impactIonization ? v : 0);
  const electronInjection = finite(input.electronInjection_m2_s, 'electronInjection_m2_s');
  const holeInjection = finite(input.holeInjection_m2_s, 'holeInjection_m2_s');
  if (electronInjection < 0 || holeInjection < 0) throw new Error('injection particle fluxes must be nonnegative');
  // Select the transfer direction with nonnegative integrated alpha-beta.
  // This avoids loss of the subcritical denominator in pure-hole large-gain limits.
  const reverseTransfer=sum(h.map((d,i)=>(alpha[i]-beta[i])*d))<0;
  let A=1, B=0, C=0;
  for (let j=0;j<N;j++) {
    const i=reverseTransfer?N-1-j:j;
    const aLocal=reverseTransfer?beta[i]:alpha[i], bLocal=reverseTransfer?alpha[i]:beta[i];
    const z=(aLocal-bLocal)*h[i], a=Math.exp(z), L=h[i]*phi1(z);
    A=a*A; B=a*B+bLocal*L; C=a*C+G[i]*L;
    if (![A,B,C].every(Number.isFinite)) return {status:'numerical_limit', electrostatics:es, diagnostics:{reason:'local transport transfer exceeds floating-point range',cell:i}};
  }
  const denominator=1-B;
  if (!(denominator>0)) return {status:'breakdown',electrostatics:es,diagnostics:{reason:'No stable subcritical local avalanche solution (feedback integral >= 1)',feedbackIntegral:B,denominator}};
  const S=(A*(reverseTransfer?holeInjection:electronInjection)+C+(reverseTransfer?electronInjection:holeInjection))/denominator;
  if (!Number.isFinite(S)) return {status:'numerical_limit',electrostatics:es,diagnostics:{reason:'terminal particle flux exceeds floating-point range',feedbackIntegral:B}};
  const fn=new Array(N+1), fp=new Array(N+1);
  fn[0]=electronInjection; fp[N]=holeInjection;
  for(let i=0;i<N;i++) {
    const z=(alpha[i]-beta[i])*h[i];
    fn[i+1]=Math.exp(z)*fn[i]+(beta[i]*S+G[i])*h[i]*phi1(z);
  }
  for(let i=N-1;i>=0;i--) {
    const z=(beta[i]-alpha[i])*h[i];
    fp[i]=Math.exp(z)*fp[i+1]+(alpha[i]*S+G[i])*h[i]*phi1(z);
  }
  const avgN=[],avgP=[],densityN=[],densityP=[],gII=[],resN=[],resP=[];
  for(let i=0;i<N;i++) {
    const z=(alpha[i]-beta[i])*h[i];
    avgN[i]=fn[i]*phi1(z)+(beta[i]*S+G[i])*h[i]*phi2(z);
    avgP[i]=fp[i+1]*phi1(-z)+(alpha[i]*S+G[i])*h[i]*phi2(-z);
    densityN[i]=avgN[i]/speedN[i]; densityP[i]=avgP[i]/speedP[i];
    gII[i]=alpha[i]*avgN[i]+beta[i]*avgP[i];
    resN[i]=fn[i+1]-fn[i]-(G[i]+gII[i])*h[i];
    resP[i]=fp[i]-fp[i+1]-(G[i]+gII[i])*h[i];
  }
  if (![...fn,...fp,...densityN,...densityP,...gII].every(Number.isFinite)) return {status:'numerical_limit',electrostatics:es,diagnostics:{reason:'profile exceeds floating-point range'}};
  const primary=sum(G.map((v,i)=>v*h[i]));
  const avalanche=sum(gII.map((v,i)=>v*h[i]));
  const primaryFlux=electronInjection+holeInjection+primary;
  const omittedMobileCharge=densityP.map((p,i)=>ELEMENTARY_CHARGE_C*(p-densityN[i]));
  const currents=fn.map((v,i)=>-ELEMENTARY_CHARGE_C*(v+fp[i]));
  const fluxMismatch=maxabs(fn.map((v,i)=>v+fp[i]-S));
  const continuityError=Math.max(maxabs(resN),maxabs(resP));
  const currentSpread=Math.max(...currents)-Math.min(...currents);
  return {
    status:'solved',model:'fixed_charge_unidirectional_local_drift',electrostatics:es,
    orientation:'E<0; electrons move +x and holes move -x; conventional current is negative',
    supplied_alpha_per_m_cell:suppliedAlpha,supplied_beta_per_m_cell:suppliedBeta,
    effective_alpha_per_m_cell:alpha,effective_beta_per_m_cell:beta,
    electronFlux_m2_s_face:fn,holeFlux_m2_s_face:fp,totalCurrent_A_m2_face:currents,
    electronMobility_m2_Vs_cell:muN,holeMobility_m2_Vs_cell:muP,
    electronSpeed_m_s_cell:speedN,holeSpeed_m_s_cell:speedP,
    electronDensity_m3_cell:densityN,holeDensity_m3_cell:densityP,
    generationPrimary_m3_s_cell:G,generationII_m3_s_cell:gII,recombination_m3_s_cell:h.map(()=>0),
    omittedMobileCharge_C_m3_cell:omittedMobileCharge,
    terminal:{particleFlux_m2_s:S,current_A_m2:-ELEMENTARY_CHARGE_C*S,currentMagnitude_A_m2:ELEMENTARY_CHARGE_C*S,
      primaryParticleFlux_m2_s:primaryFlux,multiplication:primaryFlux>0?S/primaryFlux:null,
      integratedPrimaryPairs_m2_s:primary,integratedIIPairs_m2_s:avalanche,
      electronTransit_s:sum(h.map((d,i)=>d/speedN[i])),holeTransit_s:sum(h.map((d,i)=>d/speedP[i]))},
    diagnostics:{...es.diagnostics,feedbackIntegral:B,breakdownDenominator:denominator,feedbackCondition:1/denominator,
      transferDirection:reverseTransfer?'right-to-left with swapped carrier roles':'left-to-right',
      electronContinuityResidual_m2_s:resN,holeContinuityResidual_m2_s:resP,maxContinuityResidual_m2_s:continuityError,
      relativeContinuityResidual:ratio(continuityError,S),fluxSumError_m2_s:fluxMismatch,
      relativeFluxSumError:ratio(fluxMismatch,S),currentSpread_A_m2:currentSpread,
      omittedMobileChargeIntegral_C_m2:sum(omittedMobileCharge.map((v,i)=>v*h[i])),
      omittedMobileChargeToDisplacementScale:ratio(maxabs(omittedMobileCharge.map((v,i)=>v*h[i])),maxabs(es.displacement_C_m2_cell)),
      electronPairBalanceError_m2_s:fn[N]-electronInjection-primary-avalanche,
      holePairBalanceError_m2_s:fp[0]-holeInjection-primary-avalanche,
      selfConsistentCarrierFeedback:false,recombinationModel:'explicitly excluded',diffusionIncluded:false,
      spatialIntegration:'exact within each piecewise-constant cell; no iteration convergence claimed'},
  };
}

export function driftCollectionResponse(input) {
  const {electrostatics:es,N,speedN,speedP} = driftInputs(input);
  const density=array(input.initialPairs_m3_cell,N,'initialPairs_m3_cell','nonnegative');
  if (!Array.isArray(input.timeEdges_s) || input.timeEdges_s.length<2 || input.timeEdges_s.length>8193) throw new Error('timeEdges_s: 2–8193 explicit edges required');
  const time=input.timeEdges_s.map((v,i)=>finite(v,`timeEdges_s[${i}]`));
  if(time[0]!==0 || time.some((v,i)=>i>0&&!(v>time[i-1]))) throw new Error('timeEdges_s must start at 0 and strictly increase');
  const h=es.widths_m,dtN=h.map((d,i)=>d/speedN[i]),dtP=h.map((d,i)=>d/speedP[i]);
  const afterN=new Array(N),beforeP=new Array(N);let acc=0;
  for(let i=N-1;i>=0;i--){afterN[i]=acc;acc+=dtN[i];}
  acc=0;for(let i=0;i<N;i++){beforeP[i]=acc;acc+=dtP[i];}
  const countN=time.slice(1).map(()=>0),countP=time.slice(1).map(()=>0);
  for(let i=0;i<N;i++) for(let b=0;b<time.length-1;b++) {
    const overlapN=Math.max(0,Math.min(time[b+1],afterN[i]+dtN[i])-Math.max(time[b],afterN[i]));
    const overlapP=Math.max(0,Math.min(time[b+1],beforeP[i]+dtP[i])-Math.max(time[b],beforeP[i]));
    countN[b]+=density[i]*h[i]*overlapN/dtN[i];
    countP[b]+=density[i]*h[i]*overlapP/dtP[i];
  }
  const total=sum(density.map((v,i)=>v*h[i])),collectedN=sum(countN),collectedP=sum(countP);
  const electronRate=countN.map((v,i)=>v/(time[i+1]-time[i]));
  const holeRate=countP.map((v,i)=>v/(time[i+1]-time[i]));
  return {model:'II_off_drift_collection_response',status:'solved',timeEdges_s:time,
    electronCollected_m2_bin:countN,holeCollected_m2_bin:countP,
    electronCollectionFlux_m2_s_bin:electronRate,holeCollectionFlux_m2_s_bin:holeRate,
    electronContactCurrent_A_m2_bin:electronRate.map(v=>-ELEMENTARY_CHARGE_C*v),
    holeContactCurrent_A_m2_bin:holeRate.map(v=>-ELEMENTARY_CHARGE_C*v),
    diagnostics:{initialPairs_m2:total,electronCollected_m2:collectedN,holeCollected_m2:collectedP,
      electronUncollected_m2:total-collectedN,holeUncollected_m2:total-collectedP,
      electronCollectedFraction:total>0?collectedN/total:null,holeCollectedFraction:total>0?collectedP/total:null,
      maximumElectronTransit_s:sum(dtN),maximumHoleTransit_s:sum(dtP),
      impactIonizationIncluded:false,weightingFieldIncluded:false,displacementCurrentIncluded:false,
      observable:'contact collection flux only; not an induced-current waveform or device bandwidth'}};
}

export function runDevice(input) {
  if ((input.initialPairs_m3_cell!==undefined)!==(input.timeEdges_s!==undefined)) throw new Error('collection response requires both initialPairs_m3_cell and timeEdges_s');
  const result=solveDriftDevice(input);
  const es=result.electrostatics;
  const assumptions=[
    'Prescribed fixed charge and permittivity, Dirichlet electrode potentials; no self-consistent carrier screening or dopant ionization.',
    'Low-photocurrent, prescribed-field, unidirectional local drift closure; no diffusion, trapping, recombination, or contact-barrier kinetics.',
    'Cellwise specified mobilities use the explicit linear law v=mu|E|; no saturation law is silently applied.',
    'Primary generation is prescribed free electron-hole pair generation, not incident photon flux or an optical absorption calculation.',
    'Local alpha,beta are explicitly supplied. II-off sets their effective contribution to zero while retaining supplied values.',
  ];
  if(result.status!=='solved') return {model:'device',input:structuredClone(input),status:result.status,probe:{},profile:[],trace:[],assumptions,diagnostics:result.diagnostics,details:result};
  const profile=es.widths_m.map((h,i)=>({x:(es.x_m[i]+es.x_m[i+1])/2,field:es.field_V_m_cell[i],
    potential:(es.potential_V[i]+es.potential_V[i+1])/2,n:result.electronDensity_m3_cell[i],p:result.holeDensity_m3_cell[i],
    generationPrimary:result.generationPrimary_m3_s_cell[i],generationII:result.generationII_m3_s_cell[i],recombination:0,
    alpha:result.effective_alpha_per_m_cell[i],beta:result.effective_beta_per_m_cell[i],
    electronSpeed:result.electronSpeed_m_s_cell[i],holeSpeed:result.holeSpeed_m_s_cell[i],
    current:-ELEMENTARY_CHARGE_C*result.terminal.particleFlux_m2_s,omittedMobileCharge:result.omittedMobileCharge_C_m3_cell[i]}));
  const t=result.terminal;
  const trace=[
    {label:'Electrostatics',formula:'-d(epsilon dphi/dx)/dx = rho_fixed; E = -dphi/dx',substitution:`${es.widths_m.length} explicit cells; phi_left=${input.electrostatics.leftVoltage_V}, phi_right=${input.electrostatics.rightVoltage_V}`,value:result.diagnostics.maxPoissonResidual_C_m2,unit:'C/m² residual'},
    {label:'Primary source',formula:'S_primary = f_n(0)+f_p(W)+integral G_primary dx',substitution:`${input.electronInjection_m2_s}+${input.holeInjection_m2_s}+${t.integratedPrimaryPairs_m2_s}`,value:t.primaryParticleFlux_m2_s,unit:'m⁻² s⁻¹'},
    {label:'Impact generation',formula:'G_II = alpha |Jn|/q + beta |Jp|/q = alpha f_n + beta f_p',substitution:`impactIonization=${input.impactIonization}; integrated over actual cell widths`,value:t.integratedIIPairs_m2_s,unit:'m⁻² s⁻¹'},
    {label:'Terminal current',formula:'J = -q(f_n+f_p)',substitution:`-${ELEMENTARY_CHARGE_C} × ${t.particleFlux_m2_s}`,value:t.current_A_m2,unit:'A/m²'},
    {label:'Multiplication',formula:'M = (f_n+f_p)/S_primary',substitution:`${t.particleFlux_m2_s}/${t.primaryParticleFlux_m2_s}`,value:t.multiplication,unit:'dimensionless; null without primary source'},
    {label:'Electron transit',formula:'t_n = sum(dx/(mu_n |E|))',substitution:`${es.widths_m.length} cell transit times; explicit linear mobility law`,value:t.electronTransit_s,unit:'s'},
    {label:'Hole transit',formula:'t_p = sum(dx/(mu_p |E|))',substitution:`${es.widths_m.length} cell transit times; explicit linear mobility law`,value:t.holeTransit_s,unit:'s'},
  ];
  const response=input.initialPairs_m3_cell!==undefined?driftCollectionResponse(input):null;
  return {model:'device',input:structuredClone(input),status:'solved',probe:{multiplication:t.multiplication,current_A_m2:t.current_A_m2,
    currentMagnitude_A_m2:t.currentMagnitude_A_m2,electronTransit_s:t.electronTransit_s,holeTransit_s:t.holeTransit_s,
    maxField_V_m:maxabs(es.field_V_m_cell),integratedIIPairs_m2_s:t.integratedIIPairs_m2_s},profile,trace,assumptions,diagnostics:result.diagnostics,response,details:result};
}
