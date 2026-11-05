"""Read-only inventory of the four authorized source-data workbooks; no workbook edits."""
from pathlib import Path
import json,hashlib
import openpyxl
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
SRC=ROOT.parent/'검증용 논문과 데이터'
HERE.mkdir(exist_ok=True)
manifest=[]
for p in sorted(SRC.glob('*.xlsx')):
 wb=openpyxl.load_workbook(p,data_only=False,read_only=True);cached=openpyxl.load_workbook(p,data_only=True,read_only=True)
 sheets=[];data={}
 for ws in wb:
  cells=[];text=[]
  for row in ws:
   for c in row:
    if c.value is None:continue
    v=c.value;entry={'cell':c.coordinate,'value':v}
    if c.data_type=='f':entry['cached']=cached[ws.title][c.coordinate].value
    cells.append(entry)
    if isinstance(v,str) and c.data_type!='f':text.append({'cell':c.coordinate,'text':v})
  data[ws.title]=cells;sheets.append({'name':ws.title,'rows':ws.max_row,'columns':ws.max_column,'nonempty':len(cells),'text':text,'firstRows':[[c.value for c in row]for row in ws.iter_rows(min_row=1,max_row=min(ws.max_row,8))]})
 result={'file':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sheets':sheets}
 ident=p.name.split('_')[3]
 (HERE/(ident+'-cells.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2,default=str),encoding='utf8')
 manifest.append(result);wb.close();cached.close()
(HERE/'workbooks.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2,default=str),encoding='utf8')
print(json.dumps([{'file':r['file'],'sheets':[{'name':s['name'],'shape':[s['rows'],s['columns']],'text':s['text'][:32],'firstRows':s['firstRows'][:4]}for s in r['sheets']]}for r in manifest],ensure_ascii=True,indent=2,default=str))
