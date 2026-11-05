import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialCalculation,prepareCp2k,resourceInfo } from '../frontend/src/lib/cp2k.ts'
import { batchPlace,generateCore,initialCore } from '../frontend/src/lib/structure.ts'
import library from '../frontend/src/data/ligand-library.json' with {type:'json'}

test('basis count and electron count are computed from all atoms, not a reduced QD',()=>{
 const core=generateCore(initialCore),r=resourceInfo(core)
 assert.equal(r.basis,3953*13);assert.equal(r.valence,2057*4+1896*6);assert.ok(r.denseMatrixGiB>19)
 const p={...initialCalculation,charge:'0',oxidation:'none',ligand:'none'}
 const result=prepareCp2k(core,p)
 assert.equal(result.config.run_type,'GEO_OPT');assert.equal(result.resources.electrons,19604)
 assert.equal(result.input.split('\n').filter(s=>/^   (Pb|S) [-\d]/.test(s)).length,3953)
 assert.match(result.input,/PERIODIC NONE/);assert.match(result.input,/OPTIMIZER LBFGS/)
 assert.throws(()=>prepareCp2k(core,{...p,charge:''}),/전하/)
 assert.throws(()=>prepareCp2k(core,{...p,charge:'1'}),/다중도/)
})
test('batch placement is deterministic and preserves explicitly chosen EDT protonation',()=>{
 const core=generateCore(initialCore),item=library.ligands.find(l=>l.key==='edt-monoanion')
 const result=batchPlace(core,item.atoms,item.anchor-1,item.direction-1,2.4,'EDT',6)
 assert.equal(result.placements.length,6);assert.equal(result.added.length,9*6)
 assert.equal(new Set(result.placements.map(p=>p.site_index_1based)).size,6)
 assert.ok(result.placements.every(p=>p.minimum_contact_angstrom>=1.2))
 const other=batchPlace(core,item.atoms,item.anchor-1,item.direction-1,2.4,'EDT',6)
 assert.deepEqual(result,other)
})
test('fixed interior retains surface and ligand atoms as movable',()=>{
 const core=generateCore(initialCore),p={...initialCalculation,charge:'0',oxidation:'none',ligand:'none',freeze:'interior'}
 const result=prepareCp2k(core,p)
 assert.equal(result.config.geo_opt.fixed_atoms_1based.length,core.filter(a=>!a.surface).length)
 assert.match(result.input,/&FIXED_ATOMS/)
 assert.ok(result.config.geo_opt.fixed_atoms_1based.every(i=>!core[i-1].surface))
})
