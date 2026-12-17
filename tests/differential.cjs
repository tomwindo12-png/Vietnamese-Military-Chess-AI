'use strict';
// From the repository root: node tests/differential.cjs --suite all --games 2 --plies 30 --seed 42
// Replay a failure with the same flags plus --start INDEX --limit 1 --dump.
// The corpus uses only official game transitions, never the bot's proposed moves.
const { parseArgs } = require('node:util');
const { isDeepStrictEqual: equal } = require('node:util');
const E = require('../src/duel/engine.js');
const M = require('../src/duel/match.js');

const json = JSON.stringify;
const ids = list => [...new Set(list || [])].sort();
const actionKey = a => a === null ? 'finish' : json([
  a.actorId, a.x, a.y, a.kind, a.targetId || '', a.carrierId || '', a.passengerId || '',
  a.weapon || '', a.loss?.kind || '', a.loss?.x ?? null, a.loss?.y ?? null, ids(a.stayIds)
]);
const pieceKey = p => [p.id, p.team, p.type, p.x, p.y, !!p.hero, p.parentId || null];
const pendingKey = s => !s.pending ? null : [
  ids(M.remainingActors(s).map(p => p.id)), ids(s.pending.evacuationIds)
];
function diffState(want, got) {
  const differences = [];
  if (want.turn !== got.turn) differences.push('turn ' + want.turn + ' -> ' + got.turn);
  const a = pendingKey(want), b = pendingKey(got);
  if (!equal(a,b)) differences.push('pending [remaining,evacuating] ' + json(a) + ' -> ' + json(b));
  // A ferry marker and a former carrier are UI history. Live parentage still matters.
  const before = new Map(want.pieces.map(p => [p.id, pieceKey(p)]));
  const after = new Map(got.pieces.map(p => [p.id, pieceKey(p)]));
  if (after.size !== got.pieces.length) differences.push('duplicate id');
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    if (!equal(before.get(id), after.get(id))) {
      differences.push((json(before.get(id)) || '-') + ' -> ' + (json(after.get(id)) || '-'));
      if (differences.length >= 4) break;
    }
  }
  return differences.join(', ');
}

function oracle(state) {
  const choices = new Map();
  if (M.winner(state.pieces)) return [];
  let finish;
  if (state.pending) {
    // A dismounting commander can still be under attack. The rest of the
    // formation must complete the rescue before a voluntary stop is legal.
    try { finish = M.finishTurn(state); }
    catch (error) {
      if (!error.message.includes('Tư lệnh chưa an toàn')) throw error;
    }
    if (finish) choices.set('finish', null);
  }
  for (const actor of state.pieces) {
    if (!M.allowedActor(state, actor)) continue;
    const cargo = E.departureCargo(state.pieces, actor);
    for (let mask = 0; mask < 2 ** cargo.length; mask++) {
      const stayIds = cargo.filter((_, i) => mask & (1 << i)).map(p => p.id);
      for (const returnPlane of actor.type === 'J' ? [true, false] : [true]) {
        for (const a of M.legalActions(state, actor, {stayIds, returnPlane})) {
          // A shot-down plane never reaches its target. A suicide DOES take it.
          if (a.loss?.kind !== 'shot-down') choices.set(actionKey(a), a);
        }
      }
    }
  }
  return [...choices.values()].map(action => ({
    action, next: action ? M.applyAction(state, action) : finish
  }));
}

function compare(state, expected, inspect) {
  const input = E.clone(state);
  const actual = inspect(input);
  if (!equal(input, state)) throw Error('inspect mutated the source position');
  if (!Array.isArray(actual)) throw Error('inspect must return [{action, next}]');
  const want = new Map(expected.map(row => [actionKey(row.action), row.next]));
  const seen = new Set(), errors = [];
  for (const {action, next} of actual) {
    if (action?.loss?.kind === 'shot-down') continue;
    const key = actionKey(action);
    seen.add(key);
    if (!want.has(key) || errors.length >= 3) continue;
    const diff = diffState(want.get(key), next);
    if (diff) errors.push(key + ' ' + diff);
  }
  const missing = [...want.keys()].filter(k => !seen.has(k));
  const extra = [...seen].filter(k => !want.has(k));
  if (missing.length) errors.push('missing ' + missing.length + ' ' + missing.slice(0,3).join(' '));
  if (extra.length) errors.push('extra ' + extra.length + ' ' + extra.slice(0,3).join(' '));
  if (errors.length) throw Error('expected ' + want.size + ', got ' + seen.size + '\n  ' + errors.join('\n  '));
}

const unit = (id,type,x,y,parentId=null,hero=false) =>
  ({id, type, team:id[0] === 'b' ? 'blue' : 'red', x,y,parentId,hero});
const root = (pieces=E.initial(), turn='red') => ({pieces,turn,pending:null});
const setup = (...pieces) => root([unit('rc','C',10,0), unit('bc','C',3,11), ...pieces]);
function step(state, id, x, y, stayIds=[], returnPlane=true) {
  const actor = state.pieces.find(p => p.id === id);
  const action = E.action(state.pieces, actor, x, y, {stayIds,returnPlane});
  const {turn,pieces,pending} = M.applyAction(state, action);
  return {turn,pieces,pending};
}
function* core() {
  yield ['initial',root()];
  const ship = setup(unit('rn','N',2,3),unit('rj','J',2,3,'rn'),unit('bi','I',4,3),unit('bm','M',3,4));
  yield ['naval-jet',ship];
  yield ['jet-back',step(ship,'rj',4,3)];
  yield ['ship-fired',step(ship,'rn',3,4)];
  yield ['ship-alone',step(ship,'rn',2,2,['rj'])];
  for (const nested of [false,true]) {
    const load = setup(unit('rj','J',5,3),unit('rt','T',5,3,'rj'),unit('ri','I',5,3,nested?'rt':'rj'),
      unit('bi','I',6,3),unit('ba','A',7,5),unit('bg','G',8,5));
    const label = nested ? 'nested' : 'flat';
    yield [label,load];
    yield [label+'-split',step(load,'rj',6,3,['rt','ri'])];
    yield [label+'-drop',step(load,'rt',5,4,['ri'])];
  }
  yield ['naval-siblings',setup(unit('rn','N',2,4),unit('rj','J',2,4,'rn'),unit('rt','T',2,4,'rn'),
    unit('bn','N',2,7),unit('bi','I',5,4))];
  yield ['naval-lift',setup(unit('rn','N',2,2),unit('rt','T',2,2,'rn'),unit('ri','I',2,3),unit('bn','N',1,2))];
  yield ['estuary',setup(unit('rn','N',2,5),unit('rj','J',2,5,'rn'),unit('bn','N',6,5),unit('bi','I',3,6))];
  const shore = setup(unit('rt','T',2,3),unit('ri','I',2,3,'rt'),unit('bn','N',1,3),unit('bg','G',4,3));
  yield ['shore',shore];
  yield ['detached',step(shore,'ri',1,3)];
  const evacuation = setup(unit('rj','J',6,4),unit('bg','G',6,5),unit('rt','T',5,3),
    unit('ri','I',5,3,'rt'),unit('bi','I',7,4));
  yield ['evacuate',evacuation];
  yield ['evacuate-pending',step(evacuation,'ri',5,4)];
  const rescue = root([unit('rc','C',3,2,'rt'),unit('rt','T',3,2),unit('ri','I',10,0),
    unit('bc','C',10,11),unit('bi','I',4,2),unit('bm','M',3,3),unit('bg','G',10,6)]);
  yield ['rescue',rescue];
  yield ['rescue-forced',step(rescue,'rc',4,2)];
  yield ['protected-hq',root([unit('rc','C',6,0),unit('rt','T',5,8),unit('ri','I',10,4),
    unit('bh','H',5,10),unit('bc','C',5,10,'bh'),unit('bi','I',2,7),unit('bm','M',10,7)])];
  yield ['duel',root([unit('rn','N',1,1),unit('rt','T',1,1,'rn'),unit('rc','C',1,1,'rt'),
    unit('bn','N',1,9),unit('bc','C',1,9,'bn')])];
  yield ['hq-locked',root([unit('rh','H',6,1,null,true),unit('rc','C',6,1,'rh'),
    unit('bh','H',6,10,null,true),unit('bc','C',6,10,'bh')])];
  yield ['hero-hq',setup(unit('rh','H',8,2,null,true),unit('bh','H',6,11,null,true))];
  yield ['suicide',root([unit('rj','J',5,3),unit('rc','C',5,3,'rj'),unit('ri','I',9,0),
    unit('bt','T',5,6),unit('bc','C',5,6,'bt'),unit('bg','G',6,6)])];
  yield ['hero-jet',setup(unit('rj','J',3,3,null,true),unit('bn','N',1,3),unit('br','R',3,5,null,true))];
  yield ['ferry',setup(unit('re','E',4,5),unit('ra','A',4,5,'re'),unit('bi','I',4,7),unit('bg','G',7,5))];
  yield ['engineer-pickup',setup(unit('re','E',8,4),unit('rr','R',8,5),unit('bi','I',8,6))];
  yield ['crossing',setup(unit('rg','G',3,5,null,true),unit('ra','A',4,3,null,true),unit('rr','R',7,4,null,true),
    unit('be','E',3,6),unit('bg','G',4,7),unit('br','R',7,7))];
}

function* randomPlay({seed,games,plies}) {
  let value = seed >>> 0;
  const draw = () => (value = (Math.imul(value,1664525)+1013904223) >>> 0) / 2**32;
  for (let game = 0; game < games; game++) {
    let state = root();
    for (let i = 0; i < plies && !M.winner(state.pieces); i++) {
      const rows = oracle(state);
      yield ['seed-'+seed+'/game-'+game+'/step-'+i, state, rows];
      if (!rows.length) break;
      // Deliberately sample more transports and exchanges than uniform random play.
      const r = draw();
      const subset = rows.filter(({action:a,next}) => a && (
        r < .32 ? a.targetId : r < .56 ? next.pending || a.kind==='board' || a.kind==='pickup' : true));
      const candidates = subset.length ? subset : rows;
      const {pieces,turn,pending} = candidates[Math.floor(draw()*candidates.length)].next;
      state = {pieces,turn,pending};
    }
  }
}

function main() {
  const {values:opts} = parseArgs({options:{
    suite:{type:'string',default:'all'}, dump:{type:'boolean'}, verbose:{type:'boolean'},
    ...Object.fromEntries(['seed','games','plies','start','limit','max-errors'].map(k => [k,{type:'string'}]))
  }});
  for (const [k,v] of Object.entries({seed:42,games:2,plies:20,start:0,limit:Number.MAX_SAFE_INTEGER,'max-errors':4})) {
    opts[k] = Number(opts[k] ?? v);
    if (!Number.isSafeInteger(opts[k]) || opts[k] < (k==='seed'||k==='start'?0:1)) throw Error('Invalid --'+k);
  }
  const suites = {core,random:()=>randomPlay(opts)};
  if (opts.suite !== 'all' && !Object.hasOwn(suites,opts.suite)) throw Error('Use --suite core|random|all');
  const {inspect} = require('../src/duel/bot.js');
  if (typeof inspect !== 'function') throw Error('Missing bot.inspect(state)');
  let index=0, positions=0, moves=0, pending=0, suicides=0, errors=0;
  const started = performance.now();
  outer: for (const [suite,getCases] of Object.entries(suites)) {
    if (opts.suite!=='all' && suite!==opts.suite) continue;
    for (const [name,state,rows] of getCases()) {
      const n = index++;
      if (n < opts.start) continue;
      const label = '#' + n + ' ' + suite + '/' + name;
      positions++;
      try {
        const expected = rows || oracle(state);
        moves += expected.length;
        pending += Number(!!state.pending);
        suicides += expected.filter(row => row.action?.loss?.kind==='suicide').length;
        compare(state,expected,inspect);
        if (opts.verbose) console.log(label,expected.length);
      } catch (e) {
        console.error(label + ' ' + e.message);
        if (opts.dump) console.error(json(state));
        errors++;
      }
      if (positions >= opts.limit || errors >= opts['max-errors']) break outer;
    }
  }
  if (!positions) throw Error('No positions selected');
  console.log(errors?'FAIL':'PASS',json({positions,moves,pending,suicides,errors,ms:Math.round(performance.now()-started)}));
  if (errors) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = {oracle,compare,core,randomPlay};
