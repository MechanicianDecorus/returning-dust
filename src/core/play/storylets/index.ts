import { YEAR } from '../../kernel/time.ts';
import type { Ctx } from '../../sim/ctx.ts';
import { roll, say } from '../../sim/ctx.ts';
import type { Choice, Pending, Scene } from '../../sim/state.ts';
import { isDying } from '../time.ts';
import { ADEPT, TRACK_CODES } from './adept.ts';
import { FOX } from './fox.ts';
import type { Cast, Storylet, X } from './kit.ts';
import { stage } from './kit.ts';
import { MORTAL } from './mortal.ts';
import { PLANT } from './plant.ts';
import { SHARED } from './shared.ts';

export const STORYLETS: readonly Storylet[] = [...MORTAL, ...FOX, ...PLANT, ...ADEPT, ...SHARED];
const BY_ID = new Map(STORYLETS.map((s) => [s.id, s]));
type Story = Extract<Pending, { kind: 'story' }>;

/** Perhaps something happens. Returns true if the page has turned. */
export function rollStorylet(c: Ctx, on: 'road' | 'dwell', chance: number): boolean {
  if (c.s.scene || c.s.truth.pending || !c.s.truth.pc) return false;
  const g = roll(c, 'storylet', on), x = stage(c, 'weigh');
  const pool = STORYLETS.filter((s) => s.on.includes(on)).map((s) => ({ s, w: rested(c, s) ? s.weight(x) : 0 })).filter((z) => z.w > 0);
  // Something urgent, such as plague or an exorcist, does not wait for its turn.
  const urgent = pool.reduce((a, z) => Math.max(a, z.w), 0);
  if (!pool.length || !g.chance(Math.min(0.95, chance * (urgent >= 12 ? 3.5 : 1)))) return false;
  for (let i = 0; i < 5; i++) {
    const pick = g.weighted(pool, (z) => z.w); if (!pick) return false;
    if (openStorylet(c, pick.s.id)) return true;
    pick.w = 0;
  }
  return false;
}
function rested(c: Ctx, s: Storylet): boolean { const last = c.s.truth.pc?.flags[`ev:${s.id}`]; return last === undefined || c.s.t - last >= s.every * YEAR; }

export function openStorylet(c: Ctx, id: string, n = 0): boolean {
  const s = BY_ID.get(id); if (!s) return false;
  const x = stage(c, `cast:${id}`), cast: Cast | null = s.cast ? s.cast(x) : {};
  if (!cast) return false;
  const p: Story = { kind: 'story', id, npc: cast.npc?.id ?? null, other: cast.other?.id ?? null, site: cast.site?.id ?? null, n: cast.n ?? n };
  c.s.truth.pending = p; c.s.truth.pc!.flags[`ev:${id}`] = c.s.t;
  const y = at(c, p, 'body');
  c.s.scene = { kind: 'story', register: s.reg, title: s.title, body: s.body(y).split('\n\n'), choices: s.choices(y).map(({ run: _run, ...rest }): Choice => rest) } satisfies Scene;
  return true;
}
const at = (c: Ctx, p: Story, key: string): X => stage(c, `${key}:${p.id}`, p);

export function resolveStorylet(c: Ctx, p: Story, choice: string): void {
  const s = BY_ID.get(p.id), x = at(c, p, `run:${choice}`), pick = s?.choices(x).find((z) => z.id === choice);
  c.s.truth.pending = null; c.s.scene = null;
  if (!s || !pick || pick.disabled) return;
  const text = pick.run(x);
  if (text) say(c, s.reg, text);
  if (x.p.hp <= 0 && !isDying(c)) x.p.hp = 1;
}
export { TRACK_CODES };
