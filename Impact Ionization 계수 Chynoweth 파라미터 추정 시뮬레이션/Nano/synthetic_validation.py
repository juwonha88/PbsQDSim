#!/usr/bin/env python3
"""
Synthetic validation: 참 (Aα,Bα,Aβ,Bβ)로 Mn,Mp 생성 후 피팅 복원 검증.

실험 데이터 없이 코드 정확성을 검증.
"""

from dataclasses import dataclass

import numpy as np

from src.forward_fit import forward_fit
from src.forward_model import forward_mn_mp
from src.inversion import invert_all
from src.chynoweth_fit import chynoweth_fit


@dataclass
class ValidationReport:
    """검증 결과 보고."""

    mode: str
    A_alpha_true: float
    B_alpha_true: float
    A_beta_true: float
    B_beta_true: float
    A_alpha_est: float
    B_alpha_est: float
    A_beta_est: float
    B_beta_est: float
    err_A_alpha: float  # relative error
    err_B_alpha: float
    err_A_beta: float
    err_B_beta: float
    success: bool


def generate_synthetic(
    E: np.ndarray,
    W: float,
    A_alpha: float,
    B_alpha: float,
    A_beta: float,
    B_beta: float,
) -> tuple[np.ndarray, np.ndarray]:
    """
    참 파라미터로 Mn, Mp 합성 데이터 생성.

    Returns:
        Mn, Mp 배열
    """
    Mn, Mp = forward_mn_mp(E, W, A_alpha, B_alpha, A_beta, B_beta)
    return Mn, Mp


def _relative_error(true_val: float, est_val: float) -> float:
    """상대 오차. true_val=0이면 절대 오차 사용."""
    if abs(true_val) < 1e-30:
        return abs(est_val - true_val)
    return abs(est_val - true_val) / abs(true_val)


def validate_forward(
    E: np.ndarray,
    Mn: np.ndarray,
    Mp: np.ndarray,
    W: float,
    A_alpha_true: float,
    B_alpha_true: float,
    A_beta_true: float,
    B_beta_true: float,
) -> ValidationReport:
    """
    Forward fit 복원 검증.

    합성 (E, Mn, Mp) → forward_fit → 추정 vs 참값 비교.
    """
    fit = forward_fit(E, Mn, Mp, W)
    A_alpha_est = fit.A_alpha
    B_alpha_est = fit.B_alpha
    A_beta_est = fit.A_beta
    B_beta_est = fit.B_beta

    return ValidationReport(
        mode="forward",
        A_alpha_true=A_alpha_true,
        B_alpha_true=B_alpha_true,
        A_beta_true=A_beta_true,
        B_beta_true=B_beta_true,
        A_alpha_est=A_alpha_est,
        B_alpha_est=B_alpha_est,
        A_beta_est=A_beta_est,
        B_beta_est=B_beta_est,
        err_A_alpha=_relative_error(A_alpha_true, A_alpha_est),
        err_B_alpha=_relative_error(B_alpha_true, B_alpha_est),
        err_A_beta=_relative_error(A_beta_true, A_beta_est),
        err_B_beta=_relative_error(B_beta_true, B_beta_est),
        success=fit.success,
    )


def validate_two_step(
    E: np.ndarray,
    Mn: np.ndarray,
    Mp: np.ndarray,
    W: float,
    A_alpha_true: float,
    B_alpha_true: float,
    A_beta_true: float,
    B_beta_true: float,
) -> ValidationReport:
    """
    Two-step 복원 검증.

    합성 (E, Mn, Mp) → invert_all → chynoweth_fit → 추정 vs 참값 비교.
    """
    alpha_arr, beta_arr, _ = invert_all(E, Mn, Mp, W)
    fit = chynoweth_fit(E, alpha_arr, beta_arr)

    return ValidationReport(
        mode="two-step",
        A_alpha_true=A_alpha_true,
        B_alpha_true=B_alpha_true,
        A_beta_true=A_beta_true,
        B_beta_true=B_beta_true,
        A_alpha_est=fit.A_alpha,
        B_alpha_est=fit.B_alpha,
        A_beta_est=fit.A_beta,
        B_beta_est=fit.B_beta,
        err_A_alpha=_relative_error(A_alpha_true, fit.A_alpha),
        err_B_alpha=_relative_error(B_alpha_true, fit.B_alpha),
        err_A_beta=_relative_error(A_beta_true, fit.A_beta),
        err_B_beta=_relative_error(B_beta_true, fit.B_beta),
        success=not (np.isnan(fit.A_alpha) or np.isnan(fit.B_alpha)),
    )


def run_validation(
    *,
    A_alpha: float = 1e6,
    B_alpha: float = 1e7,
    A_beta: float = 5e5,
    B_beta: float = 8e6,
    W: float = 1e-6,
    E_min: float = 1e6,
    E_max: float = 5e6,
    n_points: int = 10,
) -> tuple[ValidationReport, ValidationReport]:
    """
    전체 synthetic validation 실행.

    Returns:
        (forward_report, two_step_report)
    """
    E = np.linspace(E_min, E_max, n_points)
    Mn, Mp = generate_synthetic(E, W, A_alpha, B_alpha, A_beta, B_beta)

    r_forward = validate_forward(
        E, Mn, Mp, W, A_alpha, B_alpha, A_beta, B_beta
    )
    r_two_step = validate_two_step(
        E, Mn, Mp, W, A_alpha, B_alpha, A_beta, B_beta
    )

    return r_forward, r_two_step


def print_report(r: ValidationReport) -> None:
    """ValidationReport 출력."""
    print(f"\n=== {r.mode} mode ===")
    print(f"  True:  A_alpha={r.A_alpha_true:.2e}, B_alpha={r.B_alpha_true:.2e}, "
          f"A_beta={r.A_beta_true:.2e}, B_beta={r.B_beta_true:.2e}")
    print(f"  Est:   A_alpha={r.A_alpha_est:.2e}, B_alpha={r.B_alpha_est:.2e}, "
          f"A_beta={r.A_beta_est:.2e}, B_beta={r.B_beta_est:.2e}")
    print(f"  Error (rel): A_alpha={r.err_A_alpha:.2e}, B_alpha={r.err_B_alpha:.2e}, "
          f"A_beta={r.err_A_beta:.2e}, B_beta={r.err_B_beta:.2e}")
    print(f"  success={r.success}")


def main() -> None:
    """CLI 진입점."""
    print("Synthetic validation: 참 파라미터로 Mn,Mp 생성 → 피팅 복원 검증")
    r_forward, r_two_step = run_validation()
    print_report(r_forward)
    print_report(r_two_step)
    print("\n완료.")


if __name__ == "__main__":
    main()
