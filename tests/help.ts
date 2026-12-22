import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ORIGINS } from '../src/core/data/origins.ts';
import { Engine } from '../src/core/play/engine.ts';
import type { NewGame } from '../src/core/play/commands.ts';
import { ambitionsFor } from '../src/core/play/spec.ts';
import type { Ctx } from '../src/core/sim/ctx.ts';
import type { PlayerBody } from '../src/core/sim/state.ts';

export const ROOT = new URL('../src/', import.meta.url).pathname;
export function sources(dir: string): { path: string; text: string }[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => ({ path: join(dir, f), text: readFileSync(join(ROOT, dir, f), 'utf8') }));
}
/** Code with comments and strings taken out, so that a word in a sentence is not mistaken for a call. */
export const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
export const game = (origin: string, seed = `test-${origin}`): NewGame => { const o = ORIGINS[origin]!; return { seed, mode: 'free', life: { species: o.species, origin, family: 'Test', given: 'Person', sex: 'f', ambition: ambitionsFor(origin)[0]!.id, bonus: {} } }; };
/** A short history before play keeps tests quick. The world is as real, only younger. */
export const start = (origin: string, seed?: string, prelude = 1): Engine => Engine.create(game(origin, seed), prelude);
export const pc = (c: Ctx): PlayerBody => c.s.truth.pc!;
export const pick = (e: Engine, id: string): void => { const r = e.dispatch({ do: 'choose', id }); if (!r.ok) throw new Error(`${id}: ${r.why}. Offered: ${e.state.scene?.choices.map((x) => x.id).join(', ')}`); };
