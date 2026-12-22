import { clamp } from '../kernel/dmath.ts';
import { DAY, isNight, moment } from '../kernel/time.ts';
import type { Hex } from '../kernel/hex.ts';
import { distance, keyOf, same } from '../kernel/hex.ts';
import { HERBS } from '../data/herbs.ts';
import type { TerrainTag } from '../data/herbs.ts';
import type { Terrain } from '../world/region.ts';
import { CROSSING, TERRAIN_NAMES, findPath, travelCost } from '../world/region.ts';
import type { Ctx } from '../sim/ctx.ts';
import { deltaAt, mutateHex, qiAt, roll, say, townAt } from '../sim/ctx.ts';
import type { CharacterKnowledge, PlayerBody, Site } from '../sim/state.ts';
import { foeOf, openBattle } from '../combat/battle.ts';
import { learnPlace, perceive, seeHex } from '../mind/perceive.ts';
import { weave } from '../prose/grammar.ts';
import { spreadMemory } from '../samsara/memory.ts';
import { capsOf, give, learn, me, skill } from './body.ts';
import { isDying, pass } from './time.ts';
import { rollStorylet } from './storylets/index.ts';

/** Watches this body expects a hex to take, going by what it knows. Blank paper is guessed at. */
export function expected(mind: CharacterKnowledge, trailwise: boolean, k: string): number {
  const h = mind.hexes[k];
  if (!h) return 3.4;
  const base = h.road ? 1 : CROSSING[h.terrain];
  return trailwise && !h.road && base < 90 ? Math.max(1, base * 0.6) : base;
}
export const planRoute = (mind: CharacterKnowledge, trailwise: boolean, from: Hex, to: Hex): { path: string[]; watches: number } | null => {
  if (same(from, to) || distance(from, to) > 60) return null;
  const path = findPath((k) => expected(mind, trailwise, k), from, to);
  return path ? { path, watches: Math.round(path.slice(1).reduce((a, k) => a + expected(mind, trailwise, k), 0)) } : null;
};
/** An avatar cannot outwalk its own roots. */
export const leash = (p: PlayerBody): number => (p.roots ? 2 + Math.floor((p.roots.nodes.filter((n) => n.held).length) / 6) : 999);

export function travel(c: Ctx, to: Hex): void {
  const p = me(c), caps = capsOf(p), trail = caps.has('trailwise');
  const route = planRoute(c.s.mind, trail, p, to);
  if (!route) { say(c, 'classical', 'You cannot see a way there.'); return; }
  const from = { q: p.q, r: p.r }, t0 = c.s.t;
  let steps = 0, stopped = '';
  for (const k of route.path.slice(1)) {
    const [q, r] = k.split(',').map(Number) as [number, number];
    if (!c.w.inRegion({ q, r })) { stopped = 'The boundary stele stands here, and a customs post, and a man with a ledger. Beyond this prefecture you have no papers and no road.'; break; }
    const hex = c.w.hex(q, r);
    if (CROSSING[hex.terrain] >= 90) { seeHex(c, hex, 2); stopped = `The way is ${TERRAIN_NAMES[hex.terrain]}. Nobody mentioned that.`; break; }
    if (p.home && caps.has('avatar') && p.roots) { const [hq, hr] = p.home.split(',').map(Number) as [number, number]; if (distance({ q, r }, { q: hq, r: hr }) > leash(p)) { stopped = 'The thread between you and the trunk goes thin, then painful. You are at the end of yourself.'; break; } }
    let cost = travelCost(hex);
    if (trail) cost = hex.road ? 1 : Math.max(1, Math.round(cost * 0.6));
    if (isNight(c.s.t) && !caps.has('nightsight')) cost += 1;
    if (p.injuries.some((i) => i.part === 'bone' && i.severity > 0.5)) cost += 1;
    p.q = q; p.r = r; steps++;
    pass(c, cost, 0.25);
    if (!c.s.truth.pc || isDying(c)) return;
    perceive(c);
    if (danger(c, steps) || c.s.scene) break;
  }
  if (!c.s.truth.pc) return;
  const town = townAt(c, p.q, p.r), days = Math.max(1, Math.round((c.s.t - t0) / DAY)), g = roll(c, 'arrive');
  p.fed = clamp(p.fed - (caps.has('needs-prey') ? 0 : 0.5) * days, 0, 100);
  if (steps) {
    const how = days <= 1 ? '{Less than a day.|You are there before the light goes.}' : `{${days} days on the road.|${days} days, most of them uphill.|${days} days. Your shoes have opinions.}`;
    say(c, 'classical', weave(g, `${days > 2 ? `{Dust, a borrowed fire, somebody’s barking dog.|You walk behind a salt cart and then in front of one.|Rain once, and a shared umbrella, and no names.} ` : ''}${how} ${town ? `[[${town.id}|${town.name}]].` : ''}`));
  }
  if (stopped) say(c, 'classical', stopped);
  if (!same(from, p)) arrive(c);
}
/** Everything that happens because a body is now standing somewhere. */
export function arrive(c: Ctx): void {
  const p = me(c), town = townAt(c, p.q, p.r), site = Object.values(c.s.truth.sites).find((x) => same(x, p));
  perceive(c);
  spreadMemory(c, [keyOf(p.q, p.r), ...(town ? [town.id, ...(town.patron ? [town.patron] : [])] : []), ...(site ? [site.id] : [])]);
  const grave = c.s.truth.graves.find((g) => same(g, p) && g.who.startsWith('life:'));
  if (grave) spreadMemory(c, [grave.who], 6);
}
function danger(c: Ctx, step: number): boolean {
  const p = me(c), hex = c.w.hex(p.q, p.r), g = roll(c, 'road', step), caps = capsOf(p);
  if (townAt(c, p.q, p.r)) return false;
  const near = Object.values(c.s.truth.settlements).sort((a, b) => distance(a, p) - distance(b, p) || (a.id < b.id ? -1 : 1))[0], order = near?.order ?? 0.5;
  const camp = Object.values(c.s.truth.sites).find((x) => x.kind === 'camp' && x.spent < 0.5 && distance(x, p) <= 4), lair = Object.values(c.s.truth.sites).find((x) => x.kind === 'lair' && x.spent < 0.5 && distance(x, p) <= 3);
  const beast = (caps.has('beast-shaped') ? 0.012 : 0.02) * (hex.terrain === 'forest' || hex.terrain === 'mountain' || hex.terrain === 'bamboo' ? 1.8 : 0.6) + (lair ? 0.03 : 0);
  const bandit = caps.has('passes-human') ? (1 - order) * 0.035 + (camp ? 0.035 : 0) : 0;
  const u = g.next();
  if (u < beast) {
    const tough = 8 + hex.elev * 14 + qiAt(c, hex) * 0.28 + g.range(0, 10);
    openBattle(c, foeOf(g, 'beast', g.pick(['a grey wolf with one ear', 'a boar, old and offended', 'a leopard the colour of dusk', 'a bear down early from the snow', 'a white-browed ape']), Math.round(tough)), 'hunt', '{The birds have stopped.|There is a smell, and then there is the thing that owns it.} $foe {is standing in the road as if it had paid for it|has been walking beside you for some time}.');
    return true;
  }
  if (u < beast + bandit) {
    openBattle(c, foeOf(g, 'band', g.pick(['four men with one good sword between them', 'a man in a monk’s robe, and his congregation', 'three brothers and a rope']), g.range(9, 22) + (camp ? 5 : 0)), 'robbery', '{“This road was built by our ancestors,” someone explains.|A tree is lying across the road, freshly cut.} It is $foe.');
    return true;
  }
  if (step % 3 === 0) return rollStorylet(c, 'road', 0.12);
  return false;
}

const TAGS: Partial<Record<Terrain, TerrainTag[]>> = { plain: ['plain'], farmland: ['plain'], forest: ['forest'], bamboo: ['bamboo', 'forest'], hills: ['hills'], mountain: ['mountain'], peak: ['mountain'], marsh: ['marsh'], steppe: ['steppe'], desert: ['steppe'] };
/** What could grow here, now. Used by the body looking for it, not shown to anyone who is not. */
export function forage(c: Ctx): void {
  const p = me(c), hex = c.w.hex(p.q, p.r), g = roll(c, 'forage'), caps = capsOf(p), site = Object.values(c.s.truth.sites).find((x) => same(x, p));
  const tags = new Set<TerrainTag>(TAGS[hex.terrain] ?? []); if (hex.river) tags.add('river'); if (site?.kind === 'battlefield') tags.add('grave'); if (site?.kind === 'valley') { tags.add('hills'); tags.add('forest'); tags.add('mountain'); }
  const picked = deltaAt(c, p.q, p.r)?.foraged, tired = picked !== undefined && c.s.t - picked < 30 * DAY ? 0.45 : 1, season = ['spring', 'summer', 'autumn', 'winter'].indexOf(moment(c.s.t).season), qi = qiAt(c, hex), lore = skill(p, 'herbs');
  pass(c, DAY, 0.3); if (!c.s.truth.pc || isDying(c)) return;
  const found: string[] = [];
  for (const h of Object.values(HERBS)) {
    if (!h.where.some((w) => tags.has(w))) continue;
    if (h.kind === 'spirit' && (qi < h.minQi || !caps.has('qisense') && lore < 25)) continue;
    const odds = (1 - h.rarity) * (h.seasons.includes(season) ? 0.6 : 0.12) * (0.45 + lore / 90) * tired * (site?.kind === 'valley' ? 1.7 : 1) * (h.kind === 'spirit' ? 0.75 + qi / 90 : 1);
    if (g.chance(clamp(odds, 0, 0.9))) found.push(h.id);
  }
  const take = g.shuffle(found).slice(0, 3 + (site?.kind === 'valley' ? 2 : 0));
  for (const id of take) give(p, id, HERBS[id]?.kind === 'herb' ? g.range(1, 2) : 1);
  learn(c, p, 'herbs', 1.1);
  mutateHex(c, p.q, p.r, (d) => { d.foraged = c.s.t; });
  say(c, 'ledger', take.length ? `A day with your eyes on the ground. ${take.map((id) => HERBS[id]?.name).join(', ')}.` : weave(g, 'A day with your eyes on the ground. {Burrs.|Somebody has been here first, and was thorough.|You find a very good stick.}'));
}
/** Look for what is not on the road: hidden sites here, or a sign of one nearby. */
export function search(c: Ctx): void {
  const p = me(c), g = roll(c, 'search'), caps = capsOf(p);
  pass(c, DAY, 0.3); if (!c.s.truth.pc || isDying(c)) return;
  const eye = 0.3 + (p.attrs.insight - 8) * 0.03 + (caps.has('scent') ? 0.15 : 0) + (caps.has('qisense') ? 0.1 : 0) + skill(p, 'herbs') / 300;
  const here = Object.values(c.s.truth.sites).find((x) => same(x, p) && c.s.mind.places[x.id]?.s !== 'seen');
  if (here && g.chance(clamp(eye + 0.35 - here.hidden * 0.35, 0.12, 0.95))) { learnPlace(c, here.id, 'seen', 'your own search'); say(c, 'classical', `You find it by {sitting down to give up|leaning on it|following a lizard}. [[${here.id}|${here.name}]].`.replace(/\{([^}|]+)\|([^}|]+)\|([^}|]+)\}/, (_m, a: string, b: string, d: string) => g.pick([a, b, d]))); spreadMemory(c, [here.id]); return; }
  const near = Object.values(c.s.truth.sites).filter((x) => !c.s.mind.places[x.id] && distance(x, p) <= 3 && distance(x, p) > 0);
  if (near.length && g.chance(eye)) { const x = g.pick(near) as Site; learnPlace(c, x.id, 'rumoured', 'signs on the ground'); say(c, 'classical', `Not here. But there are signs: ${g.pick(['old steps cut in rock, going away', 'a line of stones set by hand', 'water that is warmer than it should be', 'trees that all lean the same way'])}. You mark a place on the map in your head.`); return; }
  say(c, 'classical', weave(g, 'You look {under things|behind things|at the same rock from both sides}. {Whatever is here is better at this than you are.|There may be nothing. There may be something very good at being nothing.}'));
}
