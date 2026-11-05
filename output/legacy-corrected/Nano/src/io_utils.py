"""
입력/출력 유틸리티.

CSV 형식: V, Mn, Mp (필수), E (선택, field-mode=provided 시)
"""

from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd

REQUIRED_COLUMNS = ("V", "Mn", "Mp")
OPTIONAL_COLUMNS = ("E",)


def load_csv(path: str | Path) -> pd.DataFrame:
    """
    CSV 파일을 읽어 V, Mn, Mp (및 선택적 E) DataFrame 반환.

    Args:
        path: CSV 파일 경로

    Returns:
        컬럼: V, Mn, Mp [, E]. 인덱스는 0-based.

    Raises:
        FileNotFoundError: 파일 없음
        ValueError: 필수 컬럼(V, Mn, Mp) 누락
    """
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(f"입력 파일 없음: {path}")

    df = pd.read_csv(path)

    # 컬럼명 공백 제거
    df.columns = df.columns.str.strip()

    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(
            f"필수 컬럼 누락: {missing}. 존재 컬럼: {list(df.columns)}"
        )

    # 필수 컬럼만 추출 (E 있으면 포함)
    cols = list(REQUIRED_COLUMNS)
    if OPTIONAL_COLUMNS[0] in df.columns:
        cols.append(OPTIONAL_COLUMNS[0])

    out = df[cols].copy()

    # 수치 변환
    for c in cols:
        out[c] = pd.to_numeric(out[c], errors="coerce")

    # V는 필수. Mn 또는 Mp 중 최소 하나는 유효해야 함 (공통 grid용)
    out = out.dropna(subset=["V"])
    has_mn = out["Mn"].notna().any()
    has_mp = out["Mp"].notna().any()
    if not (has_mn and has_mp):
        raise ValueError("Mn과 Mp 데이터가 모두 있어야 합니다.")
    out = out.reset_index(drop=True)

    if len(out) == 0:
        raise ValueError("유효한 데이터 행이 없습니다.")

    return out


def align_to_common_grid(
    df: pd.DataFrame,
    method: Literal["interpolate", "overlap"] = "interpolate",
) -> pd.DataFrame:
    """
    Mn과 Mp가 서로 다른 V grid에 있을 때 공통 V grid로 정합.

    Args:
        df: load_csv() 결과 (V, Mn, Mp [, E])
        method: "interpolate" = 공통 V에 Mn,Mp 보간
                "overlap" = Mn,Mp 모두 유효한 V에서만 사용

    Returns:
        V, Mn, Mp [, E] 공통 grid DataFrame
    """
    v = df["V"].values
    mn = df["Mn"].values
    mp = df["Mp"].values

    has_e = OPTIONAL_COLUMNS[0] in df.columns
    if has_e:
        e_vals = df[OPTIONAL_COLUMNS[0]].values

    valid_mn = ~np.isnan(mn)
    valid_mp = ~np.isnan(mp)

    if method == "overlap":
        both = valid_mn & valid_mp
        if not np.any(both):
            raise ValueError("Mn과 Mp가 동시에 유효한 데이터 포인트가 없습니다.")
        out = df.loc[both].copy()
        out = out.sort_values("V").reset_index(drop=True)
        return out

    if method == "interpolate":
        v_mn = v[valid_mn]
        v_mp = v[valid_mp]
        v_common = np.unique(np.concatenate([v_mn, v_mp]))
        v_common = np.sort(v_common)
        if len(v_common) == 0:
            raise ValueError("보간할 유효 데이터가 없습니다.")

        mn_interp = np.interp(v_common, v[valid_mn], mn[valid_mn])
        mp_interp = np.interp(v_common, v[valid_mp], mp[valid_mp])

        result = pd.DataFrame({"V": v_common, "Mn": mn_interp, "Mp": mp_interp})
        if has_e:
            e_interp = np.interp(v_common, v, e_vals)
            result["E"] = e_interp
        return result

    raise ValueError(f"method는 'interpolate' 또는 'overlap' 이어야 합니다. got: {method}")


def filter_by_epsilon(
    df: pd.DataFrame,
    epsilon: float = 0.01,
) -> pd.DataFrame:
    """
    Mn > 1+ε 이고 Mp > 1+ε 인 행만 유지. (신뢰 구간 필터)

    저전계 구간(Mn≈Mp≈1)은 역추정/피팅이 불안정하므로 제외.

    Args:
        df: V, Mn, Mp [, E] DataFrame
        epsilon: 최소 초과량 (기본 0.01)

    Returns:
        필터된 DataFrame
    """
    threshold = 1.0 + epsilon
    mask = (df["Mn"] > threshold) & (df["Mp"] > threshold)
    return df.loc[mask].reset_index(drop=True)
