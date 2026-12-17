'use strict';

// Exercise the real classic worker scripts in isolated JS contexts. This
// checks their imports and message protocol without a browser or a UI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { search } = require('..');
const { applyAction } = require('../src/duel/match.js');
const { triple } = require('./new-formation.cjs');

const source = name => fs.readFileSync(path.join(__dirname, '../src/duel', name), 'utf8');
const base = 'https://example.test/engine/';
const browser = {
  URL,
  document: { currentScript: { src: base + 'workers.js' } },
  window: {},
  Worker: class {
    constructor(url) { this.url = url; }
  }
};
vm.runInNewContext(source('workers.js'), browser, { filename: 'workers.js' });
browser.document.currentScript = null;

function runWorker(name, data) {
  const worker = browser.window.duelWorker(name);
  assert.equal(worker.url.href, base + name);
  const messages = [];
  const context = vm.createContext({
    performance, structuredClone,
    postMessage: message => messages.push(structuredClone(message))
  });
  context.self = context;
  context.importScripts = (...files) => {
    for (const filename of files) vm.runInContext(source(filename), context, { filename });
  };
  context.importScripts(name);
  context.onmessage({ data: structuredClone(data) });
  assert.ok(messages.length, name + ' did not respond');
  return messages.at(-1);
}

const request = { state: triple, ms: 2000 };
const result = runWorker('bot-worker.js', request);
assert.equal(result.type, 'done', result.message);
assert.deepEqual(result.line, search(request).line);
assert.equal(result.depth, 1);
assert.equal(result.line.length, 3);
let state = triple;
for (const action of result.line) {
  assert.equal(state.turn, 'red');
  state = applyAction(state, action);
}
assert.equal(state.winner, 'red');

const analysis = runWorker('eval-worker.js', { ...request, staticOnly: true });
assert.equal(analysis.ok, true, analysis.error);
assert.equal(analysis.done, true);
assert.ok(Number.isFinite(analysis.total));
console.log('PASS worker URLs, imports, three-action win, Node API parity and position evaluation');
