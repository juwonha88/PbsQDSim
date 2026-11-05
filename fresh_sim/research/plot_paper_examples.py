"""Plot only results produced by the audited public paper inputs."""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
root=Path(__file__).parent/'paper_example_results'
results=json.loads((root/'results.json').read_text(encoding='utf-8'))['results']
fig,axes=plt.subplots(1,2,figsize=(11,4.3),layout='constrained')
rows=results['coefficients']['coefficients']
for key,label in [('alpha','electron'),('beta','hole')]:
    axes[0].semilogy([1e9/r['field'] for r in rows],[r[key]/100 for r in rows],label=label)
axes[0].set(xlabel='Inverse field (1e-7 cm/V)',ylabel='Bulk coefficient (1/cm)',title='GaN Part I: Eq.13, Table II Gamma-A')
path=results['path']
# Only numeric result rows are used; no fitted/constructed experimental points.
rows=path['path']
axes[1].set(title='GaN Part II: 4 MV/cm, threshold 3.5 eV')
for key,label in [('pdfElectron','electron'),('pdfHole','hole')]:
    axes[1].plot([r['distance']*1e9 for r in rows],[r[key]/1e9 for r in rows],label=label)
axes[1].set(xlabel='Ionization path length (nm)',ylabel='Hard-threshold PDF (1/nm)')
axes[1].legend();axes[1].grid(alpha=.25)
axes[0].legend();axes[0].grid(alpha=.25)
fig.savefig(root/'paper_coefficients_and_path.png',dpi=180)
