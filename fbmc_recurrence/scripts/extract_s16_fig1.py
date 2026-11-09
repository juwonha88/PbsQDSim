"""Extract source vector cross centres, not invented measurement values.
Research only: PyMuPDF. Does not participate in app calculation.
"""
from pathlib import Path
import sys,json,hashlib,math
root=Path(__file__).resolve().parents[2]
try:import fitz
except ImportError:
 sys.path.insert(0,str(root/'fresh_sim/.pdf_runtime'));import fitz
src=root/'FBMC/research_questions/sources/S16_Pilotto_SISPAD_2020.pdf'
page=fitz.open(src)[1];drawings=page.get_drawings();base=244.3418
def crosses(x0,x1):
 points=[]
 for d in drawings:
  c=d.get('color');r=d['rect']
  if not c or c[0]<.9 or c[1]>.1 or c[2]>.1 or not(x0<r.x0<x1 and 160<r.y0<244 and .5<r.width<2.5 and .5<r.height<2.5):continue
  p=((r.x0+r.x1)/2,(r.y0+r.y1)/2)
  if not any(math.dist(p,q)<.02 for q in points):points.append(p)
 return sorted(points)
panels=[('electron',60.92417,112.46774,244.3418,187.25128,6,60,164),('hole',175.53309631347656,227.0222625732422,244.3418,210.29762,5,175,278)]
rows=[];calibrations=[]
for species,x2,x4,y0,y1,logv,xmin,xmax in panels:
 # Major tick coordinates read from vector paths. Half a marker width is a
 # conservative reading bound, fixed before executing the simulation.
 calibration={'species':species,'xAt100VPerCm':x2,'xAt10000VPerCm':x4,'yAtBaseVelocity':y0,'baseLog10CmPerS':logv,'yAtNextDecade':y1,'readingBoundPdfPoints':1.2};calibrations.append(calibration)
 for x,y in crosses(xmin,xmax):
  field=10**(2+2*(x-x2)/(x4-x2));v=10**(logv+(y0-y)/(y0-y1));rows.append({'species':species,'xPdf':x,'yPdf':y,'fieldVpm':field*100,'velocityMps':v/100,'log10FieldBound':2*1.2/(x4-x2),'log10VelocityBound':1.2/(y0-y1)})
out={'source':'S16 Pilotto SISPAD 2020 PDF p.2 Fig.1, red FBMC cross centres; not experimental raw data','sourceSHA256':hashlib.sha256(src.read_bytes()).hexdigest(),'calibrations':calibrations,'points':rows,'comparisonEligibility':'model and convergence prerequisites still fail; matching points alone cannot pass C8'}
dest=root/'fbmc_recurrence/research/s16-fig1-source.json';dest.write_text(json.dumps(out,indent=2)+'\n',encoding='utf8')
page.get_pixmap(matrix=fitz.Matrix(2,2),clip=fitz.Rect(40,155,294,280)).save(str(root/'fbmc_recurrence/research/s16-fig1-original.png'))
print('source centres:',len(rows),{s:sum(p['species']==s for p in rows) for s in ['electron','hole']})
