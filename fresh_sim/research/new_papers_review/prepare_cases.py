import json,hashlib
from pathlib import Path
from PIL import Image
import numpy as np
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1];OUT=ROOT/'research/graph_validation/new-papers';OUT.mkdir(exist_ok=True)
source=json.loads((HERE/'sources.json').read_text(encoding='utf8'))
mqw={
 'QW05':dict(widthM=630e-9,electron=[2.10e7,5.80e7,1.86],hole=[2.00e7,6.45e7,1.9]),
 'QW20':dict(widthM=605e-9,electron=[2.05e7,5.81e7,1.86],hole=[1.70e7,6.15e7,2.06]),
 'QW40':dict(widthM=605e-9,electron=[2.25e7,6.05e7,1.81],hole=[1.78e7,6.40e7,2.06]),
 'QW54':dict(widthM=620e-9,electron=[2.20e7,6.07e7,1.81],hole=[2.15e7,6.90e7,2.04]),
 'QW63':dict(widthM=582e-9,electron=[2.00e7,6.00e7,1.83],hole=[2.10e7,7.00e7,2.1])}
for p in mqw.values():
 for c in ['electron','hole']:p[c]=dict(zip(['A','Ecrit','exponent'],p[c]))
low=dict(low=dict(electron=dict(A=6.87e7,Ecrit=1.21e8,exponent=1.43),hole=dict(A=3.12e7,Ecrit=1.70e8,exponent=1.44)),high=dict(electron=dict(A=1e8,Ecrit=1.30e8,exponent=1.43),hole=dict(A=5.62e7,Ecrit=1.92e8,exponent=1.38)))
cases=dict(sources=source,mqw=mqw,lowNoise=low,coreBaseline={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (ROOT/'core').glob('*.mjs')},policy='No parameter fitting; reference pixels independently selected before computation; complete source data/other literature curves are not inferred.')
(HERE/'cases.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2),encoding='utf8')
images={
 'mqw_coefficients':('mqw','embedded-p05-00.png',(0,0,1330,663)),
 'mqw_ratio':('mqw','embedded-p05-00.png',(1340,0,2006,663)),
 'mqw_noise':('mqw','embedded-p05-01.png',None),
 'low_coefficients':('low_noise','embedded-p06-01.png',(0,0,945,619)),
 'low_noise':('low_noise','embedded-p06-02.png',None),
 'high_noise2e':('high_gain','embedded-p03-01.png',(1000,525,1640,1047)),
 'high_noise3e':('high_gain','embedded-p04-01.png',(940,515,1635,1066))}
for name,(folder,file,box) in images.items():
 im=Image.open(HERE/folder/file);(im.crop(box) if box else im).save(OUT/(name+'-source.png'))
# All foreground locations are selected without importing the simulator or coefficient formula.
def groups(ys):
 out=[]
 for y in ys:
  if not out or y>out[-1][-1]+2:out.append([int(y)])
  else:out[-1].append(int(y))
 return out
def mask(a,color):
 r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
 if color=='black':return (np.maximum.reduce([r,g,b])<205)&(np.maximum.reduce([r,g,b])-np.minimum.reduce([r,g,b])<18)
 if color=='red':return(r>180)&(g<100)&(b<100)
 if color=='green':return(g>160)&(r<100)&(b<100)
 if color=='blue':return(b>160)&(r<100)&(g<100)
 if color=='magenta':return(r>160)&(b>160)&(g<100)
 if color=='gray':return(np.max(a,axis=2)-np.min(a,axis=2)<12)&(np.mean(a,axis=2)>90)&(np.mean(a,axis=2)<220)
 raise ValueError(color)
references=[]
im=np.asarray(Image.open(HERE/'mqw/embedded-p05-00.png').convert('RGB'),dtype=int)
for sample,color in zip(mqw,['black','red','green','blue','magenta']):
 for carrier,x0 in [('electron',124),('hole',810)]:
  points=[]
  for requested in [2.65,3.15,3.55,3.95,4.35,4.7]:
   x=round(x0+(requested-2)/3*478);m=mask(im,color);m[:82,:]=False;m[536:,:]=False
   if carrier=='electron':m[:252,414:590]=False
   if carrier=='electron' and color=='red':m[165:185,270:414]=False # source red inset arrow, not a coefficient curve
   if carrier=='hole':m[85:225,1000:1280]=False # printed comparison legend at top right
   ys=np.where(m[:,x])[0];runs=groups(ys)
   if not runs:continue
   # In this source panel the MQW line is above comparison bulk markers/legend.
   run=runs[0];y=sum(run)/len(run);inv=2+(x-x0)/478*3
   points.append(dict(xPixel=x,yPixel=y,pixelHalfWidth=(run[-1]-run[0]+1)/2,inverseField=inv,fieldV_m=1e8/inv,referenceCm=10**(5-4*(y-67)/480),allRuns=runs))
  references.append(dict(id=sample+'_'+carrier,paper='mqw',figure='6a' if carrier=='electron' else '6b',sample=sample,carrier=carrier,axisHeight=480,logDecades=4,points=points))
# Low-noise Fig3a: red solid alpha / red dashed beta, actual source pixel x chosen nearest target.
im=np.asarray(Image.open(HERE/'low_noise/embedded-p06-01.png').convert('RGB'),dtype=int);m=mask(im,'red');m[:32,:]=False;m[489:,:]=False
for carrier in ['electron','hole']:
 points=[]
 for requested in ([1.65,1.8,1.95,2.2,2.5,2.8,3.2,3.6,3.9] if carrier=='electron' else [1.65,1.8,1.95,2.2,2.5,2.8]):
  center=round(115+(requested-1.5)/2.5*429);found=None
  for offset in [0]+[s*i for i in range(1,14) for s in [-1,1]]:
   x=center+offset;runs=groups(np.where(m[:,x])[0])
   if len(runs)>=(1 if carrier=='electron' else 2):found=(x,runs[0 if carrier=='electron' else -1],runs);break
  if found is None:continue
  x,run,runs=found;y=sum(run)/len(run);inv=1.5+(x-115)/429*2.5
  points.append(dict(xPixel=x,yPixel=y,pixelHalfWidth=(run[-1]-run[0]+1)/2,inverseField=inv,fieldV_m=1e8/inv,referenceCm=10**(5-4*(y-22)/477),allRuns=runs))
 references.append(dict(id='Al075_'+carrier,paper='low_noise',figure='3a',carrier=carrier,axisHeight=477,logDecades=4,points=points))
# High-gain Fig2e: clean right-hand reference-line region beyond PIN data.
im=np.asarray(Image.open(HERE/'high_gain/embedded-p03-01.png').convert('RGB'),dtype=int);m=mask(im,'gray')
curves={k:[] for k in [0,.01,.02,.03,.04]}
for M in [34,36,38]:
 cx=round(1104+(M-1)/39*516);ys=np.where(m[790:925,cx-5:cx+6].any(axis=1))[0]+790;runs=[r for r in reversed(groups(ys)) if r[-1]-r[0]>=2]
 for k,run in zip(curves,runs):
  y=(run[0]+run[-1])/2;curves[k].append(dict(M=1+(cx-1104)/516*39,reference=1+(964-y)/409*7,xPixel=cx,yPixel=y,pixelHalfWidth=(run[-1]-run[0]+1)/2,allRuns=runs))
for k,points in curves.items():references.append(dict(id='high_fig2e_k'+str(k),paper='high_gain',figure='2e',k=k,axisHeight=409,ySpan=7,points=points))
(HERE/'reference_points.json').write_text(json.dumps(dict(method='Independent source raster foreground runs. Fixed sample coordinates; original printed axes. No simulation/formula imported.',uncertainty='measured half-stroke + 2 pixels axis calibration + 1 pixel center; coefficient source rounding is reported separately, not fitted',cases=references),indent=2),encoding='utf8')
print([(r['id'],len(r['points'])) for r in references])
