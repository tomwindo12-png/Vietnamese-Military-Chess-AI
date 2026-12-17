// One active search. Only Kỳ Vương keeps an idle worker between turns.
// Every search owns its own history, move ordering, stacks and score table.
const matchSearch=(()=>{
    'use strict';
    let idle=null,prediction=null;
    const recent=new Map(),opening=new Map();
    const stateKey=s=>JSON.stringify([s.turn,s.pending??null,s.pieces.map(p=>[
        p.id,p.type,p.team,p.x,p.y,!!p.hero,p.parentId??null,p.detachedFrom??null,!!p.ferryArrived
    ])]);
    // Keep piece order and the entire path. Even an identical board may
    // have a different repetition result after another sequence of turns.
    const keyOf=({ms,state,history})=>ms+'|'+[...history,state].map(stateKey).join('|');
    function loadOpening(){
        // Keep cached searches distinct by time even when their opening is shared.
        const budgets=[1000,1500,2000,3000,5000,10000,20000,30000];
        const initial={turn:'red',pending:null,pieces:CommanderEngine.initial()};
        function advance(state,line){
            const team=state.turn;
            for(const move of line){
                if(state.turn!==team)throw Error('Khai cuộc vượt quá một lượt.');
                state=move?CommanderMatch.applyAction(state,move):CommanderMatch.finishTurn(state);
            }
            if(state.pending||state.turn===team)throw Error('Khai cuộc chưa chốt lượt.');
            return state;
        }
        function register(prefix,info){
            let state=initial;
            const history=[];
            for(const line of prefix){history.push(state);state=advance(state,line);}
            advance(state,info.line);
            const data={...info,type:'done',ms:0,source:'Khai cuộc tính sẵn'};
            for(const ms of budgets)opening.set(keyOf({ms,state,history}),data);
        }
        const prefix=[];
        for(const info of KY_OPENING){
            register(prefix,info);
            prefix.push(info.line);
        }
        if(typeof KY_FAST_OPENING!=='undefined'){
            for(const {prefix,info} of KY_FAST_OPENING)register(prefix,info);
        }
    }
    try{loadOpening();}catch{opening.clear();}
    function remember(key,data){
        if(!key||data.fallback||data.type!=='done')return;
        if(recent.size>=12)recent.delete(recent.keys().next().value);
        recent.set(key,data);
    }
    function cached(key){
        const result=recent.get(key);
        return result?{...result,ms:0,source:'Kết quả đã tính'}:opening.get(key);
    }
    function start(file,input,key,receive){
        const reuse=file==='bot-worker.js';
        const w=(reuse&&idle)||window.duelWorker(file);
        if(reuse)idle=null;
        const job={key,receive,active:true,cancel(){
            job.receive=null;
            if(job.active)w.terminate();
            job.active=false;
        }};
        function notify(data){
            if(!job.active)return;
            if(data.type==='info'){job.receive?.(data);return;}
            job.active=false;
            w.onmessage=w.onerror=w.onmessageerror=null;
            if(reuse&&data.type==='done'){
                idle=w;
                remember(key,data);
            }else w.terminate();
            if(prediction===job)prediction=null;
            job.receive?.(data);
        }
        w.onmessage=ev=>notify(ev.data);
        w.onerror=w.onmessageerror=()=>notify({type:'error',message:'Lỗi khi tính nước. Bạn có thể thử lại hoặc đi lại.'});
        try{w.postMessage(input);}catch(err){job.cancel();throw err;}
        return job;
    }
    function cancelPrediction(){
        prediction?.cancel();prediction=null;
    }
    function run(file,input,receive){
        const key=file==='bot-worker.js'&&input.fast?keyOf(input):null;
        if(prediction&&prediction.key===key){
            const job=prediction;
            prediction=null;
            job.receive=data=>receive(data.type==='done'?{...data,source:'Tính trước trong lượt của bạn'}:data);
            return job;
        }
        cancelPrediction();
        const hit=key&&cached(key);
        if(hit){
            let active=true;
            queueMicrotask(()=>{if(active)receive(hit);});
            return {cancel(){active=false;}};
        }
        return start(file,input,key,receive);
    }
    function ponder(input){
        cancelPrediction();
        if(!input.fast||document.hidden)return;
        const key=keyOf(input);
        if(!cached(key))prediction=start('bot-worker.js',input,key,null);
    }
    function shutdown(){
        cancelPrediction();idle?.terminate();idle=null;
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelPrediction();});
    return {run,ponder,cancelPrediction,shutdown};
})();
