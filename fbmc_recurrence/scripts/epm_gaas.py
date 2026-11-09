"""Pure local-EPM Hamiltonian, Cohen/Bergstresser 1966 Table II.
No SOC or nonlocal correction. Shared by offline builder and mesh audit.
"""
import numpy as np
Q=1.602176634e-19;HBAR=1.054571817e-34;M0=9.1093837139e-31;RY=13.605693122994;a=5.65325e-10
B=(2*np.pi/a)*np.array([[-1,1,1],[1,-1,1],[1,1,-1]],dtype=float)
vs={3:-.23,8:.01,11:.06};va={3:.07,4:.05,11:.01}
def basis(cutoff):
 r=int(np.sqrt(cutoff))+1
 return np.array([(x,y,z) for x in range(-r,r+1) for y in range(-r,r+1) for z in range(-r,r+1) if (x%2==y%2==z%2) and x*x+y*y+z*z<=cutoff],dtype=float)
def solver(cutoff):
 g=basis(cutoff);delta=g[:,None,:]-g[None,:,:];g2=np.sum(delta**2,axis=2).astype(int);angle=np.pi*np.sum(delta,axis=2)/4
 potential=np.vectorize(lambda n:vs.get(int(n),0.))(g2)*np.cos(angle)+1j*np.vectorize(lambda n:va.get(int(n),0.))(g2)*np.sin(angle);potential*=RY
 if np.max(np.abs(potential-potential.conj().T))>=1e-10:raise ValueError('non-Hermitian EPM Hamiltonian')
 def eig(u):
  k=B@np.asarray(u);kin=(HBAR**2/(2*M0*Q))*np.sum((k+g*2*np.pi/a)**2,axis=1);h=potential.copy();h[np.diag_indices(len(g))]+=kin
  return np.linalg.eigvalsh(h)[:8]
 return eig,len(g)
