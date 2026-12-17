# Project notes

## Engine and rules

Kỳ Vương is the JavaScript move-search implementation in [src/duel/bot.js](src/duel/bot.js). It uses the match rules and a numeric board representation for search. The earlier project explored several approaches, including ideas from David J. Wu’s [ArimaaSharp](https://github.com/lightvector/arimaasharp). This repository does not bundle the upstream C++ engine.

The match controller, rule implementation, analysis worker and position collection build on the project's earlier SHARP Play 0.25.2 work. The [analysis worker](src/duel/eval-worker.js) retains its attribution. The [match controller](src/duel/match.js) follows the project's 1.6 rules snapshot.

## Reuse

No project-wide software license has been selected. These notes record the project’s provenance and do not grant rights to third-party material.
