import json
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT/'analysis'))
sys.path.insert(0, str(ROOT/'backend'))
from dft_pipeline import analyze_pdos, atomic_json, last_xyz_frame

from app.dft_server import create_app


def water_payload():
    return {'name': 'software test water', 'xyz': '3\ntest\nO 0 0 0\nH .758 0 .504\nH -.758 0 .504\n',
            'config': {'xyz': 'ignored.xyz', 'charge': 0, 'multiplicity': 1, 'cutoff_ry': 150,
                       'rel_cutoff_ry': 30, 'eps_scf': 1e-5, 'max_scf': 60, 'vacuum_angstrom': 5,
                       'nlumo': 2, 'run_type': 'ENERGY', 'model_description': 'software test',
                       'oxidation_description': 'none', 'ligand_description': 'none', 'geometry_status': 'test',
                       'kinds': {e: {'basis': f'DZVP-MOLOPT-SR-GTH-q{q}', 'potential': f'GTH-PBE-q{q}'} for e, q in [('H', 1), ('O', 6)]}},
            'threads': 1, 'timeout_seconds': 60}


def test_trajectory_requires_complete_frames_and_consistent_identity():
    frames = '1\nfirst\nH 0 0 0\n1\nsecond\nH 1 2 3\n'
    result = last_xyz_frame(frames)
    assert result['frames'] == 2 and result['atoms'][0][1:] == (1., 2., 3.)
    with pytest.raises(ValueError, match='Incomplete'):
        last_xyz_frame(frames+'2\nmissing\nH 0 0 0\n')
    with pytest.raises(ValueError, match='identities'):
        last_xyz_frame(frames.replace('H 1 2 3', 'O 1 2 3'))


def test_atomic_status_recovers_transient_windows_lock(tmp_path, monkeypatch):
    replace = Path.replace
    calls = []

    def sometimes_locked(self, target):
        calls.append(True)
        if len(calls) <= 3:
            raise PermissionError('simulated reader lock')
        return replace(self, target)

    monkeypatch.setattr(Path, 'replace', sometimes_locked)
    atomic_json(tmp_path/'state.json', {'status': 'cancelled'})
    assert json.loads((tmp_path/'state.json').read_text())['status'] == 'cancelled'
    assert len(calls) == 4


def test_pdos_kind_denominator_and_local_fractions(tmp_path):
    header = '# Projected DOS for atomic kind O at iteration step i = 0, E(Fermi) = -0.2 a.u.\n'
    (tmp_path/'x-k1-1.pdos').write_text(header+'1 -0.2 2 .7\n2 .1 0 .2\n')
    (tmp_path/'x-k2-1.pdos').write_text(header.replace('kind O', 'kind H')+'1 -0.2 2 .3\n2 .1 0 .8\n')
    (tmp_path/'x-list1-1.pdos').write_text(header.replace('atomic kind O', 'list 1 of 1 atoms')+'1 -0.2 2 .7\n2 .1 0 .2\n')
    result = analyze_pdos(tmp_path, [{'label': 'surface'}])
    assert result['states'][0]['local_fractions']['surface'] == pytest.approx(.7)
    assert result['channels'][0]['ks_gap_ev'] == pytest.approx(.3*27.211386245988)
    assert result['trap_verdict'] == 'not_determined'


def test_api_auth_path_and_basis_resource_preflight(tmp_path):
    app = create_app(tmp_path, local_limit=10)
    with TestClient(app) as client:
        assert client.post('/api/preflight', json=water_payload()).status_code == 403
        token = client.get('/api/session').json()['token']
        headers = {'x-qd-token': token}
        response = client.post('/api/preflight', json=water_payload(), headers=headers)
        assert response.status_code == 200
        assert response.json()['basis_functions'] == 23
        assert not response.json()['local_allowed']
        assert client.post('/api/jobs', json=water_payload(), headers=headers).status_code == 422
        assert client.get('/api/jobs/not-an-id').status_code == 404
        assert client.post('/api/preflight', json=water_payload(), headers={**headers, 'origin': 'https://foreign.example'}).status_code == 403


def test_api_cancellation_uses_existing_worker_event(tmp_path):
    def executor(folder, threads, timeout, event):
        assert event.wait(3)
        (folder/'state.json').write_text(json.dumps({'status': 'cancelled', 'stage': 'test', 'name': 'test'}))
    app = create_app(tmp_path, executor=executor)
    with TestClient(app) as client:
        headers = {'x-qd-token': client.get('/api/session').json()['token']}
        response = client.post('/api/jobs', json=water_payload(), headers=headers)
        assert response.status_code == 200
        job = response.json()['id']
        assert client.post('/api/jobs', json=water_payload(), headers=headers).status_code == 409
        assert client.post(f'/api/jobs/{job}/cancel', json={}, headers=headers).status_code == 200
        for _ in range(30):
            if client.get(f'/api/jobs/{job}').json()['status'] == 'cancelled':
                break
            time.sleep(.01)
        assert client.get(f'/api/jobs/{job}').json()['status'] == 'cancelled'
        assert client.get(f'/api/jobs/{job}/result').status_code == 409


def test_smiles_rejects_charge_mismatch(tmp_path):
    with TestClient(create_app(tmp_path)) as client:
        headers = {'x-qd-token': client.get('/api/session').json()['token']}
        result = client.post('/api/ligands', headers=headers, json={'label': 'EDT test', 'smiles': 'SCCS', 'charge': -1, 'anchor': 1, 'direction': 2})
        assert result.status_code == 422
