"""Independent raster foreground extraction. Does not import simulator or noise formula."""
from pathlib import Path
from PIL import Image
import numpy as np
import json,hashlib
H=Path(__file__).resolve().parent
P=H.parent/'high_gain'
def groups(ys):
 out=[]
 for y in ys:
  if not out or y>out[-1][-1]+1:out.append([int(y)])
  else:out[-1].append(int(y))
 return out
def black(a):return(np.max(a,axis=2)<85)&(np.max(a,axis=2)-np.min(a,axis=2)<15)
def gray(a):return(np.max(a,axis=2)-np.min(a,axis=2)<12)&(np.mean(a,axis=2)>90)&(np.mean(a,axis=2)<220)
im=Image.open(P/'embedded-p04-01.png').convert('RGB');a=np.array(im,dtype=int);mask=black(a);cases=[]
# Source axes, manually inspected: M=1..80, F=1..16.
axes3=dict(xLeft=1045,xRight=1619,yBottom=978,yTop=549,xMin=1,xMax=80,yMin=1,yMax=16)
for k,requested,yrange in [(0,[40,45,50,55,60,65,70],(944,956)),(.01,[40,45,50,55,60,65,70],(918,943)),(.5,[8,12,16,20,24],(590,885))]:
 points=[]
 for M in requested:
  cx=round(1045+(M-1)/79*574);found=None
  for dx in [0,-1,1,-2,2,-3,3,-4,4]:
   x=cx+dx;lo,hi=yrange;runs=groups(np.where(mask[lo:hi,x])[0]+lo)
   runs=[r for r in runs if len(r)>=2]
   if len(runs)==1:found=(x,runs[0],runs);break
  if found:
   x,r,runs=found;y=(r[0]+r[-1])/2
   points.append(dict(M=1+(x-1045)/574*79,F=1+(978-y)/429*15,xPixel=x,yPixel=y,halfWidthPixels=(r[-1]-r[0]+1)/2,allRuns=runs))
 cases.append(dict(id='high_fig3e_k'+str(k),figure='3e',k=k,axes=axes3,points=points))
im.crop((940,515,1640,1066)).save(H/'fig3e-source.png')
im=Image.open(P/'embedded-p03-01.png').convert('RGB');a=np.array(im,dtype=int);mask=gray(a)
# Clean right-hand region after coloured device points; ambiguous columns are withheld.
# Rank assignment is allowed only when all eleven dotted curves are independently visible.
axes2=dict(xLeft=1104,xRight=1620,yBottom=964,yTop=555,xMin=1,xMax=40,yMin=1,yMax=8)
points=[]
for M in [7,9,11,13]:
 cx=round(1104+(M-1)/39*516);found=None
 for dx in [0,-1,1,-2,2,-3,3,-4,4]:
  x=cx+dx;runs=groups(np.where(mask[570:780,x])[0]+570);runs=[r for r in runs if len(r)>=2]
  if runs:found=(x,runs[0],runs);break
 if found:
  x,r,runs=found;y=(r[0]+r[-1])/2
  points.append(dict(M=1+(x-1104)/516*39,F=1+(964-y)/409*7,xPixel=x,yPixel=y,halfWidthPixels=(r[-1]-r[0]+1)/2,allRuns=runs))
cases.append(dict(id='high_fig2e_k0.5',figure='2e',k=.5,axes=axes2,points=points))
columns=[]
for cx in range(1518,1556):
 ys=np.where(mask[690:925,cx-2:cx+3].any(axis=1))[0]+690;runs=groups(ys)
 runs=[r for r in runs if len(r)>=2]
 if len(runs)==11:columns.append(dict(x=cx,runs=list(reversed(runs))))
picked=[]
for target in [1520,1535,1550]:
 candidates=[c for c in columns if abs(c['x']-target)<=10]
 if candidates:picked.append(min(candidates,key=lambda c:abs(c['x']-target)))
for i in range(11):
 points=[]
 for col in picked:
  r=col['runs'][i];y=(r[0]+r[-1])/2
  points.append(dict(M=1+(col['x']-1104)/516*39,F=1+(964-y)/409*7,xPixel=col['x'],yPixel=y,halfWidthPixels=(r[-1]-r[0]+1)/2,allRuns=col['runs']))
 cases.append(dict(id='high_fig2e_k'+str(i/100),figure='2e',k=i/100,axes=axes2,points=points))
im.crop((1000,525,1640,1047)).save(H/'fig2e-source.png')
result=dict(method='Fixed source axes and manually reviewed ROIs, black/gray foreground only; nearest visible dash within 4 columns for Fig3e; Fig2e uses rank only for columns containing exactly 11 separate gray curves. No simulator/formula imported.',cases=cases,fig2Columns=columns,fig2Picked=picked,sourceHashes={p.name:hashlib.sha256(p.read_bytes()).hexdigest()for p in [P/'embedded-p03-01.png',P/'embedded-p04-01.png']})
(H/'reference.json').write_text(json.dumps(result,indent=2),encoding='utf8')
print(json.dumps(dict(cases=[(c['id'],len(c['points']))for c in cases],completeColumns=len(columns),picked=[c['x']for c in picked]),indent=2))
