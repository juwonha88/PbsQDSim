"""
Sanity check: Mn/Mp ratio, α>β 비율 검증.

논문 특성: Mn >> Mp (electron-dominant), α > β 대부분 영역.
기준 위반 시 경고 출력. 필터링은 사용자 판단.
"""

from dataclasses import dataclass
from typing import Optional

import numpy as np


@dataclass
class MnMpRatioReport:
    """Mn/Mp ratio 검증 결과."""

    mean_ratio: float  # mean(Mn/Mp)
    min_ratio: float
    max_ratio: float
    n_mn_gt_mp: int  # Mn > Mp 인 점 수
    n_total: int
    passed: bool  # mean_ratio >= threshold
    message: str


@dataclass
class AlphaBetaRatioReport:
    """α > β 비율 검증 결과."""

    frac_alpha_gt_beta: float  # α > β 인 비율 (0~1)
    n_alpha_gt_beta: int
    n_total: int
    passed: bool  # frac >= threshold
    message: str


def report_mn_mp_ratio(
    Mn: np.ndarray,
    Mp: np.ndarray,
    *,
    threshold: float = 1.0,
    verbose: bool = True,
) -> MnMpRatioReport:
    """
    Mn/Mp ratio 검증. electron-dominant 기대 (Mn >> Mp).

    Args:
        Mn: 전자-초기 multiplication 배열
        Mp: 정공-초기 multiplication 배열
        threshold: mean(Mn/Mp) >= threshold 이면 passed. 기본 1.0 (Mn >= Mp 기대)
        verbose: True이면 위반 시 경고 출력

    Returns:
        MnMpRatioReport
    """
    Mn = np.asarray(Mn)
    Mp = np.asarray(Mp)
    mask = Mp > 1e-30
    ratio = np.where(mask, Mn / Mp, np.nan)
    ratio_valid = ratio[~np.isnan(ratio)]
    n_total = len(Mn)
    n_mn_gt_mp = int(np.sum(Mn > Mp))

    if len(ratio_valid) == 0:
        mean_ratio = np.nan
        min_ratio = np.nan
        max_ratio = np.nan
        passed = False
        msg = "Mn/Mp ratio 계산 불가 (Mp≈0)"
    else:
        mean_ratio = float(np.mean(ratio_valid))
        min_ratio = float(np.min(ratio_valid))
        max_ratio = float(np.max(ratio_valid))
        passed = mean_ratio >= threshold
        msg = (
            f"Mn/Mp: mean={mean_ratio:.4f}, min={min_ratio:.4f}, max={max_ratio:.4f}, "
            f"Mn>Mp 점수={n_mn_gt_mp}/{n_total}"
        )

    report = MnMpRatioReport(
        mean_ratio=mean_ratio,
        min_ratio=min_ratio,
        max_ratio=max_ratio,
        n_mn_gt_mp=n_mn_gt_mp,
        n_total=n_total,
        passed=passed,
        message=msg,
    )

    if verbose and not passed and not np.isnan(mean_ratio):
        print(f"[Sanity] Mn/Mp ratio 경고: {msg} (electron-dominant Mn>>Mp 기대)")

    return report


def report_alpha_beta_ratio(
    alpha: np.ndarray,
    beta: np.ndarray,
    *,
    threshold: float = 0.8,
    verbose: bool = True,
) -> AlphaBetaRatioReport:
    """
    α > β 비율 검증. 대부분 영역에서 α > β 기대.

    Args:
        alpha: α 배열
        beta: β 배열
        threshold: α>β 비율 >= threshold 이면 passed. 기본 0.8 (80%)
        verbose: True이면 위반 시 경고 출력

    Returns:
        AlphaBetaRatioReport
    """
    alpha = np.asarray(alpha)
    beta = np.asarray(beta)
    mask_valid = ~(np.isnan(alpha) | np.isnan(beta))
    n_total = int(np.sum(mask_valid))

    if n_total == 0:
        frac = np.nan
        n_alpha_gt_beta = 0
        passed = False
        msg = "α>β 비율 계산 불가 (유효 데이터 없음)"
    else:
        n_alpha_gt_beta = int(np.sum((alpha > beta) & mask_valid))
        frac = n_alpha_gt_beta / n_total
        passed = frac >= threshold
        msg = f"α>β 비율: {frac:.1%} ({n_alpha_gt_beta}/{n_total})"

    report = AlphaBetaRatioReport(
        frac_alpha_gt_beta=float(frac),
        n_alpha_gt_beta=n_alpha_gt_beta,
        n_total=n_total,
        passed=passed,
        message=msg,
    )

    if verbose and not passed and not np.isnan(frac):
        print(f"[Sanity] α>β 비율 경고: {msg} (대부분 영역에서 α>β 기대)")

    return report


def check_all(
    Mn: np.ndarray,
    Mp: np.ndarray,
    alpha: Optional[np.ndarray] = None,
    beta: Optional[np.ndarray] = None,
    *,
    mn_mp_threshold: float = 1.0,
    alpha_beta_threshold: float = 0.8,
    verbose: bool = True,
) -> tuple[MnMpRatioReport, Optional[AlphaBetaRatioReport]]:
    """
    Mn/Mp ratio 및 α>β 비율 모두 검증.

    Args:
        Mn, Mp: multiplication 배열
        alpha, beta: None이면 α>β 검증 스킵
        mn_mp_threshold, alpha_beta_threshold: 각 검증 기준
        verbose: 경고 출력 여부

    Returns:
        (MnMpRatioReport, AlphaBetaRatioReport or None)
    """
    r1 = report_mn_mp_ratio(Mn, Mp, threshold=mn_mp_threshold, verbose=verbose)
    r2 = None
    if alpha is not None and beta is not None:
        r2 = report_alpha_beta_ratio(
            alpha, beta, threshold=alpha_beta_threshold, verbose=verbose
        )
    return r1, r2
