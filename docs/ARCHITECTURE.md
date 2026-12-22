# Architecture

## 1. Stack, and why

| Concern | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript, `strict` + `noUncheckedIndexedAccess` | One language end to end; dead NPC ids are `undefined`, and the compiler makes us say what happens then |
| Workspace | One package, folders with separate `tsconfig`s | A monorepo buys nothing for a solo developer; the core/DOM boundary is enforced by compiling `src/core` without the DOM lib |
| UI | Preact, hand-written SVG and CSS | 4 kB, no framework state fighting the worker, no component kit to un-style |
| Build | Vite | An offline bundle, or one self-contained html file that opens from disk |
| Tests | Vitest, plus CLI soak and random-agent harnesses run through `tsx` | The same core runs in Node and in the worker |
| Persistence | IndexedDB (hand-written, ~100 lines), JSON export | No dependency worth the surface |
| Fonts | Alegreya, bundled from npm (OFL) | Calligraphic book face with tabular figures and small caps; nothing is fetched at runtime |

Runtime dependencies: Preact and a font. Nothing else.

```
src/core      pure simulation, no DOM, no Node
  kernel/     hash, rng, deterministic maths, time, noise
  data/       ladders, species, herbs, conditions, recipes, doctrines, glossary, names
  world/      realm macro layer, region, lazy hexes, roads and paths
  sim/        truth state, genesis, NPCs, settlements, factions, rumours, karma, ticks
  play/       commands, engine, actions, storylets, vocations, travel, root network, life specs
  combat/     phased auto-battle with interventions
  samsara/    death, epitaphs, vessels, latent memory
  mind/       perception: the only road from truth to knowledge
  prose/      grammar engine and four registers
  dialogue/   context packet, intents, procedural provider
  view/       project.ts: knowledge into one View. maps.ts: knowledge into SVG path data
src/worker    host.ts answers calls and runs anywhere; sim.worker.ts puts it in a worker
src/app       Preact UI, world.ts (worker client), store.ts (IndexedDB), gemini.ts
src/cli       soak, random agents, a sensible player, atlas
```

## 2. Determinism

`state = fold(engine, genesis(seed), log)`. A save holds the seed, the command log, a snapshot and its
hash. Opening one checks the hash. “Check this scroll”, among the pages, replays the whole log in the
worker and compares.

- **Addressed randomness.** `rngOf(seed, 'birth', npcId, year)` hashes its path to 128 bits and seeds a
  short-lived sfc32 stream. No generator is stored. Two systems cannot perturb each other, and a bug can
  be reproduced by naming its address.
- **Engine-independent maths.** `Math.exp`, `Math.pow` and trigonometry may differ between JS engines in
  the last bit. The core uses only operations IEEE 754 defines exactly (`+ - * /`, `sqrt`, `floor`) and
  approximations built from them in `kernel/dmath.ts`.
- **LLM text is input.** A Gemini reply is stored inside the `choose` or `say` command, so a replay needs no
  network and yields the same world.
- **Long skips are loops of short ones.** `dwell(120 months)` runs 120 month ticks and may stop early when
  something needs the player; the log stores the command, and the stop is itself deterministic.

## 3. Three memories

```
 truth (WorldTruth)            what is so: every NPC, hidden roots, secrets, latent memories
   │  mind/perceive.ts         the only writer of mind; each write names a channel
   ▼                           (sight, scent, root-sense, rumour, map, talk, awakening)
 mind (CharacterKnowledge)     what this incarnation knows, with dates and confidence
   │  view/project.ts          reads mind + archive + scene + feed, never truth
   ▼
 view models → UI              dialogue/packet.ts → provider

 archive (PlayerArchive)       past lives, for the player only; no path back into mind or packets
```

- `mind` stores copies, not references. A town visited nine years ago is shown as it was nine years ago.
- A bought map writes `rumoured` entries from its own distorted copy of the world. Going there replaces
  them with sight.
- `mind` is discarded at death. The engine builds an `archive` entry and a set of `truth.soul.latent`
  memories. An awakening moves one into `mind.memories`.
- Enforcement: import tests on `view/` and `packet.ts`, and canary tests that plant marked strings in
  latent memories, NPC secrets and the archive, then search every packet and view for them.

## 4. World generation

One hex is 10 km across. The realm is 416 × 480 hexes, of which three quarters is land: about
13 million km².

| Layer | Resolution | When | Stored |
| --- | --- | --- | --- |
| Macro: plates, elevation, wind and rain, rivers, *qi* wells and ley-lines, dragon-vein nodes, provinces | 104 × 120 cells of 40 km | At load, 0.1 to 0.2 s | Never. Rebuilt from the seed |
| Realm politics: dynasty, reign, mandate, province unrest | 16 provinces | Yearly tick | `truth.realm` |
| Region: river network, settlements, roads, sites | 40 × 30 hexes | At load, cached | Never. Rebuilt from the seed |
| Hex: terrain, moisture, *qi*, forage | One hex, any coordinate in the realm | On query, by coordinate hash | Never |
| History: felled groves, drained springs, corpses, graves, abodes | Sparse | When it happens | `truth.hexDeltas["q,r"]` |

A hex is `base(seed, q, r) + delta`. Only deltas are saved, so an untouched hex costs nothing and a save
stays under a couple of megabytes after centuries.

Later realms reuse the macro generator with other parameters. Later regions reuse the region generator;
Phase 1 simulates one.

**Couplings.** Ley distance and terrain set *qi*; *qi* sets herb yield, cultivation speed and the highest
stage a place can bear. War and plague leave corpse *qi* in hexes and settlements, which lowers health and
feeds yin things. Province unrest and harvest feed settlement grain; grain feeds order; order sets bandit
odds on the roads and therefore trade. A failing mandate raises unrest in every province.

## 5. Maps

The worker turns `mind` into a `Sheet`: a few merged path strings, one per kind of ink, plus marks and
labels. The page asks again when the frame has moved far enough. A sheet is tens of SVG nodes whatever the
scale, never one per hex.

| Scale | Source | Culling |
| --- | --- | --- |
| Realm | Contours by marching squares over the macro grid, limited to what the best map owned has surveyed: nothing, a ragged merchant's patch, or all of it | Segments and names outside the frame are dropped |
| Region (“Prefecture”) | Known hexes, places and roads from `mind` | One path per terrain; frame filter |
| Local hex (“Underfoot”) | The same, with brushwork for each hex | One path per terrain and per brush; frame filter |
| Root network | The spirit plant's soil graph | Small by construction |

Fog has four states: unknown (blank paper), rumoured (dotted, may be wrong), seen (ink), present.

## 6. Asymmetric beings

`capsOf(body)` returns a set of capabilities: base species caps, plus those unlocked by stage, plus those
of an active state (a human guise, a leaf avatar). Actions, storylets, travel, dialogue and vocations ask
for capabilities. Comparing species ids is allowed in three places, all about being born: `src/core/data`,
`play/birth.ts` with `play/spec.ts`, and `samsara/wheel.ts`.

| | Human | *Huli jing* | Spirit plant |
| --- | --- | --- | --- |
| Moves | Roads and trails | Trails, faster at night | Not at all until its avatar blooms |
| Speaks | Yes | From Moon-Drinking Fox | In dreams from Spirit Sapling |
| Knows by | Sight, talk | Scent, night sight | Root-sense: what the soil and visitors bring |
| Turn length | Days to years | Nights to seasons | Seasons to decades |
| Grows on | Food, training, teachers | Moonlight, or stolen *yang* at a karmic price | Water, light, *qi*, and what dies nearby |
| Social risk | Reputation | Suspicion, hunters, exorcists | Woodcutters, herb-gatherers, worship |

Phase 4 adds an agency mode, `tethered`, for a soul bound to an artifact: caps `{speech-to-carrier,
sense-through-carrier}`, no locomotion, and actions that are counsel to a carrier NPC. It needs no new
engine concept, only new rows and actions gated on those caps.

## 7. Ladders

`data/ladders.ts` holds every stage of every track, including those out of reach, on one `might` scale.
A stage has progress needed, a bottleneck, a lifespan, a minimum ambient *qi*, unlocked caps and a gloss.

Phase 1 has no artificial cap. The home region's *qi* cannot bear a Golden Core, so the ladder stops where
the land does, and the game says so.

## 8. Vocations

Mortal and immortal vocations are separate schemas with separate verbs.

- **Medicine** is deduction. A patient has a hidden condition; the four examinations (look, listen, ask,
  pulse) reveal signs with a skill-dependent chance of ambiguity; the physician commits to a treatment
  principle and a method. Patients are real NPCs who live, die and remember.
- **Alchemy** is process control. A recipe has a target five-element balance and three firing stages.
  Ingredients set the balance, flame choices are answered by smoke and smell, and the character's own notes
  accumulate. Failure costs herbs, furnace and flesh.
- **Insight** across vocations is a table of small capped bonuses, never a gate.

## 9. Factions from the bottom up

A faction has a doctrine (weights over policies) and posts filled by NPCs with personalities, ambitions
and grudges. Each month:

```
utility(policy) = doctrine[policy]
                + Σ over leaders  postWeight × personality · policy.temperament
                + need(treasury, grain, threat, prestige)
                + noise(seed, faction, month)
```

The chosen policy mutates settlements, relations, NPCs and rumours. Leaders die, are challenged, or are
overthrown, and the same doctrine under a different leader behaves differently. A ruined faction collapses
and its land may see a new one founded by an ambitious survivor.

The imperial garrison is a faction too, with a state doctrine and an appointed commander.

## 10. Rumour and karma

- A **rumour** records subject, deed, place and fidelity. It spreads along roads settlement to settlement;
  each step may lose detail or swell. People in a settlement react when it arrives, not before.
- A **karma thread** is a directed, weighted bond: favour, grudge, oath, blood debt, love, teaching. The
  player's end is a life (`life:3`), so a grandson can still owe, or hunt, someone who died before his birth.
- Heavy threads act: ambushes, gifts, vengeance, intercession.

## 11. Battle

Preparation, then three exchanges (Probe, Escalation, Crisis) and a Resolution. Each exchange compares
might, art, terrain, posture, wounds and preparation. Between exchanges the battle becomes a scene whose
choices are generated from what the character has: arts, traps, poison, pills, a friend, a debt, their own
blood, their legs. Consequences are persistent injuries, poison, lifespan, items, karma and rumour.

## 12. Crossing the veil

A mortal needs **aptitude** (a hidden spirit root, tested by a sect or felt in a *qi*-rich place) and an
**opening** (a sect's gate, a cave master's legacy, a cultivator's debt). Then the severing: every living
tie is named, and each may be provided for, told the truth, left in silence, or kept. Ties kept or cut
badly become heart-demon weight that is paid at every later bottleneck.

## 13. Death and return

1. The dying choose what to hold on to. `passOver()` writes the archive entry (chronicle, epitaph, legacy
   ledger), a grave, heirlooms and rumours.
2. Latent memories are made from the life: places, people, arts, skills, secrets, grudges. Each has anchors
   (hex, NPC, item, faction, manual) and a depth.
3. The world runs on without a player for a span set by karma and soul strength.
4. Three newborn vessels are offered, weighted by karma.
5. In the new life, touching an anchor or raising the soul rolls against depth. First comes a **fragment**
   (a sensation, no facts), then an **awakening** (facts, and what they grant).

## 14. Dialogue

```
talk → packet (from mind + that NPC's own public face) → provider → reply → validate → resolve
```

- Reply contract: `{ dialogue, subtext_cue, proposed_intent }`.
- The engine rules on the outcome first and tells the model what it ruled. `allowed_intents` follows from
  that ruling; any other intent becomes `converse`. A reply changes the words of a conversation and never
  its consequences.
- The procedural provider lives in the core and always answers. The Gemini adapter lives in the app, is
  rate-limited, cached and timed out, and on any failure returns nothing, in which case the engine speaks.
- `forbidden_topics` names the kind of thing the NPC hides, never its contents. A reply that wanders into
  it is thrown away.
- Older turns are folded into short summaries, kept per NPC and per life, in the page's memory only.

## 15. Saves

- **Open scroll:** named pages; each remembers its parent, so branches form a tree. The latest page keeps
  itself.
- **Fate-Sealed:** one record per scroll, overwritten after every command. Sealing removes the scroll's
  other pages, and breaking the seal removes the sealed one.
- Sealing and breaking are commands: logged, and stamped into the archive.
- Export is a single JSON file. Import checks version, shape and hash, and starts a separate scroll. An
  exported file is the player's own; a seal cannot reach it.

## 16. Worker

The worker owns the only `Engine`. Calls: `new`, `load`, `do`, `save`, `verify`, `packet`, `map`, `hex`,
`names`. Replies carry views and sheets. State leaves only inside a save. Rebirth and replay post progress
as they run; the page stays live because none of it happens there. If a browser refuses to start the
worker, the page says so.

## 17. Verification

| Harness | Proves |
| --- | --- |
| Unit tests | Kernel, data cross-references, medicine, alchemy, battle, factions, memory |
| Purity tests | No DOM, `Math.random`, `Date`, or engine-dependent maths in core; import boundaries |
| Leak tests | No secret, latent memory or archive text in views or packets |
| Property tests | Every action and choice offered to every origin changes the world and the page; replays hash equal |
| App tests | Pages and branches, import, map node counts, and the Gemini adapter against every kind of failure |
| Soak | 50 years without a player: population, grain, treasuries, succession, lineage, bounded size |
| Bots | Random agents live and die as every origin across several lives |
| Sage | A sensible player, one life per origin: are lives survivable, varied and worth having? Read it, it asserts nothing |
