# Vietnamese Military Chess AI

**Kỳ Vương** is a JavaScript game AI that uses alpha–beta search to plan coordinated moves under a time limit. Several pieces can act in a single turn, so the engine must decide both **which actions to take and when to end the turn**.

[Colonel Nguyễn Quý Hải](https://ct.qdnd.vn/the-thao/co-tu-lenh-cua-vi-dai-ta-516344), a Vietnamese army veteran and writer, created Vietnamese Military Chess. Players coordinate ground, naval and air units on an 11 × 12 board.

## Key Achievements

- **Playing strength.** Kỳ Vương achieved an Elo rating comparable to those of the **5 highest-rated players** in Vietnamese Military Chess.
- **Search performance.** The engine explored a median of [1.32 million nodes](#performance-benchmarks) per search with a two-second budget and opening lookup disabled.
- **Rule consistency.** [Differential tests](tests/differential.cjs) found **zero mismatches across 16,682 transitions** between the optimized move generator and the match rules. [Separate tests](tests/duel-rules.cjs#L39-L53) cover intercepted flights.

## AI Architecture & Algorithms

- **Core Search.** A [Negamax-based search engine with Alpha–Beta Pruning](src/duel/bot.js#L858-L984) and [Iterative Deepening](src/duel/bot.js#L1005-L1031), adapted to handle multi-action turns.
- **Search Optimization.** [Principal Variation Search (PVS) and Late Move Reductions (LMR)](src/duel/bot.js#L928-L944) work alongside [heuristic move ordering](src/duel/bot.js#L771-L794) to improve search efficiency.
- **Tactical Search.** [Quiescence Search](src/duel/bot.js#L879-L924) extends tactical sequences beyond the nominal search depth to mitigate the horizon effect.
- **Position Evaluation.** A handcrafted evaluation function combines [material balance and piece-square tables](src/duel/bot.js#L57-L89) with [positional activity](src/duel/bot.js#L292-L345) and [commander safety](src/duel/bot.js#L839-L857).
- **Memory Management.** [Transposition Tables](src/duel/bot.js#L879-L909) and [reusable typed arrays](src/duel/bot.js#L91-L134) reduce redundant computation and memory allocation.

## Engineering Decisions

| Challenge | Design choice |
| --- | --- |
| Multiple actions in [one turn](tests/workers.cjs#L45-L56) | The [search loop](src/duel/bot.js#L918-L944) changes perspective and reduces the remaining depth only when the opponent takes over. |
| Interrupted searches | The engine [prepares a fallback](src/duel/bot.js#L812-L828) and validates the chosen sequence against the [match rules](src/duel/match.js#L189-L201). All [84 node-limited searches](tests/search-safety.cjs) returned complete legal turns. |
| Repeated positions | Identical boards can have different repetition outcomes. The [Web Worker dispatcher](src/duel/thinking.js#L1-L12) keys cached results by position, history and time budget. |

## Performance Benchmarks

| Time budget | Median search time | Median nodes visited | Completed depth (turns) |
| ---: | ---: | ---: | ---: |
| 0.5 s | 505 ms | 210,816 | 4–5 |
| 2 s | 2,005 ms | 1,317,120 | 5–6 |
| 5 s | 5,005 ms | 3,814,016 | 6 |

The engine reached depth six in **5 of 6 trials** at two seconds and **6 of 6** at five seconds. The median node count at five seconds was **2.9×** the two-second result.

Each [trial](tools/measure.cjs) used the starting position in a fresh Node.js worker on Windows x64. Timing excludes worker startup. Opening lookup, prediction and cross-turn reuse were disabled.

[Run 1](benchmarks/measurements.json) · [Run 2](benchmarks/rerun.json) · [Test suite](tests/run.cjs) · [Project credits](NOTICE.md)
