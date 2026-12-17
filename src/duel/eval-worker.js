// Independent position analysis adapted from SHARP Play 0.25.2.
'use strict';
importScripts('engine.js','match.js');
(() => {
const E=self.CommanderEngine, M=self.CommanderMatch;
function assert(ok){if(!ok)throw Error('Dữ liệu tìm kiếm không hợp lệ.');}
assert.equal=(actual,expected)=>assert(actual===expected);
function key(a) {
  return a === null ? 'finish' : [a.actorId,a.x,a.y,a.kind,a.targetId||'',a.carrierId||'',
    a.passengerId||'',a.weapon||'-',a.loss?.kind||'',a.loss?.x||0,a.loss?.y||0,[...(a.stayIds||[])].sort()];
}

// A rescue in a formation can still be in check between two actions.
// Let Match Core decide whether stopping now would leave the commander safe.
const endings=new WeakMap();
function ending(s){
  if(!endings.has(s)){
    let closed=null;
    try{closed=M.finishTurn(s);}catch{ /* The formation must keep playing. */ }
    endings.set(s,closed);
  }
  return endings.get(s);
}
const apply = (s,a) => a===null ? ending(s) : M.applyAction(s,a);

const value={C:16000,J:850,N:800,A:400,R:450,T:150,G:150,M:150,E:100,I:100,H:10};
const keep=tactical;

const vectors=new Map();
function squares(p){
 const k=p.type+(p.hero?'!':'.')+(p.y*11+p.x);
 if(vectors.has(k))return vectors.get(k);
 const r=E.range(p,'R',false),out=[];
 for(let y=0;y<12;y++)for(let x=0;x<11;x++)if(E.vector(p,x,y,r))out.push(y*11+x);
 vectors.set(k,out);return out;
}
function plans(s,p){
 const cargo=E.departureCargo(s.pieces,p);
 if(cargo.length>4)throw Error('Cargo over oracle bound');
 const arr=[];
 for(let j=0;j<(1<<cargo.length);j++)arr.push(cargo.filter((q,i)=>j&(1<<i)).map(q=>q.id));
 return arr;
}
// Enumerate enemy cells first. The actual target can be an occupied HQ
// that absorbs a hit while leaving its commander on the board.
function* generate(s,tactical,stat){
 const us=s.pending?M.remainingActors(s):s.pieces.filter(p=>p.team===s.turn);
 const enemies=new Map();
 for(const p of s.pieces){
  const k=p.y*11+p.x;
  if(p.team!==s.turn)enemies.set(k,(enemies.get(k)||0)+value[p.type]);
 }
 const caps=[],cache=new Map();
 for(const p of us){
  for(const to of squares(p))if(enemies.has(to))caps.push([p,to,enemies.get(to)*100-value[p.type]]);
 }
 caps.sort((a,b)=>b[2]-a[2]);
 function* cell(p,to){
  if(!cache.has(p))cache.set(p,plans(s,p));
  let seen;
  for(const stayIds of cache.get(p))for(const returnPlane of (p.type==='J'?[true,false]:[true])){
   stat.probes++;
   const a=E.action(s.pieces,p,to%11,Math.floor(to/11),{stayIds,returnPlane});
   if(!a)continue;
   if(p.type==='J'||cache.get(p).length>1){
    const code=JSON.stringify(key(a));
    if(!seen)seen=new Set();
    if(seen.has(code))continue;seen.add(code);
   }
   if(tactical&&!keep(s,key(a)))continue;
   if(M.playable(s,a))yield a;
  }
 }
 for(const [p,to] of caps)yield* cell(p,to);
 if(s.pending&&ending(s))yield null;
 // A single unlinked piece that cannot promote by giving check has
 // no other tactical target. Full turns always run this loop unfiltered.
 const king=tactical?s.pieces.find(q=>q.team!==s.turn&&q.type==='C'):null;
 for(const p of us){
  const single=tactical&&!s.pending&&!p.parentId&&!s.pieces.some(q=>q.parentId===p.id);
  const r=single?E.range(p,'R',true):null;
  for(const to of squares(p)){
   if(enemies.has(to))continue;
   if(single&&(p.type==='C'||!king||!E.vector({x:to%11,y:Math.floor(to/11)},king.x,king.y,r)))continue;
   yield* cell(p,to);
  }
 }
}

function direct(s,team,pay){
  const goal=s.pieces.find(p=>p.type==='C'&&p.team===team);
  assert(goal&&!s.pending);
  let n=0;
  for(const p of s.pieces){
    if(p.team===team) continue;
    pay('evalScan');
    // Use the same check test as promotions and mandatory evasions.
    if(E.checkingCapture(s.pieces,p,goal)&&++n===2)break;
  }
  return n;
}
function score(s,team,pay,breakdown=null){
  assert(!s.pending);
  const win=M.winner(s.pieces);
  if(win){
    const v=win==='draw'?0:win===team?1000000:-1000000;
    return {A:v,C:v,terminal:win};
  }
  let A=0;
  for(const p of s.pieces){
    const v=value[p.type];assert(Number.isInteger(v));
    const worth=v+(p.hero?Math.floor(v/5):0);
    if(breakdown)breakdown[p.team].material+=worth;
    A+=(p.team===team?1:-1)*worth;
  }
  let C=A;
  for(const side of ['red','blue']){
    const n=direct(s,side,pay);
    const danger=!n?0:side!==s.turn?1800:n>1?40:30;
    if(breakdown)breakdown[side].danger=danger;
    C+=(side===team?-1:1)*danger;
  }
  return {A,C,terminal:null};
}

function tactical(s,k) {
  if(k==='finish'||k[4])return true;
  const p=s.pieces.find(p=>p.id===k[0]),king=s.pieces.find(t=>p.team!==t.team&&t.type==='C');
  if(p.type!=='C'&&E.vector({...p,x:k[1],y:k[2]},king.x,king.y,E.range(p,'R',true)))return true;
  const form=s.pending?.formation||M.originalFormation(s.pieces,p);
  if(!form)return false;
  const moving=E.prepareDeparture(s.pieces,p,k[11]).movingIds;
  const available=s.pending?M.remainingActors(s):s.pieces.filter(v=>form.memberIds.includes(v.id));
  return available.some(v=>!moving.includes(v.id)&&s.pieces.some(t=>t.team!==p.team&&
      E.vector(v,t.x,t.y,E.range({...v,hero:true},'R',true))));
}
const axes=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
function witness(s,p,pay){
  pay('standRays');
  const range=E.range(p,'R',false);
  for(let d=1;d<=Math.max(range.straight,range.diagonal);d++){
    for(let i=0;i<axes.length;i++){
      if(d>(i<4?range.straight:range.diagonal))continue;
      const [dx,dy]=axes[i],x=p.x+dx*d,y=p.y+dy*d;
      if(x<0||x>=11||y<0||y>=12)continue;
      pay('standCells');
      if(s.pieces.some(q=>q.x===x&&q.y===y))continue;
      const a=E.action(s.pieces,p,x,y,{stayIds:[],returnPlane:true});
      if(a?.kind==='move'&&!a.loss&&M.playable(s,a))return a;
    }
  }
  return null;
}
function mayStand(s,pay,diagnostic){
  if(s.pending){if(diagnostic)diagnostic.reason='pending';return false;}
  if(M.endangeredGroundPlanes(s.pieces,s.turn).length){
    if(diagnostic)diagnostic.reason='evacuation';return false;
  }
  const cmd=s.pieces.find(p=>p.team===s.turn&&p.type==='C');
  assert(cmd);
  const linked=p=>!!p.parentId||s.pieces.some(x=>x.parentId===p.id);
  for(const p of s.pieces)if(p.team!==s.turn){
    pay('standScan');
    const attacker=linked(p)?{...p,hero:true}:p;
    if(E.vector(attacker,cmd.x,cmd.y,E.range(attacker,'R',true))){
      if(diagnostic)diagnostic.reason='range';return false;
    }
  }
  for(const p of s.pieces)if(p.team===s.turn&&!linked(p)){
    const a=witness(s,p,pay);
    if(a){
      if(diagnostic){diagnostic.reason='witness';diagnostic.action=a;}
      return true;
    }
  }
  if(diagnostic)diagnostic.reason='none';
  return false;
}

// Bar scores are in Red's coordinates, regardless of board rotation or who is playing.
// Boundaries are full turns, not actions. When interrupted we only use the last
// completed pass. A depth of zero never carries an estimate.
const MATE=1000000,INF=MATE+1;
function evaluateBar({state,ms=500,nodes=20000,staticOnly=false}){
  assert(state&&!state.pending&&['red','blue'].includes(state.turn));
  assert(Array.isArray(state.pieces)&&state.pieces.length<=38);
  assert(Number.isInteger(ms)&&ms>0&&ms<=5000&&Number.isInteger(nodes)&&nodes>0&&nodes<=250000);
  E.validate({format:'vmc-scene',version:1,pieces:E.clone(state.pieces)});
  const start=performance.now(),deadline=start+ms,stop={};
  let count=0,work=0,reason='complete',last=null;
  const timed=()=>{ if(performance.now()>=deadline){reason='time'; throw stop;} };
  const pay=()=>{if((++work&63)===0)timed();};
  const probes={get probes(){return 0;},set probes(n){pay();}};
  const sides={red:{material:0,danger:0},blue:{material:0,danger:0}};
  // Tổng lực: having no possible turn loses even without check. A legal
  // first action proves there is a complete turn via Match Core's probe.
  function hasTurn(s){
    return !generate(s,false,{probes:0}).next().done;
  }
  const base=score(state,'red',()=>{},sides);
  if(!base.terminal&&!hasTurn(state)){
    base.terminal=state.turn==='red'?'blue':'red';
    base.C=state.turn==='red'?-MATE:MATE;
  }
  if(staticOnly){
    self.postMessage({ok:true,done:true,depth:0,total:base.C,...sides});
    return;
  }
  function send(done){
    self.postMessage({ok:true,done,reason:done?reason:'progress',nodes:count,elapsedMs:performance.now()-start,
      material:base.A,staticScore:base.C,depth:last?.depth??0,qDepth:last?.qDepth??0,
      score:last?.score??null,line:last?.line??[]});
  }
  if(base.terminal){last={score:base.C,line:[],depth:0,qDepth:0};reason='terminal';send(true);return;}
  const root={s:state};
  const staticValue=t=>t.value??=score(t.s,'red',pay).C;
  function* moves(t,selective){
    const field=selective?'tactics':'full';
    if(t[field]){yield* t[field];return;}
    const list=[];
    for(const move of generate(t.s,selective,probes)){
      const edge={move,k:key(move)};
      list.push(edge);
      yield edge;
    }
    t[field]=list;
  }
  function* ordered(t,selective,hint){
    // Reuse only a fully generated list, keeping incomplete prefixes out of the cache.
    const known=t[selective?'tactics':'full'];
    const f=known&&hint&&known.find(b=>JSON.stringify(b.k)===JSON.stringify(hint));
    if(f)yield f;
    for(const b of moves(t,selective))if(b!==f)yield b;
  }
  function visit(t,d,left,alpha,beta,hint){
    const s=t.s,max=s.turn==='red',quiet=d===0;
    if(M.winner(s.pieces))return {score:staticValue(t),line:[]};
    if(quiet&&left===0){
      assert(!s.pending);
      const mobile=t.mobile??=hasTurn(s);
      return {score:mobile?staticValue(t):max?-MATE:MATE,line:[]};
    }
    const hold=quiet&&!s.pending&&(t.stand??=mayStand(s,pay));
    let best={score:hold?staticValue(t):max?-INF:INF,line:[]};
    if(hold){
      if(max)alpha=Math.max(alpha,best.score);else beta=Math.min(beta,best.score);
      if(alpha>=beta)return best;
    }
    let any=false;
    // Once a formation is open, consider every legal continuation, including finish.
    for(const b of ordered(t,hold,hint[0])){
      any=true;
      if(count>=nodes){reason='nodes';throw stop;}
      if((count++&15)===0)timed();
      const child=b.child??={s:apply(s,b.move)};
      const follow=hint.length&&JSON.stringify(hint[0])===JSON.stringify(b.k)?hint.slice(1):[];
      const closed=!child.s.pending;
      const next=visit(child,closed&&d>0?d-1:d,left-Number(closed&&quiet),alpha,beta,follow);
      if(max?next.score>best.score:next.score<best.score)
        best={score:next.score,line:[b.k,...next.line]};
      if(max)alpha=Math.max(alpha,best.score);else beta=Math.min(beta,best.score);
      if(alpha>=beta||best.score===(max?MATE:-MATE))break;
    }
    if(!any&&!hold){
      if(t===root){reason='empty';throw stop;}
      assert(!s.pending);
      return {score:max?-MATE:MATE,line:[]};
    }
    return best;
  }
  try{
    for(const [depth,qDepth] of [[1,0],[1,1],[1,3],[2,3]]){
      timed();
      const result=visit(root,depth,qDepth,-INF,INF,last?.line||[]);
      timed();
      assert(result.line.length&&Math.abs(result.score)<=MATE);
      last={...result,depth,qDepth};
      if(Math.abs(result.score)===MATE){reason='terminal-line';break;}
      if(depth===1&&(qDepth===0||qDepth===3))send(false);
    }
  }catch(e){if(e!==stop)throw e;}
  send(true);
}
self.onmessage=({data})=>{
  try{evaluateBar(data);}
  catch(e){self.postMessage({ok:false,done:true,error:e?.message||'Không tính được điểm thế cờ.'});}
};

})();
