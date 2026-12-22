import { rngOf } from '../kernel/rng.ts';
import { DAY, MONTH } from '../kernel/time.ts';
import { clamp } from '../kernel/dmath.ts';
import type { Ctx } from './ctx.ts';
import { ageOf, annal, bump, living } from './ctx.ts';
import { activeFactions, factionMonth, refound } from './faction.ts';
import { pruneThreads } from './karma.ts';
import { enlist, feuds, npcMonth, pruneDead, replenish } from './npc.ts';
import { realmYear } from './realm.ts';
import { arrivals, pruneRumours, spread } from './rumour.ts';
import { settlementMonth } from './settlement.ts';
import type { Npc } from './state.ts';
import { link, npcName } from './state.ts';

/** One month of the world. Everything here is addressed by month, so it never depends on what the player clicked. */
export function worldMonth(c: Ctx, m: number): void {
  for (const s of Object.values(c.s.truth.settlements)) settlementMonth(c, s, m);
  for (const f of activeFactions(c)) factionMonth(c, f, m);
  const crowds = new Map<string, Npc[]>();
  const all = living(c);
  for (const n of all) { const l = crowds.get(n.home); if (l) l.push(n); else crowds.set(n.home, [n]); }
  for (const n of all) if (n.died === null) npcMonth(c, n, m, crowds.get(n.home) ?? []);
  feuds(c, m); replenish(c, m); refound(c, m); calendar(c, m);
  arrivals(c, c.s.t - MONTH, c.s.t);
  for (const x of Object.values(c.s.truth.sites)) x.spent = Math.max(0, x.spent - 0.04);
  if (m % 12 === 0) { realmYear(c, m / 12); pruneRumours(c); pruneThreads(c); pruneDead(c); }
}

/** Days the whole prefecture waits for. */
function calendar(c: Ctx, m: number): void {
  const year = Math.floor(m / 12), month = (m % 12) + 1, g = rngOf(c.s.seed, 'calendar', m);
  const sect = activeFactions(c).find((f) => f.kind === 'sect'), hall = activeFactions(c).find((f) => f.kind === 'hall');
  const city = c.w.region.settlements[0]?.id ?? 's1';
  if (sect && year % 5 === 0 && month === 2) spread(c, { kind: 'gate', subject: sect.id, place: city, tone: 'plain', weight: 3, text: `${link(sect.id, sect.name)} will bring the ${link('term:stele', 'testing stele')} down the mountain next month. Mothers are washing children who were already clean` });
  if (sect && year % 5 === 0 && month === 3) {
    let taken = 0;
    for (const n of living(c)) { const a = ageOf(n, c.s.t); if (n.root > 0 && !n.immortal && a >= 8 && a <= 22 && !n.faction && taken < 3 && g.chance(0.75)) { enlist(c, n, sect, 0); taken++; spread(c, { kind: 'chosen', subject: n.id, place: n.home, tone: 'good', weight: 2, text: `the stele lit for ${link(n.id, npcName(n))}. They walked up the mountain the same evening and did not take a coat` }); } }
  }
  if (hall && year % 6 === 3 && month === 8) {
    const field = living(c).filter((n) => n.martial.realm >= 2 && !n.immortal && ageOf(n, c.s.t) < 60);
    const champ = g.weighted(field, (n) => n.martial.realm * n.martial.realm * (0.5 + g.next()));
    if (champ) { champ.fame += 16; annal(c, `${npcName(champ)} took the assembly at ${hall.name}`); spread(c, { kind: 'assembly', subject: champ.id, place: hall.seat, tone: 'good', weight: 3, text: `${link(champ.id, npcName(champ))} took first place at the autumn assembly. The last bout was four breaths long` }); }
  }
  if (g.chance(0.006)) {
    const villages = Object.values(c.s.truth.settlements).filter((s) => s.kind === 'village');
    const v = g.pick(villages);
    v.pop *= 0.94; v.order = bump(v.order, -0.15); v.health = bump(v.health, -0.08);
    annal(c, `a beast tide struck ${v.name}`);
    spread(c, { kind: 'beasts', subject: v.id, place: v.id, tone: 'ill', weight: 3, text: `beasts came out of the hills at ${link(v.id, v.name)}, all kinds together, not hunting, running from something` });
    for (const x of Object.values(c.s.truth.sites)) if (x.kind === 'lair') x.spent = clamp(x.spent - 0.5, 0, 1);
  }
}
export const DAYS = DAY;
