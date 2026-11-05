"""
논문 표 데이터 → 파이프라인 입력 CSV 변환.

논문은 (V_BR, M) 1점만 제공. Mn, Mp 구분 없음.
→ V 구간을 여러 점으로 나누고, M(V) 곡선 가정으로 Mn, Mp 근사.
"""

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd


def load_paper_data(path: str | Path = "data/paper_data.json") -> list[dict[str, Any]]:
    """논문 JSON 로드."""
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def paper_to_pipeline_csv(
    ligand_data: dict[str, Any],
    *,
    n_points: int = 8,
    v_fractions: list[float] | None = None,
    mn_mp_ratio: float = 0.95,
    power: float = 2.0,
) -> pd.DataFrame:
    """
    논문 1점 (V_BR, M) → 여러 (V, Mn, Mp) 테스트용 CSV 생성.

    가정:
    - M(V) = 1 + (M_max - 1) * (V/V_BR)^power  (M=1 at V=0)
    - Mn = M (전자-초기로 가정)
    - Mp = M * mn_mp_ratio (electron-dominant, Mp < Mn)

    Args:
        ligand_data: paper_data.json 한 항목
        n_points: 생성할 V 점 수 (v_fractions 사용 시 무시)
        v_fractions: V/V_BR 비율 목록. 예: [0.3, 0.5, 0.7, 0.9, 1.0]
        mn_mp_ratio: Mp/Mn 비율 (Mp = Mn * ratio)
        power: M(V) 곡선 지수

    Returns:
        V, Mn, Mp DataFrame
    """
    V_BR = ligand_data["V_BR_V"]
    M_max = ligand_data["M"]

    if v_fractions is None:
        v_fractions = np.linspace(0.25, 1.0, n_points).tolist()

    V_arr = np.array([f * V_BR for f in v_fractions])
    # M = 1 + (M_max - 1) * (V/V_BR)^power
    M_arr = 1.0 + (M_max - 1.0) * np.power(np.array(v_fractions), power)
    Mn_arr = M_arr
    Mp_arr = M_arr * mn_mp_ratio

    return pd.DataFrame({"V": V_arr, "Mn": Mn_arr, "Mp": Mp_arr})


def export_ligand_csvs(
    output_dir: str | Path = "data",
    *,
    v_fractions: list[float] | None = None,
) -> list[Path]:
    """
    논문 3개 ligand별 CSV 생성 후 저장.

    Returns:
        생성된 CSV 경로 목록
    """
    if v_fractions is None:
        v_fractions = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]

    output_dir = Path(output_dir)
    paths = []
    for item in load_paper_data():
        ligand = item["ligand"]
        df = paper_to_pipeline_csv(item, v_fractions=v_fractions)
        path = output_dir / f"paper_{ligand}.csv"
        df.to_csv(path, index=False)
        paths.append(path)
    return paths
