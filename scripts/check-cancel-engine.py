"""Integration check: cancel an actual CP2K process while polling its status."""
import json
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://127.0.0.1:8765'


def request(path, body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['X-QD-Token'] = token
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(BASE+path, data=data, headers=headers), timeout=20) as r:
        return json.load(r)


token = request('/api/session')['token']
c = json.loads((ROOT/'tmp/geoopt-smoke/config.json').read_text())
c.update(run_type='ENERGY', nlumo=2)
payload = {'name': 'CANCELLATION engine verification only',
           'xyz': (ROOT/'tmp/pipeline-real-water/structure.xyz').read_text(),
           'config': c, 'threads': 2, 'timeout_seconds': 90}
job = request('/api/jobs', payload, token)['id']
for _ in range(50):
    state = request('/api/jobs/'+job)
    if state['stage'] == 'electronic' and state.get('log_tail'):
        break
    time.sleep(.1)
request('/api/jobs/'+job+'/cancel', {}, token)
for _ in range(100):
    state = request('/api/jobs/'+job)
    if state['status'] != 'running':
        break
    time.sleep(.1)
assert state['status'] == 'cancelled', state
assert not (ROOT/'output/dft/jobs'/job/'result.json').exists()
print('PASS: actual CP2K process cancellation and persistent cancelled state', job)
