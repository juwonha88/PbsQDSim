"""Read-only extraction of corrected workbook into application data."""
import hashlib
import json
import math
import re
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / "시뮬용 EQE 데이터 (2).xlsx"
sheet = openpyxl.load_workbook(path, data_only=True)["Sheet1"]
assert sheet["A1"].value == "OLA"
assert sheet["E2"].value == "파장"
header_voltages = []
for column in range(1, 5):
    label = str(sheet.cell(2, column).value)
    number = re.search(r"\d+(?:\.\d+)?", label)
    if not number or not ("마이너스" in label or "-" in label):
        raise ValueError(f"Unrecognized voltage header: {label}")
    header_voltages.append(-float(number.group()))
assert set(header_voltages) == {-5, -10, -15, -20}
order = sorted(range(4), key=lambda i: abs(header_voltages[i]))
voltages = [header_voltages[i] for i in order]
rows, empty_wavelength_rows, source_rows, missing_wavelength_rows = [], [], [], []
for index in range(3, sheet.max_row + 1):
    wavelength = sheet.cell(index, 5).value
    values = [sheet.cell(index, col).value for col in range(1, 5)]
    numeric = [isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in values]
    if not any(numeric):
        if isinstance(wavelength, (int, float)):
            empty_wavelength_rows.append(index)
        continue
    if not isinstance(wavelength, (int, float)) or not math.isfinite(wavelength) or wavelength <= 0:
        missing_wavelength_rows.append(index)
        continue
    cleaned = [v if ok else None for v, ok in zip(values, numeric)]
    rows.append({"wavelength": wavelength, "values": [cleaned[i] for i in order]})
    source_rows.append(index)
rows.sort(key=lambda r: r["wavelength"])
assert len(rows) == 100
assert len({r["wavelength"] for r in rows}) == len(rows)
assert rows[0]["wavelength"] == 800 and rows[-1]["wavelength"] == 1800
assert all(rows[i + 1]["wavelength"] - rows[i]["wavelength"] in (10, 20) for i in range(len(rows) - 1))
assert missing_wavelength_rows == [80]
dataset = {"key": "ola-measured", "name": "OLA", "quality": "측정 데이터", "voltages": voltages, "rows": rows}
(ROOT / "frontend/src/data/ola-measured.json").write_text(json.dumps(dataset, ensure_ascii=False, indent=2), encoding="utf-8")
target = next(r for r in rows if r["wavelength"] == 1650)
audit = {
    "source": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    "sheet": "Sheet1", "voltage_cells": "A2:D2", "data_range": "A3:E103",
    "source_rows": source_rows, "wavelength_only_rows_omitted": empty_wavelength_rows, "missing_wavelength_rows_omitted": missing_wavelength_rows,
    "points": len(rows), "columns": {**{chr(65 + i): v for i, v in enumerate(header_voltages)}, "E": "wavelength_nm"},
    "transforms": ["Sort ascending wavelength with all voltage columns kept on the same row", "Treat -- or blank as missing, never zero", "Exclude rows without any numeric EQE", "Exclude row 80: numeric EQE but wavelength is --; do not infer 1030nm", "No interpolation, normalization, smoothing or image values"],
    "target_1650_nm": {"values": target["values"], "ratio_minus20_over_minus10": target["values"][3] / target["values"][1]},
}
(ROOT / "analysis/ola_workbook_import.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"points": len(rows), "range_nm": [800, 1800], "header_voltages": header_voltages, "target_1650": audit["target_1650_nm"]}, ensure_ascii=True))
