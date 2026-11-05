from pathlib import Path
import sys,json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'fresh_sim'/'.pdf_runtime'))
import fitz
out=ROOT/'fresh_sim'/'research'/'example_source_rendered';out.mkdir(parents=True,exist_ok=True)
items=[('Impact_Ionization_in_InAs_Electron_Avalanche_Photodiodes.pdf',[6,7],'inas'),('Theory of high field carrier transport and impact ionization in wurtzite GaN. Part I- A full band Monte Carlo model.pdf',[10,11],'partI'),('Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II- Application to avalanche photodetectors.pdf',[4,6,8],'partII')]
manifest=[]
for name,pages,label in items:
 doc=fitz.open(ROOT/'로직참고용'/name)
 for n in pages:
  fn=out/f'{label}-p{n:02}.png';doc[n-1].get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(fn);manifest.append({'source':name,'pdf_page':n,'png':fn.name})
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8');print(out)

