import { clamp } from '../kernel/dmath.ts';
import { DAY, MONTH, YEAR, monthIndex, moment } from '../kernel/time.ts';
import { keyOf } from '../kernel/hex.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, annal, bump, npc, say, townAt } from '../sim/ctx.ts';
import { sway } from '../sim/karma.ts';
import { birth } from '../sim/npc.ts';
import { worldMonth } from '../sim/tick.ts';
import { rngOf } from '../kernel/rng.ts';
import { lifeId, npcName, link } from '../sim/state.ts';
import { heardAt } from '../sim/rumour.ts';
import { learnPerson, learnRumour } from '../mind/perceive.ts';
import { makeNpc } from '../sim/npc.ts';
import { watchAmbition } from './ambition.ts';
import { capsOf, coin, forceMax, hpMax, me, mend, milestone, pcAge } from './body.ts';

export const LIVING = 0.32;

/** Move the clock. Bodies eat and heal by the day, the world turns by the month. Stops early at death or a scene. */
export function pass(c: Ctx, watches: number, rest = 0.6): number {
  let left = Math.round(watches), spent = 0;
  while (left > 0 && c.s.truth.pc) {
    const toMonth = MONTH - (c.s.t % MONTH), step = Math.min(left, toMonth);
    const m0 = monthIndex(c.s.t);
    c.s.t += step; left -= step; spent += step;
    upkeep(c, step / DAY, rest);
    if (!c.s.truth.pc || isDying(c)) return spent;
    if (monthIndex(c.s.t) > m0) {
      worldMonth(c, monthIndex(c.s.t));
      pcMonth(c, monthIndex(c.s.t));
      if (isDying(c)) return spent;
    }
  }
  return spent;
}
/** The world alone, for samsara. */
export function passWithout(c: Ctx, months: number, progress?: (done: number) => void): void {
  for (let i = 0; i < months; i++) { c.s.t = (monthIndex(c.s.t) + 1) * MONTH; worldMonth(c, monthIndex(c.s.t)); if (progress && i % 60 === 0) progress(i / months); }
}

function upkeep(c: Ctx, days: number, rest: number): void {
  const p = me(c), caps = capsOf(p), town = townAt(c, p.q, p.r), month = moment(c.s.t);
  if (caps.has('needs-water')) {
    const wells = p.roots?.nodes.filter((n) => n.held && n.kind === 'water').length ?? 0, hex = c.w.hex(p.q, p.r);
    const rain = hex.moist * (month.season === 'summer' ? 1.5 : month.season === 'winter' ? 0.7 : 1.1) + (hex.river ? 0.5 : 0) + wells * 0.35, thirst = 0.34 + (p.standing.flora?.realm ?? 0) * 0.13;
    // A seedling lives on dew. An old tree on a dry hill had better have found the water.
    p.fed = clamp(p.fed + days * clamp(rain - thirst, -0.5, 0.5) * 0.5, 0, 100);
  } else if (caps.has('needs-coin')) {
    const kept = p.faction && c.s.truth.factions[p.faction.id]?.seat === town?.id;
    const sips = (p.standing.immortal?.realm ?? -1) >= 0 ? 0.35 : 1, mouths = 1 + (p.severed ? 0 : p.kids.filter((k) => { const n = npc(c, k); return n && n.died === null && ageOf(n, c.s.t) < 15; }).length * 0.35 + (p.spouse ? 0.3 : 0));
    const cost = kept ? 0.02 : LIVING / 30 * mouths * sips * days;
    if (p.silver >= cost) { coin(p, -cost); p.fed = clamp(p.fed + days * 3, 0, 88); }
    else { p.silver = 0; p.fed = clamp(p.fed - days * (capsOf(p).has('needs-prey') ? 0.6 : 1.1) * sips, 0, 100); }
  } else p.fed = clamp(p.fed - days * 2.1, 0, 100);

  const starving = p.fed < 6;
  const heal = days * (0.5 + p.attrs.vigor * 0.09) * rest * (starving ? (caps.has('needs-water') ? -0.1 : -0.8) : p.fed < 25 ? 0.3 : 1);
  p.hp = clamp(p.hp + heal, 0, hpMax(p));
  p.force = clamp(p.force + days * (1 + p.attrs.spirit * 0.2) * (0.4 + rest), 0, forceMax(p));
  mend(p, days * 0.0021 * (0.5 + rest) * (starving ? 0 : 1), ['flesh', 'bone', 'meridian', 'foundation']);
  const poison = p.injuries.find((i) => i.part === 'poison');
  if (poison) { p.hp -= days * poison.severity * 0.8; poison.severity -= days * 0.002; if (poison.severity <= 0.02) p.injuries = p.injuries.filter((i) => i !== poison); }
  p.tox = clamp(p.tox - days * 0.035, 0, 100);
  p.mood = clamp(p.mood + (55 - p.mood) * 0.004 * days - (starving ? days * 0.5 : 0), 0, 100);
  if (p.guise && town) {
    p.hiddenDays += days;
    town.suspicion = clamp(town.suspicion + days * (0.12 - p.attrs.presence * 0.004), 0, 100);
  }
  if (p.hp <= 0) dying(c, poison ? 'poison' : starving ? (caps.has('needs-water') ? 'drought' : 'hunger') : 'wounds');
}
/** Mark the character as dying; the samsara module finishes it. */
export function dying(c: Ctx, cause: string): void {
  if (isDying(c)) return;
  c.s.truth.pending = { kind: 'death', cause };
  const p = me(c); p.flags['died'] = c.s.t; p.hp = 0;
  p.milestones.push({ t: c.s.t, text: `Died of ${cause}` });
}
export const isDying = (c: Ctx): boolean => c.s.truth.pending?.kind === 'death';

/** What a month does to a person: age, family, pay, letters from home. */
function pcMonth(c: Ctx, m: number): void {
  const p = me(c), g = rngOf(c.s.seed, 'pc-month', p.life, m), age = pcAge(c, p), id = lifeId(p.life), town = townAt(c, p.q, p.r);
  if (age >= p.span) { dying(c, p.roots ? 'a hollow heart' : 'old age'); return; }
  if (m % 12 === 0) {
    const human = capsOf(p).has('mortal-frame') && !p.standing.immortal;
    const late = human ? age - (46 + (p.standing.martial?.realm ?? 0) * 3) : age - p.span * 0.85;
    if (late > 0 && g.chance(0.5)) { p.attrs.vigor = clamp(p.attrs.vigor - 0.35, 2, 40); p.attrs.grace = clamp(p.attrs.grace - 0.35, 2, 40); if (g.chance(0.4)) p.attrs.insight = clamp(p.attrs.insight + 0.15, 1, 40); }
    if (capsOf(p).has('mortal-frame') && age < 21) { p.attrs.vigor = clamp(p.attrs.vigor + 0.4, 1, 40); p.attrs.grace = clamp(p.attrs.grace + 0.2, 1, 40); p.attrs.presence = clamp(p.attrs.presence + 0.2, 1, 40); }
    if (human && [30, 40, 50, 60, 70, 80].includes(age)) say(c, 'classical', ({ 30: 'You are thirty. People have begun to ask your opinion and then act on it.', 40: 'You are forty. There is a white hair. You leave it.', 50: 'You are fifty. The stairs at the drum tower have been made steeper by someone.', 60: 'You are sixty, a full turn of the calendar. The year of your birth has come round again and does not recognise you.', 70: 'You are seventy. “Rare since antiquity,” says the poem. Everyone who greeted you with it today was younger than your teapot.', 80: 'You are eighty. You outlived the well.' } as Record<number, string>)[age] ?? '', 'fate');
  }
  // Household.
  const spouse = npc(c, p.spouse);
  if (spouse?.died !== undefined && spouse?.died !== null) {
    say(c, 'classical', `${link(spouse.id, npcName(spouse))} is dead: ${spouse.cause}. ${town && spouse.home === town.id ? 'You wash the cup and put it back on the same shelf.' : 'The letter took some days to find you. You had been happy, for some of them.'}`, 'fate');
    milestone(c, `Buried ${npcName(spouse)}, ${spouse.sex === 'f' ? 'wife' : 'husband'}`); p.spouse = null; p.mood = clamp(p.mood - 30, 0, 100); p.flags['widowed'] = c.s.t;
  } else if (spouse && !p.severed) {
    sway(c, spouse.id, id, spouse.home === town?.id ? 0.4 : -0.25);
    const mother = p.sex === 'f' ? age : ageOf(spouse, c.s.t), near = spouse.home === town?.id;
    if (near && mother >= 17 && mother <= 43 && p.kids.length < 6 && !p.roots && g.chance((capsOf(p).has('mortal-frame') ? 0.03 : 0.012) * (1 - p.kids.length * 0.12))) {
      const kid = makeNpc(c, { home: spouse.home, age: 0, job: 'child', ...(p.sex === 'f' ? { father: spouse } : { mother: spouse }), family: p.sex === 'm' ? (p.guise ?? p).family : spouse.family });
      kid.born = c.s.t; kid.kids = []; kid.arts = []; kid.martial = { realm: 0, prog: 0 }; kid.immortal = null; kid.fame = 0; kid.wealth = 0; kid.job = 'child';
      kid.regard[id] = 70; if (p.root > 0 && kid.root === 0 && g.chance(0.3)) kid.root = g.range(1, p.root);
      if (capsOf(p).has('moonfed')) kid.attrs.presence += 3;
      spouse.kids.push(kid.id); p.kids.push(kid.id); p.mood = clamp(p.mood + 18, 0, 100);
      learnPerson(c, kid); milestone(c, `${npcName(kid)} was born`);
      say(c, 'classical', `A ${kid.sex === 'f' ? 'daughter' : 'son'}. ${link(kid.id, npcName(kid))} arrives in the ${['third', 'fourth', 'fifth'][g.int(3)]} watch, furious, with ${spouse.sex === 'f' ? 'her mother' : 'the family'}’s ears.${capsOf(p).has('moonfed') ? ' You check for a tail, quickly, before the midwife turns round.' : ''}`, 'fate');
    }
  }
  for (const k of p.kids) { const n = npc(c, k); if (n && n.died !== null && c.s.t - n.died < MONTH && !p.severed) { say(c, 'classical', `${link(n.id, npcName(n))} has died before you, of ${n.cause}. There is a word for a child without parents. There is no word for this.`, 'fate'); milestone(c, `Outlived ${npcName(n)}`); p.mood = clamp(p.mood - 35, 0, 100); p.demon = clamp(p.demon + 6, 0, 100); } }
  // Pay, debts, standing.
  if (p.faction) { const f = c.s.truth.factions[p.faction.id]; if (f && f.ended === null) coin(p, (f.kind === 'garrison' ? 0.55 : 0.3) * (1 + p.faction.rank * 0.8)); }
  if (p.flags['house-fell'] === c.s.t) { say(c, 'noir', 'The house you belonged to has closed its gate. You find that you still wake at the hour of the morning drill.', 'fate'); milestone(c, 'Outlived the house that took them in'); }
  if (p.flags['became-master'] === c.s.t) { say(c, 'classical', 'The elders come to your door in the order of their age and kneel in it. You are master of the house. The first thing you are brought is a bill.', 'fate'); milestone(c, 'Became master of the house'); }
  if (p.flags['overthrown'] === c.s.t) { say(c, 'noir', 'There is someone in your chair. Nobody in the room will look at you, which is how you know that all of them knew.', 'fate'); milestone(c, 'Was overthrown'); }
  p.fame = Math.max(0, p.fame - 0.03 - p.fame * 0.005); p.infamy = Math.max(0, p.infamy - 0.05 - p.infamy * 0.003); p.demon = Math.max(0, p.demon - 0.04);

  // News finds people who sit still in towns.
  if (town && capsOf(p).has('speech')) for (const r of heardAt(c, town.id).slice(0, 6)) if (r.weight >= 3 && c.s.t - (r.reach[town.id]?.t ?? 0) < MONTH * 1.2 && !c.s.mind.rumours.some((k) => k.id === r.id)) {
    learnRumour(c, r.id, town.id); const k = c.s.mind.rumours.find((x) => x.id === r.id); if (k) say(c, 'classical', `News: ${k.text}.`);
  }
  if (c.s.truth.realm.changes.some((x) => c.s.t - x.t < MONTH && /dynasty has fallen/.test(x.text))) p.flags['dynasty-fell'] = c.s.t;
  if (p.home === keyOf(p.q, p.r)) p.mood = clamp(p.mood + 0.8, 0, 100);
  watchAmbition(c);
}
export { birth, annal, bump, YEAR };
