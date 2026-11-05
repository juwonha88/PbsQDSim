"""Vetted local uniform-field avalanche equations; SI units.

Electron injection at x=0, holes drift towards x=0.
M_e = 1 / (1 - alpha * integral_0^W exp[-(alpha-beta)*x] dx).
M_h = M_e * exp[-(alpha-beta)*W].
At or beyond breakdown the finite stationary solution is undefined (NaN).
"""
import numpy as np


def multiplication(alpha, beta, width_m):
    if not np.isfinite(width_m) or width_m <= 0:
        raise ValueError("width_m must be finite and positive")
    alpha, beta = np.broadcast_arrays(np.asarray(alpha, float), np.asarray(beta, float))
    if np.any(~np.isfinite(alpha) | ~np.isfinite(beta) | (alpha < 0) | (beta < 0)):
        raise ValueError("coefficients must be finite and nonnegative")
    delta = alpha - beta
    dw = delta * width_m
    small = np.abs(dw) < 1e-8
    with np.errstate(divide="ignore", invalid="ignore", over="ignore"):
        integral = np.where(small, width_m * (1 - dw / 2 + dw**2 / 6), -np.expm1(-dw) / delta)
        denominator = 1 - alpha * integral
        electron = np.where(denominator > 0, 1 / denominator, np.nan)
        hole = electron * np.exp(-dw)
    return electron, hole


def invert_pair(mn, mp, width_m):
    """Analytic inversion, only for pure injection, uniform field and M>1."""
    if mn <= 1 or mp <= 1 or width_m <= 0:
        raise ValueError("requires Mn, Mp > 1 and positive W")
    k = (mp - 1) / (mn - 1)
    if abs(k - 1) < 1e-9:
        alpha = (1 - 1 / mn) / width_m
    else:
        alpha = np.log(mn / mp) / ((1 - k) * width_m)
    return alpha, k * alpha
