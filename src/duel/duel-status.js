// State objects are immutable across moves. Test a full turn only once,
// including alternative passenger choices and both types of aircraft attack.
const DuelStatus=(()=>{
    'use strict';
    const E=typeof require==='function'?require('./engine.js'):CommanderEngine;
    const M=typeof require==='function'?require('./match.js'):CommanderMatch;
    const results=new WeakMap(),stops=new WeakMap();
    function hasMove(state){
        const {pieces}=state;
        for(const actor of pieces){
            if(!M.allowedActor(state,actor))continue;
            const cargo=E.departureCargo(pieces,actor);
            if(cargo.length>4)continue;
            for(let mask=0;mask<2**cargo.length;mask++){
                const stayIds=cargo.filter((p,i)=>mask&(1<<i)).map(p=>p.id);
                for(const returnPlane of actor.type==='J'?[true,false]:[false]){
                    for(const a of E.legal(pieces,actor,{returnPlane,stayIds})){
                        if(M.playable(state,a))return true;
                    }
                }
            }
        }
        return false;
    }
    function winner(state){
        if(!results.has(state)){
            let outcome=M.winner(state.pieces);
            if(!outcome&&!state.pending&&!hasMove(state))outcome=state.turn==='red'?'blue':'red';
            results.set(state,outcome);
        }
        return results.get(state);
    }
    function canFinish(state){
        if(!state.pending)return false;
        if(!stops.has(state)){
            try{M.finishTurn(state);stops.set(state,true);}catch{stops.set(state,false);}
        }
        return stops.get(state);
    }
    return {winner,canFinish};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DuelStatus;
