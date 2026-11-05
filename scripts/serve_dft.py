"""Launch the local DFT UI and API together; no remote hosting."""
import argparse
import socket
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'backend'))
from app.dft_server import app

p = argparse.ArgumentParser()
p.add_argument('--port', type=int, default=8765)
p.add_argument('--no-browser', action='store_true')
args = p.parse_args()
sock = socket.socket()
try:
    sock.bind(('127.0.0.1', args.port))
except OSError:
    sock.bind(('127.0.0.1', 0))
port = sock.getsockname()[1]
url = f'http://127.0.0.1:{port}/'
print(f'QD DFT: {url}\nClose this terminal to stop the local service.', flush=True)
if not args.no_browser:
    threading.Timer(1.5, webbrowser.open, args=(url,)).start()
try:
    uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=port, log_level='warning')).run(sockets=[sock])
finally:
    for event in list(app.state.cancel_events.values()):
        event.set()
    for worker in list(app.state.workers.values()):
        worker.join(timeout=7)
    sock.close()
