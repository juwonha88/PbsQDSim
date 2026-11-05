#!/usr/bin/env python3
"""
Chynoweth 파라미터 추정 - 웹 UI.

실행: streamlit run app_ui.py
"""

import streamlit as st
from pathlib import Path

st.set_page_config(page_title="Chynoweth 추정", layout="wide")
st.title("Impact Ionization Chynoweth 파라미터 추정")

tab1, tab2, tab3 = st.tabs(["논문 데이터 테스트", "CSV 파일로 실행", "Synthetic 검증"])

with tab1:
    st.header("논문 표 데이터 테스트")
    st.caption("EthaneDT, PropaneDT, PentaneDT - (V_BR, M) 1점을 곡선으로 확장해 테스트")
    ligand = st.selectbox("Ligand", ["EthaneDT", "PropaneDT", "PentaneDT"])
    mode = st.radio("모드", ["forward", "two-step"], horizontal=True)
    if st.button("논문 데이터로 실행"):
        from src.paper_data_utils import export_ligand_csvs, load_paper_data
        from src.pipeline import forward_mode, two_step_mode
        W = 585e-9
        export_ligand_csvs("data")
        item = next(i for i in load_paper_data() if i["ligand"] == ligand)
        csv_path = Path("data") / f"paper_{ligand}.csv"
        out_dir = Path("output_ui") / ligand
        with st.spinner("실행 중..."):
            if mode == "forward":
                r = forward_mode(csv_path, W, output_dir=out_dir, save_plots=True)
            else:
                r = two_step_mode(csv_path, W, output_dir=out_dir, save_plots=True)
        st.success("완료")
        st.write(f"**A_alpha**={r.A_alpha:.2e}, **B_alpha**={r.B_alpha:.2e}")
        st.write(f"**A_beta**={r.A_beta:.2e}, **B_beta**={r.B_beta:.2e}")
        if (out_dir / "alpha_beta_vs_E.png").exists():
            st.image(str(out_dir / "alpha_beta_vs_E.png"))

with tab2:
    st.header("CSV 파일로 실행")
    st.caption("V, Mn, Mp 컬럼이 있는 CSV 업로드 또는 경로 입력")
    csv_file = st.file_uploader("CSV 파일", type=["csv"])
    csv_path = st.text_input("또는 파일 경로", "data/example_input.csv")
    W_nm = st.number_input("활성층 두께 (nm)", value=1000.0, min_value=1.0)
    W = W_nm * 1e-9
    mode2 = st.radio("모드 ", ["forward", "two-step"], horizontal=True, key="m2")
    if st.button("실행"):
        from src.pipeline import forward_mode, two_step_mode
        path = csv_path
        if csv_file:
            with open("data/uploaded.csv", "wb") as f:
                f.write(csv_file.getvalue())
            path = "data/uploaded.csv"
        try:
            with st.spinner("실행 중..."):
                if mode2 == "forward":
                    r = forward_mode(path, W, output_dir="output_ui/custom", save_plots=True)
                else:
                    r = two_step_mode(path, W, output_dir="output_ui/custom", save_plots=True)
            st.success("완료")
            st.write(f"A_alpha={r.A_alpha:.2e}, B_alpha={r.B_alpha:.2e}")
        except Exception as e:
            st.error(str(e))

with tab3:
    st.header("Synthetic 검증")
    st.caption("참 파라미터로 Mn,Mp 생성 후 피팅 복원 검증")
    if st.button("Synthetic 검증 실행"):
        from synthetic_validation import run_validation, print_report
        r1, r2 = run_validation()
        st.write("### Forward")
        st.write(f"Error A_alpha: {r1.err_A_alpha:.2e}, A_beta: {r1.err_A_beta:.2e}")
        st.write("### Two-step")
        st.write(f"Error A_alpha: {r2.err_A_alpha:.2e}, A_beta: {r2.err_A_beta:.2e}")
