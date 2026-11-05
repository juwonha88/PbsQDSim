import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
here=Path(__file__).resolve().parent;r=json.loads((here/'comparison.json').read_text(encoding='utf8'))
fig,ax=plt.subplots(figsize=(5,4.7),layout='constrained')
for c in sorted(r['curves'],key=lambda c:c['k']):
 data=c['calculated'];line,=ax.semilogx([d['M'] for d in data],[d['F'] for d in data],lw=.8,label=f"k={c['k']:g}")
 ax.plot([d['M'] for d in c['rows']],[d['F'] for d in c['rows']],'.',color=line.get_color(),markersize=2)
ax.set(xlim=(1,10),ylim=(1,5),xlabel='Electron multiplication M',ylabel='Excess noise F',title='Review Fig.5(a): local-model curves only')
ax.set_xticks([1,2,3,4,5,6,7,8,9,10],labels=[str(n) for n in range(1,11)]);ax.legend(fontsize=7,ncol=2);ax.grid(alpha=.2)
fig.savefig(here/'fig5a-simulation.png',dpi=170)
