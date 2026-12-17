/* Vietnamese Military Chess rules 1.6 — multi-piece formations.
 * A formation is locked from the START of a turn; each original member may
 * act once, from the original square, and transported members spend their
 * action too. Newly boarded pieces cannot join the acting formation.
 */
(function(scope){
'use strict';
const E=scope.CommanderEngine||(typeof require==='function'?require('./engine.js'):null);
if(!E)throw new Error('CommanderEngine is required');
const enemy=team=>team==='red'?'blue':'red';
function stable(obj){
 if(Array.isArray(obj))return '['+obj.map(stable).join(',')+']';
 if(obj&&typeof obj==='object')return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+stable(obj[k])).join(',')+'}';
 return JSON.stringify(obj);
}
function winner(pieces){
 const red=pieces.some(p=>p.type==='C'&&p.team==='red');
 const blue=pieces.some(p=>p.type==='C'&&p.team==='blue');
 return red&&blue?null:red?'red':blue?'blue':'draw';
}
function verify(pieces,proposed,turn=null){
 if(!proposed||typeof proposed.actorId!=='string'||!E.inside(proposed.x,proposed.y))throw new Error('Thiếu nguồn hoặc đích nước đi.');
 const actor=pieces.find(p=>p.id===proposed.actorId);
 if(!actor)throw new Error('Không tồn tại quân nguồn.');
 if(turn&&actor.team!==turn)throw new Error('Nước đi không đúng lượt.');
 if(!Array.isArray(proposed.stayIds||[])||(proposed.stayIds||[]).some(id=>typeof id!=='string'))throw new Error('Danh sách quân ở lại không hợp lệ.');
 const expectedOptions={stayIds:proposed.stayIds||[]};
 for(const returnPlane of [true,false]){
  const canonical=E.action(pieces,actor,proposed.x,proposed.y,{...expectedOptions,returnPlane});
  if(canonical&&stable(canonical)===stable(proposed))return canonical;
 }
 throw new Error('Nước đi không hợp lệ hoặc dữ liệu không khớp luật.');
}
// Formation membership is the connected parentId tree, not every piece that
// happens to share a board coordinate. detatchedFrom is NOT a live formation.
function originalFormation(pieces,actor){
 if(!actor)return null;
 const byId=new Map(pieces.map(p=>[p.id,p]));
 let root=actor;const visited=new Set();
 while(root.parentId){
  if(visited.has(root.id))return null;
  visited.add(root.id);
  const parent=byId.get(root.parentId);
  if(!parent||parent.team!==root.team||parent.x!==root.x||parent.y!==root.y)return null;
  root=parent;
 }
 const members=E.descendants(pieces,root.id).filter(p=>p.team===root.team&&p.x===root.x&&p.y===root.y);
 if(members.length<2)return null;
 return {rootId:root.id,memberIds:members.map(p=>p.id),x:root.x,y:root.y};
}
function atOrigin(p,group){return !!p&&p.x===group.x&&p.y===group.y;}
function remainingActors(state){
 if(!state?.pending)return [];
 const {formation,usedIds}=state.pending;
 if(!formation||!Array.isArray(formation.memberIds)||!Array.isArray(usedIds))return [];
 return state.pieces.filter(p=>p.team===state.turn&&formation.memberIds.includes(p.id)&&!usedIds.includes(p.id)&&atOrigin(p,formation));
}
function allowedActor(state,actor){
 if(!actor||actor.team!==state.turn)return false;
 if(!state.pending)return true;
 return remainingActors(state).some(p=>p.id===actor.id);
}
// Article 9.5. Mark all non-hero jets under fire at the start of this turn,
// including jets at the river mouth and on a ship. A jet carried into a
// danger zone during its own turn gets until the next turn to escape.
function endangeredGroundPlanes(pieces,team){
 return pieces.filter(p=>p.team===team&&p.type==='J'&&!E.isHero(p)&&E.aaAt(pieces,p,p.x,p.y).length>0);
}
function resolveGroundAA(pieces,team,eligibleIds=null){
 const dead=new Set(),ships=new Map();
 for(const p of pieces){
  if(p.type!=='J'||p.team!==team||(eligibleIds===null?E.isHero(p):!eligibleIds.includes(p.id))||
     !E.aaAt(pieces,p,p.x,p.y).length)continue;
  const ship=p.parentId&&pieces.find(q=>q.id===p.parentId&&q.type==='N'&&q.team===team);
  if(ship){
   dead.add(p.id);
   ships.set(p.id,ship.id);
  }else for(const q of E.descendants(pieces,p.id))dead.add(q.id);
 }
 if(!dead.size)return {pieces,removed:[]};
 const survivors=E.clone(pieces.filter(p=>!dead.has(p.id)));
 for(const p of survivors){
  if(p.detachedFrom&&dead.has(p.detachedFrom))delete p.detachedFrom;
  if(ships.has(p.parentId))p.parentId=ships.get(p.parentId);
 }
 return {pieces:survivors,removed:[...dead]};
}
function noSoloSeaPlane(pieces){
 // Only columns a and b require a ship. Jets can also land at c6 and c7.
 return !pieces.some(p=>p.type==='J'&&p.x<2&&!pieces.some(ship=>
   ship.type==='N'&&ship.team===p.team&&ship.x===p.x&&ship.y===p.y));
}
function movedFormationIds(before,action,formation){
 // Acting, flying and being carried all consume the corresponding unit's
 // participation. Even a round trip (Jet attacks and returns) counts as moved.
 const actor=before.find(p=>p.id===action.actorId);
 if(!actor)return [];
 const plan=action.kind==='fire'?{movingIds:[actor.id]}:E.prepareDeparture(before,actor,action.stayIds||[]);
 if(plan.error)throw new Error(plan.error);
 return plan.movingIds.filter(id=>formation.memberIds.includes(id));
}
// Resolve the end of the turn in one place, both for a manual stop and
// a last automatic step. Never promote a jet before testing for its loss.
function closeTurn(pieces,team,exposure){
 const resolved=resolveGroundAA(pieces,team,exposure);
 if(!resolved.pieces.some(p=>p.team===team&&p.type==='C')||
    E.commandersFacing(resolved.pieces)||E.inCheck(resolved.pieces,team))return null;
 const promoted=E.resolveHeroes(resolved.pieces,team);
 // Capturing the penultimate defender may add a newly promoted attacker.
 if(promoted.promotions.some(up=>promoted.pieces.some(p=>p.id===up.id&&p.team!==team))&&
    E.inCheck(promoted.pieces,team))return null;
 return {pieces:promoted.pieces,turn:enemy(team),pending:null,removedGroundAA:resolved.removed,
  promotions:promoted.promotions,winner:winner(promoted.pieces)};
}
function finishTurn(state){
 if(!state?.pending)throw new Error('Không có tổ hợp nào đang chờ kết thúc lượt.');
 if(winner(state.pieces))throw new Error('Trận đã kết thúc.');
 const exposure=state.pending.evacuationIds||endangeredGroundPlanes(state.pieces,state.turn).map(p=>p.id);
 const closed=closeTurn(state.pieces,state.turn,exposure);
 if(!closed)throw new Error('Chưa thể kết thúc lượt khi Tư lệnh chưa an toàn.');
 return {...state,...closed};
}
function hasContinuations(candidate){
 for(const actor of remainingActors(candidate)){
  const cargo=E.departureCargo(candidate.pieces,actor);
  if(cargo.length>4)continue;
  for(let mask=0;mask<2**cargo.length;mask++){
   const stayIds=cargo.filter((_,i)=>mask&(1<<i)).map(p=>p.id);
   for(const returnPlane of actor.type==='J'?[true,false]:[false]){
    const actions=E.legal(candidate.pieces,actor,{stayIds,returnPlane});
    if(actions.some(a=>playable(candidate,a)))return true;
   }
  }
 }
 return false;
}
// Article 12.1. The sole temporary exception is a Commander leaving its
// carrier to capture a checker. A continuation of this rescue may not stop
// until all checks are gone. A normally safe step never opens this exception.
function rescuing(state,actor,action,commander){
 if(actor.type==='C'&&actor.parentId&&action.targetId){
  return state.pieces.some(q=>q.team!==actor.team&&q.x===action.x&&q.y===action.y&&
   E.checkingCapture(state.pieces,q,actor));
 }
 return state.pending?.usedIds.includes(commander.id)&&E.inCheck(state.pieces,state.turn);
}
// Probes only need to prove that at least one safe ending exists. Recursion
// consumes at least one member of the original formation at every step.
function transition(state,action,probe=false,endTurn=false){
 const {pieces,turn,pending}=state;
 const actor=pieces.find(p=>p.id===action?.actorId);
 if(!allowedActor(state,actor))return null;
 if(actor.type==='C'&&E.commanderWalkCrossesFacing(pieces,actor,action.x,action.y))return null;
 const formation=pending?.formation||originalFormation(pieces,actor);
 const used=new Set(pending?.usedIds||[]);
 if(formation){
  if(formation.memberIds.length>5)return null;
  // Check the moving group, not just its final square. A returning jet
  // cannot take a passenger that has already acted in this formation.
  const moved=movedFormationIds(pieces,action,formation);
  if(!moved.includes(actor.id)||moved.some(id=>used.has(id)))return null;
  for(const id of moved)used.add(id);
 }
 const after=E.execute(pieces,action);
 const next=after.pieces;
 const commander=next.find(p=>p.type==='C'&&p.team===turn);
 if(!commander||!noSoloSeaPlane(next)||E.commandersFacing(next))return null;
 const captured=winner(next);
 if(captured)return {pieces:next,turn:enemy(turn),pending:null,winner:captured,
  promotions:[],removed:after.removed,removedGroundAA:[],action};
 const exposure=pending?.evacuationIds||endangeredGroundPlanes(pieces,turn).map(p=>p.id);
 const canContinue=!endTurn&&formation&&used.size<formation.memberIds.length&&action.loss?.kind!=='shot-down';
 const checked=E.inCheck(next,turn);
 if(checked&&(!canContinue||!rescuing(state,actor,action,commander)))return null;
 const candidate=canContinue?{pieces:next,turn,pending:{formation,usedIds:[...used],
   evacuationIds:exposure.filter(id=>!after.removed.includes(id))}}:null;
 if(!probe&&candidate&&hasContinuations(candidate))return {
  ...candidate,winner:null,promotions:[],removed:after.removed,removedGroundAA:[],action};
 const closed=!checked&&closeTurn(next,turn,exposure);
 if(closed)return {...closed,removed:after.removed,action};
 // Stopping would leave a check (possibly due to a burning jet).
 // Accept an intermediate action only if the same stack can still save it.
 return probe&&candidate&&hasContinuations(candidate);
}
function playable(state,action){
 if(!state||!Array.isArray(state.pieces)||!['red','blue'].includes(state.turn)||winner(state.pieces))return false;
 try{return !!transition(state,action,true);}catch{return false;}
}
function legalActions(state,actor,options={}){
 if(!allowedActor(state,actor)||winner(state.pieces))return [];
 return E.legal(state.pieces,actor,options).filter(a=>playable(state,a));
}
function applyAction(state,proposed,options={}){
 if(!state||!Array.isArray(state.pieces)||!['red','blue'].includes(state.turn))throw new Error('Trạng thái trận không hợp lệ.');
 if(winner(state.pieces))throw new Error('Trận đã kết thúc.');
 const action=verify(state.pieces,proposed,state.turn);
 const outcome=transition(state,action,false,options.endTurn);
 if(!outcome)throw new Error('Nước đi không hợp lệ với tổ hợp hiện tại hoặc khiến Tư lệnh không an toàn.');
 return outcome;
}
// Simple one-action API, useful as the v0.1 AI baseline.
function applyTurn(state,proposed){
 if(state?.pending)throw new Error('Phải kết thúc tổ hợp đang thực hiện trước khi dùng nước đơn.');
 return applyAction(state,proposed,{endTurn:true});
}
// Defensive local-draft restore: only allow a strictly shaped pending record.
// It cannot prove historical legality, so authoritative online servers must
// still replay the actions rather than accept a client's pending snapshot.
function validPending(pieces,turn,pending){
 if(!pending||!['red','blue'].includes(turn))return false;
 const {formation,usedIds}=pending;
 if(!formation||!Number.isInteger(formation.x)||!Number.isInteger(formation.y)||!E.inside(formation.x,formation.y)||
    typeof formation.rootId!=='string'||!Array.isArray(formation.memberIds)||formation.memberIds.length<2||
    formation.memberIds.length>5||new Set(formation.memberIds).size!==formation.memberIds.length||
    !formation.memberIds.includes(formation.rootId)||!Array.isArray(usedIds)||usedIds.length<1||
    new Set(usedIds).size!==usedIds.length||usedIds.some(id=>!formation.memberIds.includes(id))||
    (pending.evacuationIds!==undefined&&(!Array.isArray(pending.evacuationIds)||
     pending.evacuationIds.some(id=>typeof id!=='string'||!pieces.some(p=>p.id===id&&p.team===turn&&p.type==='J')))))return false;
 return formation.memberIds.every(id=>typeof id==='string')&&
  remainingActors({pieces,turn,pending}).length>0;
}
const api={verify,originalFormation,remainingActors,allowedActor,playable,legalActions,finishTurn,applyAction,applyTurn,winner,noSoloSeaPlane,validPending,endangeredGroundPlanes,resolveGroundAA};
scope.CommanderMatch=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
