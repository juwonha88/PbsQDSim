"""Loopback-only DFT service. UI execution uses validated config, never browser shell commands."""
from __future__ import annotations

import io
import json
import os
import re
import secrets
import sys
import tempfile
import threading
import time
import uuid
import zipfile
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'analysis'))
from dft_pipeline import atomic_json, execute_pipeline
from dft_workflow import DATA, ENGINE, prepare
from generate_ligands import generate


class JobRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    xyz: str = Field(max_length=8_000_000)
    config: dict
    manifest: dict = Field(default_factory=dict)
    threads: int = Field(default=2, ge=1, le=64)
    timeout_seconds: int = Field(default=3600, ge=1, le=86400)


class LigandRequest(BaseModel):
    smiles: str = Field(min_length=1, max_length=2000)
    label: str = Field(min_length=1, max_length=120)
    charge: int = Field(ge=-20, le=20)
    anchor: int = Field(ge=1, le=2000)
    direction: int = Field(ge=1, le=2000)


def create_app(job_root=None, executor=execute_pipeline, local_limit=None):
    app = FastAPI(title='QD DFT local engine', docs_url=None, redoc_url=None)
    root = Path(job_root or ROOT/'output/dft/jobs').resolve()
    root.mkdir(parents=True, exist_ok=True)
    token = secrets.token_urlsafe(32)
    limit = local_limit or int(os.environ.get('QD_LOCAL_MAX_BASIS', '12000'))
    lock, active, cancellation, workers = threading.Lock(), {}, {}, {}
    for path in root.glob('*/state.json'):
        try:
            state = json.loads(path.read_text(encoding='utf-8'))
            if state.get('status') == 'running':
                last_stage = state.get('stages', {}).get(state.get('stage'), {})
                state.update(status=last_stage['status'] if last_stage.get('status') in ('cancelled', 'timeout', 'failed') else 'interrupted', error='Local service restarted; job was not resumed automatically')
                atomic_json(path, state)
        except (ValueError, OSError):
            continue

    @app.middleware('http')
    async def guard(request: Request, call_next):
        host = request.headers.get('host', '').split(':')[0]
        if host not in ('127.0.0.1', 'localhost', 'testserver'):
            return Response('Loopback host required', 403)
        if request.method != 'GET':
            if not secrets.compare_digest(request.headers.get('x-qd-token', ''), token):
                return Response('Invalid local session token', 403)
            origin = request.headers.get('origin')
            if origin and origin != f'{request.url.scheme}://{request.headers.get("host")}':
                return Response('Same origin required', 403)
            if int(request.headers.get('content-length', '0')) > 12_000_000:
                return Response('Payload too large', 413)
        return await call_next(request)

    @app.get('/')
    def index():
        return FileResponse(ROOT/'output/presentation/QD-Structure-Builder.html', headers={'Cache-Control': 'no-store'})

    @app.get('/api/session')
    def session():
        return {'token': token, 'engine_available': ENGINE.is_file() and DATA.is_dir(),
                'engine': 'CP2K 2025.2', 'local_max_basis': limit, 'cpu_count': os.cpu_count()}

    def job_path(job_id):
        if not re.fullmatch(r'[a-f0-9]{32}', job_id):
            raise HTTPException(404, 'Unknown job')
        path = root/job_id
        if not path.is_dir():
            raise HTTPException(404, 'Unknown job')
        return path

    def validate(payload):
        if payload.threads > (os.cpu_count() or 1):
            raise ValueError('Requested thread count exceeds CPU count')
        c = dict(payload.config, xyz='structure.xyz')
        with tempfile.TemporaryDirectory(prefix='preflight-', dir=root) as tmp:
            folder = Path(tmp)
            (folder/'structure.xyz').write_text(payload.xyz, encoding='utf-8')
            atomic_json(folder/'config.json', c)
            info = prepare(folder/'config.json', folder/'prepared')
        return c, info

    @app.post('/api/preflight')
    def preflight(payload: JobRequest):
        try:
            _, info = validate(payload)
            return {**info, 'local_allowed': info['basis_functions'] <= limit, 'local_max_basis': limit,
                    'reason': None if info['basis_functions'] <= limit else 'Conservative local basis-size limit exceeded; export whole model for an external machine. This limit is not a peak-RAM estimate.'}
        except (ValueError, KeyError, TypeError, OSError) as exc:
            raise HTTPException(422, str(exc)) from exc

    def work(path, payload, event):
        try:
            executor(path, payload.threads, payload.timeout_seconds, event)
        except Exception as exc:  # noqa: BLE001 -- Persist unexpected worker failures for the UI.
            atomic_json(path/'state.json', {'status': 'failed', 'stage': 'internal', 'name': payload.name, 'error': str(exc)})
        finally:
            with lock:
                active.clear()
                cancellation.pop(path.name, None)
                workers.pop(path.name, None)

    @app.post('/api/jobs')
    def submit(payload: JobRequest):
        if not ENGINE.is_file():
            raise HTTPException(503, 'CP2K executable unavailable')
        try:
            c, info = validate(payload)
        except (ValueError, KeyError, TypeError, OSError) as exc:
            raise HTTPException(422, str(exc)) from exc
        if info['basis_functions'] > limit:
            raise HTTPException(422, f'Local basis limit {limit} exceeded ({info["basis_functions"]}); export whole model for external execution')
        with lock:
            if active:
                raise HTTPException(409, 'Another calculation is running; stop or wait for it')
            job_id = uuid.uuid4().hex
            folder = root/job_id
            folder.mkdir()
            (folder/'structure.xyz').write_text(payload.xyz, encoding='utf-8')
            atomic_json(folder/'request.json', {'name': payload.name, 'config': c, 'manifest': payload.manifest})
            atomic_json(folder/'state.json', {'status': 'running', 'stage': 'queued', 'name': payload.name, 'created_unix': time.time()})
            event = threading.Event()
            active[job_id], cancellation[job_id] = True, event
        thread = threading.Thread(target=work, args=(folder, payload, event), daemon=True)
        workers[job_id] = thread
        thread.start()
        return {'id': job_id, 'resources': info}

    @app.get('/api/jobs')
    def jobs():
        result = []
        for p in sorted(root.glob('*/state.json'), key=lambda p: p.stat().st_mtime, reverse=True):
            try:
                result.append({'id': p.parent.name, **json.loads(p.read_text(encoding='utf-8'))})
            except (ValueError, OSError):
                continue
        return result

    @app.get('/api/jobs/{job_id}')
    def status(job_id: str):
        path = job_path(job_id)
        state = json.loads((path/'state.json').read_text(encoding='utf-8'))
        stage = state.get('stage', '')
        log = path/stage/'output.log' if stage in ('optimize', 'electronic') else None
        if log and log.exists():
            with log.open('rb') as file:
                file.seek(max(0, log.stat().st_size-12000))
                state['log_tail'] = file.read().decode('utf-8', errors='replace')
        return {'id': job_id, **state}

    @app.post('/api/jobs/{job_id}/cancel')
    def cancel(job_id: str):
        job_path(job_id)
        with lock:
            if job_id not in cancellation:
                raise HTTPException(409, 'Job is no longer running')
            cancellation[job_id].set()
        return {'status': 'cancelling'}

    @app.get('/api/jobs/{job_id}/result')
    def result(job_id: str):
        path = job_path(job_id)/'result.json'
        if not path.is_file():
            raise HTTPException(409, 'No completed result')
        return json.loads(path.read_text(encoding='utf-8'))

    @app.get('/api/jobs/{job_id}/archive')
    def archive(job_id: str):
        folder, buffer = job_path(job_id), io.BytesIO()
        with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as z:
            for file in folder.rglob('*'):
                if file.is_file() and file.suffix in ('.json', '.xyz', '.inp', '.pdos', '.log') and file.stat().st_size < 50_000_000:
                    z.write(file, file.relative_to(folder))
        return Response(buffer.getvalue(), media_type='application/zip', headers={'Content-Disposition': f'attachment; filename="QD-result-{job_id[:8]}.zip"'})

    @app.post('/api/ligands')
    def ligand(payload: LigandRequest):
        try:
            mol = __import__('rdkit.Chem', fromlist=['MolFromSmiles']).MolFromSmiles(payload.smiles)
            if mol is None or mol.GetNumAtoms() > 300:
                raise ValueError('Valid connected molecule with at most 300 heavy atoms required')
            return generate('custom', 'custom', payload.label, payload.smiles, payload.charge, payload.anchor, payload.direction)
        except (ValueError, RuntimeError) as exc:
            raise HTTPException(422, str(exc)) from exc

    app.state.token, app.state.root = token, root
    app.state.cancel_events = cancellation
    app.state.workers = workers
    return app


app = create_app()
