'use strict';
// Run with node tests/duel-time.cjs. No time-sensitive search assertions.
const assert = require('node:assert/strict');
const T = require('../src/duel/duel-time.js');
const E = require('../src/duel/engine.js');
const M = require('../src/duel/match.js');
const B = require('../src/duel/bot.js');

assert.deepEqual(T.choices, [500,1000,1500,2000,3000,5000,10000,20000,30000]);
assert.deepEqual(T.input(), {ms:2000,fast:true});
for (const ms of T.choices) {
  // No selectable time can reintroduce a depth or node cap.
  assert.deepEqual(T.input(ms), {ms,fast:ms>=1000});
  assert.deepEqual(T.input(ms,false), {ms,fast:false});
  for (const engine of ['easy','medium','kyvuong','sharp','sharpjs']) {
    const saved={red:{engine,ms},blue:{engine,ms:30000}};
    assert.deepEqual(T.checkedPlayers(saved),{
      red:{engine:'kyvuong',ms},blue:{engine:'kyvuong',ms:30000}
    });
    assert.equal(saved.red.engine,engine);
  }
}
for(const bad of [null,{}, {engine:'__proto__',ms:500},{engine:'kyvuong',ms:-1}])
  assert.equal(T.checkedPlayers({red:T.seat(),blue:bad}),null);

function search(ms, state) {
  const copy = structuredClone(state);
  const request = T.input(ms);
  // Use an identical node count for reproducibility in this test only.
  const maxNodes = 250000;
  const answer = B.search({state, ...request, maxNodes, workOnly:true});
  assert.deepEqual(state, copy);
  assert(answer.nodes <= maxNodes);
  assert(answer.line.length > 0);
  let game = state;
  for (const action of answer.line) {
    assert.equal(game.turn, state.turn);
    game = action === null ? M.finishTurn(game) : M.applyAction(game, action);
  }
  assert(!game.pending);
  assert.notEqual(game.turn,state.turn);
  return {answer,game};
}

const initial = {turn:'red',pieces:E.initial(),pending:null};
const full = search(T.defaultMs,initial).answer;
assert(full.depth>3 && full.nodes>45000);
console.log('PASS all 9 clocks, legacy seats, full search depth', full.depth,'nodes',full.nodes);

// Launch from a ship. One turn requires a shot and a separate aircraft action.
const pieces = [['rC',10,0],['rN',2,4],['rJ',2,4,'rN'],['rI',3,1],
  ['bC',6,8],['bR',4,6],['bI',7,9],['bG',9,10]].map(([id,x,y,parentId=null]) =>
  ({id,team:id[0]==='r'?'red':'blue',type:id[1],parentId,hero:false,x,y}));
for (const ms of [500,2000,30000]) {
  const {answer,game} = search(ms,{turn:'red',pieces,pending:null});
  assert.equal(answer.line.length,2);
  assert.equal(game.winner,'red');
}
console.log('PASS legal turns and a two-action finish on three different clocks');
