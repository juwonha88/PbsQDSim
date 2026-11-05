import json
from pathlib import Path
import pymupdf
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
sources=json.loads((HERE/'sources.json').read_text(encoding='utf8'))
for source in sources:
 d=pymupdf.open(ROOT/source['file']);records=[]
 for i,page in enumerate(d):
  for j,item in enumerate(page.get_image_info(xrefs=True)):
   if item['width']<100 or item['height']<100:continue
   box=pymupdf.Rect(item['bbox']);name=f'embedded-p{i+1:02}-{j:02}.png'
   page.get_pixmap(matrix=pymupdf.Matrix(4,4),clip=box).save(HERE/source['id']/name)
   records.append(dict(page=i+1,index=j,bbox=list(box),width=item['width'],height=item['height'],renderFile=name))
 (HERE/source['id']/'images.json').write_text(json.dumps(records,indent=2),encoding='utf8')
 print(source['id'],[(r['page'],r['index'],r['width'],r['height']) for r in records])
