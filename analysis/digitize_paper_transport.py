"""Digitize explicitly calibrated raster plots from the supplied SI.

Pixel sensitivities are not statistical confidence intervals. No extrapolation.
"""
import csv
import hashlib
import json
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'avalanch effect, pbs qd, nature elec.pdf'
OUT = ROOT / 'output/reference-data'
TMP = ROOT / 'tmp/paper-reproduction'
OUT.mkdir(parents=True, exist_ok=True)
TMP.mkdir(parents=True, exist_ok=True)
doc = pymupdf.open(SOURCE)


def image_at(page):
    info = doc[page-1].get_images()
    assert len(info) == 1
    data = doc.extract_image(info[0][0])
    target = TMP / f'si-{page}-image-0.{data["ext"]}'
    target.write_bytes(data['image'])
    return np.asarray(Image.open(target).convert('RGB')).astype(float)


def color_mask(image, kind):
    r, g, b = image[..., 0], image[..., 1], image[..., 2]
    if kind == 'black':
        return (r < 110) & (g < 110) & (b < 110)
    if kind == 'red':
        return (r > 150) & (r > g*1.6) & (r > b*1.6)
    if kind == 'teal':
        return (g > 90) & (g > r*1.4) & (b > r*1.3) & (b > 70)
    if kind == 'yellow':
        return (r > 150) & (g > 120) & (b < 120) & (r > b*1.5)
    if kind == 'blue':
        return (b > 140) & (b > r*1.4) & (b > g*1.15)
    raise ValueError(kind)


def trace_y(mask, px, box):
    x0, y0, x1, y1 = box
    left, right = max(x0+3, round(px)-2), min(x1-2, round(px)+3)
    ys, _ = np.where(mask[y0+3:y1-2, left:right])
    return None if len(ys) == 0 else float(np.median(ys)+y0+3)


def mapping(anchors):
    # Anchors are (physical coordinate, image pixel).
    slope, intercept = np.polyfit(*np.array(anchors).T, 1)
    return float(slope), float(intercept)


im6 = image_at(14)
box6 = [915, 60, 1552, 534]
me_mask, mh_mask = color_mask(im6, 'teal'), color_mask(im6, 'red')
pairs = []
for v in [*np.arange(18, 24.501, .5), 24.9]:
    px = 915+v/25*(1552-915)
    ye, yh = trace_y(me_mask, px, box6), trace_y(mh_mask, px, box6)
    if ye is None or yh is None:
        continue
    me, mh = (534-ye)/474*40, (534-yh)/474*40
    sensitivity = 2/474*40
    pairs.append({'v': float(v), 'me': me, 'mh': mh, 'pixelX': px, 'pixelYe': ye,
                  'pixelYh': yh, 'sensitivityM': sensitivity,
                  'eligible': me > 1+2*sensitivity and mh > 1+2*sensitivity})

im17 = image_at(37)
settings = [
    {'name': 'EthaneDT', 'color': 'red', 'box': [147, 127, 405, 317],
     'x': [(0,147),(5,211.5),(10,275.5),(15,340.5),(20,405)],
     'y': [(-5,127),(-4,153),(-3,179),(-2,205),(-1,231),(0,257),(1,283),(2,309)],
     'voltages': list(np.arange(1,19.51,.5))},
    {'name': 'PropaneDT', 'color': 'yellow', 'box': [795, 124, 1053, 314],
     'x': [(5,839.5),(10,895.5),(15,950.5),(20,1006.5)],
     'y': [(-1,155.5),(0,200.5),(1,245),(2,289.5)],
     'voltages': list(np.arange(2,23.01,.5))},
    {'name': 'PentaneDT', 'color': 'blue', 'box': [154, 611, 396, 789],
     'x': [(0,154),(5,188.5),(10,223),(15,257.5),(20,292.5),(25,327),(30,361.5),(35,396)],
     'y': [(-5,611),(-4,636.5),(-3,662.5),(-2,688),(-1,714),(0,739.5),(1,765.5)],
     'voltages': list(np.arange(1,34.01,1))},
    {'name': 'OctaneDT', 'color': 'teal', 'box': [802, 592, 1086, 802],
     'x': [(0,802),(10,858.5),(20,915.5),(30,972.5),(40,1028.5),(50,1085.5)],
     'y': [(-6,592.5),(-5,630),(-4,667),(-3,705),(-2,742),(-1,779)],
     'voltages': list(np.arange(1,49.01,1))}
]
jv = []
for setting in settings:
    sx, ix = mapping(setting['x'])
    sy, iy = mapping(setting['y'])
    dark_mask, light_mask = color_mask(im17, 'black'), color_mask(im17, setting['color'])
    rows = []
    for v in setting['voltages']:
        px = sx*v+ix
        yd, yl = trace_y(dark_mask, px, setting['box']), trace_y(light_mask, px, setting['box'])
        if yd is None or yl is None:
            continue
        # Original plot is negative current density in mA/cm2; inset is log10(abs J).
        dark, light = -10**((yd-iy)/sy)*1e-3, -10**((yl-iy)/sy)*1e-3
        if abs(light) <= abs(dark):
            continue
        factor = 10**(2/abs(sy))
        rows.append({'v': -float(v), 'dark': dark, 'light': light,
                     'pixelX': px, 'pixelYdark': yd, 'pixelYlight': yl,
                     'sensitivityFactor': factor})
    jv.append({'name': setting['name'], 'status': 'PDF raster approximation', 'rows': rows,
               'calibration': setting, 'sensitivityPixels': 2})

result = {'schema': 'paper-transport-v1', 'doi': '10.1038/s41565-024-01831-x',
          'source': SOURCE.name, 'sha256': hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
          'status': 'digitized_approximation_not_original_numeric_measurements',
          'conditions': {'nominalWidthNm': 585, 'wavelengthNm': 940,
                         'irradianceWcm2': 24e-6, 'tpcTemperatureK': 298,
                         'tpcPulseUs': 15, 'illuminationAreaCm2': .15},
          'pairs': pairs, 'jv': jv,
          'reportedEndpoint': {'v': 25, 'me': 39, 'mh': 3,
                               'status': 'approximate_values_stated_in_SI_text_not_digitized_endpoint'},
          'pairCalibration': {'box': box6, 'voltageRange': [0,25], 'multiplicationRange': [0,40],
                              'sensitivityPixels': 2},
          'cautions': ['585 nm is the nominal main device width; Fig S6 carrier-selective added layer thickness is not specified.',
                       'Pixel sensitivity is not a confidence interval.',
                       'Illumination area is not automatically the electrical active area.',
                       'Incident photons are not identical to free-carrier generation.',
                       'Near-unity Mp points are excluded from coefficient extraction.',
                       'J-V and carrier-selective multiplication are different device configurations.']}
(ROOT/'frontend/src/data/paper-transport.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
(OUT/'paper-transport-digitization.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
with (OUT/'paper-S6-multiplication-approx.csv').open('w',newline='',encoding='utf-8-sig') as stream:
    writer=csv.writer(stream);writer.writerow(['V','Mn','Mp','sensitivity_M','eligible'])
    writer.writerows([[r['v'],r['me'],r['mh'],r['sensitivityM'],int(r['eligible'])] for r in pairs])
for case in jv:
    with (OUT/f'paper-S17-{case["name"]}-JV-approx.csv').open('w',newline='',encoding='utf-8-sig') as stream:
        writer=csv.writer(stream);writer.writerow(['V','Jdark','Jlight'])
        writer.writerows([[r['v'],r['dark'],r['light']] for r in case['rows']])
print(json.dumps({'pairs':len(pairs),'eligible':sum(r['eligible'] for r in pairs),
                  'lastPair':pairs[-1], 'jvRows':{r['name']:len(r['rows']) for r in jv}},indent=2))
