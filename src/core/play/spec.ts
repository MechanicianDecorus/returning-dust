/** What may be asked for at birth. Kept apart from birth itself so that the creation screen can check a life without loading a world. */
import type { Attributes } from '../data/attributes.ts';
import { ATTRS } from '../data/attributes.ts';
import type { Sex } from '../data/names.ts';
import { AMBITIONS, ORIGINS, type Ambition } from '../data/origins.ts';
import type { SpeciesId } from '../data/species.ts';
import { SPECIES } from '../data/species.ts';

export interface LifeSpec { species: SpeciesId; origin: string; family: string; given: string; sex: Sex; ambition: string; bonus: Partial<Attributes> }
export const BONUS_POINTS = 4;

/** What somebody who starts like this could want. Revenge needs somebody to have it on. */
export const ambitionsFor = (origin: string): Ambition[] => { const o = ORIGINS[origin]; return o ? Object.values(AMBITIONS).filter((a) => a.for.includes(o.species) && (a.id !== 'vengeance' || !!o.flags?.includes('blood-debt'))) : []; };
/** Refuse a life the rules do not allow. Returns why, or null. */
export function checkSpec(x: LifeSpec): string | null {
  const o = ORIGINS[x.origin]; if (!o || !SPECIES[x.species] || o.species !== x.species) return 'That beginning does not belong to that body.';
  if (!ambitionsFor(x.origin).some((a) => a.id === x.ambition)) return 'That is not something this body can want.';
  const spent = ATTRS.map((a) => x.bonus[a] ?? 0); if (spent.some((n) => n < 0 || n > 3 || !Number.isInteger(n)) || spent.reduce((a, b) => a + b, 0) > BONUS_POINTS) return `You have ${BONUS_POINTS} points, and no more than three may go to one thing.`;
  if (![x.family, x.given].every((s) => typeof s === 'string' && s.length <= 24 && !/[[\]|<>{}$]/.test(s)) || !x.given.trim()) return 'That name cannot be written down.';
  return null;
}
