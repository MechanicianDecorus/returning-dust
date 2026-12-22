import { clamp, odds } from '../kernel/dmath.ts';
import { DAY, moment } from '../kernel/time.ts';
import { rngOf } from '../kernel/rng.ts';
import { ITEMS } from '../data/items.ts';
import type { Intent, Listener, Packet, Reply, Ruling } from '../dialogue/packet.ts';
import { buildPacket, validateReply } from '../dialogue/packet.ts';
import { speak } from '../dialogue/procedural.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, npc, npcMight, roll, say, townAt } from '../sim/ctx.ts';
import { bind, owed, settle, sway } from '../sim/karma.ts';
import { heardAt } from '../sim/rumour.ts';
import type { Choice, GameState, Npc, Pending, Scene } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { faceOf } from '../mind/face.ts';
import { learnNature, learnPerson, learnRumour, noteOn, strengthWord } from '../mind/perceive.ts';
import { foeFromNpc, openBattle, relicMight } from '../combat/battle.ts';
import { composeArt } from './arts.ts';
import { capsOf, coin, give, has, learn, me, merit, mightOf, milestone, pcAge, skill } from './body.ts';
import { makeCase, openCase } from './medicine.ts';
import { pass } from './time.ts';
import { openVeil } from './veil.ts';
import { spreadMemory, soulPower } from '../samsara/memory.ts';
import { plain } from '../prose/grammar.ts';

type Talk = Extract<Pending, { kind: 'talk' }>;
const talkOf = (s: GameState): Talk | null => (s.truth.pending?.kind === 'talk' ? s.truth.pending : null);
const looks = (c: Ctx): string => { const p = me(c), age = pcAge(c, p); return capsOf(p).has('mortal-frame') ? `${age < 20 ? 'a young' : age < 50 ? 'a grown' : 'an old'} ${p.sex === 'f' ? 'woman' : 'man'}${p.faction ? ` in the colours of ${c.s.truth.factions[p.faction.id]?.name}` : ''}` : p.guise ? `a handsome ${p.guise.sex === 'f' ? 'young woman' : 'young man'}` : p.roots ? 'a voice in the leaves' : 'a fox that is speaking'; };

/** The engine decides what a person will do before anyone decides how they say it. Same answer for the packet and the command. */
export function judge(c: Ctx, n: Npc, stance: string): Ruling {
  const p = me(c), id = lifeId(p.life), r = n.regard[id] ?? 0, g = roll(c, 'judge', n.id, stance), a = p.attrs, t = talkOf(c.s);
  const warmth = t?.warmth ?? 0, yes = (because: string): Ruling => ({ stance, ok: true, because }), no = (because: string): Ruling => ({ stance, ok: false, because });
  const charm = (a.presence - 9) * 1.6 + (capsOf(p).has('charm') ? 5 : 0) + warmth * 1.5;
  switch (stance.split(':')[0]) {
    case 'greet': return r < -60 && g.chance(0.6) ? no('wants nothing to do with you') : yes('civil');
    case 'self': return r + charm > g.range(-14, 12) ? yes('is willing to talk about themselves') : no('does not know you well enough');
    case 'news': return r > -30 && heardAt(c, n.home).some((x) => !c.s.mind.rumours.some((k) => k.id === x.id)) ? yes('has heard something') : no('has nothing new');
    case 'teach': return r + charm + (p.faction && p.faction.id === n.faction ? 14 : 0) + owed(c, n.id, id, 'favour') * 0.5 > 24 - n.nature.mercy * 8 ? yes('will teach') : no('will not teach someone they barely trust');
    case 'gift': return r < -70 ? no('will take nothing from you') : yes('accepts it');
    case 'court': return r + charm * 1.4 > 12 + g.range(0, 14) + (n.nature.reverence > 0.4 ? 8 : 0) ? yes('is pleased') : no('is not interested, or not yet');
    case 'marry': return r >= 48 && (p.silver >= 6 || r > 75 || p.fame > 25) ? yes('accepts') : no(r < 48 ? 'does not love you enough' : 'worries how you would live');
    case 'oath': return r + n.nature.honour * 14 >= 52 ? yes('will swear') : no('does not swear lightly');
    case 'probe': return n.secret ? (g.chance(clamp(odds(a.insight + a.presence + warmth + r / 8, 19 + n.nature.guile * 9), 0.05, 0.9)) ? yes('lets it slip') : no('hides something')) : no('has nothing to hide, or hides it well');
    case 'threaten': return g.chance(clamp(odds(mightOf(p, relicMight(c)) + p.infamy, npcMight(n) + n.attrs.will * 1.6), 0.05, 0.92)) ? yes('is frightened') : no('is not frightened');
    case 'duel': return n.nature.wrath + n.nature.honour * 0.4 + (n.martial.realm - 1) * 0.3 > -0.15 && ageOf(n, c.s.t) < 65 ? yes('accepts a bout') : no('declines');
    case 'treat': return n.ill ? yes('admits to being unwell') : no('is not ill');
    case 'patron': return p.root > 0 && (r + owed(c, n.id, id, 'favour') >= 48) ? yes('sees a spirit root and has decided to help') : no(p.root > 0 ? 'thinks it is too soon' : 'finds no spirit root');
    case 'amends': return owed(c, n.id, id, 'blood') > 60 && n.nature.mercy < 0.1 ? no('wants blood, not silver') : g.chance(clamp(0.45 + n.nature.mercy * 0.3 + p.silver / 60 + r / 300, 0.1, 0.9)) ? yes('accepts it') : no('will not be bought');
    case 'reveal': return g.chance(clamp(0.35 + n.nature.reverence * 0.25 + (n.regard[`life:${p.flags[`knew:${n.id}`] ?? 0}`] ?? 0) / 160 + (n.attrs.insight - 8) * 0.03, 0.08, 0.95)) ? yes('believes you') : no('does not believe you');
    case 'accuse': return n.nature.honour > 0 || n.nature.mercy > 0.2 ? yes('does not deny it') : no('denies it, badly');
    case 'absolve': return yes('has been waiting years for someone to say anything at all');
    default: return yes('listens');
  }
}
function allowed(c: Ctx, n: Npc): Intent[] {
  const p = me(c), r = n.regard[lifeId(p.life)] ?? 0, out: Intent[] = ['converse', 'negotiate'];
  if (r < -20) out.push('threaten', 'dismiss');
  if (r < -55 && n.nature.wrath > 0 && npcMight(n) > mightOf(p) * 0.7 && !talkOf(c.s)?.dream) out.push('attack');
  if (r > -15) out.push('share_rumor');
  if (['merchant', 'herb seller', 'smith', 'pawnbroker', 'innkeeper'].includes(n.job)) out.push('offer_trade');
  if (r > 62 && n.nature.honour > 0) out.push('propose_oath');
  if (r > 20 && (n.rank >= 2 || n.job === 'physician' || n.job === 'teacher')) out.push('mentor_guide');
  if (n.nature.guile > 0.35 && r < 10) out.push('deceive');
  if (p.guise || !capsOf(p).has('mortal-frame') || (n.immortal && soulPower(c) > 22 && c.s.truth.soul.latents.length > 0)) out.push('probe_identity');
  return out;
}
/** Everything a speaker may see, for the current line. Reading it changes nothing. */
export function packetFor(c: Ctx, stance: string, text: string): { packet: Packet; allowed: Intent[] } | null {
  const t = talkOf(c.s), n = t && npc(c, t.npc); if (!t || !n) return null;
  const p = me(c), k = c.s.mind.people[n.id], m = moment(c.s.t);
  const listener: Listener = { name: `${(p.guise ?? p).family} ${(p.guise ?? p).given}`.trim(), looks: looks(c), reputation: p.fame > 40 ? 'widely praised' : p.infamy > 20 ? 'widely feared' : p.fame > 12 ? 'spoken well of' : 'unknown', gap: strengthWord(npcMight(n), mightOf(p), true).replace('you', 'the listener'), kin: k?.kin ?? null, dream: t.dream, standing: p.standing.immortal && !p.guise ? 'cultivator' : 'mortal' };
  const ruling = judge(c, n, stance), ok = allowed(c, n);
  return { packet: buildPacket(faceOf(c, n), listener, { place: c.s.mind.here?.title ?? '', when: `${m.season}, ${m.watch}`, turn: t.turns, so_far: t.asked.slice(-4) }, text || SAYS[stance.split(':')[0] as string]?.(stance) || 'You say nothing in particular.', ruling, ok), allowed: ok };
}
const SAYS: Record<string, (s: string) => string> = {
  greet: () => 'A greeting.', self: () => 'Asks about their life.', news: () => 'Asks for news.', teach: () => 'Asks to be taught.', gift: (s) => `Offers a gift: ${ITEMS[s.split(':')[1] ?? '']?.name ?? 'a little silver'}.`, court: () => 'Flirts, carefully.', marry: () => 'Proposes marriage.', oath: () => 'Proposes to swear brotherhood or sisterhood.',
  probe: () => 'Presses, gently, on what is not being said.', threaten: () => 'Threatens them.', duel: () => 'Proposes a friendly bout.', treat: () => 'Offers to examine them.', patron: () => 'Asks to be shown the immortal path.', amends: () => 'Kneels and offers compensation for an old wrong.', reveal: () => 'Tells them something only a dead friend could know.', accuse: () => 'Says, quietly, that they know who did the old killing.', absolve: () => 'Says that they know, and that it ends here.', leave: () => 'Takes their leave.',
};

export function openTalk(c: Ctx, n: Npc): void {
  const p = me(c), dream = !capsOf(p).has('speech');
  c.s.truth.pending = { kind: 'talk', npc: n.id, turns: 0, warmth: 0, dream, asked: [] };
  learnPerson(c, n);
  converse(c, 'greet', '', null);
  spreadMemory(c, [n.id]);
}
export function talkChoices(c: Ctx, n: Npc, t: Talk): Choice[] {
  const p = me(c), id = lifeId(p.life), r = n.regard[id] ?? 0, caps = capsOf(p), out: Choice[] = [], age = ageOf(n, c.s.t), asked = (s: string): boolean => t.asked.includes(s);
  const add = (cid: string, label: string, hint?: string, mood?: Choice['mood']): void => { out.push({ id: cid, label, ...(hint ? { hint } : {}), ...(mood ? { mood } : {}) }); };
  if (!asked('news')) add('news', 'Ask what they have heard');
  if (!asked('self')) add('self', 'Ask about their life');
  if (age < 12) { add('leave', 'Say goodbye'); return out; }
  if (n.ill && skill(p, 'medicine') > 0 && caps.has('hands') && !asked('treat')) add('treat', 'Offer to examine them', 'They do not look well.', 'warm');
  if (caps.has('hands')) for (const g of ['silk', 'wine', 'long-spring'] as const) if (has(p, g) && !asked(`gift:${g}`)) add(`gift:${g}`, `Give ${g === 'silk' ? 'the bolt of silk' : g === 'wine' ? 'the jar of wine' : 'the Long-Spring Pill'}`, g === 'long-spring' ? 'Five more winters, for them.' : undefined, 'warm');
  if (caps.has('hands') && p.silver >= 1 && !asked('gift:silver') && n.wealth < 8) add('gift:silver', 'Press a tael into their hand', undefined, 'warm');
  if (!t.dream && (n.job === 'physician' || n.job === 'teacher' || n.martial.realm >= 1 || (n.immortal && p.standing.immortal)) && !asked('teach')) add('teach', n.job === 'physician' ? 'Ask to learn medicine' : n.job === 'teacher' ? 'Ask to study' : 'Ask to be taught an art', 'A month under their eye.');
  const free = !n.spouse && age >= 17 && pcAge(c, p) >= (caps.has('mortal-frame') ? 16 : 2) && caps.has('marry') && !p.spouse && !p.severed && !n.immortal && !(caps.has('mortal-frame') && Math.abs(age - pcAge(c, p)) > 22) && n.id !== p.kids[0] && c.s.mind.people[n.id]?.kin === null;
  if (free && !asked('court')) add('court', 'Let them see that you like them', undefined, 'warm');
  if (free && r >= 30 && !asked('marry')) add('marry', 'Ask them to marry you', undefined, 'warm');
  if (caps.has('passes-human') && r >= 40 && !asked('oath') && c.s.mind.people[n.id]?.kin === null) add('oath', 'Offer to swear as kin', 'An oath is a thread that does not fray.', 'grave');
  if (n.immortal && !p.standing.immortal && caps.has('mortal-frame') && !asked('patron')) add('patron', 'Ask to be shown the immortal path', 'They will look at you, and see whatever is there.', 'grave');
  if (p.flags[`knew:${n.id}`] !== undefined && !p.flags[`told:${n.id}`] && !asked('reveal')) add('reveal', 'Tell them who you were', 'You knew each other. You were someone else.', 'grave');
  if ((owed(c, n.id, id, 'grudge') > 5 || owed(c, n.id, id, 'blood') > 5) && p.silver >= 3 && !asked('amends')) add('amends', 'Kneel, and offer blood money', `Half of what you have: ${Math.max(3, Math.round(p.silver / 2))} taels.`, 'grave');
  if (p.flags['debt-known'] && !p.flags['debt-closed'] && n.id === `n${p.flags['culprit']}`) { if (!t.dream) add('accuse', 'Say that you know', 'What follows will not be talking.', 'sharp'); add('absolve', 'Say that you know, and that it ends here', 'It will cost you something. It may be the right thing.', 'grave'); }
  if (!asked('probe')) add('probe', 'Press on what they are not saying');
  if (n.martial.realm >= 1 && !t.dream && !asked('duel')) add('duel', 'Suggest a friendly bout');
  if (!asked('threaten') && !t.dream) add('threaten', 'Threaten them', undefined, 'sharp');
  add('leave', 'Take your leave');
  return out;
}
function sceneFor(c: Ctx, n: Npc, t: Talk, body: string[]): Scene {
  return { kind: 'talk', register: 'classical', title: `${npcName(n)}${n.epithet ? `, ${n.epithet}` : ''}`, body, choices: talkChoices(c, n, t), panel: { kind: 'talk', npc: n.id, name: npcName(n), warmth: Math.round(n.regard[lifeId(me(c).life)] ?? 0) } };
}

/** One exchange. `outside` is an LLM reply already checked for shape; the engine alone decides what it does. */
export function converse(c: Ctx, stance: string, text: string, outside: Reply | null): void {
  const t = talkOf(c.s), n = t && npc(c, t.npc); if (!t || !n) return;
  const made = packetFor(c, stance, text); if (!made) return;
  const p = me(c), id = lifeId(p.life), kind = stance.split(':')[0] as string, ruling = made.packet.engine_ruling, g = roll(c, 'talk', n.id, stance);
  const news = kind === 'news' && ruling.ok ? heardAt(c, n.home).find((x) => !c.s.mind.rumours.some((k) => k.id === x.id)) : undefined;
  if (news) learnRumour(c, news.id, n.home);
  const heard = news ? c.s.mind.rumours.find((k) => k.id === news.id)?.text : undefined;
  const secret = kind === 'probe' && ruling.ok && n.secret ? n.secret.text : undefined;
  const reply = (outside && validateReply(outside, made.allowed)) ?? speak(g, made.packet, { ...(heard ? { rumour: heard } : {}), ...(secret ? { secret } : {}) });
  // A model may not have been given the news or the secret, so the facts are always stated by the engine as well.
  const body = [outside ? `“${reply.dialogue.replace(/^[“"]|[”"]$/g, '')}”${reply.subtext_cue ? ` *${reply.subtext_cue}*` : ''}` : reply.dialogue];
  if (outside && heard) body.push(`The news, under the talk: ${heard}.`);
  if (outside && secret) body.push(`What it comes to: ${secret}.`);
  if (text) say(c, 'classical', `You: “${plain(text).slice(0, 280)}”`, 'speech');
  t.turns++; t.asked.push(stance);

  const end = (): void => { say(c, 'classical', body.join(' '), 'speech'); c.s.truth.pending = null; c.s.scene = null; };
  if (kind === 'leave') { end(); return; }
  if (ruling.ok) t.warmth++;
  if (kind !== 'greet') { const word = t.turns > 1 && g.chance(0.55) ? learnNature(c, n) : null; if (word) body.push(`You begin to think that ${n.given} is ${word}.`); }
  switch (kind) {
    case 'self': sway(c, n.id, id, ruling.ok ? 2.5 : 0); if (ruling.ok) noteOn(c, n, `Wants: ${made.packet.npc.wants.toLowerCase()}.`); break;
    case 'talk': sway(c, n.id, id, clamp((p.attrs.presence - 8) * 0.3 + g.bell() * 2, -2, 3)); break;
    case 'gift': {
      const item = stance.split(':')[1] as string;
      if (!ruling.ok) break;
      if (item === 'silver') { coin(p, -1); n.wealth += 1; sway(c, n.id, id, n.nature.greed > 0.3 ? 9 : 5); merit(c, 1); }
      else if (item === 'long-spring') { give(p, item, -1); n.span += 5; sway(c, n.id, id, 40); bind(c, n.id, id, 'favour', 45, 'for five winters'); merit(c, 4); body.push('Five winters. You both know what you are really saying.'); }
      else { give(p, item, -1); const fit = item === 'wine' ? (n.speech === 'jianghu' || n.speech === 'rustic' ? 9 : 4) : n.speech === 'sect' ? 1 : 10; sway(c, n.id, id, fit); }
      break;
    }
    case 'teach': if (ruling.ok) { end(); lesson(c, n); return; } sway(c, n.id, id, -1); break;
    case 'court': sway(c, n.id, id, ruling.ok ? 7 + g.range(0, 5) : -4); if (ruling.ok) p.mood = clamp(p.mood + 4, 0, 100); if (p.guise) { const s = townAt(c, p.q, p.r); if (s) s.suspicion = clamp(s.suspicion + 1.5, 0, 100); } break;
    case 'marry': if (ruling.ok) { end(); wed(c, n); return; } sway(c, n.id, id, -3); break;
    case 'oath': if (ruling.ok) { bind(c, n.id, id, 'oath', 80, 'sworn over two cups'); bind(c, id, n.id, 'oath', 80, 'sworn over two cups'); sway(c, n.id, id, 20); milestone(c, `Swore kinship with ${npcName(n)}`); } break;
    case 'probe': if (ruling.ok && n.secret) { noteOn(c, n, `Secret: ${n.secret.text}.`); sway(c, n.id, id, -5); if (n.secret.kind === 'killer') { p.flags['debt-known'] = c.s.t; bind(c, id, n.id, 'blood', 80, 'for the convoy, and what was yours in it'); milestone(c, `Learned that ${npcName(n)} was the one`); body.push('You keep your face exactly as it was. It is the hardest thing that you have ever held.'); } if (n.secret.kind === 'root') { merit(c, 1); } } else sway(c, n.id, id, -4); break;
    case 'threaten': sway(c, n.id, id, -26); p.infamy += 1.5; merit(c, -1); if (ruling.ok) { const take = Math.min(4, Math.round(n.wealth * 0.12 * 10) / 10); if (take > 0.2) { coin(p, take); n.wealth -= take; body.push(`${take} taels, still warm.`); } } if (n.nature.wrath > 0.1) bind(c, n.id, id, 'grudge', 26, 'for threats'); break;
    case 'duel': if (ruling.ok) { end(); openBattle(c, foeFromNpc(n), 'spar', 'A courtyard, swept for the purpose. $foe {bows|rolls up a sleeve|says “please”}.'); return; } break;
    case 'accuse': end(); openBattle(c, foeFromNpc(n), 'blood', ruling.ok ? '“I wondered which of you it would be,” says $foe, and moves the table out of the way, quite carefully.' : '“I do not know what you are talking about,” says $foe, and the knife is already out.', { kind: 'vengeance', npc: n.id }); return;
    case 'absolve': p.flags['debt-closed'] = c.s.t; settle(c, id, n.id); sway(c, n.id, id, 40); bind(c, n.id, id, 'favour', 60, 'for a debt let go'); p.demon = clamp(p.demon - 12, 0, 100); merit(c, 16); milestone(c, `Forgave ${npcName(n)}`); body.push(`${n.given} does not say thank you. ${n.given} sits down on the step, like something with its strings cut, and after a time asks what they were called, and writes it down.`); break;
    case 'treat': if (ruling.ok) { end(); openCase(c, makeCase(c, roll(c, 'case'), n.id)); return; } break;
    case 'patron': p.rootKnown = true; if (ruling.ok) { settle(c, n.id, id, ['favour']); end(); openVeil(c, 'patron', n.id); return; } if (p.root === 0) body.push('So that is settled, one way or the other. There is no [[term:root|spirit root]] in you.'); else body.push('But there was a moment, before the face closed, when you saw that something had been seen.'); break;
    case 'amends': { const pay = Math.max(3, Math.round(p.silver / 2)); if (ruling.ok) { coin(p, -pay); n.wealth += pay; settle(c, n.id, id, ['grudge', 'blood']); sway(c, n.id, id, 30); p.demon = clamp(p.demon - 6, 0, 100); merit(c, 5); milestone(c, `Made amends to ${npcName(n)}`); } break; }
    case 'reveal': {
      p.flags[`told:${n.id}`] = c.s.t;
      if (ruling.ok) {
        const old = `life:${p.flags[`knew:${n.id}`]}`, was = n.regard[old] ?? 0;
        sway(c, n.id, id, 20 + was * 0.7);
        for (const th of c.s.truth.threads) if (th.settled === null) { if (th.from === n.id && th.to === old) th.to = id; else if (th.from === old && th.to === n.id) th.from = id; }
        noteOn(c, n, 'Knows who you were.'); milestone(c, `Was recognised by ${npcName(n)}, across a death`); c.s.truth.soul.strength += 3; p.mood = clamp(p.mood + 20, 0, 100);
      } else sway(c, n.id, id, -10);
      break;
    }
    default: break;
  }
  if (applyIntent(c, n, t, reply.proposed_intent, body)) { end(); if (reply.proposed_intent === 'attack') openBattle(c, foeFromNpc(n), 'blood', '$foe {kicks the table over|has stopped talking}.'); return; }
  c.s.scene = sceneFor(c, n, t, body);
}
/** The engine carries out what was proposed, in its own measure. Returns true if the talk is over. */
function applyIntent(c: Ctx, n: Npc, t: Talk, intent: Intent, body: string[]): boolean {
  const p = me(c), id = lifeId(p.life), town = townAt(c, p.q, p.r);
  switch (intent) {
    case 'attack': return true;
    case 'dismiss': if (t.turns < 2) return false; body.push('The conversation is over. It takes you a moment to notice.'); return true;
    case 'threaten': sway(c, n.id, id, -3); return false;
    case 'share_rumor': { if (t.asked.filter((x) => x === 'tip').length) return false; const r = heardAt(c, n.home).find((x) => !c.s.mind.rumours.some((k) => k.id === x.id)); if (r) { t.asked.push('tip'); learnRumour(c, r.id, n.home); const k = c.s.mind.rumours.find((x) => x.id === r.id); if (k) body.push(`In passing, you learn something: ${k.text}.`); } return false; }
    case 'offer_trade': if (town && !p.flags[`deal:${town.id}`]) { p.flags[`deal:${town.id}`] = c.s.t; body.push(`“For you, a tenth off, this month. Do not tell the others.”`); } return false;
    case 'mentor_guide': if (!t.asked.includes('hint')) { t.asked.push('hint'); if (n.job === 'physician') learn(c, p, 'medicine', 1.2); else { p.attrs.insight = clamp(p.attrs.insight + 0.1, 1, 40); } body.push('There was a lesson in that somewhere. You turn it over on the way home.'); } return false;
    case 'probe_identity': if (town && p.guise) { town.suspicion = clamp(town.suspicion + 4, 0, 100); body.push(`${n.given} looks at your shadow a moment longer than one looks at a shadow.`); } else if (n.immortal) { body.push('“You have an old smell for someone so young,” says the cultivator, half to the air. “Like a house that has had other tenants.”'); p.flags['echo-noticed'] = c.s.t; } return false;
    case 'deceive': if (!t.asked.includes('lie')) { t.asked.push('lie'); const tell = rngOf(c.s.seed, 'lie', n.id, c.s.t).chance(clamp(odds(p.attrs.insight, 9 + n.nature.guile * 6), 0.1, 0.9)); body.push(tell ? 'One part of that was not true. You are fairly sure which.' : 'It all hangs together. Perhaps a little too well.'); if (tell) noteOn(c, n, 'Lied to you, and you noticed.'); } return false;
    case 'propose_oath': if (!t.asked.includes('oath') && c.s.mind.people[n.id]?.kin === null) body.push(`“I have been thinking,” says ${n.given}, “that we should do this properly. Two cups and a tree.” It is yours to say.`); return false;
    default: return false;
  }
}
function lesson(c: Ctx, n: Npc): void {
  const p = me(c), id = lifeId(p.life), g = roll(c, 'lesson', n.id);
  pass(c, 28 * DAY, 0.5); if (!c.s.truth.pc) return;
  bind(c, id, n.id, 'teaching', 24, 'for a month of patience'); sway(c, n.id, id, 6);
  if (n.job === 'physician') { learn(c, p, 'medicine', 8); learn(c, p, 'herbs', 4); const more = ['dampheat', 'coldbi', 'spleen', 'grief', 'flux', 'consumption', 'venom', 'redspot', 'deviation', 'gravechill'].find((k) => !c.s.mind.lore.conditions.includes(k)); if (more) c.s.mind.lore.conditions.push(more); say(c, 'ledger', `A month of other people’s wrists. ${n.given} says very little, and moves your fingers when they are in the wrong place.${more ? ' You come away with the name of a sickness that you did not have before.' : ''}`); return; }
  if (n.job === 'teacher') { learn(c, p, 'letters', 9); p.attrs.insight = clamp(p.attrs.insight + 0.3, 1, 40); say(c, 'classical', 'A month of ink. You learn forty characters for kinds of rain.'); return; }
  const art = n.arts[0];
  const have = art && p.arts.find((a) => a.art.name === art.name);
  if (have) { have.mastery = clamp(have.mastery + 14, 0, 100); say(c, 'classical', `The *${have.art.name}* again, slower. It turns out that you had been doing the second half of it backwards.`); }
  else if (art) { p.arts.push({ art, mastery: 10 }); milestone(c, `Learned the ${art.name} from ${npcName(n)}`); say(c, 'classical', `A month of being knocked down in instructive ways. You have the bones of the *${art.name}* now. The flesh is up to you.`); }
  else { const a = composeArt(g, null, 1); p.arts.push({ art: a, mastery: 8 }); say(c, 'classical', `What ${n.given} knows has no name, so you give it one: the *${a.name}*.`); }
}
export function wed(c: Ctx, n: Npc): void {
  const p = me(c), id = lifeId(p.life), town = townAt(c, p.q, p.r);
  p.spouse = n.id; n.spouse = id; coin(p, -Math.min(p.silver, 4)); sway(c, n.id, id, 25); bind(c, n.id, id, 'love', 70, 'for a wedding in the rain'); bind(c, id, n.id, 'love', 70, 'for a wedding in the rain');
  p.mood = clamp(p.mood + 25, 0, 100); if (town && !p.home) p.home = `${p.q},${p.r}`;
  milestone(c, `Married ${npcName(n)}`);
  say(c, 'classical', `Red paper on the door, and an uncle who will not stop singing. It rains. Everyone says that rain is lucky; it is what they would have said about sun. ${link(n.id, npcName(n))} has cold hands and a very steady look.${capsOf(p).has('moonfed') ? ' There is a bronze mirror among the gifts. You turn it to the wall, for luck, you say.' : ''}`, 'fate');
  pass(c, 3 * DAY);
}
