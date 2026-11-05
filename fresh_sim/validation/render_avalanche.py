from pathlib import Path
import fitz
root = Path(__file__).resolve().parents[2]
source = root / '검증용 논문과 데이터' / 'avalanch effect, pbs qd, nature elec (2).pdf'
out = root / 'fresh_sim' / 'validation' / 'rendered'
out.mkdir(parents=True, exist_ok=True)
doc = fitz.open(source)
for number in (9,10,14,15,37,38):
    page = doc[number-1]
    pix = page.get_pixmap(matrix=fitz.Matrix(3,3), alpha=False)
    filename=out/f'supplement-p{number:02}.png'
    pix.save(filename)
    print(filename)
