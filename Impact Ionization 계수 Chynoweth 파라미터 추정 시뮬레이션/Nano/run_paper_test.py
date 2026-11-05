#!/usr/bin/env python3
"""
논문 표 데이터로 파이프라인 테스트 실행.

사용법:
  python run_paper_test.py                    # 3개 ligand 모두 테스트
  python run_paper_test.py --ligand EthaneDT  # EthaneDT만
"""

import argparse
from pathlib import Path

from src.paper_data_utils import export_ligand_csvs, load_paper_data
from src.pipeline import forward_mode, two_step_mode


def main() -> None:
    parser = argparse.ArgumentParser(description="논문 데이터로 Chynoweth 파라미터 추정 테스트")
    parser.add_argument(
        "--ligand",
        choices=["EthaneDT", "PropaneDT", "PentaneDT"],
        default=None,
        help="특정 ligand만 테스트. 미지정 시 전체",
    )
    parser.add_argument(
        "--mode",
        choices=["forward", "two-step"],
        default="forward",
        help="추정 모드",
    )
    parser.add_argument(
        "--output",
        default="output_paper",
        help="출력 디렉터리",
    )

    args = parser.parse_args()

    W = 585e-9  # 585 nm → m
    export_ligand_csvs("data")

    ligands = [args.ligand] if args.ligand else ["EthaneDT", "PropaneDT", "PentaneDT"]

    for item in load_paper_data():
        if item["ligand"] not in ligands:
            continue
        ligand = item["ligand"]
        csv_path = Path("data") / f"paper_{ligand}.csv"
        out_dir = Path(args.output) / ligand
        print(f"\n{'='*50}")
        print(f"Ligand: {ligand} (V_BR={item['V_BR_V']} V, M={item['M']})")
        print(f"{'='*50}")

        if args.mode == "forward":
            forward_mode(csv_path, W, output_dir=out_dir, save_plots=True)
        else:
            two_step_mode(csv_path, W, output_dir=out_dir, save_plots=True)

    print(f"\n결과 저장: {args.output}/")


if __name__ == "__main__":
    main()
