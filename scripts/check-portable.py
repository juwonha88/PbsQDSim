"""Run the shipped interpreter/API in an environment without installed Python paths."""
import json
import os
import re
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT/'output/portable/QD-DFT'
python = folder/'runtime/python/python.exe'
env = {k: v for k, v in os.environ.items() if k not in ('PYTHONHOME', 'PYTHONPATH', 'CP2K_EXECUTABLE', 'CP2K_DATA_DIR')}
env['PATH'] = os.environ.get('SystemRoot', r'C:\Windows')+'\\System32'
process = subprocess.Popen([str(python), 'scripts/serve_dft.py', '--no-browser', '--port', '0'], cwd=folder,
                           env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
try:
    line = process.stdout.readline()
    match = re.search(r'http://127\.0\.0\.1:\d+', line)
    assert match, line
    url = match[0]
    for _ in range(100):
        try:
            with urllib.request.urlopen(url+'/api/session', timeout=1) as r:
                session = json.load(r)
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Portable server unavailable')
    assert session['engine_available']
    data = json.dumps({'label': 'portable EDT validation', 'smiles': 'SCCS', 'charge': 0,
                       'anchor': 1, 'direction': 2}).encode()
    with urllib.request.urlopen(urllib.request.Request(url+'/api/ligands', data=data,
            headers={'Content-Type': 'application/json', 'X-QD-Token': session['token']}), timeout=30) as r:
        ligand = json.load(r)
    assert ligand['formula'] == 'C2H6S2' and len(ligand['atoms']) == 10
    engine = folder/'tools/dft/cp2k-2025.2.x64/bin/cp2k.ssmp.exe'
    version = subprocess.run([str(engine), '--version'], env=env, capture_output=True, text=True, check=True)
    assert 'CP2K version 2025.2' in version.stdout
    print('PASS: embedded Python, local API, RDKit generation and CP2K version with system Python absent from PATH')
finally:
    process.terminate()
    process.wait(timeout=10)
