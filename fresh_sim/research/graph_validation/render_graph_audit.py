from pathlib import Path
import sys,json,re,hashlib
ROOT=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(ROOT/'fresh_sim'/'.pdf_runtime'))
import fitz
OUT=ROOT/'fresh_sim'/'research'/'graph_validation';(OUT/'rendered').mkdir(exist_ok=True)
items=[('gaas','Full band Monte Carlo modeling of impact ionization,.pdf'),('inas','Impact_Ionization_in_InAs_Electron_Avalanche_Photodiodes.pdf'),('review','Nonlocal impact ionization and avalanche multiplication.pdf'),('ganI','Theory of high field carrier transport and impact ionization in wurtzite GaN. Part I- A full band Monte Carlo model.pdf'),('ganII','Theory of high field carrier transport and impact ionization in wurtzite GaN. Part II- Application to avalanche photodetectors.pdf')]
manifest=[]
for key,name in items:
 source=ROOT/'로직참고용'/name;doc=fitz.open(source);pages=[]
 for index,page in enumerate(doc):
  text=page.get_text(sort=False)
  matches=list(re.finditer(r'(?m)^\s*(?:FIG\.|Figure|Fig\.)\s*(\d+)\.',text))
  captions=[{'number':int(m.group(1)),'text_excerpt':text[m.start():m.start()+1600]} for m in matches]
  row={'pdf_page':index+1,'captions':captions,'text':text,'blocks':page.get_text('blocks')}
  if captions:
   fn=f'{key}-p{index+1:02}.png';page.get_pixmap(matrix=fitz.Matrix(1.4,1.4),alpha=False).save(OUT/'rendered'/fn);row['rendered']='rendered/'+fn
  pages.append(row)
 data={'id':key,'source':name,'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'page_count':len(doc),'pages':pages}
 (OUT/f'{key}_source.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
 manifest.append({'id':key,'source':name,'sha256':data['sha256'],'page_count':len(doc),'figure_pages':[p['pdf_page'] for p in pages if p['captions']],'figure_numbers':sorted(set(c['number'] for p in pages for c in p['captions']))})
 print(key,manifest[-1]['figure_pages'],manifest[-1]['figure_numbers'])
(OUT/'source_render_manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
