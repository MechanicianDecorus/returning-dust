import { clamp } from '../kernel/dmath.ts';
import { DAY } from '../kernel/time.ts';
import type { SpiritHerb } from '../data/herbs.ts';
import { ELEMENTS, HERBS } from '../data/herbs.ts';
import { lend } from '../data/insight.ts';
import type { Flame } from '../data/recipes.ts';
import { FIRINGS, FLAMES, FLAME_INFO, GRADES, RECIPES } from '../data/recipes.ts';
import type { Ctx } from '../sim/ctx.ts';
import { roll, say } from '../sim/ctx.ts';
import type { Choice, Firing, PlayerBody, Scene } from '../sim/state.ts';
import { baseMight, capsOf, give, has, injure, learn, me, milestone, skill } from './body.ts';
import { pass } from './time.ts';
import { dying } from './time.ts';

const spirit = (id: string): SpiritHerb | null => { const h = HERBS[id]; return h?.kind === 'spirit' ? h : null; };

/** Alchemy belongs above the veil. This says, in order, what is missing. */
export function alchemyGate(p: PlayerBody, lore: readonly string[]): string | null {
  const caps = capsOf(p);
  if (!caps.has('hands')) return 'A furnace wants hands.';
  if (!caps.has('qisense')) return 'You cannot feel qi, so you cannot hold a flame of it. No amount of medicine will change that.';
  if (!has(p, 'furnace')) return 'You have no furnace.';
  if (!lore.length) return 'You do not know a single recipe.';
  return null;
}
export function openFurnace(c: Ctx, recipe: string): void {
  const f: Firing = { recipe, herbs: [], step: 0, error: 0, heat: 0, trail: [] };
  c.s.truth.pending = { kind: 'furnace', f };
  c.s.scene = furnaceScene(c, f, [`Three legs, two handles, one crack you have decided not to worry about. You lay out what you have for the *${RECIPES[recipe]?.name}*.`]);
}
const potencyOf = (f: Firing): number => f.herbs.reduce((a, id) => a + (spirit(id)?.potency ?? 0), 0);
const shape = (f: Firing): number[] => ELEMENTS.map((_, i) => f.herbs.reduce((a, id) => a + (spirit(id)?.five[i] ?? 0), 0));
/** Distance between the mixture's proportions and the pill's, 0 to about 1. */
export function imbalance(have: readonly number[], want: readonly number[]): number {
  const sh = have.reduce((a, b) => a + b, 0) || 1, sw = want.reduce((a, b) => a + b, 0) || 1;
  return have.reduce((a, x, i) => a + Math.abs(x / sh - (want[i] ?? 0) / sw), 0) / 2;
}
export function furnaceScene(c: Ctx, f: Firing, body: string[]): Scene {
  const p = me(c), r = RECIPES[f.recipe]!, choices: Choice[] = [];
  if (f.step === 0) {
    const used = (id: string): number => f.herbs.filter((x) => x === id).length;
    for (const id of Object.keys(p.items)) { const h = spirit(id); if (h && used(id) < (p.items[id] ?? 0) && f.herbs.length < 7) choices.push({ id: `add:${id}`, label: `Add ${h.name}`, hint: `${(p.items[id] ?? 0) - used(id)} left. ${ELEMENTS.filter((_, i) => (h.five[i] ?? 0) > 0).map((e) => `${e} ${h.five[ELEMENTS.indexOf(e)]}`).join(', ')}. Potency ${h.potency}.` }); }
    if (f.herbs.length) choices.push({ id: 'clear', label: 'Take everything out again' });
    choices.push({ id: 'light', label: 'Seal the lid and light it', mood: 'sharp', ...(f.herbs.length < 2 ? { disabled: 'A pill needs at least two ingredients.' } : {}) });
    choices.push({ id: 'leave', label: 'Not today' });
  } else for (const x of FLAMES) choices.push({ id: `flame:${x}`, label: FLAME_INFO[x].name, hint: FLAME_INFO[x].about });
  return {
    kind: 'furnace', register: 'ledger', title: f.step === 0 ? r.name : `${FIRINGS[f.step - 1]}`, body, choices,
    panel: { kind: 'furnace', recipe: r.name, target: [...r.target], have: shape(f), potency: potencyOf(f), body: r.body, herbs: f.herbs.map((h) => HERBS[h]?.name ?? h), trail: f.trail.map((t) => ({ flame: FLAME_INFO[t.flame].name, note: t.note })), notes: c.s.mind.lore.firings[f.recipe] ?? [], step: f.step },
  };
}
const SMOKE: Record<'cold' | 'hot' | 'right', readonly string[]> = {
  right: ['The lid hums, one clean note. The steam goes up straight and smells of rain on slate.', 'Inside, something turns over and settles, like a sleeper finding the good side of the bed.'],
  cold: ['Grey scum gathers. The steam is thin and smells of wet dog. The essence has not woken.', 'It mutters and does nothing. Too little fire, or too little time.'],
  hot: ['The legs tick. A sour, scorched smell, and yellow at the edge of the lid.', 'It roars, and then there is less of it. Something good has gone up the flue.'],
};
const HEAT: Record<Flame, number> = { fold: 0, gentle: 1, steady: 2, fierce: 3 };

export function tend(c: Ctx, f: Firing, choice: string): void {
  const p = me(c), r = RECIPES[f.recipe]!, g = roll(c, 'furnace', f.step), level = skill(p, 'alchemy');
  const close = (): void => { c.s.truth.pending = null; c.s.scene = null; };
  if (f.step === 0) {
    if (choice === 'leave') { close(); say(c, 'ledger', 'You put everything back in its paper. The furnace will be there tomorrow.'); return; }
    if (choice === 'clear') { f.herbs = []; c.s.scene = furnaceScene(c, f, ['You start again.']); return; }
    if (choice.startsWith('add:')) {
      const id = choice.slice(4); f.herbs.push(id);
      const off = imbalance(shape(f), r.target);
      c.s.scene = furnaceScene(c, f, [`${HERBS[id]?.name} goes in. ${potencyOf(f) < r.body ? 'There is not enough body in it yet.' : 'There is weight enough.'} ${off < 0.14 ? 'The five elements lean on one another and none falls.' : off < 0.3 ? 'It is lopsided, but it might stand.' : 'The mixture is quarrelling already.'}`]); return;
    }
    for (const id of f.herbs) give(p, id, -1);
    f.step = 1; f.error = imbalance(shape(f), r.target) * 1.5 + clamp((r.body - potencyOf(f)) / r.body, 0, 1) * 0.9;
    c.s.scene = furnaceScene(c, f, ['The lid goes down. You breathe [[term:qi|qi]] into the grate until the coals take it. First the warming: coax the essence out of the leaf without hurting it.']); return;
  }
  const flame = choice.slice(6) as Flame, want = r.flames[f.step - 1] as Flame;
  const gap = HEAT[flame] - HEAT[want], verdict = gap === 0 ? 'right' : gap < 0 ? 'cold' : 'hot';
  f.error += gap === 0 ? 0 : 0.2 + Math.abs(gap) * 0.09; if (gap > 0) f.heat += gap;
  const note = g.pick(SMOKE[verdict]);
  f.trail.push({ flame, note });
  // The notebook is this life's own. A new life starts with an empty one, unless something is remembered.
  const book = (c.s.mind.lore.firings[f.recipe] ??= []), line = `${FIRINGS[f.step - 1]}: ${FLAME_INFO[flame].name.toLowerCase()}, ${verdict === 'right' ? 'clean' : verdict === 'cold' ? 'too cold' : 'too hot'}`;
  if (!book.includes(line)) book.push(line);
  if (f.step < 3) { f.step = (f.step + 1) as Firing['step']; c.s.scene = furnaceScene(c, f, [note, f.step === 2 ? 'Now the fusion. They must stop being several things.' : 'Now the condensing. Whatever it is going to be, it must agree to be small.']); return; }

  close();
  const steady = level / 130 + (p.attrs.insight - 8) * 0.02 + (p.attrs.spirit - 8) * 0.012 + clamp((baseMight(p) - r.minMight) / 160, -0.4, 0.3);
  const quality = clamp(1 - f.error - r.difficulty * 0.55 + steady + g.bell() * 0.14, -0.6, 1.2);
  learn(c, p, 'alchemy', 2.4 + r.difficulty * 3); p.force = Math.max(0, p.force - 18);
  pass(c, 3 * DAY);
  if (!c.s.truth.pc) return;
  if (quality < -0.12 && f.heat >= 2 && g.chance(0.6)) {
    const burn = 18 + r.difficulty * 45; p.hp -= burn; injure(c, p, 'flesh', 0.45); if (g.chance(0.5)) give(p, 'furnace', -1);
    say(c, 'noir', `${note} Then the light comes in through the walls of the furnace. ${has(p, 'furnace') ? 'When you can hear again it is still standing, on two legs.' : 'When you can hear again there is a leg of it in the doorframe.'}`);
    if (p.hp <= 0) dying(c, 'a burst furnace'); return;
  }
  const grade = quality < 0.12 ? 0 : quality < 0.4 ? 1 : quality < 0.68 ? 2 : quality < 0.92 ? 3 : 4;
  if (grade === 0) { say(c, 'ledger', `${note} You break the seal on black crumbs that smell of feet. ${f.herbs.length} spirit herbs, three nights, and a lesson.`); return; }
  const count = Math.max(1, grade + (r.difficulty < 0.35 ? 1 : 0) - (r.difficulty > 0.7 ? 1 : 0));
  give(p, r.pill, count); p.tally.brewed += count;
  // Better pills are cleaner. A physician's eye for dregs helps a little, and only a little.
  const dregs = r.toxicity * (1.3 - grade * 0.22) * (1 - lend('medicineToAlchemy', skill(p, 'medicine')));
  p.flags[`dregs:${r.pill}`] = Math.round(dregs * 10) / 10;
  say(c, 'ledger', `${note} You break the seal. ${GRADES[grade]} grade, ${count === 1 ? 'one pill' : `${count} pills`}, ${grade >= 3 ? 'round as intentions, with a cloud turning slowly inside' : grade === 2 ? 'a little uneven, warm in the palm' : 'dull, but pills'}.${skill(p, 'medicine') >= 30 ? ' You know a poisonous residue when you smell one, and scrape it off.' : ''}`);
  if (p.tally.brewed === count) milestone(c, `Brewed a first pill, the ${r.name}`);
}

export function swallow(c: Ctx, id: string): string {
  const p = me(c);
  give(p, id, -1);
  p.tox = clamp(p.tox + (p.flags[`dregs:${id}`] ?? RECIPES[id]?.toxicity ?? 4), 0, 100);
  switch (id) {
    case 'qi-gathering': p.buff.cultivate = clamp(p.buff.cultivate + 0.8, 0, 2.4); return 'It tastes of chalk and lightning. Your next stretch of cultivation will run fast.';
    case 'meridian-mending': { const worst = [...p.injuries].sort((a, b) => b.severity - a.severity)[0]; if (worst) p.injuries = p.injuries.filter((i) => i !== worst); p.hp += 30; return worst ? `You sleep as if thrown down a well. When you climb out, the ${worst.name.toLowerCase()} is gone.` : 'Nothing was broken, so it went looking. You itch for a week.'; }
    case 'clear-heart': p.demon = clamp(p.demon - 24, 0, 100); return 'For an evening nobody speaks to you but the people in the room.';
    case 'long-spring': if (p.flags['long-spring']) return 'It does nothing. The recipe was honest about that.'; p.flags['long-spring'] = 1; p.span += 5; return 'Your hair grows in darker for a month. Five winters, in a thing the size of a pea.';
    case 'marrow-washing': { const n = p.flags['marrow'] ?? 0; if (n >= 2) return 'There is nothing left to wash.'; p.flags['marrow'] = n + 1; p.attrs.vigor += 2; if (p.root > 0 && p.root < 5) p.root++; return 'Black sweat, a night of it. In the morning you feel like a house after movers.'; }
    case 'foundation': p.buff.breakthrough = 0.34; return 'It does not dissolve. It sits in the dantian like a stone in a stream, and the stream goes round it, and steadies.';
    default: return 'You swallow it. Time will tell.';
  }
}
