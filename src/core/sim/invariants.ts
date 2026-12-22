import type { Ctx } from './ctx.ts';
import { ageOf, living } from './ctx.ts';
import { activeFactions } from './faction.ts';

/** True statements about any reachable world. Used by soak, bots and tests. */
export function checkInvariants(c: Ctx): string[] {
  const out: string[] = [], t = c.s.truth;
  const folk = living(c);
  if (folk.length < 80 || folk.length > 420) out.push(`named population out of band: ${folk.length}`);
  for (const s of Object.values(t.settlements)) {
    if (!(s.grain >= 0 && s.grain <= 24)) out.push(`${s.id} grain ${s.grain}`);
    for (const k of ['order', 'wealth', 'health', 'corpse'] as const) if (!(s[k] >= 0 && s[k] <= 1)) out.push(`${s.id} ${k} ${s[k]}`);
    if (!(s.pop >= 50 && s.pop < 80000)) out.push(`${s.id} population ${s.pop}`);
    if (s.patron && !t.factions[s.patron]) out.push(`${s.id} patron missing`);
  }
  for (const f of activeFactions(c)) {
    if (!Number.isFinite(f.treasury) || f.treasury < -60 || f.treasury > 900) out.push(`${f.id} treasury ${f.treasury}`);
    if (!(f.discipline > 0 && f.discipline < 1)) out.push(`${f.id} discipline ${f.discipline}`);
    if (f.leader && !f.leader.startsWith('life:') && t.npcs[f.leader]?.faction !== f.id && t.npcs[f.leader]?.died === null) out.push(`${f.id} is led by an outsider`);
  }
  for (const n of Object.values(t.npcs)) {
    if (n.died === null && n.spouse && t.npcs[n.spouse] && t.npcs[n.spouse]?.spouse !== n.id && !n.spouse.startsWith('life:')) out.push(`${n.id} marriage is one-sided`);
    if (n.died === null && ageOf(n, c.s.t) > n.span + 1) out.push(`${n.id} outlived their span`);
    if (n.died === null && !t.settlements[n.home]) out.push(`${n.id} is homeless`);
    if (n.faction && !t.factions[n.faction]) out.push(`${n.id} faction missing`);
  }
  if (t.rumours.length > 200) out.push(`rumours ${t.rumours.length}`);
  if (t.threads.length > 900) out.push(`threads ${t.threads.length}`);
  if (!t.realm.emperor || !t.realm.dynasty) out.push('no emperor');
  const bad = findBadNumber(c.s, 'state');
  if (bad) out.push(`not a finite number at ${bad}`);
  if (JSON.stringify(c.s).length > 4_000_000) out.push('state over 4 MB');
  return out;
}
function findBadNumber(x: unknown, path: string): string | null {
  if (typeof x === 'number') return Number.isFinite(x) ? null : path;
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { const b = findBadNumber(v, `${path}.${k}`); if (b) return b; }
  if (typeof x === 'undefined') return `${path} (undefined)`;
  return null;
}
export function census(c: Ctx): { pop: number; named: number; grain: number; order: number; wealth: number; minTreasury: number; maxTreasury: number; factions: number; generations: number } {
  const towns = Object.values(c.s.truth.settlements), folk = living(c), fs = activeFactions(c), mean = (f: (s: (typeof towns)[number]) => number): number => towns.reduce((a, s) => a + f(s), 0) / towns.length;
  return { pop: towns.reduce((a, s) => a + s.pop, 0), named: folk.length, grain: mean((s) => s.grain), order: mean((s) => s.order), wealth: mean((s) => s.wealth), minTreasury: Math.min(...fs.map((f) => f.treasury)), maxTreasury: Math.max(...fs.map((f) => f.treasury)), factions: fs.length, generations: Math.max(...folk.map((n) => n.gen)) };
}
