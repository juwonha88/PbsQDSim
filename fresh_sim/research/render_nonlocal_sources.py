from pathlib import Path
import sys,json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'fresh_sim'/'.pdf_runtime'))
import fitz
out=ROOT/'fresh_sim'/'research'/'nonlocal_source_rendered';out.mkdir(parents=True,exist_ok=True)
items=[('Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II- Application to avalanche photodetectors.pdf',[7,8],'partII'),('Nonlocal impact ionization and avalanche multiplication.pdf',[5,8,15],'review')]
manifest=[]
for name,pages,label in items:
 doc=fitz.open(ROOT/'로직참고용'/name)
 for number in pages:
  page=doc[number-1];fn=out/f'{label}-p{number:02}.png';page.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(fn)
  manifest.append({'source':name,'pdf_page':number,'render_scale':2,'png':fn.name})
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(out)
