"""Corrected uniform-field local McIntyre model; SI units."""
import numpy as np
from .vetted_avalanche import multiplication

def mn_from_alpha_beta(alpha, beta, W):
    me, _ = multiplication(alpha, beta, W)
    return float(me) if me.ndim == 0 else me

def mp_from_alpha_beta(alpha, beta, W):
    _, mh = multiplication(alpha, beta, W)
    return float(mh) if mh.ndim == 0 else mh

def alpha_from_chynoweth(E, A, B):
    E = np.atleast_1d(np.asarray(E, float))
    if np.any(~np.isfinite(E)) or np.any(E < 0) or not np.isfinite(A) or not np.isfinite(B) or A < 0 or B < 0:
        raise ValueError('Nonnegative finite field and Chynoweth parameters required')
    result = np.zeros_like(E)
    mask = E > 0
    result[mask] = A * np.exp(-B / E[mask])
    return result

def beta_from_chynoweth(E, A, B):
    return alpha_from_chynoweth(E, A, B)

def forward_mn_mp(E, W, A_alpha, B_alpha, A_beta, B_beta):
    return multiplication(alpha_from_chynoweth(E, A_alpha, B_alpha), beta_from_chynoweth(E, A_beta, B_beta), W)
