"""
Chynoweth form 선형회귀 (Two-Step용).

ln α = ln Aα - Bα·(1/E)  →  x=1/E, y=ln α
ln β = ln Aβ - Bβ·(1/E)  →  x=1/E, y=ln β
"""

from dataclasses import dataclass
import numpy as np


@dataclass
class ChynowethFitResult:
    """Chynoweth 피팅 결과."""

    A_alpha: float
    B_alpha: float
    A_beta: float
    B_beta: float
    R2_alpha: float
    R2_beta: float
    RMSE_alpha: float
    RMSE_beta: float
    n_used_alpha: int
    n_used_beta: int
    n_excluded_alpha: int
    n_excluded_beta: int


def _fit_single(E: np.ndarray, y: np.ndarray) -> tuple[float, float, float, float, int, int]:
    """
    ln y = ln A - B·(1/E) 선형회귀.
    x = 1/E, z = ln y  →  z = ln A - B·x  →  slope=-B, intercept=ln A

    Returns:
        A, B, R², RMSE, n_used, n_excluded
    """
    mask = (E > 1e-30) & (y > 1e-30)
    n_excluded = int((~mask).sum())
    E_valid = E[mask]
    y_valid = y[mask]
    n_used = len(y_valid)

    if n_used < 2:
        return np.nan, np.nan, np.nan, np.nan, n_used, n_excluded

    x = 1.0 / E_valid
    z = np.log(y_valid)
    # z = intercept + slope * x  →  slope = -B, intercept = ln A
    coeffs = np.polyfit(x, z, 1)
    slope = coeffs[0]
    intercept = coeffs[1]
    B = -slope
    A = np.exp(intercept)

    z_pred = intercept + slope * x
    ss_res = np.sum((z - z_pred) ** 2)
    ss_tot = np.sum((z - np.mean(z)) ** 2)
    R2 = 1.0 - (ss_res / ss_tot) if ss_tot > 0 else np.nan
    RMSE = np.sqrt(ss_res / n_used) if n_used > 0 else np.nan

    return float(A), float(B), float(R2), float(RMSE), n_used, n_excluded


def chynoweth_fit(
    E: np.ndarray,
    alpha: np.ndarray,
    beta: np.ndarray,
) -> ChynowethFitResult:
    """
    (E, α), (E, β)로 Chynoweth 파라미터 피팅.

    α_i > 0, β_i > 0 인 점만 사용.

    Args:
        E: 전계 배열 (V/m)
        alpha: α 배열 (1/m)
        beta: β 배열 (1/m)

    Returns:
        ChynowethFitResult
    """
    E = np.asarray(E)
    alpha = np.asarray(alpha)
    beta = np.asarray(beta)

    if E.size != alpha.size or E.size != beta.size:
        raise ValueError("E, alpha, beta 길이가 같아야 합니다.")

    A_alpha, B_alpha, R2_alpha, RMSE_alpha, n_used_alpha, n_excluded_alpha = _fit_single(
        E, alpha
    )
    A_beta, B_beta, R2_beta, RMSE_beta, n_used_beta, n_excluded_beta = _fit_single(
        E, beta
    )

    return ChynowethFitResult(
        A_alpha=A_alpha,
        B_alpha=B_alpha,
        A_beta=A_beta,
        B_beta=B_beta,
        R2_alpha=R2_alpha,
        R2_beta=R2_beta,
        RMSE_alpha=RMSE_alpha,
        RMSE_beta=RMSE_beta,
        n_used_alpha=n_used_alpha,
        n_used_beta=n_used_beta,
        n_excluded_alpha=n_excluded_alpha,
        n_excluded_beta=n_excluded_beta,
    )
