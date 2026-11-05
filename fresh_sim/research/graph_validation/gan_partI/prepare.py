"""Independent extraction of published PDF vector curves, not simulator values."""
import json,hashlib
from pathlib import Path
import pymupdf
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[2]
manifest=json.loads((ROOT/'research/paper_example_manifest.json').read_text(encoding='utf8'))
source=ROOT.parent/manifest['sources']['partI']['file']
doc=pymupdf.open(source);page=doc[9];drawings=page.get_drawings()
definitions=[
 dict(id='fig11',axis=[352.743,548.176,58.820,225.735],crop=[313,38,566,299],
      curves=[('GammaA_electron',[3,18],'GammaA','electron'),('GammaA_hole',[19],'GammaA','hole')]),
 dict(id='fig12',axis=[348.538,549.521,525.858,684.137],crop=[313,509,566,752],
      curves=[('GammaA_electron',[41],'GammaA','electron'),('GammaA_hole',[42],'GammaA','hole'),
              ('GammaM_electron',[27],'GammaM','electron'),('GammaM_hole',[26,43],'GammaM','hole')])]
out={'source':str(source.relative_to(ROOT.parent)),'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
     'pdfPage':10,'method':'PDF stroke vertices, axis calibration independently transcribed from source ticks; no model fit',
     'criterion':{'maximumAxisErrorPt':2,'p95AxisErrorPt':1,'meaning':'graphical agreement only; tolerance declared before curve evaluation, includes source fit and drawing resolution'},'figures':[]}
for spec in definitions:
 x0,x1,y0,y1=spec['axis'];fig={k:v for k,v in spec.items() if k!='curves'};fig['curves']=[]
 page.get_pixmap(matrix=pymupdf.Matrix(2.5,2.5),clip=pymupdf.Rect(spec['crop'])).save(HERE/(spec['id']+'-source.png'))
 for name,ids,direction,carrier in spec['curves']:
  points=set()
  for index in ids:
   for item in drawings[index]['items']:
    if item[0]!='l':raise ValueError('Unexpected nonline vector path')
    for point in item[1:]:
     if x0-.1<=point.x<=x1+.1 and y0-.5<=point.y<=y1+.5:points.add((point.x,point.y))
  rows=[]
  for x,y in sorted(points):
   inverse=2.5+3*(x-x0)/(x1-x0)
   rows.append(dict(inverseField=inverse,fieldV_m=1e9/inverse,coefficientCm=10**(5-3*(y-y0)/(y1-y0)),pdfX=x,pdfY=y))
  fig['curves'].append(dict(name=name,direction=direction,carrier=carrier,drawingIndices=ids,rows=rows))
 out['figures'].append(fig)
(HERE/'source-curves.json').write_text(json.dumps(out,indent=2),encoding='utf8')
print('Part I independent source curves extracted:',sum(len(c['rows']) for f in out['figures'] for c in f['curves']))
