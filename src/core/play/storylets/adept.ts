/** Above the veil. The air is thinner, and so is everybody’s patience. */
import { clamp } from '../../kernel/dmath.ts';
import { DAY } from '../../kernel/time.ts';
import type { TrackId } from '../../data/ladders.ts';
import { RECIPES } from '../../data/recipes.ts';
import { ageOf, livingAt, npc } from '../../sim/ctx.ts';
import { bind, sway } from '../../sim/karma.ts';
import type { Npc } from '../../sim/state.ts';
import { npcName } from '../../sim/state.ts';
import { foeOf, openBattle } from '../../combat/battle.ts';
import { learnPerson } from '../../mind/perceive.ts';
import { give, hpMax, injure, merit, mightOf, milestone } from '../body.ts';
import { breakthrough } from '../breakthrough.ts';
import { pass } from '../time.ts';
import type { Storylet, X } from './kit.ts';
import { attr, mood, tell, test } from './kit.ts';

const adept = (x: X): boolean => !!x.p.standing.immortal;
const keptOnes = (x: X): Npc[] => Object.keys(x.p.flags).filter((k) => k.startsWith('kept:n')).map((k) => npc(x.c, k.slice(5))).filter((n): n is Npc => !!n && n.died === null);
export const TRACK_CODES: readonly TrackId[] = ['martial', 'immortal', 'yaoguai', 'flora', 'yin', 'body'];

export const ADEPT: readonly Storylet[] = [
  {
    id: 'lamp-below', on: ['dwell'], reg: 'mythic', title: 'A lamp in the valley', every: 6,
    weight: (x) => (adept(x) && keptOnes(x).length ? 8 : 0),
    cast: (x) => { const l = keptOnes(x); return l.length ? { npc: x.g.pick(l) } : null; },
    body: (x) => tell(x, 'You had only meant to look. From here the town is {a spoonful of sparks|the size of a hand}, and one of the lamps is $their lamp. $who is ${age}. {You sat down to meditate, and it was spring, and you got up, and it was a different spring.|You had been going to go back at New Year. You are no longer completely sure which.} You could be there before the lamp goes out.', { age: x.npc ? ageOf(x.npc, x.c.s.t) : 40 }),
    choices: (x) => [
      { id: 'go', label: 'Go down', mood: 'warm', run: (y) => { const n = y.npc; if (!n) return ''; sway(y.c, n.id, y.id, 24); y.p.demon = clamp(y.p.demon - 7, 0, 100); mood(y, 16); pass(y.c, 12 * DAY, 0.8); learnPerson(y.c, n); return tell(y, '“You have not changed,” says $given. It is not a compliment. It is a fact, like a stain. {$They makes the thing that you used to like. You have to remember how to be hungry.|$They shows you where the roof leaks. You mend it. It takes you one breath, and you spend the afternoon pretending otherwise.} When you go, $they says, “Next year, then,” and you both do the sum.'); } },
      { id: 'watch', label: 'Watch until it goes out', run: (y) => { y.p.demon = clamp(y.p.demon + 5, 0, 100); attr(y, 'spirit', 0.3); return 'It goes out at the usual time. You had been afraid that it would not. You go on sitting there for what turns out to be eleven days.'; } },
      ...((x.p.items['long-spring'] ?? 0) > 0 ? [{ id: 'pill', label: 'Go down, with the Long-Spring Pill', hint: 'Five winters, for them.', mood: 'warm' as const, run: (y: X) => { const n = y.npc; if (!n) return ''; give(y.p, 'long-spring', -1); n.span += 5; sway(y.c, n.id, y.id, 40); merit(y.c, 6); y.p.demon = clamp(y.p.demon - 16, 0, 100); pass(y.c, 12 * DAY, 0.8); milestone(y.c, `Gave ${npcName(n)} five winters`); return tell(y, '“What does it do?” says $given. You tell $them. $They looks at it, on $their palm, for a long time. “And it does nothing for you,” $they says. “No,” you say. “It is only for people.” $They swallows it, with cold tea, like something for a cough.'); } }] : []),
    ],
  },
  {
    id: 'heart-voice', on: ['dwell'], reg: 'mythic', title: 'Somebody is in the room', every: 3,
    weight: (x) => (x.caps.has('qisense') && x.p.demon >= 28 ? 9 : 0),
    body: (x) => tell(x, `{You had been counting breaths. Somebody is counting with you.|Your eyes are closed. That is how you know that it is not in the room.} It has ${x.p.tally.killed ? 'the voice of a person who stopped, once, in the middle of a word, because of you' : 'a voice that you have not let yourself remember'}. “{Do not get up,” it says. “I only came to sit.|You look well,” it says. “It suits you, not having any of us.}”`),
    choices: () => [
      { id: 'talk', label: 'Talk to it', hint: 'Insight. It may have a point.', run: (y) => { if (test(y, y.p.attrs.insight + y.p.attrs.will * 0.4, 13)) { y.p.demon = clamp(y.p.demon - 20, 0, 100); attr(y, 'spirit', 0.6); return 'You ask it what it wants. Nobody had thought to. It is a long night, and by the end of it you have been called several things that you cannot argue with. Toward dawn it says, “Well,” and there is a dent in the cushion opposite, slowly filling up.'; } y.p.demon = clamp(y.p.demon + 9, 0, 100); injure(y.c, y.p, 'heart', 0.25); return 'It is a much better talker than you are.'; } },
      { id: 'cut', label: 'Cut it off', mood: 'sharp', hint: 'Will. It works, for a while.', run: (y) => { if (test(y, y.p.attrs.will * 1.4, 13)) { y.p.demon = clamp(y.p.demon - 9, 0, 100); merit(y.c, -2); return 'One stroke, inward. Silence. There had been a tune, too, that it used to hum. You find that you cannot now remember how it went.'; } injure(y.c, y.p, 'meridian', 0.3); y.p.demon = clamp(y.p.demon + 5, 0, 100); y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.3); return 'You strike at it, and it is standing where your heart is. Of course it is.'; } },
      { id: 'tea', label: 'Pour a second cup, and go on breathing', mood: 'warm', run: (y) => { y.p.demon = clamp(y.p.demon - 5, 0, 100); y.p.tox = clamp(y.p.tox - 3, 0, 100); return 'In the morning the second cup is cold and full. You had half expected it to be empty. You wash them both.'; } },
    ],
  },
  {
    id: 'guarded-herb', on: ['dwell', 'road'], reg: 'ledger', title: 'It has not opened yet', every: 1,
    weight: (x) => (x.caps.has('qisense') && x.caps.has('hands') && !x.town && x.c.w.hex(x.p.q, x.p.r).qi >= 24 ? 7 : x.caps.has('qisense') && x.caps.has('hands') && x.town?.kind === 'sect' ? 2.5 : 0),
    body: (x) => tell(x, 'On a ledge the width of a tray: {a lotus with red veins, shut like a fist|an orchid that rings when the wind touches it|a root with a face, half out of the ground and evidently regretting it}. An hour, perhaps. Under the ledge, {something long is pretending to be a fold in the rock|there is breathing, very slow, that is not the wind}. It has been waiting for a good deal longer than you have.'),
    choices: () => [
      { id: 'fight', label: 'Kill what is waiting', mood: 'sharp', run: (y) => { loot(y); openBattle(y.c, foeOf(y.g, 'beast', y.g.pick(['a horned adder as long as a street', 'a silver ape with a scar for a smile', 'a crane whose shadow has teeth']), Math.round(24 + y.c.w.hex(y.p.q, y.p.r).qi * 0.35 + y.g.range(0, 10))), 'hunt', 'You take the ledge first, and the argument second. $foe does not consider the matter closed.'); return ''; } },
      { id: 'snatch', label: 'Wait for the moment, and snatch it', hint: 'Grace.', run: (y) => { if (test(y, y.p.attrs.grace * 1.3 + mightOf(y.p) * 0.1, 16)) { loot(y); return tell(y, 'It opens. You go in under a strike that takes a bite out of the cliff. {You do not stop running until you can hear a cowbell.|You have the thing in your sleeve, and your sleeve is on fire, and you are laughing.}'); } y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.4); injure(y.c, y.p, 'poison', 0.3); return 'It opens. You both go for it. You had thought, until then, that you were quick.'; } },
      { id: 'share', label: 'Sit down where it can see you, and take half', hint: 'Presence. It is not a stupid animal.', mood: 'warm', run: (y) => { if (test(y, y.p.attrs.presence + y.p.attrs.spirit * 0.6, 15)) { loot(y, 1); merit(y.c, 3); attr(y, 'insight', 0.3); return 'You put your knife on the ground. It puts its chin on the ground. When the flower opens you take the outer petals, and it takes the heart, with great delicacy, like an aunt with a cake. You nod to one another. You will know each other again.'; } y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.2); return 'It considers the offer. It considers it with its head on one side. Then it takes all of it, and your hat.'; } },
    ],
  },
  {
    id: 'fellow', on: ['dwell'], reg: 'ledger', title: 'A small matter of the storehouse', every: 4,
    weight: (x) => (adept(x) && x.town?.kind === 'sect' && !!x.p.faction ? 4 : 0),
    cast: (x) => { const l = x.town ? livingAt(x.c, x.town.id).filter((n) => n.faction === x.p.faction?.id && n.rank <= 2) : []; return l.length ? { npc: x.g.pick(l) } : null; },
    body: (x) => tell(x, '$who falls into step beside you on the long stair. “{They count the herbs on the first of the month,” $they says. “Today is the second.|Elder’s seal,” $they says, and shows you, briefly, something that is not the elder’s seal, but is a very close relation of it.}” There are two jars at the back that nobody has looked at in thirty years. $They needs someone to hold the lamp.'),
    choices: () => [
      { id: 'lamp', label: 'Hold the lamp', mood: 'sharp', run: (y) => { const n = y.npc; if (!n || !y.p.faction) return ''; if (y.g.chance(0.66)) { loot(y); loot(y); y.p.stones += 2; sway(y.c, n.id, y.id, 16); merit(y.c, -3); return tell(y, 'It goes like a dream. {It goes like the sort of dream in which one is waiting for the other shoe.|You laugh all the way down, without making a sound. It is the most fun that you have had since you became immortal.}'); } y.p.faction.merit = Math.max(0, y.p.faction.merit - 30); sway(y.c, n.id, y.id, -10); y.p.hp = Math.max(5, y.p.hp - 20); return tell(y, 'The third jar was awake. “{Two hundred years I have been in there,” it tells the Elder, with relish.|Well,” says the Elder, in the doorway, in his nightcap.} You scrub that stair for a season, on your knees, with a brush that has nine hairs.'); } },
      { id: 'no', label: 'Suggest the library instead', run: (y) => { if (y.npc) sway(y.c, y.npc.id, y.id, 3); const lore = y.c.s.mind.lore.recipes, next = Object.keys(RECIPES).find((k) => !lore.includes(k)); if (next && y.g.chance(0.35)) { lore.push(next); return tell(y, `You find $them a stool. In a box marked *laundry* there is a sheet in an old hand: the ${RECIPES[next]?.name}, complete, with a drawing of a duck. {“I told you there was something good in here,” says $given, who had told you nothing of the kind.|You both look at the duck for some time.}`); } attr(y, 'insight', 0.3); return tell(y, 'You read until the lamp gives out. $given is surprised to have enjoyed it, and asks you not to tell anyone.'); } },
      { id: 'tell', label: 'Report it', run: (y) => { const n = y.npc; if (!n || !y.p.faction) return ''; y.p.faction.merit += 16; sway(y.c, n.id, y.id, -45); bind(y.c, n.id, y.id, 'grudge', 40, 'over two jars'); return tell(y, 'You are thanked. $given is given the stair to scrub. {You go up and down it four times a day.|$They looks up as you pass, each time, and says “Good morning”, each time.}'); } },
    ],
  },
  {
    id: 'heart-trial', on: ['called'], reg: 'mythic', title: 'The heart’s tribulation', every: 0, weight: () => 0,
    body: (x) => tell(x, `You go in to lay the floor of a house, and there is already somebody in the house. It is you. ${x.p.severed ? 'It is wearing what you wore on the day that you left.' : 'It has a cooking-spot on its sleeve.'} It has set two places. “{Before you go up,” it says, “I would like to know what it was for.|One question,” it says. “I have been saving it.}” It is not angry. That would have been easier. *And if it had been enough, down there? If it had been quite enough?*`),
    choices: () => [
      { id: 'yes', label: '“It was enough. I am going anyway.”', mood: 'grave', run: (y) => { const u = y.p.attrs.spirit + y.p.attrs.insight > 24 ? 0.12 : 0.04; y.p.buff.breakthrough += u; y.p.demon = clamp(y.p.demon - 6, 0, 100); return go(y, 'It nods, slowly. “Well, that is an *honest* one,” it says, and gets up, and helps you to move the table.'); } },
      { id: 'no', label: '“It was never enough.”', mood: 'sharp', run: (y) => { const ok = test(y, y.p.attrs.will * 1.3, 12); y.p.buff.breakthrough += ok ? 0.14 : -0.12; if (!ok) y.p.demon = clamp(y.p.demon + 6, 0, 100); return go(y, ok ? 'You say it like a door. It looks at the door. “All right,” it says.' : 'You hear your own voice go up at the end. So does it.'); } },
      { id: 'eat', label: 'Sit down, and eat what it has cooked', mood: 'warm', run: (y) => { y.p.demon = clamp(y.p.demon - 14, 0, 100); mood(y, 10); return go(y, 'It is the soup. You had forgotten that there was ginger in it. Neither of you says anything until the bowls are empty, and then neither of you needs to.'); } },
    ],
  },
  {
    id: 'thunder-trial', on: ['called'], reg: 'mythic', title: 'The sky’s tribulation', every: 0, weight: () => 0,
    body: (x) => tell(x, 'Cloud, from nowhere, the colour of an old bruise, and turning. {For ten *li* every dog lies down.|Under it, the light is green, and every leaf has an edge.} Nothing up there hates you. It has simply noticed a line on a form, and has come down to see whether it is true.'),
    choices: (x) => [
      { id: 'stand', label: 'Stand up straight', mood: 'grave', hint: 'Will.', run: (y) => { const ok = test(y, y.p.attrs.will + y.p.attrs.vigor * 0.5, 15); y.p.hp = Math.max(6, y.p.hp - hpMax(y.p) * (ok ? 0.3 : 0.6)); y.p.buff.breakthrough += ok ? 0.12 : -0.1; if (!ok) injure(y.c, y.p, 'foundation', 0.25); return go(y, ok ? 'Three. You count them. On the second your knees go, and you find that you are standing on something other than knees.' : 'Three. You do not get as far as counting them.'); } },
      { id: 'hide', label: 'Pass it into the ground', hint: 'Insight. Lose some of what it brings.', run: (y) => { y.p.hp = Math.max(6, y.p.hp - hpMax(y.p) * 0.2); y.p.buff.breakthrough += y.p.attrs.insight > 11 ? 0.03 : -0.05; return go(y, 'You are a road, and not a wall. It goes by you, roaring, on its way to somewhere else. A spring opens at the bottom of the hill, and runs hot for a year.'); } },
      ...((x.p.items.talisman ?? 0) > 0 ? [{ id: 'talisman', label: 'Answer it with a thunder talisman', hint: 'Uses one. This is considered rude.', mood: 'sharp' as const, run: (y: X) => { give(y.p, 'talisman', -1); y.p.buff.breakthrough += 0.16; y.p.hp = Math.max(6, y.p.hp - hpMax(y.p) * 0.25); return go(y, 'You throw a little piece of folded lightning up at a very large one. There is a pause. You have the distinct impression of having made somebody laugh.'); } }] : []),
    ],
  },
];
function loot(x: X, n = 0): void {
  const qi = x.c.w.hex(x.p.q, x.p.r).qi, pool = qi > 44 ? ['flame-lotus', 'iron-vine', 'bodhi-leaf', 'hundred-ginseng', 'frost-orchid', 'jade-fruit'] : ['azure-dew', 'sun-fern', 'yellow-fungus', 'black-reed', 'frost-orchid', 'moon-moss', 'bodhi-leaf'];
  for (let i = 0; i < (n || 2); i++) give(x.p, x.g.pick(pool), 1);
}
function go(x: X, text: string): string {
  const track = TRACK_CODES[x.n] ?? 'immortal';
  const after = breakthrough(x.c, track);
  return `${text}\n\n${after}`;
}
