"""
전계 E(V) 계산.

옵션 A (uniform): E = λ|V| / W
옵션 B (provided): CSV의 E 컬럼 사용
"""

from typing import Literal

import numpy as np
import pandas as pd


def compute_field(
    df: pd.DataFrame,
    W: float,
    *,
    field_mode: Literal["uniform", "provided"] = "uniform",
    lambda_scale: float = 1.0,
) -> np.ndarray:
    """
    각 bias V에 대응하는 전계 E (V/m) 배열 반환.

    Args:
        df: V [, E] 포함 DataFrame (align/filter 후)
        W: 활성층 두께 (m)
        field_mode: "uniform" = E = λ|V|/W, "provided" = df["E"] 사용
        lambda_scale: 유효 전압 비율 (uniform 모드만 사용)

    Returns:
        E 배열 (V/m), shape (n,)

    Raises:
        ValueError: field_mode="provided" 인데 E 컬럼 없음, 또는 W<=0
    """
    if W <= 0:
        raise ValueError(f"W는 양수여야 합니다. got: {W}")

    if field_mode == "uniform":
        V = df["V"].values
        E = lambda_scale * np.abs(V) / W
        return E.astype(float)

    if field_mode == "provided":
        if "E" not in df.columns:
            raise ValueError(
                "field_mode='provided' 이면 CSV에 E 컬럼이 있어야 합니다."
            )
        return df["E"].values.astype(float)

    raise ValueError(
        f"field_mode는 'uniform' 또는 'provided' 이어야 합니다. got: {field_mode}"
    )


def add_field_to_dataframe(
    df: pd.DataFrame,
    W: float,
    *,
    field_mode: Literal["uniform", "provided"] = "uniform",
    lambda_scale: float = 1.0,
) -> pd.DataFrame:
    """
    DataFrame에 E 컬럼을 추가한 복사본 반환.
    """
    E = compute_field(df, W, field_mode=field_mode, lambda_scale=lambda_scale)
    out = df.copy()
    out["E"] = E
    return out
