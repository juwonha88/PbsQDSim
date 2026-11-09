"""Standalone scientific figures from actual audit JSON; no synthetic curves."""
from pathlib import Path
import json
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
root=Path(__file__).resolve().parents[1]/'research'
gamma=json.loads((root/'gamma-validation.json').read_text(encoding='utf8'));raw=json.loads((root/'raw-epm-gamma-audit.json').read_text(encoding='utf8'))
fig,axes=plt.subplots(1,2,figsize=(11,4.4),layout='constrained')
for ident in ['gaas_n7','gaas_n9','gaas_n13']:
 rows=[r for r in gamma['rows'] if r['materialId']==ident];x=[r['referenceEnergyEv'] for r in rows]
 axes[0].plot(x,[r['tableEnergyEv'] for r in rows],'o-',label=ident)
 axes[1].plot(x,[r['tableVelocityMps']/1e5 for r in rows],'o-',label=ident)
x=[r['referenceEnergyEv'] for r in raw['rows']]
axes[0].plot(x,[r['rawEpmEnergyEv'] for r in raw['rows']],'s--',label='Raw local EPM')
axes[0].plot(x,x,'k:',label='Source analytic Gamma')
axes[1].plot(x,[r['rawEpmVelocityMps']/1e5 for r in raw['rows']],'s--',label='Raw local EPM')
axes[1].plot(x,[r['sourceReferenceVelocityMps']/1e5 for r in raw['rows']],'k:',label='Source analytic Gamma')
for ax in axes:ax.set_xlabel('Source Gamma energy sets [100] k [eV]');ax.grid(alpha=.25);ax.legend(fontsize=8)
axes[0].set_ylabel('Energy at the same k [eV]');axes[1].set_ylabel('Velocity [10^5 m/s]')
fig.suptitle('Low-energy Gamma validation: FAILED (no fitting or patching)',color='#9c2828')
fig.savefig(root/'gamma-validation.png',dpi=180);plt.close(fig)
source=json.loads((root/'s16-fig1-source.json').read_text(encoding='utf8'));ours=json.loads((root/'s16-bulk-comparison.json').read_text(encoding='utf8'))
fig,axes=plt.subplots(1,2,figsize=(11,4.5),layout='constrained')
for ax,species in zip(axes,['electron','hole']):
 refs=[r for r in source['points'] if r['species']==species];ax.plot([r['fieldVpm']/100 for r in refs],[r['velocityMps']/1e5 for r in refs],'rx-',lw=.7,label='Paper FBMC (vector extraction)')
 for i,r in enumerate(r for r in ours['rows'] if r['species']==species):
  v=r['velocity'];field=r['source']['fieldVpm']/100
  if v['mean'] is None:ax.annotate('censored',(field,0),fontsize=7,rotation=90);continue
  err=None if v['standardError'] is None else 3.182446305284263*v['standardError']/1e5
  ax.errorbar(field,v['mean']/1e5,yerr=err,fmt='o',color='#176c5e',capsize=3,label='Our bulk, n=4, approximate t interval' if i==0 else None)
 ax.set_xscale('log');ax.set_xlabel('Electric field [V/cm]');ax.set_ylabel('Drift velocity [10^5 m/s], linear axis');ax.set_title(species);ax.axhline(0,color='grey',lw=.7);ax.grid(alpha=.25);ax.legend(fontsize=7)
fig.suptitle('NOT a reproduction pass: model, mesh and equilibration prerequisites fail',color='#9c2828')
fig.savefig(root/'s16-bulk-comparison.png',dpi=180);plt.close(fig)
print('Rendered gamma-validation.png and s16-bulk-comparison.png')
packet=json.loads((root/'completion-first_II_4trials.json').read_text(encoding='utf8'));result=packet['result'];profile=result['profile'];fig,ax=plt.subplots(figsize=(7,4.2),layout='constrained')
x=[r['xNm'] for r in profile];y=[r['alphaPerCm']/1e5 for r in profile];lower=[(r['alphaMInverse']-r['lower95MInverse'])/1e7 for r in profile];upper=[(r['upper95MInverse']-r['alphaMInverse'])/1e7 for r in profile]
ax.vlines(x,[r['lower95MInverse']/1e7 for r in profile],[r['upper95MInverse']/1e7 for r in profile],color='#176c5e');ax.plot(x,y,'o-',color='#176c5e');ax.set_xlabel('First-II position [nm]');ax.set_ylabel('Spatial coefficient [10^5 /cm]');ax.set_ylim(bottom=0);ax.grid(alpha=.25)
ax.set_title('4 V candidate: 4 launches, 3 first-II, 1 escape\nWide Wilson intervals; NOT a reproduction pass',color='#9c2828',fontsize=10)
fig.savefig(root/'first-ionization-profile.png',dpi=180);plt.close(fig)
try:import fitz
except ImportError:
 import sys
 sys.path.insert(0,str(root.parents[1]/'fresh_sim/.pdf_runtime'));import fitz
source=fitz.open(root.parents[1]/'FBMC/research_questions/sources/S16_Pilotto_SISPAD_2020.pdf');source[3].get_pixmap(matrix=fitz.Matrix(2,2),clip=fitz.Rect(40,455,294,625)).save(str(root/'s16-fig10-original.png'))
print('Rendered first-ionization-profile.png and source Fig.10 crop')
