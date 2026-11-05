"""
역추정: Mn,Mp → (α, β) (Two-Step용).

각 bias point에서 Mn_model(α,β)=Mn_data, Mp_model(α,β)=Mp_data 를 만족하는
(α,β)를 최적화로 구함. CQD에서는 물리 해석 제한 있음.
"""

from dataclasses import dataclass
from typing import Optional

import numpy as np
from scipy.optimize import least_squares

from .forward_model import mn_from_alpha_beta, mp_from_alpha_beta

# 다중 초기값 후보 (1/m)
_ALPHA0_CANDIDATES = [1e3, 1e4, 1e5, 1e6]
_BETA0_CANDIDATES = [1e2, 1e3, 1e4, 1e5]
_LB = 1e-6  # bounds 하한


@dataclass
class InversionResult:
    """단일 점 역추정 결과."""

    alpha: float
    beta: float
    residual: float
    success: bool


def _residuals(x: np.ndarray, Mn_data: float, Mp_data: float, W: float) -> np.ndarray:
    """least_squares용 residual: [Mn_model - Mn_data, Mp_model - Mp_data]"""
    alpha, beta = float(x[0]), float(x[1])
    Mn_model = mn_from_alpha_beta(alpha, beta, W)
    Mp_model = mp_from_alpha_beta(alpha, beta, W)
    mn = float(np.asarray(Mn_model).flat[0])
    mp = float(np.asarray(Mp_model).flat[0])
    return np.array([mn - Mn_data, mp - Mp_data])


def invert_single_point(
    Mn: float,
    Mp: float,
    W: float,
    *,
    residual_threshold: float = 1e-6,
    x0_list: Optional[list[tuple[float, float]]] = None,
) -> InversionResult:
    """
    단일 (Mn, Mp)에 대해 (α, β) 역추정.

    다중 초기값 시도 후 residual 최소 해 선택.

    Args:
        Mn: 전자-초기 multiplication 실험값
        Mp: 정공-초기 multiplication 실험값
        W: 활성층 두께 (m)
        residual_threshold: 이 이상 residual이면 success=False 처리 (경고용)
        x0_list: 초기값 목록 [(α0,β0), ...]. None이면 기본 grid 사용

    Returns:
        InversionResult
    """
    if x0_list is None:
        x0_list = [
            (a0, b0) for a0 in _ALPHA0_CANDIDATES for b0 in _BETA0_CANDIDATES
        ]

    bounds = ([_LB, _LB], [np.inf, np.inf])
    best_res = None
    best_x = None
    best_success = False

    for alpha0, beta0 in x0_list:
        x0 = np.array([alpha0, beta0])
        res = least_squares(
            lambda x: _residuals(x, Mn, Mp, W),
            x0,
            bounds=bounds,
            method="trf",
            ftol=1e-12,
            xtol=1e-12,
        )
        cost = float(np.sum(res.fun**2))
        if best_res is None or cost < best_res:
            best_res = cost
            best_x = res.x
            best_success = res.success

    if best_x is None:
        raise RuntimeError("역추정 실패: 유효한 해 없음")

    residual_l1 = np.abs(_residuals(best_x, Mn, Mp, W)).sum()
    return InversionResult(
        alpha=float(best_x[0]),
        beta=float(best_x[1]),
        residual=float(residual_l1),
        success=best_success,
    )


def invert_all(
    E: np.ndarray,
    Mn_data: np.ndarray,
    Mp_data: np.ndarray,
    W: float,
    *,
    residual_threshold: float = 1e-6,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    모든 (E_i, Mn_i, Mp_i)에 대해 역추정.

    Returns:
        alpha_arr, beta_arr, residual_arr
    """
    E = np.asarray(E)
    Mn_data = np.asarray(Mn_data)
    Mp_data = np.asarray(Mp_data)
    n = len(E)
    if n != len(Mn_data) or n != len(Mp_data):
        raise ValueError("E, Mn_data, Mp_data 길이가 같아야 합니다.")

    alpha_arr = np.full(n, np.nan)
    beta_arr = np.full(n, np.nan)
    residual_arr = np.full(n, np.nan)

    for i in range(n):
        r = invert_single_point(
            Mn_data[i], Mp_data[i], W, residual_threshold=residual_threshold
        )
        alpha_arr[i] = r.alpha
        beta_arr[i] = r.beta
        residual_arr[i] = r.residual

    return alpha_arr, beta_arr, residual_arr
