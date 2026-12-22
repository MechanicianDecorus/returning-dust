import { clamp } from '../kernel/dmath.ts';
import type { Ctx } from './ctx.ts';
import { freshId, npc } from './ctx.ts';
import type { Id, KarmaKind, Thread } from './state.ts';

export function bind(c: Ctx, from: Id, to: Id, kind: KarmaKind, weight: number, why: string): Thread {
  const open = c.s.truth.threads.find((t) => t.from === from && t.to === to && t.kind === kind && t.settled === null);
  if (open) { open.weight = clamp(open.weight + weight * 0.7, 0, 100); open.why = why; open.t = c.s.t; return open; }
  const t: Thread = { id: freshId(c), from, to, kind, weight: clamp(weight, 0, 100), why, t: c.s.t, settled: null };
  c.s.truth.threads.push(t);
  return t;
}
export const threadsOf = (c: Ctx, id: Id): Thread[] => c.s.truth.threads.filter((t) => t.settled === null && (t.from === id || t.to === id));
export const owed = (c: Ctx, from: Id, to: Id, kind: KarmaKind): number => c.s.truth.threads.find((t) => t.settled === null && t.from === from && t.to === to && t.kind === kind)?.weight ?? 0;
export function settle(c: Ctx, from: Id, to: Id, kinds?: readonly KarmaKind[]): number {
  let n = 0;
  for (const t of c.s.truth.threads) if (t.settled === null && t.from === from && t.to === to && (!kinds || kinds.includes(t.kind))) { t.settled = c.s.t; n += t.weight; }
  return n;
}
/** How someone feels. Warm deeds and wrongs move it; it never leaves -100..100. */
export function sway(c: Ctx, who: Id, toward: Id, by: number): number {
  const n = npc(c, who);
  if (!n) return 0;
  const now = clamp((n.regard[toward] ?? 0) + by, -100, 100);
  if (Math.round(now) === 0) delete n.regard[toward]; else n.regard[toward] = Math.round(now * 10) / 10;
  return now;
}
export const regard = (c: Ctx, who: Id, toward: Id): number => npc(c, who)?.regard[toward] ?? 0;

/** Threads whose ends are both gone, or settled long ago, are let go. Threads to a player's past lives outlast NPC graves. */
export function pruneThreads(c: Ctx): void {
  const alive = (id: Id): boolean => id.startsWith('life:') || c.s.truth.npcs[id]?.died === null;
  const t = c.s.t;
  c.s.truth.threads = c.s.truth.threads.filter((x) => {
    if (x.settled !== null) return t - x.settled < 1440 * 5;
    if (!alive(x.from) || !alive(x.to)) return false;
    return x.weight > 2;
  });
}
