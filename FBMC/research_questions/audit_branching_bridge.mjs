// Mathematical audit for the proposed bridge, NOT a transport simulator.
// Uses the supplied five-node numerical fixture to check the reward equations.
import assert from 'node:assert/strict';
import {ganExample,solveRecurrence} from '../GaN_PartII_recurrence_worked_example/gan_part2_recurrence.mjs';

function solve(matrix,rhs){
  const a=matrix.map((row,i)=>[...row,rhs[i]]),n=a.length;
  for(let k=0;k<n;k++){
    let p=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
    assert.ok(Math.abs(a[p][k])>1e-14);[a[k],a[p]]=[a[p],a[k]];
    for(let i=k+1;i<n;i++){
      const factor=a[i][k]/a[k][k];
      for(let j=k;j<=n;j++)a[i][j]-=factor*a[k][j];
    }
  }
  const x=Array(n).fill(0);
  for(let i=n-1;i>=0;i--){let b=a[i][n];for(let j=i+1;j<n;j++)b-=a[i][j]*x[j];x[i]=b/a[i][i];}
  return x;
}

const fixture=solveRecurrence({...ganExample,gridPoints:5,tolerance:1e-12});
assert.equal(fixture.status,'converged');
const {nodes,width,electronRows:er,holeRows:hr}=fixture,n=nodes.length;
const offspring=Array.from({length:2*n},()=>Array(2*n).fill(0));
const terminal=[],flightReward=[];
for(let i=0;i<n;i++){
  terminal[i]=er[i].survival;terminal[n+i]=hr[i].survival;
  flightReward[i]=er[i].survival*(width-nodes[i])/width;
  flightReward[n+i]=hr[i].survival*nodes[i]/width;
  for(let j=0;j<n;j++){
    const ke=er[i].weights[j],kh=hr[i].weights[j];
    offspring[i][j]=2*ke;offspring[i][n+j]=ke;
    offspring[n+i][j]=kh;offspring[n+i][n+j]=2*kh;
    flightReward[i]+=ke*(nodes[j]-nodes[i])/width;
    flightReward[n+i]+=kh*(nodes[i]-nodes[j])/width;
  }
}
const matrix=offspring.map((row,i)=>row.map((t,j)=>(i===j?1:0)-t));
const count=solve(matrix,terminal),charge=solve(matrix,flightReward);
const rows=nodes.map((s,i)=>({s_nm:s*1e9,z:count[i],y:count[n+i],
  pairCountGain:(count[i]+count[n+i])/2,
  pairChargeOverQ:charge[i]+charge[n+i],
  electronChargeOverQ:charge[i],holeChargeOverQ:charge[n+i]}));
const countError=Math.max(...nodes.flatMap((s,i)=>[
  Math.abs(count[i]-fixture.solution.z[i]),Math.abs(count[n+i]-fixture.solution.y[i])]));
const chargeError=Math.max(...rows.map(r=>Math.abs(r.pairChargeOverQ-r.pairCountGain)));
assert.ok(countError<1e-9);assert.ok(chargeError<1e-12);
const hidden={primary_first_II_probability:0.2,offspring_per_II:3,
  cold_continuation_probability:0.1,hot_continuation_probability:0.2};
const descendants=p=>(1-p)/(1-3*p);
hidden.primary_count_with_cold_children=0.8+0.2*3*descendants(0.1);
hidden.primary_count_with_hot_children=0.8+0.2*3*descendants(0.2);
assert.notEqual(hidden.primary_count_with_cold_children,hidden.primary_count_with_hot_children);
console.log(JSON.stringify({
  scope:'Independent linear-algebra/charge bookkeeping audit; no microscopic MC or material prediction',
  assumptions:'Five-node supplied GaN fixture; monotone drift, ideal complete collection, planar weighting potential s/W',
  rows,maxCountDifferenceFromIterativeFixture:countError,maxPairChargeCountDifference:chargeError,
  hiddenStateToy:{...hidden,scope:'Constructed three-offspring branching counterexample, NOT material data'},
  censoredRowExample:{firstII:0.2,exit:0.7,censored:0.1,
    decision:'Do not normalize firstII and exit to one and call the row complete'},
},null,2));
