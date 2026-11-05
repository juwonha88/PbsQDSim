"""Analytic pure-injection inversion with residual-based success."""
from dataclasses import dataclass
import numpy as np
from .forward_model import mn_from_alpha_beta, mp_from_alpha_beta
@dataclass
class InversionResult:
    alpha: float
    beta: float
    residual: float
    success: bool

def invert_single_point(Mn, Mp, W, *, residual_threshold=1e-6, x0_list=None):
    if not all(np.isfinite(v) for v in [Mn, Mp, W, residual_threshold]) or Mn < 1 or Mp < 1 or W <= 0 or residual_threshold < 0:
        raise ValueError('Mn, Mp >= 1, W > 0, finite inputs required')
    if Mn == 1:
        alpha, beta = 0., np.log(Mp)/W
    else:
        k = (Mp-1)/(Mn-1)
        alpha = (1-1/Mn)/W if abs(k-1)<1e-9 else np.log(Mn/Mp)/((1-k)*W)
        beta = k*alpha
    residual = abs(float(mn_from_alpha_beta(alpha,beta,W))-Mn)+abs(float(mp_from_alpha_beta(alpha,beta,W))-Mp)
    return InversionResult(alpha,beta,residual,bool(np.isfinite(residual) and residual<=residual_threshold))

def invert_all(E, Mn_data, Mp_data, W, *, residual_threshold=1e-6):
    if len(E)!=len(Mn_data) or len(E)!=len(Mp_data):
        raise ValueError('Array lengths must agree')
    out=[]
    for me,mh in zip(Mn_data,Mp_data):
        r=invert_single_point(me,mh,W,residual_threshold=residual_threshold)
        out.append((r.alpha,r.beta,r.residual) if r.success else (np.nan,np.nan,r.residual))
    return tuple(np.array(out).T)
