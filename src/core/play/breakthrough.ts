import type { TrackId } from '../data/ladders.ts';
import { DAY } from '../kernel/time.ts';
import type { Ctx } from '../sim/ctx.ts';
import { roll, townAt } from '../sim/ctx.ts';
import { spread } from '../sim/rumour.ts';
import { lifeId, link } from '../sim/state.ts';
import { surface } from '../samsara/memory.ts';
import { pickWeave } from '../prose/grammar.ts';
import { composeArt } from './arts.ts';
import { attemptWall, capsOf, me, milestone } from './body.ts';
import { pass } from './time.ts';

const OPEN: Partial<Record<TrackId, readonly string[]>> = {
  martial: ['{Something that has been a wall is a curtain.|A drum, once, below the navel.} You breathe out, and it takes {much longer than it should|most of the evening}. $realm. {Outside, a sparrow is going on about something.|You stand up and hit your head on the lintel. You have not grown. You have only misjudged your own legs.}'],
  immortal: ['There is no sound. The world leans in, and is let in. *$realm.* {Dust is hanging in the light, and you can see that each piece of it is going somewhere.|You can hear snow deciding to fall.}'],
  yaoguai: ['{You turn round three times and there is more of you than there was.|The moon goes down your throat like cold milk.} $realm. {You laugh, and it comes out as something that carries.|Every dog in the valley says your name, and none of them says it loudly.}'],
  flora: ['One ring, and it is a wide one. {It takes a whole spring to close.|Somewhere in the middle of you a door shuts, softly, on the wood that you were.} $realm. {The hill has made room.|You had thought that you were as awake as it was possible to be.}'],
};
const SHUT = ['{It holds.|You hit it with everything that you have saved, and it does not even ask who is there.} {Something tears, low on the left side.|You taste rust, and see, very clearly, a kitchen that you lived in once.} It will be some time before you can try again.'];

/** The wall itself. Returns what it was like; the numbers have already moved. */
export function breakthrough(c: Ctx, track: TrackId): string {
  const p = me(c), g = roll(c, 'wall', track), { ok, next } = attemptWall(c, p, track, g.next(), g.next());
  pass(c, (track === 'flora' ? 30 : 7) * DAY, 0.4);
  if (!c.s.truth.pc) return '';
  if (!ok) return pickWeave(g, SHUT);
  const id = lifeId(p.life), realm = p.standing[track]?.realm ?? 1;
  milestone(c, `Reached ${next.name}`);
  if (track === 'yaoguai' && !p.arts.length) p.arts.push({ art: composeArt(g, 'claw', 1), mastery: 10 });
  if (track === 'flora' && realm === 3) p.arts.push({ art: composeArt(g, 'pollen', 3), mastery: 15 });
  if (track === 'immortal') p.arts.push({ art: composeArt(g, 'spell', 2 + realm), mastery: 8 });
  const town = townAt(c, p.q, p.r);
  if (town && ((track === 'martial' && realm >= 4) || track === 'immortal') && capsOf(p).has('passes-human')) { p.fame += 8 + realm * 3; const n = p.guise ?? p; spread(c, { kind: 'ascent', subject: id, place: town.id, tone: 'plain', weight: 3, text: `${link(id, `${n.family} ${n.given}`)} has reached ${next.name}. The roof tiles moved` }); }
  surface(c);
  return pickWeave(g, OPEN[track] ?? OPEN.martial!, { realm: next.name });
}
