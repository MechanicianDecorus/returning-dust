/** It never goes anywhere. Everything else does, past it. */
import { clamp } from '../../kernel/dmath.ts';
import { DAY, YEAR } from '../../kernel/time.ts';
import { ageOf, living, mutateHex, npc } from '../../sim/ctx.ts';
import { activeFactions } from '../../sim/faction.ts';
import { bind, sway } from '../../sim/karma.ts';
import { kill } from '../../sim/npc.ts';
import { spread } from '../../sim/rumour.ts';
import { link, npcName } from '../../sim/state.ts';
import { foeOf, openBattle } from '../../combat/battle.ts';
import { learnNature, learnPerson, noteOn } from '../../mind/perceive.ts';
import { baseMight, hpMax, injure, merit, milestone, practise } from '../body.ts';
import { pass } from '../time.ts';
import { heldOf } from '../roots.ts';
import type { Storylet, X } from './kit.ts';
import { attr, feels, mood, one, tell, test } from './kit.ts';

const rooted = (x: X): boolean => x.caps.has('rooted') && !x.p.flags['walking'];
const thread = (x: X, n: number): void => { if (x.p.roots) x.p.roots.thread += n; };

export const PLANT: readonly Storylet[] = [
  {
    id: 'axe', on: ['dwell'], reg: 'noir', title: 'Two people with an axe', every: 6,
    weight: (x) => (rooted(x) ? 3.2 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a > 15 && a < 60 && !n.immortal); return npc ? { npc } : null; },
    body: (x) => tell(x, 'Footsteps, and a weight in them that you know. $who {walks round you, looking up, the way that one looks at a price|slaps your bark twice, as if you were a horse}. “{This one,” $they says. “This is a roof beam and a coffin and a winter.|Straight for thirty feet,” $they says. “It is a shame.} Give me the wedge.”'),
    choices: (x) => [
      { id: 'hold', label: 'Hold', mood: 'grave', hint: 'It will be you against the axe.', run: (y) => { if (y.npc) openBattle(y.c, { ...foeOf(y.g, 'band', npcName(y.npc), Math.round(8 + y.npc.attrs.vigor * 0.8 + baseMight(y.p) * 0.4)), id: y.npc.id, kind: 'person' }, 'felling', '$foe spits on both hands.'); return ''; } },
      { id: 'limb', label: 'Drop a limb, and let them have it', hint: 'Better a branch than an argument.', run: (y) => { y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.3); if (y.npc) sway(y.c, y.npc.id, y.id, 12); y.p.standing.flora!.prog = clamp(y.p.standing.flora!.prog - 0.05, 0, 1); return tell(y, 'You let go of the big one on the north side. It takes a long time to fall. $given stands with the axe over $their shoulder, looking at the limb, and then up, and then, carefully, at the ground. {“Well,” $they says. “Thank you.” And looks round to see if anybody heard.|$They takes off $their hat. $They does not know why $they has done it.}'); } },
      ...(x.caps.has('dreamspeech') ? [{ id: 'dream', label: 'Wait until they nap in your shade', hint: 'They always do, first.', mood: 'warm' as const, run: (y: X) => { const n = y.npc; if (!n) return ''; if (test(y, y.p.attrs.spirit + y.p.attrs.presence * 0.5, 9 + n.attrs.will * 0.5)) { sway(y.c, n.id, y.id, 20); y.p.tally.sheltered++; noteOn(y.c, n, 'Will not cut a certain tree, and will not say why.'); return tell(y, '$given dreams of a very old person who is standing on one leg, with great patience, on top of everybody that $they has ever loved. $They wakes with a shout. {$They ties $their belt round your trunk before $they goes, for want of anything better.|The axe is still there in the spring. You grow round it.}'); } openBattle(y.c, { ...foeOf(y.g, 'band', npcName(n), Math.round(10 + n.attrs.vigor * 0.8 + baseMight(y.p) * 0.4)), id: n.id, kind: 'person' }, 'felling', '$foe wakes, rubs both eyes, says “*Trees*,” and picks up the axe.'); return ''; } }] : []),
    ],
  },
  {
    id: 'lovers', on: ['dwell'], reg: 'classical', title: 'Two people who think that they are alone', every: 5,
    weight: (x) => (rooted(x) ? 2.6 : 0),
    cast: (x) => { const f = one(x, (n, a) => n.sex === 'f' && !n.spouse && a >= 16 && a <= 32 && !n.immortal), m = one(x, (n, a) => n.sex === 'm' && !n.spouse && a >= 16 && a <= 34 && !n.immortal && n.family !== f?.family); return f && m ? { npc: f, other: m } : null; },
    body: (x) => tell(x, '$who and $other, at dusk, with a good arm’s length of bark between them. {They are discussing the price of buckwheat. They have been discussing it for an hour.|He has a knife out. He is not dangerous; he is trying to carve, and cannot spell.} You have the only shade and the only privacy for miles. {Neither of them is going to say it.|If somebody does not do something you will be listening to buckwheat until you are timber.}'),
    choices: () => [
      { id: 'fall', label: 'Let something fall', mood: 'warm', hint: 'Petals, needles, whatever you have.', run: (y) => { const a = y.npc, b = y.other; if (!a || !b) return ''; y.p.tally.sheltered += 2; mood(y, 8); merit(y.c, 2); if (y.g.chance(0.45 + y.p.attrs.presence * 0.02) && !a.spouse && !b.spouse) { a.spouse = b.id; b.spouse = a.id; sway(y.c, a.id, b.id, 50); sway(y.c, b.id, a.id, 50); sway(y.c, a.id, y.id, 20); sway(y.c, b.id, y.id, 20); return tell(y, 'All of it, at once. They stand in it. It goes on for longer than either of them can keep a straight face. {They are married before the frost. They tell people that it was the tree. People smile.|“You have something in your hair,” he says. “I have *everything* in my hair,” says $given.}'); } sway(y.c, a.id, b.id, 15); sway(y.c, b.id, a.id, 15); return tell(y, 'It lands on them both. She looks up. He looks at her looking up. “It is early for that,” he says, of you, and she agrees that it is early, and they go home. *Buckwheat*.'); } },
      { id: 'letters', label: 'Hold still while he carves', run: (y) => { const b = y.other; y.p.hp = Math.max(4, y.p.hp - 4); attr(y, 'presence', 0.4); y.p.tally.sheltered += 2; if (b) { learnPerson(y.c, b); sway(y.c, b.id, y.id, 8); } y.p.milestones.push({ t: y.c.s.t, text: 'Two names were cut in the bark' }); return tell(y, 'It hurts, in the slow way. He spells her name wrong. It will be there, wrong, at the height of a person’s heart, and then at the height of a person’s hat, and then in the sky, long after everybody who knew that it was wrong.'); } },
      { id: 'drip', label: 'Drip on them', run: (y) => { mood(y, 5); if (y.npc && y.other) { sway(y.c, y.npc.id, y.other.id, -8); } return 'Yesterday’s rain. Down the neck. You are not proud of it. You are a little proud of it.'; } },
    ],
  },
  {
    id: 'sitter', on: ['dwell'], reg: 'mythic', title: 'Someone sits down and does not get up', every: 12,
    weight: (x) => (rooted(x) ? 2 : 0),
    body: (x) => tell(x, 'A person in {patched grey|a robe with nothing under it} sits down with {a very straight|a very bent} back against you, and closes both eyes, and is not asleep. {Days go by. A sparrow tries the head for a nest site.|It snows. It does not snow on them.} You can feel the breath go in, and down, and *round*. You had thought that you were the only thing on this hillside that knew how to do that.'),
    choices: () => [
      { id: 'breathe', label: 'Breathe with them', run: (y) => { practise(y.c, y.p, 'flora', 18, 1.3); attr(y, 'insight', 0.8); attr(y, 'spirit', 0.6); y.p.tally.sheltered++; pass(y.c, 40 * DAY, 1); return tell(y, 'In for the length of a morning. Out for the length of an afternoon. {On the fortieth day they stand up, bow to you, lower than one bows to a tree, and go away down the hill without having said one word.|“Ah,” they say on the fortieth day, “so *that* is where it was coming from.”} You have a new ring, and it is perfectly round.'); } },
      { id: 'shade', label: 'Lean, so that they have shade', mood: 'warm', run: (y) => { merit(y.c, 6); y.p.tally.sheltered++; y.p.tally.worship++; attr(y, 'presence', 0.5); return 'It costs you a season to lean that far. They notice. Before they go they pour out their last water at your foot. It was not much. They had a long way to walk.'; } },
      { id: 'drink', label: 'Drink from them, a little', mood: 'sharp', run: (y) => { practise(y.c, y.p, 'flora', 30, 1.4); merit(y.c, -8); y.p.demon = clamp(y.p.demon + 6, 0, 100); return 'One hair of root, up through the cloth, so fine. It is like drinking a bell. They sit there. You think that they have not felt it. When they get up they are older. They look at you for some time, and it is not anger. “You will want to be careful with that,” they say. “It is how *I* started.”'; } },
    ],
  },
  {
    id: 'wounded', on: ['dwell'], reg: 'noir', title: 'Blood on the roots', every: 8,
    weight: (x) => (rooted(x) ? 2.2 : 0),
    cast: (x) => { const l = living(x.c).filter((n) => n.martial.realm >= 1 && !n.immortal && ageOf(n, x.c.s.t) > 17 && ageOf(n, x.c.s.t) < 60); return l.length ? { npc: x.g.pick(l) } : null; },
    body: (x) => tell(x, '$who comes up the hill at night, badly, and gets as far as you. {There is an arrow in it somewhere.|$Their hand is pressed to $their side as if to keep a door shut.} Warm, and salt, all down into the soil. Your roots turn towards it before you have decided anything. Lower down, there are torches, and dogs that are not sure.'),
    choices: () => [
      { id: 'hide', label: 'Close over them', mood: 'warm', hint: 'Leaves, moss, a hollow you had been saving.', run: (y) => { const n = y.npc; if (!n) return ''; y.p.tally.sheltered++; merit(y.c, 8); n.wounds = 0.5; sway(y.c, n.id, y.id, 45); bind(y.c, n.id, y.id, 'favour', 50, 'for a night inside a tree'); learnPerson(y.c, n); milestone(y.c, `Hid ${npcName(n)} from the torches`); return tell(y, 'The torches go by on both sides. One of the dogs looks straight at you, and thinks about it, and is a good dog, and says nothing. {In the morning $given puts $their forehead against your bark for some time.|$They sleeps for two days with $their mouth open. When $they has gone there is a knot of red cord round your lowest branch.}'); } },
      { id: 'let', label: 'Let the hill have them', mood: 'grave', run: (y) => { const n = y.npc; if (!n) return ''; if (y.g.chance(0.6)) { kill(y.c, n, 'a wound, under a tree'); mutateHex(y.c, y.p.q, y.p.r, (d) => { d.corpse = (d.corpse ?? 0) + 2; }); practise(y.c, y.p, 'flora', 20, 1); thread(y, 2); merit(y.c, -4); return tell(y, 'You do nothing. It is what you are best at. Toward dawn $they says a name; it is not yours; there is nobody else to hear it. {You grow well, that year.|You keep the name. You do not know what else to do with it.}'); } n.wounds = 0.9; return tell(y, 'You do nothing. $They looks up into you for a long time. Then $they gets up, which nobody would have expected, and goes on.'); } },
    ],
  },
  {
    id: 'ribbon', on: ['dwell'], reg: 'classical', title: 'A red ribbon', every: 7,
    weight: (x) => (rooted(x) && (x.p.standing.flora?.realm ?? 0) >= 1 ? 3 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a > 16 && n.nature.reverence > -0.2); return npc ? { npc } : null; },
    body: (x) => tell(x, `$who ties a red ribbon to you, and stands back, and claps twice. {“For my mother’s eyes,” $they says.|“A boy,” $they says. “Or a girl. Or, honestly, a good night’s sleep.”|“Let him come back,” $they says, “or let me stop looking at the road.”} ${x.p.tally.worship > 8 ? 'There are a good many ribbons already. In a wind you sound like a small, polite crowd.' : 'Nobody has ever asked you for anything before. You find that you are standing up straighter.'}`),
    choices: (x) => [
      { id: 'accept', label: 'Accept it', hint: 'They will tell others. Incense is a kind of rain.', run: (y) => { y.p.tally.worship += 3; attr(y, 'presence', 0.5); practise(y.c, y.p, 'flora', 6, 1.2); if (y.npc) sway(y.c, y.npc.id, y.id, 10); if (y.near && y.p.tally.worship >= 9 && !y.p.flags['cult']) { y.p.flags['cult'] = y.c.s.t; milestone(y.c, 'A shrine was built at the foot of the trunk'); spread(y.c, { kind: 'tree-god', subject: y.id, place: y.near.id, tone: 'good', weight: 2, text: `there is a tree above ${link(y.near.id, y.near.name)} that answers. They have put a roof over its feet` }); return 'By midsummer there is a box for coins. By autumn there is a small roof, badly made, with a great deal of love. Somebody sweeps. You had not known that you were untidy.'; } return tell(y, 'You keep the ribbon. It fades to pink, then to nothing much. {They come back with a cousin.|By then there are four more.}'); } },
      { id: 'answer', label: 'Try to actually do it', mood: 'warm', hint: 'This is what gods find difficult.', run: (y) => { const n = y.npc; if (!n) return ''; y.p.force = Math.max(0, y.p.force - 20); if (test(y, y.p.attrs.spirit + y.p.attrs.insight * 0.5 + heldOf(y.p.roots, 'mycelium') * 2, 15)) { if (n.ill) n.ill = null; n.fame += 1; sway(y.c, n.id, y.id, 38); bind(y.c, n.id, y.id, 'favour', 30, 'for a prayer that worked'); y.p.tally.worship += 5; merit(y.c, 8); return tell(y, 'You have no idea how one does it. You think about it as hard as you can, in the direction of the village, for eleven days. {It works, or it would have happened anyway.|$They comes back running, and cannot speak, and hugs you, and gets sap on a good coat.} You will never know. You are not going to mention that to anybody.'); } y.p.tally.worship++; return tell(y, 'You think about it as hard as you can. Nothing happens. $given comes back in the winter and unties the ribbon, and folds it, and says, “You tried, I expect.” It is the kindest thing that anybody has ever said to you, and it is unbearable.'); } },
      { id: 'shake', label: x.p.tally.worship > 5 ? 'Shake them all off' : 'Shake it off', hint: 'Gods get visitors. Visitors have axes, eventually.', run: (y) => { y.p.tally.worship = Math.max(0, y.p.tally.worship - 4); attr(y, 'will', 0.6); if (y.npc) sway(y.c, y.npc.id, y.id, -6); return 'A windless day. It falls anyway. People have been told clearer things than that and not listened, but these listen.'; } },
    ],
  },
  {
    id: 'lightning', on: ['dwell'], reg: 'mythic', title: 'The sky looks at you', every: 9,
    weight: (x) => (rooted(x) ? 1.8 : 0),
    body: (x) => tell(x, `{All the birds leave.|The air tastes of coins.} ${x.p.tally.worship > 10 ? 'You are the tallest thing on this hill, and the most talked about.' : 'You are not the tallest thing on this hill. It does not seem to be about height.'} Every needle, every leaf, every hair of root is standing on end. {Up in the dark somebody is clearing a throat.|You have the length of one breath, and you do not have breath.}`),
    choices: (x) => [
      { id: 'take', label: 'Take it, all the way down', mood: 'grave', hint: 'Will. What does not split you is yours.', run: (y) => { if (test(y, y.p.attrs.will + y.p.attrs.vigor * 0.6, 17)) { practise(y.c, y.p, 'flora', 40, 1.5); attr(y, 'spirit', 1); y.p.hp = Math.max(5, y.p.hp - hpMax(y.p) * 0.4); milestone(y.c, 'Was struck by lightning, and kept it'); return 'White. Then a sound, which was the world shutting. You are on fire, in a line, from the crown to the third root; and you *hold* it, like a word that you have been trying to remember, and it goes in. In spring one half of you comes into leaf a full month early, and hums.'; } y.p.hp = Math.max(3, y.p.hp - hpMax(y.p) * 0.75); injure(y.c, y.p, 'foundation', 0.35); return 'White. When there is anything again, there is less of you. You smoke for two days. A child from below comes and looks, and puts one hand on the burnt part, and says, “*Poor* thing,” and you would like it to be noted that you did not burn her.'; } },
      { id: 'ground', label: 'Pass it down to the rock', ...(heldOf(x.p.roots, 'stone') < 1 ? { disabled: 'You have no root in bedrock.' } : {}), run: (y) => { practise(y.c, y.p, 'flora', 10, 1); thread(y, 3); y.p.hp = Math.max(5, y.p.hp - hpMax(y.p) * 0.12); return 'You do not take it and you do not refuse it. You show it the way. Under you the rock says *oh*, very quietly, and cracks, and lets you a little further in.'; } },
      { id: 'other', label: 'Bend', hint: 'There is a taller oak on the ridge.', run: (y) => { merit(y.c, -2); attr(y, 'grace', 0.6); return 'You bend. It is undignified. The oak on the ridge had been there for four hundred years and had never, to your knowledge, said an unkind thing about anyone. There is a good deal more light now, from that side.'; } },
    ],
  },
  {
    id: 'dry-years', on: ['dwell'], reg: 'ledger', title: 'No rain', every: 3,
    weight: (x) => (rooted(x) && x.p.fed < 40 ? 9 : 0),
    body: () => 'The ground has cracked into plates, and the plates have curled at the edges. The stream is a line of stones that remember it. You count what you have. Every leaf is a mouth.',
    choices: (x) => [
      { id: 'leaves', label: 'Drop the leaves', hint: 'Lose a season. Keep the wood.', run: (y) => { y.p.fed = clamp(y.p.fed + 24, 0, 100); y.p.standing.flora!.prog = clamp(y.p.standing.flora!.prog - 0.04, 0, 1); return 'You let them go, green. People coming up from the village stop and look, and one of them says, “If even *that* one…” and they go down again without finishing.'; } },
      { id: 'deep', label: 'Go down', hint: 'Spend root-thread, or strength.', run: (y) => { if (y.p.roots && y.p.roots.thread >= 2) { y.p.roots.thread -= 2; y.p.fed = clamp(y.p.fed + 45, 0, 100); attr(y, 'will', 0.4); return 'Past the clay. Past the red gravel. Past something that had been a road. There is a cold place, and at the bottom of the cold place there is a sound like someone turning over in bed, and it is *water*.'; } y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.35); y.p.fed = clamp(y.p.fed + 16, 0, 100); return 'You go down with nothing to go down with. Half of what you send dies on the way. The other half finds mud, and you drink it as if it were wine.'; } },
      { id: 'take', label: 'Drink what the field is drinking', mood: 'sharp', ...(!x.near ? { disabled: 'There is no field near enough.' } : {}), run: (y) => { y.p.fed = clamp(y.p.fed + 55, 0, 100); if (y.near) { y.near.grain = clamp(y.near.grain - 0.8, 0, 24); y.near.wealth = clamp(y.near.wealth - 0.02, 0, 1); } merit(y.c, -5); return tell(y, 'It is right there, downhill, in rows. By morning the barley nearest you is the colour of paper. {An old man comes and stands in it. He looks at the barley. Then he turns round, and looks at you, green to the tips.|You are very green, that summer. It is noticed.}'); } },
    ],
  },
  {
    id: 'swing', on: ['dwell'], reg: 'classical', title: 'A rope over the low branch', every: 10,
    weight: (x) => (rooted(x) ? 2.4 : 0),
    cast: (x) => { const old = x.p.flags['swing'] ? npc(x.c, `n${x.p.flags['swing']}`) : undefined; if (old && old.died === null && x.c.s.t - (x.p.flags['swung'] ?? 0) > 12 * YEAR) return { npc: old, n: 1 }; const kid = one(x, (_n, a) => a >= 6 && a <= 11); return kid ? { npc: kid, n: 0 } : null; },
    body: (x) => tell(x, x.n ? '$who is standing where the swing was. {There is still a groove.|$They puts a hand up to the branch, and it is a good way above $their hand now.} The last time that you saw $them $they came up to your second knot. $They is ${age} and has {somebody’s baby on one hip|been crying, and has come somewhere to finish}. “{It was bigger,” $they says.|I used to tell you things,” $they says. “I expect you have forgotten.}”' : '$who, who is ${age}, has a rope, and a plank, and no plan. It takes $them all day. {$They talks the whole time. You learn a great deal about a pig.|$They falls out of you four times and bows an apology after each.} At last $they sits on the plank, and pushes off, and the whole of your left side says *creak*.', { age: x.npc ? ageOf(x.npc, x.c.s.t) : 8 }),
    choices: (x) => (x.n ? [
      { id: 'creak', label: 'Creak', mood: 'warm' as const, run: (y: X) => { const n = y.npc; if (!n) return ''; y.p.flags['swing'] = 0; sway(y.c, n.id, y.id, 30); y.p.tally.sheltered++; merit(y.c, 4); mood(y, 12); return tell(y, 'Exactly the same note. {$given laughs, and then has to sit down.|$They stays until it is dark. $They tells you all of it. It is a longer story than the pig, but there is a pig in it.} When $they goes, $they pats you, twice, low down, where a child would have reached.'); } },
      { id: 'still', label: 'Let them have the quiet', run: (y: X) => { const n = y.npc; y.p.flags['swing'] = 0; if (n) sway(y.c, n.id, y.id, 14); attr(y, 'insight', 0.3); return 'You do nothing at all, as well as you know how. It is what they came for.'; } },
    ] : [
      { id: 'hold', label: 'Hold the branch level', mood: 'warm' as const, run: (y: X) => { const n = y.npc; if (!n) return ''; y.p.flags['swing'] = Number(n.id.slice(1)); y.p.flags['swung'] = y.c.s.t; sway(y.c, n.id, y.id, 26); y.p.tally.sheltered++; mood(y, 10); return tell(y, 'All summer. You had not known that you had a sense of rhythm. {You put on a little extra wood just there, on the underside, where it will not show.|By autumn there is a groove in the bark, and you find that you are being careful of it.}'); } },
      { id: 'drop', label: 'Drop the rope', run: (y: X) => { if (y.npc) sway(y.c, y.npc.id, y.id, -6); attr(y, 'will', 0.3); return tell(y, '$They lands on $their back, and looks up at you with $their mouth open, not hurt: *astonished*. It had not occurred to $them that you might mind. {You have that look for years.|Nobody comes, for a while. It is very peaceful. It is what you wanted.}'); } },
    ]),
  },
  {
    id: 'borers', on: ['dwell'], reg: 'ledger', title: 'Something is eating you', every: 11,
    weight: (x) => (rooted(x) ? 1.8 : 0),
    body: () => 'A tick, under the bark, on the shady side. Then another, answering. They are the length of a rice grain, and they are not malicious, and they are making a *city*.',
    choices: () => [
      { id: 'resin', label: 'Drown them in resin', hint: 'Costs strength.', run: (y) => { y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.2); y.p.force = Math.max(0, y.p.force - 15); attr(y, 'vigor', 0.5); return 'Slow gold, street by street. You feel each of the lights go out. In ten thousand years somebody will wear one of them as a pendant, and think that it is pretty, and it will be.'; } },
      { id: 'bird', label: 'Make it known to the woodpeckers', hint: 'Presence.', run: (y) => { if (test(y, y.p.attrs.presence + heldOf(y.p.roots, 'mycelium') * 2, 9)) { mood(y, 4); return 'You go soft in the right place, and wait. They come in a red-capped gang, early, on scaffolding of their own toes, and for a month it is like being repaired by drunks. But they are thorough.'; } y.p.hp = Math.max(4, y.p.hp - hpMax(y.p) * 0.35); injure(y.c, y.p, 'flesh', 0.35); return 'No birds. The city spreads. It has suburbs. You lose a limb to it, in the end, in a high wind, and find that it is hollow all the way down and quite beautifully made.'; } },
    ],
  },
  {
    id: 'burial', on: ['dwell'], reg: 'classical', title: 'They have chosen the place', every: 9,
    weight: (x) => (rooted(x) && !!x.near ? 2.2 : 0),
    cast: (x) => { const dead = Object.values(x.c.s.truth.npcs).filter((n) => n.died !== null && x.c.s.t - n.died < 12 * YEAR && n.home === x.near?.id && ageOf(n, x.c.s.t) > 40), d = dead.length ? x.g.pick(dead) : undefined; const kin = d ? [d.spouse, ...d.kids].map((k) => npc(x.c, k)).find((n) => n?.died === null) ?? one(x, (_n, a) => a > 20) : undefined; return d && kin ? { npc: d, other: kin } : null; },
    body: (x) => tell(x, `$other, and some others, in white, with spades. {They ask you. They actually ask you; an old man bows, and waits, and seems satisfied.|It rains on them, and they do not hurry.} They are putting $who in the ground on your south side, where it is warm. ${feels(x, x.npc) > 5 ? 'You knew the footsteps.' : 'You did not know the footsteps. You will know the rest.'}`),
    choices: () => [
      { id: 'hold', label: 'Put a root round it, gently', mood: 'warm', run: (y) => { const n = y.npc, o = y.other; if (!n) return ''; if (o) { sway(y.c, o.id, y.id, 16); bind(y.c, o.id, y.id, 'love', 18, `for keeping ${n.given}`); } thread(y, 1.5); merit(y.c, 3); y.p.tally.sheltered++; y.c.s.truth.graves.push({ id: `g${y.c.s.truth.nextId++}`, q: y.p.q, r: y.p.r, who: n.id, name: npcName(n), t: y.c.s.t, text: `${npcName(n)}, buried on the south side of a tree` }); return tell(y, 'You go round the box, and do not go in. {They come every spring, on the day. They tell $them the news. You find that you are looking forward to it.|For a year or so there is something, in the dark, like someone humming. Then there is only soil. But it is very *good* soil.}'); } },
      { id: 'listen', label: 'Go in, and listen', mood: 'grave', run: (y) => { const n = y.npc; if (!n) return ''; practise(y.c, y.p, 'flora', 16, 1.2); attr(y, 'insight', 0.5); thread(y, 1); y.p.demon = clamp(y.p.demon + 3, 0, 100); learnPerson(y.c, n); const word = learnNature(y.c, n); const s = n.secret?.text; if (s) noteOn(y.c, n, `Told by the ground: ${s}.`); return tell(y, `It is not speech. It is more like a taste with a face in it. ${word ? `${n.given} was ${word}; you had guessed that from the walk.` : ''} ${s ? `And there is something under that, folded small. *${s}.*` : 'There was a yellow dog. There was a very great deal of yellow dog.'}`); } },
    ],
  },
  {
    id: 'bridge-timber', on: ['dwell'], reg: 'ledger', title: 'A man with a measuring cord', every: 25,
    weight: (x) => (rooted(x) && (x.p.standing.flora?.realm ?? 0) >= 2 && activeFactions(x.c).some((f) => f.kind === 'garrison') ? 2.4 : 0),
    body: (x) => tell(x, 'An official, two soldiers, and a cord with knots in it. He measures you twice and writes it down. “{Main span,” he says.|The keel, or the gate,” he says. “They will want to argue about it.}” There is to be a new bridge at $place. {There is a number painted on you now, in white. It is a low number.|He is not a bad man. He has a cold. He eats his lunch in your shade and wraps up the crumbs.}'),
    choices: (x) => [
      { id: 'crooked', label: 'Become useless', hint: 'There is a passage about this in the classics.', run: (y) => { attr(y, 'insight', 0.8); attr(y, 'vigor', -0.5); y.p.hp = Math.max(4, y.p.hp - 12); return 'It takes you until spring: a twist here, a rot there, a great carbuncle at breast height. When they come with the saws they stand in front of you for some time. “What *happened*?” says the official. He paints out the number himself. You think, as he does it, that he looks relieved.'; } },
      { id: 'fright', label: 'Give them something to put in the report', mood: 'sharp', run: (y) => { if (test(y, y.p.attrs.spirit + baseMight(y.p) * 0.3, 15)) { y.p.tally.worship += 4; y.p.infamy += 2; if (y.near) spread(y.c, { kind: 'tree-god', subject: y.id, place: y.near.id, tone: 'plain', weight: 2, text: `the saws bled at the big tree above ${link(y.near.id, y.near.name)}, and the sawyers have asked to be paid and sent home` }); return 'At the first stroke you let the sap come *red*. It is only a matter of iron in the water. One soldier says a prayer. The other says a different one. The bridge, in the end, is built of stone, and is much better for it.'; } openBattle(y.c, foeOf(y.g, 'band', 'a sawyers’ gang under orders', Math.round(18 + baseMight(y.p) * 0.5)), 'felling', '“It is only *iron*,” says the oldest of them, tasting it. $foe spreads out round you.'); return ''; } },
      ...(x.caps.has('dreamspeech') ? [{ id: 'dream', label: 'Speak to him while he has his lunch', mood: 'warm' as const, run: (y: X) => { merit(y.c, 2); mood(y, 8); y.p.tally.sheltered++; return 'He dreams that he is a boy, and up a tree, and that nobody can find him. When he wakes he sits there. Then he takes out the paper, and licks the brush, and puts a line through you. Next to it he writes *diseased*, and next to that, much smaller, after some thought, *my apologies*.'; } }] : []),
    ],
  },
  {
    id: 'bees', on: ['dwell'], reg: 'classical', title: 'Lodgers', every: 14,
    weight: (x) => (rooted(x) ? 1.6 : 0),
    body: () => 'Bees, about nine thousand of them, in a hanging, roaring beard. They have been turned out of somewhere. The scouts have found the hollow at your third fork, and have gone back, and are *dancing* about it.',
    choices: () => [
      { id: 'yes', label: 'Give them the hollow', mood: 'warm', run: (y) => { attr(y, 'presence', 0.6); thread(y, 1); y.p.tally.sheltered++; mood(y, 6); return 'They move in like weather. After that you are never quite alone. You bloom twice as heavily, because someone is paying attention; and boys who climb you come down much faster than they went up.'; } },
      { id: 'no', label: 'Close it', run: (y) => { attr(y, 'vigor', 0.4); return 'You close it, with bark, over a week. They hang there another day in the rain. Then they take the vote again.'; } },
    ],
  },
];
