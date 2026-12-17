// Only Kỳ Vương plays new turns. Older seat IDs are accepted on import.
const DuelTime = (() => {
    'use strict';
    const choices = Object.freeze([500,1000,1500,2000,3000,5000,10000,20000,30000]);
    const defaultMs = 2000;
    const supported = id => ['kyvuong','easy','medium','sharp','sharpjs'].includes(id);
    const seat = ms => ({engine:'kyvuong',ms:choices.includes(ms) ? ms : defaultMs});
    const canAccelerate = ms => ms >= 1000;
    function input(ms, fast=true) {
        if (!choices.includes(ms)) ms = defaultMs;
        return {ms,fast:fast===true && canAccelerate(ms)};
    }
    function checkedPlayers(data) {
        for (const team of ['red','blue']) {
            const player = data?.[team];
            if (!supported(player?.engine) || !choices.includes(player.ms)) return null;
        }
        return {red:seat(data.red.ms),blue:seat(data.blue.ms)};
    }
    return Object.freeze({choices,defaultMs,supported,seat,canAccelerate,input,checkedPlayers});
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DuelTime;
