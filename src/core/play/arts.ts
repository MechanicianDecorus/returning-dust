import type { Rng } from '../kernel/rng.ts';
import type { Art, Intent, Medium } from '../data/arts.ts';
import { ELEMENT_EPITHETS, INTENT_INFO, MEDIUM_INFO } from '../data/arts.ts';
import type { Element } from '../data/herbs.ts';

const GENERATES: Record<Element, Element> = { wood: 'fire', fire: 'earth', earth: 'metal', metal: 'water', water: 'wood' };
const OVERCOMES: Record<Element, Element> = { wood: 'earth', earth: 'water', water: 'fire', fire: 'metal', metal: 'wood' };
const INTENTS = Object.keys(INTENT_INFO) as Intent[];

export function composeArt(g: Rng, medium: Medium | null, tier: number, lean?: { element?: Element; intent?: Intent }): Art {
  const m = medium ?? g.pick(['fist', 'fist', 'sword', 'sword', 'step', 'breath'] as const);
  const element = lean?.element ?? g.pick(['none', 'wood', 'fire', 'earth', 'metal', 'water'] as const);
  const intent = lean?.intent ?? g.pick(INTENTS);
  const pole = g.pick(['none', 'yin', 'yang'] as const);
  const name = `${g.pick(g.chance(0.5) ? ELEMENT_EPITHETS[element] : INTENT_INFO[intent].epithets)} ${g.pick(MEDIUM_INFO[m].noun)}`;
  return { id: `${m}-${element}-${intent}-${tier}-${g.int(1e6)}`, name, medium: m, element, pole, intent, force: Math.round((0.8 + tier * 0.16 + g.next() * 0.25) * 100) / 100, cost: 6 + tier * 4, tier };
}
export const barehanded = (beast: boolean): Art => ({ id: 'plain', name: beast ? 'teeth and luck' : 'bare hands', medium: beast ? 'claw' : 'fist', element: 'none', pole: 'none', intent: 'break', force: 0.75, cost: 0, tier: 0 });

/** Two mastered arts folded into one. Kin elements feed it, hostile ones make it stronger and hungrier. */
export function fuse(a: Art, b: Art, g: Rng): { art: Art; note: string } {
  const kin = a.element !== 'none' && b.element !== 'none' && (GENERATES[a.element] === b.element || GENERATES[b.element] === a.element);
  const clash = a.element !== 'none' && b.element !== 'none' && (OVERCOMES[a.element] === b.element || OVERCOMES[b.element] === a.element);
  const poles = a.pole !== b.pole && a.pole !== 'none' && b.pole !== 'none';
  const tier = Math.max(a.tier, b.tier) + 1;
  const element = b.element === 'none' ? a.element : a.element === 'none' || g.chance(0.5) ? b.element : a.element;
  const force = Math.max(a.force, b.force) + 0.18 + (kin ? 0.12 : 0) + (clash ? 0.26 : 0) + (poles ? 0.1 : 0);
  const cost = Math.round((a.cost + b.cost) * (kin ? 0.7 : clash ? 1.25 : 0.9));
  const medium = MEDIUM_INFO[a.medium].combat >= MEDIUM_INFO[b.medium].combat ? a.medium : b.medium;
  const name = `${g.pick(ELEMENT_EPITHETS[element])} ${g.pick(INTENT_INFO[a.intent].epithets)} ${g.pick(MEDIUM_INFO[medium].noun)}`;
  const note = kin ? 'One feeds the other like wood under flame.' : clash ? 'They hate each other, and the hatred is the point. It will cost you to use.' : poles ? 'Yin turns over into yang halfway through the stroke.' : 'The seam still shows, but it holds.';
  return { art: { id: `fused-${g.int(1e9)}`, name, medium, element, pole: poles ? 'none' : a.pole, intent: g.chance(0.5) ? a.intent : b.intent, force: Math.round(force * 100) / 100, cost, tier, from: [a.name, b.name] }, note };
}
/** How well one art answers another: intent first, then element. */
export function matchup(a: Art, b: Art): number {
  let m = 1;
  if (INTENT_INFO[a.intent].beats === b.intent) m += 0.12;
  if (INTENT_INFO[b.intent].beats === a.intent) m -= 0.1;
  if (a.element !== 'none' && b.element !== 'none') { if (OVERCOMES[a.element] === b.element) m += 0.1; if (OVERCOMES[b.element] === a.element) m -= 0.08; }
  return m;
}
export const artAbout = (a: Art): string => {
  const bits = [a.medium === 'spell' ? 'qi art' : a.medium === 'breath' ? 'inner method' : a.medium, a.element === 'none' ? null : a.element, a.pole === 'none' ? null : a.pole].filter(Boolean).join(', ');
  return `${bits[0]?.toUpperCase()}${bits.slice(1)}. It ${INTENT_INFO[a.intent].line}.${a.from ? ` Made from ${a.from.join(' and ')}.` : ''}`;
};
