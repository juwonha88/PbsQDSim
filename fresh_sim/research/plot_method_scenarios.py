from pathlib import Path
import json
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
BASE=Path(__file__).resolve().parent/'method_figures'
r=json.loads((BASE/'method_scenarios.json').read_text(encoding='utf-8'))
plt.rcParams.update({'font.size':10,'svg.fonttype':'none','axes.spines.top':False,'axes.spines.right':False})
fig,axes=plt.subplots(2,2,figsize=(11,8),layout='constrained')
a=r['coefficients'];ax=axes[0,0]
ax.semilogy([d['field']/1e8 for d in a],[d['alphaEnabled'] for d in a],color='#147d83',label='electron enabled')
ax.semilogy([d['field']/1e8 for d in a],[d['betaEnabled'] for d in a],color='#bd6b38',label='hole enabled')
ax.set(xlabel='Field [MV/cm]',ylabel='Enabled coefficient [m⁻¹]',title='Independent carrier field exponents');ax.legend(fontsize=8);ax.grid(alpha=.15)
a=r['widthRows'];ax=axes[0,1]
ax.plot([d['width']*1e9 for d in a],[d['Mnonlocal'] for d in a],color='#147d83',label='Nonlocal recurrence')
ax.errorbar([d['width']*1e9 for d in a],[d['Mmc'] for d in a],yerr=[d['Mse'] for d in a],fmt='o',color='#bd6b38',label='RPL mean ± SEM',markersize=4)
ax.plot([d['width']*1e9 for d in a],[d['Mlocal'] for d in a],'--',color='#59616e',label='Bulk-equivalent local')
ax.set(xlabel='Multiplication width [nm]',ylabel='Electron-initiated M',title='Dead space and width dependence');ax.legend(fontsize=8);ax.grid(alpha=.15)
ax=axes[1,0]
for name,color in [('electron','#147d83'),('hole','#bd6b38')]:
 p=r['path'][name]['samples'];ax.plot([d['distance']*1e9 for d in p],[d['pdf'] for d in p],color=color,label=name)
ax.set(xlabel='First-event travel distance [nm]',ylabel='First-event PDF [m⁻¹]',title='Finite-device path PDF; exit survival retained');ax.legend(fontsize=8);ax.grid(alpha=.15)
ax=axes[1,1]
ax.errorbar([d['Mmc'] for d in a],[d['Fmc'] for d in a],yerr=[d['Fse'] for d in a],fmt='o-',color='#147d83',label='RPL F (approx. SE)',markersize=4)
ax.plot([d['Mlocal'] for d in a],[d['Flocal'] for d in a],'--',color='#59616e',label='Bulk-equivalent local F')
ax.set(xlabel='Mean multiplication',ylabel='Excess noise F',title='Noise from event statistics');ax.legend(fontsize=8);ax.grid(alpha=.15)
fig.suptitle('Logic-reference methods: GaN coefficient scenario (not a PbS prediction)',fontsize=13)
fig.savefig(BASE/'nonlocal_methods.png',dpi=180);fig.savefig(BASE/'nonlocal_methods.svg');plt.close(fig)
fig,axes=plt.subplots(1,3,figsize=(13,4),layout='constrained')
profile=r['coupled']['device']['profile'];ax=axes[0]
ax.plot([p['x']*1e6 for p in profile],[p['field']/1e6 for p in profile],'o-',color='#147d83');ax.set(xlabel='Position [µm]',ylabel='Physical E [MV/m]',title='Prescribed-charge Poisson')
ax=axes[1]
for name,color in [('electron','#147d83'),('hole','#bd6b38')]:
 p=r['energy'][name]['histogram'];ax.plot([v['energyEv'] for v in p],[v['pdfPerEv'] for v in p],color=color,label=name+' injection')
ax.set(xlabel='Energy [eV]',ylabel='Carrier-time density [eV⁻¹]',title='Finite-device energy occupancy',xlim=(0,1.5));ax.legend(fontsize=8)
ax=axes[2];p=r['response']['impulse']['samples'];ax.plot([v['time']*1e12 for v in p],[v['currentA']/1.602176634e-19 for v in p],color='#147d83');ax.set(xlabel='Time [ps]',ylabel='Mean induced I/q [s⁻¹]',title='RPL planar Ramo impulse')
for ax in axes:ax.grid(alpha=.15)
fig.suptitle('Explicit assumption scenarios: field, energy and time response',fontsize=12)
fig.savefig(BASE/'transport_methods.png',dpi=180);fig.savefig(BASE/'transport_methods.svg')
print(BASE)
