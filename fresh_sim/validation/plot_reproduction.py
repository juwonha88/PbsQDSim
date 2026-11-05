from pathlib import Path
import json
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

HERE=Path(__file__).resolve().parent
result=json.loads((HERE/'results/fig6b_fit.json').read_text(encoding='utf-8'))
hopping=json.loads((HERE/'hopping_reproduction.json').read_text(encoding='utf-8'))
rows=[r for r in result['rows'] if r['usable_inverse']=='True']
v=np.array([float(r['voltage_V']) for r in rows])
plt.rcParams.update({'font.size':10,'svg.fonttype':'none','axes.spines.top':False,'axes.spines.right':False})
fig,axes=plt.subplots(1,2,figsize=(11,4.2),layout='constrained')
for ax,key,color,label in zip(axes,['Mn','Mp'],['#147d83','#b65e29'],['Electron-initiated multiplication','Hole-initiated multiplication']):
    observed=np.array([float(r[key]) for r in rows]);pred=np.array([r['pred_'+key] for r in rows])
    ax.axvspan(19.85,22,color='#e6eceb',label='Calibration (20–22 V)')
    ax.errorbar(v,observed,yerr=.19607843137254902,fmt='o',markersize=4,capsize=3,color=color,label='Published curve (digitized ±2 y-px)')
    ax.plot(v,pred,'--',color='#303b4a',linewidth=1.7,label='Conditional local model')
    ax.axvline(22.5,color='#98a6aa',linestyle=':',linewidth=1)
    ax.set(xlabel='Reverse-bias magnitude [V]',ylabel=key,title=label,xlim=(19.8,25.1))
    ax.grid(alpha=.15)
    error=result['holdout'][key]['MAPE_percent']
    ax.text(.04,.94,f'Holdout 23–24.9 V\nMAPE = {error:.2f}%',transform=ax.transAxes,va='top',bbox={'facecolor':'white','edgecolor':'none','alpha':.9})
    ax.legend(fontsize=8,loc='lower right')
fig.suptitle('Supplementary Fig.6b — conditional calibration and withheld-voltage evaluation',fontsize=12)
fig.savefig(HERE/'results/fig6b_comparison.png',dpi=180)
fig.savefig(HERE/'results/fig6b_comparison.svg')
plt.close(fig)

labels=[r['ligand'] for r in hopping['rows']]
formula=[r['M_from_formula'] for r in hopping['rows']]
published=[r['M_published'] for r in hopping['rows']]
fig,ax=plt.subplots(figsize=(7,4),layout='constrained')
x=np.arange(3)
ax.bar(x-.18,formula,.36,color='#678e99',label='Printed formula + Table 3 values')
ax.bar(x+.18,published,.36,color='#cc8c52',label='Table 3 / source-data values')
ax.set(xticks=x,xticklabels=labels,ylabel='M',title='Supplementary Note 6 — arithmetic consistency check')
ax.legend(fontsize=8);ax.grid(axis='y',alpha=.15)
fig.savefig(HERE/'results/table3_M_comparison.png',dpi=180)
fig.savefig(HERE/'results/table3_M_comparison.svg')
print('Comparison PNG/SVG plots saved')
