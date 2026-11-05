"""Fixed source geometry only; no simulator/formula imported."""
import json
from pathlib import Path
from PIL import Image
import numpy as np
H=Path(__file__).resolve().parent
O=H.parent/'graph_validation/new-papers'
def groups(a):
 r=[]
 for v in a:
  if not r or v>r[-1][-1]+2:r.append([int(v)])
  else:r[-1].append(int(v))
 return r
def color(a,c):
 r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
 if c=='black':return(np.max(a,axis=2)<130)&(np.max(a,axis=2)-np.min(a,axis=2)<20)
 return {'red':(r>160)&(g<110)&(b<110),'green':(g>150)&(r<130)&(b<130),'blue':(b>160)&(r<110)&(g<130),'magenta':(r>160)&(b>160)&(g<110)}[c]
a=np.array(Image.open(H/'mqw/embedded-p05-00.png').convert('RGB'),dtype=int);ratio=[]
for sample,c in zip(['QW05','QW20','QW40','QW54','QW63'],['black','red','green','blue','magenta']):
 m=color(a,c);points=[]
 for E in [220,250,280,300,340,370,395]:
  x=round(1500+(E-200)/300*482);runs=groups(np.where(m[77:538,x])[0]+77)
  # Marker-bearing columns are deliberately withheld rather than matched to predictions.
  runs=[r for r in runs if len(r)>=2]
  if len(runs)!=1 or len(runs[0])>9:continue
  r=runs[0];y=(r[0]+r[-1])/2
  points.append(dict(field=1e5*(200+(x-1500)*300/482),k=10**(-3*(y-67)/480),xPixel=x,yPixel=y,tolerancePixels=(r[-1]-r[0]+1)/2+3))
 ratio.append(dict(sample=sample,points=points))
a=np.array(Image.open(H/'mqw/embedded-p04-00.png').convert('RGB'),dtype=int);m=color(a,'black');gain=[]
for panel,x0 in [('electron',124),('mixed',746)]:
 for value in [.3,.5,1,2,3,5,8,15]:
  y=round(497-(np.log10(value)+2)/4*435)
  xs=np.where(m[y-1:y+2,x0+140:x0+435].any(axis=0))[0]+x0+140
  runs=groups(xs);runs=[r for r in runs if len(r)<=14]
  gain.append(dict(panel=panel,minusOne=value,yPixel=y,allRuns=runs,points=[],note='Black fits obscured by markers/legend: no automatic branch assignment.'))
# Color markers are measurements, independently checked separately from the black fits.
markers=[]
for panel,x0 in [('electron',124),('mixed',746)]:
 for sample,c in zip(['QW20','QW40','QW54','QW63'],['red','green','blue','magenta']):
  mask=color(a,c);mask[:90,:]=False;mask[430:,:]=False;mask[:,:x0+180]=False;mask[:,x0+432:]=False
  # Source inset and annotation arrow, fixed from visual inspection.
  if panel=='mixed':mask[315:,:]=False
  seen=np.zeros(mask.shape,dtype=bool)
  for y,x in zip(*np.where(mask)):
   if seen[y,x]:continue
   stack=[(y,x)];seen[y,x]=True;component=[]
   while stack:
    yy,xx=stack.pop();component.append((yy,xx))
    for dy,dx in [(0,1),(0,-1),(1,0),(-1,0)]:
     ny,nx=yy+dy,xx+dx
     if 0<=ny<mask.shape[0] and 0<=nx<mask.shape[1] and mask[ny,nx] and not seen[ny,nx]:seen[ny,nx]=True;stack.append((ny,nx))
   ys,xs=zip(*component);w=max(xs)-min(xs)+1;hh=max(ys)-min(ys)+1
   if len(component)<12 or not(5<=w<=17 and 5<=hh<=17):continue
   cx=(min(xs)+max(xs))/2;cy=(min(ys)+max(ys))/2
   markers.append(dict(sample=sample,panel=panel,field=1e5*(200+(cx-x0)/436*250),minusOne=10**(2-(cy-62)/435*4),xPixel=cx,yPixel=cy,halfWidthPixels=w/2,halfHeightPixels=hh/2))
for panel,x0,centers in [('electron',124,[(307,291.5),(320.5,280),(334.25,267.25),(348.25,254.25),(362.25,240.5),(373.25,229.5)]),('mixed',746,[(928.75,307.25),(942.5,297),(956,283.5),(969.75,269.5),(983.5,255.25)])]:
 for cx,cy in centers:
  markers.append(dict(sample='QW05',panel=panel,field=1e5*(200+(cx-x0)/436*250),minusOne=10**(2-(cy-62)/435*4),xPixel=cx,yPixel=cy,halfWidthPixels=3,halfHeightPixels=3,method='Manual center of visually identified black QW05 measurement marker; fixed crop coordinates.'))
Image.open(H/'mqw/embedded-p04-00.png').save(O/'mqw_gain-field-source.png')
Image.open(H/'mqw/embedded-p03-02.png').save(O/'mqw_gain-voltage-source.png')
a=np.array(Image.open(H/'mqw/embedded-p05-01.png').convert('RGB'),dtype=int);m=color(a,'black');noise=[]
for M in [6,7,8,9,10,11,12,13]:
 x=round(84+(M-1)/14*474);runs=groups(np.where(m[30:440,x])[0]+30)
 runs=[r for r in runs if len(r)>=3]
 if not runs or M<11:continue # lower QW40 line is unoccluded only in the right-hand ROI
 r=runs[-1];y=(r[0]+r[-1])/2
 noise.append(dict(M=1+(x-84)*14/474,F=1+(485-y)*5/473,xPixel=x,yPixel=y,halfWidthPixels=(r[-1]-r[0]+1)/2,allRuns=runs))
(H/'mqw_next_reference.json').write_text(json.dumps(dict(method='Fixed source axes and foreground runs, no model imported; ambiguous columns withheld.',ratio=ratio,gain=gain,markers=markers,noise=noise),indent=2))
print(json.dumps(dict(ratio=[(r['sample'],len(r['points']))for r in ratio],gain=[(r['panel'],r['minusOne'],len(r['points']))for r in gain],noise=noise),indent=2))
