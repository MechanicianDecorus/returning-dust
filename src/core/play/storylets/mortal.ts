/** Life below the clouds: what happens to someone with a face, a purse and neighbours. */
import { clamp } from '../../kernel/dmath.ts';
import { DAY } from '../../kernel/time.ts';
import { composeArt } from '../arts.ts';
import { ageOf, bump, living, npc, npcMight } from '../../sim/ctx.ts';
import { activeFactions } from '../../sim/faction.ts';
import { bind, sway } from '../../sim/karma.ts';
import { enlist } from '../../sim/npc.ts';
import { spread } from '../../sim/rumour.ts';
import { link, npcName } from '../../sim/state.ts';
import { foeFromNpc, foeOf, openBattle } from '../../combat/battle.ts';
import { learnPerson, noteOn } from '../../mind/perceive.ts';
import { coin, give, has, injure, learn, merit, mightOf, milestone, practise, skill } from '../body.ts';
import { makeCase, openCase } from '../medicine.ts';
import { pass } from '../time.ts';
import { wed } from '../social.ts';
import { openVeil } from '../veil.ts';
import type { Storylet, X } from './kit.ts';
import { attr, feels, folk, kinOf, mood, one, tell, test } from './kit.ts';

const person = (x: X): boolean => x.caps.has('passes-human');
const inTown = (x: X): boolean => person(x) && !!x.town;
export const culpritOf = (x: X) => npc(x.c, x.p.flags['culprit'] ? `n${x.p.flags['culprit']}` : null);

export const MORTAL: readonly Storylet[] = [
  {
    id: 'night-knock', on: ['dwell'], reg: 'noir', title: 'A knock after the third watch', every: 1,
    weight: (x) => (inTown(x) && skill(x.p, 'medicine') >= 1 && x.caps.has('hands') ? 3 : 0),
    cast: (x) => { const npc = one(x, (n) => !!n.ill); return npc ? { npc } : null; },
    body: (x) => tell(x, '{A fist on the door, then a foot.|Someone is saying your name through the shutter as if it were a prayer.} It is {a neighbour|a boy with one shoe|somebody’s aunt}, holding a lantern that is not lit. $who {has not kept water down since yesterday|is talking to people who are dead}. The physician {is drunk|is at a banquet|has said that it is too late, and gone home}.'),
    choices: (x) => [
      { id: 'go', label: 'Take your bag and go', hint: 'You will examine them yourself.', mood: 'warm', run: (y) => { if (y.npc) openCase(y.c, makeCase(y.c, y.g, y.npc.id)); return tell(y, 'You go. {The lane is all mud and stars.|It is raining, naturally.}'); } },
      { id: 'pay', label: 'Pay a better physician', hint: '3 taels.', ...(x.p.silver < 3 ? { disabled: `You have ${x.p.silver} taels.` } : {}), run: (y) => { coin(y.p, -3); if (y.npc?.ill) { y.npc.ill = null; sway(y.c, y.npc.id, y.id, 14); bind(y.c, y.npc.id, y.id, 'favour', 18, 'for paying the physician'); } merit(y.c, 2); return tell(y, 'You put three taels in the boy’s hand and close his fingers on them. In the morning someone has swept your step.'); } },
      { id: 'shut', label: 'Say that you are asleep', run: (y) => { merit(y.c, -3); mood(y, -6); if (y.npc?.ill) { y.npc.ill.severity = clamp(y.npc.ill.severity + 0.25, 0, 1); sway(y.c, y.npc.id, y.id, -12); } return tell(y, 'The footsteps wait. Then they go. {You were not asleep, and now you are very much not asleep.|You count beams until it is light.}'); } },
    ],
  },
  {
    id: 'matchmaker', on: ['dwell'], reg: 'classical', title: 'Madam Gao has a list', every: 3,
    weight: (x) => (inTown(x) && x.caps.has('marry') && !x.p.spouse && !x.p.severed && x.caps.has('mortal-frame') && x.age >= 17 && x.age <= 38 ? 4 : 0),
    cast: (x) => { const npc = one(x, (n, a) => n.sex !== x.p.sex && !n.spouse && !n.immortal && a >= 17 && Math.abs(a - x.age) < 10 && feels(x, n) > -15); return npc ? { npc } : null; },
    body: (x) => tell(x, 'The matchmaker sits down in your best chair without being asked, because it is your only chair. She has a paper. On the paper is $who, $job. “{Good teeth,” she says. “Temper, but it is the honest sort.|Quiet. Reads, a little, but one can live with that.|Laughed at the last two. Laughed! So I thought of you.}”', { job: x.npc?.job ?? '' }),
    choices: (x) => [
      { id: 'walk', label: 'Agree to one walk along the river', mood: 'warm', run: (y) => { if (y.npc) { learnPerson(y.c, y.npc); sway(y.c, y.npc.id, y.id, 16 + (y.p.attrs.presence - 8) * 1.5); } mood(y, 5); return tell(y, 'You walk. Madam Gao walks twenty paces behind and hears everything. $who {asks what you are afraid of, before the first bridge|throws a stone and it skips five times, and $they {is|was} trying not to look pleased}. {You could do worse. You suspect that $they {is|was} thinking the same.|You talk about ducks for an hour. It is the best hour of the month.}'); } },
      { id: 'yes', label: 'Say yes and be done with it', hint: 'Plenty of people start this way.', ...(x.p.silver < 6 ? { disabled: 'A bride-price or a dowry is 6 taels at the least.' } : {}), run: (y) => { const n = y.npc; if (!n) return ''; if (feels(y, n) + y.p.attrs.presence * 2 + y.p.fame < 10) { sway(y.c, n.id, y.id, -6); return tell(y, 'Madam Gao comes back in two days without the paper. “{The stars disagreed,” she says kindly.|They want someone taller,” she says. “It is not personal. It is exactly personal.}”'); } sway(y.c, n.id, y.id, 24); wed(y.c, n); return ''; } },
      { id: 'no', label: 'Give her tea and no answer', run: (y) => { mood(y, 2); y.p.fame += 0.5; return 'She drinks the tea. “You will want me when your knees go,” she says. This is probably so.'; } },
    ],
  },
  {
    id: 'river', on: ['dwell', 'road'], reg: 'noir', title: 'Someone in the water', every: 6,
    weight: (x) => (person(x) && (x.c.w.hex(x.p.q, x.p.r).river || x.town) ? 1.6 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a >= 6 && !n.immortal && !kinOf(x, n)); return npc ? { npc } : null; },
    body: (x) => tell(x, 'The river is up. {Eleven people are standing on the bank being useful with their voices.|Someone has thrown a rope, and it was not tied to anything.} Out in the brown of it a head goes under and comes up again in a different place. It is $who.'),
    choices: () => [
      { id: 'dive', label: 'Go in after them', mood: 'sharp', hint: 'The water does not know who you are.', run: (y) => {
        const n = y.npc; if (!n) return '';
        if (test(y, y.p.attrs.vigor + y.p.attrs.grace + mightOf(y.p) * 0.2, 14)) { sway(y.c, n.id, y.id, 45); bind(y.c, n.id, y.id, 'favour', 55, 'for the river'); merit(y.c, 8); y.p.fame += 5; milestone(y.c, `Pulled ${npcName(n)} out of the river`); return tell(y, 'Cold like a slap. You get a fistful of collar. {Going back takes a year.|At some point the bottom is there again, and you stand on it, and are surprised.} $given coughs up a quantity of river and says, quite clearly, the name of a cow.'); }
        injure(y.c, y.p, 'flesh', 0.35); y.p.hp = Math.max(3, y.p.hp - 25); merit(y.c, 6);
        if (y.g.chance(0.5)) { sway(y.c, n.id, y.id, 30); return tell(y, 'You get to $them, and then the two of you are drowning together, which is at least company. A raft of timber takes you both in the ribs and, some way down, the bank. $given is alive. You are nearly sure that you are.'); }
        return tell(y, 'Your hand closes on a sleeve. Then it closes on water. They pull *you* out, a mile down. A fisherman finds $given the other bank, alive, by luck that had nothing to do with you. {You went in, though. People saw.|Nobody says that you did not try.}');
      } },
      { id: 'rope', label: 'Tie the rope to something', hint: 'Slower. Nobody else has thought of it.', run: (y) => { const n = y.npc; if (!n) return ''; if (test(y, y.p.attrs.insight + y.p.attrs.grace, 17)) { sway(y.c, n.id, y.id, 28); bind(y.c, n.id, y.id, 'favour', 30, 'for a rope with a knot in it'); merit(y.c, 5); y.p.fame += 2; return tell(y, 'A willow, two hitches, a throw. The second one lands across $their arms. {Eleven people discover how to pull.|“I was about to do that,” says a man in a good hat.}'); } mood(y, -8); n.wounds = 0.6; return tell(y, 'By the time the knot holds, $given has gone round the bend. They fish $them out at the mill, blue, breathing, never quite as quick again. You coil the rope. It is a very good knot.'); } },
      { id: 'on', label: 'There are eleven people here already', run: (y) => { merit(y.c, -4); mood(y, -10); y.p.demon = clamp(y.p.demon + 2, 0, 100); return 'You walk on. Behind you there is a shout. You never find out which kind.'; } },
    ],
  },
  {
    id: 'hungry-year', on: ['dwell'], reg: 'ledger', title: 'The price of rice', every: 2,
    weight: (x) => (inTown(x) && (x.town?.grain ?? 9) < 2.2 && x.town?.kind !== 'sect' ? 7 : 0),
    body: (x) => tell(x, 'Rice is {nine|eleven} times what it was at New Year. At $place they are {grinding elm bark|boiling belts, and joking about it, and then not joking}. A cart of millet has come up from the south under guard. The driver {is asking what you would pay|will sell to anyone with silver, all of it or none}.'),
    choices: (x) => [
      { id: 'buy', label: 'Buy the cart and open it in the square', hint: '6 taels.', mood: 'warm', ...(x.p.silver < 6 ? { disabled: `You have ${x.p.silver} taels.` } : {}), run: (y) => { coin(y.p, -6); if (y.town) { y.town.grain = clamp(y.town.grain + 1.6, 0, 24); y.town.order = bump(y.town.order, 0.05); spread(y.c, { kind: 'grain', subject: y.id, place: y.town.id, tone: 'good', weight: 2, text: `${link(y.id, `${(y.p.guise ?? y.p).family} ${(y.p.guise ?? y.p).given}`)} bought a cart of millet and stood by it with a ladle until it was empty` }); } merit(y.c, 12); y.p.fame += 6; milestone(y.c, 'Fed a town for a week'); return tell(y, 'They come with bowls, hats, a cradle. {An old man insists on paying, and pays, one copper, and gets a receipt.|Nobody thanks you. They look at the ladle. That is how you know it was needed.}'); } },
      { id: 'profit', label: 'Buy it and sell by the cup', hint: '6 taels now. More later.', mood: 'sharp', ...(x.p.silver < 6 ? { disabled: `You have ${x.p.silver} taels.` } : {}), run: (y) => { coin(y.p, 9); learn(y.c, y.p, 'trade', 5); merit(y.c, -10); y.p.infamy += 5; if (y.town) y.town.order = bump(y.town.order, -0.05); for (const n of folk(y, () => true)) if (y.g.chance(0.4)) sway(y.c, n.id, y.id, -9); return 'You make fifteen taels in four days. The scales are honest. You are careful about that, and mention it, and people look at you when you do.'; } },
      { id: 'belt', label: 'Tighten your belt', run: (y) => { y.p.fed = clamp(y.p.fed - 25, 0, 100); attr(y, 'will', 0.4); return 'You learn what bark tastes like. Mostly of patience.'; } },
    ],
  },
  {
    id: 'petition', on: ['dwell'], reg: 'classical', title: 'A brush for hire', every: 3,
    weight: (x) => (inTown(x) && skill(x.p, 'letters') >= 20 ? 3 : 0),
    cast: (x) => { const other = one(x, (n) => n.job === 'headman' || n.job === 'magistrate' || n.job === 'merchant'), npc = one(x, (n, a) => a > 20 && n.wealth < 12 && n.id !== other?.id); return npc && other ? { npc, other } : null; },
    body: (x) => tell(x, '$who wants a petition written. Not a letter: a petition, with the proper number of kowtows in it. $other {has moved a boundary stone|has taxed the same field twice|has a well that used to be everybody’s}. $given cannot write. $They has brought {four eggs|a very clean piece of paper}, and has been practising what to say, and now {can’t say it|says it all at once}.'),
    choices: () => [
      { id: 'write', label: 'Write it so that it bites', mood: 'sharp', run: (y) => {
        const n = y.npc, o = y.other; if (!n || !o) return '';
        learn(y.c, y.p, 'letters', 3); sway(y.c, n.id, y.id, 26); bind(y.c, n.id, y.id, 'favour', 24, 'for a petition'); sway(y.c, o.id, y.id, -30);
        if (test(y, skill(y.p, 'letters') * 0.4 + y.p.attrs.insight + y.p.fame * 0.1, 18 + o.nature.guile * 5)) { o.wealth *= 0.8; o.fame -= 3; merit(y.c, 5); y.p.fame += 3; if (y.town) y.town.order = bump(y.town.order, 0.03); if (o.nature.wrath > 0) bind(y.c, o.id, y.id, 'grudge', 26, 'over a petition'); return tell(y, 'A clerk reads it aloud and has to stop at the third paragraph, where you let yourself go a little. $other gives back what was taken, with interest, smiling at you the whole time.'); }
        bind(y.c, o.id, y.id, 'grudge', 18, 'over a petition'); return tell(y, 'It is filed. You see it being filed. It goes under a teapot. $other sends you a basket of pears, so that you know that $othey knows.');
      } },
      { id: 'mild', label: 'Go and speak to them both instead', run: (y) => { const n = y.npc, o = y.other; if (!n || !o) return ''; if (test(y, y.p.attrs.presence * 1.4 + y.p.fame * 0.2, 13 + o.nature.greed * 6)) { sway(y.c, n.id, y.id, 14); sway(y.c, o.id, y.id, 8); merit(y.c, 3); return tell(y, 'Two pots of tea, an uncle as witness. $other {was going to put it back anyway|had not realised, how could $othey have realised}. {Everybody leaves with a face.|You have lied to both of them, slightly, in the same direction.}'); } sway(y.c, n.id, y.id, -4); return tell(y, '$other is charming about it. So charming that by the end $given has apologised.'); } },
      { id: 'no', label: 'Tell them how these things end', run: (y) => { if (y.npc) sway(y.c, y.npc.id, y.id, -8); merit(y.c, -1); return tell(y, '“I know how they end,” says $given. $They leaves the eggs. {That is the worst part.|You eat them, eventually. You are not made of stone, and they would only spoil.}'); } },
    ],
  },
  {
    id: 'dice', on: ['dwell'], reg: 'noir', title: 'Three dice in a cup', every: 2,
    weight: (x) => (inTown(x) && (x.town?.kind === 'city' || x.town?.kind === 'town') && x.p.silver >= 1 ? 1.6 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a > 18 && (n.speech === 'market' || n.speech === 'jianghu')); return npc ? { npc } : null; },
    body: (x) => tell(x, 'Back room, one lamp, five men and a cat. $who holds the cup. {You have watched for an hour, and it falls high when the lamp smokes.|Everyone loses politely, and loses again.} There is a stool. It is the kind of stool that is always empty.'),
    choices: (x) => [
      { id: 'play', label: 'Bet 2 taels like an honest fool', ...(x.p.silver < 2 ? { disabled: 'You do not have 2 taels.' } : {}), run: (y) => { if (y.g.chance(0.4)) { coin(y.p, 2); mood(y, 6); return 'Triple four. The cat looks at you with new interest.'; } coin(y.p, -2); mood(y, -3); return tell(y, 'Two, two, one. $given clicks $their tongue in sympathy, which is included in the price.'); } },
      { id: 'eye', label: 'Watch the hands, then bet', hint: 'Insight against a professional.', ...(x.p.silver < 4 ? { disabled: 'You need 4 taels on the table to be taken seriously.' } : {}), run: (y) => { const n = y.npc; if (!n) return ''; if (test(y, y.p.attrs.insight * 1.5, 13 + n.nature.guile * 5)) { coin(y.p, 6); n.wealth = Math.max(0, n.wealth - 6); learn(y.c, y.p, 'trade', 2); sway(y.c, n.id, y.id, n.nature.honour > 0 ? 6 : -14); noteOn(y.c, n, 'Uses a loaded die, third finger, left hand.'); return tell(y, 'Third finger, left hand. You bet against it twice and with it once. $given looks at you for a while. “{Do you want work?” $they says.|You should go now,” $they says, “while I still think that it is funny.}”'); } coin(y.p, -4); return 'You are quite sure that it is the lamp. It is not the lamp.'; } },
      { id: 'go', label: 'Stroke the cat and leave', run: (y) => { mood(y, 3); attr(y, 'will', 0.1); return 'It is a good cat.'; } },
    ],
  },
  {
    id: 'tax-board', on: ['dwell'], reg: 'ledger', title: 'Names on a board', every: 9,
    weight: (x) => (inTown(x) && x.caps.has('mortal-frame') && !x.p.faction && x.age >= 16 && x.age <= 42 && !x.p.standing.immortal ? 1.4 : 0),
    body: (x) => tell(x, 'The garrison has nailed up a list. One from every {tenth|eighth} door, for the winter, to hold the pass against {bandits|whatever has been taking sheep}. The clerk reads the names in one voice. Yours is between a cobbler and a boy {who has started to cry|who has already gone out of the back window}.'),
    choices: (x) => [
      { id: 'serve', label: 'Go', hint: 'Three months on a wall. Soldiers know things about hitting people.', run: (y) => {
        const g = activeFactions(y.c).find((f) => f.kind === 'garrison'); pass(y.c, 90 * DAY, 0.4); if (!y.c.s.truth.pc) return '';
        practise(y.c, y.p, 'martial', 4, 1.2); attr(y, 'will', 0.6); attr(y, 'vigor', 0.4); if (!y.p.arts.length) y.p.arts.push({ art: composeArt(y.g, 'fist', 1), mastery: 12 }); coin(y.p, 1.5);
        if (g?.leader) sway(y.c, g.leader, y.id, 10); milestone(y.c, 'Held the pass for a winter');
        if (y.g.chance(0.45)) { openBattle(y.c, foeOf(y.g, 'band', 'nine men who thought that the wall was asleep', y.g.range(10, 20)), 'blood', 'The last week. Of course it is the last week. Torches, and $foe.'); return 'Snow, porridge, a sergeant with a theory about feet.'; }
        return 'Snow, porridge, a sergeant with a theory about feet. Nobody comes. In spring they give you a tael and a half and somebody else’s gloves.';
      } },
      { id: 'pay', label: 'Pay for a substitute', hint: '4 taels.', ...(x.p.silver < 4 ? { disabled: `You have ${x.p.silver} taels.` } : {}), run: (y) => { coin(y.p, -4); merit(y.c, -2); return 'He is about your height. He counts the money twice, and thanks you, which you could have done without.'; } },
      { id: 'hide', label: 'Be elsewhere', hint: 'Stealth.', run: (y) => { learn(y.c, y.p, 'stealth', 2); if (test(y, 8 + skill(y.p, 'stealth') * 0.5 + y.p.attrs.grace, 17)) return 'You spend nine days in a hayloft with a goat of strong opinions. By then the list has been taken down for kindling.'; y.p.infamy += 3; y.p.hp = Math.max(5, y.p.hp - 20); coin(y.p, -Math.min(y.p.silver, 3)); return 'They find you in the hayloft. The goat had been stamping. Twenty strokes, and a fine for the clerk’s time.'; } },
    ],
  },
  {
    id: 'stele', on: ['dwell', 'called'], reg: 'mythic', title: 'The testing stele comes down', every: 4,
    weight: (x) => {
      const m = Math.floor(x.c.s.t / 120), sect = activeFactions(x.c).some((f) => f.kind === 'sect');
      return inTown(x) && sect && x.caps.has('mortal-frame') && !x.p.standing.immortal && !x.p.flags['tested'] && (x.town?.kind === 'city' || x.town?.kind === 'town') && Math.floor(m / 12) % 5 === 0 && m % 12 <= 4 ? 60 : 0;
    },
    body: (x) => tell(x, 'Four people in grey have set a stone in the market. {It is taller than a door.|Carts go round it without being told.} Children go up one at a time and put a hand on it. Nothing happens. Nothing happens. Nothing happens. {A mother asks if they could try the other hand.|The youngest of the grey ones yawns.} There is no rule about age. There is only a line.'),
    choices: () => [
      { id: 'touch', label: 'Stand in the line', mood: 'grave', hint: 'You will know, afterwards. You cannot un-know it.', run: (y) => {
        y.p.rootKnown = true; y.p.flags['tested'] = y.c.s.t;
        if (y.p.root > 0) { const sect = activeFactions(y.c).find((f) => f.kind === 'sect'); milestone(y.c, 'The stele lit'); openVeil(y.c, 'sect', sect?.leader?.startsWith('n') ? sect.leader : null); return ''; }
        mood(y, -8); milestone(y.c, 'Touched the stele. It stayed dark'); return tell(y, '{Cold stone. You had hoped, then. You had not known that until now.|It is a stone. You are a hand.} “Next,” says someone, not unkindly. Outside the square they are selling candied haws, and you buy one, and it is very good.');
      } },
      { id: 'watch', label: 'Watch from the wine shop', run: (y) => { mood(y, 2); learn(y.c, y.p, 'letters', 0.5); return tell(y, 'Late in the day it lights for a girl who had only come to sell radishes. It is like seeing a door open in the air. She goes up the mountain with them in the clothes she has on. {Her radishes are still there at dusk. Nobody touches them.|You think about the radishes for some days.}'); } },
    ],
  },
  {
    id: 'crooked-needle', on: ['dwell'], reg: 'ledger', title: 'A physician who smells of wine', every: 5,
    weight: (x) => (inTown(x) && x.p.flags['knotted-meridian'] ? 6 : 0),
    cast: (x) => { const npc = one(x, (n) => n.job === 'physician' || n.job === 'monk' || n.job === 'midwife'); return npc ? { npc } : null; },
    body: (x) => tell(x, '$who watches you cross the street, all of it, and then says, “Left side. How old were you?” Nobody else has ever asked it like that. “{It is not dead. It is tied,” $they says.|I have seen it once before. He could untie it. He did not live.} Eleven needles, three nights, and you must not move. If you move, you will wish that you had been born a chair.”'),
    choices: () => [
      { id: 'yes', label: 'Lie down', mood: 'grave', hint: 'Will, and more will.', run: (y) => {
        pass(y.c, 3 * DAY, 0.2); if (!y.c.s.truth.pc) return '';
        if (test(y, y.p.attrs.will * 1.5 + (y.npc?.attrs.insight ?? 8) * 0.5, 17)) { delete y.p.flags['knotted-meridian']; practise(y.c, y.p, 'martial', 6, 1); y.p.standing.martial!.realm = Math.max(1, y.p.standing.martial!.realm); if (y.npc) { bind(y.c, y.id, y.npc.id, 'favour', 60, 'for eleven needles'); sway(y.c, y.npc.id, y.id, 20); } milestone(y.c, 'The knotted meridian was untied'); return tell(y, 'On the third night something in your side goes off like a string of firecrackers. You do not move. You do not move. {You are told afterwards that you sang.|In the morning you lift your left arm to shield your eyes, and then look at it.} $given {is asleep in a chair with the last needle still between two fingers|will not take any money. “I wanted to see if it could be done,” $they says}.'); }
        injure(y.c, y.p, 'meridian', 0.45); y.p.hp = Math.max(4, y.p.hp - 30); attr(y, 'will', 1); return tell(y, 'You hold until the ninth. It is not courage that gives out; it is a small muscle behind the knee. {$given swears, beautifully, for some time.|“Nine,” $they says. “That is more than he managed.”} You cannot stand for a month. The knot is still there. But it has moved.');
      } },
      { id: 'no', label: 'You have learned to live with it', run: (y) => { attr(y, 'insight', 0.3); return tell(y, '“Yes,” says $given, looking at how you stand, how you have arranged the whole world to be reached with one hand. “{You have. That is a kind of martial art, too.|I can see that. It is rather good.}”'); } },
    ],
  },
  {
    id: 'sword-recognised', on: ['dwell', 'road'], reg: 'noir', title: 'Someone knows the sword', every: 1,
    weight: (x) => (x.p.flags['blood-debt'] && !x.p.flags['debt-known'] && !x.p.flags['debt-closed'] && (person(x) || x.caps.has('scent')) ? 5 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a > 30 && n.id !== culpritOf(x)?.id); return npc ? { npc } : null; },
    body: (x) => {
      const k = x.p.flags['clue'] ?? 0;
      if (!person(x)) return tell(x, ['There is a hat on a fence post at $place, and it smells of realgar and one particular man’s sweat. Every hair on your back knows it before you do. {He was here a week ago.|He still ties his bundles with the same knot.}', 'Under a window. Two men drinking. One of them laughs, and it is *not* the laugh, but it is answering one. “{You should have heard him tell it,” he says.|He got a good price for the pelts,” he says. “All but one.}”'][Math.min(1, k)] as string);
      return tell(x, ['$who is looking at your belt, not your face. “{That is Third Sister’s sword,” $they says.|Where did you get that?” $they says. “No. I know where.}” $They was on the convoy before the last one. $They got off at $place with a bad tooth. {It has bothered $them for years, how much good that tooth did.|“I owe my life to a molar,” $they says, and does not smile.}', '$who has been waiting for someone to ask for so long that it takes $them three cups to begin. The ropes were cut *before* the pass. The mules came to market a month later with the brands burned over. “{I bought one,” $they says. “I did not ask. I want you to know that I did not ask.|Someone from this side sold the road,” $they says. “Someone who ate with them.}”'][Math.min(1, k)] as string);
    },
    choices: (x) => [
      { id: 'press', label: person(x) ? 'Buy the next jar and keep listening' : 'Follow the smell', run: (y) => {
        const k = (y.p.flags['clue'] ?? 0) + 1, who = culpritOf(y); y.p.flags['clue'] = k;
        if (y.npc) sway(y.c, y.npc.id, y.id, 8);
        if (k >= 2 && !who) { y.p.flags['debt-known'] = y.c.s.t; return 'You are given the whole of it, at last, except for the name. Whoever it was has been dead so long that nobody at the table can remember what they were called. “Something with a *river* in it,” somebody says.'; }
        if (k < 2 || !who) { mood(y, -3); return person(y) ? tell(y, '$They will not say more here. But there is someone else who was there, and is still alive, and $they tells you what they drink.') : tell(y, 'You follow it for two nights, across a river and back. It goes among houses. It goes into *a* house. Then it rains. Next time, you will be nearer.'); }
        y.p.flags['debt-known'] = y.c.s.t; bind(y.c, y.id, who.id, 'blood', 80, person(y) ? 'for the convoy at the pass' : 'for the den, and the litter in it'); learnPerson(y.c, who); noteOn(y.c, who, person(y) ? 'Cut the ropes at the pass.' : 'Dug out the den in the autumn.'); milestone(y.c, `Learned the name: ${npcName(who)}`);
        const at = y.c.s.truth.settlements[who.home]?.name ?? 'the road';
        return who.died !== null ? tell(y, `${link(who.id, npcName(who))}. You say it once, to try the weight. Then you are told the rest: dead, of ${who.cause}. {You had not planned for that.|You feel cheated, and ashamed of it, and still cheated.} You will have to decide what one does with a name when there is nobody behind it.`) : tell(y, `${link(who.id, npcName(who))}. Of [[${who.home}|${at}]], ${who.job}, alive, eats breakfast. {You say it once, to try the weight.|It is such an ordinary name.} You could be there in a few days.`);
      } },
      { id: 'leave', label: 'Get up and walk away from it', hint: 'There will be other nights. There may not.', run: (y) => { mood(y, 4); y.p.demon = clamp(y.p.demon + 1, 0, 100); attr(y, 'will', 0.2); return 'You go out. It is an ordinary evening, with a moon. You stand in it until it becomes possible to walk.'; } },
    ],
  },
  {
    id: 'empty-name', on: ['dwell'], reg: 'noir', title: 'A name with nobody behind it', every: 1,
    weight: (x) => (x.p.flags['debt-known'] && !x.p.flags['debt-closed'] && culpritOf(x)?.died !== null ? 12 : 0),
    cast: (x) => { const w = culpritOf(x); return w ? { npc: w, other: npc(x.c, w.kids.find((k) => npc(x.c, k)?.died === null)) } : { n: 1 }; },
    body: (x) => tell(x, `$who died in a bed. {You have been to look at the grave.|There is a stone, not a large one.} {Somebody weeds it.|Someone has left a cup there, and the cup is clean.}${x.other ? ' There is a child of that house, $other, who has $otheir father’s jaw, or mother’s. Who was not there. Who has perhaps never been told.' : ''}`),
    choices: (x) => [
      { id: 'let', label: 'Pour out one cup, and stop', mood: 'warm', run: (y) => { y.p.flags['debt-closed'] = y.c.s.t; y.p.demon = clamp(y.p.demon - 12, 0, 100); merit(y.c, 10); milestone(y.c, 'Let a dead enemy stay dead'); return 'You pour it. The ground takes it without comment. You had thought that it would feel like putting something down. It feels like finding that your arms have been empty for some time.'; } },
      { id: 'stone', label: 'Break the stone', mood: 'sharp', run: (y) => { y.p.flags['debt-closed'] = y.c.s.t; merit(y.c, -4); y.p.infamy += 3; y.p.demon = clamp(y.p.demon + 4, 0, 100); if (y.other) bind(y.c, y.other.id, y.id, 'grudge', 34, 'for a broken gravestone'); return tell(y, 'It takes four blows. The name comes off in two pieces. {Afterwards your hands hurt, and that is all that has happened.|A dog barks, two fields away, until you leave.}'); } },
      ...(x.other ? [{ id: 'tell', label: 'Find the child, and tell them', run: (y: X) => { const o = y.other; if (!o) return ''; y.p.flags['debt-closed'] = y.c.s.t; if (o.nature.honour > 0) { sway(y.c, o.id, y.id, 20); bind(y.c, o.id, y.id, 'favour', 40, 'for a debt that is not theirs, and that they mean to pay'); return tell(y, '$other listens to the end. $othey goes into the house and comes out with a box. “This is what is left of it,” $ogiven says. “I always wondered where we got it. Please. I cannot keep it *now*.”'); } sway(y.c, o.id, y.id, -30); return tell(y, '“{Get off my land,” says $ogiven.|He was good to me,” says $ogiven. “I do not know who you are talking about.}” And then, as you go: “Was there… did they have…” But $othey does not finish it.'); } }] : []),
    ],
  },
  {
    id: 'challenger', on: ['dwell'], reg: 'noir', title: 'A young person with a letter', every: 2,
    weight: (x) => (person(x) && x.p.fame >= 12 && (x.p.standing.martial?.realm ?? 0) >= 2 ? 3 : 0),
    cast: (x) => { const l = living(x.c).filter((n) => { const a = ageOf(n, x.c.s.t); return a >= 16 && a <= 30 && n.martial.realm >= 1 && !n.immortal && !kinOf(x, n) && n.nature.ambition > 0; }); return l.length ? { npc: x.g.pick(l) } : null; },
    body: (x) => tell(x, '$who has walked {nine days|from the other side of the prefecture} to hand you a letter of challenge. {The calligraphy is atrocious.|There are three mistakes in it, and one of them makes it a love poem.} $They stands in your yard with $their chin up. $They {has clearly not eaten|has new shoes on, for the occasion, and they are killing $them}.'),
    choices: () => [
      { id: 'fight', label: 'Accept, properly', run: (y) => { if (y.npc) openBattle(y.c, foeFromNpc(y.npc), 'spar', 'You sweep the yard first. $foe helps, from nerves.'); return ''; } },
      { id: 'soup', label: 'Give them soup, and correct their stance', mood: 'warm', run: (y) => { const n = y.npc; if (!n) return ''; sway(y.c, n.id, y.id, 24); bind(y.c, n.id, y.id, 'teaching', 26, 'for soup, and an elbow'); n.martial.prog = Math.min(1, n.martial.prog + 0.12); y.p.tally.taught++; merit(y.c, 2); y.p.fame += 1; return tell(y, '“Your elbow,” you say, over the second bowl. $They looks at $their elbow. {It is dark before either of you has noticed.|“Oh,” $they says. “*Oh.*”} Nobody mentions the letter again. You keep it. It is a very good love poem.'); } },
      { id: 'no', label: 'Decline, and mean it as a kindness', run: (y) => { const n = y.npc; if (!n) return ''; if (n.nature.wrath > 0.1) { sway(y.c, n.id, y.id, -16); bind(y.c, n.id, y.id, 'grudge', 20, 'for being sent home'); return tell(y, '$They takes it as an insult, carefully, and folds it, and puts it away for later.'); } sway(y.c, n.id, y.id, 4); return tell(y, '$They nods several times. $They gets as far as the gate, and sits down on the step, and takes off $their shoes.'); } },
    ],
  },
  {
    id: 'convoy', on: ['dwell'], reg: 'ledger', title: 'Guards wanted', every: 1,
    weight: (x) => (inTown(x) && x.caps.has('hands') && (x.p.standing.martial?.realm ?? 0) >= 1 && x.age < 60 ? 2.6 : 0),
    cast: (x) => { const npc = one(x, (n) => n.job === 'merchant' || n.job === 'innkeeper' || n.job === 'escort'); const roads = x.c.w.region.roads.filter((r) => (r.a === x.town?.id || r.b === x.town?.id) && r.grade !== 'trail'); return npc && roads.length ? { npc, n: x.c.w.region.roads.indexOf(x.g.pick(roads)) } : null; },
    body: (x) => { const r = x.c.w.region.roads[x.n], to = r ? x.c.s.truth.settlements[r.a === x.town?.id ? r.b : r.a] : null; return tell(x, `$who has {six mules of salt|four carts of silk, and is telling everybody that they are beans|a bride, her furniture, and her mother} to send to ${to ? link(to.id, to.name) : 'the next town'}, and {the last guard has developed a cough|the last guard asked for a raise, at the wrong moment}. Three taels at the far end.`); },
    choices: () => [
      { id: 'take', label: 'Take the job', run: (y) => {
        const r = y.c.w.region.roads[y.n], to = r ? y.c.s.truth.settlements[r.a === y.town?.id ? r.b : r.a] : undefined, n = y.npc; if (!r || !to || !n) return '';
        y.p.q = to.q; y.p.r = to.r; pass(y.c, r.watches + 2, 0.3); if (!y.c.s.truth.pc) return '';
        coin(y.p, 3); sway(y.c, n.id, y.id, 10); learn(y.c, y.p, 'trade', 1.5); practise(y.c, y.p, 'martial', 0.4, 1); y.p.fame += 0.8;
        if (y.g.chance(0.18 + (1 - to.order) * 0.4)) { openBattle(y.c, foeOf(y.g, 'band', y.g.pick(['a rope across the road and five men holding it', 'two sisters with crossbows and a very reasonable manner']), y.g.range(9, 20)), 'robbery', 'Half a day short of the walls. “Nobody needs to be brave,” says $foe.'); return ''; }
        return tell(y, `{Nothing happens, for days, which is what you are paid for.|The mother has views about the route.} You see them through the gate at ${link(to.id, to.name)} and are given three taels, and one extra {bean|pear}.`);
      } },
      { id: 'no', label: 'Wish them clear weather', run: (y) => { y.p.fame += 0.2; mood(y, 1); return tell(y, 'You hear later that they got there. {You hear later that they mostly got there.|You had a feeling about the mules, is all.}'); } },
    ],
  },
  {
    id: 'child-asks', on: ['dwell'], reg: 'classical', title: 'A question before sleep', every: 1,
    weight: (x) => (!x.p.severed && x.p.kids.some((k) => { const n = npc(x.c, k); return n && n.died === null && n.home === x.town?.id && ageOf(n, x.c.s.t) >= 4 && ageOf(n, x.c.s.t) <= 13; }) ? 5 : 0),
    cast: (x) => { const l = x.p.kids.map((k) => npc(x.c, k)).filter((n) => n && n.died === null && n.home === x.town?.id && ageOf(n, x.c.s.t) >= 4 && ageOf(n, x.c.s.t) <= 13); return l.length ? { npc: x.g.pick(l) ?? undefined } : null; },
    body: (x) => tell(x, '$who will not lie down. “{If a bad man is hungry,” $they says, “and you give him rice, is it still good?|When I am old, how old will you be?|Why does Grandfather’s sword live on the wall and not on you?}”'),
    choices: () => [
      { id: 'honest', label: 'Tell the truth, all of it', run: (y) => { const n = y.npc; if (!n) return ''; n.nature.honour = clamp(n.nature.honour + 0.25, -1, 1); n.attrs.will = Math.min(18, n.attrs.will + 1); sway(y.c, n.id, y.id, 6); return tell(y, 'It takes some time. Halfway through you find out what you think. {$given is asleep before the end. You finish it anyway.|“That is what I thought,” says $given, and turns over.}'); } },
      { id: 'story', label: 'Answer with a story about a fox', mood: 'warm', run: (y) => { const n = y.npc; if (!n) return ''; n.nature.mercy = clamp(n.nature.mercy + 0.25, -1, 1); n.attrs.insight = Math.min(18, n.attrs.insight + 1); sway(y.c, n.id, y.id, 8); mood(y, 8); return tell(y, 'The fox gets into a great deal of trouble. {It is not an answer. It is asked for again the next night, and the next.|You do the voices. In the other room somebody is trying not to laugh.}'); } },
      { id: 'drill', label: 'Take them out into the yard and show them how to stand', run: (y) => { const n = y.npc; if (!n) return ''; n.attrs.vigor = Math.min(18, n.attrs.vigor + 1); n.nature.ambition = clamp(n.nature.ambition + 0.2, -1, 1); n.martial.prog = Math.min(1, n.martial.prog + 0.25); sway(y.c, n.id, y.id, 5); return tell(y, 'Moonlight, breath, two shadows with their knees bent, one rather larger. {“Lower,” you say. You hear your own teacher say it.|$They falls over. $They gets up before you can decide whether to help.}'); } },
    ],
  },
  {
    id: 'child-leaves', on: ['dwell'], reg: 'classical', title: 'A bundle by the door', every: 2,
    weight: (x) => (!x.p.severed && x.p.kids.some((k) => { const n = npc(x.c, k); return n && n.died === null && !n.faction && n.home === x.town?.id && ageOf(n, x.c.s.t) >= 15 && ageOf(n, x.c.s.t) <= 21; }) ? 7 : 0),
    cast: (x) => { const l = x.p.kids.map((k) => npc(x.c, k)).filter((n) => n && n.died === null && !n.faction && n.home === x.town?.id && ageOf(n, x.c.s.t) >= 15 && ageOf(n, x.c.s.t) <= 21); return l.length ? { npc: x.g.pick(l) ?? undefined } : null; },
    body: (x) => tell(x, 'There is a bundle by the door, badly tied. $who is standing next to it as if it belonged to someone else. “{I am going to the hall,” $they says. “I have written to them. They wrote back.|There is nothing here,” $they says, and then sees your face, and says, “I mean, there is a great deal here.}”'),
    choices: (x) => [
      { id: 'bless', label: 'Retie the bundle properly', mood: 'warm', run: (y) => { const n = y.npc, hall = activeFactions(y.c).find((f) => f.kind === 'hall'); if (!n) return ''; if (hall) enlist(y.c, n, hall, 0); sway(y.c, n.id, y.id, 16); mood(y, -4); return tell(y, 'You put in the good knife and the bad socks. {You walk with $them as far as the bridge. It was only going to be as far as the gate.|$They does not look back. $They does; at the bend; you both pretend not to have seen.}'); } },
      ...(has(x.p, 'sword') ? [{ id: 'sword', label: 'Take the sword down from the wall', hint: 'It will be theirs, not yours.', mood: 'warm' as const, run: (y: X) => { const n = y.npc, hall = activeFactions(y.c).find((f) => f.kind === 'hall'); if (!n) return ''; give(y.p, 'sword', -1); if (hall) enlist(y.c, n, hall, 1); sway(y.c, n.id, y.id, 30); n.martial.realm = Math.max(1, n.martial.realm); milestone(y.c, `Gave ${n.given} the sword`); return tell(y, '“It pulls to the left,” you say. It is the only thing you can think of. $given holds it the way that $they used to hold frogs.'); } }] : []),
      { id: 'stay', label: 'Say that you need them here', run: (y) => { const n = y.npc; if (!n) return ''; sway(y.c, n.id, y.id, -20); n.nature.reverence = clamp(n.nature.reverence + 0.2, -1, 1); y.p.demon = clamp(y.p.demon + 2, 0, 100); return tell(y, '$They unties the bundle. $They puts everything back exactly where it was. It is the exactness that you will remember.'); } },
    ],
  },
  {
    id: 'quack', on: ['dwell'], reg: 'noir', title: 'Immortality, two coppers a bottle', every: 5,
    weight: (x) => (inTown(x) && x.town?.kind !== 'village' ? 1.4 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a > 24 && n.nature.guile > 0.1); return npc ? { npc } : null; },
    body: (x) => tell(x, 'A crowd by the drum tower. $who has a table, a skeleton, a gong, and small blue bottles. One drop for the liver, two for the heart, three and {your mother-in-law will move out|you will live to bury this dynasty and the next}. {An old man is counting out his coppers. He has done it four times.|A woman near the front is holding a child who is a bad colour.}'),
    choices: (x) => [
      { id: 'expose', label: 'Ask, loudly, what is in it', hint: 'You will need to know the answer.', ...(skill(x.p, 'medicine') < 10 && skill(x.p, 'herbs') < 15 ? { disabled: 'You would have to know something about medicine or herbs.' } : {}), run: (y) => { const n = y.npc; if (!n) return ''; if (test(y, skill(y.p, 'medicine') * 0.4 + y.p.attrs.presence + 4, 14 + n.nature.guile * 5)) { y.p.fame += 4; merit(y.c, 5); sway(y.c, n.id, y.id, -30); bind(y.c, n.id, y.id, 'grudge', 22, 'for a ruined afternoon'); if (y.town) y.town.health = bump(y.town.health, 0.03); return tell(y, '“Cinnabar,” you say. “Realgar. Horse.” {Somebody’s uncle repeats it. It goes to the back like fire through stubble.|The gong is kicked over.} $given leaves the skeleton.'); } return tell(y, '“Ah, a *student*,” says $given, delighted, and by the end of it you are holding a bottle and are not sure how.'); } },
      { id: 'buy', label: 'Buy a bottle', hint: '0.2 taels. It might be anything.', ...(x.p.silver < 0.2 ? { disabled: 'You have not got two coppers.' } : {}), run: (y) => { coin(y.p, -0.2); y.p.tox = clamp(y.p.tox + 5, 0, 100); if (y.g.chance(0.12)) { attr(y, 'spirit', 1); return 'It tastes of lamp oil. That night you dream of a staircase made of birds, and wake up with a clear head and slightly luminous teeth. You never find the man again.'; } y.p.hp = Math.max(3, y.p.hp - 10); return 'It tastes of lamp oil. It is lamp oil.'; } },
      { id: 'learn', label: 'Offer to carry the skeleton', hint: 'There is a trade in this.', run: (y) => { learn(y.c, y.p, 'trade', 6); merit(y.c, -3); coin(y.p, 1.2); if (y.npc) sway(y.c, y.npc.id, y.id, 14); return tell(y, 'You spend a week as an assistant. You learn how to look at a crowd and see its purse. $given {turns out to have been a real physician once|cries, one night, about a customer}. You are paid fairly, which somehow makes it worse.'); } },
    ],
  },
  {
    id: 'plague-rope', on: ['dwell'], reg: 'noir', title: 'They are closing the gate', every: 1,
    weight: (x) => (inTown(x) && !!x.town?.plague && x.town.plague.level > 0.25 ? 14 : 0),
    body: (x) => tell(x, 'A rope across the lane, then across the next. {The gate will be shut at dusk and not opened until it is over.|Carts are going out that are not carrying goods.} {A constable is painting circles on doors and will not look at the people who stand in them.|The coffin-maker has taken on two boys.} You have until the drum.'),
    choices: (x) => [
      { id: 'stay', label: 'Stay, and be of use', mood: 'grave', hint: skill(x.p, 'medicine') >= 10 ? 'They have one physician, and he is ill.' : 'You can carry water. It is most of what medicine is.', run: (y) => {
        const s = y.town; if (!s?.plague) return ''; const med = skill(y.p, 'medicine'); s.plague.level = Math.max(0.05, s.plague.level - 0.12 - med / 260); learn(y.c, y.p, 'medicine', 6); merit(y.c, 14); y.p.fame += 8; y.p.tally.healed += Math.round(2 + med / 6); milestone(y.c, `Stayed inside the rope at ${s.name}`);
        for (const n of folk(y, () => true)) sway(y.c, n.id, y.id, 8);
        spread(y.c, { kind: 'plague-hand', subject: y.id, place: s.id, tone: 'good', weight: 2, text: `when they roped off ${link(s.id, s.name)}, ${link(y.id, `${(y.p.guise ?? y.p).family} ${(y.p.guise ?? y.p).given}`)} was on the inside of the rope, by choice` });
        pass(y.c, 24 * DAY, 0.2); if (!y.c.s.truth.pc) return '';
        if (y.g.chance(0.3 - y.p.attrs.vigor * 0.012)) { y.p.hp = Math.max(3, y.p.hp - 45); injure(y.c, y.p, 'poison', 0.3); return 'Lime, vinegar, buckets. On the nineteenth day you are the one under the blanket. You come back from it thinner and oddly polite. When they take the rope down, people you do not know bow to you in the street.'; }
        return tell(y, 'Lime, vinegar, buckets. You stop counting. {You learn to sleep standing.|A girl teaches you a clapping game through a window. She wins. She goes on winning, every day, and that is how you know it is ending.} When they take the rope down, people you do not know bow to you in the street.');
      } },
      { id: 'out', label: 'Be outside when the drum sounds', run: (y) => { mood(y, -8); const r = y.c.w.region.roads.find((z) => z.a === y.town?.id || z.b === y.town?.id), to = r ? y.c.s.truth.settlements[r.a === y.town?.id ? r.b : r.a] : undefined; if (r && to) { y.p.q = to.q; y.p.r = to.r; pass(y.c, r.watches, 0.3); } return `You are through with the last of the carts. Behind you the bar goes down. ${to ? `It is some days to ${link(to.id, to.name)}, and nobody on the road asks where you have come from. They walk a little to one side.` : ''}`; } },
    ],
  },
  {
    id: 'two-brothers', on: ['dwell'], reg: 'classical', title: 'You are asked to say who is right', every: 3,
    weight: (x) => (inTown(x) && x.p.fame >= 15 ? 3 : 0),
    cast: (x) => { const l = x.g.shuffle(folk(x, (n, a) => a > 24 && !n.faction)); return l[1] ? { npc: l[0], other: l[1] } : null; },
    body: (x) => tell(x, '$who and $other have not spoken for {six|eleven} years except through a wall. {It is about a pear tree. The trunk is on one side, and the pears are on the other.|It is about a pig, lent; a pig, dead; and whether it was the same pig.} Tonight they have both come to you, by separate doors, because they have heard that you are {fair|the sort of person one asks}. The whole lane is standing outside, being quiet at you.'),
    choices: (x) => [
      { id: 'a', label: `Find for ${x.npc?.given ?? 'the first'}`, run: (y) => ruling(y, true) }, { id: 'b', label: `Find for ${x.other?.given ?? 'the second'}`, run: (y) => ruling(y, false) },
      { id: 'c', label: 'Make them eat together first', hint: 'Presence. If it fails they will at least agree about you.', run: (y) => { if (test(y, y.p.attrs.presence * 1.3 + y.p.fame * 0.15, 15)) { if (y.npc && y.other) { sway(y.c, y.npc.id, y.other.id, 40); sway(y.c, y.other.id, y.npc.id, 40); sway(y.c, y.npc.id, y.id, 14); sway(y.c, y.other.id, y.id, 14); } merit(y.c, 5); y.p.fame += 3; return tell(y, 'You serve the soup very hot, so that nobody can talk. By the time that it has cooled {they are both complaining about the same cousin|$ogiven has passed $given the salt, without being asked, out of eleven-year-old habit}. {The lane goes home, disappointed.|Nobody ever does say who was right.}'); } if (y.npc && y.other) { sway(y.c, y.npc.id, y.id, -7); sway(y.c, y.other.id, y.id, -7); } return 'They eat. They compliment the soup, separately. They leave by separate doors. You wash up.'; } },
    ],
  },
  {
    id: 'stolen-pages', on: ['dwell'], reg: 'noir', title: 'Someone has been reading you', every: 999,
    weight: (x) => (x.p.flags['wrote-manual'] && Object.values(x.c.s.truth.relics).some((r) => r.maker === x.id && r.loc.at === 'pc') ? 5 : 0),
    cast: (x) => { const l = living(x.c).filter((n) => n.nature.guile > 0.1 && ageOf(n, x.c.s.t) > 15 && ageOf(n, x.c.s.t) < 45 && !kinOf(x, n) && npcMight(n) > 8); return l.length ? { npc: x.g.pick(l) } : null; },
    body: (x) => tell(x, 'The box is on the shelf. The dust on the box is not. {Your manual is there, but the ribbon is at a different page.|Your manual is gone, and in its place, correctly wrapped, is a cabbage.} There is a wet footprint on the sill, a small one, turned out at the toe. You have seen that walk. It is $who.'),
    choices: () => [
      { id: 'chase', label: 'Go and get it back', mood: 'sharp', run: (y) => { if (y.npc) openBattle(y.c, foeFromNpc(y.npc), 'robbery', 'You find $foe by lamplight, lips moving, on page nine.'); return ''; } },
      { id: 'leave', label: 'Leave a second volume on the sill', mood: 'warm', hint: 'What is it for, if nobody steals it?', run: (y) => { const n = y.npc, r = Object.values(y.c.s.truth.relics).find((z) => z.maker === y.id && z.loc.at === 'pc'); if (!n || !r) return ''; r.loc = { at: 'npc', id: n.id }; r.history.push(`Stolen by ${npcName(n)}, or given.`); n.martial.prog = Math.min(1, n.martial.prog + 0.3); if (r.art && !n.arts.some((a) => a.id === r.art?.id)) n.arts.push(r.art); sway(y.c, n.id, y.id, 34); bind(y.c, n.id, y.id, 'teaching', 50, 'for a second volume'); y.p.tally.taught++; merit(y.c, 4); return tell(y, 'It is gone in the morning. In its place there is {a persimmon|a page of questions, in a cramped, furious hand}. {You answer them.|They are extremely good questions.}'); } },
    ],
  },
  {
    id: 'old-friend-rises', on: ['dwell'], reg: 'classical', title: 'A sedan chair stops', every: 6,
    weight: (x) => (person(x) && x.age > 30 ? 2 : 0),
    cast: (x) => { const l = living(x.c).filter((n) => feels(x, n) > 24 && n.fame > 14 && !kinOf(x, n)); return l.length ? { npc: x.g.pick(l) } : null; },
    body: (x) => tell(x, 'A sedan chair stops at your door, and the whole lane finds something to do near it. It is $who. {You last saw $them asleep with $their face in a plate.|You knew $them when $they owned one coat.} $They has {a seal on $their belt and servants who walk backwards|a very fine coat now, and stands in it as if it were rented}. “{I was passing,” $they says. Nobody passes here.|I need someone to be rude to me,” $they says. “You were always good at it.}”'),
    choices: () => [
      { id: 'rude', label: 'Be rude', mood: 'warm', run: (y) => { if (y.npc) { sway(y.c, y.npc.id, y.id, 18); } mood(y, 12); return tell(y, 'You are very rude. {The servants do not know where to look.|$They laughs until $they has to hold on to the table.} $They stays three days and sleeps on the floor and leaves without the coat.'); } },
      { id: 'ask', label: 'Ask for something while you can', run: (y) => { if (y.npc) { sway(y.c, y.npc.id, y.id, -10); y.npc.wealth *= 0.9; } coin(y.p, 8); return tell(y, '“Of course,” $they says, at once. It is eight taels, in silk. $They does not stay to supper. {You had been going to make the fish.|It was a very quick “of course”.}'); } },
    ],
  },
];
function ruling(x: X, first: boolean): string {
  const w = first ? x.npc : x.other, l = first ? x.other : x.npc; if (!w || !l) return '';
  sway(x.c, w.id, x.id, 14); sway(x.c, l.id, x.id, -16); x.p.fame += 1; if (l.nature.wrath > 0.2) bind(x.c, l.id, x.id, 'grudge', 18, 'over a pear tree, by now');
  return tell(x, `You say it plainly, with reasons. {${w.given} weeps, which is embarrassing.|${w.given} says “*There*,” to the wall.} ${l.given} bows, correctly, and {goes out by the wrong door|will never eat a pear in your presence again}. It was a good judgement. {You could have given the other one just as well.|You lie awake finding the hole in it.}`);
}
