"""Cross-check browser math against independent NumPy matrix inversion."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]


def test_green_function_against_four_site_matrix():
    node = shutil.which("node")
    assert node is not None
    energies = [-0.3, -0.12, 0, 0.14, 0.27]
    script = (
        "import {transmission} from './frontend/src/lib/physics.ts';"
        f"console.log(JSON.stringify({json.dumps(energies)}.map(e=>transmission(e,.12,.08,.15))))"
    )
    result = subprocess.run([node, "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True, check=True)
    browser_values = json.loads(result.stdout)
    hamiltonian = np.array([
        [0, .12, 0, .08], [.12, .15, .12, 0], [0, .12, 0, 0], [.08, 0, 0, -.10]
    ])
    sigma = np.diag([-.04j, 0, -.04j, -.01j])
    expected = []
    for energy in energies:
        green = np.linalg.inv(energy * np.eye(4) - hamiltonian - sigma)
        expected.append(.08**2 * abs(green[0, 2])**2)
    assert browser_values == pytest.approx(expected, rel=1e-10, abs=1e-12)
