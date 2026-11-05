import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateCore, initialCore, parseXyz, toXyz, oxygenAt, placeLigand, closestContact, placeTwoAnchors, surfaceSpeciesAt, placeOnModel } from '../frontend/src/lib/structure.ts'

test('whole 7 nm cuboctahedron retains rocksalt neighbors and both facet bounds', () => {
  const atoms=generateCore(initialCore), r=70/(2*Math.SQRT2), step=initialCore.lattice/2
  assert.ok(atoms.length>1000)
  assert.ok(atoms.every(a=>Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z))<=r+1e-8 && Math.abs(a.x)+Math.abs(a.y)+Math.abs(a.z)<=2*r+1e-8))
  assert.equal(atoms.find(a=>a.x===0&&a.y===0&&a.z===0).element,'Pb')
  assert.equal(atoms.find(a=>a.x===step&&a.y===0&&a.z===0).element,'S')
  assert.ok(atoms.some(a=>a.surface&&a.element==='Pb'))
  assert.equal(parseXyz(toXyz(atoms,'test')).length,atoms.length)
})
test('placement preserves ligand internal distances and places anchor at chosen separation', () => {
  const ligand=parseXyz('3\nsynthetic\nS 0 0 0\nC 1 0 0\nH 1 1 0\n'), site={element:'Pb',x:0,y:0,z:20}
  const placed=placeLigand(ligand,0,1,site,2.4,'test')
  assert.ok(Math.abs(placed[0].z-22.4)<1e-10)
  assert.ok(Math.abs(placed[1].z-23.4)<1e-10)
  assert.ok(Math.abs(Math.hypot(placed[2].x-placed[0].x,placed[2].y-placed[0].y,placed[2].z-placed[0].z)-Math.SQRT2)<1e-10)
  assert.ok(Math.abs(closestContact([site],placed)-2.4)<1e-10)
  const reverse=placeLigand(ligand,0,1,{...site,x:-20,z:0},2.4,'test')
  assert.ok(Math.abs(reverse[1].x+23.4)<1e-10)
  assert.equal(oxygenAt(site,2.4)[0].element,'O')
  assert.throws(()=>placeLigand(ligand,0,0,site,2.4,'test'))
})
test('invalid geometry and XYZ are rejected', () => {
  assert.throws(()=>generateCore({...initialCore,diameter:NaN}))
  assert.throws(()=>parseXyz('2\nx\nPb 0 0 0'))
  assert.throws(()=>parseXyz('1\nx\nPb NaN 0 0'))
  assert.throws(()=>parseXyz('2\nx\nPb 0 0 0\nS 0 0 0'))
})
test('surface species and placements are translation invariant',()=>{
 const origin={element:'Pb',x:20,y:0,z:0,group:'core'},shift={element:'Pb',x:40,y:20,z:20,group:'core'}
 const base=[origin,{element:'S',x:-20,y:0,z:0,group:'core'}],moved=base.map(a=>({...a,x:a.x+20,y:a.y+20,z:a.z+20}))
 const a=placeOnModel(base,origin,p=>surfaceSpeciesAt(p,2.4,'OH',.98)),b=placeOnModel(moved,shift,p=>surfaceSpeciesAt(p,2.4,'OH',.98))
 assert.equal(a.length,2);assert.ok(Math.abs(a[1].x-a[0].x-.98)<1e-10)
 assert.ok(a.every((p,i)=>Math.abs(b[i].x-p.x-20)<1e-10&&Math.abs(b[i].y-p.y-20)<1e-10))
})
test('two-anchor rigid fit rejects incompatible ligand separation',()=>{
 const s1={element:'Pb',x:20,y:-2,z:0},s2={element:'Pb',x:20,y:2,z:0},d1=oxygenAt(s1,2.4)[0],d2=oxygenAt(s2,2.4)[0],length=Math.hypot(d1.x-d2.x,d1.y-d2.y,d1.z-d2.z)
 const ligand=[{element:'S',x:0,y:0,z:0},{element:'S',x:length,y:0,z:0}]
 const result=placeTwoAnchors(ligand,0,1,s1,s2,2.4,'test',.3)
 assert.ok(result.residual<1e-10)
 assert.throws(()=>placeTwoAnchors([{...ligand[0]},{...ligand[1],x:1}],0,1,s1,s2,2.4,'test',.3),/불일치/)
})
