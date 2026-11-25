"""Gamma-region feasibility check. Sample only the grid nodes needed by the probe.

Keep the Hamiltonian, probe k, and comparison energies fixed across interpolants.
This script does not generate a transport table or replace its DOS and scattering.
"""
from functools import lru_cache
from itertools import product
import json
import os
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import numpy as np
from epm_gaas import B, HBAR, Q, solver

GRID_SIZES = (13, 49, 97, 193)
DIRECTIONS = ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 2, 3))
ENERGIES = (.01, .05, .1, .2, .4)
MAX_ERROR = .01
ROOT = Path(__file__).resolve().parents[1]
INV = np.linalg.inv(B)


def cubic_weights(t):
    # Cubic Lagrange basis on (-1, 0, 1, 2). Differentiate the same polynomial.
    nodes = np.arange(-1, 3)
    weights, derivatives = [], []
    for a in nodes:
        other = nodes[nodes != a]
        denom = np.prod(a - other)
        weights.append(np.prod(t - other) / denom)
        derivatives.append(sum(np.prod(t - other[other != j]) for j in other) / denom)
    return np.array(weights), np.array(derivatives)


def interpolate(u, n, node):
    spacing = 1 / (n - 1)
    cell = np.floor(u / spacing).astype(int)
    fraction = u / spacing - cell
    # On a tetrahedron face choose the side reached along the probe direction.
    probe = fraction + np.sign(u) * 1e-9
    order = np.argsort(-probe, kind="stable")
    vertex = cell.copy()
    start = previous = node(n, *vertex)
    gradient = np.zeros(3)
    for axis in order:
        vertex[axis] += 1
        current = node(n, *vertex)
        gradient[axis] = (current - previous) / spacing
        previous = current
    linear = (start + spacing * gradient @ fraction, INV.T @ gradient * Q / HBAR)

    stencil = np.empty((4, 4, 4))
    for index in product(range(4), repeat=3):
        stencil[index] = node(n, *(cell + index - 1))
    weights, derivatives = zip(*(cubic_weights(x) for x in fraction))

    def combine(vectors):
        return np.einsum("i,j,k,ijk->", *vectors, stencil)

    cubic_energy = combine(weights)
    cubic_gradient = []
    for axis in range(3):
        vectors = list(weights)
        vectors[axis] = derivatives[axis]
        cubic_gradient.append(combine(vectors) / spacing)
    return {"linear": linear, "cubic": (cubic_energy, INV.T @ cubic_gradient * Q / HBAR)}


def main():
    reference = json.loads((ROOT / "research/gamma-validation.json").read_text(encoding="utf-8"))
    eig, plane_waves = solver(43)
    edge = eig(np.zeros(3))[4]

    def raw(k):
        return float(eig(INV @ k)[4] - edge)

    @lru_cache(maxsize=None)
    def node(n, i, j, k):
        return float(eig(np.array([i, j, k]) / (n - 1))[4] - edge)

    rows = []
    half_step = 1e5
    for E in ENERGIES:
        ref = next(r for r in reference["rows"] if r["referenceEnergyEv"] == E)
        for direction in DIRECTIONS:
            k = ref["kPerM"] * np.asarray(direction) / np.linalg.norm(direction)
            direct = raw(k)
            velocity = np.array([(raw(k + h) - raw(k - h)) * Q / (2 * half_step * HBAR)
                                 for h in half_step * np.eye(3)])
            for n in GRID_SIZES:
                for name, (energy, v) in interpolate(INV @ k, n, node).items():
                    rows.append(dict(n=n, method=name, sourceEnergyEv=E, direction=direction,
                                     directEnergyEv=direct, directVelocityMps=velocity.tolist(),
                                     energyEv=energy, velocityMps=v.tolist(),
                                     energyError=abs(energy / direct - 1),
                                     velocityError=np.linalg.norm(v - velocity) / np.linalg.norm(velocity)))
    summary = []
    for n, method in product(GRID_SIZES, ("linear", "cubic")):
        subset = [r for r in rows if r["n"] == n and r["method"] == method]
        energy = max(r["energyError"] for r in subset)
        speed = max(r["velocityError"] for r in subset)
        summary.append(dict(n=n, method=method, maxEnergyError=energy,
                            maxVectorVelocityError=speed, passesProbe=bool(max(energy, speed) <= MAX_ERROR)))
    result = dict(reference="Same local EPM evaluated by direct diagonalization at each k; not paper calibration.",
                  halfStepPerM=half_step, errorThreshold=MAX_ERROR, planeWaves=plane_waves,
                  gridScope="Local stencils only. No full fine-grid material or interface tested.",
                  summary=summary, rows=rows)
    (ROOT / "research/gamma-interpolation-probe.json").write_text(
        json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
