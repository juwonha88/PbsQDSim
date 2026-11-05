#!/usr/bin/env python3
"""
Chynoweth 파라미터 추정 CLI.

Usage:
  python estimate_alpha_beta.py --input data/example_input.csv --W 1e-6 [options]
"""

import argparse
from pathlib import Path

from src.pipeline import forward_mode, two_step_mode


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Impact ionization Chynoweth 파라미터 (Aα,Bα,Aβ,Bβ) 추정"
    )
    parser.add_argument("--input", "-i", required=True, help="입력 CSV 경로 (V, Mn, Mp)")
    parser.add_argument("--W", type=float, required=True, help="활성층 두께 (m)")
    parser.add_argument(
        "--mode",
        choices=["forward", "two-step"],
        default="forward",
        help="forward (A,B 직접 최적화) / two-step (역추정→피팅). 기본: forward",
    )
    parser.add_argument(
        "--field-mode",
        choices=["uniform", "provided"],
        default="uniform",
        help="전계 계산: uniform (E=λ|V|/W) / provided (CSV의 E 사용)",
    )
    parser.add_argument(
        "--lambda",
        dest="lambda_scale",
        type=float,
        default=1.0,
        help="유효 전압 비율 (uniform 모드). 기본: 1.0",
    )
    parser.add_argument(
        "--epsilon",
        type=float,
        default=0.01,
        help="Mn,Mp>1+ε 필터. 기본: 0.01",
    )
    parser.add_argument(
        "--residual-threshold",
        type=float,
        default=1e-6,
        help="역추정 residual 임계값 (two-step). 기본: 1e-6",
    )
    parser.add_argument(
        "--output",
        "-o",
        default="output",
        help="출력 디렉터리. 기본: output",
    )
    parser.add_argument(
        "--align",
        choices=["interpolate", "overlap"],
        default="overlap",
        help="Mn/Mp 공통 grid: interpolate / overlap. 기본: overlap",
    )
    parser.add_argument(
        "--no-plot",
        action="store_true",
        help="시각화(그래프) 저장 생략",
    )

    args = parser.parse_args()

    save_plots = not args.no_plot
    if args.mode == "forward":
        forward_mode(
            args.input,
            args.W,
            field_mode=args.field_mode,
            lambda_scale=args.lambda_scale,
            align_method=args.align,
            epsilon=args.epsilon,
            output_dir=args.output,
            verbose=True,
            save_plots=save_plots,
        )
    else:
        two_step_mode(
            args.input,
            args.W,
            field_mode=args.field_mode,
            lambda_scale=args.lambda_scale,
            align_method=args.align,
            epsilon=args.epsilon,
            residual_threshold=args.residual_threshold,
            output_dir=args.output,
            verbose=True,
            save_plots=save_plots,
        )


if __name__ == "__main__":
    main()
