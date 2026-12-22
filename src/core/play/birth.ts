/** How a life starts: the first one, and every one after it. */
import { clamp } from '../kernel/dmath.ts';
import type { Hex } from '../kernel/hex.ts';
import { disc, distance, keyOf } from '../kernel/hex.ts';
import type { Rng } from '../kernel/rng.ts';
import { rngOf } from '../kernel/rng.ts';
import { YEAR } from '../kernel/time.ts';
import type { AttrId } from '../data/attributes.ts';
import { ATTRS } from '../data/attributes.ts';
import { familyName, givenName, type Sex } from '../data/names.ts';
import { ORIGINS } from '../data/origins.ts';
import type { SpeciesId } from '../data/species.ts';
import { SPECIES } from '../data/species.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, living, livingAt, npc, say } from '../sim/ctx.ts';
import { bind } from '../sim/karma.ts';
import { makeNpc } from '../sim/npc.ts';
import type { Id, Npc, PlayerBody, Settlement, Site } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { learnPerson, learnPlace, seeHex } from '../mind/perceive.ts';
import { weave } from '../prose/grammar.ts';
import { composeArt } from './arts.ts';
import { forceMax, hpMax, milestone, naturalSpan } from './body.ts';
import { loreForSkill } from './medicine.ts';
import { growNet } from './roots.ts';
import type { LifeSpec } from './spec.ts';
import { arrive } from './travel.ts';

export function suggestName(seed: string, species: SpeciesId, sex: Sex, n: number): { family: string; given: string } {
  const g = rngOf(seed, 'suggest', species, sex, n);
  if (species === 'human') return { family: familyName(g), given: givenName(g, sex) };
  if (species === 'huli-jing') return { family: g.pick(['Hu', 'Su', 'Tu', 'Bai', 'Qing']), given: givenName(g, sex) };
  return { family: g.pick(['Old', 'Crooked', 'Quiet', 'Tall', 'Little', 'Patient']), given: g.pick(['Lean-to-the-South', 'Rainholder', 'Split-Rock', 'Second Crown', 'Snowshed', 'Wellwatcher', 'Long Shade', 'Needlefall']) };
}

/** Where this kind of beginning begins. */
export function startAt(c: Ctx, origin: string, g: Rng): Hex & { town: Settlement | null; site: Site | null } {
  const o = ORIGINS[origin]!, towns = Object.values(c.s.truth.settlements), sites = Object.values(c.s.truth.sites);
  const s = (kinds: readonly string[]): Settlement | null => { const l = towns.filter((t) => kinds.includes(t.kind)); return l.length ? g.pick(l) : null; };
  const x = (kinds: readonly string[]): Site | null => { const l = sites.filter((t) => kinds.includes(t.kind)); return l.length ? g.pick(l) : null; };
  let town: Settlement | null = null, site: Site | null = null;
  if (o.start === 'village' || o.start === 'town' || o.start === 'city' || o.start === 'hall') town = s([o.start]) ?? s(['town', 'village']);
  else if (o.start === 'grave') site = x(['battlefield']); else if (o.start === 'shrine') site = x(['shrine']);
  else site = x(o.species === 'huli-jing' ? ['den'] : ['cliff', 'grove']);
  const at = town ?? site ?? towns[0]!;
  return { q: at.q, r: at.r, town, site };
}

export function newLife(c: Ctx, spec: LifeSpec, given?: { at: Hex; mother: Id | null }): void {
  const life = c.s.archive.lives.length + 1, g = rngOf(c.s.seed, 'birth', life), o = ORIGINS[spec.origin]!, sp = SPECIES[spec.species], soul = c.s.truth.soul, id = lifeId(life);
  const start = startAt(c, spec.origin, g), at = given?.at ?? start, town = Object.values(c.s.truth.settlements).find((s) => s.q === at.q && s.r === at.r) ?? null, site = Object.values(c.s.truth.sites).find((x) => x.q === at.q && x.r === at.r) ?? null;
  const attrs = { ...sp.base };
  for (const a of ATTRS) attrs[a] = clamp(attrs[a] + (o.attrs[a as AttrId] ?? 0) + (spec.bonus[a] ?? 0) + Math.round(g.bell() * 1.6), 2, 20);
  // Something of the soul's old weight comes through, as steadiness.
  attrs.spirit = clamp(attrs.spirit + Math.min(3, Math.floor(soul.strength / 18)), 2, 22);
  const root = spec.species !== 'human' ? 0 : g.chance(o.root + Math.min(0.18, soul.strength / 220)) ? (o.root >= 1 ? g.pick([2, 3, 3, 4]) : g.pick([1, 1, 2, 2, 3, 4])) : 0;
  const trained = o.flags?.includes('trained'), art = trained ? composeArt(rngOf(c.s.seed, 'family-art', life), 'sword', 2) : null;
  const mother = npc(c, given?.mother ?? null);
  const p: PlayerBody = {
    life, species: spec.species, origin: spec.origin, family: mother && spec.species === 'human' ? (npc(c, mother.spouse)?.family ?? mother.family) : spec.family.trim(), given: spec.given.trim(), sex: spec.sex, born: c.s.t - sp.startAge * YEAR - g.int(YEAR - 1),
    q: at.q, r: at.r, home: keyOf(at.q, at.r), attrs, span: naturalSpan(sp.span, g.next(), attrs.vigor), hp: 1, force: 1, fed: 78, mood: 58, silver: o.silver, stones: 0, items: { ...o.items },
    standing: { [sp.track]: { realm: trained ? 1 : 0, prog: trained ? 0.12 : 0.05 } }, root, rootKnown: false, severed: false, tox: 0, demon: 0, buff: { cultivate: 0, breakthrough: 0 },
    skills: { ...o.skills }, arts: art ? [{ art, mastery: 18 }] : [], injuries: [], faction: null, spouse: null, kids: [], guise: null, hiddenDays: 0, fame: 0, infamy: 0, epithet: null,
    ambition: spec.ambition, ambitionDone: null, tally: { healed: 0, lost: 0, killed: 0, spared: 0, brewed: 0, duels: 0, taught: 0, sheltered: 0, worship: 0, preyed: 0 }, flags: {}, milestones: [], roots: null, occupation: o.occupation ?? null,
  };
  for (const f of o.flags ?? []) p.flags[f] = c.s.t;
  c.s.truth.pc = p;
  c.s.mind.lore.conditions = (p.skills.medicine ?? 0) > 0 ? loreForSkill(p.skills.medicine ?? 0) : [];
  if (spec.species === 'spirit-plant') p.roots = growNet(c, life, o.start === 'grave' ? 'grave' : o.start === 'village' ? 'village' : 'wild');
  p.hp = hpMax(p); p.force = forceMax(p);
  const known = people(c, p, town, mother, g);
  if (o.flags?.includes('blood-debt')) wrong(c, p, id, g);
  if (spec.species === 'human') {
    if (town) { learnPlace(c, town.id, 'seen', 'growing up there'); for (const s of Object.values(c.s.truth.settlements).filter((s) => s.kind !== 'sect' && s.id !== town.id).sort((a, b) => distance(a, town) - distance(b, town) || (a.id < b.id ? -1 : 1)).slice(0, 3)) learnPlace(c, s.id, 'rumoured', 'what everyone says'); }
    const city = c.s.truth.settlements.s1; if (city) learnPlace(c, city.id, 'rumoured', 'what everyone says');
  } else if (site) learnPlace(c, site.id, 'seen', 'being born there');
  if (o.flags?.includes('watched')) { const sect = Object.values(c.s.truth.settlements).find((s) => s.kind === 'sect'), off = sect && g.pick(disc(sect, 1)); if (sect && off) learnPlace(c, sect.id, 'rumoured', 'the pull behind your breastbone', off); }
  seeHex(c, p, 2);
  milestone(c, `${spec.species === 'human' ? 'Left childhood' : spec.species === 'huli-jing' ? 'Woke' : 'Noticed the light'}, at ${town?.name ?? site?.name ?? 'the edge of things'}`);
  const slots = { town: town ? link(town.id, town.name) : 'the village', site: site ? link(site.id, site.name) : 'the hillside', a: known[0] ? link(known[0].id, npcName(known[0])) : 'somebody', b: known[1] ? link(known[1].id, npcName(known[1])) : 'somebody else' };
  if (mother) say(c, 'classical', weave(g, `${link(mother.id, npcName(mother))} is your mother. {She says that you came out with your fists shut, as if you had brought something with you.|She says that you looked at her, the first night, as if you were trying to place her.}`, slots), 'fate');
  for (const line of OPENING[spec.origin] ?? []) say(c, spec.species === 'human' ? 'noir' : 'mythic', weave(g, line, slots), 'fate');
  arrive(c);
}
/** Nobody starts alone, except those who do. */
function people(c: Ctx, p: PlayerBody, town: Settlement | null, mother: Npc | undefined, g: Rng): Npc[] {
  const id = lifeId(p.life), out: Npc[] = [];
  const know = (n: Npc | undefined, feel: number): void => { if (!n) return; n.regard[id] = feel; learnPerson(c, n); out.push(n); };
  if (mother) { know(mother, 72); mother.kids.length < 12 && bind(c, mother.id, id, 'love', 60, 'for being born'); const dad = npc(c, mother.spouse); if (dad && dad.died === null) know(dad, 60); }
  else if (['peasant', 'cripple', 'prodigy'].includes(p.origin) && town) {
    const ma = makeNpc(c, { home: town.id, job: 'farmer', age: g.range(33, 42), sex: 'f' }), pa = makeNpc(c, { home: town.id, job: 'farmer', age: g.range(35, 48), sex: 'm', family: p.family }); ma.spouse = pa.id; pa.spouse = ma.id; know(ma, 66); know(pa, 48); bind(c, ma.id, id, 'love', 55, 'for being hers');
  } else if (town) {
    const here = livingAt(c, town.id).filter((n) => ageOf(n, c.s.t) >= 16), want = p.origin === 'apprentice' ? ['physician', 'herb seller', 'midwife'] : p.origin === 'scholar' ? ['teacher', 'innkeeper', 'clerk'] : p.origin === 'escort' ? ['escort', 'smith', 'innkeeper'] : [];
    const first = here.find((n) => want.includes(n.job)) ?? here[0]; know(first, p.species === 'human' ? 26 : 8); if (p.species === 'human') { const kid = livingAt(c, town.id).filter((n) => n.id !== first?.id && Math.abs(ageOf(n, c.s.t) - 15) <= 6)[0]; know(kid, 22); }
  }
  return out;
}
/** Somebody real did it, somewhere in this prefecture, and has been sleeping badly or well ever since. */
function wrong(c: Ctx, p: PlayerBody, id: Id, g: Rng): void {
  const jobs = p.species === 'human' ? ['escort', 'merchant', 'innkeeper', 'soldier', 'boatman', 'headman', 'pawnbroker', 'disciple'] : ['hunter', 'farmer', 'merchant', 'herb gatherer', 'soldier'];
  const pool = living(c).filter((n) => { const a = ageOf(n, c.s.t); return a >= 30 && a <= 54 && !n.immortal && (n.regard[id] ?? 0) === 0; }), fit = pool.filter((n) => jobs.includes(n.job)), who = g.pick(fit.length ? fit : pool);
  if (!who) return;
  p.flags['culprit'] = Number(who.id.slice(1));
  who.secret = { kind: 'killer', about: id, text: p.species === 'human' ? `${npcName(who)} sold the road to the men at the pass, and cut the ropes first` : `${npcName(who)} dug out a den one autumn, and left one alive` };
}

const OPENING: Record<string, readonly string[]> = {
  peasant: ['There are five bowls, and your mother has stopped pretending to have eaten already. You are fourteen. Nobody has asked you to leave. $a has mended your other shoe.', 'So this is $town, on the last morning that it is simply where you live. The road goes past the well. It has always gone past the well. You have never looked at where it was going.'],
  apprentice: ['Your master treated a flux in $town and caught it, and prescribed for himself, correctly, and too late. He leaves you a case with nine needles in it, and a list. Next to most of the names he has written: *poor*. Next to one: *not poor*.', 'There is a queue outside. They have not heard. The woman at the front holds out her wrist to you, because the hand that opened the door is, after all, a hand.'],
  scholar: ['You remember eleven courtyards. Here there is one room over an inn at $town, with a view of a wall. You kept the book. It is not even a very good book.', '$a, downstairs, needs a letter written and is too proud to ask. You are too hungry to pretend that you have not noticed. It seems to be a kind of beginning.'],
  escort: ['The bureau at $town pays you your mother’s last month to the copper. Then somebody comes out after you, with a long thing wrapped in sacking. “They found it a mile from the rest,” he says. “It was not drawn.”', 'It was *not drawn*. She was the fastest that they had. She knew them, then. You put it on your belt, where it pulls to the left. You are fourteen, and somebody in this prefecture is having breakfast.'],
  cripple: ['You weave baskets at $town, because it can be done sitting. Your left side is a house with the shutters nailed. You have listened to every conversation in this village for six years, because nobody lowers their voice near a basket-weaver.', '$a thinks that you will be here for ever. This morning, for no reason, on an outward breath, one of the shutters moved.'],
  prodigy: ['It is the pulling again, just before you wake: a small, patient hook, somewhere behind the breastbone, and the line going up over the hills. When you open your eyes there is frost on the inside of the blanket. It is the fifth month.', '$a has told the neighbours that it is chills. You are fourteen. You have never been able to explain to anyone at $town that it is not that you want to leave.'],
  denborn: ['Warm. Then less warm. The others have gone down to the stream, and you have not, because you were looking at the moon, and it had occurred to you that *you* were looking at *it*.', 'There is somebody in here. You turn round three times to see who. It is still you. Below $site there are lights, in rows, that do not move the way that stars do.'],
  shrinefox: ['They bow, and put down a rice cake, and tell the god about their feet. The god is wood. You are behind it. After some months of this you know a great deal about feet.', 'Today a child looked straight past the god, and straight at you, and said, “*Thank you* for Grandmother.” You had not done anything. You have been thinking about it ever since. You had not known, before, that you could think about something *ever since*.'],
  hunted: ['Smoke, dogs, and a spade. You were in the reeds with your mouth full of frog. You stayed in the reeds. You learned to count that evening, by counting how many times the spade went in, and how many went into the sack.', 'Three. One of the men laughed. You have the laugh. You have it perfectly, every edge of it, like a stone that you carry in your mouth. $site is cold with one in it.'],
  cliffpine: ['Something has been going on for some time, and it is you. There is a crack, and you are in it. There is wind. You had not known that there was a word for it, or that there was anything that was not it.', 'Down, there is rock, and it is not interested. Up, there is a great deal of light, and nobody has claimed it. You put out one needle, to see.'],
  wellpeach: ['Somebody sat on the edge of the well at $town, and ate a peach, and was unhappy. You were the stone. That was three springs ago. This morning a bucket went down, and you felt it go, the rope and the cold and the *drop*, and wondered who it was for.', 'They stand here. They wait for the bucket, and while they wait they say things, to the water, mostly. You have two leaves. You turn both of them to listen.'],
  gravecypress: ['It is very crowded. That is the first thing. You had thought that they were stones, but stones do not all lie facing the same way.', 'They were in a hurry, once. They have not been told that it is over. You put down one root between two of them, politely, like someone finding a seat in the dark. Something that had been marching on the spot for eighty years *stops*, and leans on you.'],
};
