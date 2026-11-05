"""Reproducible pixel digitization of client-supplied 자료.png, top FPA-S panel.

Not raw measurements. Calibration uses visible 800/1800 nm and 0/160% ticks.
Only specimen 3's -10/-15/-20 V curves are traced; specimen 4 is not combined.
"""
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
pixels = np.asarray(Image.open(ROOT / "자료.png").convert("RGB"))
rows = []
for wavelength in range(820, 1791, 10):
    x = round(574 + (wavelength - 800) * (831 - 574) / 1000)
    region = pixels[258:463, x - 2:x + 3].astype(float)
    r, g, b = region[:, :, 0], region[:, :, 1], region[:, :, 2]
    # Saturated trace colors; legend is excluded by wavelength-dependent y bound.
    masks = {
        "eqe_low": (r > 190) & (g < 95) & (b < 95),
        "eqe_mid": (r > 210) & (g > 110) & (g < 205) & (b < 110),
        "eqe_high": (r > 185) & (g > 185) & (b < 115),
    }
    item = {"wavelength_nm": wavelength}
    for name, mask in masks.items():
        # Legends occupy upper right of the graph. Curves here stay below 100%.
        for column, pixel_x in enumerate(range(x - 2, x + 3)):
            if pixel_x >= 780:
                mask[:318 - 258, column] = False
        ys = np.where(mask)[0]
        value = None if len(ys) < 2 else max(0, (462 - (float(np.median(ys)) + 258)) * 160 / (462 - 247))
        item[name] = None if value is None else round(value, 3)
    rows.append(item)

metadata = {
    "source": "자료.png",
    "source_file": "자료.png",
    "panel": "FPA-S upper panel; specimen 3 only",
    "kind": "digitized-image",
    "low_voltage": -10, "mid_voltage": -15, "high_voltage": -20,
    "calibration": {"x800": 574, "x1800": 831, "y0": 462, "y160": 247},
    "pixel_uncertainty_eqe_percentage_points": round(3 * 160 / 215, 3),
    "notes": "Image digitization; uncertainty is a pixel estimate, not measurement error. Upper-right legend is excluded; missing values are not interpolated. Ratios near zero are masked. This specimen is not assumed identical to the separately reported 40x sample.",
}
out = ROOT / "frontend/src/data/digitized-spectra.json"
out.write_text(json.dumps({"metadata": metadata, "rows": rows}, ensure_ascii=False, indent=2), encoding="utf-8")
with (ROOT / "analysis/digitized_specimen3.csv").open("w", newline="", encoding="utf-8-sig") as handle:
    writer = csv.DictWriter(handle, fieldnames=["wavelength_nm", "eqe_low", "eqe_mid", "eqe_high"])
    writer.writeheader()
    writer.writerows(rows)
print(f"Traced {len(rows)} wavelength bins. Output: {out.name}")
for item in rows:
    if item["wavelength_nm"] in [900, 1100, 1550, 1600]:
        print(item)
