// Explicit Boltzmann reservoir + finite surface exchange closure, not an ATLAS contact deck.
export const ELEMENTARY_CHARGE_C=1.602176634e-19;
export const BOLTZMANN_EV_K=1.380649e-23/ELEMENTARY_CHARGE_C;
function number(value,name,{positive=false}={}){if(typeof value!=='number'||!Number.isFinite(value)||(positive?value<=0:value<0))throw new Error(`${name}: 유한한 ${positive?'양수':'0 이상 숫자'}가 필요합니다.`);return value;}
function finiteExp(value,name){const x=Math.exp(value);if(!Number.isFinite(x))throw new Error(`${name}: 수치 범위를 넘었습니다.`);return x;}
function diagnosticExp(value){const x=Math.exp(value);return Number.isFinite(x)?x:null;}
function checked(value,name){if(!Number.isFinite(value))throw new Error(`${name}: 수치 범위를 넘었습니다.`);return value;}
/** Energies are referenced to a single metal reservoir Fermi level unless explicitly independent. */
export function buildContact(input){
 if(!input||typeof input!=='object')throw new Error('contact 입력이 필요합니다.');
 const temperatureK=number(input.temperatureK,'temperatureK',{positive:true}),kT=BOLTZMANN_EV_K*temperatureK;
 const Nc=number(input.Nc_m3,'Nc_m3',{positive:true}),Nv=number(input.Nv_m3,'Nv_m3',{positive:true});
 const gap=number(input.bandgapEv,'bandgapEv',{positive:true}),bn=number(input.electronBarrierEv,'electronBarrierEv'),bp=number(input.holeBarrierEv,'holeBarrierEv');
 const mode=input.reservoirMode??'equilibrium';if(!['equilibrium','independent'].includes(mode))throw new Error('reservoirMode은 equilibrium 또는 independent입니다.');
 const gapTolerance=input.gapToleranceEv===undefined?Math.max(1e-10,1e-8*gap):number(input.gapToleranceEv,'gapToleranceEv');
 const gapDifference=bn+bp-gap;
 if(mode==='equilibrium'&&Math.abs(gapDifference)>gapTolerance)throw new Error('equilibrium contact에는 electronBarrierEv + holeBarrierEv = bandgapEv가 필요합니다. 독립 reservoir는 명시적으로 선택하세요.');
 const logN=Math.log(Nc)-bn/kT,logP=Math.log(Nv)-bp/kT,logNi=(Math.log(Nc)+Math.log(Nv))/2-gap/(2*kT);
 const nEq=finiteExp(logN,'nEq'),pEq=finiteExp(logP,'pEq'),ni=finiteExp(logNi,'ni');
 const exchange=input.exchange;if(!exchange||!['surface_velocity','richardson'].includes(exchange.mode))throw new Error('exchange.mode과 전자·정공 exchange 입력이 필요합니다.');
 let loweringElectron=0,loweringHole=0,lowering=null;
 if(input.imageLowering!==undefined){
  if(exchange.mode!=='richardson')throw new Error('imageLowering은 명시한 Richardson thermal exchange에만 적용합니다. supplied surface velocity를 자동 보정하지 않습니다.');
  const im=input.imageLowering;
  if(!im||!['electron','hole','both'].includes(im.carrier))throw new Error('imageLowering.carrier에 electron/hole/both를 명시하세요.');
  const eps=number(im.permittivity_F_m,'imageLowering.permittivity_F_m',{positive:true}),field=number(im.fieldMagnitude_V_m,'imageLowering.fieldMagnitude_V_m');
  const delta=checked(Math.sqrt(ELEMENTARY_CHARGE_C*field/(4*Math.PI*eps)),'image barrier lowering');
  if(im.carrier==='electron'||im.carrier==='both')loweringElectron=delta;
  if(im.carrier==='hole'||im.carrier==='both')loweringHole=delta;
  if(loweringElectron>bn||loweringHole>bp)throw new Error('image lowering이 지정 barrier를 넘습니다. barrier-free/negative-barrier contact는 이 closure 범위 밖입니다.');
  lowering={deltaEv:delta,electronEv:loweringElectron,holeEv:loweringHole,fieldMagnitude_V_m:field,permittivity_F_m:eps,carrier:im.carrier};
 }
 let sN,sP,thermalN,thermalP;
 if(exchange.mode==='surface_velocity'){
  sN=number(exchange.electron_m_s,'exchange.electron_m_s');sP=number(exchange.hole_m_s,'exchange.hole_m_s');
  thermalN=checked(sN*nEq,'electron equilibrium exchange flux');thermalP=checked(sP*pEq,'hole equilibrium exchange flux');
 }else{
  const an=number(exchange.electron_A_m2_K2,'exchange.electron_A_m2_K2'),ap=number(exchange.hole_A_m2_K2,'exchange.hole_A_m2_K2');
  const rate=(a,dos,delta,label)=>a===0?0:finiteExp(Math.log(a)+2*Math.log(temperatureK)-Math.log(ELEMENTARY_CHARGE_C)-Math.log(dos)+delta/kT,label);
  sN=rate(an,Nc,loweringElectron,'electron exchange velocity');sP=rate(ap,Nv,loweringHole,'hole exchange velocity');
  thermalN=checked(sN*nEq,'electron thermionic particle flux');thermalP=checked(sP*pEq,'hole thermionic particle flux');
 }
 const logMassActionRatio=checked(-(gapDifference)/kT,'mass-action ratio');
 const mismatch=Math.abs(Math.expm1(logMassActionRatio));
 const diagnostics={barrierSumEv:bn+bp,bandgapEv:gap,gapDifferenceEv:gapDifference,gapToleranceEv:gapTolerance,equilibriumBarrierConsistent:Math.abs(gapDifference)<=gapTolerance,logMassActionRatio,massActionRelativeMismatch:Number.isFinite(mismatch)?mismatch:null,nEqTimesPEq_m6:diagnosticExp(logN+logP),niSquared_m6:diagnosticExp(2*logNi),nondegeneracy:{electronReducedBarrier:bn/kT,holeReducedBarrier:bp/kT,electronNearBandEdge:bn/kT<3,holeNearBandEdge:bp/kT<3,criterionNote:'barrier < 3 kBT is a diagnostic flag, not a Fermi–Dirac correction'},densityUnderflow:{electron:nEq===0,hole:pEq===0,intrinsic:ni===0}};
 const trace=[{label:'전자 reservoir 밀도',formula:'nEq = Nc exp[−(Ec−EFmetal)/(kBT)]',substitution:`Nc=${Nc} m⁻³, φn=${bn} eV, kBT=${kT} eV`,value:nEq,unit:'m⁻³'},{label:'정공 reservoir 밀도',formula:'pEq = Nv exp[−(EFmetal−Ev)/(kBT)]',substitution:`Nv=${Nv} m⁻³, φp=${bp} eV, kBT=${kT} eV`,value:pEq,unit:'m⁻³'},{label:'질량작용 평형',formula:'nEq pEq / ni² = exp[−(φn+φp−Eg)/(kBT)]',value:diagnosticExp(logMassActionRatio),unit:'1'},{label:'유한 Robin 경계',formula:'Γn,out = sn(n−nEq); Γp,out = sp(p−pEq)',substitution:`sn=${sN}, sp=${sP} m/s`,value:null,unit:'m⁻² s⁻¹'},{label:'열적 입자 교환',formula:exchange.mode==='richardson'?'Γeq = A* T² exp[−(φ−Δφ)/(kBT)] / q; s=Γeq/nEq':'Γeq = s × reservoir density',value:thermalN,unit:'m⁻² s⁻¹'}];
 if(lowering)trace.push({label:'명시적 image-force lowering',formula:'Δφ[eV] = sqrt(q |E| / (4π ε)); xm=sqrt(q/(16π ε|E|))',value:lowering.deltaEv,unit:'eV',note:'장벽 maximum의 열교환 correction. 원 reservoir의 band-edge 밀도는 유지해 Robin 상세평형을 보존.'});
 return {model:'boltzmann_robin_contact',input:structuredClone(input),temperatureK,thermalEnergyEv:kT,reservoirMode:mode,nEq_m3:nEq,pEq_m3:pEq,ni_m3:ni,sN_m_s:sN,sP_m_s:sP,thermalElectronFlux_m2_s:thermalN,thermalHoleFlux_m2_s:thermalP,imageLowering:lowering,effectiveThermalElectronBarrierEv:bn-loweringElectron,effectiveThermalHoleBarrierEv:bp-loweringHole,diagnostics,trace,assumptions:['Nondegenerate Boltzmann reservoir; supplied Nc,Nv,T and conduction/valence barriers. No inferred effective mass, Richardson constant, or density of states.','Finite surface exchange is a mathematical boundary closure, not the exact original ATLAS contact model.','Richardson prefactors are independent explicit inputs; image-force correction is optional, caller-selected and planar-classical.','Reservoir band-edge energies and thermal barrier maxima are distinct. Image lowering enhances both directions of exchange equally, retaining equilibrium nEq/pEq.','No Fermi–Dirac statistics, incomplete dopant ionization, interface trap occupation, field emission, quantum tunnelling or contact series resistance is computed.']};
}
/** Both fluxes are outward particle numbers. DD maps normal direction and conventional charge signs. */
export function evaluateContact(contact,density){
 const n=number(density?.n_m3,'density.n_m3'),p=number(density?.p_m3,'density.p_m3');
 const neq=number(contact?.nEq_m3,'contact.nEq_m3'),peq=number(contact?.pEq_m3,'contact.pEq_m3'),sn=number(contact?.sN_m_s,'contact.sN_m_s'),sp=number(contact?.sP_m_s,'contact.sP_m_s');
 const electronOutwardParticleFlux_m2_s=sn===0?0:checked(sn*(n-neq),'electron outward flux'),holeOutwardParticleFlux_m2_s=sp===0?0:checked(sp*(p-peq),'hole outward flux');
 return {electronOutwardParticleFlux_m2_s,holeOutwardParticleFlux_m2_s,electronOutwardConventionalCurrent_A_m2:electronOutwardParticleFlux_m2_s===0?0:-ELEMENTARY_CHARGE_C*electronOutwardParticleFlux_m2_s,holeOutwardConventionalCurrent_A_m2:ELEMENTARY_CHARGE_C*holeOutwardParticleFlux_m2_s,convention:'positive particle flux is outward; conventional electron current carries −q, hole current +q'};
}

