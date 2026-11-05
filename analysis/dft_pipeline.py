"""Portable whole-cluster optimize -> single point -> PDOS pipeline (CLI and API shared)."""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
import re
import threading
import time
from pathlib import Path

from dft_workflow import prepare, read_xyz, run_job

HARTREE_EV = 27.211386245988


def atomic_json(path, value):
    path = Path(path)
    tmp = path.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')
    # Windows readers/antivirus can briefly deny replacement of an open file.
    for attempt in range(100):
        try:
            tmp.replace(path)
            break
        except PermissionError:
            if attempt == 99:
                raise
            time.sleep(.02)


def last_xyz_frame(text):
    lines = text.splitlines()
    cursor, frames, last = 0, 0, None
    while cursor < len(lines):
        if not lines[cursor].strip():
            cursor += 1
            continue
        n = int(lines[cursor])
        if n < 1 or cursor+n+2 > len(lines):
            raise ValueError('Incomplete trajectory frame')
        block = lines[cursor:cursor+n+2]
        rows = []
        for line in block[2:]:
            fields = line.split()
            if len(fields) != 4 or not all(math.isfinite(float(v)) for v in fields[1:]):
                raise ValueError('Invalid trajectory coordinate')
            rows.append((fields[0], *map(float, fields[1:])))
        if last is not None and [a[0] for a in rows] != [a[0] for a in last['atoms']]:
            raise ValueError('Trajectory atom identities/order changed')
        frames += 1
        last = {'xyz': '\n'.join(block)+'\n', 'atoms': rows, 'frames': frames}
        cursor += n+2
    if last is None:
        raise ValueError('No geometry in trajectory')
    return last


def parse_pdos(path):
    text = Path(path).read_text(encoding='utf-8', errors='strict')
    fermi = re.search(r'E\(Fermi\)\s*=\s*([-+\d.Ee]+)', text)
    kind = re.search(r'atomic kind\s+(\S+)', text)
    local = re.search(r'Projected DOS for list\s+(\d+)', text)
    if not fermi or not (kind or local):
        raise ValueError('Unsupported CP2K PDOS header')
    states = []
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        values = list(map(float, line.split()))
        if len(values) < 4 or not all(math.isfinite(v) for v in values):
            raise ValueError('Invalid PDOS row')
        states.append({'mo': int(values[0]), 'energy_ev': values[1]*HARTREE_EV,
                       'occupation': values[2], 'weight': sum(values[3:])})
    if len({r['mo'] for r in states}) != len(states):
        raise ValueError('Appended/multiple-step PDOS must be split before analysis')
    if not states:
        raise ValueError('Empty PDOS')
    return {'file': Path(path).name, 'type': 'kind' if kind else 'local',
            'label': kind[1] if kind else f'group_{local[1]}', 'group_index': None if kind else int(local[1])-1,
            'spin': 'beta' if 'BETA' in Path(path).name.upper() else 'alpha',
            'fermi_ev': float(fermi[1])*HARTREE_EV, 'states': states}


def analyze_pdos(directory, groups=None):
    files = sorted(Path(directory).glob('*.pdos'))
    if not files:
        raise ValueError('No PDOS outputs')
    projections = [parse_pdos(path) for path in files]
    groups = groups or []
    for p in projections:
        if p['type'] == 'local' and p['group_index'] < len(groups):
            p['label'] = groups[p['group_index']]['label']
    all_states, channels = [], []
    for spin in sorted({p['spin'] for p in projections}):
        kinds = [p for p in projections if p['spin'] == spin and p['type'] == 'kind']
        if not kinds:
            raise ValueError('Kind PDOS needed as non-overlapping denominator')
        reference = kinds[0]
        by_mo = {r['mo']: dict(r, total_projection=0., local_weights={}) for r in reference['states']}
        for p in kinds:
            if len(p['states']) != len(by_mo):
                raise ValueError('Kind PDOS orbital sets differ')
            for r in p['states']:
                target = by_mo.get(r['mo'])
                if target is None or abs(target['energy_ev']-r['energy_ev']) > 1e-4 or abs(target['occupation']-r['occupation']) > 1e-5:
                    raise ValueError('PDOS energies/occupations differ between atomic kinds')
                target['total_projection'] += r['weight']
        for p in [p for p in projections if p['spin'] == spin and p['type'] == 'local']:
            for r in p['states']:
                if r['mo'] not in by_mo or abs(by_mo[r['mo']]['energy_ev']-r['energy_ev']) > 1e-4:
                    raise ValueError('LDOS orbital alignment differs')
                by_mo[r['mo']]['local_weights'][p['label']] = r['weight']
        for r in by_mo.values():
            r.update(spin=spin, energy_relative_fermi_ev=r['energy_ev']-reference['fermi_ev'],
                     local_fractions={k: v/r['total_projection'] if r['total_projection'] > 1e-10 else None for k, v in r['local_weights'].items()})
            all_states.append(r)
        occupied = [r['energy_ev'] for r in by_mo.values() if r['occupation'] > 1e-6]
        empty = [r['energy_ev'] for r in by_mo.values() if r['occupation'] < 1e-6]
        homo, lumo = max(occupied) if occupied else None, min(empty) if empty else None
        channels.append({'spin': spin, 'fermi_ev': reference['fermi_ev'], 'homo_ev': homo, 'lumo_ev': lumo,
                         'ks_gap_ev': lumo-homo if homo is not None and lumo is not None else None})
    return {'schema': 'cp2k-electronic-v1', 'channels': channels, 'states': all_states, 'projections': projections,
            'energy_unit': 'eV', 'alignment': 'each_calculation_fermi_reference_not_vacuum_aligned',
            'trap_verdict': 'not_determined',
            'notes': ['Kohn-Sham orbital gaps are not optical exciton energies.',
                      'Local projection fractions are not carrier capture rates or proof of traps.',
                      'No avalanche gain or impact-ionization mechanism is inferred from this report.']}


def execute_pipeline(folder, threads=2, timeout=3600, cancel_event=None):
    folder = Path(folder).resolve()
    request = json.loads((folder/'request.json').read_text(encoding='utf-8'))
    config = copy.deepcopy(request['config'])
    cancel_event = cancel_event or threading.Event()
    start = time.time()
    state = {'schema': 'cp2k-pipeline-v1', 'status': 'running', 'stage': 'preparing', 'started_unix': start,
             'name': request.get('name', 'QD model'), 'stages': {}, 'source': 'actual_CP2K_execution',
             'input_xyz_sha256': hashlib.sha256((folder/'structure.xyz').read_bytes()).hexdigest()}

    def update(stage, status='running'):
        state.update(stage=stage, status=status, elapsed_seconds=time.time()-start)
        atomic_json(folder/'state.json', state)

    try:
        for stage in (['optimize', 'electronic'] if config['run_type'] == 'GEO_OPT' else ['electronic']):
            if cancel_event.is_set():
                update(stage, 'cancelled')
                return state
            c = copy.deepcopy(config)
            c['xyz'] = str(folder/('optimized.xyz' if stage == 'electronic' and (folder/'optimized.xyz').exists() else 'structure.xyz'))
            c['run_type'] = 'GEO_OPT' if stage == 'optimize' else 'ENERGY'
            c['nlumo'] = 0 if stage == 'optimize' else config['nlumo']
            if stage == 'optimize':
                c['ldos_groups'] = []
            atomic_json(folder/f'{stage}.config.json', c)
            info = prepare(folder/f'{stage}.config.json', folder/stage)
            state['resources'] = info
            update(stage)
            remaining = timeout-(time.time()-start)
            if remaining <= 0:
                update(stage, 'timeout')
                return state
            result = run_job(folder/stage, threads, remaining, cancel_event)
            state['stages'][stage] = result
            update(stage)
            if result['status'] != 'completed':
                state['error'] = 'Geometry did not converge' if stage == 'optimize' and result.get('geometry_converged') is False else f'{stage}: {result["status"]}'
                update(stage, result['status'])
                return state
            if stage == 'optimize':
                trajectories = list((folder/stage).glob('*-pos-*.xyz'))
                if len(trajectories) != 1:
                    raise ValueError('Expected one CP2K optimization trajectory')
                last = last_xyz_frame(trajectories[0].read_text())
                expected = read_xyz(folder/'structure.xyz')
                if [a[0] for a in expected] != [a[0] for a in last['atoms']]:
                    raise ValueError('Optimized geometry identity/order mismatch')
                (folder/'optimized.xyz').write_text(last['xyz'], encoding='utf-8')
                state['optimization_frames'] = last['frames']
        update('analysis')
        electronic = analyze_pdos(folder/'electronic', config.get('ldos_groups'))
        atomic_json(folder/'electronic.json', electronic)
        final = (folder/'optimized.xyz' if (folder/'optimized.xyz').exists() else folder/'structure.xyz').read_text()
        result = {'schema': 'qd-result-v1', 'name': state['name'], 'source': 'actual_CP2K_execution',
                  'status': 'completed', 'config': config, 'structure': request.get('manifest', {}),
                  'final_xyz': final, 'geometry_optimized': 'optimize' in state['stages'],
                  'stages': state['stages'], 'electronic': electronic,
                  'input_xyz_sha256': state['input_xyz_sha256'], 'trap_verdict': 'not_determined'}
        atomic_json(folder/'result.json', result)
        update('complete', 'completed')
    except (ValueError, KeyError, OSError, TypeError) as exc:
        state['error'] = str(exc)
        update(state['stage'], 'failed')
    return state


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder')
    p.add_argument('--threads', type=int, default=2)
    p.add_argument('--timeout-seconds', type=int, default=3600)
    p.add_argument('--analyze-only', action='store_true')
    args = p.parse_args()
    if args.analyze_only:
        result = analyze_pdos(args.folder)
    else:
        result = execute_pipeline(args.folder, args.threads, args.timeout_seconds)
    print(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))
    if not args.analyze_only and result['status'] != 'completed':
        raise SystemExit(1)


if __name__ == '__main__':
    main()
