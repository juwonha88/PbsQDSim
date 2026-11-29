from pathlib import Path
import argparse
import csv
import hashlib
import json
import re
import zlib

import numpy as np
from PIL import Image
from scipy.ndimage import find_objects, label


OUT = Path(__file__).resolve().parent
SI = OUT.parents[2] / '검증용 논문과 데이터' / 'avalanch effect, pbs qd, nature elec (2).pdf'
SHA256 = '1e763da450af0dd95464c4c4a03c568a3eec74b76217938ed9355b0612d42d10'


def embedded_figure():
    data = SI.read_bytes()
    assert hashlib.sha256(data).hexdigest() == SHA256
    # PDF page 14 (printed 13), /Image90 in object 48, lossless RGB.
    obj = re.search(rb'\b48 0 obj\b([\s\S]*?)endobj', data)[1]
    start = re.search(rb'stream\r?\n', obj).end()
    image = Image.frombytes('RGB', (1579, 646), zlib.decompress(obj[start:obj.rfind(b'endstream')]))
    return np.asarray(image).astype(np.int16)


def masks(rgb):
    r, g, b = rgb.transpose(2, 0, 1)
    return {'electron': (r < 135) & (g > 100) & (g-r > 22) & (b-r > 22) & (abs(g-b) < 35),
            'hole': (r > 140) & (g < 120) & (b < 120)}


def current_input():
    # Crop to panel a before finding any curve pixels.
    color = masks(embedded_figure()[:, :800])
    x0, x25 = 145, 790.5
    y0, y14 = 506.5, 90.5
    units_per_pixel = 14 / (y0-y14)
    voltage_to_x = lambda v: x0 + v*(x25-x0)/25
    x_to_voltage = lambda x: 25*(x-x0)/(x25-x0)
    specs = {'electron': [(4,501),(5,501),(6,498),(7,496),(8,493),(9,487),(10,481),
                           (12,462),(14,434),(16,392),(18,330),(20,258),(22,189),(24,135),(25,111)],
             'hole': [(4,495),(6,494),(8,495),(10,493),(12,492),(14,487),(16,482),(18,477),
                      (20,469),(22,459),(24,448),(25,442)]}
    data, dash_records = [], []
    for carrier, mask in color.items():
        sub = mask[425:515, 147:790] if carrier == 'hole' else mask[100:535, 147:790]
        y_offset = 425 if carrier == 'hole' else 100
        components, _ = label(sub, np.ones((3,3)))
        nodes = []
        for i, (yy, xx) in enumerate(find_objects(components), 1):
            x = (xx.start + xx.stop - 1)/2 + 147
            v = x_to_voltage(x)
            if not (13 <= xx.stop-xx.start <= 16 and (1.5 < v < 24.9 if carrier == 'hole' else 9 < v < 24.5)):
                continue
            pix = np.where(components[yy,xx] == i)[0] + yy.start + y_offset
            y = float(np.median(pix))
            if ((carrier == 'hole' and 491 < y < 510) or
                    (carrier == 'electron' and 409 < y < 500)):
                nodes.append((v, y))
        nodes.sort()
        assert len(nodes) == (19 if carrier == 'hole' else 13), nodes
        dv, dy = np.array(nodes).T
        slope_low, intercept_low = np.polyfit(dv[:4], dy[:4], 1)
        slope_hi, intercept_hi = np.polyfit(dv[-3:], dy[-3:], 1)
        for v, y in nodes:
            dash_records.append({'carrier':carrier, 'reverse_bias_V':v, 'dark_center_y_px':y,
                                 'abs_dark_mA_cm2':(y0-y)*units_per_pixel})
        av, ay = np.array(specs[carrier]).T
        for v in range(4,26):
            x = min(787, round(voltage_to_x(v)))
            y_hint = np.interp(v, av, ay)
            # Hints locate the solid line; they are never returned as the sampled value.
            low, high = round(y_hint)-9, round(y_hint)+10
            py, px = np.where(mask[low:high, x-2:x+3]); py = py+low
            assert len(py) >= 4, (carrier, v, x, y_hint)
            light_y = float(np.median(py))
            if v < dv[0]:
                dark_y = slope_low*v + intercept_low
                dark_method = 'low_bias_linear_extrapolation' if carrier == 'electron' else 'low_bias_extension'
            elif v > dv[-1]:
                dark_y = slope_hi*v + intercept_hi
                dark_method = 'last_three_dashes_linear_extrapolation'
            else:
                dark_y = np.interp(v, dv, dy)
                dark_method = 'linear_between_dashes'
            data.append({'carrier':carrier, 'reverse_bias_V':v, 'light_center_y_px':light_y,
                         'dark_center_y_px':float(dark_y), 'abs_light_mA_cm2':(y0-light_y)*units_per_pixel,
                         'abs_dark_mA_cm2':max(0.,(y0-dark_y)*units_per_pixel), 'dark_method':dark_method})
    manifest = {'source': 'Kim et al. DOI 10.1038/s41565-024-01831-x, SI Fig. 6a, PDF p. 14',
                'source_sha256':SHA256, 'object':48, 'axis_pixels':{'x0':x0,'x25':x25,'y0':y0,'y_abs14':y14},
                'thickness_nm':585, 'thickness_source':'SI Fig. 1 / Table 3, applied as a common effective width to Fig. 6 test devices; Fig. 6 does not separately give their active thickness',
                'wavelength_nm':940, 'wavelength_source':'SI Fig. 6a caption', 'current_rows':data}
    (OUT/'simulation_inputs.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    write_csv('figS6a_digitized_input.csv', data)
    write_csv('figS6a_dark_dash_coordinates.csv', dash_records)


def comparison_output():
    # Panel b is visited only after model results exist.
    assert (OUT/'model_runs.json').is_file(), 'Run the simulation first.'
    color = masks(embedded_figure()[:, 910:])
    data = []
    for carrier, mask in color.items():
        x0, x25, y0, y40 = 916, 1552, 533.5, 59.5
        for v in range(10,26):
            x_abs = min(1549, round(x0+(x25-x0)*v/25))
            x = x_abs-910
            py = np.where(mask[145:535, x-2:x+3] if v < 23 else mask[59:535,x-2:x+3])[0]
            y = float(np.median(py)) + (145 if v < 23 else 59)
            if not len(py) or not np.isfinite(y):
                raise ValueError((carrier,v))
            data.append({'carrier':carrier,'reverse_bias_V':v,'reported_M_digitized':40*(y0-y)/(y0-y40),
                         'source':'SI Fig. 6b, digitized, output comparison only'})
    write_csv('figS6b_reported_comparison_only.csv', data)


def write_csv(name, records):
    with (OUT/name).open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(records[0]))
        writer.writeheader()
        writer.writerows(records)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('role', choices=['input', 'comparison'])
    args = parser.parse_args()
    if args.role == 'input':
        current_input()
    else:
        comparison_output()
