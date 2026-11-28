import {integer} from './branching-kernel.mjs';
import {runNonlocalMc,summarizeMcGains} from './nonlocal.mjs';

export function runStudyMc(input,settings,gridPoints){
 const batchCount=settings.mcPrecision===true?5:1;
 const trials=batchCount===5?10000:integer(settings.trials??10000,'MC 시행',2,20000);
 const seed=integer(settings.seed??20261124,'MC 시드',0,4294967295);
 const maxEvents=3000,maxParticles=1000,maxTotalParticles=700000;
 const counts=new Map(),batches=[];
 let first;
 for(let index=0;index<batchCount;index++){
  const result=runNonlocalMc({...input,model:'nonlocal',gridPoints,
   mc:{trials,seed:(seed+index)>>>0,maxEvents,maxParticles,maxTotalParticles}});
  const d=result.diagnostics;
  first??=d;
  batches.push({batch:index+1,seed:d.seed,grid_points:d.gridPoints,mc_trials:d.trials,
   mc_completed_trials:d.completedTrials,mc_truncated_trials:d.truncatedTrials,
   mc_processed_particles:d.processedParticles,mc_particle_budget:d.totalParticleLimit,
   mc_event_limit:maxEvents,mc_peak_queue_limit:maxParticles,mc_peak_queue:d.peakParticles,
   mc_max_events_seen:d.maxUsedEvents,mc_charge_error:d.maxChargeBalanceError,
   ...d.truncationReasons,M_MC_batch:result.statistics?.M??null,MC_SE:result.statistics?.MStandardError??null,
   F_MC_batch:result.statistics?.F??null,status:result.status});
  for(const {gain,count} of result.gainDistribution??[])counts.set(gain,(counts.get(gain)??0)+count);
 }
 const sum=key=>batches.reduce((total,batch)=>total+batch[key],0);
 const total=trials*batchCount,truncated=sum('mc_truncated_trials');
 const pooled=truncated?{statistics:null,gainDistribution:null}:summarizeMcGains(counts,total);
 const chargeErrors=batches.map(row=>row.mc_charge_error).filter(Number.isFinite);
 const diagnostics={...first,trials:total,completedTrials:sum('mc_completed_trials'),truncatedTrials:truncated,
  batchCount,trialsPerBatch:trials,processedParticles:sum('mc_processed_particles'),totalParticleLimit:maxTotalParticles*batchCount,
  maxUsedEvents:Math.max(...batches.map(row=>row.mc_max_events_seen)),peakParticles:Math.max(...batches.map(row=>row.mc_peak_queue)),
  maxChargeBalanceError:chargeErrors.length?Math.max(...chargeErrors):null,
  truncationReasons:Object.fromEntries(Object.keys(first.truncationReasons).map(reason=>[reason,sum(reason)]))};
 return {...pooled,batches,diagnostics,status:truncated?'truncated_statistics_withheld':'completed_mc_grid_unchecked'};
}
