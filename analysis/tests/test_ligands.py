import json
from pathlib import Path

from rdkit import Chem
from rdkit.Chem import rdMolDescriptors

ROOT = Path(__file__).parents[2]


def test_generated_ligands_match_declared_graph_and_protonation():
    data = json.loads((ROOT / 'frontend/src/data/ligand-library.json').read_text(encoding='utf-8'))
    expected = {'edt-neutral': ('C2H6S2', 0, 10), 'edt-monoanion': ('C2H5S2-', -1, 9),
                'edt-dianion': ('C2H4S2-2', -2, 8), 'oleic-acid': ('C18H34O2', 0, 54),
                'oleate': ('C18H33O2-', -1, 53), 'oleylamine': ('C18H37N', 0, 56)}
    for item in data['ligands']:
        formula, charge, count = expected[item['key']]
        mol = Chem.AddHs(Chem.MolFromSmiles(item['smiles']))
        assert rdMolDescriptors.CalcMolFormula(mol) == item['formula'] == formula
        assert Chem.GetFormalCharge(mol) == item['formal_charge'] == charge
        assert mol.GetNumAtoms() == len(item['atoms']) == count
        assert item['generation']['converged_conformers'] > 0
        assert item['status'] == 'isolated_force_field_conformer_not_DFT_not_adsorbed'
        assert item['atoms'][item['anchor']-1]['element'] in ('S', 'O', 'N')
