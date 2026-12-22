/** What an NPC shows. Truth goes in; only what a person would see or that person would say of themselves comes out. */
import { AXES, AXIS_WORDS } from '../data/attributes.ts';
import { ageOf } from '../sim/ctx.ts';
import type { Ctx } from '../sim/ctx.ts';
import { TALENTS, rankName } from '../sim/npc.ts';
import type { Npc, NpcAmbition, Secret } from '../sim/state.ts';
import { lifeId, npcName } from '../sim/state.ts';
import { heardAt, retell } from '../sim/rumour.ts';
import { regardWord } from './perceive.ts';
import { me } from '../play/body.ts';
import { plain } from '../prose/grammar.ts';
import type { Face } from '../dialogue/packet.ts';

const WANTS: Record<NpcAmbition, string> = {
  rise: 'To be somebody by the time I am too old to enjoy it', wealth: 'Enough silver that nobody can be polite to me again', family: 'To see the children married and the roof mended', peace: 'A quiet year. Two, if there is a sale on',
  mastery: 'To do one thing properly before I die', revenge: 'That is between me and one other person', heaven: 'To know what is on top of the clouds',
};
/** Named as subjects to steer round. The contents stay here. */
const HIDES: Record<Secret['kind'], string> = { killer: 'an old killing on the pass road', embezzler: 'where certain money went', root: 'odd dreams and warm hands', affair: 'where they go after dark', informer: 'letters to the capital', forger: 'seals and documents' };

export function faceOf(c: Ctx, n: Npc): Face {
  const p = me(c), id = lifeId(p.life), r = n.regard[id] ?? 0, f = n.faction ? c.s.truth.factions[n.faction] : null;
  const loud = [...AXES].sort((a, b) => Math.abs(n.nature[b]) - Math.abs(n.nature[a])).slice(0, 3).filter((a) => Math.abs(n.nature[a]) > 0.2);
  return {
    id: n.id, name: npcName(n), epithet: n.epithet, age: ageOf(n, c.s.t), sex: n.sex, job: f ? rankName(f, n.rank) : n.job, house: f?.name ?? null, rank: f ? rankName(f, n.rank) : null, place: c.s.truth.settlements[n.home]?.name ?? 'the road',
    register: n.speech, traits: loud.map((a) => AXIS_WORDS[a][n.nature[a] > 0 ? 1 : 0]), creed: TALENTS.creed?.[n.creed] ?? '', wants: WANTS[n.ambition],
    mood: r <= -45 ? 'hostile' : r < -8 ? 'cold' : r < 18 ? 'neutral' : r < 60 ? 'warm' : 'devoted', feeling: regardWord(r), ill: n.ill !== null,
    history: c.s.mind.threads.filter((t) => t.with === n.id).map((t) => ({ kind: t.kind, why: t.why, theyOwe: !t.mine })),
    rumours: heardAt(c, n.home).filter((x) => x.weight >= 1 && !c.s.mind.rumours.some((k) => k.id === x.id)).slice(0, 3).map((x) => plain(retell(c, x, n.home))),
    hides: n.secret ? [HIDES[n.secret.kind]] : [],
  };
}
