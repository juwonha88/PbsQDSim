"""
Forward fit: 실험 Mn,Mp에 맞추어 (Aα,Bα,Aβ,Bβ) 직접 최적화.

계획서 권장 방식. inversion 없이 A,B 파라미터를 최적화.
"""

from dataclasses import dataclass
from typing import Optional

import numpy as np
from scipy.optimize import minimize

from .forward_model import forward_mn_mp

# bounds 하한 (0 방지)
_LB = 1e-6
# 기본 초기값 [A_alpha, B_alpha, A_beta, B_beta]
_DEFAULT_X0 = np.array([1e6, 1e7, 1e5, 1e7])


@dataclass
class ForwardFitResult:
    """Forward fit 결과."""

    A_alpha: float
    B_alpha: float
    A_beta: float
    B_beta: float
    residual: float  # 목적함수 최종값 (L1 오차 합)
    success: bool
    n_eval: int
    message: str


def _objective(
    x: np.ndarray,
    E: np.ndarray,
    Mn_data: np.ndarray,
    Mp_data: np.ndarray,
    W: float,
) -> float:
    """
    목적함수: L1 오차 합.
    Σ |Mn_model - Mn_data| + |Mp_model - Mp_data|
    """
    A_alpha, B_alpha, A_beta, B_beta = x
    Mn_model, Mp_model = forward_mn_mp(E, W, A_alpha, B_alpha, A_beta, B_beta)
    err = np.sum(np.abs(Mn_model - Mn_data) + np.abs(Mp_model - Mp_data))
    return float(err)


def forward_fit(
    E: np.ndarray,
    Mn_data: np.ndarray,
    Mp_data: np.ndarray,
    W: float,
    *,
    x0: Optional[np.ndarray] = None,
    bounds_lb: float = _LB,
) -> ForwardFitResult:
    """
    실험 (E, Mn, Mp)에 맞추어 (Aα,Bα,Aβ,Bβ) 최적화.

    Args:
        E: 전계 배열 (V/m)
        Mn_data: 전자-초기 multiplication 실험값
        Mp_data: 정공-초기 multiplication 실험값
        W: 활성층 두께 (m)
        x0: 초기값 [A_alpha, B_alpha, A_beta, B_beta]. None이면 기본값 사용
        bounds_lb: 하한 (0 방지용)

    Returns:
        ForwardFitResult
    """
    E = np.asarray(E, dtype=float)
    Mn_data = np.asarray(Mn_data, dtype=float)
    Mp_data = np.asarray(Mp_data, dtype=float)

    if E.size != Mn_data.size or E.size != Mp_data.size:
        raise ValueError("E, Mn_data, Mp_data 길이가 같아야 합니다.")

    if E.size == 0:
        raise ValueError("데이터 포인트가 없습니다.")

    if x0 is None:
        x0 = _DEFAULT_X0.copy()
    else:
        x0 = np.asarray(x0, dtype=float)
        if x0.shape != (4,):
            raise ValueError("x0는 길이 4 배열 [A_alpha, B_alpha, A_beta, B_beta] 이어야 합니다.")

    bounds = [(bounds_lb, None)] * 4

    def obj(x: np.ndarray) -> float:
        return _objective(x, E, Mn_data, Mp_data, W)

    res = minimize(
        obj,
        x0,
        method="L-BFGS-B",
        bounds=bounds,
        options={"maxiter": 5000, "ftol": 1e-12},
    )

    A_alpha, B_alpha, A_beta, B_beta = res.x
    return ForwardFitResult(
        A_alpha=float(A_alpha),
        B_alpha=float(B_alpha),
        A_beta=float(A_beta),
        B_beta=float(B_beta),
        residual=float(res.fun),
        success=bool(res.success),
        n_eval=int(res.nfev),
        message=str(res.message),
    )
