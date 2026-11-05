export type AtomPosition = { element: string; x: number; y: number; z: number; surface?: boolean; group?: string }
export const atomColors:Record<string,string>={Pb:'#7e99c8',S:'#e9c95c',O:'#ef6c73',H:'#e9eef8',C:'#a1adbf',N:'#8496fa',F:'#64d7ad'}
export type CoreOptions = { diameter: number; lattice: number; definition: 'vertex' | '100-facet'; center: 'Pb' | 'S' | 'interstitial' }
export const initialCore: CoreOptions = { diameter: 7, lattice: 5.936, definition: 'vertex', center: 'Pb' }
export function generateCore(p: CoreOptions): AtomPosition[] {
  if (!Number.isFinite(p.diameter) || p.diameter < 1 || p.diameter > 12 || !Number.isFinite(p.lattice) || p.lattice < 4 || p.lattice > 8) throw new Error('직경 1–12 nm, 격자상수 4–8 Å 범위로 입력하세요.')
  const r = p.diameter * 10 / (p.definition === 'vertex' ? 2 * Math.SQRT2 : 2), step = p.lattice / 2, n = Math.ceil(r / step) + 1
  const offset = p.center === 'interstitial' ? .5 : 0, atoms: AtomPosition[] = [], keys = new Set<string>()
  const cells: number[][] = []
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
    const [x, y, z] = [i, j, k].map(v => (v + offset) * step)
    if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > r + 1e-9 || Math.abs(x) + Math.abs(y) + Math.abs(z) > 2 * r + 1e-9) continue
    const even = (i + j + k) % 2 === 0
    atoms.push({ element: (even !== (p.center === 'S')) ? 'Pb' : 'S', x, y, z, group: 'core' }); cells.push([i, j, k]); keys.add(`${i},${j},${k}`)
  }
  atoms.forEach((a, index) => { const [i, j, k] = cells[index]; a.surface = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].some(([dx,dy,dz]) => !keys.has(`${i+dx},${j+dy},${k+dz}`)) })
  return atoms
}
export function parseXyz(text: string): AtomPosition[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), n = Number(lines[0]), rows = lines.slice(2).filter(s => s.trim())
  if (!Number.isInteger(n) || n < 1 || n > 50000 || rows.length !== n) throw new Error('XYZ 원자 수와 좌표 행을 확인하세요. 단일 프레임, 최대 50,000개 원자를 지원합니다.')
  const known = new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr'.split(' '))
  const atoms = rows.map(line => { const [element, ...p] = line.trim().split(/\s+/), [x,y,z] = p.map(Number); if (!known.has(element) || p.length !== 3 || ![x,y,z].every(Number.isFinite)) throw new Error('XYZ는 원소와 유한한 x y z 좌표(Å)가 필요합니다.'); return {element,x,y,z,group:'imported'} })
  if (new Set(atoms.map(a => `${a.x},${a.y},${a.z}`)).size !== n) throw new Error('중복 원자 좌표가 있습니다.')
  return atoms
}
export function toXyz(atoms: AtomPosition[], comment: string) { return `${atoms.length}\n${comment.replace(/[\r\n]/g, ' ')}\n` + atoms.map(a => `${a.element} ${a.x.toFixed(8)} ${a.y.toFixed(8)} ${a.z.toFixed(8)}`).join('\n') + '\n' }
export function structureStats(atoms: AtomPosition[]) {
  const counts: Record<string,number> = {}; atoms.forEach(a => counts[a.element] = (counts[a.element] ?? 0) + 1)
  const extents = (['x','y','z'] as const).map(key => { let min = Infinity, max = -Infinity; for (const a of atoms) {min = Math.min(min,a[key]); max = Math.max(max,a[key])} return (max-min)/10 })
  return { counts, extents, surfacePb: atoms.filter(a => a.surface && a.element === 'Pb').length }
}
function outward(site: AtomPosition) { const norm = Math.hypot(site.x,site.y,site.z); if (norm < 1e-8) throw new Error('중심 원자는 부착 위치로 사용할 수 없습니다.'); return [site.x/norm,site.y/norm,site.z/norm] }
export function oxygenAt(site: AtomPosition, distance: number): AtomPosition[] {
  if (!Number.isFinite(distance) || distance < 1 || distance > 5) throw new Error('배치 거리는 1–5 Å로 입력하세요.')
  const n = outward(site); return [{element:'O',x:site.x+n[0]*distance,y:site.y+n[1]*distance,z:site.z+n[2]*distance,group:'oxygen-candidate'}]
}
export function placeLigand(ligand: AtomPosition[], anchor: number, direction: number, site: AtomPosition, distance: number, name: string, twistDegrees = 0): AtomPosition[] {
  if (!Number.isInteger(anchor) || !Number.isInteger(direction) || !ligand[anchor] || !ligand[direction] || anchor === direction) throw new Error('서로 다른 기준 원자 번호를 지정하세요.')
  const origin = ligand[anchor], tip = ligand[direction], delta = [tip.x-origin.x,tip.y-origin.y,tip.z-origin.z], len = Math.hypot(...delta)
  if (len < 1e-8) throw new Error('방향 원자가 겹칩니다.')
  const a = delta.map(v=>v/len), b=outward(site), cross=(u:number[],v:number[])=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]], dot=(u:number[],v:number[])=>u.reduce((s,x,i)=>s+x*v[i],0)
  const c = Math.max(-1,Math.min(1,dot(a,b))), axis=cross(a,b), sin=Math.hypot(...axis)
  let u=sin>1e-8?axis.map(v=>v/sin):cross(a,Math.abs(a[0])<.9?[1,0,0]:[0,1,0]); const ul=Math.hypot(...u); u=u.map(v=>v/ul)
  const destination=oxygenAt(site,distance)[0]
  const theta=twistDegrees*Math.PI/180
  return ligand.map(p=>{const v=[p.x-origin.x,p.y-origin.y,p.z-origin.z], uv=cross(u,v), projection=dot(u,v), out=v.map((value,i)=>value*c+uv[i]*sin+u[i]*projection*(1-c)), spun=cross(b,out), along=dot(b,out), rotated=out.map((value,i)=>value*Math.cos(theta)+spun[i]*Math.sin(theta)+b[i]*along*(1-Math.cos(theta))); return {element:p.element,x:destination.x+rotated[0],y:destination.y+rotated[1],z:destination.z+rotated[2],group:name} })
}
export function closestContact(existing: AtomPosition[], added: AtomPosition[]) {
  let min = Infinity
  for (const a of added) for (const b of existing) min = Math.min(min,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z))
  return min
}
export function modelCenter(atoms:AtomPosition[]){const core=atoms.filter(a=>a.group==='core'),list=core.length?core:atoms;return (['x','y','z'] as const).map(k=>{let lo=Infinity,hi=-Infinity;for(const a of list){lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k])}return (lo+hi)/2})}
export function placeOnModel(atoms:AtomPosition[],site:AtomPosition,create:(relative:AtomPosition)=>AtomPosition[]){const origin=modelCenter(atoms),relative={...site,x:site.x-origin[0],y:site.y-origin[1],z:site.z-origin[2]};return create(relative).map(a=>({...a,x:a.x+origin[0],y:a.y+origin[1],z:a.z+origin[2]}))}
export function surfaceSpeciesAt(site:AtomPosition,distance:number,species:'O'|'OH',ohDistance:number){const oxygen=oxygenAt(site,distance);if(species==='O')return oxygen;if(!Number.isFinite(ohDistance)||ohDistance<.7||ohDistance>1.3)throw new Error('O–H 초기 거리는 0.7–1.3 Å 범위로 입력하세요.');const n=outward(site),o=oxygen[0];return [o,{element:'H',x:o.x+n[0]*ohDistance,y:o.y+n[1]*ohDistance,z:o.z+n[2]*ohDistance,group:'oxygen-candidate'}]}
export function placeTwoAnchors(ligand:AtomPosition[],anchor:number,second:number,site1:AtomPosition,site2:AtomPosition,distance:number,name:string,tolerance:number){const destination1=oxygenAt(site1,distance)[0],destination2=oxygenAt(site2,distance)[0],target={element:'X',x:destination2.x-destination1.x,y:destination2.y-destination1.y,z:destination2.z-destination1.z};if(!ligand[second]||anchor===second)throw new Error('서로 다른 리간드 부착 원자 번호가 필요합니다.');const normalized=placeLigand(ligand,anchor,second,target,1,name);const first=normalized[anchor],added=normalized.map(a=>({...a,x:a.x-first.x+destination1.x,y:a.y-first.y+destination1.y,z:a.z-first.z+destination1.z}));const end=added[second],residual=Math.hypot(end.x-destination2.x,end.y-destination2.y,end.z-destination2.z);if(!Number.isFinite(tolerance)||tolerance<=0||tolerance>.5)throw new Error('두 번째 부착점 허용 오차는 0–0.5 Å입니다.');if(residual>tolerance)throw new Error(`두 부착점 거리 불일치 ${residual.toFixed(3)} Å. Pb 위치 또는 리간드 conformer를 바꾸세요.`);return {added,residual}}
export function batchPlace(atoms:AtomPosition[], ligand:AtomPosition[], anchor:number, direction:number, distance:number, name:string, count:number, excluded:number[]=[]){
  if(!ligand.length)throw new Error('리간드를 먼저 생성하거나 불러오세요.')
  if(!Number.isInteger(count)||count<1||count>100)throw new Error('자동 배치 개수는 1–100입니다.')
  const sites=atoms.map((a,i)=>({a,i})).filter(({a,i})=>a.group==='core'&&a.surface&&a.element==='Pb'&&!excluded.includes(i))
  const accepted:{site_index_1based:number;twist_degrees:number;minimum_contact_angstrom:number}[]=[],added:AtomPosition[]=[]
  const separation=(a:AtomPosition,b:AtomPosition)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2
  // Deterministic farthest-point placement, independent of energetics.
  const used=excluded.filter(i=>atoms[i]).map(i=>atoms[i]);let attempts=0
  while(sites.length && accepted.length<count && attempts<Math.max(40,count*8)){
    sites.sort((a,b)=>{const score=(p:AtomPosition)=>used.length?Math.min(...used.map(v=>separation(p,v))):p.x*10000+p.y*100+p.z;return score(b.a)-score(a.a)||a.i-b.i})
    const site=sites.shift()!;attempts++
    for(const twist of [0,60,120,180,240,300]){
      const next=placeLigand(ligand,anchor,direction,site.a,distance,name,twist),contact=closestContact([...atoms,...added],next)
      if(contact<1.2)continue
      if(atoms.length+added.length+next.length>50000)throw new Error('최대 원자 수를 초과했습니다.')
      added.push(...next);used.push(site.a);accepted.push({site_index_1based:site.i+1,twist_degrees:twist,minimum_contact_angstrom:contact});break
    }
  }
  return {added,placements:accepted,requested:count}
}
