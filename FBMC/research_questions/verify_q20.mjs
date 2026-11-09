// Research audit only: existing supplied solver vs existing application core.
// Run from any directory with: node FBMC/research_questions/verify_q20.mjs
import assert from 'node:assert/strict';
import {ganExample,solveRecurrence} from '../GaN_PartII_recurrence_worked_example/gan_part2_recurrence.mjs';
import {runNonlocal} from '../../fresh_sim/core/nonlocal.mjs';

const config={...ganExample,gridPoints:201};
const iterative=solveRecurrence({...config,tolerance:1e-12});
const run=(kind,refine=false)=>runNonlocal({...config,model:'nonlocal',injection:{kind},refine,relativeTolerance:1e-3,residualTolerance:1e-10});
const directE=run('electron'),directH=run('hole'),fine=run('electron',true);
const relative=(a,b)=>Math.abs(a-b)/Math.max(1,Math.abs(b));
const hand=solveRecurrence({...ganExample,gridPoints:5,tolerance:1e-12});
assert.equal(iterative.status,'converged');
assert.ok(iterative.normalizationError<=1e-10);
assert.ok(iterative.relativeResidual<=1e-10);
assert.ok(relative(iterative.solution.Me,directE.probe.M)<=1e-9);
assert.ok(relative(iterative.solution.Mh,directH.probe.M)<=1e-9);
assert.equal(fine.status,'converged');
assert.ok(fine.diagnostics.relativeGridChange<=1e-3);
console.log(JSON.stringify({
  scope:'GaN uniform field, 100nm worked numerical fixture; not paper device reproduction',
  fixed201:{Me:iterative.solution.Me,Mh:iterative.solution.Mh,
    residual:iterative.relativeResidual,normalizationError:iterative.normalizationError,
    directRelativeMe:relative(iterative.solution.Me,directE.probe.M),
    directRelativeMh:relative(iterative.solution.Mh,directH.probe.M)},
  refined:{gridPoints:fine.diagnostics.gridPoints,Me:fine.probe.M,
    relativeGridChange:fine.diagnostics.relativeGridChange,status:fine.status},
  hand:hand.iterations.filter(r=>[1,2,12].includes(r.step)).map(({step,Me,Mh})=>({step,Me,Mh})),
},null,2));
