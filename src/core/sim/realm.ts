import { rngOf } from '../kernel/rng.ts';
import { clamp } from '../kernel/dmath.ts';
import { YEAR, yearOf } from '../kernel/time.ts';
import { dynastyName, familyName, givenName, reignName } from '../data/names.ts';
import type { Ctx } from './ctx.ts';
import { annal, bump } from './ctx.ts';
import { spread } from './rumour.ts';
import type { RealmState } from './state.ts';

export function makeRealm(seed: string, provinces: number): RealmState {
  const g = rngOf(seed, 'realm');
  return {
    dynasty: dynastyName(g), reign: reignName(g), emperor: `${familyName(g)} ${givenName(g, 'm')}`, emperorBorn: -g.range(24, 50) * YEAR, reignYear: -g.range(1, 12), mandate: g.range(48, 78),
    provinces: Array.from({ length: provinces }, () => ({ unrest: g.float(0.08, 0.35), harvest: 1 })), changes: [],
  };
}
/** The throne is far away and its weather reaches here late, but it reaches here. */
export function realmYear(c: Ctx, year: number): void {
  const r = c.s.truth.realm, g = rngOf(c.s.seed, 'realm-year', year);
  const city = c.w.region.settlements[0]?.id ?? 's1';
  let hunger = 0, unrest = 0;
  r.provinces.forEach((p, i) => {
    const h = rngOf(c.s.seed, 'province', i, year);
    p.harvest = Math.round(clamp(0.95 + h.bell() * 0.3 - (h.chance(0.07) ? 0.3 : 0), 0.4, 1.25) * 100) / 100;
    p.unrest = Math.round(clamp(p.unrest + (p.harvest < 0.7 ? 0.09 : -0.03) + (50 - r.mandate) * 0.0009 + h.bell() * 0.03, 0.02, 0.95) * 1000) / 1000;
    hunger += p.harvest; unrest += p.unrest;
  });
  hunger /= r.provinces.length; unrest /= r.provinces.length;
  const reignLen = year - r.reignYear, age = (c.s.t - r.emperorBorn) / YEAR;
  r.mandate = clamp(r.mandate + (hunger - 0.93) * 22 - unrest * 3 + 0.35 + g.bell() * 3 - (reignLen > 25 ? 0.8 : 0), 0, 100);
  const news = (weight: number, tone: 'good' | 'ill' | 'plain', text: string): void => { r.changes.push({ t: c.s.t, text }); if (r.changes.length > 30) r.changes.shift(); annal(c, text); spread(c, { kind: 'court', subject: city, place: city, tone, weight, text }); };

  if (r.mandate < 14 && g.chance(0.3 + unrest * 0.4)) {
    const old = r.dynasty;
    r.dynasty = dynastyName(g, old); r.emperor = `${familyName(g)} ${givenName(g, 'm')}`; r.emperorBorn = c.s.t - g.range(28, 48) * YEAR; r.reign = reignName(g); r.reignYear = year; r.mandate = g.range(62, 84);
    for (const p of r.provinces) p.unrest = clamp(p.unrest * 0.55, 0.05, 0.5);
    for (const s of Object.values(c.s.truth.settlements)) s.order = bump(s.order, -0.12);
    news(5, 'ill', `the ${old} dynasty has fallen. The banners at the prefecture gate say ${r.dynasty} now, in paint that is still wet`);
    // New throne, new commander.
    const post = Object.values(c.s.truth.factions).find((f) => f.kind === 'garrison');
    const head = post?.leader ? c.s.truth.npcs[post.leader] : undefined;
    if (post && head) { head.faction = null; head.rank = 0; head.job = 'hermit'; post.leader = null; }
  } else if (age > 48 && g.chance((age - 44) * 0.012)) {
    r.emperor = `${r.emperor.split(' ')[0]} ${givenName(g, 'm')}`; r.emperorBorn = c.s.t - g.range(12, 36) * YEAR; r.reign = reignName(g); r.reignYear = year; r.mandate = clamp(r.mandate + g.range(-8, 14), 0, 100);
    news(3, 'plain', `the emperor is dead; the new reign is called ${r.reign}. White cloth is three times its price`);
  } else if (g.chance(0.12)) {
    const [text, order, mandate] = g.pick([
      ['an edict forbids open cultivation within a hundred li of any prefecture seat', 0.02, 1], ['the salt tax has doubled', -0.04, -2], ['the court has pardoned everyone jailed for debt, and no one for anything else', 0.02, 3],
      ['the court is buying girls and falcons again', -0.02, -4], ['a canal has been ordered, and every tenth man with it', -0.03, 1],
    ] as const);
    r.mandate = clamp(r.mandate + mandate, 0, 100);
    for (const s of Object.values(c.s.truth.settlements)) s.order = bump(s.order, order);
    news(2, 'plain', text);
  }
}
export const reignAt = (r: RealmState, t: number): string => `year ${yearOf(t) - r.reignYear + 1} of ${r.reign}`;
