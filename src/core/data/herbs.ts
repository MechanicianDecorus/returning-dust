/** Treatment principles of mortal medicine. */
export const PRINCIPLES = {
  release: { name: 'Release the exterior', about: 'Open the pores and let the invader out. For what has only just come in.' },
  clear: { name: 'Clear heat', about: 'Cool a fire that has settled in blood or belly.' },
  warm: { name: 'Warm the channels', about: 'Drive out cold that has lodged in joints or marrow.' },
  move: { name: 'Move the blood', about: 'Break what has pooled and stuck.' },
  drain: { name: 'Drain damp', about: 'Lead out turbid water. For bowels and swelling.' },
  tonify: { name: 'Tonify', about: 'Feed what is empty. Never feed what is full.' },
  detox: { name: 'Expel toxin', about: 'Fight poison, venom and pestilence head on.' },
  settle: { name: 'Settle the spirit', about: 'Calm a heart that will not lie down.' },
} as const;
export type Principle = keyof typeof PRINCIPLES;

/** wood, fire, earth, metal, water */
export type Five = readonly [number, number, number, number, number];
export const ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'] as const;
export type Element = (typeof ELEMENTS)[number];

export type TerrainTag = 'plain' | 'forest' | 'bamboo' | 'hills' | 'mountain' | 'marsh' | 'river' | 'grave' | 'steppe';

interface HerbBase { id: string; name: string; where: readonly TerrainTag[]; seasons: readonly number[]; rarity: number; price: number; about: string }
export interface MortalHerb extends HerbBase { kind: 'herb'; principles: readonly Principle[]; toxic: number }
export interface SpiritHerb extends HerbBase { kind: 'spirit'; five: Five; potency: number; toxic: number; minQi: number }
export type Herb = MortalHerb | SpiritHerb;

const h = (id: string, name: string, principles: readonly Principle[], where: readonly TerrainTag[], seasons: readonly number[], rarity: number, price: number, toxic: number, about: string): MortalHerb =>
  ({ kind: 'herb', id, name, principles, where, seasons, rarity, price, toxic, about });
const s = (id: string, name: string, five: Five, potency: number, where: readonly TerrainTag[], seasons: readonly number[], minQi: number, rarity: number, price: number, toxic: number, about: string): SpiritHerb =>
  ({ kind: 'spirit', id, name, five, potency, where, seasons, minQi, rarity, price, toxic, about });

const HERB_LIST: readonly Herb[] = [
  h('perilla', 'Purple Perilla', ['release'], ['plain', 'hills', 'forest'], [0, 1, 2], 0.2, 0.05, 0, 'Grows by every ditch. Bruise a leaf and it smells of rain.'),
  h('ephedra', 'Ephedra Stem', ['release', 'warm'], ['steppe', 'hills'], [2], 0.45, 0.12, 1, 'Opens the breath. Too much opens the heart too.'),
  h('honeysuckle', 'Gold-and-Silver Flower', ['clear', 'detox'], ['hills', 'forest', 'plain'], [1], 0.3, 0.1, 0, 'Picked before it opens.'),
  h('coptis', 'Bitter Coptis', ['clear'], ['forest', 'mountain'], [2, 3], 0.5, 0.2, 0, 'So bitter that children confess to things.'),
  h('aconite', 'Treated Aconite', ['warm'], ['mountain', 'hills'], [1, 2], 0.6, 0.25, 3, 'Boiled for a day it saves. Boiled for an hour it is what the widow used.'),
  h('cinnamon', 'Cinnamon Twig', ['warm', 'release'], ['forest', 'hills'], [0, 1], 0.35, 0.15, 0, 'Warms from the inside outward.'),
  h('safflower', 'Safflower', ['move'], ['plain', 'steppe'], [1], 0.35, 0.12, 0, 'Stains the fingers for a week.'),
  h('notoginseng', 'Three-Seven Root', ['move', 'tonify'], ['mountain', 'forest'], [2], 0.6, 0.5, 0, 'Every escort carries a pinch sewn into the collar.'),
  h('poria', 'Poria', ['drain', 'settle'], ['forest', 'mountain'], [2, 3], 0.35, 0.1, 0, 'Found by prodding the ground under dead pines.'),
  h('wormwood', 'Sweet Wormwood', ['drain', 'clear'], ['plain', 'marsh', 'river'], [1, 2], 0.25, 0.06, 0, 'Hung over doors at midsummer.'),
  h('astragalus', 'Astragalus', ['tonify'], ['steppe', 'hills', 'plain'], [2], 0.35, 0.15, 0, 'Soup for new mothers and old soldiers.'),
  h('ginseng', 'Wild Ginseng', ['tonify', 'settle'], ['mountain', 'forest'], [2], 0.88, 4, 0, 'Diggers tie it with red thread, or it walks.'),
  h('sevenleaf', 'Seven-Leaf Flower', ['detox'], ['forest', 'mountain', 'bamboo'], [1, 2], 0.55, 0.4, 2, 'One flower over seven leaves. For snakebite, or for sending someone the same way.'),
  h('realgar', 'Realgar', ['detox', 'warm'], ['mountain'], [0, 1, 2, 3], 0.6, 0.3, 3, 'Not a herb at all. Orange stone, ground fine. Foxes dislike it.'),
  h('jujube', 'Sour Jujube Seed', ['settle'], ['hills', 'plain'], [2], 0.35, 0.12, 0, 'For those who lie awake counting beams.'),
  h('lily', 'Lily Bulb', ['settle', 'clear'], ['hills', 'marsh', 'river'], [2, 3], 0.3, 0.1, 0, 'Pale scales, mild taste, sad reputation.'),

  s('azure-dew', 'Azure Dew Grass', [3, 0, 0, 0, 1], 2, ['hills', 'forest', 'river'], [0, 1], 22, 0.45, 2, 0, 'Holds one drop at dawn that is not water.'),
  s('sun-fern', 'Sun-Crow Fern', [0, 3, 1, 0, 0], 2, ['hills', 'mountain'], [1], 24, 0.5, 2.5, 1, 'Warm to the hand, even under snow.'),
  s('yellow-fungus', 'Yellow-Earth Fungus', [0, 0, 3, 1, 0], 2, ['forest', 'mountain', 'grave'], [2], 24, 0.5, 2.5, 0, 'Grows where something heavy was buried.'),
  s('frost-orchid', 'White-Frost Orchid', [0, 0, 0, 3, 1], 2, ['mountain'], [3, 0], 30, 0.6, 4, 1, 'Rings faintly when flicked.'),
  s('black-reed', 'Black-Water Reed', [1, 0, 0, 0, 3], 2, ['marsh', 'river'], [1, 2], 22, 0.45, 2, 1, 'Its reflection sways a moment late.'),
  s('moon-moss', 'Moon-Dew Moss', [0, 0, 1, 0, 2], 1, ['forest', 'grave', 'marsh', 'bamboo'], [0, 1, 2, 3], 18, 0.4, 1.2, 0, 'Bright on the third night after rain. Foxes roll in it.'),
  s('flame-lotus', 'Flamevein Lotus', [1, 4, 0, 0, 0], 3, ['marsh', 'mountain'], [1], 42, 0.78, 9, 2, 'Opens in boiling springs. Red veins, slow pulse.'),
  s('iron-vine', 'Iron-Marrow Vine', [0, 0, 1, 4, 0], 3, ['mountain'], [2, 3], 42, 0.78, 9, 1, 'It took a sword to cut and the sword was never the same.'),
  s('jade-fruit', 'Jade-Marrow Fruit', [1, 1, 3, 1, 1], 4, ['mountain'], [2], 52, 0.92, 40, 0, 'One tree, one fruit, thirty years. Something is usually waiting under it.'),
  s('bodhi-leaf', 'Heart-Clearing Leaf', [2, 0, 1, 0, 2], 3, ['bamboo', 'forest'], [0, 1], 38, 0.75, 8, 0, 'Held under the tongue, it makes lies taste of tin.'),
  s('hundred-ginseng', 'Hundred-Year Ginseng', [2, 1, 2, 0, 0], 3, ['mountain', 'forest'], [2], 34, 0.85, 14, 0, 'It has a face, and the face has opinions.'),
];
export const HERBS: Record<string, Herb> = Object.fromEntries(HERB_LIST.map((x) => [x.id, x]));
export const MORTAL_HERBS = HERB_LIST.filter((x): x is MortalHerb => x.kind === 'herb');
export const SPIRIT_HERBS = HERB_LIST.filter((x): x is SpiritHerb => x.kind === 'spirit');
