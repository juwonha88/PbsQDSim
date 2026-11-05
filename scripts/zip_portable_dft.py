"""Archive the reviewable portable folder, excluding caches and execution jobs."""
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT/'output/portable/QD-DFT'
target = folder.parent/'QD-DFT-Windows-x64.zip'
count = 0
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as z:
    for file in sorted(folder.rglob('*')):
        relative = file.relative_to(folder)
        if not file.is_file() or '__pycache__' in relative.parts or relative.parts[:3] == ('output', 'dft', 'jobs'):
            continue
        z.write(file, Path('QD-DFT')/relative)
        count += 1
h = hashlib.sha256()
with target.open('rb') as f:
    for chunk in iter(lambda: f.read(1024*1024), b''):
        h.update(chunk)
report = {'file': target.name, 'files': count, 'size_bytes': target.stat().st_size, 'sha256': h.hexdigest()}
target.with_suffix('.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report))
