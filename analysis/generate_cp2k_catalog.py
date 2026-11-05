"""Export verified basis dimensions and explicit GTH valence choices for offline preparation."""
import json
from pathlib import Path

from dft_workflow import DATA, basis_functions

ROOT = Path(__file__).resolve().parents[1]
result = {}
for element, valence in [('H', 1), ('C', 4), ('N', 5), ('O', 6), ('F', 7), ('S', 6), ('Pb', 4)]:
    basis = f'DZVP-MOLOPT-SR-GTH-q{valence}'
    potential = f'GTH-PBE-q{valence}'
    for name, filename in [(basis, 'BASIS_MOLOPT'), (potential, 'GTH_POTENTIALS')]:
        assert any(len(p := line.split()) > 1 and p[0] == element and name in p[1:]
                   for line in (DATA / filename).read_text().splitlines()), (element, name)
    result[element] = {'basis': basis, 'potential': potential, 'valence': valence,
                       'basis_functions': basis_functions(element, basis)}
(ROOT / 'frontend/src/data/cp2k-kinds.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps(result, indent=2))
