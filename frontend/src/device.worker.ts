import {runPipeline} from './lib/pipeline'
import {benchmarkPaperPairs} from './lib/paperBenchmark'
import {fitPairs,fitRatios,solvePdd,runMc,compareJv} from './lib/device'
import {solveContactSteady,runTransient,compareContactJv} from './lib/transient'
import {runKmc} from './lib/micro'
import {runEnergyMc} from './lib/energyMc'
import {runCrosslink} from './lib/crosslink'
import {jointTransportFit,automaticGrid,jointExample} from './lib/validation'
self.onmessage=(event)=>{const{id,kind,args}=event.data,start=performance.now();try{if(kind==='pipeline'){const result=runPipeline(args[0],progress=>self.postMessage({id,progress}));self.postMessage({id,result,elapsedMs:performance.now()-start});return}const fn={pairs:fitPairs,ratios:fitRatios,pdd:solvePdd,mc:runMc,jv:compareJv,benchmark:benchmarkPaperPairs,contactSteady:solveContactSteady,transient:runTransient,contactJv:compareContactJv,kmc:runKmc,energy:runEnergyMc,crosslink:runCrosslink,joint:jointTransportFit,grid:automaticGrid,jointExample}[kind as 'pairs'];if(!fn)throw new Error('Unknown calculation');const result=(fn as unknown as (...v:unknown[])=>unknown)(...args as unknown[]);self.postMessage({id,result,elapsedMs:performance.now()-start})}catch(error){self.postMessage({id,error:error instanceof Error?error.message:String(error)})}}
