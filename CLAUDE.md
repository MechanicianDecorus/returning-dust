# Returning Dust: working notes for Claude Code

Text-first wuxia / xianxia life-sim and hexcrawl. Strict TypeScript, one package, no server.
Read `docs/ARCHITECTURE.md` before changing anything under `src/core`. `docs/ROADMAP.md` says what is
in and out of the current phase.

## Commands

| Command | Use |
| --- | --- |
| `npm run dev` | Play at http://localhost:5173 |
| `npm run typecheck` | Three projects: core (no DOM lib), app, node |
| `npm test` | Unit, property and leak tests |
| `npm run soak -- --years 50 --seeds 3` | World without a player; checks invariants each year |
| `npm run bot -- --runs 6 --steps 700` | Random agents play every origin, death and rebirth included |
| `npm run atlas -- --seed foo` | ASCII map and region summary for a seed |
| `npm run sage` | A sensible player lives every origin. Read it after changing balance |
| `npm run build` / `npm run build:single` | `dist/`, or one html file in `dist-single/` that opens from disk |
| `npm run verify` | Typecheck, tests, soak and bots. Run it before calling work done |

## Invariants (a test enforces each one)

1. **Core is pure.** `src/core` compiles with `lib: ES2022` and no DOM or Node types. No network,
   storage, timers or LLM calls.
2. **Same inputs, same world.** State is a function of `(seed, command log)`. In core never use
   `Math.random`, `Date`, or engine-dependent maths (`Math.sin/cos/exp/log/pow`, `**`). Use
   `kernel/dmath.ts`. Never iterate a `Set` or `Map` whose insertion order depends on anything but
   the log.
3. **Randomness is addressed, not consumed.** Call `rngOf(seed, domain, ...ids, time)`. Never keep a
   long-lived generator in state: adding a roll in one system must not move rolls in another.
4. **Three memories, never mixed.** `truth` is what is so. `mind` is what this incarnation knows.
   `archive` is what the player remembers. `src/core/view` and `src/core/dialogue/packet.ts` may not
   import from `sim/` truth accessors; they read `mind`. Latent memories live in `truth.soul` and
   reach the screen only by awakening. The archive never feeds a dialogue packet.
5. **No dead buttons.** The UI sends only commands listed by `play/actions.ts` or by a scene's
   choices. Every one must change the world and something the player can see. A disabled action must
   say why.
6. **Capabilities, not species checks.** Ask `caps.has('hands')`, not `species === 'human'`.
   Species-specific content belongs in data tables. Only being born may compare species ids:
   `play/birth.ts`, `play/spec.ts`, `samsara/wheel.ts`.
7. **Vocations are independent.** Medicine can lend Alchemy at most the insight in
   `data/insight.ts` (capped at 10%). It never unlocks it.
8. **LLM output is a proposal.** Dialogue replies enter the log as part of a command; the engine
   validates `proposed_intent` against the allowed set and resolves the consequences itself.
9. **Worlds stay bounded.** The dead are pruned to tombstones, rumours expire, and state size is
   checked in soak.

## Conventions

- Time is an integer count of watches: 4 per day, 30 days per month, 12 months per year.
- Coordinates are axial `(q, r)` on pointy-top hexes, 10 km (20 *li*) across. Hex keys are `"q,r"`.
- Ids carry their kind: `n12` NPC, `s3` settlement, `f1` faction, `x7` site, `i4` relic, `life:2`.
- Prose uses inline links `[[kind:id|text]]`. Glossary terms are `[[term:qi|qi]]`. Never put raw HTML
  in core strings.
- `src/app` may import values only from core `data`, `view`, `kernel`, `dialogue/packet` and
  `play/spec`. Everything else comes through the worker.
- Lines read every month live in `data/months.ts` and must not repeat while still on the page.
- Prose registers: `noir`, `classical`, `ledger`, `mythic`. Pick by situation, not by species.
- Crisp English for realms and arts (Golden Core, Severing Mortal Ties); italic pinyin for *qi*,
  *neili*, *li*, *jianghu*, *dao*, *yaoguai*, *huli jing*, *gu*, *duoshe*. New pinyin needs a glossary entry.
- Data tables are `as const satisfies` or typed `Record`s in `src/core/data`. New content goes there
  first; reach for code only when the schema cannot say it.
- Comments explain why. No commented-out code, no TODO without a roadmap phase.

## Adding things

- **An event:** add a `Storylet` to `src/core/play/storylets/*`. Give it a real NPC, place or debt.
- **A herb, condition, recipe, doctrine, species, stage:** a row in `src/core/data`. Tests validate
  cross-references.
- **A command:** extend `Command` in `play/commands.ts`, handle it in `play/engine.ts`, and list it in
  `play/actions.ts`. The bot will find it.
