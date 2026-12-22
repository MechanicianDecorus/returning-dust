import { rngOf, type Rng } from '../kernel/rng.ts';
import { YEAR, yearOf } from '../kernel/time.ts';
import { keyOf } from '../kernel/hex.ts';
import { clamp } from '../kernel/dmath.ts';
import type { World, HexInfo } from '../world/region.ts';
import { realmOf, standingMight } from '../data/ladders.ts';
import type { FeedEntry, GameState, HexDelta, Id, Npc, Register, Settlement } from './state.ts';
import { npcName } from './state.ts';

export interface Ctx { s: GameState; w: World }

/** Randomness for a player command: addressed by time and turn. */
export const roll = (c: Ctx, ...path: (string | number)[]): Rng => rngOf(c.s.seed, ...path, c.s.t, c.s.turn);
export const freshId = (c: Ctx): number => c.s.truth.nextId++;

const FEED_CAP = 420;
export function say(c: Ctx, reg: Register, text: string, kind: FeedEntry['kind'] = 'prose'): void {
  if (!c.s.truth.pc && kind !== 'fate') return;
  c.s.feed.push({ n: c.s.feedN++, t: c.s.t, reg, text, kind });
  if (c.s.feed.length > FEED_CAP) c.s.feed.splice(0, c.s.feed.length - FEED_CAP);
}
export const annal = (c: Ctx, text: string): void => {
  c.s.truth.annals.push({ t: c.s.t, text });
  if (c.s.truth.annals.length > 600) c.s.truth.annals.splice(0, 200);
};

export const ageOf = (x: { born: number; died?: number | null }, t: number): number => Math.floor(((x.died ?? t) - x.born) / YEAR);
export const npc = (c: Ctx, id: Id | null | undefined): Npc | undefined => (id ? c.s.truth.npcs[id] : undefined);
export const living = (c: Ctx): Npc[] => Object.values(c.s.truth.npcs).filter((n) => n.died === null);
export const livingAt = (c: Ctx, home: Id): Npc[] => Object.values(c.s.truth.npcs).filter((n) => n.died === null && n.home === home);
export const townAt = (c: Ctx, q: number, r: number): Settlement | undefined => Object.values(c.s.truth.settlements).find((s) => s.q === q && s.r === r);
export const nameOf = (c: Ctx, id: Id): string => {
  const n = c.s.truth.npcs[id];
  if (n) return npcName(n);
  if (id.startsWith('life:')) {
    const pc = c.s.truth.pc;
    if (pc && id === `life:${pc.life}`) return pcName(c);
    return c.s.archive.lives.find((l) => `life:${l.life}` === id)?.name ?? 'someone long dead';
  }
  return c.s.truth.settlements[id]?.name ?? c.s.truth.factions[id]?.name ?? c.s.truth.sites[id]?.name ?? 'someone';
};
/** The name the world currently calls the player by: a guise hides the true one. */
export const pcName = (c: Ctx): string => { const p = c.s.truth.pc; if (!p) return ''; const x = p.guise ?? p; return `${x.family} ${x.given}`.trim(); };

export function npcMight(n: Npc): number {
  const age = 1;
  const base = Math.max(standingMight('martial', n.martial), n.immortal ? standingMight('immortal', n.immortal) : 0);
  return base * (0.8 + (n.attrs.vigor + n.attrs.grace) / 80) * (1 - n.wounds * 0.4) * (n.ill ? 0.8 : 1) * age;
}
export const npcTitle = (n: Npc): string => (n.immortal ? realmOf('immortal', n.immortal.realm).name : realmOf('martial', n.martial.realm).name);

export const deltaAt = (c: Ctx, q: number, r: number): HexDelta | undefined => c.s.truth.hexDeltas[keyOf(q, r)];
export function mutateHex(c: Ctx, q: number, r: number, change: (d: HexDelta) => void): void {
  const k = keyOf(q, r), d = c.s.truth.hexDeltas[k] ?? {};
  change(d); c.s.truth.hexDeltas[k] = d;
}
export const qiAt = (c: Ctx, h: Pick<HexInfo, 'q' | 'r' | 'qi'>): number => clamp(Math.round(h.qi + (deltaAt(c, h.q, h.r)?.qi ?? 0) - (deltaAt(c, h.q, h.r)?.corpse ?? 0) * 0.3), 0, 100);
export const yearNow = (c: Ctx): number => yearOf(c.s.t);
/** "the ninth year of Quiet Harvest" */
export const reignYear = (c: Ctx): number => yearOf(c.s.t) - c.s.truth.realm.reignYear + 1;
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const pron = (sex: 'f' | 'm'): { they: string; them: string; their: string } => (sex === 'f' ? { they: 'she', them: 'her', their: 'her' } : { they: 'he', them: 'him', their: 'his' });
export const bump = (x: number, by: number, lo = 0, hi = 1): number => clamp(x + by, lo, hi);
