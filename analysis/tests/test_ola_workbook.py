"""Check all embedded OLA measurements against the unchanged XLSX numeric cells."""
import json
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pytest

ROOT = Path(__file__).resolve().parents[2]


def test_embedded_measurements_match_original_cells():
    with ZipFile(ROOT / "시뮬용 EQE 데이터 (2).xlsx") as workbook:
        sheet = ET.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    source = {}
    for row in sheet.findall("s:sheetData/s:row", ns):
        if int(row.attrib["r"]) < 3:
            continue
        cells = {}
        for cell in row.findall("s:c", ns):
            value = cell.find("s:v", ns)
            if cell.attrib.get("t", "n") == "n" and value is not None:
                cells[cell.attrib["r"].rstrip("0123456789")] = float(value.text)
        if "E" in cells and any(key in cells for key in "ABCD"):
            source[cells["E"]] = [cells.get(key) for key in "ABDC"]
    embedded = json.loads((ROOT / "frontend/src/data/ola-measured.json").read_text(encoding="utf-8"))
    assert embedded["voltages"] == [-5, -10, -15, -20]
    assert len(embedded["rows"]) == len(source) == 100
    assert all(record["values"] == source[record["wavelength"]] for record in embedded["rows"])
    assert not any(record["wavelength"] == 1030 for record in embedded["rows"])
    assert source[1650][3] == pytest.approx(63.55744)
    assert source[1650][1] == pytest.approx(22.70857)
