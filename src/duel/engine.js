(function(scope){
const units={I:{name:'Bộ Binh',rule:'Đi và ăn ngang hoặc dọc 1 đoạn.',note:'Có thể vượt sông sâu.',page:'8'},E:{name:'Công Binh',rule:'Đi và ăn ngang hoặc dọc 1 đoạn.',note:'Có thể vượt sông sâu và giúp phương tiện qua sông.',page:'8, 12'},G:{name:'Cao Xạ',rule:'Đi và ăn ngang hoặc dọc 1 đoạn.',note:'Vành đai hỏa lực chống Máy Bay: 1 đoạn.',page:'9, 13'},M:{name:'Dân Quân',rule:'Đi và ăn ngang, dọc hoặc chéo 1 đoạn.',note:'Có thể vượt sông sâu.',page:'9'},T:{name:'Xe Tăng',rule:'Đi và ăn ngang hoặc dọc 1–2 đoạn.',note:'Chở được 1 Tư Lệnh, Bộ Binh hoặc Dân Quân.',page:'9, 16'},A:{name:'Pháo Binh',rule:'Đi và ăn ngang, dọc hoặc chéo 1–3 đoạn.',note:'Khi ăn có thể vượt quân chắn. Đi thường cần đường trống.',page:'10'},R:{name:'Tên Lửa',rule:'Đi và ăn ngang, dọc 1–2 đoạn; chéo 1 đoạn.',note:'Vành đai chống Máy Bay: thẳng 2 đoạn, chéo 1 đoạn.',page:'10, 13'},J:{name:'Máy Bay',rule:'Đi và ăn ngang, dọc hoặc chéo 1–4 đoạn; được vượt quân chắn.',note:'Không đứng riêng ngoài khơi; có thể lên tàu ta và tấn công tàu địch. Khi quay về, đón lại quân đã chọn ở lại. Ăn Máy Bay phải thế chỗ.',page:'10, 13–14'},N:{name:'Tàu Chiến',rule:'Đi ngang, dọc hoặc chéo 1–4 đoạn trên đường nước; tự chọn vũ khí khi ăn quân.',note:'Pháo Hạm 1–3 đoạn, ăn vượt quân chắn. Tên Lửa Hạm 1–4 đoạn chỉ đánh tàu, bị tàu khác chặn; nếu vướng đất liền/ngầm thì bắn tại chỗ, không thế chỗ. Đi thường không xuyên tàu khác.',page:'10–11, 17'},C:{name:'Tư Lệnh',rule:'Đi dọc ngang khi đường trống, chỉ ăn quân sát cạnh.',note:'Không được để hai Tư lệnh đối mặt. Khi đi bộ, không đi xuyên qua điểm đối mặt. Sở chỉ huy thường bảo vệ Tư lệnh bên trong.',page:'11'},H:{name:'Sở Chỉ Huy',rule:'Đứng yên, không đi và không ăn quân.',note:'Chỉ Tư Lệnh cùng bên được vào.',page:'11'}};
function initial(){const base=[['C',6,0],['N',1,1],['N',2,3],['J',4,1],['J',8,1],['H',5,1],['H',7,1],['A',3,2],['A',9,2],['R',6,2],['G',4,3],['G',8,3],['T',5,3],['T',7,3],['I',2,4],['I',10,4],['E',3,4],['E',9,4],['M',6,4]];return ['red','blue'].flatMap(team=>base.map(([type,x,y],i)=>({id:team+'-'+i,team,type,x,y:team==='red'?y:11-y,hero:false,parentId:null})));}
const xy=(x,y)=>({left:(x+.5)/11*100,top:(11-y+.5)/12*100});
const coord=p=>`(${p.y}; ${p.x})`;
const clone=v=>JSON.parse(JSON.stringify(v));
const inside=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<11&&y>=0&&y<12;
const at=(pieces,x,y)=>pieces.filter(q=>q.x===x&&q.y===y);
function descendants(pieces,id){let ids=new Set([id]);let change=true;while(change){change=false;for(const p of pieces)if(p.parentId&&ids.has(p.parentId)&&!ids.has(p.id)){ids.add(p.id);change=true;}}return pieces.filter(p=>ids.has(p.id));}
function range(p,weapon='R',capture=false){let straight=1,diagonal=0;if(['M'].includes(p.type))diagonal=1;if(p.type==='T')straight=2;if(p.type==='A'){straight=3;diagonal=3;}if(p.type==='R'){straight=2;diagonal=1;}if(p.type==='J'){straight=4;diagonal=4;}if(p.type==='N'){straight=weapon==='G'?1:weapon==='R'?4:3;diagonal=weapon==='G'?0:straight;}if(p.type==='C')straight=capture?1:11;if(p.type==='H')straight=0;if(isHero(p)){if(p.type==='H')straight=2;else straight++;diagonal=diagonal?diagonal+1:straight;}return {straight,diagonal};}
function vector(p,x,y,r){const dx=Math.abs(x-p.x),dy=Math.abs(y-p.y);return dx+dy>0&&((dx===0||dy===0)&&Math.max(dx,dy)<=r.straight||dx===dy&&dx<=r.diagonal);}
function ray(p,x,y){const n=Math.max(Math.abs(x-p.x),Math.abs(y-p.y));return Array.from({length:n},(_,i)=>({x:p.x+(x-p.x)*(i+1)/n,y:p.y+(y-p.y)*(i+1)/n}));}
// Web 1.6, arts. 4.6 and 10. A ship (including its passengers) screens
// on a river mouth only for a line running across the river.
function landScreen(pieces,x,y,dy){
 const stack=at(pieces,x,y);
 if(!stack.length)return false;
 if(!stack.some(q=>q.type==='N'))return true;
 return dy!==0&&(x===3||x===4)&&(y===5||y===6);
}
function blocked(pieces,p,x,y){
 return ray(p,x,y).slice(0,-1).some(v=>landScreen(pieces,v.x,v.y,y-p.y));
}
function commandersFacing(pieces){
 const red=pieces.find(p=>p.type==='C'&&p.team==='red');
 const blue=pieces.find(p=>p.type==='C'&&p.team==='blue');
 return !!red&&!!blue&&(red.x===blue.x||red.y===blue.y)&&!blocked(pieces,red,blue.x,blue.y);
}
function commanderFaceCapture(){return false;}
// A walking Commander must not skip a forbidden confrontation by selecting
// a destination beyond it. Check EVERY traversed intersection with the
// Commander dismounted there; the final board is handled by action() below.
// Transport is intentionally different: moving a carrier with its Commander
// aboard is not treated as the Commander walking along the carrier's route.
function commanderWalkCrossesFacing(pieces,p,x,y){
 if(!p||p.type!=='C')return false;
 return ray(p,x,y).slice(0,-1).some(point=>{
  const intermediate=pieces.map(q=>q.id===p.id?{...q,x:point.x,y:point.y,parentId:null}:q);
  return commandersFacing(intermediate);
 });
}
function coastalLanding(x,y){return x===2&&y>=0&&y<=11;}
function water(x,y){return x<=2||(x<=4&&y>=5&&y<=6);}
function groundedPlane(x,y){return x>=2;}
function waterPath(p,x,y){const n=Math.max(Math.abs(x-p.x),Math.abs(y-p.y))*8;for(let i=1;i<=n;i++)if(!water(p.x+(x-p.x)*i/n,p.y+(y-p.y)*i/n))return false;return true;}
function crossesRiver(p,x,y){if((p.y<=5&&y>=6)||(p.y>=6&&y<=5)){const crossX=p.x+(x-p.x)*(5.5-p.y)/(y-p.y);return Math.abs(crossX-5)>.3&&Math.abs(crossX-7)>.3;}return false;}
function aaSources(pieces,p){return pieces.filter(q=>q.team!==p.team&&['G','R','N'].includes(q.type));}
// One radius definition for engine geometry and the visible SVG circles.
function aaRadius(p){return !p||!['G','R','N'].includes(p.type)?0:(p.type==='R'?2:1)+(isHero(p)?1:0);}
function aaAt(pieces,p,x,y){return aaSources(pieces,p).filter(q=>{const radius=aaRadius(q);return (x-q.x)**2+(y-q.y)**2<=radius**2+1e-9;});}
function aaLoss(pieces,p,x,y,target){
 if(p.type!=='J'||isHero(p))return null;
 // Arts. 9.1–9.5 measure coverage at intersections, excluding the origin.
 // Every zone crossed must cover the target for a successful exchange.
 const targetZones=new Set(target?aaAt(pieces,p,x,y).map(q=>q.id):[]);
 for(const point of ray(p,x,y)){
  if(aaAt(pieces,p,point.x,point.y).some(q=>!targetZones.has(q.id)))
   return {kind:'shot-down',x:point.x,y:point.y};
 }
 return targetZones.size?{kind:'suicide',x,y}:null;
}
// Arts. 2.3 and 8.8 include the entire river bank, even next to a ford.
const ferryBank=p=>p.x>=2&&[5,6].includes(p.y);
function cargoFits(carrier,cargo,options={}){const infantry=['C','I','M'];
if(carrier.type==='H')return !isHero(carrier)&&cargo.length===1&&cargo[0].type==='C';
if(carrier.type==='T')return cargo.length===1&&infantry.includes(cargo[0].type);
if(carrier.type==='J')return cargo.length<=2&&cargo.every(q=>q.type==='T'||infantry.includes(q.type))&&cargo.filter(q=>q.type==='T').length<=1;
if(carrier.type==='N')return cargo.length<=2&&cargo.every(q=>['J','T',...infantry].includes(q.type))&&cargo.filter(q=>q.type==='J').length<=1;
if(carrier.type==='E'&&options.ferry)return ferryBank(carrier)&&cargo.length===1&&['G','A','R'].includes(cargo[0].type);
return false;
}
function canBoard(pieces,passenger,carrier,options={}){
if(passenger.id===carrier.id||passenger.team!==carrier.team||descendants(pieces,passenger.id).some(q=>q.id===carrier.id))return false;
// Check the proposed parent, without modifying either the source or target.
const incoming=[{...passenger,parentId:carrier.id},...descendants(pieces,passenger.id).filter(q=>q.id!==passenger.id)],incomingIds=new Set(incoming.map(q=>q.id)),seen=new Set();
for(let parent=carrier;parent;parent=pieces.find(q=>q.id===parent.parentId)){
if(seen.has(parent.id))return false;seen.add(parent.id);
const cargo=[...descendants(pieces,parent.id).filter(q=>q.id!==parent.id&&!incomingIds.has(q.id)),...incoming];if(!cargoFits(parent,cargo,options))return false;
}
return true;
}


// Preview pickup after the actor has departed from its old carrier. In
// particular a Tank leaving a Navy must not be constrained by that old Navy.
// Pickup consumes the whole destination formation: never take a nested rider
// and leave a second independent carrier underneath the arriving formation.
function pickupAction(pieces,p,occupants,extra={}){
 const destination=occupants[0];if(!destination)return null;
 const movingIds=new Set(descendants(pieces,p.id).map(q=>q.id));
 // Capacity and ferry-bank rules apply where the carrier arrives to pick up
 // its passenger. Copy only the moving family; never mutate the live board.
 const preview=pieces.map(q=>{
  if(!movingIds.has(q.id))return q;
  const arriving={...q,x:destination.x,y:destination.y};
  if(q.id===p.id){arriving.parentId=null;delete arriving.detachedFrom;}
  return arriving;
 });
 const actor=preview.find(q=>q.id===p.id),family=descendants(preview,p.id);
 const receivers=[actor];
 // A Navy carrying a Tank receives the extra rider on that Tank, not directly
 // on the Navy. Tank's own capacity and the Navy's total capacity both apply.
 if(actor.type==='N')receivers.push(...family.filter(q=>q.type==='T'&&q.parentId===actor.id));
 const roots=occupants.filter(q=>q.team===p.team&&!q.parentId&&!q.detachedFrom);
 for(const passenger of roots){
  const incoming=new Set(descendants(preview,passenger.id).map(q=>q.id));
  if(occupants.some(q=>!incoming.has(q.id)))continue;
  for(const receiver of receivers){
   if(canBoard(preview,passenger,receiver,{ferry:true}))return {kind:'pickup',x:passenger.x,y:passenger.y,actorId:p.id,carrierId:receiver.id,passengerId:passenger.id,...extra};
  }
 }
 return null;
}

// A selected carrier can take a compatible sibling passenger when leaving:
// Jet -> (Tank, light rider), or Navy -> (Jet, Tank / light rider).
// Flat and already-nested formations must offer the same follow/stay choice.
// This is only a departure preview: selection and toggling never change the
// saved formation. Existing capacity checks still apply to every ancestor.
function departurePieces(pieces,p){
 if(!p||!p.parentId)return pieces;
 const carrier=pieces.find(q=>q.id===p.parentId);
 if(!carrier||carrier.team!==p.team||carrier.x!==p.x||carrier.y!==p.y)return pieces;
 const riderTypes=p.type==='T'&&['J','N'].includes(carrier.type)?['C','I','M']:
  p.type==='J'&&carrier.type==='N'?['T','C','I','M']:null;
 if(!riderTypes)return pieces;
 const riders=pieces.filter(q=>q.parentId===carrier.id&&q.team===p.team&&q.x===p.x&&q.y===p.y&&riderTypes.includes(q.type));
 if(riders.length!==1||!canBoard(pieces,riders[0],p,{ferry:true}))return pieces;
 const riderId=riders[0].id;
 return pieces.map(q=>{if(q.id!==riderId)return q;const rider={...q,parentId:p.id};delete rider.detachedFrom;return rider;});
}
function departureCargo(pieces,p){
 return p?descendants(departurePieces(pieces,p),p.id).filter(q=>q.id!==p.id):[];
}

// A stay selection is a per-piece, per-action plan, not a mutation of the board.
// Preserve links inside each half and promote a child to the nearest compatible
// remaining ancestor when its old carrier belongs to the other half.
function prepareDeparture(pieces,p,stayIds=[]){
 const failure=error=>({pieces,movingIds:[],stayIds:[],error});
 if(!p||!Array.isArray(stayIds))return failure('Lựa chọn ở lại không hợp lệ.');
 const prepared=departurePieces(pieces,p),family=descendants(prepared,p.id),familyIds=new Set(family.map(q=>q.id));
 const staying=new Set(stayIds);
 // Art. 11.4: a promoted HQ can leave its resident behind but cannot take it.
 if(p.type==='H'&&isHero(p))for(const q of family)if(q.type==='C')staying.add(q.id);
 if([...staying].some(id=>typeof id!=='string'||id===p.id||!familyIds.has(id)))return failure('Chỉ chọn ở lại cho quân mà phương tiện đang chở.');
 const movingIds=family.filter(q=>!staying.has(q.id)).map(q=>q.id);
 if(!staying.size)return {pieces:prepared,movingIds,stayIds:[],error:null};
 const next=clone(prepared),original=new Map(prepared.map(q=>[q.id,q])),byId=new Map(next.map(q=>[q.id,q])),moving=new Set(movingIds);
 for(const old of family){
  const q=byId.get(old.id);delete q.detachedFrom;
  if(q.id===p.id){q.parentId=null;continue;}
  const isMoving=moving.has(q.id);let parent=original.get(old.parentId);
  while(parent&&moving.has(parent.id)!==isMoving)parent=original.get(parent.parentId);
  q.parentId=parent?.id||null;
 }
 // Two selected siblings (e.g. Tank + Infantry carried directly by a Jet)
 // must remain a valid smaller formation rather than two overlapping roots.
 const stationary=next.filter(q=>!moving.has(q.id));
 const root=q=>{let v=q;const seen=new Set();while(v.parentId&&!seen.has(v.id)){seen.add(v.id);v=byId.get(v.parentId)||v;if(seen.has(v.id))break;}return v;};
 let roots=[...new Map([...staying].map(id=>{const q=root(byId.get(id));return [q.id,q];})).values()];
 const rank={N:0,J:1,T:2,E:3,H:4};
 roots.sort((a,b)=>(rank[a.type]??9)-(rank[b.type]??9));
 for(const carrier of roots){
  if(carrier.parentId)continue;
  for(const passenger of roots){
   if(passenger.id===carrier.id||passenger.parentId)continue;
   if(canBoard(stationary,passenger,carrier,{ferry:true}))passenger.parentId=carrier.id;
  }
 }
 roots=roots.filter(q=>!q.parentId);
 if(roots.length>1)return failure('Các quân ở lại chưa tạo được tổ hợp hợp lệ tại cùng vị trí.');
 for(const q of next){
  if(q.parentId&&(familyIds.has(q.id)||familyIds.has(q.parentId))){
   const parent=byId.get(q.parentId);
   if(!parent||!canBoard(next,q,parent,{ferry:true}))return failure('Cách chia tổ hợp này vượt khả năng chở quân.');
  }
 }
 if(p.x<2&&[...staying].some(id=>root(byId.get(id)).type!=='N'))return failure('Không thể để quân ở lại ngoài khơi khi không còn Tàu Chiến chở, kể cả Máy Bay.');
 return {pieces:next,movingIds,stayIds:[...staying],error:null};
}
function navalSupport(pieces,p){
 const seen=new Set();let q=p;
 while(q&&!seen.has(q.id)){if(q.type==='N')return true;seen.add(q.id);q=pieces.find(v=>v.id===q.parentId);}
 return false;
}
// Art. 7.3–7.4 distinguish land targets and ships, also at mixed points.
function shipBlocked(pieces,p,x,y){
 return ray(p,x,y).slice(0,-1).some(v=>at(pieces,v.x,v.y).some(q=>q.type==='N'));
}
function warshipAction(pieces,p,x,y,occupants,target,ally){
 const waterRoute=waterPath(p,x,y);
 if(target){
  const screen=shipBlocked(pieces,p,x,y),ship=target.type==='N';
  const weapon=ship?'R':'A';
  if((ship&&screen)||!vector(p,x,y,range(p,weapon,true)))return null;
  const replace=waterRoute&&!screen&&!protectedHQ(pieces,target);
  return {kind:replace?'capture':'fire',x,y,actorId:p.id,targetId:target.id,loss:null,weapon};
 }
 // Empty destinations and pickups use sailing rules, never the shell's jump.
 if(!vector(p,x,y,range(p,'R',false))||!waterRoute||shipBlocked(pieces,p,x,y))return null;
 if(ally){
  const allies=occupants.filter(q=>q.team===p.team),carrier=allies.find(q=>canBoard(pieces,p,q,{ferry:true}));
  if(carrier)return {kind:'board',x,y,actorId:p.id,carrierId:carrier.id,passengerId:p.id,loss:null,weapon:'R'};
  return pickupAction(pieces,p,occupants,{loss:null,weapon:'R'});
 }
 return {kind:'move',x,y,actorId:p.id,targetId:null,loss:null,weapon:'R'};
}
function baseAction(pieces,p,x,y,options={}){
 if(!p||!inside(x,y)||(p.x===x&&p.y===y))return null;
 const weapon='R',occupants=at(pieces,x,y);
 const primaryTarget=occupants.find(q=>q.team!==p.team&&!q.parentId)||occupants.find(q=>q.team!==p.team);
 const ally=occupants.find(q=>q.team===p.team&&!q.parentId)||occupants.find(q=>q.team===p.team);
 if(p.type==='N')return warshipAction(pieces,p,x,y,occupants,primaryTarget,ally);
 const target=primaryTarget,capture=!!target;
 const valid=vector(p,x,y,range(p,weapon,capture));
 if(!valid)return null;const jumps=p.type==='J'||capture&&p.type==='A';if(!jumps&&blocked(pieces,p,x,y))return null;
const cargo=pieces.filter(q=>q.parentId===p.id);
// ferryArrived records a completed crossing, not a one-way travel lock.
if(p.type==='E'&&cargo.length){if(!ferryBank(p)||x!==p.x||y!==11-p.y||occupants.length)return null;return {kind:'ferry',x,y,actorId:p.id,targetId:null,loss:null,weapon};}
if(ally){
if(['G','A','R'].includes(p.type)&&crossesRiver(p,x,y))return null;
const loss=aaLoss(pieces,p,x,y,null);
const allies=occupants.filter(q=>q.team===p.team),carrier=allies.find(q=>canBoard(pieces,p,q,{ferry:true}));
if(carrier&&(x>=2||navalSupport(pieces,carrier)))return {kind:'board',x,y,actorId:p.id,carrierId:carrier.id,passengerId:p.id,loss};
if(x<2)return null;
return pickupAction(pieces,p,occupants,{loss});}
if(p.type==='H'&&!isHero(p))return null;
if(p.type==='J'&&x<2&&!capture)return null;
let kind=capture?'capture':'move';
if(x<2&&p.type!=='J'){if(!capture||p.type==='C')return null;kind='fire';}
if(!capture&&['G','A','R'].includes(p.type)&&crossesRiver(p,x,y))return null;
const loss=aaLoss(pieces,p,x,y,target);
const shield=protectedHQ(pieces,target);
if(shield&&p.type!=='J')kind='fire';
if(p.type==='J'&&capture&&!loss){
 const enemyJet=occupants.some(q=>q.team!==p.team&&q.type==='J');
 if(shield||x<2||(options.returnPlane&&!enemyJet))kind='return';
}
if(p.type==='J'&&x<2&&kind!=='return'&&!loss)return null;
return {kind,x,y,actorId:p.id,targetId:target?.id||null,loss,weapon};}

function protectedHQ(pieces,target){
 return target?.type==='H'&&!isHero(target)&&pieces.some(q=>q.type==='C'&&q.parentId===target.id);
}
function action(pieces,p,x,y,options={}){
 const plan=prepareDeparture(pieces,p,options.stayIds||[]);
 if(plan.error)return null;
 const actor=plan.pieces.find(q=>q.id===p.id);
 let a=baseAction(plan.pieces,actor,x,y,options);
 if(!a)return null;
 // Stationary fire never makes the carrier leave. It must not unload cargo
 // merely because a stay choice was pending for a future departure.
 if(a.kind==='fire')a=baseAction(pieces,p,x,y,options);
 else if(plan.stayIds.length)a.stayIds=plan.stayIds;
 if(!a)return null;
 // A Commander travelling on foot must not walk THROUGH a point which
 // directly faces the opposing Commander, even if the destination is safe.
 // Check after resolving the chosen departure plan (e.g. disembarking).
 if(commanderWalkCrossesFacing(plan.pieces,actor,x,y))return null;
 // Art. 10.1: the entire travelling group is absent during a round trip.
 if(a.kind==='return'&&commandersFacing(plan.pieces.filter(q=>!plan.movingIds.includes(q.id))))return null;
 // Only an aligned pair or a moving Commander can possibly expose a line.
 const kings=pieces.filter(q=>q.type==='C');
 if(kings.length===2&&(kings[0].x===kings[1].x||kings[0].y===kings[1].y||
    kings.some(q=>plan.movingIds.includes(q.id)))){
  if(commandersFacing(execute(pieces,a).pieces))return null;
 }
 return a;
}
function legal(pieces,p,options){let result=[];for(let y=0;y<12;y++)for(let x=0;x<11;x++){const a=action(pieces,p,x,y,options);if(a)result.push(a);}return result;}
function cleanRelations(pieces){for(const q of pieces){if(q.detachedFrom){const former=pieces.find(v=>v.id===q.detachedFrom);if(!former||former.x!==q.x||former.y!==q.y)delete q.detachedFrom;}if(q.type==='E'&&!pieces.some(v=>v.parentId===q.id))delete q.ferryArrived;}return pieces;}
function execute(pieces,a){const actor=pieces.find(q=>q.id===a.actorId);if(!actor)throw new Error('Không tìm thấy quân nguồn.');const plan=a.kind==='fire'?{pieces}:prepareDeparture(pieces,actor,a.stayIds||[]);if(plan.error)throw new Error(plan.error);const next=clone(plan.pieces),p=next.find(q=>q.id===a.actorId);let removed=[];const start={x:p.x,y:p.y};if(a.loss?.kind==='shot-down'){removed=descendants(next,p.id).map(q=>q.id);return {pieces:cleanRelations(next.filter(q=>!removed.includes(q.id))),removed,start};}
if(a.targetId){
 const target=next.find(q=>q.id===a.targetId);
 if(protectedHQ(next,target)){
  // Art. 10.6: the HQ absorbs the hit. The Commander stays and is exposed.
  removed=[target.id];
  for(const q of next)if(q.parentId===target.id){q.parentId=null;delete q.detachedFrom;}
 }else if(target){
  removed=next.filter(q=>q.team===target.team&&q.x===target.x&&q.y===target.y).map(q=>q.id);
 }
}
let survivors=next.filter(q=>!removed.includes(q.id));if(a.kind==='board'){p.parentId=a.carrierId;delete p.detachedFrom;for(const q of descendants(survivors,p.id)){q.x=a.x;q.y=a.y;}}
else if(a.kind==='pickup'){
 p.parentId=null;delete p.detachedFrom;
 const moving=descendants(survivors,p.id),receiver=moving.find(q=>q.id===(a.carrierId||p.id)),passenger=survivors.find(q=>q.id===a.passengerId);
 if(!receiver||!passenger)throw new Error('Không tìm thấy phương tiện hoặc quân cần đón.');
 for(const q of moving){q.x=a.x;q.y=a.y;}
 passenger.parentId=receiver.id;delete passenger.detachedFrom;
}
else if(!['fire','return'].includes(a.kind)){p.parentId=null;delete p.detachedFrom;for(const q of descendants(survivors,p.id)){q.x=a.x;q.y=a.y;}if(a.kind==='ferry')p.ferryArrived=true;}
else if(a.kind==='return'&&!a.loss){
 // A successful return re-collects the selected stayers and restores their
 // original nesting. Also land back on the original friendly ship, if any.
 for(const q of survivors){const old=pieces.find(v=>v.id===q.id);if(!old||old.x!==start.x||old.y!==start.y)continue;
  q.parentId=old.parentId||null;
  if(old.detachedFrom)q.detachedFrom=old.detachedFrom;else delete q.detachedFrom;
 }
}

if(a.loss?.kind==='suicide'){const ids=descendants(survivors,p.id).map(q=>q.id);removed.push(...ids);survivors=survivors.filter(q=>!ids.includes(q.id));}
cleanRelations(survivors);
return {pieces:survivors,removed,start};}
function validate(data){if(!data||data.format!=='vmc-scene'||data.version!==1||!Array.isArray(data.pieces)||data.pieces.length>132)throw new Error('Tệp không đúng định dạng thế cờ.');const ids=new Set();for(const p of data.pieces){if(!p||typeof p.id!=='string'||!p.id.length||p.id.length>80||ids.has(p.id)||!Object.hasOwn(units,p.type)||!['red','blue'].includes(p.team)||!inside(p.x,p.y))throw new Error('Dữ liệu quân cờ không hợp lệ.');ids.add(p.id);p.hero=p.type!=='C'&&!!p.hero;p.parentId=p.parentId||null;}
for(const p of data.pieces){if(p.parentId){const parent=data.pieces.find(q=>q.id===p.parentId);if(!parent||parent.team!==p.team||parent.x!==p.x||parent.y!==p.y||parent.id===p.id)throw new Error('Tổ hợp quân không hợp lệ.');let seen=new Set([p.id]),cur=parent;while(cur){if(seen.has(cur.id))throw new Error('Tổ hợp quân bị vòng lặp.');seen.add(cur.id);cur=data.pieces.find(q=>q.id===cur.parentId);}if(!(parent.type==='H'&&parent.hero&&p.type==='C')&&!canBoard(data.pieces,p,parent,{ferry:true}))throw new Error('Quân được chở hoặc sức chở không đúng luật.');}
if(p.detachedFrom){const former=data.pieces.find(q=>q.id===p.detachedFrom);if(p.parentId||!former||former.team!==p.team||former.x!==p.x||former.y!==p.y||!canBoard([p,former],p,former,{ferry:true}))throw new Error('Quân đã tách tại chỗ không hợp lệ.');}
if(p.ferryArrived&&(p.type!=='E'||!ferryBank(p)||!data.pieces.some(q=>q.parentId===p.id)))throw new Error('Cặp Công Binh qua sông không hợp lệ.');
const peers=data.pieces.filter(q=>q.x===p.x&&q.y===p.y);if(peers.some(q=>q.team!==p.team)||peers.filter(q=>!q.parentId&&!q.detachedFrom).length>1)throw new Error('Có quân bị trùng vị trí.');}
return clone(data.pieces);}

// Hero rules combine Vietnamese manual pp. 17-18 with the user's explicit
// app rules. No score system, extra carrying capacity, or repeated upgrades.
function isHero(p){return !!p&&p.type!=='C'&&!!p.hero;}
function unitInfo(p){
 const unit=units[p?.type||'C'];
 if(!p)return {...unit};
 const info={...unit};
 if(!isHero(p)){
  if(p.type==='G')info.note='Vùng phòng không hình tròn bán kính 1 đoạn.';
  if(p.type==='R')info.note='Vùng phòng không hình tròn bán kính 2 đoạn; chéo 45° tới 1 đoạn.';
  if(p.type==='C')info.note+=' Không có trạng thái Anh hùng.';
  return info;
 }
 const rules={
  I:'Đi và ăn ngang, dọc hoặc chéo 1–2 đoạn.',
  E:'Đi và ăn ngang, dọc hoặc chéo 1–2 đoạn.',
  G:'Đi và ăn ngang, dọc hoặc chéo 1–2 đoạn.',
  M:'Đi và ăn ngang, dọc hoặc chéo 1–2 đoạn.',
  T:'Đi và ăn ngang, dọc hoặc chéo 1–3 đoạn.',
  A:'Đi và ăn ngang, dọc hoặc chéo 1–4 đoạn.',
  R:'Đi và ăn ngang, dọc 1–3 đoạn; chéo 1–2 đoạn.',
  J:'Đi và ăn ngang, dọc hoặc chéo 1–5 đoạn; được vượt quân chắn.',
  N:'Đi ngang, dọc hoặc chéo 1–5 đoạn trên đường nước; tự chọn vũ khí khi ăn quân.',
  H:'Đi và ăn ngang, dọc hoặc chéo 1–2 đoạn; không vượt quân chắn.'
 };
 const notes={
  I:'Có thể vượt sông sâu. Không đi hoặc ăn xuyên quân chắn.',
  E:'Có thể vượt sông sâu. Khi cõng quân nặng, chỉ qua lại hai bờ tại cùng cột, điểm đến trống. Chọn “Ở lại” để đi riêng.',
  G:'Vùng phòng không hình tròn bán kính 2 đoạn: ngang/dọc 2, chéo 45° tới 1 đoạn, tính cả các điểm lệch hướng nằm trong vòng tròn.',
  M:'Có thể vượt sông sâu. Không đi hoặc ăn xuyên quân chắn.',
  T:'Vẫn chở tối đa 1 Tư Lệnh, Bộ Binh hoặc Dân Quân. Không tăng sức chở khi được phong.',
  A:'Khi ăn được vượt quân chắn. Đi thường cần đường trống. Vẫn phải tuân thủ quy tắc vượt sông.',
  R:'Vùng phòng không hình tròn bán kính 3 đoạn: ngang/dọc 3, chéo 45° tới 2 đoạn, tính cả các điểm lệch hướng nằm trong vòng tròn.',
  J:'Miễn mọi vành đai phòng không, kể cả của tàu và quân Anh hùng; vẫn bị ăn trực tiếp. Đánh tàu ngoài khơi bắt buộc quay về, không đứng riêng trên biển. Vẫn đón lại quân ở lại khi quay về.',
  N:'Pháo Hạm 1–4 đoạn, ăn vượt quân chắn; Tên Lửa Hạm 1–5 đoạn chỉ đánh tàu, bị tàu khác chặn. Đường nước trống thì thế chỗ. Vướng tàu hoặc đất liền thì Pháo hoặc Tên Lửa Hạm bắn tại chỗ theo tầm riêng. Phòng không hình tròn bán kính 2 đoạn. Sức chở không đổi.',
  H:'Đi như Bộ binh Anh hùng. Sở rời đi một mình, để Tư lệnh lại. Không còn che chắn hoặc nhận thêm Tư lệnh.'
 };
 info.rule=rules[p.type]||unit.rule;info.note=notes[p.type]||unit.note;
 return info;
}
// Find a real capture using the unpromoted unit's existing powers, independent
// of the UI's current cargo/return selection. A suicidal capture counts, a Jet
// shot down before reaching the Commander does not. Capturing a carrier that
// contains the Commander counts too. Never recursively promote in execute().
function inCheck(pieces,team){
 const c=pieces.find(q=>q.team===team&&q.type==='C');
 return !!c&&pieces.some(p=>p.team!==team&&checkingCapture(pieces,p,c));
}
function checkingCapture(pieces,p,commander){
 if(!p||!commander||p.team===commander.team)return false;
 if(commander.parentId&&protectedHQ(pieces,pieces.find(q=>q.id===commander.parentId)))return false;
 const r=range(p,p.type==='N'&&at(pieces,commander.x,commander.y).every(q=>q.type!=='N')?'A':'R',true);
 if(!vector(p,commander.x,commander.y,r))return false;
 const cargo=departureCargo(pieces,p);
 for(let mask=0;mask<2**cargo.length;mask++){
  const stayIds=cargo.filter((_,i)=>mask&(2**i)).map(q=>q.id);
  const a=action(pieces,p,commander.x,commander.y,{returnPlane:false,stayIds});
  if(!a||!a.targetId||a.loss?.kind==='shot-down')continue;
  const outcome=execute(pieces,a);
  if(outcome.removed.includes(commander.id))return true;
 }
 return false;
}
// Pure, simultaneous, single-pass promotion. Candidates all see the same board
// before this resolution, not the bonus of a hero just promoted in this pass.
// UI calls this only at committed game boundaries, never selection/animation.
function resolveHeroes(pieces,checkingTeam=null){
 const next=clone(pieces);
 for(const q of next)if(q.type==='C')q.hero=false;
 const candidates=new Map(),commanders=next.filter(q=>q.type==='C');
 const add=(q,reason)=>{if(q.type!=='C'&&!isHero(q)&&!candidates.has(q.id))candidates.set(q.id,{id:q.id,reason});};
 for(const p of next){
  if(p.type==='C'||isHero(p)||(checkingTeam&&p.team!==checkingTeam))continue;
  for(const commander of commanders){
   if(commander.team!==p.team&&checkingCapture(next,p,commander)){add(p,'check');break;}
  }
 }
 for(const team of ['red','blue']){
  const own=next.filter(q=>q.team===team);
  if(!own.some(q=>q.type==='C'))continue;
  const defenders=own.filter(q=>!['C','H'].includes(q.type));
  if(defenders.length===1)add(defenders[0],'last-defender');
  if(defenders.length===0){
   const headquarters=own.filter(q=>q.type==='H');
   // Exactly ONE HQ. Two surviving HQs must not be automatically promoted.
   if(headquarters.length===1)add(headquarters[0],'last-headquarters');
  }
 }
 for(const q of next)if(candidates.has(q.id))q.hero=true;
 return {pieces:next,promotions:[...candidates.values()]};
}

scope.CommanderEngine={units,initial,xy,coord,clone,inside,at,descendants,range,vector,blocked,commandersFacing,commanderFaceCapture,commanderWalkCrossesFacing,coastalLanding,groundedPlane,water,waterPath,crossesRiver,aaAt,aaRadius,isHero,unitInfo,resolveHeroes,inCheck,checkingCapture,canBoard,departureCargo,prepareDeparture,action,legal,execute,validate};
if(typeof module!=='undefined'&&module.exports)module.exports=scope.CommanderEngine;
})(typeof window!=='undefined'?window:globalThis);
