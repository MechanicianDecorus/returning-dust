import { clamp } from '../kernel/dmath.ts';
import { DAY } from '../kernel/time.ts';
import { TRACKS } from '../data/ladders.ts';
import type { Ctx } from '../sim/ctx.ts';
import { npc, roll, say } from '../sim/ctx.ts';
import { bind, settle, sway } from '../sim/karma.ts';
import { activeFactions } from '../sim/faction.ts';
import { spread } from '../sim/rumour.ts';
import type { Choice, Id, Pending, Scene } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { composeArt } from './arts.ts';
import { ambient, coin, me, merit, milestone } from './body.ts';
import { pass } from './time.ts';

type Veil = Extract<Pending, { kind: 'veil' }>;

/** Name every living thing that holds them here. A door this size is not walked through with full hands. */
export function openVeil(c: Ctx, opening: Veil['opening'], patron: Id | null): void {
  const p = me(c), id = lifeId(p.life), ties: Veil['ties'] = [];
  const add = (x: Id | null, bond: string): void => { const n = npc(c, x); if (n && n.died === null && !ties.some((t) => t.id === n.id)) ties.push({ id: n.id, name: npcName(n), bond, done: null }); };
  add(p.spouse, 'married to you'); for (const k of p.kids) add(k, 'your child');
  for (const t of c.s.truth.threads) if (t.settled === null && t.kind === 'oath' && t.to === id) add(t.from, 'sworn to you');
  for (const n of Object.values(c.s.truth.npcs)) if (n.died === null && (n.regard[id] ?? 0) >= 60 && ties.length < 7) add(n.id, 'who loves you');
  if (!ties.length) { const n = Object.values(c.s.truth.npcs).filter((x) => x.died === null && (x.regard[id] ?? 0) > 5).sort((a, b) => (b.regard[id] ?? 0) - (a.regard[id] ?? 0) || (a.id < b.id ? -1 : 1))[0]; if (n) add(n.id, 'who will notice that you are gone'); }
  if (p.faction) ties.push({ id: p.faction.id, name: c.s.truth.factions[p.faction.id]?.name ?? 'your house', bond: 'whose colours you wear', done: null });
  c.s.truth.pending = { kind: 'veil', opening, patron, ties };
  p.rootKnown = true;
  c.s.scene = veilScene(c, c.s.truth.pending, [
    opening === 'sect' ? 'The stele is taller than you and cold. You put your palm on it because the line is moving. It lights. Someone behind you says a very short word. The man from the mountain puts down his tea.' : opening === 'cave' ? 'You have read the jade leaves nine times. On the tenth, your breath goes in and does not come all the way out again. Something stays. It is the size of a grain of rice and it is the most awake thing you have ever felt.' : 'Two fingers on your brow, no heavier than a fly. Then a cold thread, going down through you like a plumb line, and something at the bottom of you that answers it.',
    'You have a [[term:root|spirit root]]. The [[term:veil|veil]] is a step wide. But it is said, and you find that you already knew it, that nobody carries a household over it. *[[term:severing|Severing Mortal Ties]]*: each to be settled, or cut, or dragged behind you.',
  ]);
}
export function veilScene(c: Ctx, v: Veil, body: string[]): Scene {
  const p = me(c), next = v.ties.find((t) => !t.done), choices: Choice[] = [];
  if (next) {
    body.push(`**${next.name}**, ${next.bond}.`);
    const cost = next.id.startsWith('f') ? 5 : 8;
    choices.push({ id: 'provide', label: next.id.startsWith('f') ? 'Resign, and pay what you owe' : 'Provide for them', hint: `${cost} taels. A field, a roof, a reason to be told.`, mood: 'warm', ...(p.silver < cost ? { disabled: `You have ${p.silver} taels. It would take ${cost}.` } : {}) });
    choices.push({ id: 'truth', label: 'Tell them the truth', hint: 'They may curse you, or bless you. You will have to stay in the room for it.' });
    choices.push({ id: 'silence', label: 'Leave without a word', hint: 'Easiest tonight. It will be waiting for you at every wall.', mood: 'grave' });
    choices.push({ id: 'keep', label: 'Refuse to cut this one', hint: 'You will come back when you can, and watch them grow old. It is a weight. You choose it.', mood: 'warm' });
  } else choices.push({ id: 'cross', label: 'Draw the first thread', hint: 'There is no way back through this.', mood: 'grave' });
  choices.push({ id: 'refuse', label: 'Go home', hint: 'A mortal life is not a small thing. The door may not open twice.' });
  return { kind: 'veil', register: 'mythic', title: 'Severing Mortal Ties', body, choices };
}
export function sever(c: Ctx, v: Veil, choice: string): void {
  const p = me(c), id = lifeId(p.life), g = roll(c, 'sever'), next = v.ties.find((t) => !t.done), n = npc(c, next?.id);
  if (choice === 'refuse') {
    c.s.truth.pending = null; c.s.scene = null; merit(c, 3); p.mood = clamp(p.mood + 8, 0, 100); p.flags['refused-veil'] = c.s.t; milestone(c, 'Stood at the veil, and went home');
    say(c, 'classical', 'You take your hand away. The light goes out of it, not sulkily. On the road down, the ordinary world is almost rude with detail: a goat, a gate, someone frying onions. You had been about to give up onions.', 'fate'); return;
  }
  if (next && choice !== 'cross') {
    next.done = choice; let line = '';
    if (choice === 'provide') { coin(p, next.id.startsWith('f') ? -5 : -8); if (n) { n.wealth += 8; sway(c, n.id, id, -6); settle(c, id, n.id); bind(c, n.id, id, 'love', 30, 'for a field, and an explanation of sorts'); } p.demon += 2; line = 'The deed is stamped. The roof is new. You go through the house once, touching things, as if checking them.'; }
    if (choice === 'truth') {
      const blessed = !n || n.nature.mercy + n.nature.reverence * 0.5 + (n.regard[id] ?? 0) / 90 + g.bell() * 0.4 > 0.45;
      p.demon += blessed ? 3 : 9; if (n) { sway(c, n.id, id, blessed ? 6 : -45); if (!blessed) bind(c, n.id, id, 'grudge', 30, 'for leaving, and for saying so'); }
      line = blessed ? '“Then go,” they say. “Go on. Somebody from here ought to see it.” They are holding your coat out, and it takes you some time to understand that they are helping you into it.' : 'They do not shout. They ask how long. You tell them. They work out how old they will be, and you watch them do it.';
    }
    if (choice === 'silence') { p.demon += 15; merit(c, -4); if (n) { sway(c, n.id, id, -60); bind(c, n.id, id, 'grudge', 48, 'for an empty bed and no letter'); } line = 'You go before light. The dog follows you to the bridge, and sits down there, and does not bark.'; }
    if (choice === 'keep') { p.demon += 8; p.flags[`kept:${next.id}`] = c.s.t; if (n) sway(c, n.id, id, 5); line = 'No. Not this one. You say it aloud. Something that had been listening makes a note.'; }
    if (n && p.spouse === n.id && choice !== 'keep') { p.spouse = null; n.spouse = null; }
    c.s.scene = veilScene(c, v, [line]); return;
  }
  // Across.
  const kept = v.ties.some((t) => t.done === 'keep');
  c.s.truth.pending = null; c.s.scene = null;
  if (p.faction) p.faction = null;
  p.standing.immortal = { realm: 0, prog: 0.01 }; p.severed = !kept;
  p.span = Math.max(p.span, Math.round((TRACKS.immortal.realms[0]?.lifespan ?? 120) * (0.85 + g.next() * 0.25)));
  p.attrs.spirit += 2; c.s.truth.soul.strength += 8;
  p.arts.push({ art: composeArt(roll(c, 'first-spell'), 'spell', 2), mastery: 8 });
  const sect = activeFactions(c).find((f) => f.kind === 'sect');
  if (v.opening !== 'cave' && sect) { p.faction = { id: sect.id, rank: p.root >= 3 ? 1 : 0, merit: 0, joined: c.s.t }; const seat = c.s.truth.settlements[sect.seat]; if (seat) { p.q = seat.q; p.r = seat.r; } }
  milestone(c, 'Crossed the veil and drew the first thread of qi');
  spread(c, { kind: 'ascent', subject: id, place: 's1', tone: 'plain', weight: 2, text: `${link(id, `${p.family} ${p.given}`)} has gone up the mountain. The house is ${kept ? 'lit, some nights' : 'let'}` });
  say(c, 'mythic', 'You breathe in. All your life, breath has come in and gone out, like a guest. This time something of it takes off its shoes. A thread, finer than spider silk, winds down through you, finds the [[term:dantian|dantian]], and lies there shining in the dark like the first coin in a jar.\n\nWhen you open your eyes the colours have edges. Somewhere below, a bell is ringing for supper. It has nothing to do with you. You listen until it stops.', 'fate');
  pass(c, 10 * DAY); if (c.s.truth.pc && ambient(c, p) < 18) say(c, 'ledger', 'The qi is thin here. If you mean to go on, you will need better ground.', 'ledger');
}
