import { rngOf } from '../kernel/rng.ts';
import { clamp } from '../kernel/dmath.ts';
import { YEAR } from '../kernel/time.ts';
import { disc } from '../kernel/hex.ts';
import { CONDITIONS } from '../data/conditions.ts';
import { ITEMS } from '../data/items.ts';
import { HERBS } from '../data/herbs.ts';
import type { Ctx } from './ctx.ts';
import { annal, bump, deltaAt } from './ctx.ts';
import { spread } from './rumour.ts';
import type { Settlement } from './state.ts';
import { link } from './state.ts';

const CAPACITY: Record<Settlement['kind'], number> = { city: 60000, town: 14000, village: 1900, outpost: 1400, hall: 260, sect: 200 };

/** This year's weather, the same for everyone in the prefecture. 0.45 is drought, 1.2 a year to name children after. */
export function harvestOf(c: Ctx, year: number): number {
  const g = rngOf(c.s.seed, 'harvest', year);
  const base = 0.9 + g.bell() * 0.42 - (g.chance(0.09) ? 0.32 : 0);
  return clamp(base + (c.s.truth.realm.mandate - 50) * 0.0018, 0.42, 1.25);
}
export function settlementMonth(c: Ctx, s: Settlement, m: number): void {
  const g = rngOf(c.s.seed, 'town', s.id, m), month = (m % 12) + 1, year = Math.floor(m / 12);
  const unrest = c.s.truth.realm.provinces[c.w.region.province]?.unrest ?? 0.2;
  if (month === 9) {
    const h = harvestOf(c, year) * g.float(0.92, 1.08) * (1 - clamp(s.corpse, 0, 1) * 0.3) * (0.82 + s.order * 0.25) * (1 - unrest * 0.1);
    s.lastHarvest = h; s.grain = clamp(s.grain + 12.9 * h, 0, 24);
    if (h < 0.62 && s.kind === 'town') spread(c, { kind: 'famine', subject: s.id, place: s.id, tone: 'ill', weight: 2, text: `the harvest failed around ${link(s.id, s.name)}; they are grinding elm bark` });
  }
  s.grain = clamp(s.grain - 1 - Math.max(0, s.grain - 12) * 0.05, 0, 24);
  // Merchants move grain toward hunger, if the roads are safe enough.
  if (s.grain < 3) { s.grain = clamp(s.grain + s.wealth * s.order * 1.3, 0, 24); s.wealth = bump(s.wealth, -0.01); }

  s.order = bump(s.order, (0.66 - unrest * 0.3 - s.order) * 0.03 + g.bell() * 0.018 - (s.grain <= 0.2 ? 0.05 : 0));
  s.wealth = bump(s.wealth, (0.52 - s.wealth) * 0.02 + (s.order - 0.5) * 0.012 + g.bell() * 0.012);
  const here = deltaAt(c, s.q, s.r);
  let grave = 0;
  for (const h of disc(s, 1)) grave += c.s.truth.hexDeltas[`${h.q},${h.r}`]?.corpse ?? 0;
  s.corpse = clamp(grave / 40, 0, 1);
  if (here?.corpse) here.corpse = Math.max(0, here.corpse - 0.35);
  s.health = bump(s.health, (0.72 - s.corpse * 0.3 - (s.grain < 1 ? 0.3 : 0) - s.health) * 0.06);

  // Pestilence follows hunger and corpses, and walks the roads.
  if (s.plague) {
    const cond = CONDITIONS[s.plague.id];
    s.plague.level += g.float(-0.17, 0.1) - s.health * 0.05;
    s.pop *= 1 - (cond?.lethal ?? 0.1) * s.plague.level * 0.06; s.health = bump(s.health, -0.03); s.wealth = bump(s.wealth, -0.02);
    if (s.plague.level <= 0.05) { s.plague = null; spread(c, { kind: 'plague-end', subject: s.id, place: s.id, tone: 'good', weight: 1, text: `the vinegar pots are off the doorsteps at ${link(s.id, s.name)}` }); }
    else if (s.plague.level > 0.4 && g.chance(0.12)) {
      const road = c.w.region.roads.find((r) => (r.a === s.id || r.b === s.id) && g.chance(0.5));
      const next = road ? c.s.truth.settlements[road.a === s.id ? road.b : road.a] : undefined;
      if (next && !next.plague && next.kind !== 'sect') outbreak(c, next, s.plague.id, 0.35);
    }
  } else if (s.kind !== 'sect' && s.kind !== 'hall' && g.chance(0.0011 * (1 + (0.8 - s.health) * 6 + s.corpse * 5 + (s.grain < 1 ? 3 : 0)))) outbreak(c, s, month >= 7 && month <= 10 ? 'flux' : g.pick(['flux', 'redspot']), g.float(0.4, 0.9));

  const room = 1 - s.pop / CAPACITY[s.kind];
  s.pop = Math.max(s.kind === 'village' ? 60 : 90, s.pop * (1 + 0.0016 * room * (s.grain > 3 ? 1.6 : 0.3) - (s.grain <= 0.2 ? 0.012 : 0)));
  s.suspicion = clamp(s.suspicion - 0.9, 0, 100);
}
export function outbreak(c: Ctx, s: Settlement, id: string, level: number): void {
  s.plague = { id, level };
  annal(c, `${CONDITIONS[id]?.name ?? id} broke out at ${s.name}`);
  spread(c, { kind: 'plague', subject: s.id, place: s.id, tone: 'ill', weight: 3, text: `there is ${(CONDITIONS[id]?.name ?? 'sickness').toLowerCase()} at ${link(s.id, s.name)}. Two streets are roped off` });
}
/** What an item costs here today, in its own coin. */
export function priceOf(s: Settlement, id: string): number {
  const it = ITEMS[id];
  if (!it) return 1;
  let m = 1.25 - s.wealth * 0.4 + (1 - s.order) * 0.3;
  const h = HERBS[id];
  if (h?.kind === 'herb') {
    m *= s.grain < 2 ? 1.3 : 1;
    const cure = s.plague ? CONDITIONS[s.plague.id]?.cure : null;
    if (cure && h.principles.includes(cure)) m *= 1 + (s.plague?.level ?? 0) * 2.5;
  }
  return Math.max(0.02, Math.round(it.price * m * 100) / 100);
}
export const YEARS = YEAR;
