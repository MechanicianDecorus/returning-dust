import type { Five } from './herbs.ts';

export const FLAMES = ['gentle', 'steady', 'fierce', 'fold'] as const;
export type Flame = (typeof FLAMES)[number];
export const FLAME_INFO: Record<Flame, { name: string; about: string }> = {
  gentle: { name: 'Gentle flame', about: 'Banked coals and a slow breath of qi.' },
  steady: { name: 'Steady flame', about: 'Even heat, held.' },
  fierce: { name: 'Fierce flame', about: 'Everything the grate will give.' },
  fold: { name: 'Quench and fold', about: 'Seal the vents, drop the heat, turn the essence inward.' },
};
export const FIRINGS = ['Warming', 'Fusion', 'Condensing'] as const;
export const GRADES = ['Waste', 'Low', 'Middle', 'High', 'Supreme'] as const;

export interface Recipe {
  id: string; name: string; pill: string; about: string;
  /** Five-element shape the finished pill wants. */
  target: Five;
  /** Total potency needed among ingredients. */
  body: number;
  /** Correct flame for each firing. Hidden from the player until learned. */
  flames: readonly [Flame, Flame, Flame];
  /** Lowest immortal-equivalent might needed to hold the furnace. */
  minMight: number;
  difficulty: number;
  toxicity: number;
}
export const RECIPES: Record<string, Recipe> = {
  'qi-gathering': { id: 'qi-gathering', name: 'Qi-Gathering Pill', pill: 'qi-gathering', about: 'Draws loose qi to the dantian. The bread of early cultivators, and as exciting.', target: [3, 1, 1, 0, 2], body: 4, flames: ['gentle', 'steady', 'fold'], minMight: 20, difficulty: 0.25, toxicity: 3 },
  'meridian-mending': { id: 'meridian-mending', name: 'Meridian-Mending Pill', pill: 'meridian-mending', about: 'Knits torn channels in a night that is better slept through.', target: [2, 1, 3, 0, 1], body: 5, flames: ['steady', 'gentle', 'fold'], minMight: 34, difficulty: 0.4, toxicity: 4 },
  'clear-heart': { id: 'clear-heart', name: 'Clear-Heart Pill', pill: 'clear-heart', about: 'Quiets a heart demon. It does not answer it.', target: [2, 0, 1, 1, 3], body: 6, flames: ['gentle', 'gentle', 'fold'], minMight: 40, difficulty: 0.5, toxicity: 3 },
  'long-spring': { id: 'long-spring', name: 'Long-Spring Pill', pill: 'long-spring', about: 'Five more winters for a mortal body. One pill in a lifetime; a second does nothing.', target: [3, 1, 3, 0, 1], body: 7, flames: ['steady', 'steady', 'gentle'], minMight: 44, difficulty: 0.6, toxicity: 6 },
  'marrow-washing': { id: 'marrow-washing', name: 'Marrow-Washing Pill', pill: 'marrow-washing', about: 'Scours impurity from bone and root. Buy a second set of bedding.', target: [0, 2, 2, 3, 1], body: 8, flames: ['fierce', 'steady', 'fold'], minMight: 50, difficulty: 0.65, toxicity: 9 },
  foundation: { id: 'foundation', name: 'Foundation Pill', pill: 'foundation', about: 'Steadies the crossing into Foundation Establishment. Sects have burned for the recipe.', target: [1, 2, 3, 2, 1], body: 10, flames: ['steady', 'fierce', 'fold'], minMight: 60, difficulty: 0.8, toxicity: 10 },
};
