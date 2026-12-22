/** Letting time go by on purpose: a month, a winter, ten years with your face to a wall. */
import { clamp } from '../kernel/dmath.ts';
import { distance } from '../kernel/hex.ts';
import type { Rng } from '../kernel/rng.ts';
import { MONTH, moment, monthIndex, words } from '../kernel/time.ts';
import type { TrackId } from '../data/ladders.ts';
import { realmOf } from '../data/ladders.ts';
import { MONTH_LINES, TRADE_LINES, seasonal } from '../data/months.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, bump, deltaAt, mutateHex, npc, roll, say } from '../sim/ctx.ts';
import { sway } from '../sim/karma.ts';
import type { Npc, PlayerBody, Register, Settlement } from '../sim/state.ts';
import { lifeId } from '../sim/state.ts';
import { foeOf, openBattle } from '../combat/battle.ts';
import { hearRumours, learnNature, learnPerson, presentPeople } from '../mind/perceive.ts';
import { weave } from '../prose/grammar.ts';
import { spreadMemory } from '../samsara/memory.ts';
import type { Progress } from './body.ts';
import { ambient, capsOf, coin, forceMax, injure, learn, me, mend, merit, mightOf, practise, skill } from './body.ts';
import { clinicMonth } from './medicine.ts';
import { heldOf } from './roots.ts';
import { rollStorylet } from './storylets/index.ts';
import { LIVING, isDying, pass } from './time.ts';

export type FocusId = 'work' | 'train' | 'practise' | 'study' | 'family' | 'cultivate' | 'duty' | 'rest' | 'hunt' | 'moon' | 'sip' | 'eaves' | 'drink' | 'reach' | 'bloom' | 'harden' | 'listen' | 'feed';
export interface Focus { id: FocusId; name: string; about: string; spans: readonly number[]; blocked: string | null }

const MORTAL = [1, 3, 6, 12] as const, ADEPT = [1, 6, 12, 36, 120] as const, FOX = [1, 3, 6, 12] as const, TREE = [3, 12, 36, 120] as const;
const kinHere = (c: Ctx, p: PlayerBody, town: Settlement | null): Npc[] => [p.spouse, ...p.kids].map((k) => npc(c, k)).filter((n): n is Npc => !!n && n.died === null && n.home === town?.id);
/** The nearest roofs, for bodies that live beside a town rather than in it. */
export const nearTown = (c: Ctx, p: PlayerBody, within: number): Settlement | null => Object.values(c.s.truth.settlements).filter((s) => s.kind !== 'sect' && distance(s, p) <= within).sort((a, b) => distance(a, p) - distance(b, p) || (a.id < b.id ? -1 : 1))[0] ?? null;

type Trade = { name: string; pay: number; skill: 'craft' | 'letters' | 'trade' | null };
function bestTrade(p: PlayerBody, town: Settlement): Trade {
  const rich = 0.75 + town.wealth * 0.6, open: Trade[] = [{ name: 'day labour', pay: 0.52 + skill(p, 'craft') * 0.011, skill: 'craft' }];
  if (skill(p, 'letters') >= 15) open.push({ name: 'letters and accounts', pay: 0.5 + skill(p, 'letters') * 0.014, skill: 'letters' });
  if (skill(p, 'trade') >= 12) open.push({ name: 'buying and selling', pay: 0.5 + skill(p, 'trade') * 0.017, skill: 'trade' });
  if ((p.standing.martial?.realm ?? 0) >= 1) open.push({ name: 'guard work', pay: 0.72 + (p.standing.martial?.realm ?? 0) * 0.3, skill: null });
  const best = open.sort((a, b) => b.pay - a.pay)[0] as Trade;
  return { ...best, pay: best.pay * rich };
}

/** What this body, standing here, could give its days to. A focus that cannot be used here says why. */
export function focuses(c: Ctx): Focus[] {
  const p = me(c), caps = capsOf(p), out: Focus[] = [], town = Object.values(c.s.truth.settlements).find((s) => s.q === p.q && s.r === p.r) ?? null, near = nearTown(c, p, 2);
  const add = (id: FocusId, name: string, about: string, spans: readonly number[], blocked: string | null = null): void => { out.push({ id, name, about, spans, blocked }); };
  const thin = (track: TrackId): string | null => { const s = p.standing[track]; if (!s) return null; const r = realmOf(track, s.realm), q = ambient(c, p); return q < r.qi ? 'The qi here is too thin for you. Find better ground.' : s.prog >= 1 ? 'You are at the wall. More of the same will not move it.' : null; };
  const slow = !!p.standing.immortal || !capsOf(p).has('mortal-frame');
  if (caps.has('rooted')) {
    add('drink', 'Drink light and water', `Put on rings. ${p.standing.flora && realmOf('flora', p.standing.flora.realm).name}, slowly.`, TREE, thin('flora'));
    add('reach', 'Send roots down', 'Spin root-thread, to spend in the dark on what you find there.', TREE);
    add('bloom', 'Bloom', 'Be worth climbing a hill for. Presence, visitors, worship.', TREE);
    add('harden', 'Harden', 'Lay down heartwood. Will, health, and something for an axe to think about.', TREE);
    add('listen', 'Listen', 'Footsteps, gossip, burials. Insight, and other people’s news.', TREE);
    const dead = (deltaAt(c, p.q, p.r)?.corpse ?? 0) + heldOf(p.roots, 'corpse') * 2;
    add('feed', 'Feed on what is buried', 'Fast, rich, and not without a taste.', TREE, dead < 1 ? 'Nothing is buried near enough.' : thin('flora'));
  }
  if (caps.has('beast-shaped')) {
    add('hunt', 'Hunt', 'Eat well. Teeth, silence, and the shape of the country.', FOX);
    add('moon', 'Drink the moon', 'Sit where it falls, and swallow. This is how a fox becomes something else.', p.standing.yaoguai && p.standing.yaoguai.realm >= 2 ? [1, 3, 12, 36] : FOX, thin('yaoguai'));
    if (caps.has('qisense')) add('sip', 'Sip sleepers’ breath', 'Three times as fast as the moon. They wake tired, and dream of foxes.', FOX, near ? thin('yaoguai') : 'No one is sleeping near enough.');
    add('eaves', 'Watch them from the eaves', 'Learn how people move, and what they say when they think nobody is there.', FOX, near ? null : 'There are no people near enough to watch.');
  }
  if (caps.has('passes-human') && caps.has('hands')) {
    const t = town && town.kind !== 'sect' && town.kind !== 'hall' ? bestTrade(p, town) : null;
    add('work', 'Work', t ? `The best on offer is ${t.name}, at about ${Math.round(t.pay * 10) / 10} taels a month. Living costs ${LIVING}.` : 'Earn your keep.', MORTAL, t ? null : 'Nobody is hiring here.');
    if (skill(p, 'medicine') >= 3) add('practise', 'See patients', 'Sit by the door with your sleeves rolled. Small fees, many wrists, the slow growth of a name.', MORTAL, town ? null : 'There are no patients here.');
  }
  if (caps.has('hands') && !caps.has('rooted')) {
    add('train', 'Train', p.arts.length ? 'Forms before dawn, forms after dark. Neili, and the arts you know.' : 'You have no art yet, but you have knees and a wall.', slow ? ADEPT : MORTAL, (p.standing.martial?.prog ?? 0) >= 1 ? 'You are at the wall. More of the same will not move it.' : null);
    add('study', 'Study', 'Borrowed books and a lamp. Letters, insight. 0.3 taels a month for oil and paper.', MORTAL, !town ? 'There are no books here.' : p.silver < 0.3 ? 'You cannot pay for oil.' : null);
  }
  if (p.standing.immortal) add('cultivate', 'Cultivate', 'Close the door. Draw in qi, thread by thread, until something calls you.', ADEPT, thin('immortal'));
  if (p.faction) { const f = c.s.truth.factions[p.faction.id]; if (f) add('duty', p.faction.rank === 4 ? 'Run the house' : 'Serve your house', p.faction.rank === 4 ? 'Hear disputes, count rice, be stood up for.' : 'Patrols, errands, drills. Merit, and small pay.', MORTAL, f.seat === town?.id ? null : `You would have to be at ${c.s.truth.settlements[f.seat]?.name}.`); }
  if (kinHere(c, p, town).length) add('family', 'Be at home', 'Mend the roof. Be there at supper.', MORTAL);
  if (!caps.has('rooted')) add('rest', 'Rest', 'Sleep, eat, heal.', [1, 3]);
  return out;
}

interface Tally { months: number; prog: Progress | null; from: number; silver: number; healed: number; thread: number; merit: number; heard: number; last: string }
const REG: Partial<Record<FocusId, Register>> = { cultivate: 'ledger', practise: 'ledger', drink: 'classical', feed: 'mythic', moon: 'mythic', sip: 'noir', hunt: 'noir', duty: 'ledger', work: 'ledger' };

export function dwell(c: Ctx, focus: FocusId, months: number): void {
  const p = me(c), t: Tally = { months: 0, prog: null, from: 0, silver: p.silver, healed: 0, thread: 0, merit: p.faction?.merit ?? 0, heard: 0, last: '' };
  const fame0 = p.fame, track = trackOf(focus); t.from = track ? p.standing[track]?.prog ?? 0 : 0;
  const chance = months <= 1 ? 0.24 : months <= 3 ? 0.13 : months <= 6 ? 0.085 : months <= 12 ? 0.055 : months <= 36 ? 0.026 : 0.012;
  let stop = '';
  for (let i = 0; i < months; i++) {
    before(c, p, focus);
    pass(c, MONTH, focus === 'rest' ? 1.6 : focus === 'family' ? 1 : focus === 'train' || focus === 'work' ? 0.45 : 0.7);
    if (!c.s.truth.pc || isDying(c)) { if (t.months > 1) say(c, REG[focus] ?? 'classical', summary(c, p, focus, t, fame0, true), 'ledger'); return; }
    t.months++;
    const g = roll(c, 'dwell', focus, i), done = month(c, p, focus, g, t);
    if (c.s.scene) break;
    if (done) { stop = done; break; }
    if (p.fed < 12 && months > 1) { stop = p.roots ? 'The ground has nothing left to give. You stop, and hold.' : capsOf(p).has('beast-shaped') ? 'Hunger gets you up.' : 'You stop because there is nothing in the pot.'; break; }
    if (rollStorylet(c, 'dwell', chance)) break;
  }
  if (p.standing.immortal) p.buff.cultivate = clamp(p.buff.cultivate - 0.25 * t.months, 0, 3);
  // The line about the time goes above whatever interrupted it.
  if (t.months >= 1 || stop) say(c, REG[focus] ?? 'classical', `${summary(c, p, focus, t, fame0, false)}${stop ? ` ${stop}` : ''}`, 'ledger');
}
const trackOf = (f: FocusId): TrackId | null => (f === 'train' ? 'martial' : f === 'cultivate' ? 'immortal' : f === 'moon' || f === 'sip' || f === 'hunt' ? 'yaoguai' : f === 'drink' || f === 'feed' || f === 'harden' ? 'flora' : null);

/** Foxes eat before they do anything else. */
function before(c: Ctx, p: PlayerBody, focus: FocusId): void {
  if (!capsOf(p).has('needs-prey') || p.guise) return;
  const winter = moment(c.s.t).season === 'winter', rich = ['forest', 'hills', 'farmland', 'plain', 'bamboo'].includes(c.w.hex(p.q, p.r).terrain) ? 1 : 0.8;
  p.fed = clamp(p.fed + (focus === 'hunt' ? 96 : focus === 'rest' ? 52 : 59) * rich - (winter ? 14 : 0), 0, 100);
}
/** One month of it. Returns a reason to stop, if there is one. */
function month(c: Ctx, p: PlayerBody, focus: FocusId, g: Rng, t: Tally): string {
  const id = lifeId(p.life), town = Object.values(c.s.truth.settlements).find((s) => s.q === p.q && s.r === p.r) ?? null, near = nearTown(c, p, 2), up = (k: keyof PlayerBody['attrs'], by: number, cap = 18): void => { if (p.attrs[k] < cap) p.attrs[k] = Math.round((p.attrs[k] + by) * 1000) / 1000; };
  const walk = (track: TrackId, intensity: number): string => { const r = practise(c, p, track, 1, intensity); t.prog = r; return r.full ? 'You have reached the wall.' : r.blocked ?? ''; };
  switch (focus) {
    case 'work': { if (!town) return ''; const w = bestTrade(p, town); coin(p, Math.round(w.pay * g.float(0.8, 1.2) * 100) / 100); if (w.skill) learn(c, p, w.skill, 1.3); else practise(c, p, 'martial', 0.15); if (w.skill === 'craft') up('vigor', 0.03, 13); t.last = w.name; if (g.chance(0.15)) t.heard += hearRumours(c, town.id, 1); return ''; }
    case 'practise': { if (!town) return ''; const r = clinicMonth(c, monthIndex(c.s.t)); t.healed += r.healed; spreadMemory(c, ['tag:medicine']); if (town.plague && g.chance(0.05)) { injure(c, p, 'poison', 0.25); return 'Whatever they have, you have too.'; } return ''; }
    case 'train': {
      for (const a of p.arts) a.mastery = clamp(a.mastery + (2.6 * (0.6 + p.attrs.insight / 20)) / (1 + a.mastery / 45) / Math.max(1, p.arts.length * 0.6), 0, 100);
      up('vigor', 0.05, 15); up('grace', 0.035, 15); up('will', 0.02, 15); p.fed = clamp(p.fed - 3, 0, 100);
      return walk('martial', capsOf(p).has('mortal-frame') ? 1 : 0.5);
    }
    case 'study': if (p.silver < 0.3) return 'The oil has run out, and the money.'; coin(p, -0.3); learn(c, p, 'letters', 2.2); if (skill(p, 'medicine') >= 5) learn(c, p, 'medicine', 0.7); up('insight', 0.045, 16); return '';
    case 'family': { const kin = kinHere(c, p, town); for (const n of kin) { sway(c, n.id, id, 2.4); if (ageOf(n, c.s.t) < 15) for (const k of ['insight', 'will', 'vigor'] as const) if (g.chance(0.05)) n.attrs[k] = Math.min(18, n.attrs[k] + 1); } p.mood = clamp(p.mood + 5, 0, 100); p.demon = clamp(p.demon - 0.4, 0, 100); if (town) coin(p, Math.round(bestTrade(p, town).pay * 0.6 * 100) / 100); return kin.length ? '' : 'The house is empty.'; }
    case 'cultivate': { up('spirit', 0.012, 24); p.force = forceMax(p); return walk('immortal', 1); }
    case 'duty': return serve(c, p, g, t);
    case 'rest': mend(p, 0.06); p.tox = clamp(p.tox - 1.5, 0, 100); p.mood = clamp(p.mood + 4, 0, 100); return p.hp > 0 && !p.injuries.length && p.mood > 75 && t.months >= 2 ? 'You are bored, which is a kind of health.' : '';
    case 'hunt': { learn(c, p, 'stealth', 1); up('grace', 0.05, 16); up('vigor', 0.03, 13); if (near) { near.suspicion = clamp(near.suspicion + 1.4, 0, 100); } p.tally.preyed++; practise(c, p, 'yaoguai', 0.35); if (g.chance(0.05)) mend(p, 0.1); return ''; }
    case 'moon': { up('spirit', 0.03, 18); p.demon = clamp(p.demon - 0.2, 0, 100); return walk('yaoguai', 1); }
    case 'sip': {
      if (!near) return 'There is nobody left to sip from.';
      near.suspicion = clamp(near.suspicion + 7, 0, 100); near.health = bump(near.health, -0.012); merit(c, -2.5); p.demon = clamp(p.demon + 0.8, 0, 100); p.tally.preyed++;
      const n = g.pick(presentPeople(c, near)); if (n && !n.ill && g.chance(0.25)) n.ill = { id: 'consumption', severity: 0.45, since: c.s.t };
      return walk('yaoguai', 2.9) || (near.suspicion > 85 ? 'There is a bell on every gate now. You had better stop.' : '');
    }
    case 'eaves': { if (!near) return ''; learn(c, p, 'letters', 0.9); up('presence', 0.05, 16); up('insight', 0.03, 16); const n = g.pick(presentPeople(c, near)); if (n) { learnPerson(c, n); learnNature(c, n); } if (g.chance(0.5)) t.heard += hearRumours(c, near.id, 1); near.suspicion = clamp(near.suspicion + 0.8, 0, 100); practise(c, p, 'yaoguai', 0.3); return ''; }
    case 'drink': return walk('flora', 1 + heldOf(p.roots, 'soil') * 0.05);
    case 'reach': { const by = 0.13 + p.attrs.vigor * 0.004 + heldOf(p.roots, 'soil') * 0.006; if (p.roots) p.roots.thread = Math.round((p.roots.thread + by) * 1000) / 1000; t.thread += by; practise(c, p, 'flora', 0.35); return p.roots && p.roots.thread > 14 ? 'You are carrying more thread than you know what to do with.' : ''; }
    case 'bloom': { up('presence', 0.035, 20); const draw = 0.05 + p.attrs.presence * 0.006 + heldOf(p.roots, 'footing') * 0.03; if (g.chance(draw)) { p.tally.sheltered++; t.healed++; if (g.chance(0.4)) p.tally.worship++; } for (const n of near ? presentPeople(c, near).slice(0, 3) : []) sway(c, n.id, id, 0.25); practise(c, p, 'flora', 0.3); p.fed = clamp(p.fed - 1.5, 0, 100); return ''; }
    case 'harden': up('will', 0.03, 24); up('vigor', 0.03, 24); p.hp += 1; practise(c, p, 'flora', 0.4); return '';
    case 'listen': { up('insight', 0.035, 20); const ear = near ?? nearTown(c, p, 3 + heldOf(p.roots, 'mycelium') * 2); if (ear) { if (g.chance(0.3 + heldOf(p.roots, 'mycelium') * 0.12)) t.heard += hearRumours(c, ear.id, 1); if (g.chance(0.12)) { const n = g.pick(presentPeople(c, ear)); if (n) { learnPerson(c, n); learnNature(c, n); } } } practise(c, p, 'flora', 0.3); return ''; }
    case 'feed': {
      const d = deltaAt(c, p.q, p.r)?.corpse ?? 0; if (d + heldOf(p.roots, 'corpse') * 2 < 1) return 'There is nobody left down there.';
      if (d > 0 && g.chance(0.12)) mutateHex(c, p.q, p.r, (x) => { x.corpse = Math.max(0, (x.corpse ?? 0) - 1); });
      p.demon = clamp(p.demon + 0.35, 0, 100); merit(c, -0.4); p.fed = clamp(p.fed + 3, 0, 100); up('spirit', 0.03, 24); if (g.chance(0.06)) spreadMemory(c, [`${p.q},${p.r}`]);
      return walk('flora', 1.9);
    }
  }
}
function serve(c: Ctx, p: PlayerBody, g: Rng, t: Tally): string {
  const f = p.faction && c.s.truth.factions[p.faction.id]; if (!f || !p.faction) return 'You have no house to serve.';
  const rank = p.faction.rank; p.faction.merit = Math.round((p.faction.merit + g.float(3.2, 6) * (0.7 + p.attrs.will / 26)) * 10) / 10; f.strength = clamp(f.strength + 0.05 + rank * 0.03, 0, 100);
  for (const n of Object.values(c.s.truth.npcs)) if (n.died === null && n.faction === f.id && g.chance(0.2)) sway(c, n.id, lifeId(p.life), 1.2);
  if (f.kind === 'sect') { p.stones = Math.round((p.stones + 0.35 + rank * 0.3) * 100) / 100; practise(c, p, 'immortal', 0.45); } else { practise(c, p, 'martial', 0.55); for (const a of p.arts) a.mastery = clamp(a.mastery + 0.8, 0, 100); }
  if (rank === 4) { p.fame += 0.25; f.discipline = clamp(f.discipline + (p.attrs.presence - 9) * 0.002, 0.05, 0.95); }
  if (g.chance(f.policy === 'raid' || f.policy === 'patrol' ? 0.16 : 0.05)) {
    const raid = f.policy === 'raid', tough = Math.round(9 + mightOf(p) * g.float(0.4, 0.95));
    openBattle(c, foeOf(g, 'band', raid ? g.pick(['the night watch of the other house', 'a storehouse guard, better than expected']) : g.pick(['the men who have been stopping salt carts', 'a gang with a stolen banner']), tough), 'blood', raid ? 'Black cloth, no lanterns. Somebody trips over a bucket. $foe {wakes|was awake}.' : '{Third day of the patrol.|Behind the mill, where the miller said.} $foe.', { kind: 'duty' });
    return '';
  }
  void t; return '';
}

const pct = (a: number, b: number): string => { const d = Math.round((b - a) * 100); return d <= 0 ? '' : d < 3 ? 'a hair’s breadth' : `${d} parts in a hundred`; };
function summary(c: Ctx, p: PlayerBody, focus: FocusId, t: Tally, fame0: number, end: boolean): string {
  const g = roll(c, 'dwell-line', focus), n = t.months, long = n % 12 === 0 ? (n === 12 ? 'a year' : `${words(n / 12)} years`) : n === 1 ? 'a month' : `${words(n)} months`, When = long.charAt(0).toUpperCase() + long.slice(1);
  const track = trackOf(focus), now = track ? p.standing[track]?.prog ?? 0 : 0, moved = pct(t.from, now), cash = Math.round((p.silver - t.silver) * 10) / 10, money = Math.abs(cash) < 0.1 ? 'You broke even.' : cash > 0 ? `You are ${cash} taels better off.` : `You are ${-cash} taels worse off.`;
  // Ordinary time is read more than anything else here, so a line rests until it has gone off the page.
  const page = c.s.feed.slice(-60).map((f) => f.text).join('\n'), kind = focus === 'work' ? TRADE_LINES[t.last] ?? TRADE_LINES['day labour']! : MONTH_LINES[focus];
  const pool = [...kind.any, ...(n <= 3 ? seasonal(kind, moment(c.s.t - MONTH).season) : [])], unread = pool.filter((l) => !page.includes(l)), line = g.pick(unread.length ? unread : pool);
  const Count = (x: number): string => words(x).replace(/^./, (l) => l.toUpperCase()), healed = Count(t.healed), further = (body: string): string => (moved ? ` ${body}` : '');
  const LINES: Record<FocusId, string> = {
    work: `${When} of ${t.last || 'work'}. ${line} ${money}`,
    train: `${When} of it. ${line} ${moved ? `Your neili is ${moved} further along.` : 'It does not feel like progress. It never does, from inside.'}`,
    practise: `${When} beside the door. ${line} ${t.healed ? `${healed} left better than they came.` : 'Nobody died of you.'} ${money}`,
    study: `${When} of lamp oil. ${line}`,
    family: `${When} at home. ${line} ${money}`,
    cultivate: `${When} behind a closed door. ${moved ? `Qi, ${moved} deeper.` : 'The qi goes round, and comes back, and has nothing to report.'} ${line}`,
    duty: `${When} in the colours of the house. ${line}${p.faction ? ` Merit: ${Math.round(p.faction.merit - t.merit)}.` : ''}`,
    rest: `${When} of doing very little. ${line}`,
    hunt: `${When} of hunting. ${line}`,
    moon: `${When} of nights. ${line}${further(`The bead in your belly is ${moved} heavier.`)}`,
    sip: `${When} on other people’s windowsills. ${line}${further(`You are ${moved} further along, and they are tired.`)}`,
    eaves: `${When} on the roof tiles. ${line}`,
    drink: `${When}. ${line}${further(`You are ${moved} thicker in the ring.`)}`,
    reach: `${When}, downwards. ${line} You have ${Math.floor((p.roots?.thread ?? 0) * 10) / 10} lengths of thread to spend.`,
    bloom: `${When} of flowers. ${line} ${t.healed ? `${healed} came and stood under you, and went away better.` : 'The bees were pleased. Nobody else came.'}`,
    harden: `${When} of not giving way. ${line}`,
    listen: `${When} of listening. ${line} ${t.heard ? `${Count(t.heard)} ${t.heard === 1 ? 'thing' : 'things'} came to you through the ground.` : ''}`,
    feed: `${When}. ${line}${further(`You are ${moved} further along.`)}`,
  };
  const more = t.heard && focus !== 'listen' ? ' You heard some news.' : '', known = p.fame - fame0 > 4 && !end ? ' People have begun to nod to you.' : '';
  return weave(g, LINES[focus]).trim() + more + known;
}
