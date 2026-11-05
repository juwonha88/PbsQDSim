// Manufactured numerical regression cases only. Never import this file into public UI/API examples.
import {runLocal,multiplication} from '../../core/local.mjs';
export function syntheticExamples(){
 const local={model:'local',electron:{A:2e6,Ecrit:2e7,exponent:1.4},hole:{A:2e5,Ecrit:3e7,exponent:1.6},width:5e-7,fieldMin:1e7,fieldMax:4e7,voltageMin:0,voltageMax:20,points:40,probeField:2e7};
 const device={model:'device',closure:'fixed_charge_unidirectional_local_drift',velocityModel:'linear_mobility',electrostatics:{x_m:[0,1.25e-7,2.5e-7,3.75e-7,5e-7],relativePermittivity_cell:[9,9,9,9],fixedCharge_C_m3_cell:[20,20,20,20],leftVoltage_V:0,rightVoltage_V:10},electronMobility_m2_Vs_cell:[1e-4,1e-4,1e-4,1e-4],holeMobility_m2_Vs_cell:[5e-5,5e-5,5e-5,5e-5],primaryGeneration_m3_s_cell:[1e24,1e24,1e24,1e24],electronInjection_m2_s:0,holeInjection_m2_s:0,alpha_per_m_cell:[5e5,5e5,5e5,5e5],beta_per_m_cell:[1e5,1e5,1e5,1e5],impactIonization:true};
 const nonlocal={model:'nonlocal',fieldProfile:[{x:0,field:2e7},{x:5e-7,field:2e7}],electron:{A:8e5,Ecrit:1e7,exponent:1.4,thresholdEv:.2},hole:{A:2e5,Ecrit:1.5e7,exponent:1.6,thresholdEv:.3},injection:{kind:'pair',position:2.5e-7},gridPoints:41,refine:true,relativeTolerance:.02,residualTolerance:1e-8,mc:{trials:500,seed:2026,maxEvents:1000,maxParticles:3000,maxTotalParticles:200000,velocityElectron:1e4,velocityHole:5e3,timeBins:80,maxTime:2e-9}};
 const rates=[0,.03,.1,.5,1,5].map(energyEv=>({energyEv,elastic:1e12,emission:8e11,absorption:2e11,ionization:energyEv<.5?0:2e11}));
 const energy={model:'energy',width:5e-7,field:2e5,electron:{massKg:9.1093837139e-32,initialEnergyEv:.03,thresholdEv:.5,injectionX:5e-7,initialDirection:'alongForce',rates},hole:{massKg:1.82187674278e-31,initialEnergyEv:.03,thresholdEv:.5,injectionX:0,initialDirection:'alongForce',rates:structuredClone(rates)},phononEnergyEv:.03,temperatureK:300,phononMode:'tabulated',bandgapEv:.3,ionizationMode:'stopAtFirst',trials:40,seed:2026,maxTime:2e-10,maxStep:2e-14,maxEvents:2000,maxSteps:20000,energyMaxEv:5,bins:80};
 const gain=multiplication(6e5,1e5,5e-7);
 const inverse={model:'inverse',width:5e-7,rows:[{field:2e7,Me:gain.Me,Mh:gain.Mh,deltaMe:.005,deltaMh:.005}]};
 const sweep={model:'sweep',base:device,axis:{path:'electrostatics.rightVoltage_V',values:[4,6,8,10,12,14]},metrics:['probe.multiplication','probe.currentMagnitude_A_m2','probe.electronTransit_s','probe.maxField_V_m']};
 const compare={model:'compare',base:device,metrics:['probe.multiplication','probe.currentMagnitude_A_m2','probe.integratedIIPairs_m2_s']};
 const target=structuredClone(local);target.electron.A=2.5e6;
 const fit={model:'fit',base:local,parameters:[{path:'electron.A',min:1e6,max:4e6,scale:'log'}],rows:[1.5e7,2e7,2.5e7,3e7].map((E,i)=>({split:i===3?'holdout':'calibration',overrides:{probeField:E},observed:{'probe.Me':runLocal({...target,probeField:E}).probe.Me},sigma:{'probe.Me':.03}})),maxEvaluations:300,tolerance:1e-6};
 const coupled={model:'coupled',device,avalanche:nonlocal,fieldInterpolation:'cell-centre-linear',transportLink:'device-mobility'};
 return {nonlocal,device,energy,inverse,sweep,fit,compare,coupled};
}
