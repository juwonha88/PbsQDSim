"""Compare fixed Fig. 7 and Fig. 8 runs with black CarloS curves in the source PDF."""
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
folder = Path(__file__).resolve().parents[1] / "research" / "fig8-continuation"
read = lambda f: json.loads((folder / f).read_text(encoding="utf-8"))
with fitz.open(args.pdf) as doc:
    def raster(height):
        ref, = [img[0] for img in doc[7].get_images() if img[2:4] == (852, height)]
        return np.asarray(Image.open(io.BytesIO(doc.extract_image(ref)["image"])).convert("RGB"), dtype=int)
    fig7, fig8 = raster(1465)[:735], raster(1505)
panels = {"electron": fig8[:750], "hole": fig8[750:]}
def ink(panel, x, y_min, y_max):
    strip = panel[y_min:y_max, round(x)-1:round(x)+2]
    ys, _ = np.where((strip.max(axis=2)<100) & (np.ptp(strip, axis=2)<12))
    if not len(ys):
        raise ValueError("Missing black curve")
    return float(y_min+np.median(ys))
fig, axes = plt.subplots(3, 2, figsize=(10, 12), layout="constrained")
vel = []
for field, ps in [(200000,8),(400000,8),(600000,8),(400000,16)]:
    data = read(f"final-engine/velocity-{field}-{ps}.json")["summary"]
    y = ink(fig7, 124+705*np.log10(field/1e4)/4, 70, 540)
    vel.append(dict(fieldVpm=field, durationPs=ps, paperKmS=250*(555-y)/545, **data))
for ps, color, marker in [(8,"#087e82","o"),(16,"#aa4d34","s")]:
    rows = [r for r in vel if r["durationPs"]==ps and r["velocity"]["mean"] is not None]
    axes[0,0].errorbar([r["fieldVpm"] for r in rows],[r["velocity"]["mean"]/1000 for r in rows],
                       yerr=[r["velocity"]["standardError"]/1000 for r in rows],fmt=marker,
                       capsize=4,color=color,label=f"{ps} ps, mean ± SEM")
axes[0,0].set(xscale="log",xlim=(1e4,1e8),ylim=(0,300),xlabel="Electric field (V/m)",ylabel="Electron drift speed (km/s)")
axes[0,0].legend()
axes[0,1].imshow(fig7)
paths = []
for index, species in enumerate(["electron","hole"], 1):
    for field in [50000000,80000000]:
        reciprocal = 1e8/field
        y0, y1, xmin = (23,586,1) if species=="electron" else (32,595,0)
        y = ink(panels[species],124+(842-124)*(reciprocal-xmin)/5,45,300)
        paper = 10**(6-5*(y-y0)/(y1-y0))
        for ps in ([15] if species=="electron" else [15,30]):
            seeds = [42] if species=="electron" else ([42,43,44,45] if ps==15 else [42,43])
            if species=="hole" and ps==15 and field==50000000:
                # Earlier experiment; recorded separately to retain provenance.
                continue
            prefix = "final-engine/" if species=="electron" else ""
            data = [read(f"{prefix}{species}-{field}-{seed}-{ps}.json") for seed in seeds]
            reps = [r["replica"] for r in data]
            completed = sum(bool(r["complete"]) for r in reps)
            n = sum(r.get("count",0) for r in reps)
            estimates = {}
            for name in ["chord","arc","drift"]:
                distance = sum(r.get(name,0) for r in reps)
                estimates[name] = n/distance/100 if completed==len(reps) and n and distance>0 else None
            paths.append(dict(species=species,fieldVpm=field,durationPs=ps,seeds=seeds,completed=completed,
                              events=sum(r.get("events",0) for r in reps),intervals=n,paperPerCm=paper,perCm=estimates))
    ax=axes[index,0]
    for ps, color, marker in [(15,"#087e82","o"),(30,"#aa4d34","s")]:
        rows=[r for r in paths if r["species"]==species and r["durationPs"]==ps and r["perCm"]["chord"] is not None]
        if rows:
            ax.scatter([1e8/r["fieldVpm"] for r in rows],[r["perCm"]["chord"] for r in rows],c=color,marker=marker,label=f"{ps} ps")
    if ax.collections:
        ax.legend()
    else:
        ax.text(.5,.5,"No estimable coefficient",ha="center",va="center",transform=ax.transAxes)
    ax.set(yscale="log",ylim=(10,1e6),xlim=(xmin,xmin+5),xlabel="Inverse field (10⁻⁶ cm/V)",ylabel=f"{species.title()} coefficient (cm⁻¹)")
    axes[index,1].imshow(panels[species])
for ax,orig,label in zip(axes[:,0],axes[:,1],["7(a)","8(a)","8(b)"]):
    ax.set_title("Independent app")
    ax.grid(alpha=.2)
    orig.set_title(f"Dolgos et al. (2011) · Fig. {label}")
    orig.set_axis_off()
fig.savefig(folder / "comparison.png", dpi=150)
# Later attempts repeat the same seed; they are never independent extra trials.
last_attempts = []
for seed in [42,43,44,45]:
    retried = seed in (43,44)
    name = f"spad-long-{seed}" + ("-900000" if retried else "") + ".json"
    trial = read(name)
    last_attempts.append(dict(seed=seed, file=name, **trial["profile"]))
hits = sum(r["hits"] for r in last_attempts)
misses = sum(r["misses"] for r in last_attempts)
censored = sum(r["censored"] for r in last_attempts)
times = [r["meanTimePs"] for r in last_attempts if r["hits"]]
summary = dict(trials=len(last_attempts),hits=hits,misses=misses,censored=censored,
               pb=None if censored else hits/len(last_attempts),
               meanTimePs=float(np.mean(times)) if times and not censored else None,
               jitterPs=float(np.std(times)) if len(times)>1 and not censored else None,
               seedResults=last_attempts)
(folder / "comparison.json").write_text(json.dumps(dict(velocity=vel,paths=paths,spad=summary),indent=2)+"\n")
