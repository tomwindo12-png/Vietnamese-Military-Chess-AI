'use strict';
const assert=require('node:assert/strict');
const {positions}=require('./bot-positions.cjs'),E=require('../src/duel/engine.js');
const M=require('../src/duel/match.js'),B=require('../src/duel/bot.js');
function verify(state,options){
 const copy=structuredClone(state);
 const r=B.search({state,history:[],ms:500,...options});
 assert.deepEqual(state,copy);
 assert(r.line.length&&r.line.length<=4);
 let s=state;
 for(const a of r.line){
  assert.equal(s.turn,state.turn);s=a?M.applyAction(s,a):M.finishTurn(s);
 }
 assert(!s.pending);assert.notEqual(s.turn,state.turn);
 return [s,r];
}
for(const team of ['red','blue']){
 const base=team==='red'?'r':'b',other=team==='red'?'b':'r';
 // The infantry separates the commanders while still allowing the flight.
 const pieces=[['J',5,3],['C',5,3,'J'],['I',5,4],['T',5,6],['C',5,6,'T'],['G',6,6]].map(([type,x,y,parent],i)=>{
  const prefix=i<3?base:other;
  return {id:prefix+type,x,y,type,team:prefix==='r'?'red':'blue',parentId:parent?prefix+parent:null,hero:false};
 });
 const s={turn:team,pieces,pending:null};
 const sacrifice=E.action(pieces,pieces[0],5,6,{returnPlane:true});
 assert(!E.commandersFacing(s.pieces));
 assert.equal(sacrifice.loss.kind,'suicide');
 assert.equal(M.winner(E.execute(pieces,sacrifice).pieces),'draw');
 // An action that also sacrifices the player's own commander is illegal.
 assert.equal(M.playable(s,sacrifice),false);
 assert.throws(()=>M.applyAction(s,sacrifice));
 const [next,r]=verify(s,{});
 assert.equal(next.winner,team);assert.deepEqual(r.line[0].stayIds,[base+'C']);
}
const initial={turn:'red',pieces:E.initial(),pending:null};
for(const state of [initial,...positions]){
 for(const maxNodes of [1,14,128,768])verify(state,{maxNodes});
}
const [s1,r1]=verify(initial,{maxDepth:2,ms:1500});
const [s2,r2]=verify(initial,{maxDepth:2,ms:1500});
assert.deepEqual(s1,s2);assert.equal(r1.score,r2.score);
console.log('PASS both simultaneous-loss refusals,',4*(positions.length+1),'interrupted searches, fixed-depth replay and input immutability');
