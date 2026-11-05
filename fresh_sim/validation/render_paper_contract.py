"""Render only authorized validation papers for independent visual audit."""
from pathlib import Path
import json
import fitz

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / '검증용 논문과 데이터'
OUTPUT = Path(__file__).resolve().parent / 'rendered'
OUTPUT.mkdir(exist_ok=True)
manifest = []
for name, tag, numbers in [
    ('avalanch effect, pbs qd, nature elec (2).pdf', 'supplement', [9, 10, 14, 31, 32, 33, 34, 35, 36]),
    ('어발란치 (2).pdf', 'main', [5]),
]:
    with fitz.open(SOURCE / name) as doc:
        for number in numbers:
            page = doc[number - 1]
            image_path = OUTPUT / f'{tag}-p{number:02d}.png'
            page.get_pixmap(matrix=fitz.Matrix(1.8, 1.8), alpha=False).save(image_path)
            text_path = OUTPUT / f'{tag}-p{number:02d}.txt'
            text_path.write_text(page.get_text(sort=True), encoding='utf-8')
            manifest.append({'source': name, 'pdf_page': number, 'png': image_path.name, 'text': text_path.name})
(OUTPUT / 'render_manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'rendered_pages': len(manifest), 'output': str(OUTPUT)}, ensure_ascii=False))
