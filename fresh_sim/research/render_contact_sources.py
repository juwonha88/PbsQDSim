from pathlib import Path
import sys,json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'fresh_sim'/'.pdf_runtime'))
import fitz
out=ROOT/'fresh_sim'/'research'/'contact_source_rendered';out.mkdir(parents=True,exist_ok=True)
source=ROOT/'검증용 논문과 데이터'/'avalanch effect, pbs qd, nature elec (2).pdf'
doc=fitz.open(source);manifest=[]
for number in [4,9,10,11,35]:
 page=doc[number-1];file=out/f'supplement-p{number:02}.png';page.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(file)
 manifest.append({'source':source.name,'pdf_page':number,'png':file.name,'render_scale':2})
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(out)
