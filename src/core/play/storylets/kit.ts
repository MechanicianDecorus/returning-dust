import type { Cap } from '../../data/caps.ts';
import { clamp, odds } from '../../kernel/dmath.ts';
import { distance } from '../../kernel/hex.ts';
import type { Rng } from '../../kernel/rng.ts';
import type { Ctx } from '../../sim/ctx.ts';
import { ageOf, cap, livingAt, npc, pron, roll, townAt } from '../../sim/ctx.ts';
import type { Choice, Id, Npc, PlayerBody, Register, Settlement, Site } from '../../sim/state.ts';
import { lifeId, link, npcName } from '../../sim/state.ts';
import { weave } from '../../prose/grammar.ts';
import { capsOf, me, pcAge } from '../body.ts';

/** Everything an event can lean on: a body, a place, and people who exist. */
export interface X {
  c: Ctx; p: PlayerBody; g: Rng; id: Id; caps: Set<Cap>; age: number;
  town: Settlement | null; near: Settlement | null;
  npc: Npc | null; other: Npc | null; site: Site | null; n: number;
}
export interface Cast { npc?: Npc | undefined; other?: Npc | undefined; site?: Site | undefined; n?: number }
export interface StoryChoice extends Choice { run(x: X): string }
export interface Storylet {
  id: string; on: readonly ('road' | 'dwell' | 'called')[]; reg: Register; title: string;
  /** Years before it may come round again. 999 is once a life. */
  every: number;
  weight(x: X): number;
  /** Find the people it needs. Null means the prefecture has nobody for the part. */
  cast?(x: X): Cast | null;
  body(x: X): string;
  choices(x: X): StoryChoice[];
}

export function stage(c: Ctx, key: string, cast: { npc?: Id | null; other?: Id | null; site?: Id | null; n?: number } = {}): X {
  const p = me(c), town = townAt(c, p.q, p.r) ?? null;
  const near = town ?? Object.values(c.s.truth.settlements).filter((s) => distance(s, p) <= 6 && s.kind !== 'sect').sort((a, b) => distance(a, p) - distance(b, p) || (a.id < b.id ? -1 : 1))[0] ?? null;
  return { c, p, g: roll(c, 'story', key), id: lifeId(p.life), caps: capsOf(p), age: pcAge(c, p), town, near, npc: npc(c, cast.npc) ?? null, other: npc(c, cast.other) ?? null, site: cast.site ? c.s.truth.sites[cast.site] ?? null : null, n: cast.n ?? 0 };
}
/** Living people of the nearest place who fit. */
export const folk = (x: X, ok: (n: Npc, age: number) => boolean): Npc[] => (x.near ? livingAt(x.c, x.near.id).filter((n) => ok(n, ageOf(n, x.c.s.t))) : []);
export const one = (x: X, ok: (n: Npc, age: number) => boolean): Npc | undefined => { const l = folk(x, ok); return l.length ? x.g.pick(l) : undefined; };
export const feels = (x: X, n: Npc | null): number => n?.regard[x.id] ?? 0;
export const kinOf = (x: X, n: Npc): boolean => n.id === x.p.spouse || x.p.kids.includes(n.id);
export const test = (x: X, mine: number, against: number): boolean => x.g.chance(clamp(odds(mine, against), 0.06, 0.95));
export const tell = (x: X, text: string, more: Record<string, string | number> = {}): string => {
  const w = pron(x.npc?.sex ?? 'm'), o = pron(x.other?.sex ?? 'f');
  return weave(x.g, text, {
    who: x.npc ? link(x.npc.id, npcName(x.npc)) : 'someone', given: x.npc?.given ?? 'someone', they: w.they, them: w.them, their: w.their, They: cap(w.they), Their: cap(w.their),
    other: x.other ? link(x.other.id, npcName(x.other)) : 'someone else', ogiven: x.other?.given ?? 'the other', othey: o.they, othem: o.them, otheir: o.their,
    place: x.near ? link(x.near.id, x.near.name) : 'the nearest village', site: x.site ? link(x.site.id, x.site.name) : 'a place', ...more,
  });
};
export const attr = (x: X, k: keyof PlayerBody['attrs'], by: number): void => { x.p.attrs[k] = Math.round(clamp(x.p.attrs[k] + by, 1, 40) * 100) / 100; };
export const mood = (x: X, by: number): void => { x.p.mood = clamp(x.p.mood + by, 0, 100); };
