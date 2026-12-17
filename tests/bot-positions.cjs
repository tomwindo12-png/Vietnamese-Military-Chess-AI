'use strict';

// Synthetic positions for the offline PvE rules. Coordinates are (x, y),
// exactly as in engine.js. These are composed puzzles, not game records.
const { isDeepStrictEqual } = require('node:util');
const E = require('../src/duel/engine.js');
const M = require('../src/duel/match.js');

function piece(id, x, y, parentId = null, hero = false) {
  return { id, team: id[0] === 'r' ? 'red' : 'blue', type: id[1], x, y, parentId, hero };
}
const p = piece;
function puzzle(id, title, turn, goal, pieces, spec = {}) {
  return { id, title, turn, goal, pending: null, pieces: E.resolveHeroes(pieces).pieces, ...spec };
}

const positions = [
  puzzle('duel-offshore', 'Hai Tư lệnh đối mặt từ trong tổ hợp', 'red', 'win1', [
    p('rH', 10, 4), p('rC', 10, 4, 'rH'), p('rA', 5, 2),
    p('bN', 1, 4), p('bT', 1, 4, 'bN'), p('bC', 1, 4, 'bT'), p('bA', 5, 5)
  ]),
  puzzle('shell-over-screen', 'Tàu Anh hùng bắn tại chỗ qua quân chắn', 'blue', 'win1', [
    p('bC', 10, 11), p('bN', 1, 4),
    p('rH', 5, 8), p('rC', 5, 8, 'rH'), p('rA', 3, 6), p('rI', 3, 10)
  ]),
  puzzle('hero-sortie', 'Máy bay Anh hùng rời tàu xuyên vùng phòng không', 'blue', 'win1', [
    p('bC', 10, 11), p('bN', 1, 9), p('bJ', 1, 9, 'bN', true),
    p('rT', 6, 4), p('rC', 6, 4, 'rT'), p('rR', 4, 6)
  ]),
  puzzle('last-defender', 'Dân quân cuối cùng được phong và ăn chéo hai ô', 'red', 'win1', [
    p('rC', 4, 0), p('rM', 8, 9), p('rH', 3, 1),
    p('bC', 10, 11), p('bA', 8, 6), p('bT', 6, 9)
  ]),
  puzzle('hq-exit', 'Tư lệnh phải rời Sở Chỉ Huy Anh hùng trước', 'blue', 'win1', [
    p('bH', 6, 8), p('bC', 6, 8, 'bH'), p('rC', 8, 6), p('rT', 6, 5), p('rI', 8, 3)
  ], { minActions: 2 }),
  puzzle('deck-clear', 'Tàu dọn vùng phòng không rồi Máy bay xuất kích', 'red', 'win1', [
    p('rC', 10, 0), p('rN', 2, 4), p('rJ', 2, 4, 'rN'), p('rI', 3, 1),
    p('bC', 6, 8), p('bR', 4, 6), p('bI', 7, 9), p('bG', 9, 10)
  ], { minActions: 2 }),
  puzzle('clear-file', 'Tàu phá quân chắn, Tư lệnh rời tàu ăn từ xa', 'red', 'win1', [
    p('rN', 2, 4), p('rC', 2, 4, 'rN'), p('rG', 6, 1),
    p('bC', 10, 4), p('bI', 4, 4), p('bA', 8, 8)
  ], { minActions: 2 }),
  puzzle('sacrifice-stay', 'Để Xe ở lại khi Máy bay cảm tử mở đường', 'red', 'win1', [
    p('rC', 10, 0), p('rJ', 7, 4), p('rT', 7, 4, 'rJ'),
    p('bC', 7, 6), p('bI', 7, 5), p('bG', 8, 5)
  ], { minActions: 2 }),
  puzzle('triple', 'Dọn hai quân chắn rồi Tư lệnh rời tàu ăn từ xa', 'red', 'win1', [
    p('rN', 2, 4), p('rJ', 2, 4, 'rN'), p('rC', 2, 4, 'rN'),
    p('bC', 10, 4), p('bI1', 5, 4), p('bI2', 6, 4)
  ], { minActions: 3 }),

  puzzle('only-flight', 'Thoát chiếu Pháo bằng ô an toàn duy nhất', 'red', 'escape', [
    p('rC', 10, 0), p('rI1', 8, 0), p('rI2', 10, 1),
    p('bA', 8, 2), p('bC', 4, 11), p('bI', 3, 7)
  ], { unique: true }),
  puzzle('interpose', 'Dùng Bộ binh chắn đường Xe Anh hùng', 'blue', 'escape', [
    p('bC', 10, 11), p('bI1', 9, 10), p('bI2', 10, 10),
    p('rT', 7, 11, null, true), p('rC', 4, 0), p('rI', 9, 7)
  ], { unique: true }),
  puzzle('compound-defence', 'Đỡ tổ hợp Tàu và Máy bay trước khi mất Tư lệnh', 'blue', 'escape', [
    p('rC', 10, 0), p('rN', 2, 4), p('rJ', 2, 4, 'rN'), p('rI', 3, 1),
    p('bC', 6, 8), p('bR', 4, 6), p('bI', 7, 9), p('bG', 9, 10)
  ], { compoundThreat: true }),
  puzzle('evacuate', 'Cứu Máy bay đậu đất trước hạn phòng không', 'red', 'escape', [
    p('rC', 3, 0), p('rJ', 7, 8), p('rI', 4, 3),
    p('bC', 10, 10), p('bG', 8, 8), p('bI', 4, 4)
  ], { protect: ['rJ'], evacuation: true }),

  // A clean trade must take the stated target(s), retain our own pieces,
  // and give the opponent no immediate recapture anywhere on the board.
  puzzle('return-safe', 'Ăn Pháo rồi quay về, tránh Xe ăn lại', 'red', 'trade', [
    p('rC', 10, 0), p('rJ', 5, 4), p('rI', 2, 0),
    p('bC', 3, 11), p('bA', 8, 4), p('bT', 8, 6), p('bI', 10, 9)
  ], { targets: ['bA'], unique: true }),
  puzzle('fleet-value', 'Ăn cả cụm Tàu và Máy bay thay vì Bộ binh có bảo vệ', 'blue', 'trade', [
    p('bC', 10, 11), p('bA', 4, 8), p('bG', 8, 11),
    p('rC', 9, 0), p('rN', 1, 8), p('rJ', 1, 8, 'rN'), p('rI', 4, 6), p('rT', 4, 5)
  ], { targets: ['rN', 'rJ'], unique: true }),
  puzzle('ferry-gun', 'Pháo rời Công binh ăn Xe, không mất quân chở', 'red', 'trade', [
    p('rC', 8, 0), p('rE', 4, 5), p('rA', 4, 5, 'rE'),
    p('bC', 10, 11), p('bT', 4, 8), p('bI', 9, 10), p('bG', 7, 9)
  ], { targets: ['bT'] }),
  puzzle('duel-pin', 'Bỏ qua Xe để giữ quân chắn giữa hai Tư lệnh', 'red', 'trade', [
    p('rC', 6, 0), p('rA', 6, 4), p('rG', 3, 1),
    p('bC', 6, 11), p('bT', 9, 4), p('bI', 3, 2), p('bG', 3, 9)
  ], { targets: ['bI'], unique: true }),

  // Force capture on our NEXT turn against every complete opposing reply.
  puzzle('artillery-net', 'Khóa hai đường thoát bằng một nước Pháo', 'red', 'win3', [
    p('rC', 4, 0), p('rA', 9, 7), p('rI', 3, 4),
    p('bC', 10, 11), p('bI1', 10, 9), p('bI2', 8, 11)
  ], { unique: true }),
  puzzle('hero-net', 'Tên lửa Anh hùng khép góc, bắt buộc thắng sau một lượt đáp', 'blue', 'win3', [
    p('bC', 4, 11), p('bR', 6, 1),
    p('rC', 10, 0), p('rI1', 10, 2), p('rI2', 8, 0)
  ], { unique: true }),
  puzzle('duel-net', 'Xe và Tư lệnh khóa góc bất chấp đối thủ tách tổ hợp', 'red', 'win3', [
    p('rC', 9, 2), p('rT', 8, 8),
    p('bC', 10, 11), p('bT', 8, 11), p('bI', 8, 11, 'bT')
  ], { unique: true })
];

// Independent oracle. Use the public match API, not the bot move generator,
// scores, nodes, move ordering, or cached search data.
function* actions(state) {
  const actors = state.pending ? M.remainingActors(state) : state.pieces.filter(q => q.team === state.turn);
  const seen = new Set();
  for (const actor of actors) {
    const cargo = E.departureCargo(state.pieces, actor);
    for (let mask = 0; mask < 2 ** cargo.length; mask++) {
      const stayIds = cargo.filter((q, i) => mask & (1 << i)).map(q => q.id);
      for (const returnPlane of actor.type === 'J' ? [true, false] : [true]) {
        for (const a of M.legalActions(state, actor, { stayIds, returnPlane })) {
          const key = JSON.stringify(a);
          if (!seen.has(key)) {
            seen.add(key);
            yield a;
          }
        }
      }
    }
  }
}

function* turns(state, prefix = []) {
  if (state.pending) yield { line: [...prefix, null], next: M.finishTurn(state) };
  for (const a of actions(state)) {
    const next = M.applyAction(state, a);
    const line = [...prefix, a];
    if (next.pending) yield* turns(next, line);
    else yield { line, next };
  }
}

function playLine(state, line) {
  let next = state;
  for (const a of line) {
    if (next.turn !== state.turn || next.winner) throw new Error('Line crosses a turn boundary');
    next = a === null ? M.finishTurn(next) : M.applyAction(next, a);
  }
  return next.pending ? M.finishTurn(next) : next;
}

// We can test the Commander square directly for ordinary units: the enemy
// Commander cannot leave the board by ground AA during OUR turn. A formation
// can create a winning follow-up from a non-capturing first action.
function winLine(state) {
  const enemy = state.pieces.find(q => q.team !== state.turn && q.type === 'C');
  if (!enemy || M.winner(state.pieces)) return null;
  let formations = false;
  for (const q of state.pieces) {
    if (!M.allowedActor(state, q)) continue;
    const cargo = E.departureCargo(state.pieces, q);
    if (q.parentId || cargo.length) formations = true;
    for (let mask = 0; mask < 2 ** cargo.length; mask++) {
      const stayIds = cargo.filter((c, i) => mask & (1 << i)).map(c => c.id);
      for (const returnPlane of q.type === 'J' ? [true, false] : [true]) {
        const a = E.action(state.pieces, q, enemy.x, enemy.y, { stayIds, returnPlane });
        if (a && M.playable(state, a) && M.applyAction(state, a, { endTurn: true }).winner === state.turn) return [a];
      }
    }
  }
  if (formations) {
    for (const { line, next } of turns(state)) if (next.winner === state.turn) return line;
  }
  return null;
}

const kept = (state, ids) => ids.every(id => state.pieces.some(q => q.id === id));
function meetsGoal(position, next) {
  if (position.goal === 'win1') return next.winner === position.turn;
  if (next.winner) return false;
  if (position.goal === 'escape') {
    if (!kept(next, position.protect || []) || winLine(next)) return false;
    if (!position.protect) return true;
    for (const reply of turns(next)) if (!kept(reply.next, position.protect)) return false;
    return true;
  }
  if (position.goal === 'trade') {
    const own = position.pieces.filter(q => q.team === position.turn).map(q => q.id);
    if (!kept(next, own) || next.pieces.some(q => position.targets.includes(q.id))) return false;
    for (const reply of turns(next)) if (!kept(reply.next, own)) return false;
    return true;
  }
  if (position.goal === 'win3') {
    let replies = 0;
    for (const reply of turns(next)) {
      replies++;
      if (reply.next.winner !== position.turn && (reply.next.winner || !winLine(reply.next))) return false;
    }
    return replies > 0;
  }
  throw new Error('Unknown puzzle goal');
}

// The full line includes its first action. An omitted final null means stop
// after the last action. Invalid, fabricated or cross-turn lines never pass.
function accepts(position, action, line = [action]) {
  if (!action || !Array.isArray(line) || !isDeepStrictEqual(action, line[0])) return false;
  let next;
  try { next = playLine(position, line); } catch { return false; }
  return meetsGoal(position, next);
}

module.exports = { positions, accepts, turns, playLine, winLine, meetsGoal };
