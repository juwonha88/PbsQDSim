import {runLocal,VERSION} from './core/local.mjs';
import {runPath} from './core/path.mjs';
import {runNonlocal,runNonlocalMc} from './core/nonlocal.mjs';
import {runBranching} from './core/branching.mjs';
import {runDevice} from './core/device.mjs';
import {runEnergy} from './core/energy.mjs';
import {runInverse,runSweep,runFit,runCompare} from './core/analysis.mjs';
import {runCoupled} from './core/coupled.mjs';
import {runPaperFigure} from './core/paper-figure.mjs';
import {runDepletionApd} from './core/depletion-apd.mjs';
import {runCoefficients} from './core/coefficients.mjs';
import {runDd} from './core/dd.mjs';
import {runOptics} from './core/optics.mjs';
import {runPhotodiode} from './core/photodiode.mjs';
import {runTransient} from './core/transient.mjs';
import {runCircuit} from './core/circuit.mjs';
import {runContacts,runConditions} from './core/semiconductor.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export const ROOT=fileURLToPath(new URL('.',import.meta.url));
export const ENGINE_VERSION='fresh-0.2.0';
const SOURCE_ROOT=path.resolve(ROOT,'..');
export const modelDescriptions={
  branching:{title:'수송 MC → 분기 재귀 · 평균 gain',required:['backend','fieldProfile','injection','gridPoints','maxIterations','iterationTolerance','residualTolerance'],constraints:'law: source-law fixture; effective_mc: explicit masses/rates and uniform prescribed field, not full-band; numerical agreement is not material validation',evidence:'BRANCHING_GUIDE.md'},
  local:{title:'일반화 전계 의존 계수·국소 증배',formula:'α=Ae exp[−(Ee/E)^me], β=Ah exp[−(Eh/E)^mh]',units:'SI: m, V/m, m⁻¹, m/s',required:['electron.A','electron.Ecrit','electron.exponent','hole.A','hole.Ecrit','hole.exponent','width','fieldMin','fieldMax','points','probeField','voltageMin','voltageMax'],constraints:'uniform field, local stationary pure injection; exponents independently specified',evidence:'research/equations.md'},
  path:{title:'비국소 hard-dead-space 경로·RPL',formula:'h(z)=λ exp[−λ(z−d)] Θ(z−d)',units:'SI: m, m⁻¹',required:['rateElectron','rateHole','deadElectron','deadHole','pathMax','points','probeDistance'],constraints:'uniform field, independent reset shifted exponential; optional seeded MC',evidence:'research/equations.md'}
  ,nonlocal:{title:'비균일 전계·비국소 recurrence / RPL',formula:'q∫F dx=Eth; first-event hazard + branching recurrence',units:'m,V/m,eV,s,m/s',required:['fieldProfile','electron','hole','injection','gridPoints'],constraints:'fixed field; enabled coefficients; hard threshold; explicit grid/residual status',evidence:'research/nonlocal_contract.md'},
  device:{title:'지정 전하 Poisson·국소 drift 수송',formula:'−∇·(ε∇φ)=ρfixed; GII=αfn+βfp',units:'SI; explicit cell arrays',required:['electrostatics','electronMobility_m2_Vs_cell','holeMobility_m2_Vs_cell','primaryGeneration_m3_s_cell','electronInjection_m2_s','holeInjection_m2_s','alpha_per_m_cell','beta_per_m_cell','impactIonization','closure','velocityModel'],constraints:'prescribed charge; physical E<0; no diffusion/traps/contact kinetics',evidence:'research/device_contract.md'},
  energy:{title:'에너지·포논 경쟁 MC',formula:'parabolic-band flight + supplied scattering-rate table',units:'m,V/m,kg,eV,s,s⁻¹,K',required:['width','field','electron','hole','phononEnergyEv','temperatureK','phononMode','bandgapEv','ionizationMode','trials','seed','maxTime','maxStep','maxEvents','maxSteps','energyMaxEv','bins'],constraints:'effective simple MC; supplied rates, no full-band PbS prediction',evidence:'research/energy_contract.md'},
  inverse:{title:'선택 주입 계수 역산',formula:'α=(Me−1)ln(Me/Mh)/[W(Me−Mh)]',units:'m,V/m,m⁻¹',required:['width','rows'],constraints:'same-background local uniform pure injection; corner envelopes not confidence intervals',evidence:'research/equations.md'},
  sweep:{title:'명시적 조건 탐색',formula:'y_k=f(θ with explicit overrides k)',units:'base model contract',required:['base','metrics'],constraints:'axis or cases; no invented material temperature/absorption law'},
  compare:{title:'공통 배경 II OFF/ON',formula:'Δy=f(θ,II ON)−f(θ,II OFF)',units:'device model contract',required:['base','metrics'],constraints:'device/dd; only II switch changes; mechanism selection not established'},
  fit:{title:'사용자 자료 보정·검증·식별성',formula:'χ²=Σcal[(f(θ)−y)/σ]²; Fisher=JᵀJ',units:'base model contract',required:['base','parameters','rows','maxEvaluations','tolerance'],constraints:'local/device; explicit sigma; holdout excluded; local uncertainty only'},
  coupled:{title:'Poisson 전계→비국소 증배 연결',formula:'Fpath=−Ephysical; fixed-background coupling',units:'device + nonlocal contracts',required:['device','avalanche','fieldInterpolation'],constraints:'physical E<0; explicit cell-centre interpolation; no space-charge feedback'}
};
for(const [model,required,constraints,evidence] of [
 ['coefficients',['electron','hole','fieldMin','fieldMax','probeField','points'],'generalized coefficient laws; no invented geometry','paper_example_manifest.md'],
 ['dd',['x','epsilonRelative','fixedCharge','temperatureK','intrinsicDensity','generation','contacts','solver'],'nondegenerate uniform-band Scharfetter?Gummel; explicit residuals','dd_contract.md'],
 ['optics',['areaM2','xNodesM','spectrum','layers','boundaryTable','collection'],'incoherent Beer?Lambert; explicit yield and reflection','optics_contract.md'],
 ['photodiode',['dd','optics','normalization'],'dark/light DD with explicit primary current convention','dd_contract.md'],
 ['transient',['dd','areaM2','frames','circuit','timeSolver','initialization','initialDeviceVoltageV'],'implicit DD/trap/circuit; initialization and convergence required','dd_contract.md'],
 ['circuit',['timeSeconds','sourceVoltageV','prescribedDeviceCurrentA','seriesResistanceOhm','parallelCapacitanceF','shuntConductanceS','initialVoltageV','measurement'],'prescribed-current linear RC; explicit measurement model','contact_contract.md'],
 ['contacts',['contact'],'nondegenerate barrier reservoir; explicit exchange coefficients','contact_contract.md'],
 ['conditions',[],'strict unit-aware tables; no extrapolation; explicit trap thermal parameters','contact_contract.md']
])modelDescriptions[model]={title:model,required,constraints,units:'explicit SI fields; eV where named',evidence:'research/'+evidence};
modelDescriptions.paper_figure={title:'논문 Figure 입력·계산',required:['kind','plot'],constraints:'source presets are editable; shared physical cores run anew; no precomputed result substitution',evidence:'research/graph_validation/원문그래프_비교검증.md'};
modelDescriptions.depletion_apd={title:'조건부 공핍 접합·증배·광전류',required:['observable','branches','coefficientRegions','voltageMin','voltageMax','points','gridCells','gridTolerance','plot'],constraints:'explicit C0 or built-in boundary; photocurrent additionally requires collectionIntervals/collectionTolerance, diffusion/contact limits and zero-bias current; uniform ionized background; not full TCAD reproduction',evidence:'research/new_papers_review/low_noise_attempt_audit.md'};
export function computeLeaf(input){
  switch(input?.model){
    case 'branching':return runBranching(input);
    case 'paper_figure':return runPaperFigure(input);
    case 'coefficients':return runCoefficients(input);
    case 'dd':return runDd(input);
    case 'optics':return runOptics(input);
    case 'photodiode':return runPhotodiode(input);
    case 'transient':return runTransient(input);
    case 'circuit':return runCircuit(input);
    case 'contacts':return runContacts(input);
    case 'conditions':return runConditions(input);
    case 'local':return runLocal(input);
    case 'depletion_apd':return runDepletionApd(input);
    case 'path':return runPath(input);
    case 'device':return runDevice(input);
    case 'energy':return runEnergy(input);
    case 'inverse':return runInverse(input);
    case 'coupled':return runCoupled(input);
    case 'nonlocal':{const result=runNonlocal(input);if(input.mc)result.mc=runNonlocalMc(input);return result;}
    default:throw Error('등록된 단일 계산 모델을 지정하세요.');
  }
}
export function compute(input){
  if(input?.model==='sweep')return runSweep(input,computeLeaf);
  if(input?.model==='fit')return runFit(input,computeLeaf);
  if(input?.model==='compare')return runCompare(input,computeLeaf);
  return computeLeaf(input);
}
export async function execute(input,{persist=true}={}) {
  const started=performance.now();
  const result=compute(input);
  const code=createHash('sha256');for(const name of (await readdir(path.join(ROOT,'core'))).filter(n=>n.endsWith('.mjs')).sort()){code.update(name);code.update(await readFile(path.join(ROOT,'core',name)));}
  result.engineVersion=ENGINE_VERSION;
  result.run={id:randomUUID(),created:new Date().toISOString(),version:ENGINE_VERSION,elapsedMs:performance.now()-started,inputSHA256:createHash('sha256').update(JSON.stringify(input)).digest('hex'),implementationSHA256:code.digest('hex'),evidenceState:'computed; experimental validation not established'};
  if(persist){const dir=path.join(ROOT,'artifacts','runs');await mkdir(dir,{recursive:true});await writeFile(path.join(dir,result.run.id+'.json'),JSON.stringify(result,null,2),'utf8');}
  return result;
}
export async function sources() {
  try{return JSON.parse(await readFile(path.join(ROOT,'research','portable-source-index.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const out=[];
  for(const folder of ['로직참고용','검증용 논문과 데이터']) {
    const dir=path.join(SOURCE_ROOT,folder);
    for(const item of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
      if(!item.isFile()||! /\.(pdf|xlsx)$/i.test(item.name))continue;
      const actual=await realpath(path.join(dir,item.name));
      if(!actual.startsWith(await realpath(dir)+path.sep))throw new Error('자료 경로가 허용 범위를 벗어났습니다.');
      const bytes=await readFile(actual);
      out.push({id:out.length+1,folder,name:item.name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
    }
  }
  return out;
}
