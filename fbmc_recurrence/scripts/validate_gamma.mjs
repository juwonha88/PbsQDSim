// Independent source analytic reference. Does not patch or fit the transport.
import {writeFile} from 'node:fs/promises';
import {FullBandTable,Q,HBAR,mat} from '../core/fullband-table.mjs';
import {loadMaterial} from '../core/fullband.mjs';
const m0=9.1093837139e-31,mass=.063*m0,alpha=1.16,energies=[.01,.05,.1,.2,.4],rows=[];
for(const materialId of ['gaas_n7','gaas_n9','gaas_n13']){
 const table=new FullBandTable(loadMaterial(materialId));
 for(const E of energies){const k=Math.sqrt(2*mass*Q*E*(1+alpha*E))/HBAR,u=mat(table.inv,[k,0,0]),state=table.locate(0,u,mat(table.inv,[1,0,0])),referenceVelocity=HBAR*k/(mass*(1+2*alpha*E));rows.push({materialId,referenceEnergyEv:E,kPerM:k,referenceVelocityMps:referenceVelocity,tableEnergyEv:state.energy,tableVelocityMps:state.velocity[0],energyRelativeDifference:Math.abs(state.energy/E-1),velocityRelativeDifference:Math.abs(state.velocity[0]/referenceVelocity-1)});}
}
const comparisons=energies.map(E=>{const r=rows.filter(r=>r.referenceEnergyEv===E);return {energyEv:E,n7To9:Math.abs(r[1].tableVelocityMps/r[0].tableVelocityMps-1),n9To13:Math.abs(r[2].tableVelocityMps/r[1].tableVelocityMps-1)};});
const result={reference:'S22 Dolgos thesis PDF p.132 Table B.1 and Eqs.B26-B28: Gamma mass .063 m0, nonparabolicity 1.16 eV^-1',definition:'same physical [100] k evaluated in three local-EPM tables vs source analytic Gamma; differences include model and mesh error',threshold:.01,gridPassed:comparisons.every(c=>c.n7To9<=.01&&c.n9To13<=.01),sourceAgreementPassed:rows.every(r=>r.velocityRelativeDifference<=.01&&r.energyRelativeDifference<=.01),rows,comparisons};
await writeFile(new URL('../research/gamma-validation.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
