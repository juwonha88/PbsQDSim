// Dolgos et al. 2011 Eqs. (6), (13)-(17). Group available states by band.
// The reference valley-resolved calibrated DOS is not present in this package.
export function integrateFinalStates(available,divisions,densities){
  if(available<=0)return {joint:0,sameSumEv:0};
  let weight=0,moment=0;
  // Equal-area subtriangles of the positive three-body energy simplex.
  // "same" is one DOS per band. Use each unordered pair of bands once.
  for(let i=0;i<divisions;i++)for(let j=0;j<divisions-i;j++){
    for(const offset of [1/3,2/3]){
      if(offset>0.5&&i+j===divisions-1)continue;
      const e1=available*(i+offset)/divisions,e2=available*(j+offset)/divisions;
      const a=densities.same(e1),b=densities.same(e2);
      let pair=0;
      for(let m=0;m<a.length;m++)for(let n=m;n<b.length;n++)pair+=a[m]*b[n];
      const product=pair*densities.opposite(available-e1-e2);
      weight+=product;moment+=product*(e1+e2);
    }
  }
  return {joint:weight*(available/divisions)**2/2,sameSumEv:weight?moment/weight:0};
}

export function dosIonization(table,{dosStepEv,divisions,deadline,prefactorElectron,prefactorHole}){
  const gap=table.data.bandgapEv,maxK=7-gap,cache=new Map(),bandDOS=new Map();
  const bands=table.bySpecies;
  function bandAt(species,band,e){
    const z=Math.max(0,e)/dosStepEv,i=Math.floor(z),frac=z-i;
    const at=k=>{
      if(k===0)return 0;
      const key=band+':'+k;
      if(!bandDOS.has(key)){
        if(performance.now()>deadline)throw Error('runtime_limit');
        // Table uses one spin state per k, in m^-3 eV^-1. Eq. (6) includes spin.
        bandDOS.set(key,table.surface(species,k*dosStepEv,band).dosEvM3*2e-27);
      }
      return bandDOS.get(key);
    };
    return at(i)*(1-frac)+at(i+1)*frac;
  }
  function node(species,i){
    const key=species+':'+i;
    if(!cache.has(key)){
      const opposite=species==='electron'?'hole':'electron',available=Math.min(i*dosStepEv,maxK);
      const {joint,sameSumEv}=integrateFinalStates(available,divisions,{
        same:e=>bands[species].map(b=>bandAt(species,b,e)),
        opposite:e=>bands[opposite].reduce((s,b)=>s+bandAt(opposite,b,e),0)
      });
      const prefactor=species==='electron'?prefactorElectron:prefactorHole; // Table II, nm^9 eV / ps
      cache.set(key,{species,energyEv:gap+available,rateS:prefactor*joint*1e12,sameSumEv});
    }
    return cache.get(key);
  }
  function evaluate(species,E){
    if(E<=gap)return {rateS:0,sameSumEv:0};
    if(E>7+1e-10)throw Error('ionization_energy_range');
    const available=Math.min(E-gap,maxK),i=Math.floor(available/dosStepEv);
    const a=node(species,i),b=node(species,i+1),fraction=b.energyEv===a.energyEv?0:(gap+available-a.energyEv)/(b.energyEv-a.energyEv);
    return {rateS:a.rateS+(b.rateS-a.rateS)*fraction,sameSumEv:a.sameSumEv+(b.sameSumEv-a.sameSumEv)*fraction};
  }
  function children(state,E,random){
    const {rateS,sameSumEv}=evaluate(state.species,E),opp=state.species==='electron'?'hole':'electron';
    if(!(rateS>0&&sameSumEv>0&&sameSumEv<E-gap))throw Error('dos_secondary_state_unavailable');
    const r=random(),energies=[sameSumEv*r,sameSumEv*(1-r),E-gap-sameSumEv];
    return energies.map((energyEv,i)=>({...table.sample(i<2?state.species:opp,energyEv,random),energyEv,x:state.x}));
  }
  return {evaluate,children,nodes:()=>[...cache.values()].sort((a,b)=>a.energyEv-b.energyEv)};
}
