/** Nights belong to it. People do too, a little. */
import { clamp } from '../../kernel/dmath.ts';
import { DAY } from '../../kernel/time.ts';
import { npc } from '../../sim/ctx.ts';
import { bind, sway } from '../../sim/karma.ts';
import { npcName } from '../../sim/state.ts';
import { foeFromNpc, foeOf, openBattle } from '../../combat/battle.ts';
import { learnNature, learnPerson, learnPlace, noteOn } from '../../mind/perceive.ts';
import { coin, injure, learn, merit, mightOf, milestone, practise, skill } from '../body.ts';
import { pass } from '../time.ts';
import type { Storylet } from './kit.ts';
import { attr, feels, mood, one, tell, test } from './kit.ts';

export const FOX: readonly Storylet[] = [
  {
    id: 'snare', on: ['road', 'dwell'], reg: 'noir', title: 'Wire', every: 2,
    weight: (x) => (x.caps.has('beast-shaped') ? 3 : 0),
    cast: (x) => { const npc = one(x, (n) => n.job === 'hunter' || n.job === 'farmer' || n.job === 'herb gatherer'); return npc ? { npc } : null; },
    body: (x) => tell(x, 'It smelled of nothing, which should have told you. Wire, above the left forepaw, and the more you pull the more it is part of you. {Dew. A thrush. Everything extremely clear.|The stake has been driven by someone who knew what they were about.} Footsteps are coming up from $place. Not hurrying. They have a stick, and they whistle.'),
    choices: (x) => [
      { id: 'gnaw', label: 'Chew', mood: 'sharp', hint: 'Not the wire.', run: (y) => { injure(y.c, y.p, 'bone', 0.4); y.p.hp = Math.max(3, y.p.hp - 14); attr(y, 'will', 0.8); return tell(y, 'It takes less time than you would think. {You leave two toes and a good deal of surprise.|By the time the whistling stops, there is only wire, and a small red argument for being elsewhere.}'); } },
      { id: 'dead', label: 'Be dead', hint: 'Grace, and a talent for stillness.', run: (y) => { const n = y.npc; if (test(y, y.p.attrs.grace + skill(y.p, 'stealth') * 0.25, 12 + (n?.attrs.insight ?? 8) * 0.5)) { learn(y.c, y.p, 'stealth', 4); return tell(y, 'You let your tongue hang. You let a fly land on it. $who says, “Well now,” and undoes the wire to get a better look at the pelt, and is left holding it. {The wire, not the pelt.|“*Well* now,” says $given to the empty morning.}'); } y.p.hp = Math.max(3, y.p.hp - 30); injure(y.c, y.p, 'flesh', 0.4); return tell(y, 'You are very good at being dead. $who pokes you with the stick to be sure, and it hurts, and you are less good at it. What follows is brief and undignified. You get away with your skin on.'); } },
      ...(x.caps.has('speech') ? [{ id: 'speak', label: 'Say “good morning”', mood: 'warm' as const, run: (y: typeof x) => { const n = y.npc; if (!n) return ''; if (n.nature.reverence + n.nature.mercy > -0.2) { sway(y.c, n.id, y.id, 18); bind(y.c, y.id, n.id, 'favour', 30, 'for undoing a wire'); learnPerson(y.c, n); return tell(y, '$who sits down in the wet grass. After some time $they says, “Good morning.” $They undoes the wire. $They apologises to your paw, specifically. {You owe $them, now. You both know how these stories go.|“My grandmother said,” says $given, and does not go on.}'); } n.fame += 1; if (y.near) y.near.suspicion = clamp(y.near.suspicion + 25, 0, 100); y.p.hp = Math.max(3, y.p.hp - 20); return tell(y, '$who screams. It is a very high scream for the size of the person. The stick comes down on the stake by accident, and you are gone, and by noon all of $place will know what you said and that you said it politely.'); } }] : []),
    ],
  },
  {
    id: 'reader-at-window', on: ['dwell'], reg: 'classical', title: 'A lit window, and someone reading aloud', every: 1,
    weight: (x) => (x.caps.has('nightsight') && !!x.near ? 4 : 0),
    cast: (x) => { const k = x.p.flags['reader'], old = k ? npc(x.c, `n${k}`) : undefined; const who = old && old.died === null ? old : one(x, (n, a) => a > 15 && (n.speech === 'scholar' || n.job === 'widow' || n.job === 'teacher' || n.job === 'headman')); return who ? { npc: who } : null; },
    body: (x) => tell(x, feels(x, x.npc) > 12 ? '$who has left the window open again. {There is a dish on the sill. There is always a dish on the sill, now.|$They reads more slowly than $they used to, and stops at the hard words, as if someone might want to ask.}' : 'You had come about the hens. But there is a lit window, and $who inside it, reading aloud to nobody. {It is about a man who rows upriver and finds a village that has not heard about the war.|It is a list of the properties of clouds.} The words go into your ears and *stay* there.'),
    choices: () => [
      { id: 'listen', label: 'Stay until the lamp goes out', mood: 'warm', run: (y) => { const n = y.npc; if (!n) return ''; y.p.flags['reader'] = Number(n.id.slice(1)); learn(y.c, y.p, 'letters', 6); attr(y, 'insight', 0.4); sway(y.c, n.id, y.id, 9); learnPerson(y.c, n); learnNature(y.c, n); mood(y, 6); return tell(y, 'You stay. {A moth goes round and round. You let it.|At the end $they shuts the book and says, to the dark, “Tomorrow, then.” You go absolutely still.}'); } },
      { id: 'gift', label: 'Leave a pheasant on the sill', mood: 'warm', run: (y) => { const n = y.npc; if (!n) return ''; y.p.flags['reader'] = Number(n.id.slice(1)); sway(y.c, n.id, y.id, 15); merit(y.c, 2); y.p.fed = clamp(y.p.fed - 10, 0, 100); return tell(y, 'In the morning, from the eaves, you watch $given look at the pheasant, and then up, and then all round, and then take it in and shut the door very gently, so as not to frighten anybody.'); } },
      { id: 'hens', label: 'You came about the hens', run: (y) => { y.p.fed = clamp(y.p.fed + 30, 0, 100); if (y.near) y.near.suspicion = clamp(y.near.suspicion + 6, 0, 100); if (y.npc) sway(y.c, y.npc.id, y.id, -4); return tell(y, 'You get two. Behind you the reading stops in the middle of a line. {You find, days later, that you want to know what the man did about the village.|You are full, and vaguely annoyed.}'); } },
    ],
  },
  {
    id: 'exorcist', on: ['dwell', 'road'], reg: 'noir', title: 'A man with a peachwood sword', every: 1,
    weight: (x) => (x.caps.has('moonfed') && !!x.near && x.near.suspicion >= 55 ? 26 : 0),
    body: (x) => tell(x, '$place has clubbed together. {He is sixty, with a cough and good boots.|She is young and has done this eleven times and does not enjoy it.} Paper on every lintel, a dog of the wrong breed, a little bell that is not very loud and that you can feel in your back teeth from half a *li* away. {They have paid in advance, so it is probably a real one.|There is a chalk line round the well.}').replace('*li*', '[[term:li|li]]'),
    choices: (x) => [
      { id: 'fight', label: 'Settle it on the threshing floor', mood: 'sharp', run: (y) => { const heat = y.near?.suspicion ?? 50; if (y.near) y.near.suspicion = 20; openBattle(y.c, { ...foeOf(y.g, 'band', 'the exorcist', Math.round(16 + heat * 0.2 + mightOf(y.p) * 0.35)), kind: 'person', greed: 0.2, honour: 0.4, mercy: -0.1 }, 'exorcism', 'Moon, chalk, straw. $foe {rolls up one sleeve|says a word in a language that was old when this road was a river}.'); return ''; } },
      { id: 'gone', label: 'Be a long way off for a month', run: (y) => { pass(y.c, 28 * DAY, 0.6); if (y.near) y.near.suspicion = clamp(y.near.suspicion - 45, 0, 100); mood(y, -6); return tell(y, 'You eat frogs in the hills. {When you come back the paper on the lintels has gone to string in the rain.|The bell follows you for a week in your sleep.}'); } },
      { id: 'dog', label: 'Lead the bell to the magistrate’s kennels', hint: 'Stealth, and a sense of humour.', run: (y) => { if (test(y, skill(y.p, 'stealth') * 0.4 + y.p.attrs.grace, 17)) { if (y.near) y.near.suspicion = 8; y.p.fame += 1; learn(y.c, y.p, 'stealth', 4); mood(y, 12); return 'By dawn the exorcist has bound, in seven colours of thread, the magistrate’s second-best hound. It is very well bound. It will be talked about for years. You laugh until you fall off a wall.'; } openBattle(y.c, { ...foeOf(y.g, 'band', 'the exorcist', Math.round(18 + mightOf(y.p) * 0.4)), kind: 'person', greed: 0.2, honour: 0.4, mercy: -0.1 }, 'exorcism', '“Not the kennels,” says $foe, from behind you. “They always try the kennels.”', null, -0.1); return ''; } },
      ...(x.p.silver >= 5 && x.p.guise ? [{ id: 'pay', label: 'Buy him a very good dinner', hint: '5 taels, as a grateful citizen.', run: (y: typeof x) => { coin(y.p, -5); if (y.near) y.near.suspicion = clamp(y.near.suspicion - 35, 0, 100); merit(y.c, 1); return 'You sit across from each other for three hours. The bell is on the table between you, under a napkin, very quietly going mad. “It is a living,” says the exorcist at last, and looks at your shadow, and asks for the bill. “I find most of them are only hungry.”'; } }] : []),
    ],
  },
  {
    id: 'other-fox', on: ['dwell', 'road'], reg: 'classical', title: 'Another one', every: 4,
    weight: (x) => (x.caps.has('beast-shaped') && !x.town ? 2.4 : 0),
    body: (x) => tell(x, 'She is lying across the path with her chin on her paws, grey at the muzzle, and she is not a fox in the same way that you are not a fox. {“You drink like a puddle,” she says, of your way with moonlight.|“Whose are you?” she says. When you do not answer: “Ah. Nobody’s. The good ones usually are.”} She has two tails. She is letting you count.'),
    choices: () => [
      { id: 'learn', label: 'Ask how she does it', run: (y) => { practise(y.c, y.p, 'yaoguai', 5, 1.4); attr(y, 'insight', 0.4); y.p.fed = clamp(y.p.fed - 15, 0, 100); return tell(y, 'Not the mouth: the belly. Not the moon: the place where the moon *was*. {She bites your ear every time you get it wrong. By morning you have a very informative ear.|“Slower,” she says. “It is not going to run out. You are, but it is not.”}'); } },
      { id: 'fight', label: 'It is your hillside', mood: 'sharp', run: (y) => { openBattle(y.c, foeOf(y.g, 'beast', 'the grey vixen', Math.round(mightOf(y.p) * 1.15 + 4)), 'hunt', '“Oh, good,” says $foe, getting up. “I was so afraid that you would be *polite*.”'); return ''; } },
      { id: 'share', label: 'Offer her half a rabbit', mood: 'warm', run: (y) => { y.p.fed = clamp(y.p.fed - 12, 0, 100); merit(y.c, 2); mood(y, 9); const s = Object.values(y.c.s.truth.sites).find((z) => (z.kind === 'spring' || z.kind === 'cave' || z.kind === 'den' || z.kind === 'grove') && !y.c.s.mind.places[z.id]); if (s) learnPlace(y.c, s.id, 'rumoured', 'an old vixen'); return tell(y, `She eats it bones and all. {“I had a daughter who hunted like that. Badly,” she says, with great tenderness.|You sleep back to back. In the night you hear her counting something under her breath, and it goes up to three hundred.}${s ? ` In the morning she tells you about [[${s.id}|${s.name}]], “where one can hear oneself think.”` : ''}`); } },
    ],
  },
  {
    id: 'mirror', on: ['dwell'], reg: 'noir', title: 'A bronze mirror', every: 2,
    weight: (x) => (x.p.guise && x.town ? 6 : 0),
    cast: (x) => { const npc = one(x, (_n, a) => a > 14); return npc ? { npc } : null; },
    body: (x) => tell(x, '$who has bought a mirror, an old one, off a cart, and wants everyone to see. {It is being handed round the table. It is two people away from you.|“Look, it even shows the back of the room,” $they says, turning it. It is going to show the back of the room.} In old bronze you do not look like $them. You do not look like anybody.'),
    choices: () => [
      { id: 'spill', label: 'Spill the soup', hint: 'Grace.', run: (y) => { if (test(y, y.p.attrs.grace * 1.5, 13)) { mood(y, 3); return 'It is a masterpiece. It goes on the mirror, the tablecloth, and an alderman. You apologise so well that he ends up apologising to *you*.'; } if (y.town) y.town.suspicion = clamp(y.town.suspicion + 16, 0, 100); return tell(y, 'You spill the soup. But $given has already looked, for less than a breath, over the rim. $They says nothing at all. $They goes on saying nothing, all evening, in your direction.'); } },
      { id: 'look', label: 'Look into it, and smile', mood: 'grave', hint: 'Presence. Dare them.', run: (y) => { const n = y.npc; if (!n) return ''; if (test(y, y.p.attrs.presence * 1.4, 14 + n.attrs.will * 0.4)) { sway(y.c, n.id, y.id, 14); attr(y, 'presence', 0.4); noteOn(y.c, n, 'Saw you in the mirror and said nothing.'); return tell(y, 'You hold $their eyes in the bronze, both of you, for as long as it takes to pour a cup. Then $they turns the mirror face down. “Cheap thing,” says $given. “It *distorts*.” {$Their hands are shaking. $They is smiling, too.|You will have to be very kind to $them, or very careful.}'); } if (y.town) y.town.suspicion = clamp(y.town.suspicion + 30, 0, 100); y.p.guise = null; return tell(y, 'It is a good smile. It has too many teeth in it. {Someone drops a cup.|A chair goes over.} You leave by the window, on four feet, which answers most of the questions.'); } },
      { id: 'air', label: 'Feel unwell, and go outside', run: (y) => { if (y.town) y.town.suspicion = clamp(y.town.suspicion + 5, 0, 100); return tell(y, 'You stand in the lane and breathe. {A dog looks at you. You look at the dog. An understanding is reached.|Through the wall you can hear them laughing at their own faces.}'); } },
    ],
  },
  {
    id: 'skull-moon', on: ['dwell'], reg: 'mythic', title: 'The old way of doing it', every: 6,
    weight: (x) => (x.caps.has('moonfed') && x.caps.has('qisense') ? 2.2 : 0),
    body: () => 'There is a way older than breathing. You take a dead person’s skull, and set it on your head, and bow to the Northern Dipper. If the skull does not fall off, you may put on the rest of the person. Your bones know this. Nobody told your bones. There is a grave on the hill that the rain has opened.',
    choices: () => [
      { id: 'bow', label: 'Take the skull, and bow', mood: 'grave', run: (y) => { merit(y.c, -5); if (test(y, y.p.attrs.spirit + y.p.attrs.grace * 0.5, 15)) { practise(y.c, y.p, 'yaoguai', 14, 1.5); if (!y.p.flags['skull']) { y.p.flags['skull'] = y.c.s.t; milestone(y.c, 'Bowed to the Dipper with a skull on'); } return tell(y, 'Seven bows. It rocks, and it stays. {For a moment there is a name in your head that belonged to someone who sold umbrellas.|Something behind the stars leans down to see who is doing that, in this day and age.} You put it back afterwards, facing the way that it had been facing.'); } injure(y.c, y.p, 'heart', 0.35); y.p.demon = clamp(y.p.demon + 10, 0, 100); return 'On the fifth bow it rolls off, all the way down the hill, making a small remark at every stone. You dream of an umbrella seller for a month. She is not angry. She only wants to know whether you are *finished*.'; } },
      { id: 'bury', label: 'Cover the grave again', mood: 'warm', run: (y) => { merit(y.c, 6); y.p.demon = clamp(y.p.demon - 4, 0, 100); practise(y.c, y.p, 'yaoguai', 3, 1); return 'You are not made for digging in *this* direction, and it takes until dawn. When it is done you sit on it for a while. It seems to you that the moonlight comes a little more willingly.'; } },
    ],
  },
  {
    id: 'borrowed-name', on: ['dwell'], reg: 'classical', title: 'Someone recognises the face', every: 8,
    weight: (x) => (x.p.guise && x.town ? 2.5 : 0),
    cast: (x) => { const npc = one(x, (n, a) => a > 45 && feels(x, n) > -10); return npc ? { npc } : null; },
    body: (x) => tell(x, '$who takes hold of your sleeve in the market. “{You are the image of my sister,” $they says. “She went down to the river. It will be thirty years.|You have come back,” $they says, quite calmly, in the voice of someone who has practised it.}” You put this face together from what was lying about in people’s dreams. You had not thought to ask whose it was.'),
    choices: () => [
      { id: 'be', label: 'Be her, for an afternoon', mood: 'warm', run: (y) => { const n = y.npc; if (!n) return ''; sway(y.c, n.id, y.id, 34); bind(y.c, n.id, y.id, 'love', 30, 'for an afternoon with someone else’s face'); merit(y.c, 3); mood(y, 5); return tell(y, 'You eat what she liked. You are told what became of everybody. When you get up to go, $they fixes your collar, and says, “I know, you know. I am not *stupid*.” And then: “Come again, though.”'); } },
      { id: 'truth', label: 'Say that you are sorry, but you are not', run: (y) => { if (y.npc) sway(y.c, y.npc.id, y.id, 4); attr(y, 'will', 0.3); return tell(y, '“No,” $they says. “No, of course.” $They does not let go of the sleeve at once. {You change the nose a little, that night. It feels like closing someone’s eyes.|That night you look at the face for a long time in a bucket.}'); } },
    ],
  },
  {
    id: 'hunter-laugh', on: ['road'], reg: 'noir', title: 'A track you have followed before', every: 2,
    weight: (x) => (x.p.flags['debt-known'] && !x.p.flags['debt-closed'] && x.caps.has('scent') && npc(x.c, `n${x.p.flags['culprit']}`)?.died === null && x.near?.id === npc(x.c, `n${x.p.flags['culprit']}`)?.home ? 14 : 0),
    cast: (x) => { const w = npc(x.c, `n${x.p.flags['culprit']}`); return w ? { npc: w } : null; },
    body: (x) => tell(x, 'There. $who, alone, with the light going. {Older than you had kept $them.|$They is sitting on a stump, eating an onion like an apple.} The wind is from $them to you. You could count $their teeth. You have thought about this in some detail, over the years, and in none of the versions was there an onion.'),
    choices: () => [
      { id: 'now', label: 'Now', mood: 'sharp', run: (y) => { if (y.npc) openBattle(y.c, foeFromNpc(y.npc), 'blood', 'You let $foe see you first. You had promised yourself that.', { kind: 'vengeance', npc: y.npc.id }, 0.2); return ''; } },
      { id: 'sit', label: 'Sit down where they can see you', mood: 'grave', run: (y) => { const n = y.npc; if (!n) return ''; y.p.flags['debt-closed'] = y.c.s.t; merit(y.c, 14); y.p.demon = clamp(y.p.demon - 12, 0, 100); if (n.nature.mercy > -0.2) { sway(y.c, n.id, y.id, 30); milestone(y.c, `Let ${npcName(n)} know who was left`); return tell(y, 'You sit. $given looks up. It takes $them a while: the ear, the way you hold the left foot. $They puts the onion down. “There were four,” $they says at last. “I counted three, after. I always *wondered*.” Nobody says anything more. When it is quite dark $they gets up, and leaves the rest of the bread, and hangs up $their wires in the shed that night, and does not take them down again.'); } milestone(y.c, `Looked ${npcName(n)} in the face, and went home`); return tell(y, 'You sit. $given looks up, and grins, and reaches for the bow. You had wanted to see whether there was anything in there. {There was not. It is a sort of answer.|So that is all it was. You are in the trees before the string is drawn.}'); } },
      { id: 'later', label: 'Not tonight', run: (y) => { y.p.demon = clamp(y.p.demon + 2, 0, 100); return 'You tell yourself that it is the light.'; } },
    ],
  },
];
