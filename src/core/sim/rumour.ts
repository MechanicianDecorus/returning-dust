import { rngOf } from '../kernel/rng.ts';
import { DAY, MONTH, YEAR } from '../kernel/time.ts';
import { clamp } from '../kernel/dmath.ts';
import { Heap } from '../world/heap.ts';
import type { Ctx } from './ctx.ts';
import { freshId } from './ctx.ts';
import { sway } from './karma.ts';
import type { Id, Rumour } from './state.ts';

/** News leaves by road the day it happens. Bad roads and bad order slow it; each stop is another mouth. */
export function spread(c: Ctx, r: Omit<Rumour, 'id' | 't' | 'reach'> & { by?: 'courier' | 'jade' }): Rumour {
  const { by, ...rest } = r;
  const reach: Rumour['reach'] = {};
  const heap = new Heap<{ id: Id; hops: number }>();
  heap.push(c.s.t, { id: r.place, hops: 0 });
  for (let top = heap.pop(); top; top = heap.pop()) {
    const { id, hops } = top.v;
    if (reach[id] || !c.s.truth.settlements[id]) continue;
    if (hops > 1 + r.weight * 2) continue;
    reach[id] = { t: Math.round(top.cost), hops };
    if (by === 'jade') continue;
    for (const road of c.w.region.roads) {
      const next = road.a === id ? road.b : road.b === id ? road.a : null;
      if (!next || reach[next]) continue;
      const order = c.s.truth.settlements[next]?.order ?? 0.5;
      const linger = rngOf(c.s.seed, 'linger', c.s.truth.nextId, next).range(1, 9) * DAY;
      heap.push(top.cost + road.watches * (road.grade === 'highway' ? 0.8 : 1.4) * (1.6 - order) + linger, { id: next, hops: hops + 1 });
    }
  }
  const out: Rumour = { ...rest, id: freshId(c), t: c.s.t, reach };
  c.s.truth.rumours.push(out);
  return out;
}
/** Rumours that have reached a place by now, newest first. */
export const heardAt = (c: Ctx, place: Id): Rumour[] =>
  c.s.truth.rumours.filter((r) => { const h = r.reach[place]; return h && h.t <= c.s.t; }).sort((a, b) => b.t - a.t || b.id - a.id);

const SWELL = ['They say ', 'The way it is told here, ', 'A carter swears that ', 'If you believe the innkeeper, ', 'By the time it reached this table: '];
/** The same news after some number of mouths. Detail blurs; numbers grow. */
export function retell(c: Ctx, r: Rumour, place: Id): string {
  const hops = r.reach[place]?.hops ?? 0;
  if (hops === 0) return r.text;
  const g = rngOf(c.s.seed, 'retell', r.id, place);
  let text = r.text;
  if (hops >= 2) text = text.replace(/\b(two|three|four|five|six)\b/g, (w) => (g.chance(0.5) ? ({ two: 'five', three: 'a dozen', four: 'ten', five: 'twenty', six: 'thirty' }[w] ?? w) : w));
  if (hops >= 4 && g.chance(0.5)) text = text.replace(/\[\[n\d+\|[^\]]+\]\]/, g.pick(['someone whose name got lost on the road', 'a person from downriver', 'some master or other']));
  const lead = g.pick(SWELL);
  return lead + (text.startsWith('[[') ? text : text.charAt(0).toLowerCase() + text.slice(1));
}
/** Townsfolk change their minds about the player's name only when the news arrives. */
export function arrivals(c: Ctx, from: number, to: number): void {
  for (const r of c.s.truth.rumours) {
    if (!r.subject.startsWith('life:') || r.tone === 'plain') continue;
    for (const id of Object.keys(r.reach)) {
      const h = r.reach[id];
      if (!h || h.t <= from || h.t > to) continue;
      for (const n of Object.values(c.s.truth.npcs)) if (n.died === null && n.home === id) {
        const sympathy = r.tone === 'good' ? 1 + n.nature.mercy * 0.4 : -(1 + n.nature.honour * 0.5);
        sway(c, n.id, r.subject, clamp(sympathy * r.weight * 2.4, -14, 12));
      }
    }
  }
}
export function pruneRumours(c: Ctx): void {
  const t = c.s.t;
  c.s.truth.rumours = c.s.truth.rumours.filter((r) => t - r.t < (r.weight >= 4 ? 6 * YEAR : r.weight >= 2 ? 18 * MONTH : 6 * MONTH));
  if (c.s.truth.rumours.length > 160) c.s.truth.rumours = [...c.s.truth.rumours].sort((a, b) => b.weight - a.weight || b.t - a.t).slice(0, 160).sort((a, b) => a.id - b.id);
}
