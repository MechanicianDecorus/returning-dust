import type { AttrId } from './attributes.ts';
import type { Element } from './herbs.ts';

/** Arts are composed along axes; nothing here is a fixed list of moves. */
export type Medium = 'fist' | 'sword' | 'step' | 'breath' | 'claw' | 'spell' | 'pollen';
export type Intent = 'break' | 'pierce' | 'bind' | 'flow' | 'terror' | 'mercy' | 'deceive';
export interface Art {
  id: string; name: string; medium: Medium; element: Element | 'none'; pole: 'yin' | 'yang' | 'none';
  intent: Intent; force: number; cost: number; tier: number; from?: readonly string[];
}
export const MEDIUM_INFO: Record<Medium, { noun: readonly string[]; attr: AttrId; combat: number; about: string }> = {
  fist: { noun: ['Palm', 'Fist', 'Hand'], attr: 'vigor', combat: 1, about: 'Open hand and closed.' },
  sword: { noun: ['Sword Record', 'Blade Canon', 'Sword Form'], attr: 'grace', combat: 1.12, about: 'Wants a sword in hand.' },
  step: { noun: ['Step', 'Lightness Art'], attr: 'grace', combat: 0.6, about: 'For arriving first and leaving first.' },
  breath: { noun: ['Heart Method', 'Breathing Canon'], attr: 'insight', combat: 0.7, about: 'Inner method. Speeds practice.' },
  claw: { noun: ['Claw', 'Fang'], attr: 'grace', combat: 1, about: 'What a beast has instead of a sword.' },
  spell: { noun: ['Incantation', 'Seal'], attr: 'spirit', combat: 1.25, about: 'Shaped qi. Needs qi to shape.' },
  pollen: { noun: ['Pollen', 'Fragrance'], attr: 'spirit', combat: 0.95, about: 'What drifts from leaf and flower.' },
};
export const INTENT_INFO: Record<Intent, { epithets: readonly string[]; beats: Intent; line: string }> = {
  break: { epithets: ['Mountain-Splitting', 'Stone-Drum', 'Gate-Breaking'], beats: 'bind', line: 'goes through the guard rather than around it' },
  pierce: { epithets: ['Needle-Rain', 'Heron-Beak', 'Thread-Passing'], beats: 'break', line: 'finds the one gap and lives in it' },
  bind: { epithets: ['Willow-Knot', 'Coiling-Silk', 'Nine-Ring'], beats: 'flow', line: 'closes on the wrist, then the elbow, then the breath' },
  flow: { epithets: ['Autumn-Water', 'Drifting-Cloud', 'Long-River'], beats: 'pierce', line: 'gives way, and is suddenly behind' },
  terror: { epithets: ['Ghost-Lantern', 'Bone-Whistle', 'Black-Wind'], beats: 'mercy', line: 'smells of a grave opened in rain' },
  mercy: { epithets: ['Returning-Spring', 'Bodhi', 'Empty-Hand'], beats: 'terror', line: 'strikes to stop, not to end' },
  deceive: { epithets: ['Mirror-Flower', 'Paper-Moon', 'False-Dawn'], beats: 'break', line: 'is not where it was, and perhaps never was' },
};
export const ELEMENT_EPITHETS: Record<Element | 'none', readonly string[]> = {
  wood: ['Green-Bough', 'Verdant', 'Spring-Thunder'], fire: ['Crimson', 'Ember', 'Southern-Flame'], earth: ['Yellow-Earth', 'Tomb-Heavy', 'Loess'],
  metal: ['White-Frost', 'Iron', 'Autumn-Steel'], water: ['Black-Water', 'Cold-Spring', 'Deep-Pool'], none: ['Plain', 'Nameless', 'Old-Road'],
};
