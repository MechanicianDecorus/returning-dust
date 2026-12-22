import type { Rng } from '../kernel/rng.ts';
import { clamp, odds } from '../kernel/dmath.ts';
import { DAY } from '../kernel/time.ts';
import type { Art } from '../data/arts.ts';
import { INTENT_INFO } from '../data/arts.ts';
import type { Ctx } from '../sim/ctx.ts';
import { cap, npc, npcMight, npcTitle, pron, roll, say, townAt, mutateHex } from '../sim/ctx.ts';
import { bind, owed, settle, sway } from '../sim/karma.ts';
import { kill } from '../sim/npc.ts';
import { spread } from '../sim/rumour.ts';
import type { AfterBattle, Battle, Choice, Combatant, Id, Npc, PlayerBody, Scene } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { barehanded, composeArt, matchup } from '../play/arts.ts';
import { SPECIES } from '../data/species.ts';
import { bestArt, capsOf, coin, forceMax, forceName, give, has, hpMax, injure, learn, me, merit, mightOf, milestone, skill } from '../play/body.ts';
import { dying } from '../play/time.ts';
import { strengthWord } from '../mind/perceive.ts';
import { pickWeave, weave } from '../prose/grammar.ts';
import { rngOf } from '../kernel/rng.ts';

const PHASES = ['Before the first blow', 'Opening probe', 'Escalation', 'Crisis', 'Aftermath'] as const;

export function foeFromNpc(n: Npc): Combatant {
  const m = npcMight(n);
  return { id: n.id, name: npcName(n), might: m, hp: 30 + n.attrs.vigor * 4 + m * 0.9, max: 30 + n.attrs.vigor * 4 + m * 0.9, art: n.arts[0] ?? barehanded(false), temper: n.nature.wrath, mercy: n.nature.mercy, honour: n.nature.honour, greed: n.nature.greed, kind: 'person' };
}
export function foeOf(g: Rng, kind: 'beast' | 'band', name: string, might: number): Combatant {
  const hp = 34 + might * 1.6;
  return { id: null, name, might, hp, max: hp, art: kind === 'beast' ? composeArt(g, 'claw', 1 + Math.floor(might / 22)) : composeArt(g, null, 1), temper: kind === 'beast' ? 0.3 : g.bell(), mercy: kind === 'beast' ? -0.4 : g.bell() - 0.2, honour: g.bell() * 0.6 - 0.2, greed: kind === 'beast' ? 0 : 0.6, kind };
}
export function relicMight(c: Ctx): number { return Object.values(c.s.truth.relics).filter((r) => r.loc.at === 'pc').reduce((a, r) => Math.max(a, r.might), 0); }

export function openBattle(c: Ctx, foe: Combatant, stakes: Battle['stakes'], why: string, after: AfterBattle | null = null, edge = 0): void {
  const p = me(c), caps = capsOf(p);
  const friend = stakes === 'spar' || caps.has('rooted') ? null : allyNear(c);
  const b: Battle = { phase: 0, foe, why, stakes, edge, posture: 'even', pcMax: hpMax(p), used: [], ally: friend?.id ?? null, knownFoe: caps.has('qisense') || p.attrs.insight > 13, after, terrain: c.w.hex(p.q, p.r).terrain, scars: 0 };
  c.s.truth.pending = { kind: 'battle', b };
  c.s.scene = battleScene(c, b, [weave(roll(c, 'battle-open'), why, { foe: foeLink(b) })]);
}
const foeLink = (b: Battle): string => (b.foe.id ? link(b.foe.id, b.foe.name) : b.foe.name);
function allyNear(c: Ctx): Npc | null {
  const p = me(c), town = townAt(c, p.q, p.r), id = lifeId(p.life);
  if (!town) return null;
  return Object.values(c.s.truth.npcs).filter((n) => n.died === null && n.home === town.id && (n.regard[id] ?? 0) >= 50 && n.martial.realm >= 1).sort((a, b) => npcMight(b) - npcMight(a) || (a.id < b.id ? -1 : 1))[0] ?? null;
}

/** What this person, here, with these things, could do next. */
export function options(c: Ctx, b: Battle): Choice[] {
  const p = me(c), caps = capsOf(p), out: Choice[] = [], fresh = (k: string): boolean => !b.used.includes(k);
  const spar = b.stakes === 'spar', person = b.foe.kind === 'person', hands = caps.has('hands');
  if (b.phase === 0) {
    out.push({ id: 'even', label: spar ? 'Salute and begin' : 'Meet it squarely', hint: 'Nothing hidden, nothing wasted.' });
    if (fresh('scout')) out.push({ id: 'scout', label: 'Watch first', hint: 'Read the footing, the hands, the breath. Learn what they are.' });
    if (!spar && has(p, 'trap') && hands && fresh('trap')) out.push({ id: 'trap', label: 'Lay the snare', hint: 'Uses a snare. The first exchange will begin on your terms.' });
    if (!spar && !caps.has('rooted') && fresh('ambush')) out.push({ id: 'ambush', label: 'Strike from cover', hint: skill(p, 'stealth') > 25 ? 'You are good at not being there yet.' : 'If they hear you, it is worse than nothing.', mood: 'sharp' });
    if (!spar && has(p, 'gu-powder') && hands && person && fresh('coat')) out.push({ id: 'coat', label: 'Powder the blade', hint: 'Uses numbing powder. They will know afterwards.', mood: 'sharp' });
    if (b.stakes === 'felling') out.push({ id: 'harden', label: 'Harden the bark', hint: 'Draw everything inward and let the axe find out.' });
    if (!spar && !caps.has('rooted')) out.push({ id: 'flee', label: 'Leave now', hint: 'Before it is a fight, it is only an awkward moment.' });
    return out;
  }
  const art = bestArt(p);
  out.push({ id: 'press', label: 'Press everything', hint: 'Hit harder, be hit harder.', mood: 'sharp' });
  out.push({ id: 'stall', label: 'Give ground and breathe', hint: 'Take less. Let them spend themselves.' });
  if (fresh('feign') && b.foe.kind !== 'beast') out.push({ id: 'feign', label: 'Feign defeat', hint: 'Stumble. If they believe it, the next exchange is yours.' });
  if (art.id !== 'plain') out.push({ id: 'art', label: `Loose the ${art.name}`, hint: `Costs ${art.cost} ${forceWord(p)}. It ${INTENT_INFO[art.intent].line}.`, ...(p.force < art.cost ? { disabled: `You have ${Math.floor(p.force)} left. It needs ${art.cost}.` } : {}), mood: 'sharp' });
  if (!spar) {
    if (has(p, 'talisman') && hands) out.push({ id: 'talisman', label: 'Burn the thunder talisman', hint: 'One stroke. Loud.', mood: 'sharp' });
    if (has(p, 'gu-powder') && hands && fresh('powder')) out.push({ id: 'powder', label: 'Throw the powder', hint: 'Into the eyes. Nobody will call it a fair fight.' });
    if (!caps.has('rooted') && fresh('blood')) out.push({ id: 'blood', label: 'Burn blood essence', hint: 'Two years of your life for ten breaths of strength.', mood: 'grave' });
    if (b.ally && fresh('ally')) { const a = npc(c, b.ally); if (a) out.push({ id: 'ally', label: `Call for ${npcName(a)}`, hint: 'They will come. You will owe them.' }); }
    if (caps.has('charm') && person && fresh('charm')) out.push({ id: 'charm', label: caps.has('rooted') ? 'Breathe pollen over them' : 'Meet their eyes', hint: 'For a moment they will be somewhere else.' });
    if (person && b.foe.id && owed(c, b.foe.id, lifeId(p.life), 'favour') >= 20 && fresh('oath')) out.push({ id: 'oath', label: 'Remind them what they owe', hint: 'A favour is spent once.' });
    if (person && b.foe.greed > 0.1 && p.silver >= 4 && fresh('bribe')) out.push({ id: 'bribe', label: `Offer ${Math.max(4, Math.round(p.silver * 0.5))} taels`, hint: 'Greed has good hearing.' });
    if (caps.has('walk')) out.push({ id: 'flee', label: has(p, 'smoke') ? 'Break smoke and go' : 'Run', hint: has(p, 'smoke') ? 'Uses smoke pellets.' : 'Your back will be to them for a while.' });
  }
  if (person || spar) out.push({ id: 'yield', label: 'Yield', hint: spar ? 'Lose with manners.' : 'What happens then is up to them.', mood: 'grave' });
  return out;
}
const forceWord = (p: PlayerBody): string => forceName(p).toLowerCase();

export function battleScene(c: Ctx, b: Battle, body: string[]): Scene {
  const p = me(c);
  return {
    kind: 'battle', register: 'noir', title: PHASES[b.phase] as string, body, choices: b.phase === 4 ? endings(c, b) : options(c, b),
    panel: { kind: 'battle', phase: PHASES[b.phase] as string, edge: Math.round(b.edge * 100) / 100, you: { name: 'You', hp: clamp(p.hp / b.pcMax, 0, 1), force: clamp(p.force / forceMax(p), 0, 1) },
      foe: { name: cap(b.foe.name), hp: clamp(b.foe.hp / b.foe.max, 0, 1), word: b.knownFoe ? cap(strengthWord(b.foe.might, mightOf(p, relicMight(c)), true)) : 'You cannot tell how strong', art: b.knownFoe ? b.foe.art.name : '' } },
  };
}

const HIT = ['{Your palm lands under the ribs|You get inside the elbow|You are where the opening is, for once}, and $foe {folds around it|gives up two steps|makes a small surprised sound}.', '$foe {parries the first and the second|sees the hand and not the foot}. The third {goes in|is the one you meant}.', '{Cloth tears.|A sleeve comes away red.} It is not yours.'];
const TAKE = ['$foe {hits you once|finds your shoulder|goes through your guard}, {as one closes a drawer|without hurry}. {Something in your side changes its mind about being bone.|You taste iron.}', 'You block it. The block {goes numb to the elbow|costs more than the blow would have}.', '{You do not see it. You see the sky.|The ground comes up and offers its opinion.}'];
const EVEN = ['Three breaths, eleven blows, nothing settled. {Dust hangs where you both were.|A shutter closes somewhere.}', 'You circle. $foe circles. {A leaf comes down between you and neither of you looks at it.|The one who speaks first has lost something, so nobody does.}'];
const BEAST_HIT = ['You go in under the jaw. $foe {screams like a cart wheel|shakes you off and leaves blood on the grass}.', '{Fur, heat, a rib that gives.} $foe {backs up a length|remembers other business and then forgets it}.'];
const BEAST_TAKE = ['$foe {rakes you from hip to knee|takes you off your feet and stands on the place where you were}.', 'Teeth. {You get an arm in the way, and then you have to get it back.|They close where your throat had been.}'];

function exchange(c: Ctx, b: Battle, g: Rng): string[] {
  const p = me(c), art = bestArt(p), mine = mightOf(p, relicMight(c)), body: string[] = [];
  const postureA = b.posture === 'press' ? 1.22 : b.posture === 'stall' ? 0.82 : 1, postureD = b.posture === 'press' ? 1.18 : b.posture === 'stall' ? 0.6 : 1;
  const ally = b.used.includes('ally') ? npc(c, b.ally) : undefined;
  const ground = b.terrain === 'bamboo' || b.terrain === 'forest' ? (!capsOf(p).has('mortal-frame') ? 0.08 : 0) : 0;
  const a = mine * art.force * matchup(art, b.foe.art) * (1 + b.edge + ground) * postureA + (ally ? npcMight(ally) * 0.45 : 0);
  const d = b.foe.might * b.foe.art.force * (1 - Math.min(0.5, (1 - b.foe.hp / b.foe.max) * 0.35));
  const share = clamp(odds(a, d, 1.15) + g.bell() * 0.16, 0.04, 0.96);
  const heat = 0.34 + b.phase * 0.07;
  const give0 = b.foe.max * heat * share * 1.25, take = b.pcMax * heat * (1 - share) * 1.2 * postureD * (b.stakes === 'spar' ? 0.6 : 1);
  b.foe.hp = Math.max(0, b.foe.hp - give0); p.hp = Math.max(b.stakes === 'spar' ? 1 : 0, Math.round(p.hp - take));
  const slots = { foe: foeLink(b) }, beast = b.foe.kind === 'beast';
  if (share > 0.58) body.push(pickWeave(g, beast ? BEAST_HIT : HIT, slots)); else if (share < 0.42) body.push(pickWeave(g, beast ? BEAST_TAKE : TAKE, slots)); else body.push(pickWeave(g, EVEN, slots));
  if (take > b.pcMax * 0.3) { b.scars++; body.push(weave(g, '{That one will be there tomorrow.|You will be able to tell the weather with that.}')); }
  if (ally) body.push(weave(g, `${link(ally.id, npcName(ally))} {is at your left, saying nothing|has taken the other side without being asked}.`));
  b.edge = clamp(b.edge * 0.4 + (share - 0.5) * 0.3, -0.5, 0.6); b.posture = 'even';
  return body;
}

export function fight(c: Ctx, b: Battle, choice: string): void {
  const p = me(c), g = roll(c, 'battle', b.phase), body: string[] = [], caps = capsOf(p), foe = foeLink(b);
  if (b.phase === 4) { endBattle(c, b, choice); return; }
  const stay = (text: string): void => { c.s.scene = battleScene(c, b, [text]); };
  switch (choice) {
    case 'scout': {
      b.used.push('scout'); b.knownFoe = true; b.edge += 0.08;
      stay(weave(g, `You {wait|let a cart go by|take your time with your sleeve}. $foe {favours the left foot|breathes from high in the chest|has killed before, and slept afterwards}. {It is something.|It is not much, but it is something.}`, { foe })); return;
    }
    case 'trap': give(p, 'trap', -1); b.used.push('trap'); b.edge += 0.24; stay('Cord at ankle height, iron thorns in the dust, a scatter of leaves that took longer to arrange than the rest of it.'); return;
    case 'coat': give(p, 'gu-powder', -1); b.used.push('coat'); b.edge += 0.18; stay('You breathe through your sleeve while you do it. Then you hold the weapon a little away from yourself.'); return;
    case 'ambush': {
      b.used.push('ambush'); learn(c, p, 'stealth', 1.6);
      if (g.chance(clamp(0.3 + skill(p, 'stealth') / 120 + (p.attrs.grace - 8) * 0.03 + (c.s.t % DAY === 3 ? 0.15 : 0), 0.1, 0.92))) { b.edge += 0.34; body.push(weave(g, '{By the time $foe turns round|Before $foe has finished the thought}, the first blow is already history.', { foe })); }
      else { b.edge -= 0.16; body.push(weave(g, 'A twig, a pebble, {your own stomach|a startled quail}. $foe is already facing you, and {smiling|not smiling}.', { foe })); }
      break;
    }
    case 'harden': b.edge += 0.12 + p.attrs.will * 0.012; b.posture = 'stall'; body.push('The sap goes down. The bark goes tight. You make yourself into the oldest thing you can remember being.'); break;
    case 'press': b.posture = 'press'; body.push(weave(g, '{You stop saving anything.|You go forward, and then you go forward.}')); break;
    case 'stall': b.posture = 'stall'; b.edge += 0.07; p.force = clamp(p.force + forceMax(p) * 0.12, 0, forceMax(p)); body.push('You give up a step, then another, and let each of them cost something.'); break;
    case 'feign':
      b.used.push('feign');
      if (g.chance(clamp(0.45 + (p.attrs.presence - 9) * 0.03 + (b.foe.temper > 0.1 ? 0.15 : -0.05), 0.15, 0.85))) { b.edge += 0.32; body.push(weave(g, 'You go down on one knee and let your breath rattle. $foe {comes in to finish it|has the decency to gloat}. You get up faster than you went down.', { foe })); }
      else { b.edge -= 0.18; body.push(weave(g, 'You stumble beautifully. $foe {has seen it done better|kicks you while you are doing it}.', { foe })); }
      break;
    case 'art': {
      const art = bestArt(p), known = p.arts.find((x) => x.art.id === art.id);
      p.force -= art.cost; b.edge += 0.16 + (art.force - 0.8) * 0.3 + (known?.mastery ?? 0) / 500; if (known) known.mastery = clamp(known.mastery + 2.5, 0, 100);
      body.push(weave(g, `{You have been keeping it back.|There is a time for it, and it is now.} The *${art.name}* ${INTENT_INFO[art.intent].line}.`)); break;
    }
    case 'talisman': { give(p, 'talisman', -1); const hurt = 26 + b.foe.max * 0.22; b.foe.hp = Math.max(0, b.foe.hp - hurt); body.push(weave(g, 'The paper goes black, then white. The sound comes after. $foe {is on the other side of the clearing|is smoking at the cuffs}.', { foe })); break; }
    case 'powder': give(p, 'gu-powder', -1); b.used.push('powder'); if (g.chance(0.72)) { b.edge += 0.3; body.push(weave(g, '$foe says a word you have not heard since the docks, and {claws at both eyes|swings at where you were}.', { foe })); } else { b.edge -= 0.06; body.push('The wind has been waiting all day to do that. You both cough.'); } if (b.foe.id) sway(c, b.foe.id, lifeId(p.life), -12); break;
    case 'blood': b.used.push('blood'); p.span -= 2; p.force = forceMax(p); b.edge += 0.36; milestone(c, 'Burned blood essence in a fight'); body.push('You bite through your tongue and swallow. For ten breaths everything is slow except you. Somewhere at the far end of your life, two winters go out.'); break;
    case 'ally': { b.used.push('ally'); const a = npc(c, b.ally); if (a) { bind(c, lifeId(p.life), a.id, 'favour', 25, 'for coming when called'); body.push(weave(g, `You shout a name. ${link(a.id, npcName(a))} {comes over the wall with a kitchen cleaver|was already on the way}.`)); } break; }
    case 'charm': b.used.push('charm'); if (g.chance(clamp(odds(p.attrs.spirit + p.attrs.presence, 9 + b.foe.might * 0.4) + 0.1, 0.1, 0.9))) { b.edge += 0.35; body.push(weave(g, capsOf(p).has('rooted') ? 'Gold dust hangs in the air. $foe {smiles at someone who is not there|puts the axe down to pick up a child who died last year}.' : '$foe looks, and keeps looking. {There is a garden in it.|There is somebody in it whom they have missed.} You move.', { foe })); } else { b.edge -= 0.08; body.push(weave(g, '$foe {bites through a lip and spits|looks at your shoes instead}. Someone taught them that.', { foe })); } break;
    case 'oath': { b.used.push('oath'); const n = npc(c, b.foe.id); if (n) { settle(c, n.id, lifeId(p.life), ['favour']); if (n.nature.honour > -0.35) { finish(c, b, weave(g, 'You say it quietly. $foe stands there with the weapon up, and then with the weapon down. “That was the only one,” $foe says. “We are level.”', { foe })); return; } b.edge -= 0.1; body.push(weave(g, '“That was a long time ago,” says $foe, and comes on.', { foe })); } break; }
    case 'bribe': { b.used.push('bribe'); const offer = Math.max(4, Math.round(p.silver * 0.5)); if (g.chance(clamp(0.2 + b.foe.greed * 0.6 + offer / 60 - b.foe.honour * 0.3, 0.05, 0.92))) { coin(p, -offer); const n = npc(c, b.foe.id); if (n) n.wealth += offer; finish(c, b, weave(g, '$foe weighs the purse, and then weighs you, and finds the purse heavier. The road is empty again.', { foe })); return; } body.push(weave(g, '“I can take that off you afterwards,” says $foe, reasonably.', { foe })); break; }
    case 'flee': {
      const smoke = has(p, 'smoke'); if (smoke) give(p, 'smoke', -1);
      const step = p.arts.find((x) => x.art.medium === 'step');
      const ok = g.chance(clamp(0.38 + (p.attrs.grace - 8) * 0.035 + (smoke ? 0.35 : 0) + (step ? 0.12 + step.mastery / 500 : 0) + b.edge * 0.4 + (b.phase === 0 ? 0.35 : 0), 0.08, 0.97));
      learn(c, p, 'stealth', 0.8);
      if (ok) { finish(c, b, weave(g, smoke ? 'White smoke, a wall, a drainage ditch. {Behind you somebody is coughing your name.|You do not stop until the smoke is a story.}' : 'You run, {which is also a martial art|and do not feel bad about it until later}. Nobody follows, or nobody catches up.', { foe }), 'fled'); return; }
      b.edge -= 0.18; body.push(weave(g, 'You turn, and $foe is {there|faster than that}.', { foe })); break;
    }
    case 'yield': lose(c, b, g, true); return;
    default: body.push(weave(g, b.stakes === 'spar' ? '{You salute. $foe salutes.|Fist to palm, a bow, the exact depth of it noted by everyone.}' : '{Nobody says anything.|There is a moment when it could still be something else.} Then it begins.', { foe }));
  }
  if (caps.has('rooted') && b.phase === 0 && b.stakes === 'felling') b.edge += 0.05;
  b.phase = Math.min(3, b.phase + 1) as Battle['phase'];
  body.push(...exchange(c, b, g));
  if (b.foe.hp <= b.foe.max * 0.12 || (b.stakes === 'spar' && b.foe.hp < b.foe.max * 0.4)) { win(c, b, body, g); return; }
  if (p.hp <= b.pcMax * (b.stakes === 'spar' ? 0.35 : 0.1)) { say(c, 'noir', body.join(' ')); lose(c, b, g, false); return; }
  if (b.phase === 3) {
    // The crisis settles it: whoever has more left takes it.
    body.push(...exchange(c, b, g));
    const mine = p.hp / b.pcMax, theirs = b.foe.hp / b.foe.max;
    if (mine >= theirs) { win(c, b, body, g); return; }
    say(c, 'noir', body.join(' ')); lose(c, b, g, false); return;
  }
  c.s.scene = battleScene(c, b, body);
}

function win(c: Ctx, b: Battle, body: string[], g: Rng): void {
  const p = me(c), foe = foeLink(b);
  b.phase = 4;
  if (b.stakes === 'spar') { body.push(weave(g, '$foe steps back out of reach and lifts one hand, open. “Enough.” {It sounds like respect. It sounds a little like arithmetic.|There is applause, of the careful kind.}', { foe })); say(c, 'noir', body.join(' ')); p.tally.duels++; finish(c, b, '', 'won'); return; }
  if (b.foe.kind !== 'person') { body.push(weave(g, b.foe.kind === 'beast' ? '$foe goes down, tries once, and does not try again.' : 'Two of them are down and the rest have remembered they have mothers.', { foe })); say(c, 'noir', body.join(' ')); p.tally.duels++; finish(c, b, '', 'won'); return; }
  body.push(weave(g, '$foe is on the ground. The {weapon|hand} is out of reach. {There is a good deal of quiet.|It is your turn to decide something.}', { foe }));
  c.s.scene = battleScene(c, b, body);
}
function endings(c: Ctx, b: Battle): Choice[] {
  const p = me(c), blood = b.after?.kind === 'vengeance';
  return [
    { id: 'spare', label: 'Let them live', hint: blood ? 'And with it, let the debt go.' : 'They may remember it kindly. They will certainly remember it.', mood: 'warm' },
    ...(capsOf(p).has('hands') ? [{ id: 'rob', label: 'Take the purse', hint: 'Life is worth more. So is silver, on some days.' } as Choice] : []),
    { id: 'kill', label: 'Finish it', hint: 'They have people. People have knives.', mood: 'grave' },
  ];
}
function endBattle(c: Ctx, b: Battle, choice: string): void {
  const p = me(c), id = lifeId(p.life), n = npc(c, b.foe.id), g = roll(c, 'battle-end'), foe = foeLink(b);
  p.tally.duels++;
  if (!n) { finish(c, b, '', 'won'); return; }
  const place = townAt(c, p.q, p.r)?.id ?? n.home;
  if (choice === 'kill') {
    p.tally.killed++; p.infamy += n.nature.mercy > 0 ? 6 : 2; merit(c, n.nature.mercy < -0.3 && n.fame > 10 ? 1 : -9);
    kill(c, n, `${pcTitle(c)}’s hand`, id); milestone(c, `Killed ${npcName(n)}`);
    mutateHex(c, p.q, p.r, (d) => { d.corpse = (d.corpse ?? 0) + 2; });
    if (b.after?.kind === 'vengeance') { p.flags['debt-closed'] = c.s.t; settle(c, id, n.id); }
    finish(c, b, weave(g, '{You do it quickly.|It takes less time than deciding did.} Afterwards you wipe {the blade|your hand} on the grass, {twice|though it is clean}. {Somebody will be waiting up for $foe tonight.|It had felt, beforehand, as if it would be larger than this.}', { foe }), 'won');
  } else if (choice === 'rob') {
    const take = Math.round((1 + n.wealth * 0.18) * 10) / 10; n.wealth *= 0.7; coin(p, take); p.infamy += 3; merit(c, -3); sway(c, n.id, id, -35); bind(c, n.id, id, 'grudge', 36, 'for a beating and a purse');
    finish(c, b, weave(g, `The purse holds ${take} taels and a child’s drawing of a horse. You leave the drawing.`), 'won');
  } else {
    p.tally.spared++; merit(c, 5); n.wounds = 0.7;
    const vow = n.nature.honour > 0 || n.nature.mercy > 0.2;
    if (vow) { sway(c, n.id, id, 30); settle(c, n.id, id, ['grudge', 'blood']); bind(c, n.id, id, 'favour', 34, 'for a life given back'); } else { sway(c, n.id, id, -8); bind(c, n.id, id, 'grudge', 22, 'for being spared in front of people'); }
    if (b.after?.kind === 'vengeance') { p.flags['debt-closed'] = c.s.t; settle(c, id, n.id); p.demon = Math.max(0, p.demon - 10); merit(c, 14); milestone(c, `Forgave ${npcName(n)}`); }
    spread(c, { kind: 'spared', subject: id, place, tone: 'good', weight: 1, text: `${link(id, pcTitle(c))} had ${link(n.id, npcName(n))} on the ground and walked away` });
    finish(c, b, weave(g, `{You put out a hand. $foe looks at it for some time.|You step back and point with your chin at the road.} ${vow ? '“I will remember this,” $foe says, and means it the good way.' : '“You will be sorry,” $foe says, and may be right.'}`, { foe }), 'won');
  }
}
const pcTitle = (c: Ctx): string => { const p = me(c), x = p.guise ?? p; return `${x.family} ${x.given}`.trim() || 'a stranger'; };

function lose(c: Ctx, b: Battle, g: Rng, yielded: boolean): void {
  const p = me(c), foe = foeLink(b), n = npc(c, b.foe.id), id = lifeId(p.life);
  p.tally.duels++;
  if (b.stakes === 'spar') { if (n) sway(c, n.id, id, 3); p.hp = Math.max(p.hp, 8); finish(c, b, weave(g, '{The sky is a good colour today.|You lie there and take an interest in the ceiling.} $foe {helps you up|bows, exactly low enough}. {You have learned something, and it is where your left elbow should have been.|It was closer than it looked. It was not that close.}', { foe }), 'lost'); return; }
  if (!yielded) { injure(c, p, g.chance(0.4) ? 'meridian' : 'bone', 0.25 + g.next() * 0.35); injure(c, p, 'flesh', 0.3); }
  if (b.stakes === 'felling') {
    const depth = clamp(0.35 + b.foe.hp / b.foe.max * 0.4 - p.attrs.will * 0.01, 0.1, 0.9);
    if (g.chance(depth * 0.45) && (p.standing.flora?.realm ?? 0) < 3) { say(c, 'noir', 'The last stroke goes through. For a moment you are still standing, out of habit.'); dying(c, 'an axe'); return; }
    p.standing.flora!.prog = clamp(p.standing.flora!.prog - 0.15, 0, 1); p.hp = 6;
    finish(c, b, 'They take the big limb and leave the rest, because it is getting dark. You bleed resin for a season.', 'lost'); return;
  }
  const deadly = b.foe.kind === 'beast' ? 0.5 : clamp(0.42 - b.foe.mercy * 0.45 + (b.stakes === 'blood' || b.stakes === 'exorcism' ? 0.2 : -0.1) - (yielded ? 0.28 : 0), 0.02, 0.85);
  if (g.chance(deadly)) { say(c, 'noir', weave(g, b.foe.kind === 'beast' ? '$foe does not know that you had plans.' : '$foe {does not make a speech|says your name, correctly, which is something}. {It is a very small sound.|You think, quite clearly, of a door you left open.}', { foe })); if (n) { n.fame += 4; } dying(c, b.foe.kind === 'beast' ? 'the teeth of a beast' : `the hand of ${b.foe.name}`); return; }
  p.hp = Math.max(4, p.hp);
  if (b.foe.kind === 'band' || b.foe.greed > 0.2 && b.stakes === 'robbery') { const lost = Math.round(p.silver * 0.8 * 10) / 10; coin(p, -lost); finish(c, b, weave(g, lost > 0.3 ? `They take ${lost} taels and your good opinion of the road. {They leave you your shoes, which is how you know they are professionals.|One of them apologises.}` : 'They turn out your sleeves, find lint, and are embarrassed for you.'), 'lost'); return; }
  if (b.stakes === 'exorcism') { const y = p.standing.yaoguai; if (y) y.prog = clamp(y.prog - 0.3, 0, 1); p.guise = null; finish(c, b, 'Ash on your tongue, a bell in your skull. You get out through a gap that a person would not fit through, which tells everyone everything.', 'lost'); return; }
  if (n) { sway(c, n.id, id, 4); if (n.nature.mercy < -0.2) injure(c, p, 'meridian', 0.4); }
  finish(c, b, weave(g, '$foe {looks down at you for a while|squats beside you}. “{Go home|Practise|Next time bring someone},” $foe says, and {goes|steps over you}.', { foe }), 'lost');
}

/** Close the fight and hand its result to whoever asked for it. */
export type Outcome = 'won' | 'lost' | 'fled' | 'talked';
let hook: (c: Ctx, after: AfterBattle | null, stakes: Battle['stakes'], outcome: Outcome, foe: Id | null) => void = () => undefined;
export const onBattleEnd = (f: typeof hook): void => { hook = f; };
function finish(c: Ctx, b: Battle, text: string, outcome: Outcome = 'talked'): void {
  if (text) say(c, 'noir', text);
  c.s.truth.pending = null; c.s.scene = null;
  const p = me(c);
  if (outcome === 'won' && b.stakes !== 'spar') { const s = p.standing[SPECIES[p.species].track]; if (s && s.prog < 1) s.prog = clamp(s.prog + 0.02 + Math.min(0.06, b.foe.might / 900), 0, 1); }
  hook(c, b.after, b.stakes, outcome, b.foe.id);
}
export const titleOf = (n: Npc): string => `${npcName(n)}, ${npcTitle(n)}`;
export const artOf = (seed: string, id: string): Art => composeArt(rngOf(seed, 'art', id), null, 1);
export { pron };
