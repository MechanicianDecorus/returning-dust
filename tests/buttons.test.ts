/** Invariant 5. Press everything that is offered, each time from the same moment, and see that something came of it. */
import { describe, expect, it } from 'vitest';
import { ORIGINS } from '../src/core/data/origins.ts';
import { rngOf } from '../src/core/kernel/rng.ts';
import type { Command } from '../src/core/play/commands.ts';
import { Engine } from '../src/core/play/engine.ts';
import { project } from '../src/core/view/project.ts';
import { start } from './help.ts';

/** Everything except the count of commands: a press that only counts itself has done nothing. */
const world = (e: Engine): string => { const { turn: _t, ...s } = e.state; return JSON.stringify(s); };
const page = (e: Engine): string => { const { turn: _t, actions: _a, ...v } = project(e.state, []); return JSON.stringify(v); };
describe.each(Object.keys(ORIGINS))('%s', (origin) => {
  it('has no button that does nothing', () => {
    const e = start(origin, `buttons-${origin}`), g = rngOf('buttons', origin), pressed = new Set<string>(); let presses = 0;
    for (let i = 0; i < 46 && e.state.truth.pc; i++) {
      const s = e.state.scene, offers: { id: string; cmd: Command }[] = s ? s.choices.filter((c) => !c.disabled).map((c) => ({ id: `${s.kind}:${c.id.replace(/\d+/g, '#')}`, cmd: { do: 'choose', id: c.id } })) : e.actions().filter((a) => !a.disabled).flatMap((a) => (a.spans ?? [{ cmd: a.cmd }]).map((x) => ({ id: a.id.replace(/\d+/g, '#'), cmd: x.cmd })));
      expect(offers.length, 'there is always something to do').toBeGreaterThan(0);
      const fresh = offers.filter((o) => !pressed.has(o.id)); let save: ReturnType<Engine['save']> | null = null;
      for (const o of fresh) { if (pressed.has(o.id)) continue; pressed.add(o.id); save ??= e.save(); const twin = Engine.load(save), before = world(twin), seen = page(twin), r = twin.dispatch(o.cmd); expect(r.ok, `${o.id} was offered and refused`).toBe(true); expect(world(twin) === before, `${o.id} changed nothing`).toBe(false); expect(page(twin) === seen, `${o.id} changed nothing that can be seen`).toBe(false); presses++; }
      if (!s) for (const a of e.actions()) if (a.disabled !== undefined && a.disabled !== null) expect(a.disabled.length, a.id).toBeGreaterThan(8);
      e.dispatch(g.pick(offers).cmd);
    }
    expect(presses).toBeGreaterThan(8);
  });
});
