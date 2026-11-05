import json,hashlib
from pathlib import Path
import pymupdf
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[2]
m=json.loads((ROOT/'research/paper_example_manifest.json').read_text(encoding='utf8'))
source=ROOT.parent/m['sources']['review']['file'];doc=pymupdf.open(source);p=doc[7]
axis=[154.184,288.441,75.364,212.062]
groups=[]
for item in p.get_drawings()[37]['items']:
 if item[0]!='l':raise ValueError('unexpected source path')
 if not groups or abs(item[1].x-groups[-1][-1].x)+abs(item[1].y-groups[-1][-1].y)>.01:groups.append([item[1]])
 groups[-1].append(item[2])
if len(groups)!=11:raise ValueError('source topology changed')
curves=[]
# Source caption: k=0..1 in steps .1. PDF draw order: .1..1, then 0.
for k,g in zip([.1,.2,.3,.4,.5,.6,.7,.8,.9,1,0],groups):
 rows=[dict(M=10**((pt.x-axis[0])/(axis[1]-axis[0])),F=1+4*(axis[3]-pt.y)/(axis[3]-axis[2]),pdfX=pt.x,pdfY=pt.y) for pt in g]
 curves.append(dict(k=k,rows=rows))
p.get_pixmap(matrix=pymupdf.Matrix(3,3),clip=pymupdf.Rect(114,65,295,245)).save(HERE/'fig5a-source.png')
out=dict(source=str(source.relative_to(ROOT.parent)),sha256=hashlib.sha256(source.read_bytes()).hexdigest(),pdfPage=8,figure='Fig.5(a), thin local-model full lines only',method='PDF vector line vertices; source caption assigns k; no experimental dots used as local-model target',axis=axis,criterion=dict(maxAxisErrorPt=2,p95AxisErrorPt=1),curves=curves)
(HERE/'source-curves.json').write_text(json.dumps(out,indent=2),encoding='utf8')
