import { HERBS } from './herbs.ts';

export type ItemKind = 'herb' | 'spirit' | 'pill' | 'goods' | 'tool' | 'map';
export interface ItemDef { id: string; name: string; kind: ItemKind; price: number; about: string }

const def = (id: string, name: string, kind: ItemKind, price: number, about: string): ItemDef => ({ id, name, kind, price, about });
const EXTRA: readonly ItemDef[] = [
  def('qi-gathering', 'Qi-Gathering Pill', 'pill', 12, 'Speeds cultivation for a month.'),
  def('meridian-mending', 'Meridian-Mending Pill', 'pill', 20, 'Heals the worst injury you carry.'),
  def('clear-heart', 'Clear-Heart Pill', 'pill', 30, 'Lightens heart-demon weight.'),
  def('long-spring', 'Long-Spring Pill', 'pill', 80, 'Adds five years to a mortal span, once.'),
  def('marrow-washing', 'Marrow-Washing Pill', 'pill', 90, 'Raises Vigor and purifies the spirit root, twice at most.'),
  def('foundation', 'Foundation Pill', 'pill', 260, 'Makes the wall before Foundation Establishment much easier.'),
  def('needles', 'Silver Needles', 'tool', 3, 'Nine needles in an oiled case. Treats without herbs.'),
  def('sword', 'Tempered Sword', 'tool', 8, 'Plain, honest, sharp.'),
  def('furnace', 'Pill Furnace', 'tool', 60, 'A three-legged bronze furnace etched with a leaking array.'),
  def('trap', 'Snare and Caltrops', 'goods', 1.2, 'Laid before a fight, it takes the first charge out of someone.'),
  def('gu-powder', 'Numbing Powder', 'goods', 2, 'Thrown in the eyes or left on a cup. Not honourable. Effective.'),
  def('talisman', 'Thunder Talisman', 'goods', 15, 'One stroke of lightning, folded small.'),
  def('smoke', 'Smoke Pellets', 'goods', 1, 'For leaving.'),
  def('wine', 'Jar of Old Wine', 'goods', 0.4, 'Opens doors and mouths.'),
  def('silk', 'Bolt of Silk', 'goods', 2.5, 'A gift that says you know how gifts work.'),
  def('route-map', 'Merchant’s Route Map', 'map', 1.5, 'Roads and markets of the prefecture, by someone who has walked most of it.'),
  def('realm-map', 'Old Gazetteer of the Realm', 'map', 6, 'Forty years out of date and proud of it.'),
  def('site-map', 'Scrap of a Treasure Map', 'map', 2, 'A place, a cross, a wine stain.'),
];
export const ITEMS: Record<string, ItemDef> = {
  ...Object.fromEntries(Object.values(HERBS).map((h) => [h.id, def(h.id, h.name, h.kind, h.price, h.about)])),
  ...Object.fromEntries(EXTRA.map((x) => [x.id, x])),
};
export const itemName = (id: string): string => ITEMS[id]?.name ?? id;
/** Goods an ordinary town sells, beside mortal herbs. */
export const TOWN_GOODS = ['needles', 'sword', 'trap', 'gu-powder', 'smoke', 'wine', 'silk', 'route-map', 'realm-map', 'site-map'] as const;
/** Priced in spirit stones by sects and wandering cultivators. */
export const IMMORTAL_GOODS = ['furnace', 'talisman', 'qi-gathering', 'meridian-mending'] as const;
