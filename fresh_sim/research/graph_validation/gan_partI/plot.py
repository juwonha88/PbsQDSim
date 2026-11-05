import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
HERE=Path(__file__).resolve().parent
result=json.loads((HERE/'comparison.json').read_text(encoding='utf8'))
for f in result['figures']:
 fig,ax=plt.subplots(figsize=(5.7,4.6),layout='constrained')
 for c in f['curves']:
  data=c['calculated']['coefficients'];key='alpha' if c['carrier']=='electron' else 'beta'
  line,=ax.semilogy([1e9/r['field'] for r in data],[r[key]/100 for r in data],label=c['name'])
  rows=c['rows'][::max(1,len(c['rows'])//18)]
  ax.semilogy([r['inverseField'] for r in rows],[r['coefficientCm'] for r in rows],'.',color=line.get_color(),alpha=.55,markersize=3)
 ax.set(xlim=(2.5,5.5),ylim=(100,1e5),xlabel='Inverse field (1e-7 cm/V)',ylabel='Ionization coefficient (1/cm)',title=f"GaN Part I {f['id']}: simulator lines / source dots")
 ax.legend(fontsize=8);ax.grid(alpha=.2);fig.savefig(HERE/(f['id']+'-simulation.png'),dpi=170);plt.close(fig)
