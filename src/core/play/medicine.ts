import { clamp } from '../kernel/dmath.ts';
import { DAY } from '../kernel/time.ts';
import type { Exam, SignId } from '../data/conditions.ts';
import { CONDITIONS, EXAMS, EXAM_INFO, SIGNS } from '../data/conditions.ts';
import type { MortalHerb, Principle } from '../data/herbs.ts';
import { HERBS, PRINCIPLES } from '../data/herbs.ts';
import { lend } from '../data/insight.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, bump, npc, roll, say, townAt } from '../sim/ctx.ts';
import { bind, sway } from '../sim/karma.ts';
import { kill } from '../sim/npc.ts';
import { spread } from '../sim/rumour.ts';
import type { Choice, Id, PatientCase, Scene } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import { pickWeave, weave } from '../prose/grammar.ts';
import { rngOf } from '../kernel/rng.ts';
import type { Rng } from '../kernel/rng.ts';
import { coin, give, has, learn, me, merit, milestone, skill } from './body.ts';
import { pass } from './time.ts';

export function makeCase(c: Ctx, g: Rng, who: Id | null, condition?: string): PatientCase {
  const p = me(c), town = townAt(c, p.q, p.r), n = npc(c, who);
  const pool = Object.values(CONDITIONS).filter((x) => (x.plague ? town?.plague?.id === x.id : true) && !x.onlyMartial && (x.id !== 'gravechill' || (town?.corpse ?? 0) > 0.05));
  const id = condition ?? n?.ill?.id ?? g.weighted(pool, (x) => (town?.plague?.id === x.id ? 26 : x.weight))?.id ?? 'windcold';
  const cond = CONDITIONS[id]!;
  const signs = { ...cond.signs };
  for (const e of EXAMS) { const odd = cond.atypical[e]; if (odd && g.chance(0.26)) signs[e] = odd; }
  return {
    npc: who, name: n ? npcName(n) : weave(g, '{a ferryman|a weaver|a boy of nine|a grandmother|a carter|a pregnant woman|a mason|a kitchen maid|a tax clerk|a novice monk}'), condition: id, severity: n?.ill?.severity ?? g.float(0.25, 0.9), signs, seen: {},
    poor: n ? n.wealth < 4 : g.chance(0.55), complaint: g.pick(cond.complaint), fee: Math.round((n ? 0.3 + n.wealth * 0.03 : g.float(0.15, 1.1)) * 10) / 10,
  };
}
export function openCase(c: Ctx, k: PatientCase): void {
  c.s.truth.pending = { kind: 'patient', c: k };
  c.s.scene = patientScene(c, k, [weave(roll(c, 'patient-open'), `${k.npc ? link(k.npc, k.name) : cap1(k.name)} ${k.complaint}. ${k.poor ? '{There is a hen in a basket by the door, which is the fee.|“We can pay after harvest,” says someone behind.}' : `{The fee is already on the table, a little too prominent.|“Whatever it costs.”}`}`)]);
}
const cap1 = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Which sicknesses this physician can call to mind, and how well each fits what has been seen. Built only from signs seen. */
function candidates(c: Ctx, k: PatientCase): { id: string; name: string; about: string; fit: number }[] {
  const seen = EXAMS.filter((e) => k.seen[e]);
  if (!seen.length) return [];
  return c.s.mind.lore.conditions.map((id) => {
    const x = CONDITIONS[id]!; let fit = 0;
    for (const e of seen) { const s = k.seen[e]!; if (x.signs[e] === s.sign) fit += s.sure ? 1 : 0.5; else if (x.atypical[e] === s.sign) fit += s.sure ? 0.6 : 0.3; }
    return { id, name: x.name, about: `${x.about} Treated by the principle “${PRINCIPLES[x.cure].name}”.`, fit: Math.round((fit / seen.length) * 100) / 100 };
  }).filter((x) => x.fit > 0.3).sort((a, b) => b.fit - a.fit || (a.id < b.id ? -1 : 1)).slice(0, 5);
}
const herbsFor = (c: Ctx, pr: Principle): MortalHerb[] => Object.keys(me(c).items).map((id) => HERBS[id]).filter((h): h is MortalHerb => h?.kind === 'herb' && h.principles.includes(pr)).sort((a, b) => a.principles.indexOf(pr) - b.principles.indexOf(pr) || a.price - b.price);

export function patientScene(c: Ctx, k: PatientCase, body: string[]): Scene {
  const p = me(c), choices: Choice[] = [], left = EXAMS.filter((e) => !k.seen[e]);
  for (const e of left) choices.push({ id: `exam:${e}`, label: EXAM_INFO[e].verb, hint: EXAM_INFO[e].name });
  if (left.length < 4) for (const pr of Object.keys(PRINCIPLES) as Principle[]) {
    const herb = herbsFor(c, pr)[0], needle = has(p, 'needles') && ['move', 'warm', 'settle', 'release', 'clear'].includes(pr);
    if (herb) choices.push({ id: `herb:${pr}`, label: `${PRINCIPLES[pr].name} with ${herb.name}`, hint: `${PRINCIPLES[pr].about} Uses one of ${p.items[herb.id]}.${herb.toxic >= 2 ? ' The dose must be exact.' : ''}`, mood: 'warm' });
    if (needle) choices.push({ id: `needle:${pr}`, label: `${PRINCIPLES[pr].name} with needles`, hint: 'Weaker than a decoction, and free.' });
  }
  choices.push({ id: 'comfort', label: 'Say honestly that you do not know', hint: 'Warm water, a clean cloth, and the truth.' });
  return {
    kind: 'patient', register: 'ledger', title: k.npc ? `At the bedside of ${k.name}` : 'A patient', body, choices,
    panel: { kind: 'patient', name: k.name, signs: EXAMS.map((e) => { const s = k.seen[e]; return { exam: e, text: s ? SIGNS[s.sign].text : null, sure: s?.sure ?? false }; }), candidates: candidates(c, k).map(({ name, about, fit }) => ({ name, about, fit })) },
  };
}

export function treat(c: Ctx, k: PatientCase, choice: string): void {
  const p = me(c), g = roll(c, 'treat', choice), level = skill(p, 'medicine');
  if (choice.startsWith('exam:')) {
    const e = choice.slice(5) as Exam;
    const clear = g.chance(clamp(0.42 + level / 95 + (p.attrs.insight - 8) * 0.025 + (e === 'ask' ? 0.15 : 0), 0.3, 0.98));
    const others = (Object.keys(SIGNS) as SignId[]).filter((s) => SIGNS[s].exam === e && s !== k.signs[e]);
    // An unsure hand may feel the wrong thing. It is marked unsure either way; the patient is the one who finds out.
    const sign = clear || g.chance(0.55) ? k.signs[e] : g.pick(others);
    k.seen[e] = { sign, sure: clear }; learn(c, p, 'medicine', 0.35);
    c.s.scene = patientScene(c, k, [`${SIGNS[sign].text}${clear ? '' : ' Or so you think.'}`]);
    return;
  }
  const cond = CONDITIONS[k.condition]!, n = npc(c, k.npc), id = lifeId(p.life), town = townAt(c, p.q, p.r), who = k.npc ? link(k.npc, k.name) : cap1(k.name);
  const reg = 'ledger' as const;
  c.s.truth.pending = null; c.s.scene = null;
  if (choice === 'comfort') {
    learn(c, p, 'medicine', 0.5); merit(c, 1); if (n) sway(c, n.id, id, 2);
    say(c, 'classical', weave(g, `“I do not know what this is,” you say. {It is not what anyone wanted to hear.|There is a silence in which several people think better and worse of you.} ${who} {thanks you|asks for the window to be opened}.`)); pass(c, 1); return;
  }
  const [method, pr] = choice.split(':') as ['herb' | 'needle', Principle];
  let potency = method === 'needle' ? 0.52 : 0.86;
  let herbName = '';
  if (method === 'herb') { const herb = herbsFor(c, pr)[0]; if (!herb) return; give(p, herb.id, -1); herbName = herb.name; potency += herb.principles[0] === pr ? 0.1 : -0.08; if (herb.toxic >= 2 && g.chance(0.3 - level / 260)) potency -= 0.4; }
  const right = cond.cure === pr ? 1 : cond.helps === pr ? 0.45 : cond.harms === pr ? -0.5 : 0;
  const hand = 0.55 + level / 130 + lend('alchemyToMedicine', skill(p, 'alchemy'));
  const effect = right * potency * hand + g.bell() * 0.14, need = 0.22 + k.severity * 0.36;
  const good = effect >= need, partly = !good && effect > need * 0.45;
  learn(c, p, 'medicine', good ? 2.6 : partly ? 1.8 : 1.3); learn(c, p, 'herbs', method === 'herb' ? 0.5 : 0);
  const named = !c.s.mind.lore.conditions.includes(cond.id) && (good || g.chance(0.25 + level / 100));
  pass(c, 1);
  if (!c.s.truth.pc) return;
  const doing = method === 'herb' ? `{${herbName}, boiled down by half|A decoction of ${herbName}}` : '{Four needles, then a fifth|Nine needles, drawn in the order they went in}';
  if (good || partly) {
    if (n?.ill) { if (good) n.ill = null; else n.ill.severity *= 0.55; }
    const fee = k.poor ? 0 : k.fee * (good ? 1 : 0.5);
    if (fee) coin(p, fee); else if (good) { merit(c, 2); p.fed = clamp(p.fed + 6, 0, 100); }
    if (good) { p.tally.healed++; p.fame += 0.7 + (n ? n.fame * 0.03 : 0); merit(c, 1.5); }
    if (n) { sway(c, n.id, id, good ? 22 : 8); if (good && k.severity > 0.5) bind(c, n.id, id, 'favour', 26 + k.severity * 24, 'for a sickness that did not kill'); }
    if (town?.plague?.id === cond.id) { town.plague.level = Math.max(0.05, town.plague.level - 0.09); p.fame += 1; merit(c, 2); }
    if (town) town.health = bump(town.health, 0.004);
    say(c, reg, weave(g, `${doing}. ${good ? '{By evening the fever has gone out like a guest who noticed the hour.|The colour comes back from the ears inward.|In the morning there is an empty bowl and a complaint about the pillow, which is the sound of health.}' : '{Better, though not well.|It loosens its grip without letting go. You leave instructions.}'} ${fee ? `You are paid ${Math.round(fee * 10) / 10} taels.` : k.poor && good ? '{You are paid in eggs.|The hen comes home with you.}' : ''}`));
    if (good && p.tally.healed % 25 === 0) { milestone(c, `Healed a ${p.tally.healed}th patient`); spread(c, { kind: 'healer', subject: id, place: town?.id ?? 's1', tone: 'good', weight: 2, text: `there is a physician called ${link(id, `${(p.guise ?? p).family} ${(p.guise ?? p).given}`)} who takes hens` }); }
  } else {
    const worse = right < 0 || effect < 0;
    if (n?.ill) n.ill.severity = clamp(n.ill.severity + (worse ? 0.3 : 0.05), 0, 1);
    const dies = g.chance(cond.lethal * (0.35 + k.severity) * (worse ? 1.8 : 0.6));
    if (dies) {
      p.tally.lost++; p.mood = clamp(p.mood - 14, 0, 100); p.fame = Math.max(0, p.fame - 1.5); merit(c, worse ? -2 : 0);
      if (n) { const kin = [n.spouse, ...n.kids, n.mother, n.father].map((x) => npc(c, x)).filter((x) => x && x.died === null && ageOf(x, c.s.t) > 14); kill(c, n, cond.name.toLowerCase()); for (const x of kin) if (x && x.nature.mercy < 0.4) { sway(c, x.id, id, -30); if (worse) bind(c, x.id, id, 'grudge', 34, `for ${n.given}, who died in your care`); } }
      say(c, 'noir', weave(g, `${doing}. {Toward dawn the breathing changes, and then it is not breathing.|You are still holding the wrist some time after there is any reason to.} {Someone lights a lamp. Someone else puts it out again.|You wash your hands. You wash them again.}`));
    } else say(c, reg, weave(g, `${doing}. {Nothing. If anything, worse.|The pulse does not so much as look up.} ${who} {is polite about it|turns to the wall}. {You go back over the signs all the way home.|It was not that, then.}`));
  }
  if (named) { c.s.mind.lore.conditions.push(cond.id); say(c, reg, `You have a name for it now: **${cond.name}**. ${cond.about}`, 'ledger'); }
  p.force = Math.max(0, p.force - 1);
}
/** A month of ordinary practice: many hands on many wrists, one line in the ledger. */
export function clinicMonth(c: Ctx, m: number): { healed: number; paid: number } {
  const p = me(c), g = rngOf(c.s.seed, 'clinic', p.life, m, c.s.turn), level = skill(p, 'medicine'), town = townAt(c, p.q, p.r);
  const seen = Math.round((town?.pop ?? 400) > 3000 ? g.range(4, 8) : g.range(2, 4)), cured = Math.round(seen * clamp(0.18 + level / 120, 0, 0.9));
  const paid = Math.round(cured * g.float(0.08, 0.3) * 10) / 10;
  p.tally.healed += cured; p.fame += cured * 0.12; coin(p, paid); learn(c, p, 'medicine', 1.7); learn(c, p, 'herbs', 0.7); merit(c, cured * 0.3);
  if (town?.plague) town.plague.level = Math.max(0.05, town.plague.level - 0.04 - level / 1200);
  if (town) town.health = bump(town.health, 0.006);
  return { healed: cured, paid };
}
export const loreForSkill = (level: number): string[] => (level >= 15 ? ['windcold', 'coldbi', 'spleen', 'stasis', 'dampheat', 'grief'] : level >= 1 ? ['windcold', 'stasis'] : ['windcold']);
export { DAY, pickWeave };
