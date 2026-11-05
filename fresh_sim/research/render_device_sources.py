"""Render the authorized logic-reference pages used by device_contract.md."""
from pathlib import Path
import json
import fitz

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / '로직참고용'
OUTPUT = Path(__file__).resolve().parent / 'device_source_rendered'
OUTPUT.mkdir(exist_ok=True)
manifest = []
for pattern, tag, pages in [
    ('Theory*Part II*.pdf', 'partII', [3, 4]),
    ('Nonlocal*.pdf', 'review', [3, 11, 12]),
]:
    names = list(SOURCE.glob(pattern))
    if len(names) != 1:
        raise RuntimeError(f'Expected exactly one source matching {pattern}, got {len(names)}')
    with fitz.open(names[0]) as doc:
        for number in pages:
            page = doc[number - 1]
            png = OUTPUT / f'{tag}-p{number:02d}.png'
            txt = OUTPUT / f'{tag}-p{number:02d}.txt'
            page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0), alpha=False).save(png)
            txt.write_text(page.get_text(sort=True), encoding='utf-8')
            manifest.append({'source': names[0].name, 'pdf_page_1_based': number, 'png': png.name, 'text': txt.name})
(OUTPUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'rendered': len(manifest), 'output': str(OUTPUT)}, ensure_ascii=False))
