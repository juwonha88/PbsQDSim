"""Read supplied paper source-data workbooks; preserve provenance and units."""
import csv
import hashlib
import json
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/reference-data'
OUT.mkdir(parents=True, exist_ok=True)
catalog = []
books = {}
for path in sorted(ROOT.glob('41565*.xlsx')):
    workbook = openpyxl.load_workbook(path, data_only=True, read_only=True)
    number = next(n for n in (2, 3, 4, 5) if f'MOESM{n}_' in path.name)
    books[number] = workbook
    entry = {'file': path.name, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
             'origin': 'published_reference_not_client_sample', 'sheets': []}
    for sheet in workbook:
        rows = [(i, list(row)) for i, row in enumerate(sheet.values, 1) if any(v is not None for v in row)]
        csv_path = OUT / f'paper-{number}-{sheet.title.replace(" ", "_")}.csv'
        with csv_path.open('w', newline='', encoding='utf-8-sig') as stream:
            writer = csv.writer(stream)
            writer.writerow(['source_row', *[f'column_{i+1}' for i in range(sheet.max_column)]])
            writer.writerows([[i, *values] for i, values in rows])
        entry['sheets'].append({'name': sheet.title, 'nonempty_rows': len(rows),
                                'columns': sheet.max_column, 'headers': rows[:4], 'csv': csv_path.name})
    catalog.append(entry)

dark = [{'voltage': float(r[1]), 'activationEv': float(r[2]), 'currentA': float(r[3])}
        for r in list(books[2]['Fig1b'].values)[1:] if isinstance(r[1], (int, float))]
mobility = [{'spacingNm': r[1], 'noiseNa': r[2], 'detectivity': r[3], 'mobilityCm2Vs': r[4]}
            for r in list(books[5]['Fig4b'].values)[1:]]
gain = [{'spacingNm': r[1], 'gain': r[2], 'detectivity': r[3], 'bandwidthHz': r[4]}
        for r in list(books[5]['Fig4c'].values)[1:]]
raw_response = list(books[5]['Fig4a'].values)[2:]
responses = []
for name, column in [('EthaneDT', 1), ('PropaneDT', 3), ('PentaneDT', 5), ('OctaneDT', 7)]:
    rows = [{'timeUs': r[column]*1e6, 'normalizedPercent': r[column+1]}
            for r in raw_response if isinstance(r[column], (int, float)) and isinstance(r[column+1], (int, float))]
    # Display downsampling only. Full rows remain in the exported CSV files.
    stride = max(1, len(rows)//600)
    shown = rows[::stride]
    if shown[-1] != rows[-1]:
        shown.append(rows[-1])
    responses.append({'name': name, 'fullRows': len(rows), 'displayStride': stride, 'rows': shown})
dataset = {'origin': 'published_reference_not_client_sample',
           'doi': '10.1038/s41565-024-01831-x', 'dark': dark, 'mobility': mobility,
           'gain': gain, 'responses': responses,
           'notes': 'Current is A, not current density. Normalized response is %, not absolute photocurrent. Do not combine with client EQE as one sample.'}
(ROOT / 'frontend/src/data/paper-reference.json').write_text(json.dumps(dataset, ensure_ascii=False, indent=2), encoding='utf-8')
(OUT / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2, default=str), encoding='utf-8')
print(json.dumps({'workbooks': len(catalog), 'sheets': sum(len(c['sheets']) for c in catalog),
                  'dark_points': len(dark), 'response_points': [r['fullRows'] for r in responses]}, indent=2))
