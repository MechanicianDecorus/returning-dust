import { rngOf } from '../kernel/rng.ts';
import { clamp, odds } from '../kernel/dmath.ts';
import { MONTH, YEAR, monthIndex } from '../kernel/time.ts';
import type { Personality } from '../data/attributes.ts';
import { AXES } from '../data/attributes.ts';
import { DOCTRINES, RANKS } from '../data/doctrines.ts';
import { TRACKS, realmOf } from '../data/ladders.ts';
import { EPITHETS, familyName, givenName, type Sex } from '../data/names.ts';
import { CONDITIONS } from '../data/conditions.ts';
import { composeArt } from '../play/arts.ts';
import type { SettlementKind } from '../world/region.ts';
import type { Ctx } from './ctx.ts';
import { ageOf, annal, freshId, living, mutateHex, nameOf, npcMight } from './ctx.ts';
import { bind, sway } from './karma.ts';
import { spread } from './rumour.ts';
import type { Faction, Id, Npc, NpcAmbition, Secret, Speech } from './state.ts';
import { link, npcName } from './state.ts';

interface Job { id: string; speech: Speech; martial: number; wealth: number; need?: true }
const J = (id: string, speech: Speech, martial: number, wealth: number, need?: true): Job => ({ id, speech, martial, wealth, ...(need ? { need } : {}) });
/** Who a place keeps by name. `need` posts are always refilled. */
export const JOBS: Record<SettlementKind, readonly Job[]> = {
  city: [J('magistrate', 'official', 0, 60, true), J('physician', 'scholar', 0, 18, true), J('innkeeper', 'market', 0, 16, true), J('merchant', 'market', 0, 70, true), J('herb seller', 'market', 0, 14, true),
    J('scholar', 'scholar', 0, 10), J('singer', 'market', 0, 9), J('smith', 'market', 1, 14), J('constable', 'official', 2, 7), J('monk', 'scholar', 1, 1), J('beggar', 'jianghu', 1, 0), J('fortune teller', 'jianghu', 0, 3), J('pawnbroker', 'market', 0, 40), J('teacher', 'scholar', 0, 6), J('escort', 'jianghu', 2, 9), J('boatman', 'rustic', 1, 4), J('weaver', 'market', 0, 5), J('butcher', 'market', 1, 8)],
  town: [J('headman', 'official', 0, 22, true), J('physician', 'scholar', 0, 10, true), J('innkeeper', 'market', 0, 12, true), J('merchant', 'market', 0, 30), J('smith', 'market', 1, 10), J('teacher', 'scholar', 0, 5), J('escort', 'jianghu', 2, 7), J('hunter', 'rustic', 1, 4), J('widow', 'market', 0, 6), J('butcher', 'market', 1, 6), J('monk', 'scholar', 1, 1)],
  village: [J('headman', 'rustic', 0, 9, true), J('midwife', 'rustic', 0, 3), J('hunter', 'rustic', 1, 3), J('farmer', 'rustic', 0, 3), J('farmer', 'rustic', 0, 3), J('herb gatherer', 'rustic', 0, 3), J('ferryman', 'rustic', 1, 2)],
  outpost: [J('soldier', 'official', 2, 4), J('innkeeper', 'market', 0, 6, true), J('smith', 'market', 1, 6), J('soldier', 'official', 2, 4)],
  hall: [J('disciple', 'jianghu', 2, 3)],
  sect: [J('disciple', 'sect', 1, 5)],
};
export const ROSTER: Record<SettlementKind, number> = { city: 30, town: 14, village: 7, outpost: 11, hall: 17, sect: 15 };

export const TALENTS: Record<string, readonly string[]> = {
  creed: ['A bowl owed is a bowl owed.', 'Heaven has no favourites, so be one of your own.', 'The nail that thinks becomes a hammer.', 'Whatever is truly yours can wait.', 'Everyone is somebody’s weather.', 'The river does not argue with the stone. It outlives it.',
    'Kindness is expensive, so buy the good kind.', 'Never trust a man whose sword is clean and whose shoes are not.', 'What the dead want is to be finished with.', 'If the dao can be bargained with, it is not the dao. Try anyway.', 'Law is what is left when shame runs out.', 'The mountain is only high from below.'],
};

export interface Seed { home: Id; job?: string; age: number; sex?: Sex; family?: string; faction?: Id; rank?: number; mother?: Npc; father?: Npc; might?: number }
export function makeNpc(c: Ctx, o: Seed): Npc {
  const id = `n${freshId(c)}`;
  const g = rngOf(c.s.seed, 'npc', id);
  const sex = o.sex ?? (g.chance(0.5) ? 'f' : 'm');
  const town = c.s.truth.settlements[o.home];
  const job = (town ? JOBS[town.kind] : JOBS.village).find((j) => j.id === o.job) ?? J(o.job ?? 'farmer', 'rustic', 0, 2);
  const f = o.faction ? c.s.truth.factions[o.faction] : undefined;
  const mould = f ? DOCTRINES[f.doctrine]?.mould ?? {} : {};
  const nature = Object.fromEntries(AXES.map((a) => {
    const kin = ((o.mother?.nature[a] ?? 0) + (o.father?.nature[a] ?? 0)) * 0.25;
    return [a, Math.round(clamp(g.bell() * 0.9 + kin + (mould[a] ?? 0) * 0.7, -1, 1) * 100) / 100];
  })) as Personality;
  const at = (lo: number): number => clamp(Math.round(lo + g.bell() * 5), 2, 18);
  const attrs = { vigor: at(8), grace: at(8), insight: at(8), spirit: at(7), presence: at(8), will: at(8) };
  const root = g.chance(0.035 + ((o.mother?.root ?? 0) + (o.father?.root ?? 0) > 0 ? 0.25 : 0)) ? g.pick([1, 1, 1, 2, 2, 3, 4]) : 0;
  const rank = o.rank ?? 0;
  const maturity = clamp((o.age - 14) / 26, 0, 1);
  const martialRealm = f ? (f.kind === 'hall' ? [0, 1, 2, 3, 4][rank] ?? 0 : f.kind === 'garrison' ? [0, 1, 2, 3, 3][rank] ?? 0 : 1) : Math.floor(job.martial * maturity * g.float(0.6, 1.4));
  const martial = { realm: clamp(martialRealm + (rank === 4 && f?.kind === 'hall' && g.chance(0.4) ? 1 : 0), 0, 5), prog: Math.round(g.next() * 80) / 100 };
  const immortal = f?.kind === 'sect' && rank >= 1 ? { realm: rank === 4 || (rank === 3 && g.chance(0.4)) ? 1 : 0, prog: Math.round(clamp([0, 0.15, 0.45, 0.6, 0.35][rank]! + g.next() * 0.3, 0, 0.99) * 100) / 100 } : null;
  const natural = Math.round(58 + g.next() * 26 + (attrs.vigor - 8) * 1.1 + realmOf('martial', martial.realm).years);
  const n: Npc = {
    id, family: o.family ?? o.father?.family ?? familyName(g), given: givenName(g, sex), sex, born: c.s.t - o.age * YEAR - g.int(YEAR), died: null, cause: null,
    home: o.home, job: o.job ?? job.id, faction: o.faction ?? null, rank, nature, attrs, martial, immortal, root: immortal ? Math.max(root, g.pick([2, 2, 3, 4])) : root,
    ill: null, wounds: 0, spouse: null, mother: o.mother?.id ?? null, father: o.father?.id ?? null, kids: [], gen: 1 + Math.max(o.mother?.gen ?? 0, o.father?.gen ?? 0),
    wealth: Math.round(job.wealth * g.float(0.5, 1.7)), fame: rank * 8 + (job.need ? 5 : 0), epithet: null,
    speech: f ? (f.kind === 'hall' ? 'jianghu' : f.kind === 'sect' ? 'sect' : 'official') : job.speech, creed: g.int(12),
    ambition: ambitionFor(nature, g.next()), secret: null, regard: {}, arts: [], span: immortal ? spanOf(immortal.realm, g.next()) : natural,
  };
  if (o.age >= 16 && g.chance(0.16)) n.secret = secretFor(n, g.pick(['embezzler', 'affair', 'informer', 'forger'] as const));
  if (root > 0 && !immortal) n.secret = { kind: 'root', text: `${npcName(n)} has a spirit root and does not know it` };
  if (martial.realm >= 1 || immortal) n.arts.push(composeArt(rngOf(c.s.seed, 'art', id), immortal ? 'spell' : null, Math.max(1, martial.realm + (immortal ? 2 + immortal.realm : 0))));
  c.s.truth.npcs[id] = n;
  return n;
}
const spanOf = (realm: number, u: number): number => Math.round(realmOf('immortal', realm).lifespan * (0.85 + u * 0.25));
function ambitionFor(p: Personality, u: number): NpcAmbition {
  const pool: [NpcAmbition, number][] = [['rise', 0.5 + p.ambition], ['wealth', 0.4 + p.greed], ['family', 0.5 + p.mercy * 0.6], ['peace', 0.5 - p.ambition], ['mastery', 0.4 + p.reverence * 0.7], ['heaven', 0.05 + p.reverence * 0.3]];
  let total = 0; for (const [, w] of pool) total += Math.max(0, w);
  let r = u * total;
  for (const [a, w] of pool) { r -= Math.max(0, w); if (r < 0) return a; }
  return 'peace';
}
function secretFor(n: Npc, kind: 'embezzler' | 'affair' | 'informer' | 'forger'): Secret {
  const who = npcName(n);
  return { kind, text: { embezzler: `${who} keeps a second ledger, and the second one is the true one`, affair: `${who} walks out after the third watch and is not visiting family`, informer: `${who} writes monthly to an office in the capital`, forger: `${who} makes seals that magistrates accept` }[kind] };
}

export function kill(c: Ctx, n: Npc, cause: string, by?: Id): void {
  if (n.died !== null) return;
  n.died = c.s.t; n.cause = cause; n.ill = null;
  const spouse = n.spouse ? c.s.truth.npcs[n.spouse] : undefined;
  if (spouse) spouse.spouse = null;
  if (by) {
    for (const id of [n.spouse, n.mother, n.father, ...n.kids]) {
      const kin = id ? c.s.truth.npcs[id] : undefined;
      if (kin && kin.died === null) { bind(c, kin.id, by, 'blood', 55 + kin.nature.wrath * 25, `for the death of ${npcName(n)}`); sway(c, kin.id, by, -70); }
    }
    const town = c.s.truth.settlements[n.home];
    if (town) mutateHex(c, town.q, town.r, (d) => { d.corpse = clamp((d.corpse ?? 0) + 1, 0, 60); });
  }
  if (n.fame >= 14 || by) {
    const title = n.epithet ? `, ${n.epithet},` : '';
    spread(c, { kind: 'death', subject: by ?? n.id, place: n.home, tone: by ? 'ill' : 'plain', weight: n.fame > 30 ? 3 : by ? 2 : 1, text: by ? `${link(n.id, npcName(n))}${title} is dead, and it was ${link(by, nameOf(c, by))} who did it` : `${link(n.id, npcName(n))}${title} has died of ${cause}` });
  }
}

const canWed = (c: Ctx, n: Npc): boolean => { const a = ageOf(n, c.s.t); return n.died === null && !n.spouse && a >= 17 && a <= 38 && n.job !== 'monk' && !n.immortal; };

/** One month in a life nobody is watching. */
export function npcMonth(c: Ctx, n: Npc, m: number, crowd: Npc[]): void {
  const g = rngOf(c.s.seed, 'npc-month', n.id, m);
  const t = c.s.t, age = ageOf(n, t), town = c.s.truth.settlements[n.home];
  if (!town) return;
  if (age >= n.span) { kill(c, n, n.immortal ? 'an unbroken bottleneck and too many years' : 'old age'); return; }

  // Sickness: bad towns make it, good physicians end it.
  if (n.ill) {
    const cond = CONDITIONS[n.ill.id], healer = crowd.some((x) => x.died === null && x.job === 'physician' && x.id !== n.id);
    if (!cond || g.chance(0.22 + (healer ? 0.16 : 0) + town.health * 0.12 - n.ill.severity * 0.1)) n.ill = null;
    else if (g.chance(cond.lethal * (0.15 + n.ill.severity * 0.4) * (age > 55 || age < 5 ? 1.6 : 1) * (n.immortal ? 0.2 : 1))) { kill(c, n, cond.name.toLowerCase()); return; }
    else n.ill.severity = clamp(n.ill.severity + g.float(-0.15, 0.15), 0.1, 1);
  } else if (g.chance((town.plague ? 0.05 * town.plague.level : 0) + 0.005 * (1.7 - town.health) + (age > 60 ? 0.006 : 0))) {
    const pool = Object.values(CONDITIONS).filter((x) => (x.plague ? town.plague?.id === x.id : true) && (!x.onlyMartial || n.martial.realm > 1) && (x.id !== 'gravechill' || town.corpse > 0.1));
    const pick = g.weighted(pool, (x) => (town.plague?.id === x.id ? 30 : x.weight));
    if (pick) n.ill = { id: pick.id, severity: g.float(0.2, 0.8), since: t };
  }
  n.wounds = clamp(n.wounds - 0.08, 0, 1);
  if (age < 14) return;

  practise(c, n, g.next(), g.next());

  // Coming of age, courtship, children.
  if (age === 15 && n.job === 'child') comeOfAge(c, n, g.pick(JOBS[town.kind]));
  if (canWed(c, n) && g.chance(0.035)) {
    const match = crowd.find((x) => x.id !== n.id && x.sex !== n.sex && canWed(c, x) && Math.abs(x.born - n.born) < 11 * YEAR && x.family !== n.family);
    if (match) { n.spouse = match.id; match.spouse = n.id; sway(c, n.id, match.id, 40); sway(c, match.id, n.id, 40); }
  }
  if (n.sex === 'f' && n.spouse && age <= 42 && n.kids.length < 5) {
    const father = c.s.truth.npcs[n.spouse];
    const room = clamp(1.8 - crowd.length / ROSTER[town.kind], 0.12, 1.2);
    if (father && father.died === null && father.home === n.home && g.chance(0.026 * room * (town.grain > 2 ? 1 : 0.4))) birth(c, n, father);
  }

  // Ambitions move money, reputations and knives.
  const work = JOBS[town.kind].find((j) => j.id === n.job)?.wealth ?? 3;
  n.wealth = clamp(n.wealth + (work * (0.6 + town.wealth) - n.wealth) * 0.01 + (n.ambition === 'wealth' ? 0.05 : 0), 0, 500);
  if (n.fame >= 32 && !n.epithet && g.chance(0.1)) n.epithet = g.pick(n.job === 'physician' ? EPITHETS.physician : n.nature.mercy < -0.35 && n.nature.honour < 0 ? EPITHETS.villain : n.martial.realm >= 2 ? EPITHETS.fighter : EPITHETS.sage);
  if (g.chance(0.006 * (1 + n.nature.wrath))) {
    const other = g.pick(crowd);
    if (other.id !== n.id && other.died === null && ageOf(other, t) > 15 && other.id !== n.spouse && other.mother !== n.id && other.father !== n.id) {
      sway(c, n.id, other.id, -22); sway(c, other.id, n.id, -16);
      if ((n.regard[other.id] ?? 0) < -45) bind(c, n.id, other.id, 'grudge', 30, g.pick(['over a boundary stone', 'over an unpaid loan', 'over something said at a wedding', 'over a daughter', 'over a horse sold as sound']));
    }
  }
}

function practise(c: Ctx, n: Npc, u: number, v: number): void {
  const f = n.faction ? c.s.truth.factions[n.faction] : undefined;
  const drill = f?.policy === 'train' ? 1.5 : f?.policy === 'seclude' ? 1.25 : 1;
  const hunger = n.ambition === 'mastery' ? 1.35 : 1;
  const advance = (s: { realm: number; prog: number }, track: 'martial' | 'immortal', rate: number, maxQi: number): void => {
    const r = realmOf(track, s.realm);
    if (track === 'immortal' && r.qi > maxQi) return;
    if (s.prog < 1) s.prog = Math.min(1, Math.round((s.prog + rate / r.need) * 1e4) / 1e4);
    else if (s.realm + 1 < TRACKS[track].realms.length && (track === 'martial' || realmOf('immortal', s.realm + 1).qi <= maxQi) && u < (1 - r.wall) * 0.035 * (0.6 + n.attrs.will / 20)) {
      s.realm++; s.prog = 0; n.fame += 4 + s.realm * 2;
      const next = realmOf(track, s.realm);
      if (track === 'martial') n.span += next.years - r.years; else n.span = Math.max(n.span, Math.round(next.lifespan * (0.85 + v * 0.25)));
      if (track === 'immortal' || s.realm >= 5) annal(c, `${npcName(n)} reached ${next.name}`);
    }
  };
  if (n.immortal) { const seat = f ? c.s.truth.settlements[f.seat] : undefined; advance(n.immortal, 'immortal', 0.55 * drill * hunger * (0.5 + n.root * 0.2), seat ? c.w.hex(seat.q, seat.r).qi : 30); }
  else if (f?.kind === 'hall' || f?.kind === 'garrison') advance(n.martial, 'martial', (f.kind === 'hall' ? 0.7 : 0.4) * drill * hunger * ((n.attrs.vigor + n.attrs.insight) / 16) * (ageOf(n, c.s.t) > 55 ? 0.4 : 1), 0);
  else if (['escort', 'constable', 'hunter', 'soldier'].includes(n.job)) advance(n.martial, 'martial', 0.25 * hunger, 0);
}

function comeOfAge(c: Ctx, n: Npc, fallback: Job): void {
  const parent = c.s.truth.npcs[n.father ?? ''] ?? c.s.truth.npcs[n.mother ?? ''];
  const g = rngOf(c.s.seed, 'age', n.id);
  const inherit = parent && !parent.faction && g.chance(0.6);
  n.job = inherit ? parent.job : fallback.need ? 'farmer' : fallback.id;
  if (n.job === 'headman' || n.job === 'magistrate') n.job = 'scholar';
  n.speech = inherit ? parent.speech : fallback.speech;
  const hall = Object.values(c.s.truth.factions).find((f) => f.kind === 'hall' && f.ended === null);
  if (hall && g.chance(0.12 + (n.ambition === 'mastery' ? 0.2 : 0))) enlist(c, n, hall, 0);
}
export function enlist(c: Ctx, n: Npc, f: Faction, rank: number): void {
  n.faction = f.id; n.rank = rank; n.home = f.seat; n.job = f.kind === 'garrison' ? 'soldier' : 'disciple';
  n.speech = f.kind === 'hall' ? 'jianghu' : f.kind === 'sect' ? 'sect' : 'official';
  if (f.kind === 'sect' && !n.immortal && n.root > 0) { n.immortal = { realm: 0, prog: 0.02 }; n.span = Math.max(n.span, spanOf(0, rngOf(c.s.seed, 'sect-span', n.id).next())); if (n.secret?.kind === 'root') n.secret = null; }
  if (n.arts.length === 0) n.arts.push(composeArt(rngOf(c.s.seed, 'art', n.id), f.kind === 'sect' ? 'spell' : null, 1));
}
export function birth(c: Ctx, mother: Npc, father: Npc): Npc {
  const kid = makeNpc(c, { home: mother.home, age: 0, job: 'child', mother, father });
  kid.born = c.s.t; kid.job = 'child'; kid.wealth = 0; kid.fame = 0; kid.arts = []; kid.martial = { realm: 0, prog: 0 }; kid.immortal = null; kid.speech = mother.speech;
  if (kid.secret && kid.secret.kind !== 'root') kid.secret = null;
  mother.kids.push(kid.id); father.kids.push(kid.id);
  return kid;
}

/** Old quarrels come due. Winners keep a new enemy in every surviving relative. */
export function feuds(c: Ctx, m: number): void {
  for (const th of c.s.truth.threads) {
    if (th.settled !== null || (th.kind !== 'grudge' && th.kind !== 'blood') || th.weight < 35) continue;
    const a = c.s.truth.npcs[th.from], b = c.s.truth.npcs[th.to];
    if (!a || !b || a.died !== null || b.died !== null || ageOf(a, c.s.t) < 16) continue;
    const g = rngOf(c.s.seed, 'feud', th.id, m);
    const nerve = 0.004 * (1 + a.nature.wrath) * (th.kind === 'blood' ? 1.8 : 0.7) * (th.weight / 60) * (1 - a.nature.mercy * 0.5);
    if (!g.chance(nerve)) { th.weight = Math.max(0, th.weight - (th.kind === 'blood' ? 0.05 : 0.25)); continue; }
    if (g.chance(odds(npcMight(a), npcMight(b)))) {
      if (th.kind === 'blood' || a.nature.mercy < -0.3) { kill(c, b, `the hand of ${npcName(a)}`, a.id); a.fame += 5; } else { b.wounds = 0.8; sway(c, b.id, a.id, -30); spread(c, { kind: 'brawl', subject: a.id, place: b.home, tone: 'plain', weight: 1, text: `${link(a.id, npcName(a))} beat ${link(b.id, npcName(b))} in the open street, ${th.why}` }); }
      th.settled = c.s.t;
    } else { a.wounds = 0.9; if (g.chance(0.3)) kill(c, a, `a quarrel with ${npcName(b)}`, b.id); else bind(c, b.id, a.id, 'grudge', 30, `because ${npcName(a)} came with a knife`); th.weight *= 0.6; }
  }
}

/** Empty posts draw people. The crowd is always there; a name is what is new. */
export function replenish(c: Ctx, m: number): void {
  for (const town of Object.values(c.s.truth.settlements)) {
    if (town.kind === 'hall' || town.kind === 'sect') continue;
    const here = living(c).filter((n) => n.home === town.id), adults = here.filter((n) => ageOf(n, c.s.t) >= 16);
    const g = rngOf(c.s.seed, 'fill', town.id, m);
    for (const j of JOBS[town.kind]) if (j.need && !adults.some((n) => n.job === j.id)) {
      const heir = adults.filter((n) => !n.faction && ageOf(n, c.s.t) >= 24 && !JOBS[town.kind].some((x) => x.need && x.id === n.job)).sort((a, b) => b.nature.ambition + b.attrs.insight / 20 - a.nature.ambition - a.attrs.insight / 20 || (a.id < b.id ? -1 : 1))[0];
      if (heir && g.chance(0.5)) { heir.job = j.id; heir.speech = j.speech; heir.fame += 5; } else makeNpc(c, { home: town.id, job: j.id, age: g.range(26, 48) });
    }
    if (adults.length < ROSTER[town.kind] * 0.75 && g.chance(0.35)) {
      const garrison = town.kind === 'outpost' ? Object.values(c.s.truth.factions).find((f) => f.kind === 'garrison') : undefined;
      if (garrison) makeNpc(c, { home: town.id, job: 'soldier', age: g.range(18, 30), faction: garrison.id, rank: 0 });
      else { const j = g.pick(JOBS[town.kind].filter((x) => !x.need)); makeNpc(c, { home: town.id, job: j.id, age: g.range(17, 40) }); }
    }
  }
}
/** The long dead are let go unless someone still has a reason to remember them. */
export function pruneDead(c: Ctx): void {
  const keep = new Set<Id>();
  for (const th of c.s.truth.threads) { keep.add(th.from); keep.add(th.to); }
  for (const l of c.s.truth.soul.latents) { for (const a of l.anchors) keep.add(a); if (l.grant.npc) keep.add(l.grant.npc); }
  const pc = c.s.truth.pc; if (pc) { if (pc.spouse) keep.add(pc.spouse); pc.kids.forEach((k) => keep.add(k)); }
  for (const id of Object.keys(c.s.truth.npcs)) {
    const n = c.s.truth.npcs[id];
    if (n && n.died !== null && c.s.t - n.died > 4 * YEAR && !keep.has(id) && !c.s.mind.people[id]) delete c.s.truth.npcs[id];
  }
  for (const n of Object.values(c.s.truth.npcs)) {
    n.kids = n.kids.filter((k) => c.s.truth.npcs[k]);
    for (const k of Object.keys(n.regard)) if (!k.startsWith('life:') && !c.s.truth.npcs[k]) delete n.regard[k];
  }
}
export const rankName = (f: Faction, rank: number): string => RANKS[f.kind][clamp(rank, 0, 4)] as string;
export const MONTHS_OF = (t: number): number => monthIndex(t);
export { MONTH };
