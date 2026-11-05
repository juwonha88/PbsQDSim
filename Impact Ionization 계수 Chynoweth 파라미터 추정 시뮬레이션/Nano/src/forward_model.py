"""
Forward model: (Aα,Bα,Aβ,Bβ,E,W) → Mn, Mp.

Chynoweth form: α(E)=Aα·exp(-Bα/E), β(E)=Aβ·exp(-Bβ/E)
uniform-field APD closed-form: Mn(α,β,W), Mp(α,β,W)
"""

import numpy as np

# exp overflow 방지: |x| > EXP_CLIP 이면 clamp
_EXP_CLIP = 700.0
_DELTA_THRESHOLD = 1e-12  # |α-β|*W < 이면 M=1 (α≈β)


def _exp_safe(x: np.ndarray) -> np.ndarray:
    """overflow 방지 exp."""
    return np.exp(np.clip(x, -_EXP_CLIP, _EXP_CLIP))


def mn_from_alpha_beta(alpha: np.ndarray, beta: np.ndarray, W: float) -> np.ndarray:
    """
    Electron-initiated multiplication factor.

    Mn = (α-β) * exp((α-β)W) / (α*exp((α-β)W) - β)

    α,β,W 단위: 1/m, 1/m, m → (α-β)W 무차원
    """
    alpha = np.atleast_1d(np.asarray(alpha, dtype=float))
    beta = np.atleast_1d(np.asarray(beta, dtype=float))
    delta = alpha - beta
    dW = delta * W

    # α≈β: δ·W → 0, limit Mn = 1
    mask_small = np.abs(dW) < _DELTA_THRESHOLD
    out = np.full_like(delta, np.nan)
    out = np.where(mask_small, 1.0, out)

    # 일반 식: |δ·W| >= threshold 인 경우
    mask_use = ~mask_small
    exp_dW = _exp_safe(dW)
    denom = alpha * exp_dW - beta
    denom_safe = np.where(np.abs(denom) > 1e-100, denom, np.nan)
    with np.errstate(divide="ignore", invalid="ignore"):
        val = (delta * exp_dW) / denom_safe
    out = np.where(mask_use, val, out)

    return out[0] if np.isscalar(alpha) and np.isscalar(beta) else out


def mp_from_alpha_beta(alpha: np.ndarray, beta: np.ndarray, W: float) -> np.ndarray:
    """
    Hole-initiated multiplication factor.

    Mp = (β-α) * exp((β-α)W) / (β*exp((β-α)W) - α)

    α≈β일 때 limit Mp = 1.
    """
    # Mp(α,β) = Mn(β,α) 대칭
    return mn_from_alpha_beta(beta, alpha, W)


def alpha_from_chynoweth(E: np.ndarray, A: float, B: float) -> np.ndarray:
    """α(E) = A · exp(-B/E). E in V/m, α in 1/m."""
    E = np.atleast_1d(np.asarray(E, dtype=float))
    E_safe = np.maximum(E, 1e-30)  # E=0 방지
    return A * _exp_safe(-B / E_safe)


def beta_from_chynoweth(E: np.ndarray, A: float, B: float) -> np.ndarray:
    """β(E) = A · exp(-B/E). E in V/m, β in 1/m."""
    return alpha_from_chynoweth(E, A, B)


def forward_mn_mp(
    E: np.ndarray,
    W: float,
    A_alpha: float,
    B_alpha: float,
    A_beta: float,
    B_beta: float,
) -> tuple[np.ndarray, np.ndarray]:
    """
    (Aα,Bα,Aβ,Bβ,E,W) → Mn, Mp 배열.

    최적화 목적함수용. E는 V/m, W는 m.
    """
    alpha = alpha_from_chynoweth(E, A_alpha, B_alpha)
    beta = beta_from_chynoweth(E, A_beta, B_beta)
    Mn = mn_from_alpha_beta(alpha, beta, W)
    Mp = mp_from_alpha_beta(alpha, beta, W)
    return Mn, Mp
