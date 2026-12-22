/** What a place offers a body that has found it. */
import { clamp, odds } from '../kernel/dmath.ts';
import { same } from '../kernel/hex.ts';
import { DAY, MONTH, YEAR } from '../kernel/time.ts';
import type { Cap } from '../data/caps.ts';
import { HERBS } from '../data/herbs.ts';
import { ITEMS } from '../data/items.ts';
import type { Ctx } from '../sim/ctx.ts';
import { bump, living, mutateHex, roll, say } from '../sim/ctx.ts';
import { spread } from '../sim/rumour.ts';
import type { Relic, Site } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { foeOf, openBattle } from '../combat/battle.ts';
import { learnPerson, learnPlace } from '../mind/perceive.ts';
import { weave } from '../prose/grammar.ts';
import { spreadMemory, surface } from '../samsara/memory.ts';
import { SPECIES } from '../data/species.ts';
import { capsOf, coin, give, hpMax, injure, learn, mainTrack, me, mend, merit, milestone, practise, skill } from './body.ts';
import { isDying, pass } from './time.ts';
import { openVeil } from './veil.ts';

export interface SiteDeed { id: string; label: string; hint: string; blocked: string | null }
interface Deed { id: string; kinds: readonly Site['kind'][]; label: string; hint: string; needs?: readonly Cap[]; not?: readonly Cap[]; rest: number; blocked?(c: Ctx, x: Site): string | null; run(c: Ctx, x: Site): void }

const siteHere = (c: Ctx): Site | null => { const p = me(c); return Object.values(c.s.truth.sites).find((x) => same(x, p) && c.s.mind.places[x.id]?.s === 'seen') ?? null; };
const relicHere = (c: Ctx): Relic | undefined => { const p = me(c); return Object.values(c.s.truth.relics).find((r) => r.loc.at === 'hex' && r.loc.q === p.q && r.loc.r === p.r); };
const goods = (c: Ctx, ids: readonly string[], n: number, key: string): string => { const g = roll(c, 'goods', key), p = me(c), got: string[] = []; for (let i = 0; i < n; i++) { const id = g.pick(ids); give(p, id, 1); got.push(ITEMS[id]?.name ?? id); } return [...new Set(got)].join(', '); };
const deep = ['frost-orchid', 'moon-moss', 'black-reed', 'sun-fern', 'azure-dew', 'yellow-fungus'] as const, deeper = ['flame-lotus', 'iron-vine', 'jade-fruit', 'bodhi-leaf'] as const;

const DEEDS: readonly Deed[] = [
  { id: 'bathe', kinds: ['spring'], label: 'Get into the water', hint: 'It mends what sleep will not. Once a season.', not: ['rooted'], rest: 3, run: (c) => {
    const p = me(c); pass(c, 2 * DAY, 1.2); if (isDying(c)) return; mend(p, 0.3); p.hp = clamp(p.hp + hpMax(p) * 0.4, 0, hpMax(p)); p.tox = clamp(p.tox - 18, 0, 100); p.demon = clamp(p.demon - 2, 0, 100);
    say(c, 'mythic', weave(roll(c, 'bathe'), 'It is the exact temperature of not having a body. {You come out with your hands wrinkled, and the ache on the left side gone looking for someone else.|You lie there until the stars have moved a hand’s breadth, and all of you agrees with all of you.}'));
  } },
  { id: 'bury', kinds: ['battlefield'], label: 'Bury some of them', hint: 'Three days, a spade or your paws. There are always more.', not: ['rooted'], rest: 2, run: (c) => {
    const p = me(c), g = roll(c, 'bury'); pass(c, 3 * DAY, 0.2); if (isDying(c)) return; merit(c, 6); p.demon = clamp(p.demon - 3, 0, 100); p.attrs.spirit = clamp(p.attrs.spirit + 0.3, 1, 40); mutateHex(c, p.q, p.r, (d) => { d.corpse = Math.max(0, (d.corpse ?? 0) - 3); });
    say(c, 'classical', weave(g, 'You do eleven. {They come up in pieces and go down in one.|You put the helmets on the same way round.} {Toward evening it seems to you that the wind has dropped.|On the last one there is a wooden comb, and you put it back.}')); spreadMemory(c, ['tag:dead', `${p.q},${p.r}`]);
  } },
  { id: 'dig', kinds: ['battlefield'], label: 'Dig for what they were wearing', hint: 'Bronze buckles. Bad luck.', needs: ['hands'], rest: 2, run: (c) => {
    const p = me(c), g = roll(c, 'dig'); pass(c, DAY, 0.2); if (isDying(c)) return; merit(c, -5); p.demon = clamp(p.demon + 2, 0, 100);
    if (g.chance(0.28)) { openBattle(c, foeOf(g, 'band', 'a dead sergeant and what is left of his ten', g.range(12, 26)), 'blood', 'The hand that you are pulling pulls back. $foe {forms a line|has not been told that it is over}.'); return; }
    const s = g.range(2, 7); coin(p, s); if (g.chance(0.2)) give(p, 'sword', 1); say(c, 'noir', weave(g, `${s} taels, in buckles and teeth. {You do not look at which.|The wind has a good deal to say on the way home.}`));
  } },
  { id: 'tomb', kinds: ['tomb'], label: 'Go in', hint: 'Someone took trouble to stop you. That was a long time ago.', not: ['rooted'], rest: 12, run: (c, x) => {
    const p = me(c), g = roll(c, 'tomb'); pass(c, DAY, 0.2); if (isDying(c)) return;
    if (!g.chance(clamp(odds(p.attrs.grace + p.attrs.insight + skill(p, 'stealth') * 0.15, 19), 0.1, 0.92))) { p.hp = Math.max(3, p.hp - hpMax(p) * 0.45); injure(c, p, g.chance(0.5) ? 'poison' : 'bone', 0.35); say(c, 'noir', weave(g, 'The third step is not a step. {Quicksilver, they said, for rivers. They did not mention the crossbows.|It is remarkable how well they built things then.} You get out by the way that you came in, though it is a different shape now, and so are you.')); return; }
    if (relicHere(c)) { openBattle(c, foeOf(g, 'beast', 'the tomb’s clay horseman', g.range(20, 34)), 'hunt', 'Painted stars on the ceiling. In the middle of the floor, a stone box; and between you and it, $foe, turning its head with a noise like a millstone.', { kind: 'site', id: x.id }); return; }
    const got = goods(c, ['silk', 'gu-powder', 'talisman', 'wine'], 2, 'tomb'); coin(p, g.range(3, 9)); merit(c, -2); say(c, 'noir', `Others have been here before you, and were in a hurry. They missed a side room. ${got}, and a handful of old coin.`);
  } },
  { id: 'incense', kinds: ['shrine'], label: 'Burn incense', hint: '0.1 taels, and whatever you have on your mind.', needs: ['hands'], rest: 1, blocked: (c) => (me(c).silver < 0.1 ? 'You have nothing to buy incense with.' : null), run: (c) => {
    const p = me(c); coin(p, -0.1); pass(c, 1, 1); if (isDying(c)) return; merit(c, 1); p.mood = clamp(p.mood + 6, 0, 100); p.demon = clamp(p.demon - 2, 0, 100);
    say(c, 'classical', weave(roll(c, 'incense'), '{You ask for nothing, and feel that this has been noticed.|You explain the situation. The god, who has a chipped nose, seems to have heard worse.} The smoke goes straight up. {It is probably the weather.|Then it leans toward you, slightly, and straightens.}'));
  } },
  { id: 'lots', kinds: ['shrine'], label: 'Shake the bamboo lots', hint: 'One stick. It is usually wrong in an interesting way.', needs: ['hands'], rest: 6, run: (c) => {
    const g = roll(c, 'lots'); pass(c, 1, 1); if (isDying(c)) return;
    const place = g.shuffle(Object.values(c.s.truth.sites).filter((x) => !c.s.mind.places[x.id]))[0], who = g.shuffle(living(c).filter((n) => n.secret && (n.root > 0 || n.secret.kind === 'killer')))[0];
    if (place && g.chance(0.6)) { learnPlace(c, place.id, 'rumoured', 'a bamboo lot'); say(c, 'mythic', `Stick nineteen. *What you have not lost is under the crooked one.* It takes you a while. Then you think of a ridge you saw once from a road. [[${place.id}|${place.name}]].`); return; }
    if (who) { learnPerson(c, who); say(c, 'mythic', `Stick forty. *Ask the one who does not sleep.* The keeper turns it over, and will not take the coin. “That is ${link(who.id, npcName(who))},” says the keeper. “It comes up for them every time. I have stopped putting it in.”`); return; }
    say(c, 'mythic', 'Stick seven. *Not yet.* You shake again. Stick seven.');
  } },
  { id: 'altar', kinds: ['shrine'], label: 'Sleep behind the altar', hint: 'They leave food for the god. The god has never complained.', needs: ['beast-shaped'], rest: 1, run: (c) => {
    const p = me(c); pass(c, 5 * DAY, 1.2); if (isDying(c)) return; p.fed = clamp(p.fed + 40, 0, 100); p.attrs.presence = clamp(p.attrs.presence + 0.15, 1, 18); practise(c, p, 'yaoguai', 0.3);
    say(c, 'classical', weave(roll(c, 'altar'), 'Rice cakes. {A woman tells you about her son-in-law for an hour. You are on her side.|Somebody asks for rain, and you sneeze, and he runs all the way home. It rains.}'));
  } },
  { id: 'rubble', kinds: ['ruin'], label: 'Go through the rubble', hint: 'Two days of lifting. Roof beams make good hiding places.', not: ['rooted'], rest: 8, run: (c) => {
    const p = me(c), g = roll(c, 'rubble'), r = relicHere(c); pass(c, 2 * DAY, 0.3); if (isDying(c)) return;
    if (r && g.chance(clamp(0.42 + (p.attrs.insight - 8) * 0.05, 0.2, 0.9))) { take(c, r, 'Under a beam, in oilcloth, in a box, in another box. Whoever hid it meant it.'); return; }
    if (g.chance(0.3)) { p.hp = Math.max(4, p.hp - 16); injure(c, p, 'bone', 0.25); say(c, 'noir', 'The wall had been waiting for someone to lean on it.'); return; }
    say(c, 'classical', `${goods(c, ['wine', 'smoke', 'trap', 'silk', 'perilla'], 1, 'rubble')}, a bronze spoon, and the uneasy sense of having missed something. ${r ? 'There is more here.' : ''}`.trim());
  } },
  { id: 'raid', kinds: ['camp'], label: 'Walk in through the front', hint: 'Bandits. The towns below will hear about it, whichever way it goes.', not: ['rooted'], rest: 10, blocked: (_c, x) => (x.spent > 0.4 ? 'The camp is empty. Give it a season.' : null), run: (c, x) => {
    const g = roll(c, 'raid'); openBattle(c, foeOf(g, 'band', g.pick(['the chief, who used to be a schoolteacher', 'the chief and her six cousins', 'a very large man called Little Four']), g.range(18, 34)), 'blood', 'A cooking fire, a flag with a spelling mistake. $foe {puts down a bowl|stands up, and goes on standing up}.', { kind: 'site', id: x.id });
  } },
  { id: 'lair', kinds: ['lair'], label: 'Go in after it', hint: 'Whatever it is, it has been eating well.', not: ['rooted'], rest: 10, blocked: (_c, x) => (x.spent > 0.4 ? 'The lair is empty. Give it a season.' : null), run: (c, x) => {
    const g = roll(c, 'lair'), q = c.w.hex(x.q, x.r).qi; openBattle(c, foeOf(g, 'beast', g.pick(['a tiger with a human ear on a string', 'a serpent with a crest like a cock', 'a bear that has learned to use doors']), Math.round(20 + q * 0.35 + g.range(0, 12))), 'hunt', 'Dark, a smell like coins. $foe {breathes in|opens one eye, and then the other one, which is higher up}.', { kind: 'site', id: x.id });
  } },
  { id: 'wall', kinds: ['cliff'], label: 'Sit and face the rock', hint: 'Ten days. There are marks in it at the height of a sitting person’s eyes.', not: ['rooted'], rest: 9, run: (c) => {
    const p = me(c), g = roll(c, 'wall'); pass(c, 10 * DAY, 0.4); if (isDying(c)) return; p.attrs.will = clamp(p.attrs.will + 0.7, 1, 24); const a = p.arts[0];
    if (a) { const best = [...p.arts].sort((x, y) => y.mastery - x.mastery)[0]!; best.mastery = clamp(best.mastery + 9, 0, 100); } practise(c, p, SPECIES[p.species].track, 1.2, 1.4);
    say(c, 'mythic', weave(g, 'On the {fourth|sixth} day the marks are a person, moving. On the {seventh|eighth} the person makes a mistake, and you see it, and laugh out loud. {There is a thermal, and a hawk standing on it.|The rock is warm where your forehead has been.}')); if (g.chance(0.4)) surface(c);
  } },
  { id: 'grove', kinds: ['grove'], label: 'Lie down under the oldest one', hint: 'A night. Things have been known to be said.', not: ['rooted'], rest: 6, run: (c) => {
    const p = me(c), g = roll(c, 'grove'); pass(c, DAY, 1.3); if (isDying(c)) return; p.mood = clamp(p.mood + 12, 0, 100); p.attrs.insight = clamp(p.attrs.insight + 0.35, 1, 24); p.demon = clamp(p.demon - 4, 0, 100);
    say(c, 'mythic', weave(g, 'You dream of standing still. {Somebody is tying a ribbon on you, and you would very much like to say thank you.|It goes on for a hundred years, and you are not bored, and then it is morning and there is a beetle on your nose.}')); spreadMemory(c, ['tag:tree'], 6);
  } },
  { id: 'terrace', kinds: ['valley', 'cave', 'spring'], label: 'Sit in the thick of the qi', hint: 'A month of practice, half as fast again. Once a year.', needs: ['qisense'], not: ['rooted'], rest: 12, run: (c) => {
    const p = me(c), track = mainTrack(p); pass(c, MONTH, 1); if (isDying(c)) return; practise(c, p, track, 1, 2.6); p.demon = clamp(p.demon - 1, 0, 100);
    say(c, 'ledger', weave(roll(c, 'terrace'), 'A month. {It comes up through the stone, and in through the soles of the feet.|You hardly have to pull.} It would be a very good place to live, if one were left alone in it.'));
  } },
  { id: 'gather', kinds: ['valley'], label: 'Harvest what is ripe', hint: 'Four days. Take some, leave some.', needs: ['hands'], rest: 10, run: (c) => { const p = me(c); pass(c, 4 * DAY, 0.4); if (isDying(c)) return; const qi = c.w.hex(p.q, p.r).qi, got = goods(c, capsOf(p).has('qisense') ? (qi > 40 ? [...deep, ...deeper] : deep) : ['astragalus', 'ginseng', 'poria', 'coptis'], 5, 'valley'); learn(c, p, 'herbs', 3); say(c, 'ledger', `${got}. ${HERBS['hundred-ginseng'] ? 'Something with a small old face watches you from under a fern, and withdraws.' : ''}`); } },
];

export function siteDeeds(c: Ctx): SiteDeed[] {
  const x = siteHere(c), p = me(c); if (!x) return [];
  const caps = capsOf(p);
  return DEEDS.filter((d) => d.kinds.includes(x.kind) && (d.needs ?? []).every((k) => caps.has(k)) && !(d.not ?? []).some((k) => caps.has(k) && !(k === 'rooted' && caps.has('walk')))).map((d) => {
    const last = p.flags[`did:${x.id}:${d.id}`], wait = last === undefined ? 0 : d.rest * MONTH - (c.s.t - last);
    return { id: d.id, label: d.label, hint: d.hint, blocked: d.blocked?.(c, x) ?? (wait > 0 ? `Not again so soon. Give it ${wait > YEAR * 0.9 ? 'a year' : wait > MONTH ? `${Math.ceil(wait / MONTH)} months` : 'a month'}.` : null) };
  });
}
export function doSite(c: Ctx, id: string): void {
  const x = siteHere(c), d = DEEDS.find((k) => k.id === id); if (!x || !d) return;
  me(c).flags[`did:${x.id}:${id}`] = c.s.t; x.lastUsed = c.s.t;
  d.run(c, x);
}
/** Beasts, bandits and clay horsemen leave things behind. */
export function clearedSite(c: Ctx, id: string): void {
  const x = c.s.truth.sites[id], p = me(c), g = roll(c, 'cleared'); if (!x) return;
  x.spent = 1;
  const r = relicHere(c);
  if (x.kind === 'tomb' && r) { take(c, r, 'The box is not locked. Nobody had thought that it would need to be.'); return; }
  if (x.kind === 'camp') {
    const s = g.range(6, 16); coin(p, s); p.fame += 6; merit(c, 4);
    for (const t of Object.values(c.s.truth.settlements)) if (Math.abs(t.q - x.q) + Math.abs(t.r - x.r) < 12) t.order = bump(t.order, 0.09);
    const near = Object.values(c.s.truth.settlements).sort((a, b) => Math.abs(a.q - x.q) + Math.abs(a.r - x.r) - Math.abs(b.q - x.q) - Math.abs(b.r - x.r) || (a.id < b.id ? -1 : 1))[0];
    if (near) spread(c, { kind: 'camp-cleared', subject: lifeId(p.life), place: near.id, tone: 'good', weight: 3, text: `the camp at ${link(x.id, x.name)} is ashes, and one person did it: ${link(lifeId(p.life), `${(p.guise ?? p).family} ${(p.guise ?? p).given}`.trim() || 'a fox, some say')}` });
    milestone(c, `Cleared ${x.name}`); say(c, 'noir', `There is a chest, and a boy guarding it who is about nine. ${s} taels. You give the boy one of them, and point him downhill.`); return;
  }
  const qi = c.w.hex(x.q, x.r).qi, got = goods(c, qi > 34 ? [...deep, ...deeper] : [...deep, 'ginseng'], 2, 'lair'); p.fame += 3; mutateHex(c, x.q, x.r, (d) => { d.corpse = Math.max(0, (d.corpse ?? 0) - 1); });
  milestone(c, `Emptied ${x.name}`); say(c, 'noir', `At the back, where it slept, things have been growing in the warm: ${got}.`);
}
export function take(c: Ctx, r: Relic, how: string): void {
  const p = me(c); r.loc = { at: 'pc' }; r.history.push(`Carried off by ${`${p.family} ${p.given}`.trim() || 'a fox'}.`); milestone(c, `Found ${r.name}`);
  say(c, 'mythic', `${how} [[${r.id}|${r.name}]]. ${r.about}`); spreadMemory(c, [r.id], 4);
}
/** Relics lying in plain sight at a place already found. The tomb and the ruin make you work for theirs. */
export function looseRelic(c: Ctx): Relic | null { const x = siteHere(c), r = relicHere(c); return r && capsOf(me(c)).has('hands') && !(x?.kind === 'tomb' || x?.kind === 'ruin') && (x || r.maker !== null) ? r : null; }

/** A month with somebody else’s handwriting. */
export function readManual(c: Ctx, r: Relic): void {
  const p = me(c), id = lifeId(p.life), first = !p.flags[`read:${r.id}`]; pass(c, MONTH, 0.7); if (isDying(c)) return;
  p.flags[`read:${r.id}`] = c.s.t;
  const bits: string[] = [];
  if (r.art) { const have = p.arts.find((a) => a.art.name === r.art?.name); if (have) { have.mastery = clamp(have.mastery + 8, 0, 100); bits.push(`The *${r.art.name}* opens a little further.`); } else { p.arts.push({ art: r.art, mastery: 10 }); milestone(c, `Learned the ${r.art.name} from a book`); bits.push(`You have the outline of the *${r.art.name}* now, and three theories about page nine.`); } }
  if (r.teaches && first) { const now = skill(p, r.teaches.skill); p.skills[r.teaches.skill] = Math.max(now + 4, Math.round(r.teaches.level * (r.maker === id ? 1 : 0.8))); bits.push(`It teaches ${r.teaches.skill === 'alchemy' ? 'the alphabet of [[term:alchemy|alchemy]]' : r.teaches.skill}, and is not patient.`); if (r.teaches.skill === 'alchemy' && !c.s.mind.lore.recipes.includes('qi-gathering')) { c.s.mind.lore.recipes.push('qi-gathering'); bits.push('Folded into the back there is one recipe, the Qi-Gathering Pill.'); } } else if (r.teaches) learn(c, p, r.teaches.skill, 2.5);
  say(c, 'classical', `A month with [[${r.id}|${r.name}]]. ${bits.join(' ')}`.trim());
  spreadMemory(c, [r.id], 8);
  if (r.teaches?.skill === 'alchemy' && capsOf(p).has('mortal-frame') && !p.standing.immortal && r.maker === null) {
    p.rootKnown = true;
    if (p.root > 0) { if (first || !p.flags['refused-veil']) openVeil(c, 'cave', null); }
    else if (first) say(c, 'classical', 'You do the breathing on the first leaf, exactly as it is drawn. You do it for thirty days. Nothing in you answers. It is a beautiful book.', 'fate');
  }
}
