/** Small acts that are over in a paragraph: a purchase, a cup of wine, an hour at a grave. */
import { clamp } from '../kernel/dmath.ts';
import { DAY, MONTH } from '../kernel/time.ts';
import { ITEMS } from '../data/items.ts';
import { familyName, givenName, manualName } from '../data/names.ts';
import type { Ctx } from '../sim/ctx.ts';
import { freshId, livingAt, npc, roll, say, townAt } from '../sim/ctx.ts';
import type { Relic } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { hearRumours, learnNature, learnPerson, learnPlace, readMap } from '../mind/perceive.ts';
import { weave } from '../prose/grammar.ts';
import { spreadMemory } from '../samsara/memory.ts';
import { fuse } from './arts.ts';
import { swallow } from './alchemy.ts';
import { capsOf, coin, give, me, merit, milestone, skill } from './body.ts';
import { makeCase, openCase } from './medicine.ts';
import { isDying, pass } from './time.ts';

export function waitABit(c: Ctx): void {
  const p = me(c), night = capsOf(p).has('nightsight'), left = DAY - (c.s.t % DAY);
  pass(c, night ? 1 : left, 1);
  if (!isDying(c)) say(c, 'classical', weave(roll(c, 'wait'), night ? '{You put your chin on your feet and let it go by.|The light moves along the wall.|Something small crosses the open ground, and is not interrupted.}' : '{You sleep, more or less.|A dog, a watchman’s clapper, somebody’s baby. Morning.|You lie awake for the first half, and dream about it in the second.}'), 'ledger');
}
export function gossip(c: Ctx): void {
  const p = me(c), town = townAt(c, p.q, p.r), g = roll(c, 'gossip'); if (!town) return;
  coin(p, -0.1); pass(c, 1, 0.8); if (isDying(c)) return; p.mood = clamp(p.mood + 1, 0, 100);
  const before = c.s.mind.rumours.length, n = hearRumours(c, town.id, 2), heard = c.s.mind.rumours.slice(before).map((r) => r.text);
  const site = g.chance(0.3) ? g.shuffle(Object.values(c.s.truth.sites).filter((x) => !c.s.mind.places[x.id] && x.hidden < 0.75))[0] : undefined;
  if (site) learnPlace(c, site.id, 'rumoured', 'wine shop talk');
  const bits = [weave(g, '{Two cups and a wall to put your back against.|The table by the stove, and everyone’s elbows.|You order what they are having, and look at it.}'), ...heard.map((t) => weave(g, `{“They say,” says someone, “that ${t}.”|It is being told at the next table that ${t}.|“${t}. No, truly.”}`)), ...(site ? [`A carter mentions a place, and lowers his voice to do it: [[${site.id}|${site.name}]].`] : [])];
  if (!n && !site) bits.push(weave(g, '{Tonight it is all about a pig.|Nobody has died, married or been promoted. They discuss the weather, with resentment.}'));
  say(c, 'noir', bits.join(' '));
}
export function buy(c: Ctx, item: string, price: { price: number; coin: 'silver' | 'stones' }): void {
  const p = me(c); if (price.coin === 'silver') coin(p, -price.price); else p.stones = Math.round((p.stones - price.price) * 10) / 10;
  give(p, item, 1); say(c, 'ledger', `Bought: ${ITEMS[item]?.name}. ${price.price} ${price.coin === 'silver' ? 'taels' : 'stones'}.`, 'ledger');
}
export function sell(c: Ctx, item: string, n: number, price: { price: number; coin: 'silver' | 'stones' }): void {
  const p = me(c), k = Math.min(n, p.items[item] ?? 0); if (k <= 0) return; give(p, item, -k); const sum = Math.round(price.price * k * 100) / 100;
  if (price.coin === 'silver') coin(p, sum); else p.stones = Math.round((p.stones + sum) * 10) / 10;
  say(c, 'ledger', `Sold: ${k > 1 ? `${k} × ` : ''}${ITEMS[item]?.name}. ${sum} ${price.coin === 'silver' ? 'taels' : 'stones'}.`, 'ledger');
}
export function useItem(c: Ctx, id: string): void {
  const p = me(c), it = ITEMS[id], g = roll(c, 'use', id); if (!it) return;
  if (it.kind === 'pill') { say(c, 'ledger', swallow(c, id)); return; }
  give(p, id, -1);
  if (it.kind === 'map') { say(c, 'ledger', readMap(c, id as 'route-map' | 'realm-map' | 'site-map')); return; }
  p.mood = clamp(p.mood + 9, 0, 100); p.tox = clamp(p.tox + 1, 0, 100); pass(c, 1, 0.8); if (isDying(c)) return;
  say(c, 'classical', weave(g, '{You drink it with the moon, and your shadow makes three. It has been done before, and better.|The jar is from the year of the flood. It tastes like someone else’s summer.|By the third cup you have forgiven almost everyone, and made a short list.}'));
}
export function makeHome(c: Ctx): void {
  const p = me(c), town = townAt(c, p.q, p.r), g = roll(c, 'home'); p.home = `${p.q},${p.r}`; pass(c, DAY, 0.8); if (isDying(c)) return;
  milestone(c, `Made a home ${town ? `in ${town.name}` : 'in the wild'}`);
  say(c, 'classical', weave(g, capsOf(p).has('beast-shaped') ? 'You turn round in it until it is the right shape. {Under a root, out of the wind.|There is a draught. You put your tail over it.}' : '{A door that sticks, a window on the wrong side.|One room, and a stove with opinions.} You hang up the lamp, and stand back, and move it a little to the left.'));
}
export function foldArts(c: Ctx, a: string, b: string): void {
  const p = me(c), x = p.arts.find((k) => k.art.id === a), y = p.arts.find((k) => k.art.id === b); if (!x || !y) return;
  const made = fuse(x.art, y.art, roll(c, 'fuse', a, b)); pass(c, MONTH, 0.5); if (isDying(c)) return;
  p.arts = [...p.arts.filter((k) => k !== x && k !== y), { art: made.art, mastery: 20 }];
  milestone(c, `Made the ${made.art.name} out of two older things`);
  say(c, 'mythic', `For a month you do neither of them properly. Then, one morning, reaching for a bucket, you do both. ${made.note} You call it the *${made.art.name}*. The *${x.art.name}* and the *${y.art.name}* are gone; when you look for them, there is only the place where they join.`, 'fate');
}
export function writeManual(c: Ctx): void {
  const p = me(c), g = roll(c, 'write'), art = [...p.arts].sort((x, y) => y.art.tier * 20 + y.mastery - x.art.tier * 20 - x.mastery)[0], med = skill(p, 'medicine'), alch = skill(p, 'alchemy');
  pass(c, 3 * MONTH, 0.6); if (isDying(c)) return;
  const teaches = alch >= 40 && alch > med ? { skill: 'alchemy' as const, level: Math.round(alch) } : med >= 40 ? { skill: 'medicine' as const, level: Math.round(med) } : null;
  const id = `i${freshId(c)}`, r: Relic = { id, kind: 'manual', name: manualName(g, teaches ? (teaches.skill === 'medicine' ? 'Barefoot' : 'Small Furnace') : art?.art.name.split(' ').slice(0, -1).join(' ') || p.given), about: `In your own hand. ${teaches ? 'Case after case, with the failures left in.' : 'Diagrams, and arrows, and an apology for the diagrams.'}`, might: 0, art: art && art.mastery >= 30 ? art.art : null, teaches, loc: { at: 'pc' }, maker: lifeId(p.life), history: [`Written by ${p.family} ${p.given}.`.replace('  ', ' ')] };
  if (!r.art && !r.teaches) r.teaches = { skill: 'letters', level: Math.round(skill(p, 'letters')) };
  c.s.truth.relics[id] = r; p.flags['wrote-manual'] = c.s.t; merit(c, 5); milestone(c, `Wrote ${r.name}`);
  say(c, 'classical', weave(g, `Three months of it. {You discover that you do not know what you know until you have to spell it.|The cat walks across the chapter on the liver, and you leave the prints in.} [[${id}|${r.name}]]. You sew the binding yourself, badly. It will last longer than you. Most things will.`), 'fate');
}
export function redeem(c: Ctx, r: Relic, cost: number): void {
  const p = me(c); coin(p, -cost); r.loc = { at: 'pc' }; r.history.push(`Redeemed by ${p.family} ${p.given}.`); milestone(c, `Redeemed ${r.name}`);
  say(c, 'noir', `The pawnbroker unwraps it, and looks at it, and at you, and seems for a moment about to change the price. [[${r.id}|${r.name}]]. ${r.about}`); spreadMemory(c, [r.id], 6);
}
export function toggleGuise(c: Ctx): void {
  const p = me(c), town = townAt(c, p.q, p.r), g = roll(c, 'guise');
  if (p.guise) {
    p.guise = null; pass(c, 1, 1); if (isDying(c)) return;
    if (town) { town.suspicion = clamp(town.suspicion + 12, 0, 100); say(c, 'noir', 'You do it behind the dye works. When you trot out there is a child at the end of the alley, with a bun halfway to its mouth.'); } else say(c, 'mythic', weave(g, '{Out of the sleeves, out of the shoes, out of the vowels.|The face goes last. It always seems a little surprised.} Then grass, and all four feet on it.'));
    return;
  }
  const first = !p.flags['first-guise'], s = rngName(c); p.guise = { family: p.family || s.family, given: p.given || s.given, sex: p.sex };
  pass(c, 1, 0.5); if (isDying(c)) return;
  if (first) { p.flags['first-guise'] = c.s.t; milestone(c, 'Wore a human face'); }
  say(c, 'mythic', first ? 'A skull on your head, a leaf in your mouth, and bow to the Dipper. You had thought that it would feel like putting something on. It is much more like holding something *shut*. You have hands. You look at them for a long time. Then you find that you are cold, and a long way up.' : weave(g, '{Shoulders, neck, eyebrows. You always forget the elbows.|You check it in a puddle. The ears, again.} It will do, by lamplight.'));
}
const rngName = (c: Ctx): { family: string; given: string } => { const g = roll(c, 'guise-name'); return { family: familyName(g), given: givenName(g, me(c).sex) }; };
export function watch(c: Ctx, id: string): void {
  const p = me(c), n = npc(c, id); if (!n) return;
  pass(c, DAY, 0.6); if (isDying(c)) return; learnPerson(c, n);
  const word = learnNature(c, n), g = roll(c, 'watch', id); p.attrs.insight = clamp(p.attrs.insight + 0.02, 1, 40);
  say(c, 'classical', weave(g, `${link(n.id, npcName(n))} {gets up before it is light, and stands in the yard for a while, doing nothing|talks to the donkey as if it were a cousin|counts something, and counts it again|goes out to the edge of the fields to eat alone}. ${word ? `You begin to think of this one as ${word}.` : 'You learn nothing new. It is restful, all the same.'}`));
}
export function nextPatient(c: Ctx): void {
  const p = me(c), town = townAt(c, p.q, p.r), g = roll(c, 'next-patient'); if (!town) return;
  const ill = livingAt(c, town.id).filter((n) => n.ill && n.id !== p.spouse); openCase(c, makeCase(c, g, ill.length && g.chance(0.6) ? g.pick(ill).id : null));
}
export function tendGrave(c: Ctx, id: string): void {
  const p = me(c), g = c.s.truth.graves.find((x) => x.id === id), r = roll(c, 'grave', id); if (!g) return;
  p.flags[`swept:${id}`] = c.s.t; pass(c, 1, 1); if (isDying(c)) return; merit(c, 2); p.mood = clamp(p.mood + 3, 0, 100); p.demon = clamp(p.demon - 2, 0, 100);
  say(c, 'classical', weave(r, `*${g.text}* {You scrape the moss out of the letters with a fingernail.|Somebody has been before you, some years ago, and left a cup.|A thrush has been using the top of the stone to break snails.}`), 'fate'); spreadMemory(c, [g.who], 14);
}
