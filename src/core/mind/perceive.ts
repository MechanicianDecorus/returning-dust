/** The only road from truth to knowledge. Every write says how the character came to know. */
import { clamp } from '../kernel/dmath.ts';
import { rngOf } from '../kernel/rng.ts';
import { YEAR, words } from '../kernel/time.ts';
import type { Hex } from '../kernel/hex.ts';
import { bearing, disc, distance, keyOf, neighbours, parseKey, same } from '../kernel/hex.ts';
import { AXES, AXIS_WORDS } from '../data/attributes.ts';
import { AMBITIONS, ORIGINS, SKILLS, type SkillId } from '../data/origins.ts';
import { CONDITIONS } from '../data/conditions.ts';
import { DOCTRINES, POLICY_INFO } from '../data/doctrines.ts';
import { ITEMS, IMMORTAL_GOODS, TOWN_GOODS } from '../data/items.ts';
import { MORTAL_HERBS } from '../data/herbs.ts';
import { TRACKS, type TrackId, realmOf, standingName } from '../data/ladders.ts';
import { SPECIES } from '../data/species.ts';
import { TERRAIN_NAMES } from '../world/region.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, cap, deltaAt, livingAt, nameOf, npc, npcMight, pcName, qiAt } from '../sim/ctx.ts';
import { factionMight, leaderName } from '../sim/faction.ts';
import { rankName } from '../sim/npc.ts';
import { heardAt, retell } from '../sim/rumour.ts';
import { priceOf } from '../sim/settlement.ts';
import type { Certainty, Faction, HereView, Id, KnownPerson, Npc, SelfView, Settlement, Site } from '../sim/state.ts';
import { lifeId, npcName } from '../sim/state.ts';
import { artAbout } from '../play/arts.ts';
import { ambient, capsOf, forceMax, forceName, hpMax, mightOf, pcAge, skillWord, wallOdds } from '../play/body.ts';
import { ambitionProgress } from '../play/ambition.ts';
import { describeHere } from '../prose/places.ts';

export function seeHex(c: Ctx, h: Hex, s: 1 | 2): void {
  const k = keyOf(h.q, h.r), known = c.s.mind.hexes[k], p = c.s.truth.pc;
  if (!p || !c.w.inRegion(h) || (known && known.s > s)) return;
  const x = c.w.hex(h.q, h.r), feels = capsOf(p).has('qisense') && s === 2;
  if (!known || known.s !== s || known.qi === null && feels) c.s.mind.mapRev++;
  c.s.mind.hexes[k] = { q: h.q, r: h.r, terrain: x.terrain, s, qi: feels ? qiAt(c, x) : known?.qi ?? null, river: x.river, road: x.road, t: c.s.t };
}
export function learnPlace(c: Ctx, id: Id, s: Certainty, source: string, wrong?: Hex): void {
  const mind = c.s.mind, known = mind.places[id];
  const x = c.s.truth.settlements[id] ?? c.s.truth.sites[id];
  if (!x || (known?.s === 'seen' && s === 'rumoured')) return;
  const at = wrong ?? x;
  mind.places[id] = { id, kind: x.kind, name: x.name, q: at.q, r: at.r, s, t: c.s.t, source, facts: s === 'seen' ? factsOf(c, x) : known?.facts ?? [] };
  mind.mapRev++;
  if (s === 'rumoured') seeHex(c, at, 1);
}
function factsOf(c: Ctx, x: Settlement | Site): string[] {
  if (!('pop' in x)) return [];
  const f = x.patron ? c.s.truth.factions[x.patron] : null;
  const round = x.pop > 5000 ? Math.round(x.pop / 1000) * 1000 : Math.round(x.pop / 50) * 50;
  const out = [`About ${String(round).replace(/\B(?=(\d{3})+$)/g, ',')} people`];
  out.push(x.grain < 1.5 ? 'The granary is empty' : x.grain < 4 ? 'Grain is short' : x.grain > 12 ? 'The granaries are full' : 'There is enough to eat');
  out.push(x.order < 0.35 ? 'Doors are barred before dark' : x.order < 0.55 ? 'People keep a stick by the door' : 'The streets are orderly');
  if (x.plague) out.push(`${CONDITIONS[x.plague.id]?.name ?? 'Sickness'} in the lower streets`);
  if (f && f.seat !== x.id) out.push(`Pays its dues to [[${f.id}|${f.name}]]`);
  return out;
}
export function learnRoad(c: Ctx, i: number, s: Certainty): void {
  const r = c.w.region.roads[i];
  if (!r) return;
  const old = c.s.mind.roads.find((x) => x.a === r.a && x.b === r.b);
  if (old) { if (s === 'seen' && old.s !== 'seen') { old.s = 'seen'; c.s.mind.mapRev++; } return; }
  c.s.mind.roads.push({ a: r.a, b: r.b, path: r.path, grade: r.grade, s }); c.s.mind.mapRev++;
}

export const regardWord = (n: number): string => (n <= -60 ? 'hates you' : n <= -25 ? 'dislikes you' : n < -6 ? 'is wary of you' : n <= 8 ? 'has no opinion of you' : n < 25 ? 'thinks well of you' : n < 50 ? 'is a friend' : n < 75 ? 'would take a wound for you' : 'would die for you');
export function strengthWord(theirs: number, mine: number, feels: boolean): string {
  const r = theirs / Math.max(1, mine);
  if (r > 4) return feels ? 'a well with no bottom' : 'nothing about them that you can read';
  return r > 1.8 ? 'far above you' : r > 1.2 ? 'stronger than you' : r > 0.83 ? 'your match' : r > 0.5 ? 'weaker than you' : 'no fighter';
}
export function learnPerson(c: Ctx, n: Npc): KnownPerson {
  const p = c.s.truth.pc, mind = c.s.mind, old = mind.people[n.id], f = n.faction ? c.s.truth.factions[n.faction] : null;
  const regard = p ? n.regard[lifeId(p.life)] ?? 0 : 0, kin = p ? kinWord(c, n) : null;
  const k: KnownPerson = {
    id: n.id, name: npcName(n), epithet: n.epithet, sex: n.sex, age: ageOf(n, c.s.t), t: c.s.t, place: c.s.truth.settlements[n.home]?.name ?? 'the road', job: n.job,
    faction: f?.name ?? null, rank: f ? rankName(f, n.rank) : null, strength: p ? strengthWord(npcMight(n), mightOf(p), capsOf(p).has('qisense')) : '', regard: Math.round(regard), regardWord: regardWord(regard),
    nature: old?.nature ?? [], notes: old?.notes ?? [], dead: n.died === null ? null : n.cause, kin,
  };
  mind.people[n.id] = k;
  return k;
}
function kinWord(c: Ctx, n: Npc): string | null {
  const p = c.s.truth.pc; if (!p) return null;
  if (p.spouse === n.id) return n.sex === 'f' ? 'wife' : 'husband';
  if (p.kids.includes(n.id)) return n.sex === 'f' ? 'daughter' : 'son';
  if (p.kids.includes(n.mother ?? '') || p.kids.includes(n.father ?? '')) return 'grandchild';
  if (c.s.truth.threads.some((t) => t.settled === null && t.kind === 'oath' && (t.from === n.id && t.to === lifeId(p.life) || t.to === n.id && t.from === lifeId(p.life)))) return n.sex === 'f' ? 'sworn sister' : 'sworn brother';
  return null;
}
/** Conversation shows character one trait at a time, the loudest first. */
export function learnNature(c: Ctx, n: Npc): string | null {
  const k = learnPerson(c, n);
  for (const a of [...AXES].sort((x, y) => Math.abs(n.nature[y]) - Math.abs(n.nature[x]))) {
    if (Math.abs(n.nature[a]) < 0.22) break;
    const word = AXIS_WORDS[a][n.nature[a] > 0 ? 1 : 0];
    if (!k.nature.includes(word)) { k.nature.push(word); return word; }
  }
  return null;
}
export const noteOn = (c: Ctx, n: Npc, text: string): void => { const k = learnPerson(c, n); if (!k.notes.includes(text)) { k.notes.push(text); if (k.notes.length > 8) k.notes.shift(); } };

export function learnFaction(c: Ctx, f: Faction): void {
  const p = c.s.truth.pc, d = DOCTRINES[f.doctrine];
  const m = factionMight(c, f), inside = p?.faction?.id === f.id;
  c.s.mind.factions[f.id] = {
    id: f.id, kind: f.kind, name: f.name, creed: d?.creed ?? '', leader: leaderName(c, f), policy: inside || f.prestige > 20 ? POLICY_INFO[f.policy].name : null,
    might: m > 420 ? 'could empty a town' : m > 260 ? 'feared in three counties' : m > 150 ? 'taken seriously' : 'a shadow of something',
    relations: Object.entries(f.relations).filter(([k]) => c.s.truth.factions[k]?.ended === null).map(([k, v]) => ({ name: c.s.truth.factions[k]?.name ?? k, word: v < -60 ? 'blood enemies' : v < -20 ? 'bad blood' : v < 25 ? 'civil' : v < 60 ? 'friendly' : 'allied' })),
    standing: inside && p?.faction ? cap(rankName(f, p.faction.rank)) : 'Outsider', t: c.s.t, gone: f.ended !== null,
  };
}
export function hearRumours(c: Ctx, place: Id, n: number): number {
  let fresh = 0;
  for (const r of heardAt(c, place)) {
    if (fresh >= n) break;
    if (c.s.mind.rumours.some((k) => k.id === r.id)) continue;
    learnRumour(c, r.id, place); fresh++;
  }
  return fresh;
}
export function learnRumour(c: Ctx, id: number, place: Id): void {
  const r = c.s.truth.rumours.find((x) => x.id === id);
  if (!r || c.s.mind.rumours.some((k) => k.id === id)) return;
  c.s.mind.rumours.push({ id, text: retell(c, r, place), t: r.t, place: c.s.truth.settlements[r.place]?.name ?? 'somewhere', at: r.place, tone: r.tone });
  if (c.s.mind.rumours.length > 70) c.s.mind.rumours.splice(0, c.s.mind.rumours.length - 70);
  if (c.s.truth.settlements[r.place]) learnPlace(c, r.place, 'rumoured', 'rumour');
  const f = c.s.truth.factions[r.subject]; if (f) learnFaction(c, f);
  c.s.mind.reign = c.s.truth.realm.reign; c.s.mind.reignSince = c.s.truth.realm.reignYear;
}

/** A bought map: mostly right, drawn by someone who sometimes was not there. */
export function readMap(c: Ctx, kind: 'route-map' | 'realm-map' | 'site-map'): string {
  const p = c.s.truth.pc;
  if (kind === 'realm-map') { c.s.mind.realmMap = 2; c.s.mind.mapRev++; return 'The realm lies open on your knees. Some of these borders are older than the people who died for them.'; }
  const g = rngOf(c.s.seed, 'map', kind, c.s.t, c.s.turn);
  const err = (x: Hex, p0: number): Hex => { if (!g.chance(p0)) return x; const n = g.pick(disc(x, 2)); return c.w.inRegion(n) ? n : x; };
  if (kind === 'route-map') {
    for (const s of Object.values(c.s.truth.settlements)) if (s.kind !== 'sect') { const at = err(s, 0.18); learnPlace(c, s.id, 'rumoured', 'a merchant’s map', same(at, s) ? undefined : at); }
    c.w.region.roads.forEach((r, i) => { if (r.grade !== 'trail') { learnRoad(c, i, 'rumoured'); for (const k of r.path) seeHex(c, parseKey(k), 1); } });
    if (c.s.mind.realmMap === 0) c.s.mind.realmMap = 1;
    return 'Every market and road in the prefecture, in a hurried hand. A note in the margin says: some of this is from memory.';
  }
  const hidden = Object.values(c.s.truth.sites).filter((x) => !c.s.mind.places[x.id] && x.hidden > 0.2);
  const x = hidden.length ? g.pick(hidden) : null;
  if (!x) return 'You turn the scrap over twice. It is a laundry list.';
  learnPlace(c, x.id, 'rumoured', 'a treasure map', err(x, 0.35));
  return p ? `A cross, a crooked pine, and the words “${x.name}”. If the wine stain is a lake, it lies to the ${bearing(p, x)}.` : '';
}

/** What this body notices standing where it stands. Runs after every command. */
export function perceive(c: Ctx): void {
  const p = c.s.truth.pc, mind = c.s.mind;
  if (!p) { mind.self = null; mind.here = null; return; }
  const caps = capsOf(p), at = { q: p.q, r: p.r }, hex = c.w.hex(p.q, p.r);
  if (caps.has('rooted')) {
    const reach = 1 + (p.standing.flora?.realm ?? 0) + Math.floor((p.roots?.nodes.filter((n) => n.held && n.kind === 'mycelium').length ?? 0));
    for (const h of disc(at, Math.min(6, reach))) seeHex(c, h, distance(h, at) <= 1 ? 2 : 1);
  } else {
    const view = hex.terrain === 'peak' ? 4 : hex.terrain === 'mountain' ? 3 : hex.terrain === 'hills' ? 2 : 1;
    for (const h of disc(at, view + (caps.has('scent') ? 1 : 0))) seeHex(c, h, distance(h, at) <= 1 ? 2 : 1);
    seeHex(c, at, 2);
  }
  const town = Object.values(c.s.truth.settlements).find((s) => same(s, at)), site = Object.values(c.s.truth.sites).find((x) => same(x, at) && (mind.places[x.id]?.s === 'seen' || x.hidden <= 0.12));
  for (const s of Object.values(c.s.truth.settlements)) if (distance(s, at) <= 1) learnPlace(c, s.id, 'seen', 'your own eyes');
  if (site) learnPlace(c, site.id, 'seen', 'your own eyes');
  // Walking to where a bad map said something was, and finding nothing there.
  for (const k of Object.values(mind.places)) if (k.s === 'rumoured' && same(k, at) && !same(c.s.truth.settlements[k.id] ?? c.s.truth.sites[k.id] ?? k, at)) { delete mind.places[k.id]; mind.mapRev++; }
  c.w.region.roads.forEach((r, i) => { if (r.path.includes(keyOf(p.q, p.r))) learnRoad(c, i, 'seen'); });
  if (town?.patron) { const f = c.s.truth.factions[town.patron]; if (f && f.ended === null) learnFaction(c, f); }
  for (const f of Object.values(c.s.truth.factions)) if (f.seat === town?.id && f.ended === null || p.faction?.id === f.id) learnFaction(c, f);
  if (town) { mind.reign = c.s.truth.realm.reign; mind.reignSince = c.s.truth.realm.reignYear; }
  mind.here = hereView(c, town ?? null, site ?? null);
  for (const id of mind.here.people) { const n = npc(c, id); if (n) learnPerson(c, n); }
  for (const id of [p.spouse, ...p.kids]) { const n = npc(c, id); if (n && (n.died !== null || n.home === town?.id || !p.severed)) learnPerson(c, n); }
  mind.threads = c.s.truth.threads.filter((t) => t.settled === null && (t.from === lifeId(p.life) || (t.to === lifeId(p.life) && mind.people[t.from])) && !(t.why.startsWith('?')))
    .map((t) => { const mine = t.from === lifeId(p.life), other = mine ? t.to : t.from; return { with: other, name: nameOf(c, other), kind: t.kind, mine, weight: Math.round(t.weight), why: t.why, settled: false }; });
  mind.self = selfView(c);
}
/** People one could walk up to here: kin and acquaintances first, then whoever the town talks about. */
export function presentPeople(c: Ctx, town: Settlement): Npc[] {
  const p = c.s.truth.pc, id = p ? lifeId(p.life) : '';
  return livingAt(c, town.id).filter((n) => ageOf(n, c.s.t) >= 6).sort((a, b) => {
    const rank = (n: Npc): number => (kinWord(c, n) ? 200 : 0) + Math.abs(n.regard[id] ?? 0) * 0.8 + n.fame + (n.job === 'physician' || n.job === 'headman' ? 6 : 0) + (ageOf(n, c.s.t) < 14 ? -12 : 0) + (n.ill ? 5 : 0);
    return rank(b) - rank(a) || (a.id < b.id ? -1 : 1);
  }).slice(0, town.kind === 'city' ? 14 : 11);
}
/** A tree cannot call on anyone. Some months, somebody climbs up. */
function visitors(c: Ctx): Npc[] {
  const p = c.s.truth.pc!, near = Object.values(c.s.truth.settlements).filter((s) => distance(s, p) <= 4).sort((a, b) => distance(a, p) - distance(b, p) || (a.id < b.id ? -1 : 1))[0];
  if (!near) return [];
  const g = rngOf(c.s.seed, 'visitors', p.life, Math.floor(c.s.t / 120)), draw = 0.12 + p.attrs.presence * 0.012;
  return presentPeople(c, near).filter(() => g.chance(draw)).slice(0, 5);
}
function hereView(c: Ctx, town: Settlement | null, site: Site | null): HereView {
  const p = c.s.truth.pc!, caps = capsOf(p), hex = c.w.hex(p.q, p.r), qi = ambient(c, p), feels = caps.has('qisense');
  const trade = town && caps.has('passes-human') && caps.has('hands') && town.kind !== 'hall';
  const market: HereView['market'] = [];
  if (town && trade) {
    if (town.kind === 'sect') { if (feels || p.standing.immortal) for (const id of IMMORTAL_GOODS) market.push({ id, name: ITEMS[id]?.name ?? id, price: Math.max(1, Math.round((ITEMS[id]?.price ?? 1) / 6)), coin: 'stones', about: ITEMS[id]?.about ?? '' }); }
    else {
      const g = rngOf(c.s.seed, 'stall', town.id, Math.floor(c.s.t / 120)), n = town.kind === 'city' ? 12 : town.kind === 'town' ? 9 : 4;
      const herbs = MORTAL_HERBS.filter((h) => g.chance(1.15 - h.rarity)).slice(0, n);
      const goods = TOWN_GOODS.filter((id) => town.kind !== 'village' && (town.kind === 'city' || id !== 'realm-map') || ['wine', 'trap'].includes(id));
      for (const id of [...goods, ...herbs.map((h) => h.id)]) market.push({ id, name: ITEMS[id]?.name ?? id, price: priceOf(town, id), coin: 'silver', about: ITEMS[id]?.about ?? '' });
    }
  }
  const people = (town ? presentPeople(c, town) : caps.has('rooted') ? visitors(c) : []).map((n) => n.id);
  const sus = town?.suspicion ?? 0;
  return {
    q: p.q, r: p.r, terrain: hex.terrain, title: town?.name ?? site?.name ?? cap(TERRAIN_NAMES[hex.terrain]), text: describeHere(c, town, site), settlement: town?.id ?? null, site: site?.id ?? null,
    qi: feels ? qi : null, qiWord: feels ? (qi < 12 ? 'dead' : qi < 24 ? 'thin' : qi < 40 ? 'steady' : qi < 58 ? 'rich' : 'dense enough to taste') : null,
    people, market, sellMul: town ? 0.45 + (p.skills.trade ?? 0) / 260 : 0, graves: c.s.truth.graves.filter((x) => same(x, p)).map((x) => x.text),
    suspicion: caps.has('moonfed') && town ? (sus < 15 ? 'Nobody is thinking about foxes' : sus < 40 ? 'Someone has counted the chickens' : sus < 70 ? 'Dogs have been let out at night' : 'They have sent for an exorcist') : null,
  };
}
function selfView(c: Ctx): SelfView {
  const p = c.s.truth.pc!, sp = SPECIES[p.species], caps = capsOf(p), age = pcAge(c, p), track = Object.keys(p.standing) as TrackId[];
  const ageFrac = age / Math.max(1, sp.span[1]);
  const f = p.faction ? c.s.truth.factions[p.faction.id] : null;
  const fox = p.standing.yaoguai;
  return {
    name: `${p.family} ${p.given}`.trim(), species: p.species, speciesName: sp.name, origin: ORIGINS[p.origin]?.name ?? p.origin, sex: p.sex, age, occupation: p.occupation, epithet: p.epithet,
    ageWord: caps.has('mortal-frame') ? (age < 20 ? 'young' : age < 40 ? 'in your prime' : age < 55 ? 'middle-aged' : age < 70 ? 'old' : 'very old') : ageFrac < 0.4 ? 'young for your kind' : ageFrac < 1 ? 'full-grown' : 'older than your kind should be',
    caps: [...caps], attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, Math.round(v)])) as SelfView['attrs'], hp: Math.round(p.hp), hpMax: hpMax(p), force: Math.round(p.force), forceMax: forceMax(p), forceName: forceName(p),
    fed: Math.round(p.fed), fedName: caps.has('needs-water') ? 'Water' : 'Fed', mood: Math.round(p.mood), silver: p.silver, stones: p.stones,
    tracks: track.map((id) => {
      const s = p.standing[id]!, r = realmOf(id, s.realm), next = TRACKS[id].realms[s.realm + 1], wall = wallOdds(c, p, id);
      const thin = id !== 'martial' && ambient(c, p) < r.qi;
      return { id, name: TRACKS[id].name, standing: standingName(id, s), realm: r.name, gloss: r.gloss, prog: s.prog, wall: s.prog >= 1, next: next?.name ?? null, note: s.prog >= 1 ? wall.blocked ?? `The wall ahead feels like ${wall.word}.` : thin ? 'The qi here is too thin to advance.' : null };
    }),
    might: Math.round(mightOf(p)), root: p.rootKnown ? (p.root === 0 ? 'No spirit root' : ['', 'Muddy root of five elements', 'Mixed root of four elements', 'True root of three elements', 'Clear root of two elements', 'Heavenly root of one element'][p.root] ?? '') : null,
    severed: p.severed, tox: Math.round(p.tox), demon: Math.round(p.demon),
    skills: (Object.keys(SKILLS) as SkillId[]).filter((k) => (p.skills[k] ?? 0) > 0).map((k) => ({ id: k, name: SKILLS[k].name, level: Math.floor(p.skills[k] ?? 0), word: skillWord(p.skills[k] ?? 0), about: SKILLS[k].about, world: SKILLS[k].world })),
    arts: p.arts.map((a) => ({ id: a.art.id, name: a.art.name, about: artAbout(a.art), mastery: Math.round(a.mastery) })),
    injuries: p.injuries.map((i) => ({ name: i.name, severity: Math.round(i.severity * 100) / 100, about: i.part === 'meridian' ? 'Slows practice and weakens every blow.' : i.part === 'foundation' ? 'Mends slowly, if at all.' : i.part === 'poison' ? 'Costs health each month until cured.' : 'Heals with rest.' })),
    items: Object.entries(p.items).filter(([, n]) => n > 0).map(([id, n]) => ({ id, name: ITEMS[id]?.name ?? id, n, about: ITEMS[id]?.about ?? '', kind: ITEMS[id]?.kind ?? 'goods' })),
    relics: Object.values(c.s.truth.relics).filter((r) => r.loc.at === 'pc').map((r) => ({ id: r.id, name: r.name, about: r.about, history: r.maker === lifeId(p.life) ? r.history : r.history.slice(0, 1) })),
    faction: f && p.faction ? { id: f.id, name: f.name, rank: rankName(f, p.faction.rank), merit: Math.round(p.faction.merit), need: p.faction.rank < 3 ? promotionNeed(p.faction.rank) : null } : null,
    spouse: p.spouse && npc(c, p.spouse) ? npcName(npc(c, p.spouse) as Npc) : null, kids: p.kids.map((k) => npc(c, k)).filter((k): k is Npc => !!k).map(npcName), guise: p.guise ? pcName(c) : null,
    ambition: { name: AMBITIONS[p.ambition]?.name ?? '', about: AMBITIONS[p.ambition]?.about ?? '', done: p.ambitionDone !== null, progress: ambitionProgress(c, p) },
    fame: Math.round(p.fame), infamy: Math.round(p.infamy), tally: { ...p.tally }, home: p.home ? homeName(c, p.home) : null, tails: fox ? realmOf('yaoguai', fox.realm).tails ?? 1 : null,
    roots: p.roots ? {
      nodes: p.roots.nodes.filter((n) => n.known).map((n) => ({ id: n.id, x: n.x, y: n.y, kind: n.kind, held: n.held, reach: !n.held && n.links.some((l) => p.roots?.nodes[l]?.held), left: Math.round(n.left * 100) / 100 })),
      links: p.roots.nodes.flatMap((n) => n.links.filter((l) => l > n.id && n.known && p.roots?.nodes[l]?.known).map((l): [number, number] => [n.id, l])), thread: Math.floor(p.roots.thread * 10) / 10,
    } : null,
  };
}
export const promotionNeed = (rank: number): number => [30, 70, 140, 260, 9999][rank] ?? 9999;
function homeName(c: Ctx, k: string): string {
  const h = parseKey(k), t = Object.values(c.s.truth.settlements).find((s) => same(s, h)), x = Object.values(c.s.truth.sites).find((s) => same(s, h));
  return t?.name ?? x?.name ?? `a place in the ${TERRAIN_NAMES[c.w.hex(h.q, h.r).terrain]}`;
}
export const yearsAgo = (c: Ctx, t: number): string => { const y = Math.floor((c.s.t - t) / YEAR); return y < 1 ? 'this year' : y === 1 ? 'last year' : `${words(y)} years ago`; };
export { deltaAt, neighbours, clamp };
