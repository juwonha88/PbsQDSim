"""Independent blue measurement marker extraction; fixed source axes, no prediction import."""
from pathlib import Path
from PIL import Image
import numpy as np,json
H=Path(__file__).resolve().parent
def points(file,box,frame,mode,skip):
 a=np.array(Image.open(H/'low_noise'/file).convert('RGB'),dtype=int);mask=(a[:,:,2]>150)&(a[:,:,2]-a[:,:,0]>35)&(a[:,:,2]-a[:,:,1]>35)
 x1,y1,x2,y2=box;mask[:y1]=False;mask[y2:]=False;mask[:,:x1]=False;mask[:,x2:]=False
 for xx1,yy1,xx2,yy2 in skip:mask[yy1:yy2,xx1:xx2]=False
 seen=np.zeros(mask.shape,bool);out=[];components=[]
 for y,x in zip(*np.where(mask)):
  if seen[y,x]:continue
  stack=[(y,x)];seen[y,x]=True;cc=[]
  while stack:
   yy,xx=stack.pop();cc.append((yy,xx))
   for dy,dx in [(0,1),(0,-1),(1,0),(-1,0)]:
    ny,nx=yy+dy,xx+dx
    if 0<=ny<mask.shape[0] and 0<=nx<mask.shape[1] and mask[ny,nx] and not seen[ny,nx]:seen[ny,nx]=True;stack.append((ny,nx))
  if len(cc)>=6:components.append(cc)
 # Printed red/green fits cut hollow blue markers into top/bottom arcs.
 # Merge only nearly identical x centers and a full marker-sized bounding box, without model information.
 merged=[]
 for cc in components:
  ys,xs=zip(*cc);cx=(min(xs)+max(xs))/2
  match=None
  for i,old in enumerate(merged):
   oy,ox=zip(*old);allx=xs+ox;ally=ys+oy
   if abs(cx-(min(ox)+max(ox))/2)<=3 and max(allx)-min(allx)<21 and max(ally)-min(ally)<21:match=i;break
  if match is None:merged.append(cc)
  else:merged[match]+=cc
 for cc in merged:
  ys,xs=zip(*cc);w=max(xs)-min(xs)+1;hh=max(ys)-min(ys)+1
  if len(cc)<14 or not(8<=w<=21 and 8<=hh<=21):continue
  cx=(min(xs)+max(xs))/2;cy=(min(ys)+max(ys))/2
  sample='P1' if mask[round(cy)-1:round(cy)+2,round(cx)-1:round(cx)+2].mean()>.5 else 'N1'
  xl,xr,xmin,xmax,yt,yb,ymin,ymax=frame
  voltage=xmin+(cx-xl)/(xr-xl)*(xmax-xmin)
  value=ymax-(cy-yt)/(yb-yt)*(ymax-ymin)
  if mode!='linear':value=10**value
  out.append(dict(sample=sample,voltage=voltage,value=value,xPixel=cx,yPixel=cy,halfWidthPixels=w/2,halfHeightPixels=hh/2,frame=frame,mode=mode))
 return out
r={}
r['fig2a']=points('embedded-p05-01.png',(117,230,601,496),(124,608,0,75,22,505,-9,-4),'log',[])
r['fig2b']=points('embedded-p05-01.png',(940,35,1236,488),(770,1254,0,75,22,505,0,50),'linear',[])
r['fig3b']=points('embedded-p06-01.png',(1042,30,1466,498),(1038,1469,20,70,22,499,-2,2),'log',[(1050,40,1290,166)])
a=np.array(Image.open(H/'low_noise/embedded-p05-01.png').convert('RGB'),dtype=int);blue=(a[:,:,2]>150)&(a[:,:,2]-a[:,:,0]>35)&(a[:,:,2]-a[:,:,1]>35)
anchors=[]
for sample,lo,hi in [('P1',422,440),('N1',447,466)]:
 ys=np.where(blue[lo:hi,121:127].any(axis=1))[0]+lo;y=(int(ys[0])+int(ys[-1]))/2
 anchors.append(dict(sample=sample,voltage=0,xPixel=124,yPixel=y,halfHeightPixels=(int(ys[-1])-int(ys[0])+1)/2,currentA=10**(-4-(y-22)/483*5)))
r['zeroCurrentAnchors']=anchors;r['method']='Fixed axes and independent colored-component centers. P1 filled / N1 hollow. Ambiguous/overlapped components withheld geometrically, no gain prediction used. Marker uncertainty is half bounding box plus 3 pixels calibration.'
(H/'low_noise_attempt_reference.json').write_text(json.dumps(r,indent=2),encoding='utf8')
O=H.parent/'graph_validation/low-noise-attempt';O.mkdir(exist_ok=True)
Image.open(H/'low_noise/embedded-p05-01.png').save(O/'fig2-source.png')
Image.open(H/'low_noise/embedded-p06-01.png').crop((950,0,1488,619)).save(O/'fig3b-source.png')
print({k:len(v)for k,v in r.items()if isinstance(v,list)})
