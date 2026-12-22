export const ATTRS = ['vigor', 'grace', 'insight', 'spirit', 'presence', 'will'] as const;
export type AttrId = (typeof ATTRS)[number];
export type Attributes = Record<AttrId, number>;
export const ATTR_INFO: Record<AttrId, { name: string; about: string }> = {
  vigor: { name: 'Vigor', about: 'Bone, breath and blood. Sets how much hurt the body holds and how long it lasts.' },
  grace: { name: 'Grace', about: 'Lightness and timing. First blow, clean escape, quiet step.' },
  insight: { name: 'Insight', about: 'How quickly meaning is grasped from a manual, a pulse or a stone.' },
  spirit: { name: 'Spirit', about: 'Strength of the soul. Feeds qi arts and carries memory across deaths.' },
  presence: { name: 'Presence', about: 'How others lean toward you, or give way.' },
  will: { name: 'Will', about: 'What stays standing when the rest gives out. Breaks bottlenecks and heart demons.' },
};
export const attrs = (vigor: number, grace: number, insight: number, spirit: number, presence: number, will: number): Attributes =>
  ({ vigor, grace, insight, spirit, presence, will });

/** Personality axes, each -1 to 1. */
export const AXES = ['mercy', 'honour', 'greed', 'ambition', 'guile', 'wrath', 'reverence'] as const;
export type Axis = (typeof AXES)[number];
export type Personality = Record<Axis, number>;
export const AXIS_WORDS: Record<Axis, [low: string, high: string]> = {
  mercy: ['pitiless', 'soft-hearted'],
  honour: ['faithless', 'upright'],
  greed: ['open-handed', 'grasping'],
  ambition: ['content', 'hungry to rise'],
  guile: ['plain-spoken', 'devious'],
  wrath: ['slow to anger', 'quick to anger'],
  reverence: ['irreverent', 'devout'],
};
