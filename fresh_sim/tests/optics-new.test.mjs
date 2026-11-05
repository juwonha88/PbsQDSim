// Explicit closure checks, not measured PbS reproduction. All optical parameters synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runOptics,measuredMultiplication,PLANCK_J_S,LIGHT_SPEED_M_S,ELEMENTARY_CHARGE_C} from '../core/optics.mjs';
const H=PLANCK_J_S,C=LIGHT_SPEED_M_S,Q=ELEMENTARY_CHARGE_C;
function close(a,b,tolerance=1e-12){assert.ok(Number.isFinite(a),String(a));assert.ok(Math.abs(a-b)<=tolerance*Math.max(Math.abs(b),1e-100),`${a} != ${b}`)}
function base(){return{model:'optics',closure:'incoherent_beer_lambert',areaM2:2e-6,spectrumMode:'discrete_lines',spectrum:[{wavelengthNm:940,powerDensityWm2:2}],layers:[{name:'synthetic absorber',thicknessM:5e-7,opticalTable:[{wavelengthNm:940,alphaPerM:2e6,freeYield:.8}]}],boundaryTable:[{wavelengthNm:940,frontReflectance:.1,internalFrontReflectance:0,backReflectance:0}],xNodesM:[0,1e-7,3e-7,5e-7],collection:{mode:'specified',efficiency:.7}}}

test('monochromatic Beer-Lambert absorption, free pairs and collected primary current agree with direct definitions',()=>{
 const p=base(),r=runOptics(p),incident=2/(H*C/(940e-9)),absorbed=incident*.9*(1-Math.exp(-1));
 close(r.spectrum[0].absorbedPhotonsPerM2S,absorbed);close(r.probe.freePairsPerM2S,absorbed*.8);close(r.probe.generationChargeEquivalentA,Q*p.areaM2*absorbed*.8);close(r.probe.primaryCurrentA,Q*p.areaM2*absorbed*.8*.7);close(r.probe.incidentPowerW,4e-6);close(r.probe.absorptionFraction,.9*(1-Math.exp(-1)));
});
test('unprovided collection remains null instead of becoming unity',()=>{
 const p=base();p.collection={mode:'not_specified'};const r=runOptics(p);assert.equal(r.probe.primaryCurrentA,null);assert.ok(r.probe.generationChargeEquivalentA>0);assert.ok(r.cells.every(cell=>cell.collectionEfficiency===null));assert.throws(()=>runOptics({...p,collection:undefined}));
});
test('different cell collection efficiencies and solver provenance are explicitly applied',()=>{
 const p=base();p.collection={mode:'cell_efficiencies',values:[.1,.5,.9],origin:'solver'};const r=runOptics(p),expected=Q*p.areaM2*r.cells.reduce((sum,cell,i)=>sum+cell.freePairsPerM2S*p.collection.values[i],0);close(r.probe.primaryCurrentA,expected);assert.throws(()=>runOptics({...p,collection:{...p.collection,values:[1]}}));
});
test('incoherent round trips conserve reflected, front-escaped, back-escaped and absorbed energy',()=>{
 const p=base();p.boundaryTable[0]={wavelengthNm:940,frontReflectance:.2,internalFrontReflectance:.6,backReflectance:.8};const r=runOptics(p),s=r.spectrum[0],T=Math.exp(-1),den=1-.6*.8*T*T,expectedF=s.incidentPhotonFluxPerM2S*.8/den;
 close(s.forwardEntranceFluxPerM2S,expectedF);close(s.absorbedPhotonsPerM2S,expectedF*(1-T)*(1+.8*T));
 close((s.reflectedPhotonsPerM2S+s.frontEscapePhotonsPerM2S+s.backEscapePhotonsPerM2S+s.absorbedPhotonsPerM2S)/s.incidentPhotonFluxPerM2S,1);assert.ok(Math.abs(r.diagnostics.relativeEnergyBalanceResidual)<1e-14);
});
test('a zero-absorption perfect closed cavity is undefined, not silently zero',()=>{
 const p=base();p.layers[0].opticalTable[0].alphaPerM=0;p.boundaryTable[0].internalFrontReflectance=1;p.boundaryTable[0].backReflectance=1;assert.throws(()=>runOptics(p),/closed cavity/);
 p.boundaryTable[0].backReflectance=.7;const r=runOptics(p);assert.equal(r.probe.absorptionFraction,0);assert.equal(r.probe.primaryCurrentA,0);assert.ok(Math.abs(r.diagnostics.relativeEnergyBalanceResidual)<1e-14);
});
test('nonuniform cell and midpoint dual-node mappings preserve generation across material boundaries',()=>{
 const p=base();p.xNodesM=[0,.02e-6,.17e-6,.36e-6,.5e-6];p.layers=[{name:'front',thicknessM:.2e-6,opticalTable:[{wavelengthNm:940,alphaPerM:4e6,freeYield:.3}]},{name:'back',thicknessM:.3e-6,opticalTable:[{wavelengthNm:940,alphaPerM:1e6,freeYield:.9}]}];p.boundaryTable[0].internalFrontReflectance=.4;p.boundaryTable[0].backReflectance=.7;
 const r=runOptics(p),fromCells=r.cells.reduce((sum,c)=>sum+c.generationFree_m3_s*c.widthM,0),fromNodes=r.nodes.reduce((sum,n)=>sum+n.generationFree_m3_s*n.dualWidthM,0),fromLayers=r.layers.reduce((sum,l)=>sum+l.freePairsPerM2S,0);
 close(fromCells,r.probe.freePairsPerM2S);close(fromNodes,r.probe.freePairsPerM2S);close(fromLayers,r.probe.freePairsPerM2S);close(r.dualWidthsM.reduce((a,b)=>a+b,0),.5e-6);assert.equal(r.generationFree_m3_s_node.length,p.xNodesM.length);assert.equal(r.generationFree_m3_s_cell.length,p.xNodesM.length-1);assert.ok(Math.abs(r.diagnostics.relativeNodePairMappingResidual)<1e-14);
});
test('spectral lines use their own photon energies before summation and never assume a wavelength-bin width',()=>{
 const p=base();p.spectrum=[{wavelengthNm:500,powerDensityWm2:1},{wavelengthNm:1000,powerDensityWm2:1}];p.layers[0].opticalTable=[{wavelengthNm:500,alphaPerM:2e6,freeYield:.8},{wavelengthNm:1000,alphaPerM:2e6,freeYield:.8}];p.boundaryTable=[{wavelengthNm:500,frontReflectance:0,internalFrontReflectance:0,backReflectance:0},{wavelengthNm:1000,frontReflectance:0,internalFrontReflectance:0,backReflectance:0}];
 const r=runOptics(p);close(r.spectrum[1].incidentPhotonFluxPerM2S/r.spectrum[0].incidentPhotonFluxPerM2S,2);close(r.probe.freePairsPerM2S,(500e-9+1000e-9)/(H*C)*(1-Math.exp(-1))*.8);assert.throws(()=>runOptics({...p,spectrumMode:'per_nm'}));
});
test('optical tables interpolate wavelength explicitly but reject extrapolation and missing yield',()=>{
 const p=base();p.layers[0].opticalTable=[{wavelengthNm:900,alphaPerM:1e6,freeYield:.2},{wavelengthNm:980,alphaPerM:3e6,freeYield:.8}];const r=runOptics(p);close(r.probe.freePairsPerM2S,r.spectrum[0].absorbedPhotonsPerM2S*.5);
 p.spectrum[0].wavelengthNm=1000;assert.throws(()=>runOptics(p),/outside/);p.spectrum[0].wavelengthNm=940;delete p.layers[0].opticalTable[0].freeYield;assert.throws(()=>runOptics(p));
});
test('measured normalization requires explicit sign convention and a nonzero primary current',()=>{
 const rows=[{voltageV:-2,darkCurrentA:-1e-9,lightCurrentA:-5e-9,primaryCurrentA:2e-9}];
 const unspecified=measuredMultiplication(rows);assert.equal(unspecified[0].Mexp,null);assert.ok(unspecified[0].warnings.includes('photocurrent_convention_not_specified'));
 close(measuredMultiplication(rows,{convention:'signed'})[0].Mexp,-2);close(measuredMultiplication(rows,{convention:'magnitude'})[0].Mexp,2);
 assert.equal(measuredMultiplication([{...rows[0],primaryCurrentA:0}],{convention:'magnitude'})[0].Mexp,null);assert.equal(measuredMultiplication([{...rows[0],primaryCurrentA:undefined}],{convention:'magnitude'})[0].Mexp,null);
});
test('optical primary normalization is used only when selected, preserving a missing measured denominator',()=>{
 const p=base();p.measurements=[{voltageV:-2,darkCurrentA:1e-9,lightCurrentA:5e-9}];p.photocurrentConvention='magnitude';assert.equal(runOptics(p).measurements[0].Mexp,null);p.measurementPrimarySource='optical_model';const r=runOptics(p);close(r.measurements[0].Mexp,4e-9/r.probe.primaryCurrentA);
});
test('zero incident power and opaque absorbers do not create NaN probabilities or hidden primary current',()=>{
 const p=base();p.spectrum[0].powerDensityWm2=0;const dark=runOptics(p);assert.equal(dark.probe.absorptionFraction,null);assert.equal(dark.probe.primaryCurrentA,0);assert.ok(dark.cells.every(cell=>cell.generationFree_m3_s===0));p.spectrum[0].powerDensityWm2=2;p.layers[0].opticalTable[0].alphaPerM=1e12;const opaque=runOptics(p);close(opaque.probe.absorptionFraction,.9);assert.ok(Math.abs(opaque.diagnostics.relativeEnergyBalanceResidual)<1e-14);
});
test('invalid material fractions, missing boundaries, grid span and work excess are rejected',()=>{
 const p=base();assert.throws(()=>runOptics({...p,boundaryTable:undefined}));assert.throws(()=>runOptics({...p,xNodesM:[0,1e-7]}));assert.throws(()=>runOptics({...p,collection:{mode:'specified',efficiency:1.2}}));p.layers[0].opticalTable[0].freeYield=1.1;assert.throws(()=>runOptics(p));
});
test('J-V input converts explicitly supplied A/m2 densities using the device area',()=>{
 const p=base();p.measurementCurrentMode='current_density';p.photocurrentConvention='magnitude';p.measurements=[{voltageV:-3,darkCurrentDensityAm2:-2,lightCurrentDensityAm2:-10,primaryCurrentDensityAm2:-4}];const r=runOptics(p).measurements[0];close(r.darkCurrentA,-2*p.areaM2);close(r.photocurrentA,-8*p.areaM2);close(r.Mexp,2);assert.equal(r.inputCurrentMode,'current_density');
 const missing=runOptics({...p,measurementCurrentMode:'current'}).measurements[0];assert.equal(missing.Mexp,null);assert.ok(missing.warnings.includes('missing_dark_or_light_current'));
});
