import { rngOf } from '../kernel/rng.ts';
import { MONTH, YEAR } from '../kernel/time.ts';
import { CONTRASTS, DOCTRINES } from '../data/doctrines.ts';
import { manualName, relicName } from '../data/names.ts';
import { worldOf } from '../world/region.ts';
import { composeArt } from '../play/arts.ts';
import type { Ctx } from './ctx.ts';
import { freshId } from './ctx.ts';
import { makeFaction } from './faction.ts';
import { JOBS, ROSTER, birth, makeNpc } from './npc.ts';
import { makeRealm } from './realm.ts';
import { worldMonth } from './tick.ts';
import type { CharacterKnowledge, GameState, Relic, Settlement } from './state.ts';

/** Years the world lives before anyone is watching, so that grudges and marriages are already there. */
export const PRELUDE = 12;

export const emptyMind = (): CharacterKnowledge => ({
  hexes: {}, places: {}, roads: [], people: {}, factions: {}, rumours: [], memories: [], threads: [], lore: { conditions: [], recipes: [], firings: {} }, realmMap: 0, reign: '', reignSince: 0, self: null, here: null, mapRev: 0,
});

export function genesis(seed: string, mode: GameState['mode'] = 'free', prelude = PRELUDE): Ctx {
  const w = worldOf(seed);
  const s: GameState = {
    v: 1, seed, t: 0, turn: 0, mode,
    truth: {
      realm: makeRealm(seed, w.macro.provinces.length), settlements: {}, factions: {}, npcs: {}, sites: {}, graves: [], relics: {}, threads: [], rumours: [], hexDeltas: {},
      soul: { merit: 0, sin: 0, strength: 0, latents: [], aptitude: {} }, pc: null, pending: null, nextId: 1, annals: [],
    },
    mind: emptyMind(), archive: { lives: [], seals: [] }, scene: null, feed: [], feedN: 1,
  };
  const c: Ctx = { s, w };
  const g = rngOf(seed, 'genesis');
  for (const x of w.region.settlements) {
    const t: Settlement = { ...x, grain: g.float(6, 12), order: g.float(0.45, 0.75), wealth: x.kind === 'city' ? 0.7 : g.float(0.3, 0.6), health: g.float(0.6, 0.8), plague: null, corpse: 0, suspicion: g.range(0, 12), patron: null, lastHarvest: 0.9 };
    s.truth.settlements[t.id] = t;
  }
  for (const x of w.region.sites) s.truth.sites[x.id] = { ...x, spent: 0, lastUsed: -1, occupant: null };

  // Two houses whose creeds cannot both be comfortable, and the state between them.
  const [hallCreed, sectCreed] = g.pick(CONTRASTS);
  const seatOf = (kind: Settlement['kind']): Settlement | undefined => Object.values(s.truth.settlements).find((x) => x.kind === kind);
  const plan: [Settlement | undefined, string, number[]][] = [[seatOf('hall'), hallCreed, [4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 0, 0, 0, 0]], [seatOf('sect'), sectCreed, [4, 3, 3, 2, 2, 2, 1, 1, 1, 0, 0, 0]], [seatOf('outpost'), 'throne', [4, 3, 2, 2, 1, 1, 1, 0, 0]]];
  const founded = plan.flatMap(([seat, creed, ranks]) => {
    if (!seat) return [];
    const f = makeFaction(c, seat, creed, DOCTRINES[creed]?.kind === 'garrison' ? `${seat.name} Garrison` : seat.name);
    f.founded = -g.range(20, 240) * YEAR;
    ranks.forEach((rank) => { const n = makeNpc(c, { home: seat.id, job: f.kind === 'garrison' ? 'soldier' : 'disciple', faction: f.id, rank, age: [g.range(15, 22), g.range(18, 30), g.range(24, 40), g.range(38, 60), g.range(44, 66)][rank] ?? 20 }); if (rank === 4) { f.leader = n.id; n.fame += 24; } });
    return [f];
  });
  const [hall, sect, post] = founded;
  for (const t of Object.values(s.truth.settlements)) if (!t.patron) t.patron = (t.kind === 'city' ? post : t.kind === 'town' ? (g.chance(0.65) ? hall : post) : g.pick([hall, hall, sect, post]))?.id ?? null;

  for (const t of Object.values(s.truth.settlements)) {
    if (t.kind === 'hall' || t.kind === 'sect') continue;
    const jobs = [...JOBS[t.kind].filter((j) => j.need), ...rngOf(seed, 'jobs', t.id).shuffle(JOBS[t.kind].filter((j) => !j.need))];
    const n = Math.round(ROSTER[t.kind] * 0.8) - (t.kind === 'outpost' ? 6 : 0);
    for (let i = 0; i < n; i++) { const j = jobs[i % jobs.length]; if (j) makeNpc(c, { home: t.id, job: i >= jobs.length && j.need ? 'farmer' : j.id, age: g.range(17, 58) }); }
    // Some are already married, with children underfoot.
    const here = Object.values(s.truth.npcs).filter((x) => x.home === t.id && !x.faction);
    for (const w1 of here.filter((x) => x.sex === 'f')) {
      const m = here.find((x) => x.sex === 'm' && !x.spouse && Math.abs(x.born - w1.born) < 10 * YEAR && x.family !== w1.family);
      if (!m || w1.spouse || !g.chance(0.6)) continue;
      w1.spouse = m.id; m.spouse = w1.id;
      const years = Math.min(18, Math.floor(-w1.born / YEAR) - 19);
      for (let k = 0; k < 3; k++) if (years > 1 && g.chance(0.5)) { const kid = birth(c, w1, m); kid.born = -g.range(0, years) * YEAR; }
    }
  }

  // Things left lying about by people with longer names.
  const relic = (r: Omit<Relic, 'id'>): void => { const id = `i${freshId(c)}`; s.truth.relics[id] = { id, ...r }; };
  const tomb = Object.values(s.truth.sites).find((x) => x.kind === 'tomb'), caves = Object.values(s.truth.sites).filter((x) => x.kind === 'cave'), ruin = Object.values(s.truth.sites).find((x) => x.kind === 'ruin');
  if (tomb) relic({ kind: 'sword', name: relicName(g, 'sword'), about: 'Bronze, and it should not be able to hold this edge.', might: 9, art: null, teaches: null, loc: { at: 'hex', q: tomb.q, r: tomb.r }, maker: null, history: ['Buried with a duke whose name was cut from the stone.'] });
  if (ruin) { const art = composeArt(rngOf(seed, 'ruin-art'), 'sword', 3); relic({ kind: 'manual', name: manualName(g, art.name), about: 'Water-stained. Someone has argued with it in the margins.', might: 0, art, teaches: null, loc: { at: 'hex', q: ruin.q, r: ruin.r }, maker: null, history: ['Hidden under a roof beam by a monk who meant to come back.'] }); }
  const cave = caves[0];
  if (cave) { const art = composeArt(rngOf(seed, 'cave-art'), 'spell', 4); relic({ kind: 'manual', name: manualName(g, art.name), about: 'Jade leaves, thin as fingernails. The characters are warm.', might: 0, art, teaches: { skill: 'alchemy', level: 12 }, loc: { at: 'hex', q: cave.q, r: cave.r }, maker: null, history: ['Left by a cultivator who sat down in this cave and did not stand up.'] }); }
  relic({ kind: 'pendant', name: relicName(g, 'pendant'), about: 'Clouded jade. It is always the temperature of a hand.', might: 2, art: null, teaches: null, loc: { at: 'town', id: 's1' }, maker: null, history: ['Pawned four times in the same shop.'] });

  for (let m = 1; m <= prelude * 12; m++) { s.t = m * MONTH; worldMonth(c, m); }
  s.mind.reign = s.truth.realm.reign; s.mind.reignSince = s.truth.realm.reignYear;
  return c;
}
