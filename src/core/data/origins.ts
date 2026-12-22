import type { AttrId } from './attributes.ts';
import type { SpeciesId } from './species.ts';

export type SkillId = 'medicine' | 'alchemy' | 'herbs' | 'letters' | 'stealth' | 'trade' | 'craft';
export const SKILLS: Record<SkillId, { name: string; about: string; world: 'mortal' | 'immortal' | 'common' }> = {
  medicine: { name: 'Medicine', about: 'Reading signs, choosing principles, steady needles.', world: 'mortal' },
  alchemy: { name: 'Alchemy', about: 'Holding fire and essence in the same breath.', world: 'immortal' },
  herbs: { name: 'Herb-lore', about: 'Knowing what grows where, and what it is not.', world: 'common' },
  letters: { name: 'Letters', about: 'Reading, writing, and the friends that come with them.', world: 'mortal' },
  stealth: { name: 'Stealth', about: 'Not being where people look.', world: 'common' },
  trade: { name: 'Trade', about: 'Prices, tempers and scales.', world: 'mortal' },
  craft: { name: 'Labour', about: 'Fields, nets, looms and kilns.', world: 'mortal' },
};

export interface Origin {
  id: string; species: SpeciesId; name: string; blurb: string;
  attrs: Partial<Record<AttrId, number>>;
  skills: Partial<Record<SkillId, number>>;
  silver: number;
  items: Record<string, number>;
  /** Odds of a latent spirit root. */
  root: number;
  start: 'village' | 'town' | 'city' | 'hall' | 'wild' | 'grave' | 'shrine';
  flags?: readonly string[];
  occupation?: string;
}
const o = (x: Origin): Origin => x;
export const ORIGINS: Record<string, Origin> = {
  peasant: o({ id: 'peasant', species: 'human', name: 'Farmer’s child', blurb: 'Fourth of five. Your hands knew the hoe before the brush. You leave at fourteen because there is one bowl fewer than there are mouths.', attrs: { vigor: 2, will: 1, presence: -1 }, skills: { craft: 18, herbs: 8 }, silver: 0.6, items: {}, root: 0.05, start: 'village', occupation: 'farmhand' }),
  apprentice: o({ id: 'apprentice', species: 'human', name: 'Physician’s apprentice', blurb: 'You ground roots for a master who died of what he was treating. He left you nine needles and a list of people who had not paid.', attrs: { insight: 2, spirit: 1, vigor: -1 }, skills: { medicine: 22, herbs: 18, letters: 12 }, silver: 3, items: { needles: 1, perilla: 3, honeysuckle: 2, poria: 2 }, root: 0.05, start: 'town', occupation: 'physician' }),
  scholar: o({ id: 'scholar', species: 'human', name: 'Fallen house', blurb: 'There were eleven courtyards. Then a memorial, a seal, and carts in the rain. You kept one book and the habit of standing straight.', attrs: { insight: 3, presence: 1, vigor: -2 }, skills: { letters: 34, trade: 8 }, silver: 9, items: { silk: 1 }, root: 0.06, start: 'city', flags: ['ruined-house'], occupation: 'letter-writer' }),
  escort: o({ id: 'escort', species: 'human', name: 'Escort’s orphan', blurb: 'Your mother’s convoy never reached the pass. The bureau gave you her sword and her last month’s wages. Someone in this prefecture knows the rest.', attrs: { vigor: 1, grace: 2, will: 1, insight: -1 }, skills: { stealth: 10, trade: 6 }, silver: 2, items: { sword: 1 }, root: 0.05, start: 'town', flags: ['blood-debt', 'trained'], occupation: 'escort' }),
  cripple: o({ id: 'cripple', species: 'human', name: 'Crippled youth', blurb: 'A fall, or a push. The meridians of your left side are knotted like wet rope, and no hall will have you. You have had a great deal of time to think.', attrs: { vigor: -3, insight: 3, spirit: 2, will: 3, grace: -2 }, skills: { letters: 14, herbs: 6 }, silver: 1, items: {}, root: 0.3, start: 'village', flags: ['knotted-meridian'], occupation: 'basket-weaver' }),
  prodigy: o({ id: 'prodigy', species: 'human', name: 'Child of odd weather', blurb: 'Snow fell indoors on the night you were born. Your parents told nobody. You have felt something pull at you from the mountains ever since, like a hook set gently.', attrs: { spirit: 4, insight: 1, will: -1, presence: 1, vigor: -1 }, skills: { letters: 8 }, silver: 1, items: {}, root: 1, start: 'village', flags: ['watched'], occupation: 'farmhand' }),

  denborn: o({ id: 'denborn', species: 'huli-jing', name: 'Den-born kit', blurb: 'Third of a litter under a fallen pine. The others went on being foxes.', attrs: { grace: 2, vigor: 1 }, skills: { stealth: 22, herbs: 6 }, silver: 0, items: {}, root: 0, start: 'wild' }),
  shrinefox: o({ id: 'shrinefox', species: 'huli-jing', name: 'Shrine fox', blurb: 'You were raised on offerings behind a road-shrine, and learned early that people talk to things that do not answer.', attrs: { presence: 2, insight: 1, vigor: -1 }, skills: { stealth: 14, letters: 4 }, silver: 0, items: { wine: 1 }, root: 0, start: 'shrine' }),
  hunted: o({ id: 'hunted', species: 'huli-jing', name: 'Last of the litter', blurb: 'Hunters took the den in autumn. You were in the reeds. You remember one voice, one laugh, and the smell of realgar.', attrs: { will: 3, spirit: 1, presence: -1 }, skills: { stealth: 28 }, silver: 0, items: {}, root: 0, start: 'wild', flags: ['blood-debt'] }),

  cliffpine: o({ id: 'cliffpine', species: 'spirit-plant', name: 'Cliff pine', blurb: 'A seed in a crack. Wind from every side. You learned to hold before you learned anything else.', attrs: { will: 3, vigor: 1, presence: -1 }, skills: {}, silver: 0, items: {}, root: 0, start: 'wild' }),
  wellpeach: o({ id: 'wellpeach', species: 'spirit-plant', name: 'Peach by the well', blurb: 'Somebody spat out a stone. Now there are blossoms over a village well, and everyone tells you things without knowing it.', attrs: { presence: 3, insight: 1, will: -1 }, skills: {}, silver: 0, items: {}, root: 0, start: 'village' }),
  gravecypress: o({ id: 'gravecypress', species: 'spirit-plant', name: 'Battlefield cypress', blurb: 'Four thousand men are lying under you. They were in a hurry once.', attrs: { spirit: 3, presence: -2, insight: 1 }, skills: {}, silver: 0, items: {}, root: 0, start: 'grave' }),
};

export interface Ambition { id: string; name: string; about: string; for: readonly SpeciesId[] }
export const AMBITIONS: Record<string, Ambition> = {
  healer: { id: 'healer', name: 'Leave fewer graves', about: 'Heal fifty people with your own hands.', for: ['human', 'huli-jing'] },
  master: { id: 'master', name: 'The seat at the end of the hall', about: 'Lead a hall, a sect or a garrison.', for: ['human', 'huli-jing'] },
  house: { id: 'house', name: 'A lamp in every window', about: 'Marry, raise three children, and live to meet a grandchild.', for: ['human'] },
  vengeance: { id: 'vengeance', name: 'The name you never say', about: 'Find who made you an orphan, and finish it. Forgiving them also counts.', for: ['human', 'huli-jing'] },
  legacy: { id: 'legacy', name: 'Ink outlasts', about: 'Write a manual worth stealing.', for: ['human', 'huli-jing'] },
  summit: { id: 'summit', name: 'The last step of the road', about: 'Reach the Innate realm as a mortal.', for: ['human'] },
  veil: { id: 'veil', name: 'What is above the clouds', about: 'Cross the veil and establish a foundation.', for: ['human'] },
  face: { id: 'face', name: 'A face of one’s own', about: 'Grow a second tail and live a full year among people, undiscovered.', for: ['huli-jing'] },
  tails: { id: 'tails', name: 'Count to three', about: 'Grow the third tail.', for: ['huli-jing'] },
  grove: { id: 'grove', name: 'Shade for a thousand', about: 'Become a place people come to: worship, shelter, story.', for: ['spirit-plant'] },
  bloom: { id: 'bloom', name: 'To see the other side of the hill', about: 'Bloom an avatar and walk.', for: ['spirit-plant'] },
  outlast: { id: 'outlast', name: 'Outlast the dynasty', about: 'Be standing when the banners change.', for: ['spirit-plant'] },
};
