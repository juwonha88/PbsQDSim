"""Read only the allowed Part II PDF; render pages and preserve vector drawings."""
from pathlib import Path
import hashlib,json
import fitz

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
SOURCE=ROOT/'로직참고용'/'Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II- Application to avalanche photodetectors.pdf'
def serial(value):
    if isinstance(value,dict): return {str(k):serial(v) for k,v in value.items()}
    if isinstance(value,(tuple,list)): return [serial(v) for v in value]
    if isinstance(value,fitz.Point): return [value.x,value.y]
    if isinstance(value,fitz.Rect): return list(value)
    if isinstance(value,(float,int,str,bool)) or value is None: return value
    return str(value)

doc=fitz.open(SOURCE)
manifest={'source':str(SOURCE.relative_to(ROOT)),'sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'pdfPages':len(doc),'renders':[]}
for number in (3,4,5,6,7,8,9):
    page=doc[number-1]
    png=HERE/f'original_page_{number:02}.png'
    page.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(png)
    manifest['renders'].append({'pdfPage':number,'file':png.name,'scale':2,'sizePoints':list(page.rect)})
    if number in (3,9):
        (HERE/f'page{number}_drawings.json').write_text(json.dumps(serial(page.get_drawings()),indent=2),encoding='utf-8')
        (HERE/f'page{number}_text.json').write_text(json.dumps(serial(page.get_text('dict')),indent=2),encoding='utf-8')
    if number==8:
        page.get_pixmap(matrix=fitz.Matrix(5,5),clip=fitz.Rect(46,43,296,323),alpha=False).save(HERE/'original_fig6_highres.png')
        page.get_pixmap(matrix=fitz.Matrix(4,4),clip=fitz.Rect(308,42,566,237),alpha=False).save(HERE/'original_tableII_highres.png')
        draws=page.get_drawings()
        (HERE/'page8_drawings.json').write_text(json.dumps(serial(draws),indent=2),encoding='utf-8')
        (HERE/'page8_text.json').write_text(json.dumps(serial(page.get_text('dict')),indent=2),encoding='utf-8')
        summary=[{key:serial(d.get(key)) for key in ('seqno','type','color','fill','width','dashes','rect')}|{'items':len(d['items'])} for d in draws]
        (HERE/'page8_drawing_summary.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
(HERE/'source_manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
print(json.dumps({'output':str(HERE),'page8Drawings':len(doc[7].get_drawings())}))
