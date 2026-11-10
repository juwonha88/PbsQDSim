"""Plot actual run_scenarios.mjs outputs; no invented reference data."""
from pathlib import Path
import json
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
root=Path(__file__).resolve().parent
d=json.loads((root/'scenario_results.json').read_text(encoding='utf-8'))
fig,ax=plt.subplots(figsize=(7.2,4.6),layout='constrained')
for width,label in [(400e-9,'400 nm'),(800e-9,'800 nm')]:
 rows=[r for r in d['rows'] if r['widthM']==width]
 ax.plot([r['fieldVpm']/1e7 for r in rows],[r['M'] for r in rows],'o-',label=label)
ax.set(xlabel='Uniform active-layer field (10^7 V/m)',ylabel='Mean pair multiplication',title='Assumed effective law: NOT material validation')
ax.legend();ax.grid(alpha=.25)
fig.savefig(root/'scenario_plot.png',dpi=180)
print('Rendered scenario_plot.png from scenario_results.json')
