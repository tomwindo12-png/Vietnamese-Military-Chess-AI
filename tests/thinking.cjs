'use strict';
// node tests/thinking.cjs
// Real game rules, opening and dispatcher with deterministic worker delivery.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const E=require('../src/duel/engine.js'),M=require('../src/duel/match.js');
const read=file=>fs.readFileSync(path.join(__dirname,'../src/duel',file),'utf8');
const source=read('opening.js')+'\n'+read('thinking.js')+'\n;({matchSearch,KY_OPENING,KY_FAST_OPENING})';
const bot='bot-worker.js';
const done={type:'done',score:17,depth:5,ms:700,source:'Tìm kiếm'};
function setup(){
  const workers=[],tasks=[],messages=[];
  const doc={hidden:false,addEventListener(name,fn){this[name]=fn;}};
  function duelWorker(file){
    const w={file,requests:[],terminated:0,
      postMessage(req){assert.equal(this.terminated,0);this.requests.push(structuredClone(req));},
      send(data){this.onmessage({data});},
      terminate(){this.terminated++;}
    };
    workers.push(w);return w;
  }
  const {matchSearch:api,KY_OPENING,KY_FAST_OPENING}=vm.runInNewContext(source,{
    CommanderMatch:M,CommanderEngine:E,window:{duelWorker},document:doc,
    queueMicrotask:fn=>tasks.push(fn)
  });
  const run=(req,file=bot)=>api.run(file,req,data=>messages.push(structuredClone(data)));
  const flush=()=>{while(tasks.length)tasks.shift()();};
  return {api,run,workers,doc,messages,flush,book:structuredClone(KY_OPENING),
    shortBook:structuredClone(KY_FAST_OPENING)};
}
const initial={turn:'red',pending:null,pieces:E.initial()};
const input={ms:10000,fast:true,state:{...initial,pieces:initial.pieces.slice().reverse()},history:[]};
{
  const {api,run,workers,messages,flush,book}=setup();
  assert.equal(book.length,4);
  const history=[];
  let state=initial;
  for(const entry of book){
    const req={ms:30000,fast:true,state,history:history.slice()};
    api.ponder(req);
    run(req);flush();
    const hit=messages.pop();
    assert.equal(workers.length,0);
    assert.equal(hit.type,'done');assert.equal(hit.ms,0);
    for(const key of ['line','pv','depth','nodes','score'])assert.deepEqual(hit[key],entry[key]);
    history.push(state);
    for(const action of hit.line)state=action?M.applyAction(state,action):M.finishTurn(state);
    assert(!state.pending&&history.at(-1).turn!==state.turn);
  }
  const exact={...input,state:initial,ms:30000};
  run(exact).cancel();flush();assert.equal(messages.length,0);
  // Reject a changed path or piece order, unsupported budget or opt-out.
  const misses=[{...exact,history:[initial]},input,{...exact,fast:false},
    {...exact,ms:500},{...exact,state,history:[]}];
  for(const miss of misses)run(miss).cancel();
  flush();assert.equal(workers.length,misses.length);assert.equal(messages.length,0);
  assert(workers.every(w=>w.terminated===1));
  console.log('PASS opening keys and complete legal turns',book.length);
}
{
  const {api,run,workers,messages,flush,book,shortBook}=setup();
  assert.equal(shortBook.length,12);
  const main=book.map((info,i)=>({prefix:book.slice(0,i).map(b=>b.line),info}));
  const extra=[];
  function follow(state,line){
    const side=state.turn;
    for(const action of line){
      assert.equal(state.turn,side);
      state=action?M.applyAction(state,action):M.finishTurn(state);
    }
    assert(!state.pending&&side!==state.turn);
    return state;
  }
  for(const {prefix,info} of [...main,...shortBook]){
    let state=initial;
    const history=[];
    for(const line of prefix){history.push(state);state=follow(state,line);}
    for(const ms of [1000,1500,2000,3000,5000,10000,20000,30000]){
      const req={state,history,ms,fast:true};
      api.ponder(req);
      run(req);flush();
      assert.equal(workers.length,0);
      const hit=messages.pop();
      assert.equal(hit.type,'done');assert.equal(hit.ms,0);
      for(const key of ['line','pv','depth','nodes','qNodes','score'])assert.deepEqual(hit[key],info[key]);
      follow(state,hit.line);
    }
    if(!book.includes(info))extra.push({state,history,fast:true});
  }
  // Reject unsupported budgets and opt-out play.
  const changed=structuredClone(extra[0]);
  changed.history[0].pieces[1].hero=true;
  const misses=[...extra.flatMap(req=>[500,2500].map(ms=>({...req,ms}))),
    {...changed,ms:1000},{...extra[0],ms:1500,fast:false},{...extra[0],ms:2000,history:[]}];
  for(const req of misses)run(req).cancel();
  flush();
  assert.equal(workers.length,misses.length);
  assert.equal(messages.length,0);
  assert(workers.every(w=>w.terminated===1));
  console.log('PASS 16 opening positions at all 8 accelerated clocks, path checks and opt-out');
}
{
  const {api,run,workers,messages,flush}=setup();
  api.ponder(input);
  const w=workers[0];
  w.send({type:'info',depth:2});assert.equal(messages.length,0);
  const job=run(structuredClone(input));
  assert.equal(workers.length,1);assert.equal(w.requests.length,1);
  w.send({type:'info',depth:4});w.send(done);
  assert.equal(messages.length,2);assert.equal(messages[0].depth,4);
  assert.equal(messages[1].score,done.score);assert.notEqual(messages[1].source,done.source);
  job.cancel();assert.equal(w.terminated,0);
  run(input);assert.equal(messages.length,2);flush();
  assert.equal(messages[2].ms,0);assert.equal(messages[2].score,done.score);
  api.ponder(input);assert.equal(w.requests.length,1);
  const other={...input,ms:5000};
  api.ponder(other);assert.equal(workers.length,1);assert.equal(w.requests.length,2);
  w.send({...done,score:23});assert.equal(messages.length,3);
  run(other);flush();assert.equal(messages[3].score,23);assert.equal(messages[3].ms,0);
  run({...input,fast:false});assert.equal(w.requests.length,3);w.send(done);
  api.shutdown();api.shutdown();assert.equal(w.terminated,1);
  console.log('PASS in-flight hit, completed prediction, cache, opt-out, idle reuse and cleanup');
}
{
  const req={...input,history:[initial,{...initial,turn:'blue'}]};
  const alt=structuredClone(req);alt.history[0].pieces[0].hero=true;
  for(const miss of [alt,{...req,ms:5000},{...req,state:{...initial,turn:'blue'}}]){
    const {api,run,workers,messages,flush}=setup();
    api.ponder(req);
    const stale=workers[0].onmessage;
    const job=run(miss);
    assert.equal(workers[0].terminated,1);assert.equal(workers.length,2);
    assert.deepEqual(workers[1].requests,[miss]);
    stale({data:done});assert.equal(messages.length,0);
    const late=workers[1].onmessage;
    job.cancel();job.cancel();late({data:done});flush();
    assert.equal(workers[1].terminated,1);assert.equal(messages.length,0);
    run(req);assert.equal(workers.length,3);workers[2].send(done);
    run(miss);assert.equal(workers[2].requests.length,2);
    workers[2].send({...done,fallback:true});
    run(miss).cancel();assert.equal(workers[2].requests.length,3);
  }
  console.log('PASS changed early history, budget, board, stale callbacks and uncached fallback');
}
{
  const {api,run,workers,doc,messages}=setup();
  api.ponder(input);doc.hidden=true;doc.visibilitychange();api.ponder(input);
  assert.equal(workers.length,1);assert.equal(workers[0].terminated,1);
  doc.hidden=false;api.ponder(input);api.cancelPrediction();
  assert.equal(workers[1].terminated,1);
  api.ponder(input);run(input).cancel();assert.equal(workers[2].terminated,1);
  api.ponder(input);api.shutdown();assert.equal(workers[3].terminated,1);
  run(input);workers[4].onerror();
  assert.equal(messages[0].type,'error');assert.equal(workers[4].terminated,1);
  run({...input,fast:false},'sharp-worker.js');workers[5].send(done);
  assert.equal(workers[5].file,'sharp-worker.js');assert.equal(workers[5].terminated,1);
  console.log('PASS visibility, prediction cancellation, errors and non-KyVuong worker disposal');
}
