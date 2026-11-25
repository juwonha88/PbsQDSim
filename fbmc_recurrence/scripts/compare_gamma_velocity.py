"""Compare the three calculated drift speeds with Dolgos 2011 Fig. 7(a)."""
import argparse
import io
import json
from pathlib import Path

import fitz
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("pdf", type=Path)
args = parser.parse_args()
research = Path(__file__).resolve().parents[1] / "research"
profile = json.loads((research / "bulk_s14_gamma_velocity.json").read_text())["profile"]
with fitz.open(args.pdf) as doc:
    image_ref, = [entry[0] for entry in doc[7].get_images() if entry[2:4] == (852, 1465)]
    rgb = Image.open(io.BytesIO(doc.extract_image(image_ref)["image"])).convert("RGB")
panel = np.asarray(rgb.crop((0, 0, 852, 736)), dtype=int)
fig, (ax, original) = plt.subplots(1, 2, figsize=(10.4, 4.9), layout="constrained")
ax.errorbar([r["fieldVpm"] for r in profile],
            [r["driftSpeedMps"]/1000 for r in profile],
            yerr=[r["driftStandardErrorMps"]/1000 for r in profile], fmt="o-", capsize=4,
            color="#156b73", label="2 ps ± 1 SEM (8 paths)")
rows = []
for r in profile:
    x = round(124 + (829-124) * np.log10(r["fieldVpm"]/1e4) / 4)
    strip = panel[70:540, x-1:x+2]
    y, _ = np.where((strip.max(axis=2) < 100) & (np.ptp(strip, axis=2) < 12))
    if not len(y):
        raise ValueError("Black CarloS trace not found")
    # Median black stroke position, including visible error bars. The full ink
    # span describes digitization ambiguity and is not a statistical interval.
    def speed(px):
        return float(250e3 * (555-(70+px))/(555-10))
    rows.append(dict(fieldVpm=r["fieldVpm"], paperReadMps=speed(np.median(y)),
                     paperInkExtentMps=[speed(y.max()), speed(y.min())],
                     calculatedMps=r["driftSpeedMps"], semMps=r["driftStandardErrorMps"]))
refined = []
for r in profile:
    field = int(r["fieldVpm"])
    base = research / f"bulk_s14_gamma_velocity_8ps_{field}.json"
    if not base.exists():
        continue
    summary = json.loads(base.read_text())["summary"]
    blocks = research / f"bulk_s14_gamma_velocity_8ps_blocks_{field}.json"
    if summary["velocity"]["mean"] is None and blocks.exists():
        summary = json.loads(blocks.read_text())["summary"]
    if summary["velocity"]["mean"] is not None:
        refined.append((field, summary["velocity"]["mean"]/1000, summary["velocity"]["standardError"]/1000))
if refined:
    x, y, err = zip(*refined)
    ax.errorbar(x, y, yerr=err, fmt="s--", capsize=4, color="#864c46", label="8 ps ± 1 SEM (16 paths)")
ax.set(xscale="log", xlim=(1e4, 1e8), ylim=(0, 265), xlabel="Electric field (V/m)",
       ylabel="Electron drift speed (km/s)", title="Independent app · analytic Γ + local EPM")
ax.grid(alpha=.2)
ax.legend(loc="lower right")
original.imshow(panel)
original.set_axis_off()
original.set_title("Dolgos et al. (2011) · Fig. 7(a)")
fig.savefig(research / "gamma-fig7-comparison.png", dpi=150)
# The reference graph defines a logarithmic coefficient axis and linear reciprocal field.
with fitz.open(args.pdf) as doc:
    ref, = [entry[0] for entry in doc[7].get_images() if entry[2:4] == (852, 1505)]
    image = Image.open(io.BytesIO(doc.extract_image(ref)["image"])).convert("RGB")
panel8 = np.asarray(image.crop((0, 750, 852, 1505)), dtype=int)
record = json.loads((research / "bulk_s14_paths_hole_15ps_80000000.json").read_text())
point = record["profile"][0]
x_micro = point["inverseFieldCmPerV"] * 1e6
px = round(124 + (842-124)*x_micro/5)
strip = panel8[48:205, px-1:px+2]
ys, _ = np.where((strip.max(axis=2)<100) & (np.ptp(strip, axis=2)<12))
if not len(ys):
    raise ValueError("Fig. 8(b) black curve not found")
ref_value = float(10**(6-5*(48+np.median(ys)-32)/(595-32)))
fig8, (sim, orig8) = plt.subplots(1, 2, figsize=(10.4, 4.9), layout="constrained")
sim.scatter([x_micro], [point["coefficientPerCm"]], c="#156b73", label="1 path, 2 intervals")
sim.set(yscale="log", ylim=(10,1e6), xlim=(0,5), xlabel="Inverse field (10⁻⁶ cm/V)",
        ylabel="Hole ionization coefficient (cm⁻¹)", title="Independent app · axial separation")
sim.legend()
sim.grid(alpha=.2)
orig8.imshow(panel8)
orig8.set_axis_off()
orig8.set_title("Dolgos et al. (2011) · Fig. 8(b)")
fig8.savefig(research / "gamma-fig8b-comparison.png", dpi=150)
(research / "gamma-fig8b-comparison.json").write_text(json.dumps(
    dict(fieldVpm=point["fieldVpm"], paperReadPerCm=ref_value, measuredPerCm=point["coefficientPerCm"],
         intervals=point["intervals"]), indent=2)+"\n")
(research / "gamma-fig7-comparison.json").write_text(json.dumps(rows, indent=2)+"\n")
