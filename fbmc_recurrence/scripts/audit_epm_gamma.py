"""Separate Hamiltonian error from interpolation error. No refitting/patching."""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
from epm_gaas import solver,B,Q,HBAR
from pathlib import Path
import json,numpy as np
root=Path(__file__).resolve().parents[1];reference=json.loads((root/'research/gamma-validation.json').read_text(encoding='utf8'))
eig,count=solver(43);edge=eig([0,0,0])[4];inv=np.linalg.inv(B);rows=[]
for E in [.01,.05,.1,.2,.4]:
 r=next(r for r in reference['rows'] if r['referenceEnergyEv']==E);k=r['kPerM'];dk=1e5
 energy=float(eig(inv@np.array([k,0,0]))[4]-edge)
 velocity=float((eig(inv@np.array([k+dk,0,0]))[4]-eig(inv@np.array([k-dk,0,0]))[4])*Q/(2*dk*HBAR))
 rows.append({'referenceEnergyEv':E,'rawEpmEnergyEv':energy,'rawEpmVelocityMps':velocity,'sourceReferenceVelocityMps':r['referenceVelocityMps'],'sourceModelVelocityRelativeDifference':abs(velocity/r['referenceVelocityMps']-1),'interpolationVelocityRelativeErrors':{x['materialId']:abs(x['tableVelocityMps']/velocity-1) for x in reference['rows'] if x['referenceEnergyEv']==E}})
result={'definition':'307-plane-wave local EPM direct diagonalization and central finite difference at same [100] k; not source SOC/nonlocal Hamiltonian','derivativeHalfStepPerM':1e5,'gammaGapEv':float(eig([0,0,0])[4]-eig([0,0,0])[3]),'rows':rows}
(root/'research/raw-epm-gamma-audit.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8');print(json.dumps(result,indent=2))
