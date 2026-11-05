import catalog from '../data/cp2k-kinds.json' with { type: 'json' }
import type { AtomPosition } from './structure'
export type CalculationOptions={runType:'ENERGY'|'GEO_OPT';charge:string;multiplicity:number;cutoff:number;relCutoff:number;epsScf:number;maxScf:number;vacuum:number;nlumo:number;maxIter:number;freeze:'none'|'interior'|'core';oxidation:string;ligand:string}
export const initialCalculation:CalculationOptions={runType:'GEO_OPT',charge:'',multiplicity:1,cutoff:400,relCutoff:50,epsScf:1e-6,maxScf:100,vacuum:10,nlumo:8,maxIter:100,freeze:'none',oxidation:'',ligand:''}
export function resourceInfo(atoms:AtomPosition[]){
 let valence=0,basis=0;const kinds:Record<string,{basis:string;potential:string}>={}
 for(const a of atoms){const k=catalog[a.element as keyof typeof catalog];if(!k)throw new Error(`${a.element} 원소의 basis/potential을 별도로 지정해야 합니다.`);valence+=k.valence;basis+=k.basis_functions;kinds[a.element]={basis:k.basis,potential:k.potential}}
 return {valence,basis,kinds,denseMatrixGiB:basis*basis*8/1024**3}
}
export function prepareCp2k(atoms:AtomPosition[],p:CalculationOptions){
 if(!atoms.length)throw new Error('구조가 비어 있습니다.')
 if(p.charge.trim()===''||!Number.isInteger(Number(p.charge)))throw new Error('전체 구조의 정수 전하를 입력하세요.')
 const charge=Number(p.charge),r=resourceInfo(atoms),electrons=r.valence-charge,unpaired=p.multiplicity-1
 if(!Number.isInteger(p.multiplicity)||p.multiplicity<1||electrons<=0||unpaired>electrons||(electrons-unpaired)%2)throw new Error('전하·스핀 다중도와 원자가전자 수가 맞지 않습니다.')
 for(const key of ['cutoff','relCutoff','epsScf','vacuum'] as const)if(!Number.isFinite(p[key])||p[key]<=0)throw new Error(`${key}는 양수여야 합니다.`)
 for(const key of ['maxScf','nlumo','maxIter'] as const)if(!Number.isInteger(p[key])||p[key]<(key==='nlumo'?0:1))throw new Error(`${key}를 확인하세요.`)
 if((electrons+unpaired)/2+p.nlumo>r.basis)throw new Error('요청한 궤도 수가 basis 차원을 초과합니다.')
 if(!p.oxidation.trim()||!p.ligand.trim())throw new Error('산화·리간드 모델 상태를 입력하세요. 없는 경우 ‘없음’으로 입력하세요.')
 const bounds=(['x','y','z'] as const).map(k=>{let lo=Infinity,hi=-Infinity;for(const a of atoms){lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k])}return [lo,hi]})
 const side=Math.max(...bounds.map(([lo,hi])=>hi-lo))+2*p.vacuum
 const coords=atoms.map(a=>{const v=[a.x,a.y,a.z].map((n,i)=>n-(bounds[i][0]+bounds[i][1])/2+side/2);return `   ${a.element} ${v.map(n=>n.toFixed(9)).join(' ')}`}).join('\n')
 const fixed=atoms.flatMap((a,i)=>p.freeze==='core'&&a.group==='core'||p.freeze==='interior'&&a.group==='core'&&!a.surface?[i+1]:[])
 if(p.freeze!=='none'&&!fixed.length)throw new Error('고정할 코어 원자 정보가 없습니다. 전체 자유 최적화를 선택하세요.')
 const geo={optimizer:'LBFGS',max_iter:p.maxIter,max_force:4.5e-4,rms_force:3e-4,max_dr:3e-3,rms_dr:1.5e-3,fixed_atoms_1based:fixed}
 const groupMap:Record<string,number[]>={};atoms.forEach((a,i)=>{const name=a.group==='core'?(a.surface?'core_surface':'core_interior'):a.group?.startsWith('oxygen')||a.group?.startsWith('oxide')?'oxygen':'ligand_or_imported';(groupMap[name]??=[]).push(i+1)})
 const ldosGroups=Object.entries(groupMap).map(([label,indices])=>({label,atoms:indices}))
 const config={xyz:'structure.xyz',run_type:p.runType,charge,multiplicity:p.multiplicity,cutoff_ry:p.cutoff,rel_cutoff_ry:p.relCutoff,eps_scf:p.epsScf,max_scf:p.maxScf,vacuum_angstrom:p.vacuum,nlumo:p.nlumo,kinds:r.kinds,geo_opt:geo,ldos_groups:ldosGroups,model_description:'Whole QD candidate; no size reduction',oxidation_description:p.oxidation,ligand_description:p.ligand,geometry_status:'unrelaxed_candidate'}
 const lists=(indices:number[],indent:string)=>Array.from({length:Math.ceil(indices.length/40)},(_,i)=>indent+'LIST '+indices.slice(i*40,i*40+40).join(' ')).join('\n')
 const ldos=ldosGroups.map(g=>`    &LDOS\n${lists(g.atoms,'     ')}\n    &END`).join('\n')
 const kindBlocks=Object.entries(r.kinds).map(([el,k])=>`  &KIND ${el}\n   BASIS_SET ${k.basis}\n   POTENTIAL ${k.potential}\n  &END`).join('\n')
 const motion=p.runType==='ENERGY'?'':`&MOTION\n &GEO_OPT\n  OPTIMIZER LBFGS\n  MAX_ITER ${p.maxIter}\n  MAX_FORCE ${geo.max_force}\n  RMS_FORCE ${geo.rms_force}\n  MAX_DR ${geo.max_dr}\n  RMS_DR ${geo.rms_dr}\n &END\n${fixed.length?` &CONSTRAINT\n  &FIXED_ATOMS\n${lists(fixed,'   ')}\n  &END\n &END\n`:''} &PRINT\n  &TRAJECTORY\n   FORMAT XYZ\n  &END\n &END\n&END\n`
 const input=`&GLOBAL
 PROJECT whole_qd
 RUN_TYPE ${p.runType}
 PRINT_LEVEL MEDIUM
 PREFERRED_FFT_LIBRARY FFTSG
&END
&FORCE_EVAL
 METHOD QUICKSTEP
 &DFT
  BASIS_SET_FILE_NAME BASIS_MOLOPT
  POTENTIAL_FILE_NAME GTH_POTENTIALS
  CHARGE ${charge}
  MULTIPLICITY ${p.multiplicity}
  UKS ${p.multiplicity>1?'T':'F'}
  &MGRID
   CUTOFF ${p.cutoff}
   REL_CUTOFF ${p.relCutoff}
  &END
  &POISSON
   PERIODIC NONE
   POISSON_SOLVER WAVELET
  &END
  &SCF
   EPS_SCF ${p.epsScf}
   MAX_SCF ${p.maxScf}
   &OT
    MINIMIZER DIIS
   &END
  &END
  &XC
   &XC_FUNCTIONAL PBE
   &END
  &END
  &PRINT
   &PDOS
    NLUMO ${p.nlumo}
${ldos}
   &END
  &END
 &END
 &SUBSYS
  &CELL
   ABC ${side} ${side} ${side}
   PERIODIC NONE
  &END
  &COORD
${coords}
  &END
${kindBlocks}
 &END
&END
${motion}`
 return {input,config,resources:{...r,electrons,fixedAtoms:fixed.length},status:'prepared_not_executed'}
}
