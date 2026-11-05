"""Source crops for the comparison document; no simulated data or fitting."""
import json
from pathlib import Path
import pymupdf
HERE=Path(__file__).resolve().parent;ROOT=HERE.parents[1]
m=json.loads((ROOT/'research/paper_example_manifest.json').read_text(encoding='utf8'))
definitions={
 'partII':[(9,[43,44,300,306],'gan_partII/original_fig7.png'),(3,[310,68,568,302],'gan_partII/original_fig1_field.png')],
 'inas':[(6,[310,62,570,309],'inas/original_fig9.png'),(7,[35,57,296,285],'inas/original_fig10.png'),(5,[300,60,560,300],'inas/original_fig7.png')]
}
for key,rows in definitions.items():
 doc=pymupdf.open(ROOT.parent/m['sources'][key]['file'])
 for page,box,target in rows:
  doc[page-1].get_pixmap(matrix=pymupdf.Matrix(2.5,2.5),clip=pymupdf.Rect(box)).save(HERE/target)
print('Source crops ready')
