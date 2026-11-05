import importlib.util
from pathlib import Path

import numpy as np
import pytest
from scipy.integrate import quad

module_path = Path(__file__).resolve().parents[1] / "avalanche.py"
spec = importlib.util.spec_from_file_location("avalanche", module_path)
model = importlib.util.module_from_spec(spec)
spec.loader.exec_module(model)


def test_no_ionization():
    assert model.multiplication(0, 0, 800e-9) == (1, 1)


def test_electron_only_limit():
    me, mh = model.multiplication(2e6, 0, 800e-9)
    assert me == pytest.approx(np.exp(1.6))
    assert mh == pytest.approx(1)


def test_equal_coefficients_limit():
    me, mh = model.multiplication(1e6, 1e6, 800e-9)
    assert me == pytest.approx(5)
    assert mh == pytest.approx(5)


def test_independent_integral_and_inversion():
    for a, b in [(1e6, 2e5), (2e5, 1e6), (8e5, 8e5), (8e5, 8e5 + 1e-5)]:
        w = 800e-9
        me, mh = model.multiplication(a, b, w)
        numerical = 1 / (1 - quad(lambda x: a * np.exp(-(a - b) * x), 0, w)[0])
        assert me == pytest.approx(numerical, rel=1e-9)
        aa, bb = model.invert_pair(float(me), float(mh), w)
        assert aa == pytest.approx(a, rel=1e-8)
        assert bb == pytest.approx(b, rel=1e-8)


def test_breakdown_is_not_a_finite_gain():
    assert np.isnan(model.multiplication(2e6, 2e6, 800e-9)[0])


def test_legacy_formula_fails_electron_only_limit():
    """Regression criterion independent of old code's synthetic self-consistency."""
    alpha, w = 2e6, 800e-9
    legacy = alpha * np.exp(alpha * w) / (alpha * np.exp(alpha * w))
    corrected, _ = model.multiplication(alpha, 0, w)
    assert legacy == 1
    assert corrected > 4
