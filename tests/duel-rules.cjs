'use strict';
// node --test tests/duel-rules.cjs
// Fixed examples from the web-rule migration. Every visited position is
// checked against the numeric search implementation, including all legal
// alternative cargo splits, aircraft choices and possible manual endings.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/duel/engine.js'),M=require('../src/duel/match.js');
const B=require('../src/duel/bot.js'),{oracle,compare}=require('./differential.cjs');
const status=require('../src/duel/duel-status.js');
const square=p=>String.fromCharCode(97+p.x)+(p.y+1);
const piece=(s,id)=>s.pieces.find(p=>p.id===id);
function setup(spec,flip=false){
  const pieces=Object.entries(spec).map(([id,value])=>{
    const [q,parentId=null]=value.split('/');
    const team=(id[0]==='r')!==flip?'red':'blue';
    const y=parseInt(q.slice(1),10)-1;
    return {id,team,type:id[1],x:q.charCodeAt(0)-97,y:flip?11-y:y,parentId,hero:q.endsWith('*')};
  });
  if(flip)pieces.reverse();
  E.validate({format:'vmc-scene',version:1,pieces});
  return {turn:flip?'blue':'red',pieces,pending:null};
}
const checked=new WeakMap();
function choices(s,id,to){
  if(!checked.has(s)){
    const rows=oracle(s);
    compare(s,rows,B.inspect);
    checked.set(s,rows);
  }
  return checked.get(s).filter(({action:a})=>a?.actorId===id&&(!to||square(a)===to)).map(({next})=>next);
}
function play(s,id,to){
  const rows=choices(s,id,to);
  assert(rows.length,'expected '+id+' → '+to);
  return rows[0];
}
const base={rC:'g1',rI2:'k5',bH:'f11',bC:'f11/bH',bI:'c8',bM:'k8'};
test('a forced intercepted flight is a valid turn rather than a loss for immobility',()=>{
  for(const flip of [false,true]){
    const s=setup({rC:'k1',rI:'c1',rH:'d1',rH2:'c2',rJ:'g6',bC:'d12',bI:'k3',
        bI2:'i1',bR:'e5*',bG:'h8*',bG2:'i7*'},flip);
    assert.equal(status.winner(s),null);
    for(const ms of [500,2000,30000]){
      const r=B.search({state:s,...require('../src/duel/duel-time.js').input(ms)});
      assert.equal(r.line.length,1);
      assert.equal(r.line[0].loss.kind,'shot-down');
      const next=M.applyAction(s,r.line[0]);
      assert(!next.pending&&next.turn!==s.turn);
      assert(!piece(next,'rJ'));
    }
  }
});
test('ordinary HQ absorbs the first strike from each type of attacker, both sides',()=>{
  const sources={rI:'f10',rM:'e10',rE:'f10',rG:'f10',rT:'f9',rR:'g10',rA:'f8',rN:'c11',rJ:'f8',rH:'f10*'};
  for(const [id,at] of Object.entries(sources))for(const flip of [false,true]){
    const s=setup({...base,[id]:at},flip),q=square(piece(s,'bH'));
    assert(!E.inCheck(s.pieces,piece(s,'bC').team));
    assert(!E.resolveHeroes(s.pieces).promotions.some(up=>up.id===id&&up.reason==='check'));
    const hits=choices(s,id,q);
    assert(hits.length,id);
    for(const hit of hits){
      assert.deepEqual(hit.removed,['bH']);
      assert.equal(hit.winner,null);
      assert.equal(square(piece(hit,'bC')),q);
      assert(!piece(hit,'bC').parentId);
      assert.equal(square(piece(hit,id)),square(piece(s,id)));
      assert.equal(hit.action.kind,id==='rJ'?'return':'fire');
    }
  }
});
test('occupied HQ is not a one-turn victory. Its exposed commander must then respond',()=>{
  const s=setup({...base,rT:'f9'});
  const r=B.search({state:s,ms:1000,maxDepth:1,maxNodes:10000,workOnly:true});
  assert(r.score<99999);
  assert.notEqual(r.source,'Bắt Tư lệnh');
  const hit=play(s,'rT','f11');
  assert(E.inCheck(hit.pieces,'blue'));
  assert(piece(hit,'rT').hero);
  assert.deepEqual(choices(hit,'bI','c7'),[]);
  assert.equal(square(piece(play(hit,'bC','e11'),'bC')),'e11');
});
test('the seven-turn shelter line promotes the tank only after the HQ falls',()=>{
  const initial={pieces:E.initial(),turn:'red',pending:null};
  let s=initial;
  const steps=[['red-12','f6'],['blue-0','f12'],['red-12','f8'],['blue-0','f11'],
    ['red-12','f9'],['blue-15','k7'],['red-12','f11']];
  for(const [index,[id,to]] of steps.entries()){
    s=play(s,id,to);
    assert.equal(s.winner,null);
    assert.equal(piece(s,'red-12').hero,index===6);
  }
  assert.deepEqual(s.removed,['blue-5']);
  assert(!piece(s,'blue-0').parentId);
  assert.equal(square(piece(s,'blue-0')),'f11');
  assert.equal(square(piece(s,'red-12')),'f9');
});
test('the g10 missile remains ordinary after aiming at h11 under shelter',()=>{
  let s=setup({
    rC:'f2/rH',rH:'f2',rH2:'h2',rR:'g8',rT:'g6',rT2:'i7',rA:'f6',rE:'d6',rG:'d6/rE',
    bC:'h11/bH2',bH:'f11',bH2:'h11',bJ:'c10',bG:'e9',bT:'f9',
  });
  for(const [id,to] of [['rR','g10'],['bC','k11'],['rT','g8'],['bC','k12'],['rT2','g7'],['bJ','c12']]){
    s=play(s,id,to);
    assert.equal(piece(s,'rR').hero,false);
  }
  const targets=choices(s,'rR').map(row=>square(row.action)).sort();
  assert.deepEqual(targets,['e10','f10','f11','f9','g11','g12','g9','h10','h11','h9','i10'].sort());
});
test('empty or heroic HQ and an ordinary carrier have no shielding effect',()=>{
  const empty=play(setup({...base,bC:'k12',rT:'f9'}),'rT','f11');
  assert.equal(square(piece(empty,'rT')),'f11');
  assert.equal(empty.winner,null);
  for(const id of ['bH','bT']){
    const spec={...base,rT:'f9',bC:'f11/'+id};
    delete spec.bH;
    const s=setup({...spec,[id]:id==='bH'?'f11*':'f11'});
    assert(E.inCheck(s.pieces,'blue'));
    const hit=play(s,'rT','f11');
    assert.equal(hit.winner,'red');
    assert.deepEqual(hit.removed.sort(),['bC',id]);
  }
});
test('a sacrifice at an occupied HQ loses only the attacking group and the HQ',()=>{
  const s=setup({...base,rJ:'f8',rT:'f8/rJ',bG:'g11'});
  const hit=choices(s,'rJ','f11').find(o=>!o.action.stayIds?.length);
  assert.equal(hit.action.loss.kind,'suicide');
  assert.deepEqual(hit.removed.sort(),['bH','rJ','rT']);
  assert.equal(hit.winner,null);
  assert.equal(square(piece(hit,'bC')),'f11');
  assert(!piece(hit,'bC').parentId);
});
test('a commander that dismounts to capture a checker cannot end the rescue early',()=>{
  const s=setup({rC:'d3/rT',rT:'d3',rI:'k1',bC:'k12',bI:'e3',bM:'d4',bG:'k7'});
  const middle=play(s,'rC','e3');
  assert(middle.pending&&E.inCheck(middle.pieces,'red'));
  assert.equal(status.winner(middle),null);
  assert.equal(status.canFinish(middle),false);
  assert.throws(()=>M.finishTurn(middle),/Tư lệnh chưa an toàn/);
  const only=choices(middle,'rT');
  assert.deepEqual(only.map(x=>square(x.action)),['d4']);
  assert.deepEqual(B.inspect(middle).map(x=>x.action),[only[0].action]);
  assert.equal(only[0].turn,'blue');
  assert(!E.inCheck(only[0].pieces,'red'));
});
test('facing cannot be exposed by dismount, transport stop or return flight',()=>{
  const transport=setup({rC:'g1/rT',rT:'g1',bC:'h11',rI:'k5',bI:'c8',bM:'k8'});
  assert.deepEqual(choices(transport,'rC','i1'),[]);
  const split=choices(transport,'rT','h1');
  assert(split.length&&split.every(s=>square(piece(s,'rC'))==='g1'));
  assert(choices(transport,'rT','i1').some(s=>square(piece(s,'rC'))==='i1'));
  const screen={rC:'f1',bC:'f11',rJ:'f5',rI:'k5',bI:'g5',bM:'k8'};
  assert.deepEqual(choices(setup(screen),'rJ','g5'),[]);
  const covered=choices(setup({...screen,rT:'f5/rJ'}),'rJ','g5');
  assert.deepEqual(covered.filter(s=>s.action.kind==='return').map(s=>s.action.stayIds),[['rT']]);
});
const aa={rC:'g1',bC:'k12',rI:'i5',bM:'k8'};
test('carried units still cover the river mouth; idle heroic aircraft survive',()=>{
  for(const [jet,source,bank] of [['c6','bG','d6'],['c7','bR','e7']]){
    const s=setup({...aa,rJ:jet,rT:jet+'/rJ',bE:bank,[source]:bank+'/bE'});
    assert.deepEqual(play(s,'rI','i4').removedGroundAA.sort(),['rJ','rT']);
  }
  const hero=setup({...aa,rJ:'c7*',bR:'e7'});
  assert.deepEqual(play(hero,'rI','i4').removedGroundAA,[]);
});
test('burning plane reassigns passengers to its ship; an exposed commander cannot be lost',()=>{
  const s=setup({...aa,rN:'c7',rJ:'c7/rN',rT:'c7/rJ',bG:'d7'});
  const out=play(s,'rI','i4');
  assert.deepEqual(out.removedGroundAA,['rJ']);
  assert.equal(piece(out,'rT').parentId,'rN');
  const exposed=setup({...aa,rJ:'c7',rC:'c7/rJ',rT:'d7',bR:'e7'});
  assert.deepEqual(choices(exposed,'rI','i4'),[]);
  assert(choices(exposed,'rJ','c8').some(o=>square(piece(o,'rC'))==='c8'));
});
test('returning aircraft spend their one action before the ship can continue or stop',()=>{
  const s=setup({...aa,rN:'c4',rJ:'c4/rN',bI:'d4'});
  const middle=choices(s,'rJ','d4').find(o=>o.action.kind==='return');
  assert.deepEqual(M.remainingActors(middle).map(p=>p.id),['rN']);
  assert.deepEqual(choices(middle,'rJ'),[]);
  assert.equal(status.canFinish(middle),true);
  assert.equal(M.finishTurn(middle).turn,'blue');
});
test('an immobilized side loses with both commanders on the board, with or without check',()=>{
  for(const flip of [false,true])for(const check of [false,true]){
    const trap=setup({rC:'k1',bC:'d12',bI:'k3',bI2:'i1',...(check?{bA:'i3*'}:{})},flip);
    assert.equal(E.inCheck(trap.pieces,trap.turn),check);
    assert.deepEqual(choices(trap,'rC'),[]);
    assert.equal(M.winner(trap.pieces),null);
    assert.equal(status.winner(trap),flip?'red':'blue');
  }
});
test('a ship screens another ship, but does not block a shot on land or travel along the coast',()=>{
  for(const screen of ['rN2','bN2']){
    const line={...aa,rN:'c3',[screen]:'c4'};
    assert.deepEqual(choices(setup({...line,bN:'c5'}),'rN','c5'),[]);
    const hit=play(setup({...line,bI:'c5'}),'rN','c5');
    assert.equal(hit.action.kind,'fire');
    assert.equal(hit.action.weapon,'A');
    assert.equal(square(piece(hit,'rN')),'c3');
    assert.deepEqual(hit.removed,['bI']);
  }
  assert.deepEqual(choices(setup({...aa,rT:'d5',bN:'d6'}),'rT','d7'),[]);
  const coast=play(setup({...aa,rT:'c5',bN:'c6'}),'rT','c7');
  assert.equal(square(piece(coast,'rT')),'c7');
});
test('last defender promotions count every member and treat HQs separately',()=>{
  for(const [army,expected] of [
    [{rH:'f2',rH2:'h2',rI:'d5'},['rI']],
    [{rH:'f2*',rI:'d5'},['rH','rI']],
    [{rH:'f2'},['rH']],
    [{rH:'f2',rH2:'h2'},[]],
    [{rH:'f2',rT:'d5',rI:'d5/rT'},[]],
  ]){
    const s=setup({rC:'g1',bC:'k12',bI:'j8',bM:'e11',...army});
    s.turn='blue';
    const after=play(s,'bI','j7');
    assert.deepEqual(after.pieces.filter(p=>p.team==='red'&&p.hero).map(p=>p.id).sort(),expected);
  }
});
