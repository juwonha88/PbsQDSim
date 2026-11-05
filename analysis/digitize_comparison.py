"""Digitize two newly supplied sources separately; never combine specimen IDs.

FPA-S: low-resolution blue curves, ordered by EQE at a fixed wavelength.
OLA: p53 lower-left, no UV, specimen 5-1 grey(-10V)/red(-20V).
All extracted values are approximate EQE percentage points, not raw data.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
fpa = np.asarray(Image.open(ROOT / "FPA-S.png").convert("RGB")).astype(int)
ola = np.asarray(Image.open(ROOT / "tmp/client_slides/ola_page53.png").convert("RGB")).astype(int)
fpa_rows, ola_rows = [], []
for wavelength in range(850, 1751, 10):
    # FPA: 800nm at x48.5, 1800nm at 240.0; 0% at y130, 600% at y18.
    x = round(48.5 + (wavelength - 800) * 191.5 / 1000)
    region = fpa[3:130, max(49, x - 1):min(241, x + 2)]
    r, g, b = region[:, :, 0], region[:, :, 1], region[:, :, 2]
    mask = (b - r > 20) & (b - g > 10)
    if x >= 185:
        mask[:38, :] = False  # legend above the actual near-band-edge curves
    ys = sorted(set(np.where(mask)[0].tolist()))
    groups = []
    for y in ys:
        if not groups or y - groups[-1][-1] > 2:
            groups.append([y])
        else:
            groups[-1].append(y)
    values = [round((130 - (np.mean(group) + 3)) * 600 / 112, 3) for group in groups]
    # Omit merged/ambiguous curves rather than assigning invented values.
    if len(values) == 3:
        high, mid, low = values
    else:
        high = mid = low = None
    fpa_rows.append({"wavelength_nm": wavelength, "eqe_low": low, "eqe_mid": mid, "eqe_high": high})

    # OLA: 800nm at x93, 1800nm at x364; 0% at y552, 160% at y318.
    x = round(93 + (wavelength - 800) * 271 / 1000)
    region = ola[395:552, x - 2:x + 3]
    r, g, b = region[:, :, 0], region[:, :, 1], region[:, :, 2]
    masks = {
        "eqe_low": (np.abs(r - g) < 5) & (np.abs(g - b) < 5) & (r > 130) & (r < 225),
        "eqe_high": (r > 185) & (g < 100) & (b < 100),
    }
    item = {"wavelength_nm": wavelength}
    for name, mask in masks.items():
        ys = np.where(mask)[0]
        item[name] = None if len(ys) < 2 else round((552 - (np.median(ys) + 395)) * 160 / 234, 3)
    ola_rows.append(item)

result = {
    "fpa": {"source": "FPA-S.png", "specimen": "ID not given; client identifies as FPA-S", "uncertainty_pp": round(2 * 600 / 112, 2), "rows": fpa_rows},
    "ola": {"source": "PbS QD data(1 year).pdf, page 53 lower-left", "specimen": "5-1, no UV panel; client identifies as OLA", "uncertainty_pp": round(3 * 160 / 234, 2), "rows": ola_rows},
    "comparison_note": "Separate source graphs. Thickness, composition order, optical power, sample matching and UV equivalence are not established. Not a controlled causal comparison. FPA has low-resolution uncertainty; no experimental confidence interval.",
}
(ROOT / "frontend/src/data/comparison-spectra.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
for name, data in [("FPA", fpa_rows), ("OLA", ola_rows)]:
    print(name)
    for row in data:
        if row["wavelength_nm"] in [900, 1100, 1550, 1600]:
            print(row)
