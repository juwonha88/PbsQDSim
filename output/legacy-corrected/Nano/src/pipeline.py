"""
파이프라인: 전처리 → fit → sanity check → 결과 저장.

mode: forward (A,B 직접 최적화) / two-step (역추정 → Chynoweth 피팅)
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Literal, Optional

import numpy as np
import pandas as pd

from . import field_calc, io_utils
from .chynoweth_fit import ChynowethFitResult, chynoweth_fit
from .forward_fit import ForwardFitResult, forward_fit
from .forward_model import alpha_from_chynoweth, beta_from_chynoweth, forward_mn_mp
from .inversion import invert_all
from .sanity_check import check_all
from .visualize import save_figures


@dataclass
class PipelineResult:
    """파이프라인 실행 결과."""

    df: pd.DataFrame  # V, E, Mn, Mp, alpha, beta, residual
    A_alpha: float
    B_alpha: float
    A_beta: float
    B_beta: float
    mode: str
    fit_result: ForwardFitResult | ChynowethFitResult


def _save_results(
    df: pd.DataFrame,
    A_alpha: float,
    B_alpha: float,
    A_beta: float,
    B_beta: float,
    mode: str,
    output_dir: Path,
    fit_result: ForwardFitResult | ChynowethFitResult,
) -> None:
    """결과 CSV 및 피팅 요약 저장."""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    csv_path = output_dir / "results.csv"
    df.to_csv(csv_path, index=False)

    summary_path = output_dir / "fit_summary.txt"
    with open(summary_path, "w", encoding="utf-8") as f:
        f.write("Chynoweth fit parameters\n")
        f.write("=======================\n")
        f.write(f"A_alpha = {A_alpha}\n")
        f.write(f"B_alpha = {B_alpha}\n")
        f.write(f"A_beta  = {A_beta}\n")
        f.write(f"B_beta  = {B_beta}\n")
        f.write(f"mode    = {mode}\n")
        if isinstance(fit_result, ForwardFitResult):
            f.write(f"residual = {fit_result.residual}\n")
            f.write(f"success  = {fit_result.success}\n")
        elif isinstance(fit_result, ChynowethFitResult):
            f.write(f"R2_alpha = {fit_result.R2_alpha}\n")
            f.write(f"R2_beta  = {fit_result.R2_beta}\n")
            f.write(f"RMSE_alpha = {fit_result.RMSE_alpha}\n")
            f.write(f"RMSE_beta  = {fit_result.RMSE_beta}\n")


def forward_mode(
    input_path: str | Path,
    W: float,
    *,
    field_mode: Literal["uniform", "provided"] = "uniform",
    lambda_scale: float = 1.0,
    align_method: Literal["interpolate", "overlap"] = "overlap",
    epsilon: float = 0.01,
    output_dir: str | Path = "output",
    verbose: bool = True,
    save_plots: bool = True,
) -> PipelineResult:
    """
    Forward mode: A,B 직접 최적화.

    전처리 → forward_fit → sanity_check → 저장 → 시각화(옵션)
    """
    df = io_utils.load_csv(input_path)
    df = io_utils.align_to_common_grid(df, method=align_method)
    df = io_utils.filter_by_epsilon(df, epsilon=epsilon)
    df = field_calc.add_field_to_dataframe(
        df, W, field_mode=field_mode, lambda_scale=lambda_scale
    )

    E = df["E"].values
    Mn = df["Mn"].values
    Mp = df["Mp"].values

    fit = forward_fit(E, Mn, Mp, W)
    A_alpha, B_alpha, A_beta, B_beta = fit.A_alpha, fit.B_alpha, fit.A_beta, fit.B_beta

    alpha_arr = alpha_from_chynoweth(E, A_alpha, B_alpha)
    beta_arr = beta_from_chynoweth(E, A_beta, B_beta)
    Mn_model, Mp_model = forward_mn_mp(E, W, A_alpha, B_alpha, A_beta, B_beta)
    residual_arr = np.abs(Mn_model - Mn) + np.abs(Mp_model - Mp)

    df_out = df[["V", "E", "Mn", "Mp"]].copy()
    df_out["alpha"] = alpha_arr
    df_out["beta"] = beta_arr
    df_out["k"] = np.divide(beta_arr, alpha_arr, out=np.full_like(beta_arr, np.nan), where=alpha_arr>0)
    df_out["residual"] = residual_arr

    check_all(Mn, Mp, alpha_arr, beta_arr, verbose=verbose)

    _save_results(df_out, A_alpha, B_alpha, A_beta, B_beta, "forward", output_dir, fit)

    if save_plots and A_alpha > 0 and A_beta > 0:
        save_figures(E, alpha_arr, beta_arr, A_alpha, B_alpha, A_beta, B_beta, output_dir)

    if verbose:
        print(f"A_alpha={A_alpha}, B_alpha={B_alpha}, A_beta={A_beta}, B_beta={B_beta}")
        print(f"residual={fit.residual}, success={fit.success}")

    return PipelineResult(df=df_out, A_alpha=A_alpha, B_alpha=B_alpha, A_beta=A_beta, B_beta=B_beta, mode="forward", fit_result=fit)


def two_step_mode(
    input_path: str | Path,
    W: float,
    *,
    field_mode: Literal["uniform", "provided"] = "uniform",
    lambda_scale: float = 1.0,
    align_method: Literal["interpolate", "overlap"] = "overlap",
    epsilon: float = 0.01,
    residual_threshold: float = 1e-6,
    output_dir: str | Path = "output",
    verbose: bool = True,
    save_plots: bool = True,
) -> PipelineResult:
    """
    Two-step mode: 역추정 → Chynoweth 피팅.

    전처리 → invert_all → chynoweth_fit → sanity_check → 저장 → 시각화(옵션)
    """
    df = io_utils.load_csv(input_path)
    df = io_utils.align_to_common_grid(df, method=align_method)
    df = io_utils.filter_by_epsilon(df, epsilon=epsilon)
    df = field_calc.add_field_to_dataframe(
        df, W, field_mode=field_mode, lambda_scale=lambda_scale
    )

    E = df["E"].values
    Mn = df["Mn"].values
    Mp = df["Mp"].values

    alpha_arr, beta_arr, residual_arr = invert_all(
        E, Mn, Mp, W, residual_threshold=residual_threshold
    )

    fit = chynoweth_fit(E, alpha_arr, beta_arr)
    A_alpha, B_alpha, A_beta, B_beta = fit.A_alpha, fit.B_alpha, fit.A_beta, fit.B_beta

    df_out = df[["V", "E", "Mn", "Mp"]].copy()
    df_out["alpha"] = alpha_arr
    df_out["beta"] = beta_arr
    df_out["k"] = np.divide(beta_arr, alpha_arr, out=np.full_like(beta_arr, np.nan), where=alpha_arr>0)
    df_out["residual"] = residual_arr

    check_all(Mn, Mp, alpha_arr, beta_arr, verbose=verbose)

    _save_results(df_out, A_alpha, B_alpha, A_beta, B_beta, "two-step", output_dir, fit)

    if save_plots and A_alpha > 0 and A_beta > 0:
        save_figures(E, alpha_arr, beta_arr, A_alpha, B_alpha, A_beta, B_beta, output_dir)

    if verbose:
        print(f"A_alpha={A_alpha}, B_alpha={B_alpha}, A_beta={A_beta}, B_beta={B_beta}")
        print(f"R2_alpha={fit.R2_alpha}, R2_beta={fit.R2_beta}")

    return PipelineResult(df=df_out, A_alpha=A_alpha, B_alpha=B_alpha, A_beta=A_beta, B_beta=B_beta, mode="two-step", fit_result=fit)
