import importlib.util
from pathlib import Path

import pytest

spec = importlib.util.spec_from_file_location('dft_workflow', Path(__file__).parents[1] / 'dft_workflow.py')
dft = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dft)


def test_cuboctahedron_rocksalt_geometry():
    # Synthetic lattice: tests geometry only, not a PbS material constant.
    atoms = dft.core_atoms(1, 2, '100-facet', 'Pb')
    positions = {tuple(a[1:]): a[0] for a in atoms}
    assert positions[(0, 0, 0)] == 'Pb'
    assert positions[(1, 0, 0)] == 'S'
    assert positions[(1, 1, 0)] == 'Pb'
    assert (5, 5, 0) in positions
    assert (5, 5, 5) not in positions
    assert max(max(map(abs, a[1:])) for a in atoms) == 5
    assert all(sum(map(abs, a[1:])) <= 10 for a in atoms)


def test_xyz_rejects_count_mismatch_and_nan(tmp_path):
    xyz = tmp_path / 'test.xyz'
    xyz.write_text('2\ncomment\nPb 0 0 0\n')
    with pytest.raises(ValueError, match='count'):
        dft.read_xyz(xyz)
    xyz.write_text('1\ncomment\nPb nan 0 0\n')
    with pytest.raises(ValueError, match='Nonfinite'):
        dft.read_xyz(xyz)


def test_pending_scientific_inputs_do_not_generate_calculation(tmp_path):
    with pytest.raises(ValueError, match='Unspecified scientific inputs'):
        dft.prepare(Path(__file__).parents[1] / 'whole_qd_pending.json', tmp_path / 'job')
    assert not (tmp_path / 'job').exists()


def test_engine_log_not_success_if_unconverged():
    text = 'SCF run converged in 24 steps\nENERGY| Total FORCE_EVAL ( QS ) energy [hartree] -17.2\nPROGRAM ENDED AT today'
    result = dft.summarize_log(text)
    assert result['scf_converged'] and result['program_ended']
    assert result['total_energy_hartree'] == -17.2
    assert not dft.summarize_log(text + '\nSCF run NOT converged')['scf_converged']


def test_geometry_optimization_needs_separate_convergence():
    text = 'SCF run converged in 24 steps\nPROGRAM ENDED AT today\nMAXIMUM NUMBER OF OPTIMIZATION STEPS REACHED'
    assert dft.summarize_log(text, 'GEO_OPT')['geometry_converged'] is False
    assert dft.summarize_log(text + '\nGEOMETRY OPTIMIZATION COMPLETED', 'GEO_OPT')['geometry_converged'] is True


def test_basis_dimensions_from_installed_engine_data():
    assert dft.basis_functions('H', 'DZVP-MOLOPT-SR-GTH-q1') == 5
    assert dft.basis_functions('Pb', 'DZVP-MOLOPT-SR-GTH-q4') == 13


def test_closed_shell_parity_is_validated_before_job_creation(tmp_path):
    import json
    xyz = tmp_path / 'H.xyz'
    xyz.write_text('1\nH\nH 0 0 0\n')
    config = {'xyz': 'H.xyz', 'charge': 0, 'multiplicity': 1, 'cutoff_ry': 200, 'rel_cutoff_ry': 40,
                  'eps_scf': 1e-6, 'max_scf': 30, 'vacuum_angstrom': 6, 'nlumo': 0,
                  'kinds': {'H': {'basis': 'DZVP-MOLOPT-SR-GTH', 'potential': 'GTH-PBE-q1'}},
                  'model_description': 'test', 'oxidation_description': 'none', 'ligand_description': 'none', 'geometry_status': 'test'}
    path = tmp_path / 'config.json'
    path.write_text(json.dumps(config))
    with pytest.raises(ValueError, match='electron count'):
        dft.prepare(path, tmp_path / 'job')
    assert not (tmp_path / 'job').exists()
