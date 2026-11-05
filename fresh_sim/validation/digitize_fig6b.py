"""Source-only raster digitization. No simulation core import and no fitted values."""
from pathlib import Path
import sys,json,csv,hashlib,statistics,math,io
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'fresh_sim'/'.pdf_runtime'))
import fitz
OUT=ROOT/'fresh_sim'/'validation'/'digitized'
OUT.mkdir(exist_ok=True)
PNG=ROOT/'fresh_sim'/'validation'/'rendered'/'supplement-p14.png'
PDF=ROOT/'검증용 논문과 데이터'/'avalanch effect, pbs qd, nature elec (2).pdf'
pix=fitz.Pixmap(str(PNG)); raw=pix.samples; W,H,N=pix.width,pix.height,pix.n
assert (W,H)==(1786,2526), 'Calibration only valid for fixed 3x raster'
x0,x25,y0,y40=1002.0,1547.0,714.0,306.0
scaleM=40/(y0-y40);scaleV=25/(x25-x0)
def rgb(x,y):
 i=(y*W+x)*N
 return raw[i:i+3]
def is_color(c,kind):
 r,g,b=c
 if kind=='electron':return r<160 and g>90 and b>90 and g-r>20 and b-r>20 and abs(g-b)<45
 return r>150 and g<120 and b<120 and r-g>70 and r-b>70
rows=[]
for v in [10+i*.5 for i in range(30)]+[24.9]:
 target=x0+v/25*(x25-x0); xc=round(target); vals={}
 for kind in ('electron','hole'):
  hits=[(x,y) for x in range(max(1005,xc-2),min(1545,xc+2)+1) for y in range(307,714) if not (x<1300 and y<375) and is_color(rgb(x,y),kind)]
  if not hits: raise ValueError((v,kind,'no color support'))
  # Median of all accepted pixels in a five-column strip. No smoothing or fitted interpolation.
  yy=statistics.median(y for _,y in hits);xx=statistics.median(x for x,_ in hits)
  vals[kind]={'y':yy,'x':xx,'M':(y0-yy)*scaleM,'count':len(hits),'y_min':min(y for _,y in hits),'y_max':max(y for _,y in hits)}
 e,h=vals['electron'],vals['hole'];envelope=2*scaleM
 usable=e['M']-1>envelope and h['M']-1>envelope
 split='calibration' if v<=22 else 'holdout' if v>=23 else 'gap_unused'
 rows.append({'voltage_V':v,'Mn':e['M'],'Mp':h['M'],'Mn_minus_2px':e['M']-envelope,'Mn_plus_2px':e['M']+envelope,'Mp_minus_2px':h['M']-envelope,'Mp_plus_2px':h['M']+envelope,'electron_pixel_x':e['x'],'electron_pixel_y':e['y'],'hole_pixel_x':h['x'],'hole_pixel_y':h['y'],'electron_color_pixels':e['count'],'hole_color_pixels':h['count'],'usable_inverse':usable,'split':split})
fn=OUT/'supplement_fig6b_v1.csv'
buf=io.StringIO(newline='')
writer=csv.DictWriter(buf,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
csv_bytes=buf.getvalue().encode('utf-8')
if fn.exists():
 assert fn.read_bytes()==csv_bytes, 'Immutable v1 fixture differs: create v2 with audit rationale'
else:
 fn.write_bytes(csv_bytes)
meta={'source_pdf':str(PDF.relative_to(ROOT)),'source_sha256':hashlib.sha256(PDF.read_bytes()).hexdigest(),'pdf_page_1based':14,'printed_page':13,'figure':'Supplementary Fig.6b','raster_png':str(PNG.relative_to(ROOT)),'raster_sha256':hashlib.sha256(PNG.read_bytes()).hexdigest(),'render_matrix':3,'render_dpi':216,'raster_width':W,'raster_height':H,'axes':{'x0_px':x0,'x25_px':x25,'y0_px':y0,'y40_px':y40,'x_type':'linear','y_type':'linear','voltage_units':'V','M_units':'1'},'method':'five-column strip RGB selection; median accepted pixel y, with no fitted interpolation/smoothing','color_rule':{'electron':'r<160,g>90,b>90,g-r>20,b-r>20,abs(g-b)<45','hole':'r>150,g<120,b<120,r-g>70,r-b>70'},'selection_y_limits_px':[307,713],'legend_exclusion_rect_px':[1005,307,1299,374],'pixel_sensitivity':{'y_px':2,'M_absolute':2*scaleM,'x_px':2,'voltage_absolute_V':2*scaleV,'interpretation':'pixel coordinate sensitivity only, not measurement sigma or statistical CI'},'exclusions':'x<10 V omitted from sampled fixture; x<1300 and y<375 excludes legend while preserving high-voltage electron curve; right/left axis margins excluded; inverse excludes either M-1 <= two-y-pixel sensitivity; 22<V<23 reserved gap not fitted or evaluated','split_protocol':{'calibration_max_V':22,'holdout_min_V':23,'fixed_before_fit':True},'datum_type':'median raster curve at specified voltage; not original numerical measurement samples','csv_sha256':hashlib.sha256(fn.read_bytes()).hexdigest(),'do_not_overwrite':'v1 fixture is immutable; corrections require a new version and audit rationale'}
(OUT/'supplement_fig6b_v1.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False),encoding='utf-8')
# Overlay is a new PDF page containing the raster crop plus vector crosses, then rasterized.
clip=fitz.Rect(960,280,1570,750); d=fitz.open();p=d.new_page(width=clip.width,height=clip.height)
p.insert_image(fitz.Rect(-clip.x0,-clip.y0,W-clip.x0,H-clip.y0),stream=PNG.read_bytes())
for row in rows:
 for prefix,col in [('electron',(0,0,1)),('hole',(0,0.6,0))]:
  x=row[prefix+'_pixel_x']-clip.x0;y=row[prefix+'_pixel_y']-clip.y0
  p.draw_line(fitz.Point(x-3,y),fitz.Point(x+3,y),color=col,width=.8)
  p.draw_line(fitz.Point(x,y-3),fitz.Point(x,y+3),color=col,width=.8)
p.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(str(OUT/'supplement_fig6b_v1_overlay.png'))
print(json.dumps({'csv':str(fn),'points':len(rows),'usable':[r['voltage_V'] for r in rows if r['usable_inverse']],'last':rows[-1]},indent=2))



