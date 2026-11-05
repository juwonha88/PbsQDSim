"""Independent Fig.1(c) C-V source geometry audit; no gain model imported."""
import json, math
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
HERE=Path(__file__).resolve().parent
OUT=HERE/'low_noise_cv_audit';OUT.mkdir(exist_ok=True)
path=HERE/'low_noise/embedded-p03-01.png'
im=Image.open(path).convert('RGB');a=np.asarray(im,dtype=int)
r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
masks={'P1':(r>160)&(g<120)&(b<120),'N1':(b>160)&(r<120)&(g<140)}
rois={'P1':[(0,790,820),(2,970,1000),(5,1038,1060),(10,1080,1100),(15,1105,1120)],'N1':[(0,790,825),(2,950,1005),(5,1020,1050),(10,1070,1095),(15,1100,1120)]}
q=1.602176634e-19;eps=11.7*8.8541878128e-12;N=1.5e22;Nc=2e24;area=math.pi*(120e-6)**2
rows=[];draw=ImageDraw.Draw(im)
for sample,points in rois.items():
 for V,lo,hi in points:
  x=round(173+470*V/50);found=None
  for dx in [0,-1,1,-2,2,-3,3]:
   xx=x+dx;ys=np.where(masks[sample][lo:hi+1,xx])[0]+lo
   if len(ys):found=(xx,ys);break
  if found is None:continue
  xx,ys=found;y=(int(ys[0])+int(ys[-1]))/2;C=(16-(y-729)/451*14)*1e-12
  # At the plot boundary the marker extends left of the 0V axis: its nominal
  # voltage is still 0V, not an invented negative reverse bias.
  measuredV=0 if V==0 else (xx-173)/470*50;D=eps*area/C
  inferred=q*N*D*D/(2*eps*(1+N/Nc))-measuredV
  row={'sample':sample,'requestedV':V,'reverseBiasV':measuredV,'sourcePixel':{'x':xx,'y':y,'roiY':[lo,hi],'allForegroundY':ys.tolist(),'halfStrokePixels':(int(ys[-1])-int(ys[0])+1)/2},'capacitanceF':C,'totalDepletionWidthM':D,'inferredBuiltInV':inferred}
  rows.append(row);draw.rectangle((xx-4,y-4,xx+4,y+4),outline='cyan',width=2);draw.text((xx+5,y-8),sample+' '+str(V)+'V',fill='black')
result={'source':'low_noise/embedded-p03-01.png, Fig.1(c)','method':'Fixed source axis, color and manually visually selected measured-C ROI; no predicted M or gain imported. Foreground read nearest fixed voltage column; retain actual voltage. Raster read, not measurement uncertainty.','sourceValues':{'diameterM':240e-6,'areaM2':area,'relativePermittivity':11.7,'backgroundPerM3':N,'claddingPerM3':Nc},'axes':{'x0':173,'x50V':643,'y16pF':729,'y2pF':1180},'formula':'D=eps*A/C; r=Nbg/Nclad; U=q*Nbg*D^2/[2*eps*(1+r)]; Vbi=U-Vreverse. Valid only before complete i-layer depletion, abrupt uniform ionized charge, no parasitic/diffusion capacitance.','rows':rows,'conclusion':'C0 gives roughly 1.4V, but source points do not yield one stable inferred Vbi with published uniform N and ideal area capacitance. Conditional anchor only; not independent validation of full field profile.'}
(OUT/'reference.json').write_text(json.dumps(result,indent=2),encoding='utf8')
im.crop((120,700,700,1250)).save(OUT/'selected-CV-pixels.png')
print(json.dumps([{'sample':p['sample'],'V':p['reverseBiasV'],'C_pF':p['capacitanceF']*1e12,'Vbi':p['inferredBuiltInV']}for p in rows],indent=2))
