// Manufactured numerical fixture for tests ONLY. Never exported as a material example.
export function manufacturedTransport(){
 const rates=[0,1000].map(energyEv=>({energyEv,elastic:0,emission:0,absorption:0,ionization:0})),species={massKg:9e-31,thresholdEv:2,rates};
 return {model:'transport',backend:'effective_mc',transport:{source:'manufactured numerical test, not a material',temperatureK:300,bandgapEv:1,phononEnergyEv:.1,daughterMode:'equal_split',electron:structuredClone(species),hole:structuredClone(species)},fieldProfile:[{x:0,field:1e6},{x:1e-7,field:1e6}],injection:{kind:'pair',position:5e-8},birth:{electron:{energyEv:0,mu:1},hole:{energyEv:0,mu:-1}},gridPoints:3,energyNodesEv:[0,1],directionCosines:[-1,1],samplesPerState:4,directTrials:4,seed:8,maxFlightTimeS:1e-10,maxFlightSteps:100,maxParticles:100};
}
