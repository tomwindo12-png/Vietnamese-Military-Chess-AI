'use strict';
// Start every search in its own worker. The engine timer excludes worker startup.
const {Worker, isMainThread, parentPort, workerData} = require('node:worker_threads');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

if (!isMainThread) {
  const B = require('../src/duel/bot.js');
  const E = require('../src/duel/engine.js');
  const M = require('../src/duel/match.js');
  let state = {turn:'red',pending:null,pieces:E.initial()};
  const answer = B.search({state,ms:workerData,history:[],fast:false});
  for (const a of answer.line) state = a ? M.applyAction(state,a) : M.finishTurn(state);
  assert(!state.pending && state.turn==='blue');
  parentPort.postMessage({budgetMs:workerData, searchMs:Math.round(answer.ms),
    nodes:answer.nodes, depth:answer.depth});
} else {
  async function main(){
    const rows = [];
    for (let trial=1;trial<=3;trial++) {
      for (const ms of [[500,2000,5000],[2000,5000,500],[5000,500,2000]][trial-1]) {
        const worker = new Worker(__filename,{workerData:ms});
        const row = await new Promise((resolve,reject)=>{
          worker.once('message',resolve);
          worker.once('error',reject);
          worker.once('exit',code=>reject(new Error('No measurement, worker exit '+code)));
        });
        rows.push({trial,...row});
        console.log(rows.at(-1));
      }
    }
    for(const budgetMs of [500,2000,5000]) {
      const group=rows.filter(row=>row.budgetMs===budgetMs);
      const median=key=>group.map(row=>row[key]).sort((a,b)=>a-b)[1];
      console.log('Median at '+budgetMs+' ms:',median('searchMs'),'ms,',median('nodes'),'nodes, depth',median('depth'));
    }
    const out=path.resolve(__dirname,'../benchmarks');
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(path.join(out,'local.json'), JSON.stringify({
      node:process.version,platform:process.platform,arch:process.arch,
      position:'initial',acceleration:false,rows
    },null,2)+'\n');
  }
  main().catch(error=>{console.error(error); process.exitCode=1;});
}
