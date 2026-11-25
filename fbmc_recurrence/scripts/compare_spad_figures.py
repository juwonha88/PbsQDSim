"""Compare saved RPL runs with the figures embedded in the user's Dolgos PDF."""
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
cases = [r for r in json.loads((research/"spad-runs.json").read_text()) if r["input"]["model"] == "spad_rpl"]
with fitz.open(args.pdf) as doc:
    figures = {entry[3]: Image.open(io.BytesIO(doc.extract_image(entry[0])["image"])).convert("RGB")
               for entry in doc[8].get_images()}
fig9, fig10 = figures[1507], figures[677]
# Axis anchors from Fig. 9(a) original-resolution frame and major x-ticks.
pixel = np.asarray(fig9, dtype=int)
y = round((584 + 14) / 2)
colors = ["#bc3737", "#288044", "#315cc0"]
anchors = []
for i, run in enumerate(cases):
    band = pixel[y-1:y+2, 106:843]
    chosen = (band[:,:,i] - np.max(np.delete(band,i,axis=2),axis=2) > 90)
    _, xs = np.where(chosen)
    if not len(xs):
        raise ValueError("Source curve not located")
    original = (np.median(xs)+106-105.5)*50/(736.5-105.5)
    rows = run["profile"]
    pairs = [(a,b) for a,b in zip(rows,rows[1:]) if a["pb"] <= .5 < b["pb"]]
    if len(pairs) != 1:
        raise ValueError("No unique simulated half-probability bracket")
    a,b = pairs[0]
    simulated = a["biasV"]+(.5-a["pb"])*(b["biasV"]-a["biasV"])/(b["pb"]-a["pb"])
    anchors.append({"widthNm":round(run["input"]["widthM"]*1e9),"paperApproxV":round(original,2),
                    "simulationInterpolatedV":round(simulated,2),"simBracketV":[a["biasV"],b["biasV"]]})
(research/"spad-half-probability.json").write_text(json.dumps(anchors,indent=2)+"\n")

fig, axes = plt.subplots(3,2,figsize=(10,10),layout="constrained")
axes[0,0].set_title("Calculated · GaAs hard-threshold RPL")
axes[0,1].set_title("Dolgos et al. · published GaAs FBMC")
images = [fig9.crop((0,0,854,743)),fig9.crop((0,765,854,1507)),fig10]
for ax, im in zip(axes[:,1], images):
    ax.imshow(im); ax.axis("off")
for run,color in zip(cases, colors):
    rows=run["profile"]
    name=f'{round(run["input"]["widthM"]*1e9)} nm'
    v=[r["biasV"] for r in rows]
    pb=[r["pb"] for r in rows]
    for ax, xx in zip(axes[:2,0],[v,[r["excessBiasV"] for r in rows]]):
        ax.plot(xx,pb,"o-",color=color,label=name,markersize=3)
        ax.fill_between(xx,[r["lower95"] for r in rows],[r["upper95"] for r in rows],color=color,alpha=.2)
    for key,style in [("meanTimePs","o-"),("jitterPs","s--")]:
        t=[np.nan if r[key] is None else r[key] for r in rows]
        axes[2,0].semilogy(v,t,style,color=color,markersize=3,label=name+" "+("mean" if key=="meanTimePs" else "jitter"))
for i,(xlabel,ylabel) in enumerate([("Reverse bias (V)","Breakdown probability"),("Excess bias (V)","Breakdown probability"),("Reverse bias (V)","Conditional time (ps)")]):
    ax=axes[i,0];ax.set(xlabel=xlabel,ylabel=ylabel);ax.grid(alpha=.2);ax.legend(fontsize=7,ncol=2)
    if i<2: ax.set_ylim(-.025,1.03)
axes[1,0].set_xlim(-.1,3)
fig.savefig(research/"spad-comparison.png",dpi=145)
print(anchors)
