"""Read plotted vertices at 1550/1600 nm from slide 1. Standard library only.
Calibrations below are from the actual axis ticks; each graph has its own EQE scale.
Usage: python scripts/read_eqe_slide.py "path/to/deck.pptx"
"""
import json
import struct
import sys
import zipfile

red = {0x030387: -20, 0x0505CB: -15, 0x6F6FFB: -10, 0xC1C1FD: -5}
purple = {0x620031: -20, 0x930049: -15, 0xFF3C9D: -10, 0xFF75BA: -5, 0xFFB0D8: -1}
# x origin at 1000 nm, tick at 1800 nm; y origin at zero, top labelled tick.
panels = [(2, red, 2215, 6350, 3733, 780, 600),
          (3, red, 2215, 6350, 3733, 553, 600),
          (4, purple, 2287, 6422, 3685, 814, 150)]
with zipfile.ZipFile(sys.argv[1]) as deck:
    for index, colors, xmin, xmax, yzero, ymax, top in panels:
        data = deck.read(f"ppt/media/image{index}.emf")
        color = None
        offset = 0
        rows = []
        while offset < len(data):
            kind, size = struct.unpack_from("<II", data, offset)
            if size < 8 or offset + size > len(data):
                raise ValueError("Malformed EMF record")
            if kind == 38:
                color, = struct.unpack_from("<I", data, offset + 24)
            if kind == 87 and color in colors:
                count, = struct.unpack_from("<I", data, offset + 24)
                if count == 96:
                    points = list(struct.iter_unpack("<hh", data[offset+28:offset+28+4*count]))
                    row = [colors[color]]
                    for wavelength in (1550, 1600):
                        x = xmin + (wavelength - 1000) * (xmax - xmin) / 800
                        px, py = min(points, key=lambda pt: abs(pt[0]-x))
                        if abs(px-x) > 1:
                            raise ValueError("Missing expected wavelength vertex")
                        row.append(round((yzero-py)*top/(yzero-ymax), 2))
                    rows.append(row)
            offset += size
        if len(rows) != len(colors) or len(set(row[0] for row in rows)) != len(colors):
            raise ValueError("Series count mismatch")
        print(index, json.dumps(sorted(rows)))
