// Explicit incoherent Beer-Lambert closure; scientific contract: research/optics_contract.md.
export const PLANCK_J_S=6.62607015e-34,LIGHT_SPEED_M_S=299792458,ELEMENTARY_CHARGE_C=1.602176634e-19;
const H=PLANCK_J_S,C=LIGHT_SPEED_M_S,Q=ELEMENTARY_CHARGE_C;
function finite(value,name,min=0,strict=false){if(typeof value!=='number'||!Number.isFinite(value)||(strict?value<=min:value<min))throw Error(`${name}: finite ${strict?'>':'>='}${min} required`);return value}
function fraction(value,name){finite(value,name);if(value>1)throw Error(`${name}: probability/reflectance must be <=1`);return value}
function checked(value,name){if(!Number.isFinite(value))throw Error(`${name}: numerical range exceeded`);return value}
function boundedArray(value,name,min,max){if(!Array.isArray(value)||value.length<min||value.length>max)throw Error(`${name}: ${min}..${max} entries required`);return value}
function orderedWavelengths(table,keys,name){boundedArray(table,name,1,2000);return table.map((row,i)=>{finite(row.wavelengthNm,`${name}.wavelengthNm`,0,true);if(i&&row.wavelengthNm<=table[i-1].wavelengthNm)throw Error(`${name}: wavelengths must strictly increase`);const copy={wavelengthNm:row.wavelengthNm};for(const[key,type]of Object.entries(keys))copy[key]=type==='fraction'?fraction(row[key],`${name}.${key}`):finite(row[key],`${name}.${key}`);return copy})}
export function interpolateOpticalTable(table,wavelengthNm){
  if(wavelengthNm<table[0].wavelengthNm||wavelengthNm>table.at(-1).wavelengthNm)throw Error(`wavelength ${wavelengthNm} nm is outside an optical/boundary table`);
  if(table.length===1)return{...table[0]};let lo=0,hi=table.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(table[mid].wavelengthNm>wavelengthNm)hi=mid;else lo=mid}const a=table[lo],b=table[hi],t=(wavelengthNm-a.wavelengthNm)/(b.wavelengthNm-a.wavelengthNm),out={wavelengthNm};for(const key of Object.keys(a))if(key!=='wavelengthNm')out[key]=a[key]*(1-t)+b[key]*t;return out;
}
function prepare(input){
  if(!input||input.model!=='optics'||input.closure!=='incoherent_beer_lambert')throw Error('model optics / explicit closure incoherent_beer_lambert required');
  if(input.spectrumMode!=='discrete_lines')throw Error('spectrumMode discrete_lines required: powerDensityWm2 is line-integrated, not per nm');
  const area=finite(input.areaM2,'areaM2',0,true),spectrum=orderedWavelengths(boundedArray(input.spectrum,'spectrum',1,300),{powerDensityWm2:'nonnegative'},'spectrum');
  let end=0;const layers=boundedArray(input.layers,'layers',1,50).map((layer,i)=>{const start=end;end=checked(end+finite(layer.thicknessM,`layers[${i}].thicknessM`,0,true),'total thickness');return{name:typeof layer.name==='string'?layer.name:`layer${i}`,start,end,thicknessM:layer.thicknessM,table:orderedWavelengths(layer.opticalTable,{alphaPerM:'nonnegative',freeYield:'fraction'},`layers[${i}].opticalTable`)}});
  const boundary=orderedWavelengths(input.boundaryTable,{frontReflectance:'fraction',internalFrontReflectance:'fraction',backReflectance:'fraction'},'boundaryTable');
  const x=boundedArray(input.xNodesM,'xNodesM',2,2001).map((value,i)=>{finite(value,`xNodesM[${i}]`);if(i&&value<=input.xNodesM[i-1])throw Error('xNodesM must strictly increase');return value});
  if(x[0]!==0||Math.abs(x.at(-1)-end)>Math.max(end,Number.MIN_VALUE)*1e-12)throw Error('xNodesM must span x=0..sum(layer thicknessM)');
  // Normalize only the already-validated floating-point endpoint, not a physical width.
  x[x.length-1]=end;
  if(2*spectrum.length*layers.length*x.length>2000000)throw Error('optical quadrature work limit exceeded (2*lines*layers*nodes <=2000000)');
  const collection=input.collection;if(!collection||!['specified','not_specified','cell_efficiencies'].includes(collection.mode))throw Error('collection.mode must be specified, not_specified, or cell_efficiencies');
  let efficiencies=null;if(collection.mode==='specified')efficiencies=Array(x.length-1).fill(fraction(collection.efficiency,'collection.efficiency'));
  else if(collection.mode==='cell_efficiencies'){if(!['user','solver'].includes(collection.origin))throw Error('collection.origin user or solver required');if(!Array.isArray(collection.values)||collection.values.length!==x.length-1)throw Error('collection.values length must equal cell count');efficiencies=collection.values.map((value,i)=>fraction(value,`collection.values[${i}]`))}
  if(input.measurements!==undefined)boundedArray(input.measurements,'measurements',0,2001);
  if(input.photocurrentConvention!==undefined&&!['signed','magnitude'].includes(input.photocurrentConvention))throw Error('photocurrentConvention must be signed or magnitude');
  if(input.measurementPrimarySource!==undefined&&!['row','optical_model'].includes(input.measurementPrimarySource))throw Error('measurementPrimarySource must be row or optical_model');
  if(input.measurementCurrentMode!==undefined&&!['current','current_density'].includes(input.measurementCurrentMode))throw Error('measurementCurrentMode must be current or current_density');
  return{area,spectrum,layers,boundary,x,width:end,efficiencies};
}
function makeRay(line,p){
  const photonEnergyJ=checked(H*C/(line.wavelengthNm*1e-9),'photon energy'),incidentPhotonFlux=checked(line.powerDensityWm2/photonEnergyJ,'incident photon flux'),boundary=interpolateOpticalTable(p.boundary,line.wavelengthNm);
  let depth=0;const layers=p.layers.map(layer=>{const optical=interpolateOpticalTable(layer.table,line.wavelengthNm),tauStart=depth;depth=checked(depth+optical.alphaPerM*layer.thicknessM,'optical depth');return{...layer,...optical,tauStart,tauEnd:depth}});
  const Rf=boundary.frontReflectance,Ri=boundary.internalFrontReflectance,Rb=boundary.backReflectance,T=Math.exp(-depth);
  const logRoundTrip=Ri===0||Rb===0?-Infinity:Math.log(Ri)+Math.log(Rb)-2*depth;
  const denominator=-Math.expm1(logRoundTrip);
  if(!(denominator>0))throw Error('perfect lossless closed cavity: no finite steady optical solution');
  const F0=checked(incidentPhotonFlux*(1-Rf)/denominator,'forward cavity flux');
  const reflected=incidentPhotonFlux*Rf,frontEscape=(1-Ri)*Rb*F0*T*T,backEscape=(1-Rb)*F0*T;
  return{...line,photonEnergyJ,incidentPhotonFlux,boundary,layers,tauTotal:depth,T,F0,Rb,denominator,reflected,frontEscape,backEscape};
}
function rayInterval(ray,left,right){
  let absorbed=0,pairs=0;const layerAbsorbed=Array(ray.layers.length).fill(0),layerPairs=Array(ray.layers.length).fill(0);
  ray.layers.forEach((layer,index)=>{const a=Math.max(left,layer.start),b=Math.min(right,layer.end);if(!(b>a)||layer.alphaPerM===0)return;const tauA=layer.tauStart+layer.alphaPerM*(a-layer.start),tauB=layer.tauStart+layer.alphaPerM*(b-layer.start),loss=-Math.expm1(-layer.alphaPerM*(b-a));
    const forward=ray.F0*Math.exp(-tauA)*loss,backward=ray.Rb*ray.F0*Math.exp(-((ray.tauTotal-tauB)+ray.tauTotal))*loss,photons=checked(forward+backward,'absorbed photon flux'),free=checked(photons*layer.freeYield,'free-pair flux');
    absorbed+=photons;pairs+=free;layerAbsorbed[index]+=photons;layerPairs[index]+=free;
  });return{absorbed:checked(absorbed,'interval absorbed flux'),pairs:checked(pairs,'interval pair flux'),layerAbsorbed,layerPairs};
}
function rayPoint(ray,x){let index=ray.layers.findIndex(layer=>x<layer.end);if(index<0)index=ray.layers.length-1;const layer=ray.layers[index],tau=layer.tauStart+layer.alphaPerM*(x-layer.start),forward=ray.F0*Math.exp(-tau),backward=ray.Rb*ray.F0*Math.exp(-((ray.tauTotal-tau)+ray.tauTotal));return{generationAbsorbed:checked(layer.alphaPerM*(forward+backward),'pointwise absorbed generation'),generationFree:checked(layer.freeYield*layer.alphaPerM*(forward+backward),'pointwise free generation')};}
export function measuredMultiplication(rows,{convention,primarySource,primaryCurrentA,currentMode='current',areaM2}={}){
  if(!Array.isArray(rows))throw Error('measurements must be an array');
  if(!['current','current_density'].includes(currentMode))throw Error('currentMode must be current or current_density');
  if(currentMode==='current_density')finite(areaM2,'measurement areaM2',0,true);
  return rows.map((original,index)=>{
    const row=currentMode==='current_density'?{...original,...Object.fromEntries([['darkCurrentA','darkCurrentDensityAm2'],['lightCurrentA','lightCurrentDensityAm2'],['primaryCurrentA','primaryCurrentDensityAm2']].map(([target,source])=>[target,typeof original[source]==='number'&&Number.isFinite(original[source])?checked(original[source]*areaM2,'J times measurement area'):null]))}:original;
    finite(row.voltageV,`measurements[${index}].voltageV`,-Number.MAX_VALUE);const warnings=[];const currentsValid=typeof row.darkCurrentA==='number'&&Number.isFinite(row.darkCurrentA)&&typeof row.lightCurrentA==='number'&&Number.isFinite(row.lightCurrentA);
    const delta=currentsValid?checked(row.lightCurrentA-row.darkCurrentA,'photocurrent difference'):null;if(!currentsValid)warnings.push('missing_dark_or_light_current');
    if(!['signed','magnitude'].includes(convention))warnings.push('photocurrent_convention_not_specified');
    const primary=primarySource==='optical_model'?primaryCurrentA:row.primaryCurrentA;
    if(primary===undefined||primary===null)warnings.push('primary_current_missing');else if(typeof primary!=='number'||!Number.isFinite(primary))warnings.push('primary_current_not_finite');else if(primary===0)warnings.push('primary_current_zero');
    let Mexp=null;if(currentsValid&&['signed','magnitude'].includes(convention)&&typeof primary==='number'&&Number.isFinite(primary)&&primary!==0){const ratio=convention==='magnitude'?Math.abs(delta)/Math.abs(primary):delta/primary;if(Number.isFinite(ratio))Mexp=ratio;else warnings.push('ratio_numeric_overflow');if(Mexp!==null&&Mexp<0)warnings.push('negative_signed_normalization');}
    const inversePrimary=typeof primary==='number'&&Number.isFinite(primary)&&primary!==0?1/Math.abs(primary):null;
    if(inversePrimary!==null&&!Number.isFinite(inversePrimary))warnings.push('normalization_sensitivity_numeric_overflow');
    return{voltageV:row.voltageV,inputCurrentMode:currentMode,darkCurrentA:typeof row.darkCurrentA==='number'&&Number.isFinite(row.darkCurrentA)?row.darkCurrentA:null,lightCurrentA:typeof row.lightCurrentA==='number'&&Number.isFinite(row.lightCurrentA)?row.lightCurrentA:null,photocurrentA:delta,primaryCurrentA:typeof primary==='number'&&Number.isFinite(primary)?primary:null,normalizationSensitivityMagnitudePerA:inversePrimary!==null&&Number.isFinite(inversePrimary)?inversePrimary:null,Mexp,status:warnings.length?'normalization_warning':'computed_current_normalization',warnings};
  });
}
export function runOptics(input){
  const p=prepare(input),rays=p.spectrum.map(line=>makeRay(line,p)),cellCount=p.x.length-1;
  const cells=Array.from({length:cellCount},(_,i)=>({x:(p.x[i]+p.x[i+1])/2,leftM:p.x[i],rightM:p.x[i+1],widthM:p.x[i+1]-p.x[i],absorbedPhotonsPerM2S:0,freePairsPerM2S:0,generationAbsorbed_m3_s:0,generationFree_m3_s:0,collectionEfficiency:p.efficiencies?.[i]??null}));
  const nodes=p.x.map((x,i)=>{const left=i===0?0:(p.x[i-1]+x)/2,right=i===p.x.length-1?p.width:(x+p.x[i+1])/2;return{x,leftM:left,rightM:right,dualWidthM:right-left,absorbedPhotonsPerM2S:0,freePairsPerM2S:0,generationFree_m3_s:0}});
  const layers=p.layers.map(layer=>({name:layer.name,leftM:layer.start,rightM:layer.end,thicknessM:layer.thicknessM,absorbedPhotonsPerM2S:0,freePairsPerM2S:0}));
  let totalPairs=0,totalAbsorbed=0,incidentPower=0,reflectedPower=0,frontEscapePower=0,backEscapePower=0,absorbedPower=0;
  const spectrum=rays.map(ray=>{
    const interval=rayInterval(ray,0,p.width);totalPairs+=interval.pairs;totalAbsorbed+=interval.absorbed;
    const absorbedPowerDensity=interval.absorbed*ray.photonEnergyJ,reflectedPowerDensity=ray.reflected*ray.photonEnergyJ,frontEscapePowerDensity=ray.frontEscape*ray.photonEnergyJ,backEscapePowerDensity=ray.backEscape*ray.photonEnergyJ;
    incidentPower+=ray.powerDensityWm2;reflectedPower+=reflectedPowerDensity;frontEscapePower+=frontEscapePowerDensity;backEscapePower+=backEscapePowerDensity;absorbedPower+=absorbedPowerDensity;
    layers.forEach((layer,i)=>{layer.absorbedPhotonsPerM2S+=interval.layerAbsorbed[i];layer.freePairsPerM2S+=interval.layerPairs[i]});
    for(const cell of cells){const value=rayInterval(ray,cell.leftM,cell.rightM);cell.absorbedPhotonsPerM2S+=value.absorbed;cell.freePairsPerM2S+=value.pairs}
    for(const node of nodes){const value=rayInterval(ray,node.leftM,node.rightM);node.absorbedPhotonsPerM2S+=value.absorbed;node.freePairsPerM2S+=value.pairs}
    const photonBalance=ray.incidentPhotonFlux-ray.reflected-ray.frontEscape-ray.backEscape-interval.absorbed;
    return{wavelengthNm:ray.wavelengthNm,powerDensityWm2:ray.powerDensityWm2,photonEnergyJ:ray.photonEnergyJ,incidentPhotonFluxPerM2S:ray.incidentPhotonFlux,forwardEntranceFluxPerM2S:ray.F0,opticalDepth:ray.tauTotal,singlePassTransmittance:ray.T,cavityDenominator:ray.denominator,frontReflectance:ray.boundary.frontReflectance,internalFrontReflectance:ray.boundary.internalFrontReflectance,backReflectance:ray.boundary.backReflectance,reflectedPhotonsPerM2S:ray.reflected,frontEscapePhotonsPerM2S:ray.frontEscape,backEscapePhotonsPerM2S:ray.backEscape,absorbedPhotonsPerM2S:interval.absorbed,freePairsPerM2S:interval.pairs,absorbedPowerDensityWm2:absorbedPowerDensity,reflectedPowerDensityWm2:reflectedPowerDensity,frontEscapePowerDensityWm2:frontEscapePowerDensity,backEscapePowerDensityWm2:backEscapePowerDensity,photonBalanceResidualPerM2S:photonBalance,relativePhotonBalanceResidual:ray.incidentPhotonFlux>0?photonBalance/ray.incidentPhotonFlux:0};
  });
  for(const[name,value]of Object.entries({totalPairs,totalAbsorbed,incidentPower,reflectedPower,frontEscapePower,backEscapePower,absorbedPower}))checked(value,name);
  for(const cell of cells){cell.generationAbsorbed_m3_s=checked(cell.absorbedPhotonsPerM2S/cell.widthM,'cell absorbed generation');cell.generationFree_m3_s=checked(cell.freePairsPerM2S/cell.widthM,'cell free generation')}
  for(const node of nodes)node.generationFree_m3_s=checked(node.freePairsPerM2S/node.dualWidthM,'node free generation');
  const profile=p.x.map(x=>{let absorbed=0,free=0;for(const ray of rays){const value=rayPoint(ray,x);absorbed+=value.generationAbsorbed;free+=value.generationFree}return{x,generationAbsorbed_m3_s:checked(absorbed,'profile absorbed generation'),generationFree_m3_s:checked(free,'profile free generation')}});
  const generatedPairsPerSecond=checked(totalPairs*p.area,'generated pair rate'),generationChargeEquivalentA=checked(Q*generatedPairsPerSecond,'generation charge equivalent');
  const collectedPairFlux=p.efficiencies?cells.reduce((sum,cell,i)=>sum+cell.freePairsPerM2S*p.efficiencies[i],0):null,primaryCurrentA=collectedPairFlux===null?null:checked(Q*p.area*collectedPairFlux,'primary current');
  const measured=input.measurements?measuredMultiplication(input.measurements,{convention:input.photocurrentConvention,primarySource:input.measurementPrimarySource,primaryCurrentA,currentMode:input.measurementCurrentMode??'current',areaM2:p.area}):[];
  const cellPairSum=cells.reduce((sum,cell)=>sum+cell.freePairsPerM2S,0),nodePairSum=nodes.reduce((sum,node)=>sum+node.freePairsPerM2S,0),energyBalance=incidentPower-reflectedPower-frontEscapePower-backEscapePower-absorbedPower;
  return{model:'optics',version:'fresh-optics-0.1.0',status:'computed_explicit_optical_closure',input:structuredClone(input),probe:{incidentPowerW:checked(incidentPower*p.area,'incident optical power'),absorbedPowerW:checked(absorbedPower*p.area,'absorbed optical power'),absorptionFraction:incidentPower>0?absorbedPower/incidentPower:null,freePairsPerM2S:totalPairs,generatedPairsPerSecond,generationChargeEquivalentA,primaryCurrentA,collectionMode:input.collection.mode},spectrum,layers,cells,nodes,profile,measurements:measured,xNodesM:[...p.x],dualWidthsM:nodes.map(node=>node.dualWidthM),generationFree_m3_s_cell:cells.map(cell=>cell.generationFree_m3_s),generationFree_m3_s_node:nodes.map(node=>node.generationFree_m3_s),diagnostics:{energyBalanceResidualWm2:energyBalance,relativeEnergyBalanceResidual:incidentPower>0?energyBalance/incidentPower:0,totalAbsorbedPhotonsPerM2S:totalAbsorbed,cellPairMappingResidualPerM2S:cellPairSum-totalPairs,nodePairMappingResidualPerM2S:nodePairSum-totalPairs,relativeCellPairMappingResidual:totalPairs>0?(cellPairSum-totalPairs)/totalPairs:0,relativeNodePairMappingResidual:totalPairs>0?(nodePairSum-totalPairs)/totalPairs:0,maxRelativePhotonBalanceResidual:Math.max(...spectrum.map(row=>Math.abs(row.relativePhotonBalanceResidual)))},trace:[
    {label:'파장별 입사 광자수',formula:'Φinc(λ) = Pdensity,line(λ)/(hc/λ)',substitution:`${spectrum.length} discrete lines; h=${H}, c=${C}`,value:spectrum.reduce((sum,row)=>sum+row.incidentPhotonFluxPerM2S,0),unit:'m⁻²s⁻¹'},
    {label:'비간섭 왕복 광강도',formula:'F0 = Φinc(1−Rf)/(1−Ri Rb exp(−2τ))',substitution:'Rf 외부 앞면, Ri 내부 앞면, Rb 뒤 경계; 각 값은 입력 table',value:null,unit:'photon m⁻²s⁻¹'},
    {label:'자유 광쌍 생성',formula:'Gfree(x)=Σλ yield(x,λ) α(x,λ)[Φforward+Φbackward]',substitution:'각 cell 및 node dual volume에 지수함수 정확 적분',value:totalPairs,unit:'pairs m⁻²s⁻¹'},
    {label:'수집 전 생성 전하 상당량',formula:'Igen,equiv = q Adevice ∫Gfree dx',substitution:`${Q} × ${p.area} × ${totalPairs}`,value:generationChargeEquivalentA,unit:'A (not collected current)'},
    {label:'일차 수집 전류',formula:'Iprimary = q Adevice Σcell ηcollection,cell ∫cell Gfree dx',substitution:input.collection.mode==='not_specified'?'collection 미지정: 수집 효율을 1로 채우지 않음':`collection.mode=${input.collection.mode}`,value:primaryCurrentA,unit:'A'},
    {label:'광학 에너지 수지',formula:'Pinc − Preflected − PfrontEscape − PbackEscape − Pabsorbed',substitution:'전체 discrete lines 합산',value:energyBalance,unit:'W/m² residual'}],assumptions:[
    '표준 incoherent Beer-Lambert intensity closure입니다. 원 논문의 ATLAS 광학 덱 또는 absorption 측정 곡선 재현을 주장하지 않습니다.',
    '각 spectral powerDensityWm2는 line에 적분된 W/m²입니다. spectral density W/m²/nm가 아닙니다.',
    '앞면 외부/내부 및 뒤 반사율로 비간섭 왕복을 합산합니다. 층 내부 Fresnel 반사·위상 간섭·편광·TMM·산란광은 포함하지 않습니다.',
    'freeYield는 흡수 photon→free pair 분리 확률입니다. collection efficiency와 II multiplication을 포함하지 않습니다.',
    'cell G는 cell 평균, node G는 midpoint dual-control-volume 평균, profile은 좌표의 점값입니다. 어느 표현을 solver에 넣는지 구분하세요.',
    'collection.origin=solver도 외부에서 전달한 효율입니다. 본 광학 모듈은 전하 수송을 풀지 않습니다.',
    '측정 Mexp는 명시된 부호 convention과 일차 전류로 정규화한 관측량입니다. 수집 변화·트랩·주입 효과를 배제하는 II 증거가 아닙니다.'
  ]};
}
