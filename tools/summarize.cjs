'use strict';
// Summarize the two recorded runs. See tools/measure.cjs to take a new sample.
const assert = require('node:assert/strict');
const baseline = require('../benchmarks/measurements.json');
const rerun = require('../benchmarks/rerun.json');
const median = xs => {
  xs.sort((a,b)=>a-b);
  return (xs[Math.floor((xs.length-1)/2)] + xs[Math.floor(xs.length/2)])/2;
};
const rows=[];
for(const run of [baseline,rerun]){
  assert.equal(run.position,'initial');
  assert.equal(run.acceleration,false);
  assert.equal(run.rows.length,9);
  for(const budget of [500,2000,5000]){
    const trials=run.rows.filter(r=>r.budgetMs===budget).map(r=>r.trial).sort();
    assert.deepEqual(trials,[1,2,3]);
  }
  for(const row of run.rows){
    for(const k of ['nodes','depth','searchMs'])assert(Number.isSafeInteger(row[k]) && row[k]>0);
    rows.push(row);
  }
}
for(const ms of [500,2000,5000]){
  const sample=rows.filter(r=>r.budgetMs===ms);
  const nodes=sample.map(r=>r.nodes);
  console.log({
    budgetMs:ms, samples:sample.length,
    medianMs:median(sample.map(r=>r.searchMs)),
    medianNodes:median(nodes),
    rangeNodes:[Math.min(...nodes),Math.max(...nodes)],
    completedDepths:sample.map(r=>r.depth)
  });
}
