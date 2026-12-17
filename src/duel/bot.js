/* Kỳ Vương. The public interface uses Match Core actions. Internally a stack
 * of small numeric boards replaces JSON snapshots in the tree. A ply is one
 * completed turn, even when several members act. All scores are side-to-move. */
(function(scope){
'use strict';
const E=typeof require==='function'?require('./engine.js'):scope.CommanderEngine;
const M=typeof require==='function'?require('./match.js'):scope.CommanderMatch;
const W=11,S=132, DEAD=255, MAX=40, MATE=100000, INF=110000, TEMPO=5;
const TYPES=' IEGMTARJNCH', I=1,F=2,G=3,U=4,T=5,A=6,R=7,J=8,N=9,C=10,H=11;
const value=[0,100,105,175,153,213,493,485,865,810,20000,14];
const bonus=[0,136,132,161,100,186,175,157,490,228,0,210];
const teams=['red','blue'], X=q=>q%W, Y=q=>(q/W)|0, cell=p=>p.y*W+p.x;
const offshore=q=>X(q)<2;
const waterway=new Uint8Array(S*S), river=new Uint8Array(S*S);
const dist=new Uint8Array(S*S),step=new Int16Array(S*S),orth=new Uint8Array(S*S);
const moveList=[],hits=[],pst=[];
// A board spans five 32-bit words. Index the same move ranges in both
// directions so quiescence can skip irrelevant destinations before legality.
const words=(S+31)>>>5;
const strikeMask=new Int32Array((H+17)*S*words),checkMask=new Int32Array((H+17)*S*words);
const threatMask=new Int32Array(S*S), proximity=new Uint8Array(S*S);
const baseScore=new Int16Array(64*S),cover=new Uint8Array(S*S*3),rays=new Array(S*S);
const bits=Array.from({length:MAX},(_,k)=>2**k);
const includes=(mask,k)=>!!((mask/bits[k])&1);
const cheapFit=(p,c)=>p===C&&c===H||(p===C||p===I||p===U)&&(c===T||c===N||c===J)||
  p===T&&(c===N||c===J)||p===J&&c===N||(p===R||p===A||p===G)&&c===F;
const bank=q=>X(q)>=2&&(Y(q)===5||Y(q)===6);
let ready=false;
function prepare(){
 if(ready)return;
 for(let q=0;q<S;q++){
  const src={x:X(q),y:Y(q)};
  for(let t=0;t<S;t++){
   if(t===q)continue;
   const dx=X(t)-X(q),dy=Y(t)-Y(q),k=q*S+t;
   dist[k]=Math.max(Math.abs(dx),Math.abs(dy));
   if(dx&&dy&&Math.abs(dx)!==Math.abs(dy))continue;
   step[k]=(t-q)/dist[k];orth[k]=+(!dx||!dy);
   waterway[k]=+E.waterPath(src,X(t),Y(t));river[k]=+E.crossesRiver(src,X(t),Y(t));
  }
 }
 for(let h=0;h<=1;h++)for(let p=1;p<=H;p++){
  const code=p+16*h,unit={type:TYPES[p],hero:!!h};
  const r=E.range(unit),cap=E.range(unit,'R',true);
  moveList[code]=[];hits[code]=new Uint8Array(S*S);pst[code]=new Int16Array(S*2);
  for(let q=0;q<S;q++){
   const list=[];
   for(let t=0;t<S;t++){
    const k=q*S+t;
    if(!step[k]||dist[k]>(orth[k]?r.straight:r.diagonal))continue;
    list.push(t);
    strikeMask[(code*S+q)*words+(t>>>5)]|=1<<t;
    if(dist[k]<=(orth[k]?cap.straight:cap.diagonal)){
     hits[code][k]=1;
     checkMask[(code*S+t)*words+(q>>>5)]|=1<<q;
    }
   }
   moveList[code].push(list);
   const x=X(q),y=Y(q),center=5-Math.abs(5-x),inland=4-Math.abs(6-x);
   for(let side=0;side<2;side++){
    const rank=side?11-y:y,mid=5-Math.min(Math.abs(y-5),Math.abs(y-6));
    // Modest piece-specific activity scores. A capture outweighs a positional gain.
    let a=0;
    if(p===C)a=-Math.max(0,rank-1)*6-3*Math.max(0,2-center);
    else if(p===N)a=(x===1?8:x===2?6:0)+5*mid+(x>=3&&mid===5?15:0);
    else if(p===J)a=3*mid+2*center;
    else if(p===A)a=4*mid+3*center;
    else if(p===R||p===G)a=2*inland+3*Math.min(rank,4)-3*Math.max(0,rank-6);
    else if(p===T||p===U||h)a=3*mid+2*center+Math.min(6,rank)*2;
    else if(p!==H)a=mid+Math.min(rank,7)+inland;
    pst[code][side*S+q]=a;
   }
  }
 }
 // Combine material, square and orientation once. The two dynamic
 // components (distance to the enemy commander and cover) remain separate.
 for(let k=0;k<S*S;k++){
  proximity[k]=Math.max(0,6-dist[k]);
  for(let a=1;a<=H;a++)for(let code=a;code<=a+16;code+=16){
   if(hits[code][k])threatMask[k]|=1<<code;
  }
  const q=(k/S)|0,t=k%S,d2=(X(q)-X(t))**2+(Y(q)-Y(t))**2;
  for(let r=1;r<=3;r++)cover[q*S*3+(r-1)*S+t]=+(d2<=r*r);
 }
 for(let code=1;code<pst.length;code++)if(pst[code]){
  const a=code&15,v=value[a]+(code>15?bonus[a]:0);
  for(let t=0;t<2*S;t++)baseScore[code*2*S+t]=(t>=S?-1:1)*(v+pst[code][t]);
 }
 ready=true;
}
function frame(){
 const pieces=new Uint8Array(3*MAX);
 return {pieces,pos:pieces.subarray(0,MAX).fill(DEAD),par:pieces.subarray(MAX,2*MAX),hero:pieces.subarray(2*MAX),
  at:new Int32Array(S),aa:new Uint16Array(2*MAX),na:0,nb:0,indexed:false,count:0,
  tags:new Int32Array(MAX),targetLo:0,targetHi:0,live:0,base:0,side:0,avail:0,used:0,exposed:0,threat:0,evac:0,key:0,lock:0,score:0,
  ms:[],len:0,pv:new Int32Array(85),pvLen:0,played:0,winner:-1,last:0};
}
function indexBoard(s,n){
 s.at.fill(0);
 for(let p=n;p;p--){const q=s.pos[p];if(q!==DEAD)s.at[q]=(s.at[q]<<6)|p;}
}
function unblocked(s,from,to,naval,type,ignore=-1){
 const d=step[from*S+to];
 if(!d)return false;
 for(let q=from+d;q!==to;q+=d){
  let pile=s.at[q];if(!pile)continue;
  if(!naval&&q===ignore)continue;
  let ship=false;
  for(;pile;pile>>>=6)if(type[pile&63]===N){ship=true;break;}
  // Ships occupy the sea side of file c. At the river mouth they
  // screen crossings but do not obstruct a line along the bank.
  if(naval?ship:!ship||Y(from)!==Y(to)&&(X(q)===3||X(q)===4)&&(Y(q)===5||Y(q)===6))return false;
 }
 return true;
}
function create(state){
 prepare();
 const units=[null,...state.pieces],n=units.length-1;
 if(n<2||n>38)throw Error('Cần từ 2 đến 38 quân.');
 const type=new Uint8Array(MAX),side=new Uint8Array(MAX),ids=new Map(),kings=[0,0];
 for(let i=1;i<=n;i++){
  const p=units[i];ids.set(p.id,i);side[i]=+(p.team==='blue');type[i]=TYPES.indexOf(p.type);
  if(type[i]===C)kings[side[i]]=i;
 }
 if(!kings[0]||!kings[1])throw Error('Cần có cả hai Tư lệnh.');
 const batteries=[],activity=new Int8Array(MAX),tally=new Int32Array(MAX);
 for(let i=1;i<=n;i++){
  const a=type[i];
  if(a===R||a===G||a===N)batteries.push(i);
  activity[i]=(side[i]?-1:1)*(a===T?2:a===N||a===J||a===A||a===R?4:0);
  if(a!==C)tally[i]=1<<(side[i]*12+(a===H?6:0));
 }
 const stack=Array.from({length:85},frame),root=stack[0];
 const planCache=new Map(),joinCache=Array.from({length:n+1},()=>new Map());
 function importBoard(s,b){
  s.side=+(b.turn==='blue');s.pos.fill(DEAD);s.par.fill(0);s.hero.fill(0);
  for(const p of b.pieces){const i=ids.get(p.id);if(!i)continue;s.pos[i]=cell(p);s.par[i]=ids.get(p.parentId)||0;s.hero[i]=p.hero?16:0;}
  s.avail=s.used=s.exposed=0;
  if(b.pending){
   for(const p of M.remainingActors(b))s.avail+=bits[ids.get(p.id)];
   for(const id of b.pending.usedIds)if(ids.has(id))s.used+=bits[ids.get(id)];
   for(const id of b.pending.evacuationIds||[])if(ids.has(id))s.exposed+=bits[ids.get(id)];
  }
  indexBoard(s,n);scan(s,false);
 }
 function repr(s,i){
  const q=s.pos[i];
  return {id:units[i].id,type:TYPES[type[i]],team:teams[side[i]],x:X(q),y:Y(q),parentId:units[s.par[i]]?.id||null,hero:!!s.hero[i]};
 }
 function group(s,pile){
  const a=[];for(;pile;pile>>>=6)a.push(repr(s,pile&63));return a;
 }
 function groupKey(s,pile){
  let key=pile;
  for(let a=pile;a;a>>>=6)key=key*64+s.par[a&63];
  return key;
 }
 // Cache departure plans by local parent tree. This delegates every legal split,
 // including sibling pickup on departure, to the unmodified rules.
 function plans(s,p,pile){
  const q=s.pos[p],id=groupKey(s,pile)*512+p*8+(offshore(q)?1:bank(q)?2:0)+(type[p]===H&&s.hero[p]?4:0);
  let all=planCache.get(id);if(all)return all;
  all=[];
  const ps=group(s,pile),actor=ps.find(a=>a.id===units[p].id);
  const cargo=E.departureCargo(ps,actor);
  for(let m=0;m<(1<<cargo.length);m++){
   if(type[p]===H&&m)break; // automatic dismount, no separate rider choices
   const stay=cargo.filter((_,j)=>m>>j&1).map(a=>a.id);
   const data=E.prepareDeparture(ps,actor,stay);
   if(data.error)continue;
   let moving=0,formation=0,orig=actor;
   while(orig.parentId)orig=ps.find(a=>a.id===orig.parentId);
   for(const a of E.descendants(ps,orig.id))formation+=bits[ids.get(a.id)];
   const links=[],family=[];
   for(const a of data.pieces){
    const j=ids.get(a.id),parent=ids.get(a.parentId)||0;
    links.push(j,parent);
    if(data.movingIds.includes(a.id)){moving+=bits[j];family.push(j);}
   }
   all.push({stay:data.stayIds,moving,formation,links,family,mask:m,joins:new Map()});
  }
  planCache.set(id,all);return all;
 }
 // Positive = board a destination carrier. Negative = pick up the root of
 // the destination formation. The receiver can be a Tank on the acting Navy.
 function join(s,p,q,pile,plan){
  const a=type[p],first=pile&63,b=type[first];
  if(!plan&&pile<64){
   if((a===F||b===F)&&!bank(q))return 0;
   if(cheapFit(a,b)&&(!offshore(q)||b===N))return first;
   return !offshore(q)&&cheapFit(b,a)?-p:0;
  }
  // The departure plan is immutable and local to this actor.
  const cache=plan?plan.joins:joinCache[p];
  const k=groupKey(s,pile)*4+(offshore(q)?1:bank(q)?2:0);
  let res=cache.get(k);if(res!==undefined)return res;
  const dest=group(s,pile),arr=(plan?plan.family:[p]).map(i=>repr(s,i));
  for(const item of arr){
   item.x=X(q);item.y=Y(q);
   const i=ids.get(item.id);
   if(i===p)item.parentId=null;
   else for(let j=0;j<plan.links.length;j+=2)if(plan.links[j]===i)item.parentId=units[plan.links[j+1]]?.id||null;
  }
  const all=arr.concat(dest),actor=arr.find(a=>a.id===units[p].id);
  res=0;
  if(!offshore(q)||dest.some(a=>a.type==='N')){
   const carrier=dest.find(a=>E.canBoard(all,actor,a,{ferry:true}));
   if(carrier)res=ids.get(carrier.id);
  }
  if(!res&&!offshore(q)){
   const passenger=dest.find(a=>!a.parentId);
   if(passenger&&E.descendants(dest,passenger.id).length===dest.length){
    const receiver=[actor,...arr.filter(v=>a===N&&v.type==='T'&&v.parentId===actor.id)].find(r=>E.canBoard(all,passenger,r,{ferry:true}));
    if(receiver)res=-ids.get(receiver.id);
   }
  }
  cache.set(k,res);return res;
 }
 // Store just the opposing cover sources for each team. The encoded
 // square includes the radius, so a change in promotion invalidates it.
 function aaIndex(s){
  let na=0,nb=MAX;
  for(let j=0;j<batteries.length;j++){
   // Anti-aircraft pieces keep their zone while riding an engineer.
   const i=batteries[j],q=s.pos[i];if(q===DEAD)continue;
   const code=q+S*((type[i]===R?1:0)+(s.hero[i]>>4));
   if(side[i])s.aa[na++]=code;else s.aa[nb++]=code;
  }
  s.na=na;s.nb=nb;s.indexed=true;
 }
 function zone(s,team,q){
  if(!s.indexed)aaIndex(s);
  const off=q*3*S,last=team?s.nb:s.na;
  for(let j=team?MAX:0;j<last;j++)if(cover[off+s.aa[j]])return true;
  return false;
 }
 // Only intersections after take-off count. For each source, distinguish
 // target cover (1) from a separate interception before the target (2).
 function buildRay(f,q){
  const map=cover.slice(q*3*S,(q+1)*3*S),k=f*S+q,d=step[k];
  for(let j=1;j<dist[k];j++){
   const off=(f+j*d)*3*S;
   for(let i=0;i<map.length;i++)if(!map[i]&&cover[off+i])map[i]=2;
  }
  return map;
 }
 function flight(s,p,q,capture){
  if(s.hero[p])return 0;
  if(!s.indexed)aaIndex(s);
  const us=side[p],start=us?MAX:0,last=us?s.nb:s.na;
  if(start===last)return 0;
  const f=s.pos[p],k=f*S+q,map=rays[k]||(rays[k]=buildRay(f,q));
  let flags=0;
  for(let j=start;j<last;j++)flags|=map[s.aa[j]];
  return !flags?0:capture&&flags===1?1:2;
 }
 // Web 1.6. Only a non-hero HQ shelters a commander. Other formations
 // and promoted HQs are captured as a whole. Return the HQ id or zero.
 function shelter(s,us){
  const h=s.par[kings[us]];
  return type[h]===H&&!s.hero[h]?h:0;
 }
 function canKill(s,p,to){
  if(shelter(s,1-side[p]))return false;
  const f=s.pos[p],a=type[p],k=f*S+to;
  if(!hits[a+s.hero[p]][k]||a===C&&offshore(to))return false;
  if(a===J)return flight(s,p,to,true)!==2;
  if(a===N){
   return type[rootOf(s,s.at[to])]===N?unblocked(s,f,to,true,type):dist[k]<=3+(s.hero[p]?1:0);
  }
  return a===A||unblocked(s,f,to,false,type);
 }
 function rootOf(s,pile){
  for(let t=pile;t;t>>>=6)if(!s.par[t&63])return t&63;
  return pile&63;
 }
 function containsJet(pile){
  for(;pile;pile>>>=6)if(type[pile&63]===J)return true;
  return false;
 }
 function facing(s,ignore=-1){
  const a=s.pos[kings[0]],b=s.pos[kings[1]];
  return a!==DEAD&&b!==DEAD&&!!orth[a*S+b]&&unblocked(s,a,b,false,type,ignore);
 }
 function crossesFace(s,p,q){
  const f=s.pos[p],d=step[f*S+q],op=s.pos[kings[1-side[p]]];
  for(let t=f+d;t!==q;t+=d)
   if(orth[t*S+op]&&unblocked(s,t,op,false,type,s.at[f]<64?f:-1))return true;
  return false;
 }

 function scan(s,promote){
  const pos=s.pos,par=s.par,hero=s.hero,red=pos[kings[0]],blue=pos[kings[1]];
  s.winner=red===DEAD?(blue===DEAD?2:1):blue===DEAD?0:-1;
  if(s.winner!==-1)return;
  s.indexed=false;
  let aaScore=0;s.targetLo=s.targetHi=0;
  let key=137+17*s.side,lock=593+s.side,score=0,count=0,threat=0,evac=0,live=0,up=0;
  for(let i=1;i<=n;i++){
   const q=pos[i];if(q===DEAD){s.tags[i]=0;continue;}
   count++;
   const a=type[i],us=side[i],h=hero[i],code=a+h,k=q*S+(us?red:blue);
   const tag=(q+1)|(par[i]<<8)|(h<<10)|(i<<15);
   key=Math.imul(key^tag,16777619);lock=Math.imul(lock+tag,0x9e3779b1)^(lock>>>13);
   s.tags[i]=tag;
   live+=tally[i];
   score+=baseScore[code*2*S+q+us*S]+activity[i]*proximity[k];
   if(threatMask[k]&(1<<code)){
    if(i<32)s.targetLo|=1<<i;else s.targetHi|=1<<i;
    if(canKill(s,i,us?red:blue)){
     threat|=1<<us;
     if(promote&&us!==s.side&&!h&&a!==C)up+=bits[i];
    }
   }
   if(a===J&&!h&&zone(s,us,q)){
    if(us===s.side)evac+=bits[i];else aaScore+=us?54:-54;
   }
   if(a===C&&par[i])score+=(us?-1:1)*(shelter(s,us)?8:-25);
  }
  if(promote){
   // Four 6-bit counters: regular and HQ pieces for each side. Promote
   // simultaneously and rescan once only if the position actually changed.
   const r=live&4095,b=live>>>12;
   const loneRed=(r&63)===1?1:r===64?64:0;
   const loneBlue=(b&63)===1?4096:b===64?262144:0;
   if(up||loneRed||loneBlue){
    let changed=false;
    for(let i=1;i<=n;i++)if(!hero[i]&&pos[i]!==DEAD&&type[i]!==C&&
        (tally[i]===(side[i]?loneBlue:loneRed)||up&&includes(up,i))){
     hero[i]=16;changed=true;
    }
    if(changed){
     // A mover already in check cannot rely on a new promotion to
     // screen that check. Also test any threat opened by the promotion.
     scan(s,false);s.threat|=threat&(1<<s.side);return;
    }
   }
  }
  s.key=(key^(key>>>16))|0;s.lock=lock;s.count=count;s.threat=threat;s.evac=evac;
  s.live=live;s.base=score;score+=aaScore;
  s.score=(s.side?-score:score)+TEMPO;
 }
 importBoard(root,state);

 // Reuse move slots per level. Embedded plan objects are immutable.
 function push(s,p,to,plan,link,victim,fire,back,loss,prio,down=false){
  let m=s.ms[s.len];
  if(!m)m=s.ms[s.len]={};
  s.len++;
  m.p=p;m.to=to;m.plan=plan;m.link=link;m.victim=victim;m.fire=fire;m.back=back;m.loss=loss;
  m.id=p|(to<<6)|((plan?plan.mask:0)<<14)|(+back<<17);
  m.rank=prio;m.down=down;
 }
 const prices=new Int16Array(32);
 for(let i=1;i<=H;i++){prices[i]=value[i]; prices[i+16]=value[i]+bonus[i];}
 const targets=new Int32Array(words);
 const own=[[],[]];
 for(let i=1;i<=n;i++)own[side[i]].push(i);
 // Ordinary captures only. A friendly stack may need splits or transports,
 // so discard this pass and fall back to the general generator for those.
 function captures(s,us,cmd,hq){
  const friends=own[us];
  for(let j=0;j<friends.length;j++){
   const p=friends[j],f=s.pos[p];
   if(f===DEAD)continue;
   if(s.at[f]>=64){s.len=0;return false;}
   const a=type[p],h=s.hero[p],attack=((a+h)*S+f)*words;
   if(a===H&&!h)continue;
   for(let wi=0;wi<words;wi++){
    let word=strikeMask[attack+wi]&targets[wi];
    while(word){
     const to=(wi<<5)+31-Math.clz32(word&-word);
     word&=word-1;
     const dest=s.at[to],v=dest<64?dest:rootOf(s,dest),k=f*S+to,win=to===cmd&&!hq;
     let fire=false;
     if(a===N){
      const clear=unblocked(s,f,to,true,type);
      if(type[v]===N?!clear:dist[k]>3+(h?1:0))continue;
      fire=!waterway[k]||!clear;
     }else{
      if(a===C&&dist[k]>1)continue;
      if(dist[k]>1&&a!==J&&a!==A&&!unblocked(s,f,to,false,type))continue;
      if(offshore(to)&&a!==J){
       if(a===C)continue;
       fire=a!==C;
      }
     }
     const protectedHit=v===hq;
     if(protectedHit&&a!==J)fire=true;
     const loss=a===J?flight(s,p,to,true):0;
     if(loss===2)continue;
     const back=a===J&&!loss&&(offshore(to)||!containsJet(dest))&&!facing(s,f);
     let gain=protectedHit?value[H]:0;
     if(!protectedHit)for(let d=dest;d;d>>>=6){const i=d&63;gain+=prices[type[i]+s.hero[i]];}
     const cost=prices[a+h];
     const rank=win?10000000:10000+gain*8-(loss?cost*9:fire?0:cost);
     if(back)push(s,p,to,null,0,v,false,true,false,rank+value[J]);
     if(a!==J||!protectedHit&&!offshore(to)||loss)push(s,p,to,null,0,v,fire,false,!!loss,rank);
    }
   }
  }
  return true;
 }
 // 0: all, 1: captures and candidate checks, 2: captures, 3: commander
 // captures only. In 1 and 2 every split of a formation remains eligible.
 function gen(s,tactical=0,probe=false){
  s.len=0;
  if(s.winner!==-1)return;
  const us=s.side,cmd=s.pos[kings[1-us]],hq=shelter(s,1-us);
  if(tactical===3&&hq)return false;
  if(tactical===1||tactical===2){
   targets.fill(0);
   const enemies=own[1-us];
   for(let j=0;j<enemies.length;j++){
    const q=s.pos[enemies[j]];if(q!==DEAD)targets[q>>>5]|=1<<q;
   }
  }
  if(n>=14&&tactical===2&&!s.avail&&!probe&&captures(s,us,cmd,hq))return false;
  if(s.avail&&!probe)push(s,0,0,null,0,0,false,false,false,-300);
  for(let p=1;p<=n;p++){
   const f=s.pos[p];
   if(f===DEAD||side[p]!==us||s.avail&&!includes(s.avail,p))continue;
   const a=type[p],h=s.hero[p],code=a+h,pile=s.at[f],multi=pile>=64;
   if(a===H&&!h)continue;
   const squares=moveList[code][f],st=pst[code],offset=us*S;
   const start=st[offset+f],canApproach=a===J||a===A||a===N||a===R;
   let opts=null,word=0,offsetW=-1;
   const only=tactical&&!multi,attack=(code*S+f)*words,checks=(code*S+cmd)*words;
   if(tactical===3&&!(strikeMask[attack+(cmd>>>5)]&(1<<cmd)))continue;
   const limitTo=tactical===3?1:squares.length;
   for(let ii=0;ii<limitTo;ii++){
    let to;
    if(tactical===3)to=cmd;
    else if(only){
     while(!word&&offsetW<words-1){
      offsetW++;
      word=strikeMask[attack+offsetW]&(targets[offsetW]|(tactical===1&&!hq?checkMask[checks+offsetW]:0));
     }
     if(!word)break;
     // Pop the lowest set bit to preserve the original ascending order.
     to=(offsetW<<5)+31-Math.clz32(word&-word);
     word&=word-1;
    }else to=squares[ii];
    const dest=s.at[to],v=dest&63,ally=v!==0&&side[v]===us,capture=v!==0&&!ally;
    const k=f*S+to,win=capture&&to===cmd&&!hq;
    if(ally&&(a===H||type[v]===H&&s.hero[v]))continue;
    if(ally&&dest<64&&!multi&&!cheapFit(a,type[v])&&!cheapFit(type[v],a))continue;
    let fire=false;
    const victim=capture?rootOf(s,dest):0;
    if(a===N){
     const clear=unblocked(s,f,to,true,type);
     if(capture){
      if(type[victim]===N?!clear:dist[k]>3+(h?1:0))continue;
      fire=!waterway[k]||!clear;
     }else if(!waterway[k]||!clear)continue;
    }else{
     if(a===C&&capture&&dist[k]>1)continue;
     if(dist[k]>1&&a!==J&&!(a===A&&capture)&&!unblocked(s,f,to,false,type))continue;
     if(a===C&&dist[k]>1&&crossesFace(s,p,to))continue;
     if(!capture&&(a===A||a===R||a===G)&&river[k])continue;
     if(offshore(to)&&!ally&&a!==J){
      if(!capture||a===C)continue;
      fire=true;
     }
    }
    const protectedHit=capture&&victim===hq;
    if(protectedHit&&a!==J)fire=true;
    const loss=a===J?flight(s,p,to,capture):0;
    if(loss===2&&!probe)continue;
    const back=a===J&&capture&&(offshore(to)||!containsJet(dest))&&!loss;
    if(a===J&&offshore(to)&&!ally&&!back&&!loss)continue;
    // A lone piece moving to a vacant cell needs no formation, carrier
    // or capture processing. All legality checks above still apply.
    if(!dest&&!multi&&!probe){
     let rank=st[offset+to]-start+(!hq&&hits[code][to*S+cmd]?1700:0);
     if(canApproach)rank+=proximity[to*S+cmd]*5+(a===N&&X(to)>=3?30:0);
     push(s,p,to,null,0,0,false,false,false,rank);
     continue;
    }
    if(multi&&!opts)opts=plans(s,p,pile);
    const limit=multi?(fire?1:opts.length):1;
    for(let j=0;j<limit;j++){
     const plan=multi?opts[j]:null,moving=fire||!plan?bits[p]:plan.moving;
     if(plan){
      if(a===H&&!fire&&plan.family.length>1)continue;
      if(a===F&&plan.family.length>1&&(!bank(f)||X(to)!==X(f)||Y(to)!==11-Y(f)||dest))continue;
      if(!fire&&s.used&&plan.family.some(i=>includes(s.used,i)))continue;
      if(a===N&&offshore(f)&&!fire&&plan.links.some((i,b)=>!(b&1)&&type[i]===J&&!includes(moving,i)))continue;
     }
     const link=ally?join(s,p,to,dest,plan):0;
     if(ally&&!link)continue;
     if(a===J&&offshore(to)&&ally&&!loss&&type[rootOf(s,dest)]!==N)continue;
     // A failed flight may keep a continuation available on the web.
     // Never choose it as a move in the search.
     if(loss===2){push(s,p,to,plan,0,0,false,false,true,0,true);continue;}
     let rank;
     if(capture){
      let gain=protectedHit?value[H]:0;
      if(!protectedHit)for(let d=dest;d;d>>>=6){const z=d&63;gain+=value[type[z]]+(s.hero[z]?bonus[type[z]]:0);}
      const cost=value[a]+(h?bonus[a]:0);
      rank=win?10000000:10000+gain*8-(loss?cost*9:fire?0:cost);
     }else{
      rank=st[offset+to]-start+(!hq&&hits[code][to*S+cmd]&&!loss?1700:0);
      if(canApproach)rank+=proximity[to*S+cmd]*5+(a===N&&X(to)>=3?30:0);
      if(link)rank-=14;
      if(plan&&plan.family.length===1)rank+=12;
     }
     if(back&&(plan&&moving!==plan.formation||!facing(s,f)))push(s,p,to,plan,link,victim,false,true,false,rank+value[J]);
     if(a!==J||!protectedHit&&!offshore(to)||ally||loss)push(s,p,to,plan,link,victim,fire,false,!!loss,rank);
    }
   }
  }
  return false;
 }
 function burnJet(s,p,q){
  const ship=s.par[p];
  let kept=0,shift=0;
  for(let pile=s.at[q];pile;pile>>>=6){
   const i=pile&63;
   // A ship survives the loss of its jet and takes over its passengers.
   if(ship&&s.par[i]===p)s.par[i]=ship;
   let root=i;
   while(!ship&&root!==p&&s.par[root])root=s.par[root];
   if(root===p)s.pos[i]=DEAD;
   else{kept|=i<<shift;shift+=6;}
  }
  for(let pile=s.at[q];pile;pile>>>=6)if(s.pos[pile&63]===DEAD)s.par[pile&63]=0;
  s.at[q]=kept;
 }
 function end(s){
  s.side=1-s.side;s.avail=s.used=0;
  if(s.exposed){
   aaIndex(s);
   for(let i=1;i<=n;i++)if(includes(s.exposed,i)){
    const q=s.pos[i];if(q!==DEAD&&zone(s,side[i],q))burnJet(s,i,q);
   }
  }
  s.exposed=0;scan(s,true);
 }
 // Neither commander moves in this branch. Update material and positional
 // terms for the one moving piece and any single victim. Recheck lines and jets.
 const jets=[];
 for(let i=1;i<=n;i++)if(type[i]===J)jets.push(i);
 function quick(s,m,z,p,f,q){
  const pos=z.pos,hero=z.hero,red=pos[kings[0]],blue=pos[kings[1]],victim=m.victim;
  z.indexed=false;z.winner=-1;z.side=1-s.side;z.exposed=0;
  const live=s.live-(victim?tally[victim]:0);
  const r=live&4095,b=live>>>12;
  if((victim||s===root)&&((r&63)===1||r===64||(b&63)===1||b===64)){scan(z,true);return;}
  let score=s.base;
  if(victim){
   const sideV=side[victim];
   score-=baseScore[(type[victim]+hero[victim])*2*S+sideV*S+q]+activity[victim]*proximity[q*S+(sideV?red:blue)];
  }
  if(!m.fire&&!m.back){
   const off=(type[p]+hero[p])*2*S+s.side*S,cmd=s.side?red:blue;
   score-=baseScore[off+f]+activity[p]*proximity[f*S+cmd];
   score+=baseScore[off+q]+activity[p]*proximity[q*S+cmd];
  }
  let key=137+17*z.side,lock=593+z.side,threat=0,evac=0;
  let lo=s.targetLo,hi=s.targetHi;
  const tags=z.tags;
  tags.set(s.tags);
  if(victim){
   tags[victim]=0;if(victim<32)lo&=~(1<<victim);else hi&=~(1<<victim);
  }
  if(!m.fire&&!m.back){
   tags[p]=(tags[p]&~255)|(q+1);
   const hit=threatMask[q*S+(side[p]?red:blue)]&(1<<(type[p]+hero[p]));
   if(p<32)lo=hit?lo|(1<<p):lo&~(1<<p);
   else hi=hit?hi|(1<<p):hi&~(1<<p);
  }
  z.targetLo=lo;z.targetHi=hi;
  while(lo||hi){
   let i;
   if(lo){i=31-Math.clz32(lo&-lo);lo&=lo-1;}else{i=63-Math.clz32(hi&-hi);hi&=hi-1;}
   if(canKill(z,i,side[i]?red:blue)){
    if(!hero[i]&&type[i]!==C){scan(z,true);return;}
    threat|=1<<side[i];
   }
  }
  for(let i=1;i<=n;i++){
   const tag=tags[i];if(!tag)continue;
   key=Math.imul(key^tag,16777619);lock=Math.imul(lock+tag,0x9e3779b1)^(lock>>>13);
  }
  z.base=score;
  for(let j=0;j<jets.length;j++){
   const i=jets[j],at=pos[i];
   if(at!==DEAD&&!hero[i]&&zone(z,side[i],at)){
    if(side[i]===z.side)evac+=bits[i];else score+=side[i]?54:-54;
   }
  }
  z.live=live;z.key=(key^(key>>>16))|0;z.lock=lock;
  z.count=s.count-(victim?1:0);z.threat=threat;z.evac=evac;
  z.score=(z.side?-score:score)+TEMPO;
 }
 function safeEnd(z,us){
  return z.pos[kings[us]]!==DEAD&&!facing(z)&&!(z.threat&(1<<(1-us)));
 }
 function escaping(s,m){
  const king=kings[s.side];
  if(!(s.threat&(1<<(1-s.side))))return false;
  if(includes(s.used,king))return true;
  if(m.p!==king||!s.par[king]||!m.victim)return false;
  for(let b=s.at[m.to];b;b>>>=6)if(canKill(s,b&63,s.pos[king]))return true;
  return false;
 }
 // Only original members at the origin can continue. Probe with a separate
 // stack so finding a legal continuation never overwrites a search move.
 const probes=[];
 function hasContinuation(s,level){
  gen(s,0,true);
  const z=probes[level]||(probes[level]=frame());
  for(let j=0;j<s.len;j++)if(make(s,s.ms[j],z,level+1))return true;
  return false;
 }
 function make(s,m,z,level=0){
  z.pieces.set(s.pieces);
  z.side=s.side;z.avail=z.used=0;z.exposed=s.avail?s.exposed:s.evac;z.last=m.to;
  const p=m.p;
  if(!p){z.at.set(s.at);end(z);return safeEnd(z,s.side);}
  const f=s.pos[p],q=m.to,plan=m.plan;
  const protectedHit=m.victim&&m.victim===shelter(s,1-s.side);
  if(protectedHit){
   z.pos[m.victim]=DEAD;
   z.par[kings[1-s.side]]=0;
  }else if(m.victim){
   for(let pile=s.at[q];pile;pile>>>=6){const i=pile&63;z.pos[i]=DEAD;z.par[i]=0;}
  }
  if(!m.back&&!m.fire){
   if(plan){
    for(let j=0;j<plan.links.length;j+=2)z.par[plan.links[j]]=plan.links[j+1];
    for(const i of plan.family)z.pos[i]=m.loss?DEAD:q;
   }else z.pos[p]=m.loss?DEAD:q;
   z.par[p]=m.link>0?m.link:0;
   if(m.link<0)z.par[rootOf(s,s.at[q])]=-m.link;
  }
  // Most moves touch just one or two cells. A formation or a join still
  // needs the full index in piece-ID order, including all parent links.
  if(plan||m.link||protectedHit||m.down)indexBoard(z,n);
  else{
   z.at.set(s.at);
   if(m.fire||m.back)z.at[q]=0;
   else{z.at[f]=0;z.at[q]=m.loss?0:p;}
  }
  if(z.pos[kings[s.side]]===DEAD)return false;
  if(z.pos[kings[1-s.side]]===DEAD){
   z.side=1-z.side;z.exposed=0;z.winner=s.side;return true;
  }
  if(n>=14&&!s.avail&&!plan&&!m.link&&!m.loss&&!z.exposed&&s.at[q]<64&&type[p]!==C){
   quick(s,m,z,p,f,q);return safeEnd(z,s.side);
  }
  if(plan&&!m.down){
   const available=s.avail||plan.formation,spent=m.fire?bits[p]:plan.moving;
   z.used=s.used;
   for(let b=s.at[f];b;b>>>=6){
    const i=b&63;
    if(!includes(available,i))continue;
    if(includes(spent,i))z.used+=bits[i];
    else if(z.pos[i]===f)z.avail+=bits[i];
   }
   if(z.avail){
    if(facing(z))return false;
    if(m.loss&&includes(z.exposed,p))z.exposed-=bits[p];
    // Promotion occurs only once a turn is complete. A dismounting commander
    // may capture a checker before a stackmate completes the rescue.
    scan(z,false);
    if((z.threat&(1<<(1-s.side)))&&!escaping(s,m))return false;
    if(hasContinuation(z,level))return true;
   }
  }
  end(z);return safeEnd(z,s.side);
 }
 function canonical(b,m){
  if(!m.p)return null;
  const actor=b.pieces.find(v=>v.id===units[m.p].id);
  const a=E.action(b.pieces,actor,X(m.to),Y(m.to),{stayIds:m.fire?[]:m.plan?.stay||[],returnPlane:!!m.back});
  if(!a||a.loss?.kind==='shot-down'||!!a.targetId!==!!m.victim||!!a.loss!==m.loss||
     (a.kind==='return')!==!!m.back||(a.kind==='fire')!==m.fire)throw Error('Sai lệch luật khi giải mã nước đi.');
  return a;
 }
 function unpack(s){
  const pieces=[],turn=teams[s.side];
  for(let i=1;i<=n;i++)if(s.pos[i]!==DEAD)pieces.push(repr(s,i));
  let pending=null;
  if(s.avail){
   const memberIds=[],usedIds=[],evacuationIds=[];
   let origin;
   for(let i=1;i<=n;i++){
    if(includes(s.avail,i)){origin=s.pos[i];memberIds.push(units[i].id);}
    if(includes(s.used,i)){usedIds.push(units[i].id);memberIds.push(units[i].id);}
    if(includes(s.exposed,i))evacuationIds.push(units[i].id);
   }
   pending={formation:{rootId:memberIds[0],memberIds,x:X(origin),y:Y(origin)},usedIds,evacuationIds};
  }
  return {pieces,turn,pending};
 }
 return {root,stack,gen,make,end,canonical,unpack,importBoard,n,type,side,kings,zone,canKill,shelter,safeEnd};
}
function inspect(state){
 const e=create(state),s=e.root,z=e.stack[1],out=[];e.gen(s);
 for(let j=0;j<s.len;j++){
  const m=s.ms[j];
  if(!e.make(s,m,z))continue;
  const action=e.canonical(state,m),next=e.unpack(z);
  out.push({action,next});
 }
 return out;
}

function search({state,ms=5000,history=[],maxDepth=20,maxNodes=Infinity,fast=false,workOnly=false,webLimits=[]},onInfo){
 const start=performance.now();
 // Offline book compilation may request a reproducible finite node count.
 // Leave time for the worker, validation and delivery on short clocks.
 const rapid=fast&&ms>=1000&&ms<=2000&&maxDepth===20&&maxNodes===Infinity;
 const reserve=rapid?Math.round(ms*.05)+20:0;
 const deadline=workOnly&&Number.isSafeInteger(maxNodes)?Infinity:start+Math.max(30,Math.min(30000,ms-reserve));
 const {root,stack,gen:generate,make,end,canonical,n,kings,importBoard,zone,shelter,safeEnd}=create(state);
 // Visible markers describe exactly one selection on the current board.
 // Never project that restriction onto another group or a hypothetical reply.
 const limits=webLimits.map(r=>({
  p:state.pieces.findIndex(p=>p.id===r.actorId)+1,stay:[...r.stayIds].sort().join('|'),allowed:new Set(r.cells)
 }));
 const gen=!limits.length?generate:(s,tactical)=>{
  generate(s,tactical);
  if(s!==root)return;
  for(let i=s.len-1;i>=0;i--){
   const m=s.ms[i];
   if(!m.p||!limits.some(r=>r.p===m.p&&!r.allowed.has(m.to)&&
      r.stay===(m.fire?'':[...(m.plan?.stay||[])].sort().join('|'))))continue;
   s.ms[i]=s.ms[--s.len];s.ms[s.len]=m;
  }
 };
 // Reference throughput is higher on sparse boards. Require both the
 // calibrated work floor (nodes/ms) and a fraction of the clock so a
 // faster CPU still benefits. Explicit work/depth runs remain deterministic.
 const accelerated=fast&&ms>=5000&&maxNodes===Infinity&&maxDepth===20;
 const workFloor=accelerated?Math.max(410,750-10*n)*ms:Infinity;
 const earliest=start+ms*0.52;
 const past=new Map(),repetition=s=>(s.key>>>0)*2097152+(s.lock&2097151);
 let quietTurns=0;
 for(const b of history){
  if(!b||b.pending)continue;
  if(b.pieces.length!==n){quietTurns=0;continue;}
  const tmp=stack[2];importBoard(tmp,b);
  const key=repetition(tmp);
  past.set(key,(past.get(key)||0)+1);
  quietTurns++;
 }
 const stop={}, ttSize=ms<1000?32768:262144,mask=ttSize-1;
 const table=new Int32Array(ttSize*5),killers=new Int32Array(170),hist=new Int32Array(MAX*S);
 // Cache tactical bounds separately by position and remaining horizon.
 const qMask=(ttSize>>1)-1,quietTT=new Int32Array(4*(qMask+1));
 const replies=new Int32Array(MAX*S);
 let depth=0,nodes=0,qNodes=0,hitsTT=0,score=null,chosen=[],fallback=[],fallbackScore=-INF,selDepth=0;
 let bestPartial=null,partialScore=-INF,principalScore=-INF,iteration=0;
 const now=()=>Math.round(performance.now()-start);
 function tick(){
  if(++nodes>=maxNodes)throw stop;
  if(!(nodes&255)){
   const clock=performance.now();
   if(clock>=deadline||(nodes>=workFloor&&clock>=earliest))throw stop;
  }
 }
 // Principal variations store small move IDs, never borrowed move objects.
 function pv(s,m,z){
  const len=z?z.pvLen:0;
  s.pvLen=1+len;s.pv[0]=m.id;
  for(let i=0;i<len;i++)s.pv[i+1]=z.pv[i];
 }
 function order(s,hint,lev){
  const k=lev*2,reply=lev?replies[stack[lev-1].played]:-1;
  let best=0,rank=-Infinity;
  for(let j=0;j<s.len;j++){
   const m=s.ms[j];
   if(m.id===hint)m.rank+=1000000;
   if(m.victim){if(m.to===s.last)m.rank+=750;}
   else{
    if(m.id&&killers[k]===m.id)m.rank+=1300;
    else if(m.id&&killers[k+1]===m.id)m.rank+=900;
    if(m.id&&m.id===reply)m.rank+=620;
    m.rank+=hist[m.p*S+m.to];
   }
   if(m.rank>rank){rank=m.rank;best=j;}
  }
  const first=s.ms[best];s.ms[best]=s.ms[0];s.ms[0]=first;
 }
 function pick(s,j){
  let best=j,rank=s.ms[j].rank;
  for(let k=j+1;k<s.len;k++){
   const v=s.ms[k].rank;
   if(v>rank){best=k;rank=v;}
  }
  const m=s.ms[best];s.ms[best]=s.ms[j];s.ms[j]=m;return m;
 }
 function mateInOne(lev){
  const s=stack[lev],z=stack[lev+1];
  gen(s);s.pvLen=0;
  for(let j=0;j<s.len;j++){
   const m=s.ms[j];
   if(m.victim&&m.to===s.pos[kings[1-s.side]]&&!shelter(s,1-s.side)){
    if(make(s,m,z)&&z.winner===s.side){pv(s,m);return true;}
   }
  }
  for(let j=0;j<s.len;j++){
   const m=s.ms[j];if(!m.plan)continue;
   tick();if(!make(s,m,z))continue;
   if(z.avail&&mateInOne(lev+1)){pv(s,m,z);return true;}
  }
  return false;
 }
 // Find an entire safe legal turn even if the clock stops in iteration one.
 // The completed turn (not an intermediate landing) is checked for exposure.
 function seed(lev,prefix){
  const s=stack[lev],z=stack[lev+1];
  gen(s);
  for(let j=0;j<s.len;j++){
   const m=pick(s,j);if(!make(s,m,z))continue;
   if(z.avail){
    if(lev===0||!fallback.length)seed(lev+1,prefix.concat(m.id));
    continue;
   }
   const merit=z.winner===2?0:z.winner>=0?(z.winner===root.side?MATE:-MATE):
       (z.threat&(1<<z.side)?-MATE+2:-z.score);
   if(merit>fallbackScore){fallbackScore=merit;fallback=prefix.concat(m.id);}
   if(fallback.length)tick();
  }
 }
 // Art. 14.2 counts completed positions, never partial steps of a stack.
 function draw(s,lev,ply){
  let seen=past.get(repetition(s))||0;
  if(seen>=2||s.count===root.count&&quietTurns+ply>=100)return true;
  for(let i=lev-1;i>=0;i--){
   const a=stack[i];if(a.count!==s.count)break;
   if(!a.avail&&a.key===s.key&&a.lock===s.lock&&++seen>=2)return true;
  }
  return false;
 }
 function evaluate(s){
  // Dynamic pressure and freedom of the commanders. A check is resolved by
  // search. These bonuses are small enough to give up for a real material gain.
  let total=s.score;
  for(let us=0;us<2;us++){
   const q=s.pos[kings[us]],sign=us===s.side?1:-1;
   let clear=0;
   for(const d of [-1,1,-W,W]){
    const t=q+d;
    if(t>=0&&t<S&&dist[q*S+t]===1&&!s.at[t])clear++;
   }
   total+=sign*clear*4;
   if(s.count<=12){
    const danger=zone(s,us,q);
    if(danger)total-=sign*17;
   }
  }
  return total;
 }
 function visit(lev,ply,d,alpha,beta,qd){
  tick();
  const s=stack[lev],z=stack[lev+1],pending=!!s.avail,rootNode=lev===0;
  s.pvLen=0;
  if(ply>selDepth)selDepth=ply;
  if(s.winner>=0)return s.winner===2?0:s.winner===s.side?MATE-ply:-MATE+ply;
  if(!pending){
   // A forced commander capture outranks any static exchange or TT result.
   if((s.threat&(1<<s.side))&&!shelter(s,1-s.side)){
    gen(s,3);
    for(let j=0;j<s.len;j++){
     const m=s.ms[j];
     if(m.victim&&m.to===s.pos[kings[1-s.side]]){
      if(m.loss&&m.plan?.family.includes(kings[s.side]))continue;
      pv(s,m);return MATE-ply-1;
     }
    }
   }
   if(!rootNode&&draw(s,lev,ply))return 0;
  }
  if(lev>=80)return evaluate(s);
  const q=d<=0,danger=!!(s.threat&(1<<(1-s.side))),forced=danger||s.evac!==0;
  let best=-INF,hint=-1,winningId=-1;
  const alpha0=alpha,idx=(s.key&mask)*5,pvNode=beta-alpha>1;
  if(q){
   qNodes++;
   if(!pending){
    if(!pvNode){
     const qi=(s.key&qMask)<<2,tag=quietTT[qi+2];
     if((tag>>2)===qd+(iteration===1?16:0)&&quietTT[qi]===s.key&&quietTT[qi+1]===s.lock){
      const flag=tag&3;
      let v=quietTT[qi+3];
      if(v>99000)v-=ply;else if(v< -99000)v+=ply;
      if(flag===1||flag===2&&v>=beta||flag===3&&v<=alpha){hitsTT++;return v;}
     }
    }
    if(qd>=9||(!forced&&qd>=(iteration===1?3:6)))return evaluate(s)-(danger?105:0);
    if(!forced){
     best=evaluate(s);
     if(best>=beta)return best;
     if(best>alpha)alpha=best;
    }
   }
  }else if(!pending&&table[idx+2]&&table[idx]===s.key&&table[idx+1]===s.lock){
   hitsTT++;hint=table[idx+4];
   const flag=table[idx+2]&3;
   if(!pvNode&&!rootNode&&(table[idx+2]>>2)>=d){
    let v=table[idx+3];
    if(v>99000)v-=ply;else if(v< -99000)v+=ply;
    if(flag===1||flag===2&&v>=beta||flag===3&&v<=alpha)return v;
   }
  }
  const selective=!q&&!forced&&!pending&&!pvNode&&!rootNode&&s.count>=8&&Math.abs(alpha)<90000;
  if(selective&&d<=3&&s.score>=beta+140*d+70)return s.score;
  if(rootNode&&chosen.length)hint=chosen[0];
  gen(s,q&&!forced&&!pending?(qd===0&&iteration>1?1:2):0);
  if(!s.len)return best===-INF?-MATE+ply:best;
  order(s,hint,lev);
  let searched=0;
  for(let j=0;j<s.len;j++){
   const m=j?pick(s,j):s.ms[0];
   if(!make(s,m,z))continue;
   if(!q)s.played=m.p*S+m.to;
   const same=!!z.avail,done=z.winner!==-1,nextD=d-(same?0:1),nextQ=qd+(!same&&q?1:0);
   const check=!!(z.threat&(1<<s.side));
   if(q&&!forced&&!pending&&!done&&!m.victim&&!same&&!check)continue;
   if(q&&!forced&&!pending&&same&&!m.victim&&qd>0&&!check&&!(z.threat&(1<<z.side)))continue;
   // Filter quiet late moves only at non-principal frontier nodes.
   if(selective&&searched>=3&&d<=2&&!done&&!same&&!m.victim&&!m.plan&&!m.link&&!check&&
      !z.evac&&best> -90000&&m.rank<880&&(-z.score+125*d+30<alpha||searched>(d===1?12:26)))continue;
   let v;
   if(done)v=z.winner===2?0:z.winner===s.side?MATE-ply-1:-MATE+ply+1;
   else if(same)v=visit(lev+1,ply,nextD,alpha,beta,nextQ);
   else if(!searched||q)v=-visit(lev+1,ply+1,nextD,-beta,-alpha,nextQ);
   else{
    // PVS. Revisit a promising reduced branch at full depth before accepting it.
    let r=0;
    if(!forced&&!pending&&!m.victim&&!check&&!m.plan&&!m.link&&d>=3&&searched>=4){
     r=1;
     if(!rootNode&&d>=4&&searched>=9&&m.rank<850)r++;
     if(!pvNode&&d>=6&&searched>=20&&m.rank<350)r++;
     if(m.rank>=900&&searched<=8)r=0;
    }
    v=-visit(lev+1,ply+1,nextD-r,-alpha-1,-alpha,nextQ);
    if(r&&v>alpha)v=-visit(lev+1,ply+1,nextD,-alpha-1,-alpha,nextQ);
    if(v>alpha&&v<beta)v=-visit(lev+1,ply+1,nextD,-beta,-alpha,nextQ);
   }
   if(rootNode&&!searched&&m.id===chosen[0])principalScore=v;
   searched++;
   if(v>best){
    best=v;winningId=m.id;pv(s,m,done?null:z);
    if(rootNode){bestPartial=s.pv.slice(0,s.pvLen);partialScore=best;}
   }
   if(best>alpha)alpha=best;
   if(alpha>=beta||best>=MATE-ply-1){
    if(!q&&m.p&&!m.victim&&!pending){
     if(killers[lev*2]!==m.id){killers[lev*2+1]=killers[lev*2];killers[lev*2]=m.id;}
     if(lev)replies[stack[lev-1].played]=m.id;
     const ix=m.p*S+m.to,bonus=Math.min(256,8*d*d);
     hist[ix]+=bonus-((hist[ix]*bonus)>>10);
     for(let t=0;t<j;t++){
      const prior=s.ms[t];
      if(!prior.victim&&prior.p){
       const old=prior.p*S+prior.to;
       hist[old]-=bonus+((hist[old]*bonus)>>10);
      }
     }
    }
    break;
   }
  }
  // No legal reply loses in Tổng lực even without a check (art. 12.3).
  if(best===-INF)return -MATE+ply;
  if(q&&!pending){
   const qi=(s.key&qMask)<<2;
   quietTT[qi]=s.key;quietTT[qi+1]=s.lock;
   quietTT[qi+2]=((qd+(iteration===1?16:0))<<2)|(best<=alpha0?3:best>=beta?2:1);
   quietTT[qi+3]=best>99000?best+ply:best< -99000?best-ply:best;
  }
  if(!q&&!pending&&winningId>=0){
   table[idx]=s.key;table[idx+1]=s.lock;
   table[idx+2]=(d<<2)|(best<=alpha0?3:best>=beta?2:1);
   table[idx+3]=best>99000?best+ply:best< -99000?best-ply:best;
   table[idx+4]=winningId;
  }
  return best;
 }
 function decode(ids){
  let b=state;const pv=[],line=[];
  let own=true;
  for(let l=0;l<ids.length&&l<stack.length-1;l++){
   const s=stack[l];gen(s);
   let m;
   for(let i=0;i<s.len;i++)if(s.ms[i].id===ids[l]){m=s.ms[i];break;}
   if(!m){if(!own)break;throw Error('Không phục dựng được lượt máy.');}
   let a;
   try{
    a=canonical(b,m);b=a?M.applyAction(b,a):M.finishTurn(b);
   }catch(err){if(!own)break;throw err;}
   pv.push(a);if(own)line.push(a);
   if(b.winner)break;
   if(b.turn!==state.turn)own=false;
   if(!make(s,m,stack[l+1]))throw Error('Nước đi không còn hợp lệ khi giải mã.');
  }
  if(own&&b.pending){M.finishTurn(b);line.push(null);pv.push(null);}
  return {line,pv};
 }
 let source='Tìm kiếm';
 try{
  if(mateInOne(0)){
   chosen=root.pv.slice(0,root.pvLen);score=MATE-1;depth=1;source='Bắt Tư lệnh';
  }else{
   seed(0,[]);
   for(iteration=1;iteration<=maxDepth;iteration++){
    bestPartial=null;partialScore=principalScore=-INF;
    const v=visit(0,0,iteration,-INF,INF,0);
    if(!root.pvLen)break;
    score=v;chosen=root.pv.slice(0,root.pvLen);depth=iteration;
    if(onInfo)onInfo({type:'info',depth,nodes,ms:now(),score,qNodes});
    if(Math.abs(v)>99000||performance.now()>=deadline)break;
   }
  }
 }catch(err){if(err!==stop)throw err;}
 // Keep a fully evaluated improvement from the next iteration only after
 // the previous principal move has been searched at the new depth.
 // At an accelerated cutoff, don't overturn a completed turn for a gain
 // smaller than the tempo bonus in an unfinished iteration. Compare at
 // the SAME new depth. Keep forced mates and explicit node runs unchanged.
 const unstable=(rapid||accelerated)&&depth>0&&principalScore>-99000&&partialScore<99000&&
    partialScore-principalScore<TEMPO;
 if(bestPartial&&!unstable&&(depth===0||bestPartial[0]!==chosen[0]&&partialScore> -99000)){
  chosen=bestPartial;score=partialScore;source='Biến sâu hơn';
 }
 if(!chosen.length){chosen=fallback;score=fallbackScore;source='Dự phòng';}
 // A deadline can interrupt even the immediate-win scan on a large formation.
 // In that case choose a legal complete turn before attempting any deeper work.
 if(!chosen.length){
  gen(root);
  const next=stack[1];
  for(let j=0;j<root.len;j++){
   const m=root.ms[j];if(!make(root,m,next))continue;
   if(next.avail&&m.p){end(next);if(next.winner!==-1||!safeEnd(next,root.side))continue;}
   const v=next.winner===2?0:next.winner>=0?(next.winner===root.side?MATE-1:-MATE+1):
    next.threat&(1<<next.side)?-MATE+2:-next.score;
   if(v>score){score=v;chosen=[m.id];}
  }
 }
 // The numeric tree omits flights intercepted before their destination.
 // Only at a stranded offline root, try to finish a turn using the full
 // rules instead of declaring defeat when one of these flights is legal.
 if(!chosen.length&&!limits.length){
  for(const actor of state.pieces){
   if(actor.type!=='J'||!M.allowedActor(state,actor))continue;
   const cargo=E.departureCargo(state.pieces,actor);
   if(cargo.length>4)continue;
   for(let mask=(1<<cargo.length)-1;mask>=0;mask--){
    const stayIds=cargo.filter((_,i)=>mask&(1<<i)).map(p=>p.id);
    for(const returnPlane of [false,true]){
     const a=M.legalActions(state,actor,{stayIds,returnPlane}).find(a=>a.loss?.kind==='shot-down');
     if(!a)continue;
     const next=M.applyAction(state,a);
     if(next.pending||next.turn===state.turn)continue;
     return {line:[a],pv:[a],score:null,depth,selDepth,nodes,qNodes,hitsTT,ms:now(),
       source:'Dự phòng · Chuyến bay bắt buộc',fallback:true};
    }
   }
  }
 }
 const moves=decode(chosen);
 if(!moves.line.length)throw Error('Không có lượt máy hợp lệ.');
 return {...moves,score,depth,selDepth,nodes,qNodes,hitsTT,ms:now(),source,fallback:source==='Dự phòng'};
}
const api={search,inspect};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else scope.KyVuong=api;
})(globalThis);
