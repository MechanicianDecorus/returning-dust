import { rngOf } from '../kernel/rng.ts';
import { clamp, odds } from '../kernel/dmath.ts';
import { YEAR } from '../kernel/time.ts';
import { AXES } from '../data/attributes.ts';
import type { Policy } from '../data/doctrines.ts';
import { DOCTRINES, POLICIES, POLICY_INFO } from '../data/doctrines.ts';
import { hallName, sectName } from '../data/names.ts';
import type { Ctx } from './ctx.ts';
import { ageOf, annal, bump, freshId, mutateHex, nameOf, npcMight } from './ctx.ts';
import { bind, sway } from './karma.ts';
import { enlist, kill, makeNpc } from './npc.ts';
import { spread } from './rumour.ts';
import type { Faction, Id, Npc, Settlement } from './state.ts';
import { link, npcName } from './state.ts';

export const members = (c: Ctx, f: Faction): Npc[] => Object.values(c.s.truth.npcs).filter((n) => n.died === null && n.faction === f.id);
export const activeFactions = (c: Ctx): Faction[] => Object.values(c.s.truth.factions).filter((f) => f.ended === null);
export const patronised = (c: Ctx, f: Faction): Settlement[] => Object.values(c.s.truth.settlements).filter((s) => s.patron === f.id);
const isLife = (id: Id | null): boolean => !!id && id.startsWith('life:');
/** Fighting weight of the whole house: a few masters count for more than the crowd. */
export function factionMight(c: Ctx, f: Faction): number {
  const tops = members(c, f).map(npcMight).sort((a, b) => b - a).slice(0, 5);
  return tops.reduce((s, x) => s + x, 0) + f.strength * 0.35 * (0.6 + f.discipline * 0.6);
}

/** What the house wants this month, given its creed, its needs and whoever sits in its chairs. */
export function weighPolicies(c: Ctx, f: Faction, m: number): { policy: Policy; score: number; why: { creed: number; people: number; need: number } }[] {
  const doc = DOCTRINES[f.doctrine], lords = members(c, f).filter((n) => n.rank >= 3);
  const g = rngOf(c.s.seed, 'policy', f.id, m);
  const towns = patronised(c, f), seat = c.s.truth.settlements[f.seat];
  const hungry = towns.some((t) => t.grain < 3 || t.plague), lawless = towns.some((t) => t.order < 0.4);
  const foe = Math.min(0, ...Object.values(f.relations));
  return POLICIES.map((policy) => {
    const creed = doc?.weights[policy] ?? 0;
    let people = 0, weight = 0;
    for (const n of lords) {
      const w = n.id === f.leader ? 3 : 1;
      weight += w;
      for (const a of AXES) people += w * n.nature[a] * (POLICY_INFO[policy].temperament[a] ?? 0);
    }
    people = weight ? people / weight : 0;
    let need = 0;
    if (policy === 'trade' || policy === 'tithe') need += clamp((50 - f.treasury) / 50, -1.1, 1.1);
    if (policy === 'relief') need += (hungry ? 0.5 : -0.4) - (f.treasury < 25 ? 1 : 0) + (f.treasury > 110 ? 0.35 : 0);
    if (policy === 'recruit') need += clamp((120 - f.strength) / 120, -0.5, 0.8) + (f.treasury > 110 ? 0.35 : -0.1);
    if (policy === 'patrol') need += lawless ? 0.6 : -0.2;
    if (policy === 'purge') need += clamp(0.45 - f.discipline, -0.6, 0.5);
    if (policy === 'raid') need += (foe < -40 ? 0.45 : foe < -15 ? -0.1 : -0.7) - (f.strength < 60 ? 0.8 : 0) + (f.strength > 150 ? 0.3 : 0);
    if (policy === 'parley') need += foe < -50 ? 0.3 : -0.3;
    if (policy === 'tend') need += seat?.kind === 'sect' ? 0.2 : -0.3;
    if (policy === 'train') need += 0.15;
    if (policy === f.policy) need += 0.12;
    return { policy, score: creed + people * 1.15 + need + g.bell() * 0.3, why: { creed, people, need } };
  }).sort((a, b) => b.score - a.score || (a.policy < b.policy ? -1 : 1));
}

export function factionMonth(c: Ctx, f: Faction, m: number): void {
  const g = rngOf(c.s.seed, 'faction', f.id, m), seat = c.s.truth.settlements[f.seat];
  if (!seat) return;
  if (!f.leader || (!isLife(f.leader) && c.s.truth.npcs[f.leader]?.died !== null) || (isLife(f.leader) && f.leader !== `life:${c.s.truth.pc?.life ?? -1}`)) succession(c, f, m);
  promote(c, f, m);

  // Policies hold for a season unless the master orders otherwise.
  if (f.orders) { f.policy = f.orders; f.policySince = c.s.t; f.orders = null; }
  else if (m % 3 === Number(f.id.slice(1)) % 3 && !isLife(f.leader)) { f.policy = weighPolicies(c, f, m)[0]?.policy ?? 'train'; f.policySince = c.s.t; }

  const towns = patronised(c, f);
  f.treasury += towns.reduce((s, t) => s + (t.pop > 3000 ? 0.75 : 0.28) * (0.4 + t.wealth), 0) - f.strength * 0.018 - 0.6;
  if (f.kind === 'garrison') f.treasury += 0.9;
  if (f.kind === 'sect') f.treasury += 1.1;
  const gain = (n: number): void => { f.prestige = clamp(f.prestige + n, 0, 100); };
  const leader = f.leader ?? f.id;
  const place = towns.length ? g.pick(towns) : seat;
  switch (f.policy) {
    case 'train': f.treasury -= 1.6; f.discipline = bump(f.discipline, 0.01); f.strength += 0.4; break;
    case 'recruit': f.treasury -= 1.2; f.strength += g.range(3, 8); f.discipline = bump(f.discipline, -0.008); break;
    case 'relief':
      f.treasury -= 3; gain(1.4); place.grain = clamp(place.grain + 2.2, 0, 24); place.health = bump(place.health, 0.04); place.order = bump(place.order, 0.03);
      if (g.chance(0.12)) spread(c, { kind: 'relief', subject: f.id, place: place.id, tone: 'good', weight: 2, text: `${link(f.id, f.name)} opened its granary at ${link(place.id, place.name)} and asked for nothing, which has made people nervous` });
      break;
    case 'trade': f.treasury += 2.2 + place.wealth * 2.4 * place.order; place.wealth = bump(place.wealth, 0.012); break;
    case 'tithe':
      f.treasury += 2 + place.wealth * 5; place.wealth = bump(place.wealth, -0.035); place.order = bump(place.order, -0.03); gain(-0.6);
      if (g.chance(0.1)) spread(c, { kind: 'tithe', subject: f.id, place: place.id, tone: 'ill', weight: 1, text: `${link(f.id, f.name)} took the dues at ${link(place.id, place.name)} twice in one season` });
      break;
    case 'patrol':
      f.treasury -= 1; gain(0.7); for (const t of towns) t.order = bump(t.order, 0.02); place.order = bump(place.order, 0.04); f.strength -= g.chance(0.3) ? 1 : 0;
      if (g.chance(0.06)) spread(c, { kind: 'patrol', subject: f.id, place: place.id, tone: 'good', weight: 1, text: `riders of ${link(f.id, f.name)} hung three bandits from the willow outside ${link(place.id, place.name)}` });
      break;
    case 'raid': raid(c, f, m); break;
    case 'parley': {
      const worst = Object.keys(f.relations).filter((k) => c.s.truth.factions[k]?.ended === null).sort((a, b) => (f.relations[a] ?? 0) - (f.relations[b] ?? 0) || (a < b ? -1 : 1))[0];
      if (worst) relate(c, f.id, worst, 5 + (c.s.truth.npcs[leader]?.attrs.presence ?? 8) * 0.4);
      f.treasury -= 0.8; break;
    }
    case 'seclude': f.treasury -= 0.3; gain(-0.25); f.discipline = bump(f.discipline, 0.005); break;
    case 'purge': {
      f.discipline = bump(f.discipline, 0.035); f.strength -= g.range(0, 3);
      const suspect = members(c, f).filter((n) => n.rank < 4 && n.id !== f.leader).sort((a, b) => (a.nature.honour - (a.secret ? 0.5 : 0)) - (b.nature.honour - (b.secret ? 0.5 : 0)) || (a.id < b.id ? -1 : 1))[0];
      if (suspect && g.chance(0.12)) {
        const cruel = (c.s.truth.npcs[leader]?.nature.mercy ?? 0) < -0.15;
        spread(c, { kind: 'purge', subject: f.id, place: seat.id, tone: 'ill', weight: 2, text: `${link(suspect.id, npcName(suspect))} was ${cruel ? 'buried behind' : 'driven out of'} ${link(f.id, f.name)}, and nobody there will say for what` });
        if (cruel) kill(c, suspect, `a purge at ${f.name}`, isLife(leader) || c.s.truth.npcs[leader] ? leader : undefined);
        else { suspect.faction = null; suspect.rank = 0; suspect.job = 'escort'; suspect.home = c.w.region.settlements[1]?.id ?? suspect.home; bind(c, suspect.id, leader, 'grudge', 50, 'for being cast out'); }
      }
      break;
    }
    case 'tend': f.treasury += 1.2; seat.grain = clamp(seat.grain + 1, 0, 24); if (seat.kind === 'sect' && g.chance(0.02)) mutateHex(c, seat.q, seat.r, (d) => { d.qi = clamp((d.qi ?? 0) + 1, -20, 8); }); break;
  }

  // Creeds grind on each other whether or not anyone means it.
  for (const o of activeFactions(c)) if (o.id !== f.id) {
    const a = DOCTRINES[f.doctrine]?.leaning, b = DOCTRINES[o.doctrine]?.leaning;
    const rest = a === b ? 25 : (a === 'demonic') !== (b === 'demonic') ? -48 : a === 'unorthodox' || b === 'unorthodox' ? -24 : 8;
    const now = f.relations[o.id] ?? 0;
    f.relations[o.id] = Math.round((now + (rest - now) * 0.012) * 10) / 10;
  }
  intrigue(c, f, m);
  gain((38 - f.prestige) * 0.012);

  if (f.treasury < 0) { const lost = clamp(-f.treasury * 0.12, 0.5, 5); f.strength -= lost; f.discipline = bump(f.discipline, -0.015); f.treasury = Math.max(f.treasury * 0.9, -40); }
  if (f.treasury > 160) f.treasury -= (f.treasury - 160) * 0.06;
  if (f.strength > 260) f.strength -= (f.strength - 260) * 0.06;
  if (f.kind === 'garrison') { f.strength = Math.max(f.strength, 60); f.treasury = Math.max(f.treasury, 2); }
  f.strength = Math.max(0, f.strength); f.discipline = clamp(f.discipline, 0.05, 0.98);
  if (f.kind !== 'garrison' && (f.strength < 14 || members(c, f).length === 0)) collapse(c, f);
}
export function relate(c: Ctx, a: Id, b: Id, by: number): void {
  const A = c.s.truth.factions[a], B = c.s.truth.factions[b];
  if (!A || !B) return;
  A.relations[b] = clamp((A.relations[b] ?? 0) + by, -100, 100); B.relations[a] = clamp((B.relations[a] ?? 0) + by, -100, 100);
}

function raid(c: Ctx, f: Faction, m: number): void {
  const g = rngOf(c.s.seed, 'raid', f.id, m);
  const foeId = Object.keys(f.relations).filter((k) => c.s.truth.factions[k]?.ended === null).sort((a, b) => (f.relations[a] ?? 0) - (f.relations[b] ?? 0) || (a < b ? -1 : 1))[0];
  const foe = foeId ? c.s.truth.factions[foeId] : undefined;
  if (!foe || (f.relations[foe.id] ?? 0) > -15) {
    const prey = Object.values(c.s.truth.settlements).filter((s) => s.patron !== f.id && s.kind === 'village');
    if (!prey.length) return;
    const t = g.pick(prey);
    t.wealth = bump(t.wealth, -0.12); t.order = bump(t.order, -0.12); f.treasury += 4; f.prestige = clamp(f.prestige - 3, 0, 100);
    if (g.chance(0.4)) spread(c, { kind: 'raid', subject: f.id, place: t.id, tone: 'ill', weight: 2, text: `${link(f.id, f.name)} went through ${link(t.id, t.name)} by night; four doors are nailed shut` });
    return;
  }
  const mine = factionMight(c, f), theirs = factionMight(c, foe);
  const won = g.chance(odds(mine, theirs * 1.15));
  const cost = g.range(2, 9);
  f.strength -= won ? cost * 0.6 : cost * 1.6; foe.strength -= won ? cost * 1.7 : cost * 0.6;
  if (won) { const loot = Math.min(12, Math.max(0, foe.treasury * 0.2)); f.treasury += loot; foe.treasury -= loot; f.prestige = clamp(f.prestige + 2, 0, 100); }
  else f.prestige = clamp(f.prestige - 2, 0, 100);
  relate(c, f.id, foe.id, -9);
  const victims = members(c, won ? foe : f).filter((n) => n.rank < 4), killers = members(c, won ? f : foe);
  if (victims.length && killers.length && g.chance(0.3)) { const v = g.pick(victims), k = g.weighted(killers, (n) => npcMight(n)) ?? killers[0]; if (k) kill(c, v, `the raid on ${won ? foe.name : f.name}`, k.id); }
  const towns = patronised(c, foe);
  if (won && towns.length > 1 && g.chance(0.3)) { const t = g.pick(towns); t.patron = f.id; t.order = bump(t.order, -0.1); annal(c, `${t.name} passed from ${foe.name} to ${f.name}`); spread(c, { kind: 'annex', subject: f.id, place: t.id, tone: 'plain', weight: 3, text: `${link(t.id, t.name)} pays its dues to ${link(f.id, f.name)} now, and has been told it always did` }); }
  const ground = c.s.truth.settlements[foe.seat];
  if (ground) mutateHex(c, ground.q, ground.r, (d) => { d.corpse = clamp((d.corpse ?? 0) + cost * 0.6, 0, 60); });
  if (g.chance(0.5)) spread(c, { kind: 'raid', subject: f.id, place: foe.seat, tone: 'plain', weight: 3, text: won ? `${link(f.id, f.name)} struck ${link(foe.id, foe.name)} before dawn and left with the strongbox and a banner` : `${link(f.id, f.name)} tried the walls of ${link(foe.id, foe.name)} and carried two cartloads of its own home` });
}

function promote(c: Ctx, f: Faction, m: number): void {
  const list = members(c, f), want = f.kind === 'garrison' ? [0, 4, 2, 1] : [0, 5, 4, 3];
  for (let rank = 3; rank >= 1; rank--) {
    if (list.filter((n) => n.rank === rank).length >= (want[rank] ?? 0)) continue;
    const best = list.filter((n) => n.rank === rank - 1 && ageOf(n, c.s.t) >= 14 + rank * 5).sort((a, b) => merit(b) - merit(a) || (a.id < b.id ? -1 : 1))[0];
    if (best && rngOf(c.s.seed, 'promote', f.id, rank, m).chance(0.25)) { best.rank = rank; best.fame += 4; }
  }
  if (list.length < (f.kind === 'garrison' ? 9 : 13) && f.strength > 20 && rngOf(c.s.seed, 'intake', f.id, m).chance(0.3)) {
    const g = rngOf(c.s.seed, 'intake-who', f.id, m);
    if (f.kind === 'sect') {
      const child = Object.values(c.s.truth.npcs).find((n) => n.died === null && n.root > 0 && !n.immortal && ageOf(n, c.s.t) >= 8 && ageOf(n, c.s.t) <= 22);
      if (child) { enlist(c, child, f, 0); return; }
    }
    makeNpc(c, { home: f.seat, job: f.kind === 'garrison' ? 'soldier' : 'disciple', faction: f.id, rank: 0, age: g.range(14, 22) });
  }
}
const merit = (n: Npc): number => npcMight(n) + n.nature.ambition * 12 + n.fame * 0.4 + n.attrs.presence * 0.6;

function succession(c: Ctx, f: Faction, m: number): void {
  const g = rngOf(c.s.seed, 'succession', f.id, m);
  const pc = c.s.truth.pc, old = f.leader;
  const heirs = members(c, f).filter((n) => ageOf(n, c.s.t) >= 20).sort((a, b) => b.rank * 14 + merit(b) - a.rank * 14 - merit(a) || (a.id < b.id ? -1 : 1));
  if (f.kind === 'garrison') {
    const next = makeNpc(c, { home: f.seat, job: 'soldier', faction: f.id, rank: 4, age: g.range(34, 52) });
    f.leader = next.id; next.fame += 20;
    chronicle(c, f, `${npcName(next)} was sent from the capital to command`);
    spread(c, { kind: 'succession', subject: next.id, place: f.seat, tone: 'plain', weight: 2, text: `the capital has sent ${link(next.id, npcName(next))} to hold ${link(f.id, f.name)}, with a sealed box nobody has seen opened` });
    return;
  }
  if (pc?.faction?.id === f.id && pc.faction.rank >= 3 && pc.faction.merit >= 60 && (!heirs[0] || pc.fame + pc.faction.merit * 0.5 > merit(heirs[0]) * 0.9)) {
    f.leader = `life:${pc.life}`; pc.faction.rank = 4; pc.flags['became-master'] = c.s.t;
    chronicle(c, f, `the elders seated a new master`); return;
  }
  const [a, b] = heirs;
  if (!a) return;
  const contested = b && b.rank >= 3 && b.nature.ambition > 0.2 && merit(b) > merit(a) * 0.72 && g.chance(0.55);
  let winner = a;
  if (contested && b) {
    if (g.chance(odds(npcMight(b) * (1 + b.nature.guile * 0.3), npcMight(a) * (1 + a.nature.guile * 0.3)))) winner = b;
    const loser = winner === a ? b : a;
    f.discipline = bump(f.discipline, -0.18); f.strength *= 0.88;
    if (winner.nature.mercy < -0.3) kill(c, loser, `the succession at ${f.name}`, winner.id);
    else { bind(c, loser.id, winner.id, 'grudge', 55, 'over the master’s seat'); sway(c, loser.id, winner.id, -50); }
    spread(c, { kind: 'succession', subject: winner.id, place: f.seat, tone: 'ill', weight: 3, text: `two elders of ${link(f.id, f.name)} settled the succession in the front courtyard. ${link(winner.id, npcName(winner))} is master. The stones have been scrubbed` });
    chronicle(c, f, `${npcName(winner)} took the seat over ${npcName(loser)}`);
  } else {
    if (old) spread(c, { kind: 'succession', subject: winner.id, place: f.seat, tone: 'plain', weight: 2, text: `${link(winner.id, npcName(winner))} now sits at the end of ${link(f.id, f.name)}` });
    chronicle(c, f, `${npcName(winner)} became master`);
  }
  winner.rank = 4; winner.fame += 14; f.leader = winner.id;
}
export const chronicle = (c: Ctx, f: Faction, text: string): void => { f.annals.push({ t: c.s.t, text }); if (f.annals.length > 24) f.annals.shift(); annal(c, `${f.name}: ${text}`); };

/** Elders with a grievance and an opening. */
function intrigue(c: Ctx, f: Faction, m: number): void {
  if (f.kind === 'garrison' || !f.leader) return;
  const g = rngOf(c.s.seed, 'intrigue', f.id, m), head = c.s.truth.npcs[f.leader], ruler = isLife(f.leader) ? c.s.truth.pc : null;
  for (const n of members(c, f)) {
    if (n.rank < 3 || n.id === f.leader) continue;
    const hunger = n.nature.ambition + n.nature.guile * 0.6 - n.nature.honour * 0.9 - (n.regard[f.leader] ?? 0) / 60 - f.discipline;
    if (n.nature.greed > 0.45 && n.nature.honour < -0.1 && g.chance(0.05)) { const take = Math.min(2.5, Math.max(0, f.treasury * 0.04)); f.treasury -= take; n.wealth += take * 2; if (!n.secret) n.secret = { kind: 'embezzler', about: f.id, text: `${npcName(n)} has been bleeding the treasury of ${f.name} for years` }; }
    if (hunger > 0.35 && g.chance(0.02 * hunger)) {
      const defend = head ? npcMight(head) : ruler ? 40 + ruler.fame : 30;
      if (g.chance(odds(npcMight(n) * 1.1, defend))) {
        if (head) { if (n.nature.mercy < 0) kill(c, head, `a coup at ${f.name}`, n.id); else { head.faction = null; head.rank = 0; head.job = 'hermit'; bind(c, head.id, n.id, 'blood', 60, 'for a stolen seat'); } }
        else if (ruler?.faction) { ruler.faction.rank = 3; ruler.flags['overthrown'] = c.s.t; bind(c, n.id, f.leader, 'grudge', 40, 'for having ruled'); }
        f.leader = n.id; n.rank = 4; f.discipline = bump(f.discipline, -0.2); f.strength *= 0.9;
        chronicle(c, f, `${npcName(n)} seized the seat by force`);
        spread(c, { kind: 'coup', subject: n.id, place: f.seat, tone: 'ill', weight: 3, text: `there has been a coup at ${link(f.id, f.name)}. ${link(n.id, npcName(n))} drank from the master’s cup at breakfast, and nobody stopped it` });
      } else if (head) { chronicle(c, f, `${npcName(n)} plotted and was found out`); if (head.nature.mercy < 0.1) kill(c, n, `a failed coup at ${f.name}`, head.id); else { n.faction = null; n.rank = 0; n.job = 'escort'; n.home = c.w.region.settlements[1]?.id ?? n.home; } }
      return;
    }
  }
}

function collapse(c: Ctx, f: Faction): void {
  f.ended = c.s.t; f.leader = null; chronicle(c, f, 'the gate was shut and not opened again');
  for (const n of members(c, f)) { n.faction = null; n.rank = 0; n.job = n.immortal ? 'wandering cultivator' : 'escort'; n.home = c.w.region.settlements[Number(n.id.slice(1)) % 5]?.id ?? n.home; }
  for (const s of patronised(c, f)) { s.patron = null; s.order = bump(s.order, -0.1); }
  const pc = c.s.truth.pc; if (pc?.faction?.id === f.id) { pc.faction = null; pc.flags['house-fell'] = c.s.t; }
  spread(c, { kind: 'collapse', subject: f.id, place: f.seat, tone: 'ill', weight: 4, text: `${link(f.id, f.name)} is finished. Grass is coming up between the training stones` });
}

/** Empty seats do not stay empty. Someone with a grudge and a following moves in. */
export function refound(c: Ctx, m: number): void {
  for (const seat of Object.values(c.s.truth.settlements)) {
    if (seat.kind !== 'hall' && seat.kind !== 'sect') continue;
    if (activeFactions(c).some((f) => f.seat === seat.id)) continue;
    const last = Object.values(c.s.truth.factions).filter((f) => f.seat === seat.id).sort((a, b) => (b.ended ?? 0) - (a.ended ?? 0))[0];
    if (last && c.s.t - (last.ended ?? 0) < 2 * YEAR) continue;
    const g = rngOf(c.s.seed, 'refound', seat.id, m);
    if (!g.chance(0.05)) continue;
    const kind = seat.kind;
    const creed = g.pick(Object.values(DOCTRINES).filter((d) => d.kind === kind && d.id !== last?.doctrine));
    let name = kind === 'hall' ? hallName(g) : sectName(g);
    if (name === last?.name) name = `New ${name}`;
    const f = makeFaction(c, seat, creed.id, name);
    const founder = Object.values(c.s.truth.npcs).filter((n) => n.died === null && !n.faction && ageOf(n, c.s.t) > 25 && (kind === 'sect' ? n.immortal : n.martial.realm >= 2)).sort((a, b) => b.nature.ambition - a.nature.ambition || (a.id < b.id ? -1 : 1))[0]
      ?? makeNpc(c, { home: seat.id, job: 'disciple', faction: f.id, rank: 4, age: g.range(32, 55) });
    founder.faction = f.id; founder.rank = 4; founder.home = seat.id; founder.job = 'disciple'; founder.fame += 20; f.leader = founder.id;
    seat.name = f.name;
    for (let i = 0; i < 7; i++) makeNpc(c, { home: seat.id, job: 'disciple', faction: f.id, rank: i < 2 ? 3 : i < 4 ? 2 : 0, age: g.range(16, 44) });
    chronicle(c, f, `${npcName(founder)} raised a new banner over the old stones`);
    spread(c, { kind: 'founding', subject: f.id, place: seat.id, tone: 'plain', weight: 3, text: `${link(founder.id, npcName(founder))} has raised a banner where ${last ? link(last.id, last.name) : 'the ruin'} used to stand. It reads ${link(f.id, f.name)}` });
    for (const t of Object.values(c.s.truth.settlements)) if (!t.patron && t.kind !== 'city' && g.chance(0.5)) t.patron = f.id;
  }
}
export function makeFaction(c: Ctx, seat: Settlement, doctrine: string, name: string): Faction {
  const d = DOCTRINES[doctrine];
  if (!d) throw new Error(`no doctrine ${doctrine}`);
  const f: Faction = {
    id: `f${freshId(c)}`, kind: d.kind, name, doctrine, seat: seat.id, founded: c.s.t, treasury: 60, strength: d.kind === 'garrison' ? 160 : 110, discipline: 0.6, prestige: 40,
    relations: {}, policy: 'train', policySince: c.s.t, leader: null, orders: null, ended: null, annals: [],
  };
  c.s.truth.factions[f.id] = f; seat.patron = f.id;
  return f;
}
export const leaderName = (c: Ctx, f: Faction): string | null => (f.leader ? nameOf(c, f.leader) : null);
