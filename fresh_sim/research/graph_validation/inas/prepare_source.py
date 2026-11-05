"""Read/render only the authorized InAs paper; no model calculation or fitting."""
from pathlib import Path
import hashlib
import json
import fitz

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
SOURCE=ROOT/'로직참고용'/'Impact_Ionization_in_InAs_Electron_Avalanche_Photodiodes.pdf'
OUT=HERE/'source'
OUT.mkdir(exist_ok=True)
def encode(v):
    if isinstance(v,bytes):
        return {'byte_length':len(v),'sha256':hashlib.sha256(v).hexdigest()}
    if isinstance(v,(fitz.Point,fitz.Rect,fitz.Quad)):
        return list(v)
    if isinstance(v,dict):
        return {k:encode(x) for k,x in v.items()}
    if isinstance(v,(list,tuple)):
        return [encode(x) for x in v]
    return v
with fitz.open(SOURCE) as doc:
    images=[]
    for i,page in enumerate(doc):
        page.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(OUT/f'page-{i+1:02}.png')
        (OUT/f'page-{i+1:02}.txt').write_text(page.get_text(sort=True),encoding='utf-8')
        (OUT/f'page-{i+1:02}-drawings.json').write_text(json.dumps(encode(page.get_drawings()),ensure_ascii=False),encoding='utf-8')
        (OUT/f'page-{i+1:02}-text-dict.json').write_text(json.dumps(encode(page.get_text('dict')),ensure_ascii=False),encoding='utf-8')
        for j,item in enumerate(page.get_images(full=True)):
            image=doc.extract_image(item[0])
            filename=f'page-{i+1:02}-image-{j+1:02}.{image["ext"]}'
            (OUT/filename).write_bytes(image['image'])
            images.append({'page':i+1,'xref':item[0],'file':filename,'width':image['width'],'height':image['height'],'rectangles':[list(r) for r in page.get_image_rects(item[0])]})
    (OUT/'manifest.json').write_text(json.dumps({'source':SOURCE.name,'sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'pages':len(doc),'rectangles':[list(p.rect) for p in doc]},indent=2),encoding='utf-8')
    (OUT/'images.json').write_text(json.dumps(images,indent=2),encoding='utf-8')
print(OUT)
