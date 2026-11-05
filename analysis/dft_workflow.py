"""Whole-cluster CP2K preparation and audited execution. No chemistry is inferred."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENGINE = Path(os.environ.get('CP2K_EXECUTABLE', ROOT / 'tools/dft/cp2k-2025.2.x64/bin/cp2k.ssmp.exe'))
DATA = Path(os.environ.get('CP2K_DATA_DIR', ROOT / 'tools/dft/cp2k-2025.2.x64/home/user/cp2k-2025.2/data'))


def write_json(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def read_xyz(path):
    lines = Path(path).read_text(encoding='utf-8-sig').splitlines()
    if len(lines) < 3:
        raise ValueError('XYZ needs atom count, comment and coordinates')
    count = int(lines[0])
    rows = [line.split() for line in lines[2:] if line.strip()]
    if count < 1 or len(rows) != count:
        raise ValueError('XYZ atom count mismatch; only one frame is accepted')
    atoms = []
    for row in rows:
        if len(row) != 4 or not re.fullmatch(r'[A-Z][a-z]?', row[0]):
            raise ValueError('XYZ requires element x y z in angstrom')
        xyz = tuple(map(float, row[1:]))
        if not all(math.isfinite(v) for v in xyz):
            raise ValueError('Nonfinite coordinate')
        atoms.append((row[0], *xyz))
    if len({tuple(a[1:]) for a in atoms}) != count:
        raise ValueError('Duplicate atomic positions')
    return atoms


def inspect_xyz(path):
    atoms = read_xyz(path)
    bounds = [(min(a[i] for a in atoms), max(a[i] for a in atoms)) for i in (1, 2, 3)]
    return {'atom_count': len(atoms), 'elements': dict(Counter(a[0] for a in atoms)),
            'extent_angstrom': [hi - lo for lo, hi in bounds], 'bounds_angstrom': bounds,
            'sha256': hashlib.sha256(Path(path).read_bytes()).hexdigest(),
            'status': 'geometry_only_not_electronic_structure'}


def basis_functions(element, basis):
    lines = [line.split('#', 1)[0].strip() for line in (DATA / 'BASIS_MOLOPT').read_text().splitlines()]
    lines = [line for line in lines if line]
    for i, line in enumerate(lines):
        fields = line.split()
        if fields[0] != element or basis not in fields[1:]:
            continue
        sets = int(lines[i+1])
        cursor, functions = i+2, 0
        for _ in range(sets):
            shell = list(map(int, lines[cursor].split()))
            _, low, high, primitives, *contracts = shell
            if len(contracts) != high-low+1:
                raise ValueError('Unsupported basis record')
            functions += sum((2*l+1)*count for l, count in zip(range(low, high+1), contracts, strict=True))
            cursor += primitives+1
        return functions
    raise ValueError(f'Missing basis {element} {basis}')


def core_atoms(diameter_nm, lattice_angstrom, convention, center):
    """Ideal rocksalt cut by |x|<=r, |x|+|y|+|z|<=2r; no ligand/oxide."""
    if not all(math.isfinite(v) and v > 0 for v in (diameter_nm, lattice_angstrom)):
        raise ValueError('Positive finite diameter and lattice parameter required')
    # cuboctahedral vertex radius is sqrt(2)*r; opposite (100) planes are 2*r apart.
    r = diameter_nm * 10 / (2 * math.sqrt(2) if convention == 'vertex' else 2)
    step = lattice_angstrom / 2
    n = math.ceil(r / step) + 1
    if n > 150:
        raise ValueError('Geometry construction exceeds supported grid size')
    offset = {'Pb': 0., 'S': 0., 'interstitial': .5}[center]
    atoms = []
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            for k in range(-n, n + 1):
                p = tuple((v + offset) * step for v in (i, j, k))
                if max(map(abs, p)) <= r + 1e-9 and sum(map(abs, p)) <= 2 * r + 1e-9:
                    even = (i + j + k) % 2 == 0
                    element = ('Pb' if even else 'S') if center != 'S' else ('S' if even else 'Pb')
                    atoms.append((element, *p))
    if not atoms:
        raise ValueError('No atoms inside supplied geometry')
    return atoms


def build_core(args):
    atoms = core_atoms(args.diameter_nm, args.lattice_angstrom, args.diameter_definition, args.center)
    target = Path(args.output)
    if target.exists():
        raise ValueError('Output exists; choose a new file')
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(f'{len(atoms)}\nUNRELAXED BARE CORE; NO OXIDE OR LIGAND; lattice={args.lattice_angstrom} A; diameter_definition={args.diameter_definition}; center={args.center}\n' +
                      ''.join(f'{s} {x:.9f} {y:.9f} {z:.9f}\n' for s, x, y, z in atoms), encoding='utf-8')
    report = inspect_xyz(target)
    report.update(requested_diameter_nm=args.diameter_nm, diameter_definition=args.diameter_definition,
                  lattice_angstrom=args.lattice_angstrom, center=args.center,
                  surface_state='bare_unrelaxed_not_client_final_model')
    write_json(target.with_suffix('.geometry.json'), report)
    print(json.dumps(report, indent=2))


def prepare(config_path, destination):
    source = Path(config_path).resolve()
    c = json.loads(source.read_text(encoding='utf-8-sig'))
    required = ['xyz', 'charge', 'multiplicity', 'cutoff_ry', 'rel_cutoff_ry', 'eps_scf',
                'max_scf', 'vacuum_angstrom', 'nlumo', 'kinds', 'model_description',
                'oxidation_description', 'ligand_description', 'geometry_status']
    missing = [key for key in required if c.get(key) is None or c.get(key) == '']
    if missing:
        raise ValueError('Unspecified scientific inputs: ' + ', '.join(missing))
    xyz = (source.parent / c['xyz']).resolve()
    atoms = read_xyz(xyz)
    for key in ('cutoff_ry', 'rel_cutoff_ry', 'eps_scf', 'vacuum_angstrom'):
        if not isinstance(c[key], (int, float)) or not math.isfinite(c[key]) or c[key] <= 0:
            raise ValueError(f'Invalid {key}')
    for key, minimum in [('charge', -1000000), ('multiplicity', 1), ('max_scf', 1), ('nlumo', 0)]:
        if type(c[key]) is not int or c[key] < minimum:
            raise ValueError(f'Invalid {key}')
    elements = sorted({a[0] for a in atoms})
    kinds = c['kinds']
    if sorted(kinds) != elements:
        raise ValueError('kinds must match the XYZ elements exactly')
    valence = 0
    n_basis = 0
    kind_lines = []
    for element in elements:
        basis, potential = kinds[element]['basis'], kinds[element]['potential']
        if not all(re.fullmatch(r'[A-Za-z0-9_-]+', v) for v in (basis, potential)):
            raise ValueError('Invalid basis/potential name')
        q = re.search(r'-q(\d+)$', potential)
        if not q:
            raise ValueError('Specify explicit potential valence suffix qN')
        # Verify exact element + alias against data records, not guessed element defaults.
        for name, filename in [(basis, 'BASIS_MOLOPT'), (potential, 'GTH_POTENTIALS')]:
            if not any(len(p := line.split()) > 1 and p[0] == element and name in p[1:]
                       for line in (DATA / filename).read_text().splitlines()):
                raise ValueError(f'{element} {name} absent from {filename}')
        valence += sum(a[0] == element for a in atoms) * int(q[1])
        n_basis += sum(a[0] == element for a in atoms) * basis_functions(element, basis)
        kind_lines.append(f'  &KIND {element}\n   BASIS_SET {basis}\n   POTENTIAL {potential}\n  &END')
    electrons = valence - c['charge']
    unpaired = c['multiplicity'] - 1
    if electrons <= 0 or unpaired > electrons or (electrons - unpaired) % 2:
        raise ValueError('Charge/multiplicity inconsistent with valence electron count')
    if (electrons + unpaired) // 2 + c['nlumo'] > n_basis:
        raise ValueError('Occupied plus requested virtual orbitals exceed basis dimension')
    run_type = c.get('run_type', 'ENERGY')
    if run_type not in ('ENERGY', 'GEO_OPT'):
        raise ValueError('Only ENERGY or GEO_OPT supported')
    motion = ''
    ldos = ''
    for group in c.get('ldos_groups', []):
        indices = group.get('atoms', [])
        if not indices or any(type(i) is not int or not 1 <= i <= len(atoms) for i in indices):
            raise ValueError('Invalid LDOS atom group')
        indices = sorted(set(indices))
        lists = '\n'.join('     LIST '+' '.join(map(str, indices[i:i+40])) for i in range(0, len(indices), 40))
        ldos += '    &LDOS\n' + lists + '\n    &END\n'
    if run_type == 'GEO_OPT':
        g = c.get('geo_opt', {})
        if type(g.get('max_iter')) is not int or g['max_iter'] < 1:
            raise ValueError('Specify positive geo_opt.max_iter')
        for key in ('max_force', 'rms_force', 'max_dr', 'rms_dr'):
            if not isinstance(g.get(key), (int, float)) or not math.isfinite(g[key]) or g[key] <= 0:
                raise ValueError(f'Specify positive geo_opt.{key} in atomic units')
        if g.get('optimizer') not in ('LBFGS', 'BFGS', 'CG'):
            raise ValueError('Specify geo_opt.optimizer')
        fixed = g.get('fixed_atoms_1based', [])
        if not isinstance(fixed, list) or any(type(i) is not int or not 1 <= i <= len(atoms) for i in fixed):
            raise ValueError('Invalid fixed atom indices')
        fixed = sorted(set(fixed))
        fixed_lists = '\n'.join('   LIST '+' '.join(map(str, fixed[i:i+40])) for i in range(0, len(fixed), 40))
        constraint = '' if not fixed else ' &CONSTRAINT\n  &FIXED_ATOMS\n' + fixed_lists + '\n  &END\n &END\n'
        motion = f'''&MOTION
 &GEO_OPT
  OPTIMIZER {g['optimizer']}
  MAX_ITER {g['max_iter']}
  MAX_FORCE {g['max_force']}
  RMS_FORCE {g['rms_force']}
  MAX_DR {g['max_dr']}
  RMS_DR {g['rms_dr']}
 &END
{constraint} &PRINT
  &TRAJECTORY
   FORMAT XYZ
  &END
 &END
&END
'''
    info = inspect_xyz(xyz)
    # WAVELET requires density to vanish at boundaries; padding must be converged by researcher.
    # This installed WAVELET implementation requires a cubic cell.
    side = max(info['extent_angstrom']) + 2 * c['vacuum_angstrom']
    lengths = [side] * 3
    shifted = [(a[0], *(a[i+1] - sum(info['bounds_angstrom'][i]) / 2 + side / 2 for i in range(3))) for a in atoms]
    dest = Path(destination).resolve()
    dest.mkdir(parents=True, exist_ok=False)
    coords = ''.join(f'   {s} {x:.9f} {y:.9f} {z:.9f}\n' for s, x, y, z in shifted)
    text = f'''&GLOBAL
 PROJECT whole_qd
 RUN_TYPE {run_type}
 PRINT_LEVEL MEDIUM
 PREFERRED_FFT_LIBRARY FFTSG
&END
&FORCE_EVAL
 METHOD QUICKSTEP
 &DFT
  BASIS_SET_FILE_NAME BASIS_MOLOPT
  POTENTIAL_FILE_NAME GTH_POTENTIALS
  CHARGE {c['charge']}
  MULTIPLICITY {c['multiplicity']}
  UKS {'T' if c['multiplicity'] > 1 else 'F'}
  &MGRID
   CUTOFF {c['cutoff_ry']}
   REL_CUTOFF {c['rel_cutoff_ry']}
  &END
  &POISSON
   PERIODIC NONE
   POISSON_SOLVER WAVELET
  &END
  &SCF
   EPS_SCF {c['eps_scf']}
   MAX_SCF {c['max_scf']}
   &OT
    MINIMIZER DIIS
   &END
  &END
  &XC
   &XC_FUNCTIONAL PBE
   &END
  &END
  &PRINT
   &PDOS
    NLUMO {c['nlumo']}
{ldos}   &END
  &END
 &END
 &SUBSYS
  &CELL
   ABC {' '.join(str(v) for v in lengths)}
   PERIODIC NONE
  &END
  &COORD
{coords}  &END
{chr(10).join(kind_lines)}
 &END
&END
{motion}
'''
    (dest / 'input.inp').write_text(text, encoding='utf-8')
    shutil.copy2(xyz, dest / 'original.xyz')
    write_json(dest / 'model.json', c)
    # One dense real N^2 matrix only; NOT peak RAM or an engine resource forecast.
    info.update(valence_electrons=electrons, restricted_occupied_orbitals=electrons // 2 if c['multiplicity'] == 1 else None,
                basis_functions=n_basis, one_dense_real_matrix_gib=n_basis*n_basis*8/1024**3,
                resource_note='Single hypothetical dense basis matrix; not peak RAM. Sparse algorithms differ; grids and multiple work arrays add costs.',
                status=f'prepared_unexecuted_PBE_no_SOC_{run_type}',
                note='No geometry optimization, convergence or trap attribution has been performed.')
    write_json(dest / 'geometry.json', info)
    return info


def summarize_log(text, run_type='ENERGY'):
    energies = re.findall(r'ENERGY\| Total FORCE_EVAL.*?energy.*?([-+\d.Ee]+)\s*$', text, re.MULTILINE)
    return {'scf_converged': 'SCF run converged in' in text and 'SCF run NOT converged' not in text,
            'run_type': run_type,
            'geometry_converged': bool(re.search(r'GEOMETRY OPTIMIZATION COMPLETED', text, re.IGNORECASE)) if run_type == 'GEO_OPT' else None,
            'program_ended': 'PROGRAM ENDED AT' in text,
            'total_energy_hartree': float(energies[-1]) if energies else None}


def run_job(directory, threads, timeout, cancel_event=None):
    if not 1 <= threads <= (os.cpu_count() or 1) or timeout <= 0:
        raise ValueError('Invalid thread count or timeout')
    folder = Path(directory).resolve()
    inp = folder / 'input.inp'
    if not inp.is_file():
        raise ValueError('Missing input.inp')
    if (folder / 'run.json').exists() or (folder / 'output.log').exists():
        raise ValueError('Run already exists; use a fresh job directory')
    env = dict(os.environ, CP2K_DATA_DIR=DATA.as_posix(), OMP_NUM_THREADS=str(threads))
    start = time.time()
    record = {'status': 'running', 'started_unix': start, 'threads': threads,
              'input_sha256': hashlib.sha256(inp.read_bytes()).hexdigest(),
              'engine_sha256': hashlib.sha256(ENGINE.read_bytes()).hexdigest(), 'engine': str(ENGINE)}
    write_json(folder / 'run.json', record)
    try:
        with (folder / 'console.log').open('w', encoding='utf-8') as console:
            process = subprocess.Popen([str(ENGINE), '-i', 'input.inp', '-o', 'output.log'], cwd=folder,
                                       env=env, stdout=console, stderr=subprocess.STDOUT)
            while process.poll() is None:
                if (cancel_event is not None and cancel_event.is_set()) or time.time()-start > timeout:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
                    record['status'] = 'cancelled' if cancel_event is not None and cancel_event.is_set() else 'timeout'
                    return record
                try:
                    process.wait(timeout=.25)
                except subprocess.TimeoutExpired:
                    pass
        record['exit_code'] = process.returncode
        run_match = re.search(r'^\s*RUN_TYPE\s+(\w+)', inp.read_text(), re.MULTILINE | re.IGNORECASE)
        run_type = run_match[1].upper() if run_match else 'UNKNOWN'
        summary = summarize_log((folder / 'output.log').read_text(errors='replace') if (folder / 'output.log').exists() else '', run_type)
        record.update(summary)
        record['status'] = 'completed' if process.returncode == 0 and summary['scf_converged'] and summary['program_ended'] and summary['total_energy_hartree'] is not None and (run_type == 'ENERGY' or summary['geometry_converged'] is True) else 'failed'
    except subprocess.TimeoutExpired:
        record['status'] = 'timeout'
    except (OSError, ValueError) as exc:
        record.update(status='failed', error=str(exc))
    finally:
        record['elapsed_seconds'] = time.time() - start
        write_json(folder / 'run.json', record)
    return record


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest='command', required=True)
    b = sub.add_parser('build-core', help='Unrelaxed bare core geometry only; explicit construction choices required')
    b.add_argument('--diameter-nm', type=float, required=True)
    b.add_argument('--lattice-angstrom', type=float, required=True)
    b.add_argument('--diameter-definition', choices=['vertex', '100-facet'], required=True)
    b.add_argument('--center', choices=['Pb', 'S', 'interstitial'], required=True)
    b.add_argument('--output', required=True)
    i = sub.add_parser('inspect'); i.add_argument('xyz')
    c = sub.add_parser('prepare'); c.add_argument('config'); c.add_argument('directory')
    r = sub.add_parser('run'); r.add_argument('directory'); r.add_argument('--threads', type=int, required=True); r.add_argument('--timeout-seconds', type=int, required=True)
    args = p.parse_args()
    try:
        if args.command == 'build-core':
            build_core(args)
        elif args.command == 'inspect':
            print(json.dumps(inspect_xyz(args.xyz), indent=2))
        elif args.command == 'prepare':
            print(json.dumps(prepare(args.config, args.directory), indent=2))
        else:
            result = run_job(args.directory, args.threads, args.timeout_seconds)
            print(json.dumps(result, indent=2))
            if result['status'] != 'completed':
                raise SystemExit(1)
    except (ValueError, KeyError, OSError) as exc:
        p.exit(2, f'{exc}\n')


if __name__ == '__main__':
    main()
