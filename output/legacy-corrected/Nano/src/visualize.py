"""
시각화: α vs E, β vs E, ln α vs 1/E, ln β vs 1/E.

Chynoweth 곡선 및 선형 fit 품질 시각화.
"""

from pathlib import Path
from typing import Optional

import matplotlib.pyplot as plt
import numpy as np

from .forward_model import alpha_from_chynoweth, beta_from_chynoweth


def plot_alpha_beta_vs_E(
    E: np.ndarray,
    alpha: np.ndarray,
    beta: np.ndarray,
    A_alpha: float,
    B_alpha: float,
    A_beta: float,
    B_beta: float,
    *,
    save_path: Optional[Path | str] = None,
) -> None:
    """
    α vs E, β vs E 산점도 + Chynoweth 피팅 곡선.

    2x1 서브플롯.
    """
    E = np.asarray(E)
    alpha = np.asarray(alpha)
    beta = np.asarray(beta)

    E_min, E_max = float(np.min(E)), float(np.max(E))
    E_smooth = np.linspace(max(E_min * 0.8, 1e5), E_max * 1.2, 200)
    alpha_curve = alpha_from_chynoweth(E_smooth, A_alpha, B_alpha)
    beta_curve = beta_from_chynoweth(E_smooth, A_beta, B_beta)

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(6, 8), sharex=True)
    ax1.scatter(E, alpha, color="tab:blue", label="data", zorder=2)
    ax1.plot(E_smooth, alpha_curve, "b-", label="Chynoweth fit", lw=1.5)
    ax1.set_ylabel(r"$\alpha$ (1/m)")
    ax1.set_title(r"$\alpha(E) = A_\alpha \exp(-B_\alpha/E)$")
    ax1.legend()
    ax1.grid(True, alpha=0.3)

    ax2.scatter(E, beta, color="tab:orange", label="data", zorder=2)
    ax2.plot(E_smooth, beta_curve, color="tab:orange", label="Chynoweth fit", lw=1.5)
    ax2.set_xlabel("E (V/m)")
    ax2.set_ylabel(r"$\beta$ (1/m)")
    ax2.set_title(r"$\beta(E) = A_\beta \exp(-B_\beta/E)$")
    ax2.legend()
    ax2.grid(True, alpha=0.3)

    plt.tight_layout()
    if save_path:
        plt.savefig(save_path, dpi=150, bbox_inches="tight")
    plt.close()


def plot_log_fit(
    E: np.ndarray,
    alpha: np.ndarray,
    beta: np.ndarray,
    A_alpha: float,
    B_alpha: float,
    A_beta: float,
    B_beta: float,
    *,
    save_path: Optional[Path | str] = None,
) -> None:
    """
    ln α vs 1/E, ln β vs 1/E 산점도 + 직선 피팅.

    ln α = ln Aα - Bα·(1/E) → 기울기 -Bα
    """
    E = np.asarray(E)
    alpha = np.asarray(alpha)
    beta = np.asarray(beta)

    mask_a = (E > 1e-30) & (alpha > 1e-30)
    mask_b = (E > 1e-30) & (beta > 1e-30)
    x_a = 1.0 / E[mask_a]
    y_a = np.log(alpha[mask_a])
    x_b = 1.0 / E[mask_b]
    y_b = np.log(beta[mask_b])

    x_min = min(np.min(x_a) if len(x_a) else 0, np.min(x_b) if len(x_b) else 0)
    x_max = max(np.max(x_a) if len(x_a) else 1, np.max(x_b) if len(x_b) else 1)
    x_line = np.linspace(x_min, x_max, 100)
    ln_A_alpha = np.log(A_alpha) if A_alpha > 0 else 0
    ln_A_beta = np.log(A_beta) if A_beta > 0 else 0
    y_alpha_line = ln_A_alpha - B_alpha * x_line
    y_beta_line = ln_A_beta - B_beta * x_line

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(6, 8), sharex=True)
    if len(x_a) > 0:
        ax1.scatter(x_a, y_a, color="tab:blue", label="data", zorder=2)
    ax1.plot(x_line, y_alpha_line, "b-", label=rf"fit (slope=$-B_\alpha$={B_alpha:.2e})", lw=1.5)
    ax1.set_ylabel(r"$\ln \alpha$")
    ax1.set_title(r"$\ln \alpha = \ln A_\alpha - B_\alpha/E$")
    ax1.legend()
    ax1.grid(True, alpha=0.3)

    if len(x_b) > 0:
        ax2.scatter(x_b, y_b, color="tab:orange", label="data", zorder=2)
    ax2.plot(x_line, y_beta_line, color="tab:orange", label=rf"fit (slope=$-B_\beta$={B_beta:.2e})", lw=1.5)
    ax2.set_xlabel(r"$1/E$ (m/V)")
    ax2.set_ylabel(r"$\ln \beta$")
    ax2.set_title(r"$\ln \beta = \ln A_\beta - B_\beta/E$")
    ax2.legend()
    ax2.grid(True, alpha=0.3)

    plt.tight_layout()
    if save_path:
        plt.savefig(save_path, dpi=150, bbox_inches="tight")
    plt.close()


def save_figures(
    E: np.ndarray,
    alpha: np.ndarray,
    beta: np.ndarray,
    A_alpha: float,
    B_alpha: float,
    A_beta: float,
    B_beta: float,
    output_dir: Path | str,
) -> None:
    """
    α vs E, ln α vs 1/E 그래프 저장.

    output_dir/alpha_beta_vs_E.png, output_dir/ln_alpha_beta_vs_invE.png
    """
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    plot_alpha_beta_vs_E(
        E, alpha, beta, A_alpha, B_alpha, A_beta, B_beta,
        save_path=output_dir / "alpha_beta_vs_E.png",
    )
    plot_log_fit(
        E, alpha, beta, A_alpha, B_alpha, A_beta, B_beta,
        save_path=output_dir / "ln_alpha_beta_vs_invE.png",
    )
