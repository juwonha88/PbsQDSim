"""Read only the four newly authorized local PDFs. No simulation changes."""
import json,hashlib
from pathlib import Path
import pymupdf
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
folder=next(p for p in ROOT.iterdir() if p.is_dir() and any(f.name.startswith('High gain, low noise') for f in p.glob('*.pdf')))
prefixes={'high_gain':'High gain, low noise','low_noise':'Very low excess noise','mqw':'Engineering of Impact','mqw_supplement':'Supply_Engineering'}
sources=[]
for key,prefix in prefixes.items():
 p=next(p for p in folder.glob('*.pdf') if p.name.startswith(prefix));out=HERE/key;out.mkdir(exist_ok=True)
 doc=pymupdf.open(p);pages=[]
 for i,page in enumerate(doc):
  text=page.get_text();(out/f'page-{i+1:02}.txt').write_text(text,encoding='utf8')
  page.get_pixmap(matrix=pymupdf.Matrix(1.6,1.6)).save(out/f'page-{i+1:02}.png')
  blocks=[dict(bbox=list(b[:4]),text=b[4]) for b in page.get_text('blocks') if b[6]==0]
  pages.append(dict(pdfPage=i+1,width=page.rect.width,height=page.rect.height,text=text,blocks=blocks))
  def encode(v):
   if isinstance(v,(pymupdf.Point,pymupdf.Rect,pymupdf.Quad)):return list(v)
   if isinstance(v,dict):return{k:encode(v) for k,v in v.items()}
   if isinstance(v,(list,tuple)):return[encode(v) for v in v]
   return v
  (out/f'page-{i+1:02}-drawings.json').write_text(json.dumps(encode(page.get_drawings()),default=list),encoding='utf8')
 entry=dict(id=key,file=str(p.relative_to(ROOT)),sha256=hashlib.sha256(p.read_bytes()).hexdigest(),pageCount=len(doc),pages=pages)
 (out/'source.json').write_text(json.dumps(entry,ensure_ascii=False,indent=2),encoding='utf8')
 (out/'fulltext.txt').write_text('\n\n'.join(f'=== PDF PAGE {r["pdfPage"]} ===\n'+r['text'] for r in pages),encoding='utf8')
 sources.append({k:v for k,v in entry.items() if k!='pages'})
(HERE/'sources.json').write_text(json.dumps(sources,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(sources,ensure_ascii=True,indent=2))
