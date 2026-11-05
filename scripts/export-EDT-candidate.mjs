import {mkdir,writeFile} from 'node:fs/promises'
import {generateCore,initialCore,batchPlace,toXyz,structureStats} from '../frontend/src/lib/structure.ts'
import library from '../frontend/src/data/ligand-library.json' with {type:'json'}
const ligand=library.ligands.find(l=>l.key==='edt-monoanion'),core=generateCore(initialCore)
const placement=batchPlace(core,ligand.atoms,ligand.anchor-1,ligand.direction-1,2.4,'EDT',6),atoms=[...core,...placement.added]
const folder=new URL('../output/structures/',import.meta.url);await mkdir(folder,{recursive:true})
const stem='PbS-7nm-EDT-monoanion-6-candidate'
await writeFile(new URL(stem+'.xyz',folder),toXyz(atoms,'UNRELAXED CANDIDATE; 6 monoanionic EDT ligands; whole-cluster net charge UNASSIGNED; NOT DFT result'))
await writeFile(new URL(stem+'.json',folder),JSON.stringify({status:'unrelaxed_candidate_not_DFT_result',core:initialCore,statistics:structureStats(atoms),ligand,placement:placement.placements,distance_angstrom:2.4,total_charge:null,multiplicity:null,oxidation:'none',notes:'Single-anchor geometric candidate. No bidentate adsorption, PbS force-field relaxation, DFT optimization or trap calculation. Isolated-ligand charge does not determine whole-cluster charge. Ligand count and attachment distance are demonstration choices, not client measurements.'},null,2))
console.log(`Exported full ${atoms.length}-atom EDT candidate; total charge remains unassigned`)
