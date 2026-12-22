import { words } from '../kernel/time.ts';
import type { Ctx } from '../sim/ctx.ts';
import { npc, say } from '../sim/ctx.ts';
import { AMBITIONS } from '../data/origins.ts';
import type { PlayerBody } from '../sim/state.ts';
import { milestone } from './body.ts';

/** [met, what the character would say about it] */
function check(c: Ctx, p: PlayerBody): [boolean, string] {
  const T = p.tally;
  switch (p.ambition) {
    case 'healer': return [T.healed >= 50, `${words(T.healed)} healed of fifty`];
    case 'master': return [p.faction?.rank === 4 || !!p.flags['became-master'], p.faction ? 'You have a place in a house. Not yet the chair.' : 'You belong to no house.'];
    case 'house': {
      const grand = p.kids.some((k) => (npc(c, k)?.kids.length ?? 0) > 0);
      return [p.kids.length >= 3 && grand, `${p.spouse ? 'married' : 'unmarried'}, ${words(p.kids.length)} ${p.kids.length === 1 ? 'child' : 'children'}${grand ? ', a grandchild' : ''}`];
    }
    case 'vengeance': return [!!p.flags['debt-closed'], p.flags['debt-known'] ? 'You know the name.' : 'You do not have a name yet. Somebody in this prefecture knows.'];
    case 'legacy': return [!!p.flags['wrote-manual'], p.flags['wrote-manual'] ? 'Written' : 'The page is blank.'];
    case 'summit': return [(p.standing.martial?.realm ?? 0) >= 5, `${words(p.standing.martial?.realm ?? 0)} realms of five`];
    case 'veil': return [(p.standing.immortal?.realm ?? -1) >= 1, p.standing.immortal ? 'The first thread is drawn.' : 'You are still on this side.'];
    case 'face': return [p.hiddenDays >= 360, `${words(Math.min(360, Math.floor(p.hiddenDays)))} days of three hundred and sixty`];
    case 'tails': return [(p.standing.yaoguai?.realm ?? 0) >= 4, `${words((p.standing.yaoguai?.realm ?? 0) >= 4 ? 3 : (p.standing.yaoguai?.realm ?? 0) >= 3 ? 2 : 1)} of three`];
    case 'grove': return [T.worship + T.sheltered >= 60, `${words(T.worship + T.sheltered)} have come, of sixty`];
    case 'bloom': return [(p.standing.flora?.realm ?? 0) >= 4, 'The hill is still in the way.'];
    case 'outlast': return [!!p.flags['dynasty-fell'], `The ${c.s.truth.realm.dynasty} still stands.`];
    default: return [false, ''];
  }
}
export const ambitionProgress = (c: Ctx, p: PlayerBody): string => (p.ambitionDone !== null ? 'Fulfilled' : check(c, p)[1]);
export function watchAmbition(c: Ctx): void {
  const p = c.s.truth.pc;
  if (!p || p.ambitionDone !== null) return;
  if (!check(c, p)[0]) return;
  p.ambitionDone = c.s.t; p.mood = Math.min(100, p.mood + 30);
  c.s.truth.soul.strength += 6; c.s.truth.soul.merit += 5;
  const a = AMBITIONS[p.ambition];
  milestone(c, `Fulfilled an ambition: ${a?.name ?? ''}`);
  say(c, 'classical', `You notice it some time afterwards, doing something ordinary. *${a?.name ?? ''}.* It is done. The day goes on around you as if nothing had been put down.`, 'fate');
}
