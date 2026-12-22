/** Dying, what it leaves lying about, and what comes back. */
import { clamp } from '../kernel/dmath.ts';
import { distance } from '../kernel/hex.ts';
import { rngOf } from '../kernel/rng.ts';
import { ordinal, words } from '../kernel/time.ts';
import { AMBITIONS, ORIGINS } from '../data/origins.ts';
import { standingName } from '../data/ladders.ts';
import type { TrackId } from '../data/ladders.ts';
import type { SpeciesId } from '../data/species.ts';
import { SPECIES } from '../data/species.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, annal, freshId, living, mutateHex, npc, reignYear, townAt } from '../sim/ctx.ts';
import { emptyMind } from '../sim/genesis.ts';
import { sway } from '../sim/karma.ts';
import { spread } from '../sim/rumour.ts';
import type { Id, Latent, LatentKind, Npc, PastLife, Pending, PlayerBody, Vessel } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { weave } from '../prose/grammar.ts';
import type { LifeSpec } from '../play/spec.ts';
import { ambitionsFor } from '../play/spec.ts';
import { newLife, startAt, suggestName } from '../play/birth.ts';
import { mainTrack, me, pcAge } from '../play/body.ts';
import { passWithout } from '../play/time.ts';
import { makeLatents } from './memory.ts';

const nameOf = (p: PlayerBody): string => `${p.family} ${p.given}`.trim();
const ENDINGS: readonly [RegExp, string][] = [
  [/old age/, '{It is an afternoon.|It is just before light.} {You had been about to say something.|You are listening to someone in the next room look for the good scissors.} There is a breath, and you wait for the one after it, with some interest.'],
  [/hollow heart/, 'It has been empty in the middle for a long time. {An owl has lived there, and its daughters.|Children used to stand up in it.} On a windless morning, without any fuss, you lie down.'],
  [/axe/, 'So that is what the sky looks like from *here*. {They count your rings, aloud. They lose count, and argue.|One of them pats the stump, and does not know that he has done it.}'],
  [/hunger|drought/, 'It stops hurting some time before the end. {You think about soup, in detail.|You think about rain, and what you would do with it.} Nobody is to blame, which is the worst of it.'],
  [/poison/, 'It has got to where it was going. {The ceiling is very clear.|You can taste each of your teeth.} It turns out that you had been holding someone’s hand, or a table.'],
  [/furnace/, 'A very great light, and for the length of it you understand exactly what you did wrong.'],
  [/hand of|teeth/, 'It is much quicker than the stories, and there is no speech in it. {You see your own hat, some way off.|You hear someone running. You do not know in which direction.}'],
  [/.*/, 'The lamp does not go out. It goes *small*. {You watch it with great attention.|It is still there. It is only that there is a good deal of dark in front of it.}'],
];

/** The page that comes up when somebody has died. What you hold on to is the last thing you choose. */
export function deathScene(c: Ctx, cause: string): void {
  const p = me(c), g = rngOf(c.s.seed, 'death', p.life), latents = makeLatents(c, p), has = (...k: LatentKind[]): boolean => latents.some((l) => k.includes(l.kind));
  c.s.truth.nextId -= latents.length; // A preview only; passOver makes them for keeps.
  const near = close(c, p), age = pcAge(c, p), line = ENDINGS.find(([re]) => re.test(cause))![1];
  c.s.scene = {
    kind: 'death', register: 'mythic', title: `${nameOf(p) || 'It'} ${p.species === 'human' ? `died of ${cause}, aged ${age}` : `came to an end, after ${words(age)} years`}`,
    body: [weave(g, line), near.length ? `${near.slice(0, 3).map((n) => link(n.id, npcName(n))).join(', ')} ${near.length === 1 ? 'is' : 'are'} there, or on the way.` : 'There is nobody else in the room, if it is a room.', 'Then there is a road, white, with no dust on it, and a great many people walking, none of them looking to the side. At a stall an old woman is ladling something out of a pot. It smells of every kitchen you have ever been in. *Drink*, she says. *It is only a little.* You find that you still have something in your hand.'],
    choices: [
      ...(has('person') ? [{ id: 'face', label: 'Hold on to a face', hint: 'You will know someone, next time, sooner than you should.', mood: 'warm' as const }] : []),
      ...(has('skill', 'art', 'secret') ? [{ id: 'hands', label: 'Hold on to what your hands know', hint: 'Skill lies nearer the surface.' }] : []),
      { id: 'road', label: 'Hold on to the way home', hint: 'Places will call to you.' },
      { id: 'drink', label: 'Drink all of it', hint: 'Heart-demons and guilt go with it. So, nearly, does everything.', mood: 'grave' },
    ],
  };
}
const close = (c: Ctx, p: PlayerBody): Npc[] => { const id = lifeId(p.life); return living(c).filter((n) => n.id === p.spouse || p.kids.includes(n.id) || (n.regard[id] ?? 0) >= 40).sort((a, b) => Number(b.id === p.spouse) - Number(a.id === p.spouse) || (b.regard[id] ?? 0) - (a.regard[id] ?? 0) || (a.id < b.id ? -1 : 1)); };

/** Write the life down, scatter what it owned, bury the rest of it in the soul, and let the world go on without it. */
export function passOver(c: Ctx, cause: string, hold: string, progress?: (done: number) => void): void {
  const p = me(c), id = lifeId(p.life), soul = c.s.truth.soul, town = townAt(c, p.q, p.r) ?? null, mourners = close(c, p), g = rngOf(c.s.seed, 'passing', p.life);
  const latents = makeLatents(c, p), eased: Record<string, LatentKind[]> = { face: ['person', 'grudge'], hands: ['skill', 'art', 'secret'], road: ['place', 'work', 'relic'] };
  for (const l of latents) { if (eased[hold]?.includes(l.kind)) l.depth = Math.max(2, l.depth - 12); if (hold === 'drink') l.depth += 14; }
  if (hold === 'drink') { soul.sin *= 0.5; soul.strength += 4; }
  for (const l of latents) l.anchors.push(...extraAnchors(l));
  soul.latents = [...soul.latents.filter((l) => l.depth < 60).slice(-24), ...latents];
  soul.strength = Math.round((soul.strength + 2 + pcAge(c, p) / 40) * 100) / 100;

  // What was carried is now somebody's.
  const heirlooms: string[] = [], heir = mourners.find((n) => p.kids.includes(n.id)) ?? mourners[0];
  for (const r of Object.values(c.s.truth.relics)) if (r.loc.at === 'pc') { r.loc = heir && g.chance(0.7) ? { at: 'npc', id: heir.id } : town ? { at: 'town', id: town.id } : { at: 'hex', q: p.q, r: p.r }; r.history.push(`Left behind by ${nameOf(p) || 'a fox'}.`); heirlooms.push(`${r.name}, ${r.loc.at === 'npc' && heir ? `kept by ${npcName(heir)}` : r.loc.at === 'town' ? `sold in ${town?.name}` : 'still where you fell'}`); }
  if ((p.items.sword ?? 0) > 0 && p.fame >= 10) { const rid = `i${freshId(c)}`; c.s.truth.relics[rid] = { id: rid, kind: 'sword', name: `${p.given}’s Sword`, about: 'An ordinary sword that somebody took good care of.', might: 3, art: null, teaches: null, loc: heir ? { at: 'npc', id: heir.id } : { at: 'hex', q: p.q, r: p.r }, maker: id, history: [`Carried by ${nameOf(p)}.`] }; heirlooms.push(`A sword${heir ? `, hung on ${npcName(heir)}’s wall` : ''}`); soul.latents.push({ id: `m${freshId(c)}`, life: p.life, stage: 0, kind: 'relic', title: `${p.given}’s Sword`, anchors: [rid], depth: 6, fragment: 'Your hand closes on the hilt, and the hilt is already the shape of your hand.', truth: `It was yours. It pulls to the left. ${nameOf(p)} meant to have that seen to.`, grant: p.arts[0] ? { art: p.arts[0].art } : {} }); }
  if (heir) heir.wealth += p.silver;
  for (const n of mourners) { sway(c, n.id, id, 6); if (n.id === p.spouse) n.spouse = null; }
  for (const n of Object.values(c.s.truth.npcs)) if (n.spouse === id) n.spouse = null;
  for (const f of Object.values(c.s.truth.factions)) if (f.leader === id) f.leader = null;
  const text = `${nameOf(p) || 'A fox'}, ${p.species === 'human' ? `${words(pcAge(c, p))} years` : SPECIES[p.species].name.toLowerCase()}. ${epitaph(p)}`;
  c.s.truth.graves.push({ id: `g${freshId(c)}`, q: p.q, r: p.r, who: id, name: nameOf(p) || 'A fox', t: c.s.t, text });
  mutateHex(c, p.q, p.r, (d) => { if (p.species === 'spirit-plant') d.felled = c.s.t; d.corpse = (d.corpse ?? 0) + 1; d.qi = clamp((d.qi ?? 0) + (p.standing[mainTrack(p)]?.realm ?? 0) * 3, -30, 40); });
  if (town && p.fame + p.infamy > 6) spread(c, { kind: 'death', subject: id, place: town.id, tone: p.infamy > p.fame ? 'ill' : 'good', weight: p.fame > 30 ? 3 : 2, text: `${link(id, nameOf(p))} is dead of ${cause}. ${p.infamy > p.fame ? 'Nobody shut the wine shop' : 'They shut the market for a morning'}` });
  annal(c, `${nameOf(p) || 'A nameless fox'} died of ${cause}, aged ${pcAge(c, p)}`);
  c.s.archive.lives.push(record(c, p, cause, mourners, heirlooms));

  // The interval. Heavy souls sink; clear ones are quick to turn round.
  const karma = soul.merit - soul.sin, years = Math.round(clamp(g.range(3, 26) - karma / 30 + (p.standing.immortal ? 14 : 0) + p.demon / 8, 2, 70));
  c.s.truth.pc = null; c.s.truth.pending = null; c.s.scene = null; c.s.mind = emptyMind(); c.s.feed = c.s.feed.slice(-12);
  passWithout(c, years * 12, progress);
  offerVessels(c, years, p.life);
}
const extraAnchors = (l: Latent): Id[] => (l.kind === 'skill' && l.grant.skill?.id === 'herbs' ? ['tag:medicine'] : l.kind === 'place' ? ['tag:tree'] : []);
function epitaph(p: PlayerBody): string {
  const T = p.tally;
  if (p.flags['became-master']) return 'The chair kept the shape.';
  if (p.ambitionDone !== null) return 'It was done, and there was time left over.';
  if (T.healed >= 40) return `${words(T.healed).replace(/^./, (s) => s.toUpperCase())} people walked behind the coffin who had not expected to be able to walk.`;
  if (T.worship >= 20) return 'They left the stump, and the roof over it.';
  if (T.killed >= 5) return 'The crows were sorry.';
  if (p.kids.length >= 3) return 'The children argued about the wording, and this is what is left.';
  if (T.sheltered >= 20) return 'It was a good place to stand in the rain.';
  if (p.severed) return 'Nobody below had seen that face for a very long time.';
  if (p.infamy > 25) return 'The mason was paid in advance.';
  return 'Nothing much was said, and it was meant.';
}
function record(c: Ctx, p: PlayerBody, cause: string, mourners: Npc[], heirlooms: string[]): PastLife {
  const T = p.tally, best = (Object.keys(p.standing) as TrackId[]).map((k) => standingName(k, p.standing[k]!)), row = (label: string, value: string | number, show = true) => (show ? [{ label, value: String(value) }] : []);
  return {
    life: p.life, name: nameOf(p) || 'A fox without a name', species: p.species, origin: ORIGINS[p.origin]?.name ?? '', born: p.born, died: c.s.t, age: pcAge(c, p), cause, epithet: p.epithet, summit: best.join('; '), epitaph: [epitaph(p)], milestones: p.milestones.slice(-40),
    ledger: [...row('Healed', T.healed, T.healed > 0), ...row('Lost in your care', T.lost, T.lost > 0), ...row('Fights', T.duels, T.duels > 0), ...row('Killed', T.killed, T.killed > 0), ...row('Spared', T.spared, T.spared > 0), ...row('Pills brewed', T.brewed, T.brewed > 0), ...row('Taught', T.taught, T.taught > 0), ...row('Sheltered', T.sheltered, T.sheltered > 0), ...row('Prayers', T.worship, T.worship > 0), ...row('Children', p.kids.length, p.kids.length > 0), ...row('Silver at the end', p.silver, p.species === 'human')],
    ambition: { name: AMBITIONS[p.ambition]?.name ?? '', done: p.ambitionDone !== null }, mourners: mourners.slice(0, 6).map(npcName), heirlooms, grave: { q: p.q, r: p.r }, place: c.s.mind.here?.title ?? '',
  };
}

const OMENS: Record<string, string> = {
  peasant: 'A hoe leaning on a door', apprentice: 'Nine points of light in a row', scholar: 'A seal, broken across', escort: 'A sword, wrapped in sacking', cripple: 'A knot', prodigy: 'Snow, falling upward', denborn: 'A warm place, the size of a bowl', shrinefox: 'Incense, and somebody laughing behind it', hunted: 'Reeds', cliffpine: 'A crack in a rock, with wind in it', wellpeach: 'A bucket going down', gravecypress: 'Many people, all lying the same way',
};
/** Three doors, one of each kind. Better karma opens better houses; none of them is a punishment. */
function offerVessels(c: Ctx, years: number, last: number): void {
  const soul = c.s.truth.soul, karma = soul.merit - soul.sin, g = rngOf(c.s.seed, 'vessels', last), old = `life:${last}`, vessels: Vessel[] = [];
  const grave = c.s.truth.graves.find((x) => x.who === old);
  for (const species of ['human', 'huli-jing', 'spirit-plant'] as SpeciesId[]) {
    const pool = Object.values(ORIGINS).filter((o) => o.species === species);
    const origin = g.weighted(pool, (o) => ({ peasant: 3, apprentice: karma > 0 ? 3 : 1, scholar: 2, escort: karma < 0 ? 3 : 1.5, cripple: karma < 0 ? 2.5 : 1, prodigy: clamp(0.4 + soul.strength / 14 + karma / 40, 0.2, 4), denborn: 3, shrinefox: karma > 0 ? 3 : 1, hunted: karma < 0 ? 3 : 1, cliffpine: 2, wellpeach: karma > 0 ? 3 : 1, gravecypress: karma < 0 ? 3 : 1 })[o.id] ?? 1) ?? pool[0]!;
    const sex = g.chance(0.5) ? 'f' as const : 'm' as const, name = suggestName(c.s.seed, species, sex, last * 10 + 1);
    // Blood calls to its own, sometimes: a door in a house you built.
    const mother = species === 'human' && origin.start === 'village' || species === 'human' && g.chance(0.5) ? kin(c, last) : undefined;
    let at = mother ? c.s.truth.settlements[mother.home] ?? startAt(c, origin.id, g) : startAt(c, origin.id, g);
    if (!mother && grave && species !== 'human' && g.chance(0.35)) { const near = Object.values(c.s.truth.sites).filter((x) => (species === 'spirit-plant' ? ['cliff', 'grove', 'battlefield'] : ['den', 'shrine']).includes(x.kind)).sort((a, b) => distance(a, grave) - distance(b, grave) || (a.id < b.id ? -1 : 1))[0]; if (near) at = { ...near, town: null, site: near }; }
    const spot = Object.values(c.s.truth.settlements).find((s) => s.q === at.q && s.r === at.r)?.name ?? Object.values(c.s.truth.sites).find((s) => s.q === at.q && s.r === at.r)?.name ?? 'a hillside';
    vessels.push({ species, origin: origin.id, family: mother ? npc(c, mother.spouse)?.family ?? mother.family : name.family, given: name.given, sex, q: at.q, r: at.r, mother: mother?.id ?? null, omen: OMENS[origin.id] ?? 'A light', text: `${mother ? `In ${spot}, in a house where they still use your bowl.` : `At ${spot}.`} ${origin.blurb}` });
  }
  c.s.truth.pending = { kind: 'samsara', vessels, years, picked: null };
  samsaraScene(c);
}
/** A living woman of the last life’s blood, of an age to have a child. */
function kin(c: Ctx, last: number): Npc | undefined {
  const id = `life:${last}`, seen = new Set<Id>(), queue = Object.values(c.s.truth.threads).filter((t) => t.kind === 'love' && t.to === id).map((t) => t.from), kids = Object.values(c.s.truth.npcs).filter((n) => (n.regard[id] ?? 0) >= 60).map((n) => n.id);
  for (const k of [...queue, ...kids]) if (!seen.has(k)) seen.add(k);
  const line = [...seen].flatMap((k) => { const n = npc(c, k); return n ? [n, ...n.kids.map((x) => npc(c, x)), ...n.kids.flatMap((x) => npc(c, x)?.kids.map((y) => npc(c, y)) ?? [])] : []; }).filter((n): n is Npc => !!n);
  return line.find((n) => n.died === null && n.sex === 'f' && !n.immortal && ageOf(n, c.s.t) >= 18 && ageOf(n, c.s.t) <= 40 && !!c.s.truth.settlements[n.home] && !n.faction);
}
export function samsaraScene(c: Ctx): void {
  const s = c.s.truth.pending; if (s?.kind !== 'samsara') return;
  const v = s.picked === null ? null : s.vessels[s.picked]!, panel = { kind: 'samsara' as const, years: s.years, picked: s.picked, vessels: s.vessels.map((x) => ({ species: x.species, name: `${x.family} ${x.given}`.trim(), origin: ORIGINS[x.origin]?.name ?? '', text: x.text, omen: x.omen })) };
  c.s.scene = v
    ? { kind: 'samsara', register: 'mythic', title: 'Something to want', body: [`${panel.vessels[s.picked!]!.omen}. You are getting smaller, or it is getting nearer. There is a warmth, and somebody else’s heart, going like a drum in another house.`, 'Before the door shuts you may take one thing through. It is not a memory. It is only a direction.'], panel, choices: [...ambitionsFor(v.origin).map((a) => ({ id: `want:${a.id}`, label: a.name, hint: a.about })), { id: 'back', label: 'Look at the other doors' }] }
    : { kind: 'samsara', register: 'mythic', title: 'The wheel', body: [`${s.years === 1 ? 'A year has' : `${words(s.years).replace(/^./, (x) => x.toUpperCase())} years have`} gone by, down there. It is the ${ordinal(reignYear(c))} year of ${c.s.truth.realm.reign}, or somebody says that it is. You are not anyone. It is very restful, and you are beginning to be tired of it.`, 'Three lights, a long way below, each about the size of a seed. You can lean toward one.'], panel, choices: s.vessels.map((x, i) => ({ id: `v${i}`, label: `${ORIGINS[x.origin]?.name ?? ''}`, hint: x.omen })) };
}
export function choose(c: Ctx, s: Extract<Pending, { kind: 'samsara' }>, id: string, progress?: (done: number) => void): void {
  if (id === 'back') { s.picked = null; samsaraScene(c); return; }
  if (/^v\d$/.test(id)) { s.picked = Number(id.slice(1)); samsaraScene(c); return; }
  const v = s.vessels[s.picked ?? -1], want = id.slice(5); if (!v) return;
  const spec: LifeSpec = { species: v.species, origin: v.origin, family: v.family, given: v.given, sex: v.sex, ambition: want, bonus: { insight: 1, will: 1 } };
  c.s.truth.pending = null; c.s.scene = null; c.s.feed = [];
  const mother = npc(c, v.mother);
  passWithout(c, SPECIES[v.species].startAge * 12, progress);
  newLife(c, spec, { at: { q: v.q, r: v.r }, mother: mother && c.s.truth.npcs[mother.id]?.died === null ? mother.id : null });
}
