"""Generate explicitly specified isolated ligand conformers; never infer adsorption chemistry."""
import argparse
import json
import re
from pathlib import Path

from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, rdMolDescriptors

ROOT = Path(__file__).resolve().parents[1]
PRESETS = [
    ('edt-neutral', 'EDT', 'EDT · 중성 다이티올', 'SCCS', 0, 1, 2),
    ('edt-monoanion', 'EDT', 'EDT · 단일 탈양성자화 (−1)', '[S-]CCS', -1, 1, 2),
    ('edt-dianion', 'EDT', 'EDT · 이중 탈양성자화 (−2)', '[S-]CC[S-]', -2, 1, 2),
    # Explicitly named alternatives, NOT assigned the ambiguous client alias OLA.
    ('oleic-acid', 'oleic-acid', '올레산 · 중성 COOH', r'CCCCCCCC/C=C\CCCCCCCC(=O)O', 0, 20, 18),
    ('oleate', 'oleic-acid', '올레이트 · COO⁻ (−1)', r'CCCCCCCC/C=C\CCCCCCCC(=O)[O-]', -1, 20, 18),
    ('oleylamine', 'oleylamine', '올레일아민 · 중성 NH₂', r'CCCCCCCC/C=C\CCCCCCCCN', 0, 19, 18),
]


def generate(key, species, label, smiles, charge, anchor, direction, conformers=8):
    mol = Chem.MolFromSmiles(smiles)
    if mol is None or len(Chem.GetMolFrags(mol)) != 1:
        raise ValueError('A valid connected SMILES is required')
    if Chem.GetFormalCharge(mol) != charge:
        raise ValueError('Declared charge disagrees with SMILES')
    if any(a.GetNumRadicalElectrons() for a in mol.GetAtoms()):
        raise ValueError('Radical state needs an explicit dedicated workflow')
    mol = Chem.AddHs(mol)
    if not (1 <= anchor <= mol.GetNumAtoms() and 1 <= direction <= mol.GetNumAtoms()) or anchor == direction:
        raise ValueError('Invalid 1-based anchor/direction atoms')
    params = AllChem.ETKDGv3()
    params.randomSeed = 20261102
    params.numThreads = 1
    ids = AllChem.EmbedMultipleConfs(mol, numConfs=conformers, params=params)
    if not ids or not AllChem.MMFFHasAllMoleculeParams(mol):
        raise ValueError('3D embedding or MMFF94s parameters unavailable')
    results = AllChem.MMFFOptimizeMoleculeConfs(mol, numThreads=1, maxIters=1500, mmffVariant='MMFF94s')
    choices = [(energy, cid) for cid, (status, energy) in zip(ids, results, strict=True) if status == 0]
    if not choices:
        raise ValueError('No force-field conformer converged')
    energy, cid = min(choices)
    conf = mol.GetConformer(cid)
    atoms = [{'element': a.GetSymbol(), 'x': conf.GetAtomPosition(i).x, 'y': conf.GetAtomPosition(i).y,
              'z': conf.GetAtomPosition(i).z, 'group': species} for i, a in enumerate(mol.GetAtoms())]
    bonds = [{'a': b.GetBeginAtomIdx()+1, 'b': b.GetEndAtomIdx()+1, 'order': b.GetBondTypeAsDouble()} for b in mol.GetBonds()]
    return {'key': key, 'species': species, 'label': label, 'smiles': Chem.MolToSmiles(Chem.RemoveHs(mol)),
            'formula': rdMolDescriptors.CalcMolFormula(mol), 'formal_charge': charge, 'multiplicity': 1,
            'anchor': anchor, 'direction': direction, 'atoms': atoms, 'bonds': bonds,
            'status': 'isolated_force_field_conformer_not_DFT_not_adsorbed',
            'generation': {'rdkit_version': rdBase.rdkitVersion, 'embedding': 'ETKDGv3', 'seed': 20261102,
                           'requested_conformers': conformers, 'converged_conformers': len(choices),
                           'force_field': 'MMFF94s', 'selected_energy_kcal_mol': energy}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default=str(ROOT / 'frontend/src/data/ligand-library.json'))
    parser.add_argument('--smiles')
    parser.add_argument('--key')
    parser.add_argument('--species')
    parser.add_argument('--label')
    parser.add_argument('--charge', type=int)
    parser.add_argument('--anchor', type=int)
    parser.add_argument('--direction', type=int)
    args = parser.parse_args()
    if args.smiles:
        if any(v is None for v in (args.key, args.species, args.label, args.charge, args.anchor, args.direction)):
            parser.error('Custom SMILES requires key, species, label, charge, anchor and direction')
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', args.key):
            parser.error('key must be a safe filename stem')
        if args.output == parser.get_default('output'):
            parser.error('Custom ligand requires --output to avoid replacing the builtin library')
        ligands = [generate(args.key, args.species, args.label, args.smiles, args.charge, args.anchor, args.direction)]
    else:
        ligands = [generate(*p) for p in PRESETS]
    target = Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({'schema': 'ligand-library-v1', 'ligands': ligands}, ensure_ascii=False, indent=2), encoding='utf-8')
    folder = ROOT / 'output/structures/ligands'
    folder.mkdir(parents=True, exist_ok=True)
    for ligand in ligands:
        xyz = f"{len(ligand['atoms'])}\n{ligand['key']} {ligand['status']} formal_charge={ligand['formal_charge']}\n" + ''.join(
            f"{a['element']} {a['x']:.9f} {a['y']:.9f} {a['z']:.9f}\n" for a in ligand['atoms'])
        (folder / f"{ligand['key']}.xyz").write_text(xyz, encoding='utf-8')
        (folder / f"{ligand['key']}.json").write_text(json.dumps(ligand, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps([{k: l[k] for k in ['key', 'formula', 'formal_charge', 'anchor', 'direction']} for l in ligands], indent=2))


if __name__ == '__main__':
    main()
