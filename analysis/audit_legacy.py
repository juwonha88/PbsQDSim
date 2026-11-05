"""Read-only audit. Never overwrites the old code or its historical outputs."""
import importlib.util
import json
from pathlib import Path

import numpy as np

from avalanche import multiplication

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / "Impact Ionization 계수 Chynoweth 파라미터 추정 시뮬레이션/Nano/src/forward_model.py"
spec = importlib.util.spec_from_file_location("legacy", path)
legacy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(legacy)
cases = []
for name, a, b, w in [
    ("no_ionization", 0, 0, 800e-9),
    ("electron_only", 2e6, 0, 800e-9),
    ("equal_coefficients", 1e6, 1e6, 800e-9),
]:
    expected = float(multiplication(a, b, w)[0])
    actual = float(np.asarray(legacy.mn_from_alpha_beta(a, b, w)).flat[0])
    cases.append({"case": name, "legacy_Me": actual, "corrected_Me": expected, "legacy_matches": bool(np.isclose(actual, expected))})
result = {
    "source": str(path.relative_to(ROOT)),
    "policy": "Original code and historical output retained. Presentation uses frontend/src/lib/physics.ts; independent reference: analysis/avalanche.py.",
    "cases": cases,
    "old_k_0_3": "not adopted; needs verified pure-injection measurements and corrected inversion",
    "SI_units": {"length": "m", "field": "V/m", "ionization": "1/m"},
}
(ROOT / "analysis/legacy_audit.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(cases, ensure_ascii=True, indent=2))
