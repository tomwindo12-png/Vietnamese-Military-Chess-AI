'use strict';
// Resolve worker scripts beside this file, even if the host page lives elsewhere.
(() => {
  const base = document.currentScript.src;
  window.duelWorker = name => new Worker(new URL(name, base));
})();
