"""Independent local-EPM GaAs table builder (NumPy only).
Cohen/Bergstresser 1966 Tables I/II; not nonlocal/SOC Dolgos reproduction.
Offline preprocessing only; the app uses the generated JSON without Python.
"""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
from pathlib import Path
import numpy as np
import json,hashlib,argparse,time
P=argparse.ArgumentParser();P.add_argument('--grid',type=int,default=7);P.add_argument('--cutoff',type=int,default=43);args=P.parse_args()
if args.grid<5 or args.grid>21 or args.grid%2==0:raise ValueError('odd grid 5..21 required')
if args.cutoff<11 or args.cutoff>43:raise ValueError('cutoff G^2 11..43 required')
from epm_gaas import solver,B,a,vs,va
start=time.time();eig,count=solver(args.cutoff);n=args.grid;m=n-1
# Periodic end faces share the same states. The finite plane-wave truncation's
# periodicity discrepancy is recorded separately, never claimed to be exact EPM.
values=np.empty((n,n,n,8))
for i in range(m):
 for j in range(m):
  for k in range(m):values[i,j,k]=eig([-.5+i/m,-.5+j/m,-.5+k/m])
values[-1,:,:]=values[0,:,:];values[:,-1,:]=values[:,0,:];values[:,:,-1]=values[:,:,0]
gamma=eig([0,0,0]);edge_v=float(np.max(values[:,:,:,3]));edge_c=float(np.min(values[:,:,:,4]));bands=[]
for b in range(4,8):bands.append({'species':'electron','sourceBand':b,'energiesEv':np.round(values[:,:,:,b]-edge_c,11).reshape(-1).tolist()})
for b in [3,2,1]:bands.append({'species':'hole','sourceBand':b,'energiesEv':np.round(edge_v-values[:,:,:,b],11).reshape(-1).tolist()})
check=[]
for cutoff in sorted(set([11,19,args.cutoff])):
 e,nb=solver(cutoff);r=e([0,0,0]);check.append({'cutoffG2':cutoff,'planeWaves':nb,'gammaGapEv':float(r[4]-r[3]),'gammaConductionEv':float(r[4]),'gammaValenceEv':float(r[3])})
periodicity=max(float(np.max(np.abs(eig([.5,t,0])-eig([-.5,t,0])))) for t in [0,.25])
out={'schema':'fullband-periodic-tetra/v1','id':f'GaAs-Cohen1966-local-noSOC-N{n}-G2{args.cutoff}','model':'local empirical pseudopotential, no SOC; provisional hybrid scattering','source':'Cohen/Bergstresser 1966 DOI 10.1103/PhysRev.141.789; Dolgos 2011/2012; Ioffe NSM GaAs 300 K','gridSize':n,'reciprocalBasisPerM':B.tolist(),'bands':bands,'bandgapEv':1.42,'scattering':{'temperatureK':300,'densityKgM3':5320,'soundVelocityMps':4730,'phononEnergyEv':.035,'epsilonStatic':12.9,'epsilonHigh':10.89,'electron':{'acousticEv':5,'nonpolarEvPerNm':19},'hole':{'acousticEv':5,'nonpolarEvPerNm':50}},'sourceParameters':{'latticeConstantM':a,'symmetricRy':vs,'antisymmetricRy':va,'acousticAndNonpolar':'Dolgos 2011 Table II, transferred without recalibration; material not validated','basicConstants':'Ioffe NSM GaAs basic 300 K; longitudinal [100] 4.73e5 cm/s from AlGaAs x=0 mechanical table','impactIonization':'Dolgos 2012 Tables I-II Eqs.9-12; optional mean daughters Tables III/Eqs.15-17'},'diagnostics':{'rawSampledGapEv':edge_c-edge_v,'gammaGapEv':float(gamma[4]-gamma[3]),'gapAlignmentEv':1.42-(edge_c-edge_v),'periodicClosureDiscrepancyEv':periodicity,'planeWaveChecks':check,'planeWaves':count,'buildSeconds':time.time()-start,'materialValidated':False,'gridValidated':False},'limitations':['Local EPM without SOC/nonlocal correction is not the Dolgos/Pilotto Hamiltonian.','Bandgap bookkeeping aligned to 1.42 eV; kinetic band derivatives unchanged.','Coarse demonstration table; no low-energy analytic Gamma patch.','Phonon prefactors and II fit are from a different Hamiltonian calibration; not refitted or experimentally validated.','Full reciprocal primitive cell with periodic faces; tetrahedral interpolation and frozen-rate stepping require mesh/time convergence.']}
raw=json.dumps(out,separators=(',',':'),ensure_ascii=False)
dest=Path(__file__).resolve().parents[1]/'materials'/f'gaas_n{n}.json';dest.parent.mkdir(exist_ok=True);dest.write_text(raw+'\n',encoding='utf-8')
print(json.dumps({'file':str(dest),'sha256':hashlib.sha256((raw+'\n').encode()).hexdigest(),'diagnostics':out['diagnostics'],'size':dest.stat().st_size},indent=2))
