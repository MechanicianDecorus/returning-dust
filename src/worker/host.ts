/** The far side of the wall: owns the engine, answers calls. Has no idea that it is in a worker, so tests can hold it directly. */
import { Engine } from '../core/play/engine.ts';
import { capsOf } from '../core/play/body.ts';
import { packetFor } from '../core/play/social.ts';
import { suggestName } from '../core/play/birth.ts';
import { planRoute } from '../core/play/travel.ts';
import { project } from '../core/view/project.ts';
import type { View } from '../core/view/project.ts';
import type { Ground, Sheet } from '../core/view/maps.ts';
import { hexNote, hexXY, landSheet, realmSheet, regionBox, REALM_BOX } from '../core/view/maps.ts';
import type { Ask } from './protocol.ts';

export class Host {
  private engine: Engine | null = null;
  private get e(): Engine { if (!this.engine) throw new Error('No scroll is open.'); return this.engine; }
  private view(): View {
    // Only these fields cross the wall. `truth` stays behind.
    const { mind, archive, scene, feed, t, turn, mode, seed } = this.e.state;
    return project({ mind, archive, scene, feed, t, turn, mode, seed }, this.e.actions());
  }
  private ground(): Ground { const { name, col0, row0 } = this.e.ctx.w.region; return { name, col0, row0 }; }

  handle(ask: Ask, progress: (done: number) => void = () => undefined): unknown {
    switch (ask.call) {
      case 'new': this.engine = Engine.create(ask.game); return this.view();
      case 'load': this.engine = Engine.load(ask.save); return this.view();
      case 'do': { const r = this.e.dispatch(ask.cmd, progress); if (!r.ok) throw new Error(r.why); return this.view(); }
      case 'save': return this.e.save();
      case 'verify': { const t0 = Date.now(), again = Engine.replay(this.e.game, this.e.log, progress); return { same: again.hash() === this.e.hash(), commands: this.e.log.length, ms: Date.now() - t0 }; }
      case 'packet': return packetFor(this.e.ctx, ask.stance, ask.text);
      case 'names': return suggestName(ask.seed, ask.species, ask.sex, ask.n);
      case 'map': return this.map(ask);
      case 'hex': {
        const s = this.e.state, p = s.truth.pc, to = { q: ask.q, r: ask.r }, refuse = this.e.refuse({ do: 'travel', ...to });
        const route = p && !refuse ? planRoute(s.mind, capsOf(p).has('trailwise'), p, to) : null;
        return { ...hexNote(s.mind, ask.q, ask.r, route, s.t), refuse };
      }
    }
  }
  private map(ask: Extract<Ask, { call: 'map' }>): Sheet {
    const { mind } = this.e.state, { w } = this.e.ctx, g = this.ground(), full = regionBox(g);
    if (ask.scale === 'realm') return realmSheet(mind, w.seed, w.macro, g, ask.box ?? REALM_BOX);
    if (ask.box) return landSheet(mind, w.seed, g, ask.scale, ask.box);
    if (ask.scale === 'region') return landSheet(mind, w.seed, g, 'region', full);
    const at = mind.here ? hexXY(mind.here.q, mind.here.r) : { x: full.x + full.w / 2, y: full.y + full.h / 2 };
    return landSheet(mind, w.seed, g, 'local', { x: at.x - 7, y: at.y - 6, w: 14, h: 12 });
  }
}
