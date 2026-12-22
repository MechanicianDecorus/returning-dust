import type { Personality } from './attributes.ts';

export const POLICIES = ['train', 'recruit', 'relief', 'trade', 'tithe', 'raid', 'patrol', 'parley', 'seclude', 'purge', 'tend'] as const;
export type Policy = (typeof POLICIES)[number];

export const POLICY_INFO: Record<Policy, { name: string; about: string; temperament: Partial<Personality> }> = {
  train: { name: 'Drill the disciples', about: 'Everyone sweats. The faction grows stronger and poorer.', temperament: { reverence: 0.4, ambition: 0.3 } },
  recruit: { name: 'Open the gate', about: 'Take in new disciples from the towns.', temperament: { ambition: 0.6, mercy: 0.2 } },
  relief: { name: 'Open the granary', about: 'Feed and heal the towns at the faction’s expense.', temperament: { mercy: 1, greed: -0.8, honour: 0.3 } },
  trade: { name: 'Send out the caravans', about: 'Escorts and commerce. Coin for everyone.', temperament: { greed: 0.5, guile: 0.3, wrath: -0.3 } },
  tithe: { name: 'Collect the dues', about: 'Squeeze the towns that shelter under the banner.', temperament: { greed: 1, mercy: -0.7, honour: -0.2 } },
  raid: { name: 'Strike a rival', about: 'Take by night what cannot be bought by day.', temperament: { wrath: 0.8, ambition: 0.6, mercy: -0.6, honour: -0.2 } },
  patrol: { name: 'Clear the roads', about: 'Hunt bandits and be seen doing it.', temperament: { honour: 0.8, wrath: 0.2, mercy: 0.1 } },
  parley: { name: 'Mend a quarrel', about: 'Send tea, a gift, and someone patient.', temperament: { wrath: -0.8, guile: 0.4, mercy: 0.2 } },
  seclude: { name: 'Close the gates', about: 'Practise behind walls and let the season pass.', temperament: { reverence: 0.7, ambition: -0.6 } },
  purge: { name: 'Clean the house', about: 'Look for traitors until some are found.', temperament: { wrath: 0.6, guile: 0.6, mercy: -0.7 } },
  tend: { name: 'Tend the land', about: 'Terraces, wells, spirit veins. Slow work that lasts.', temperament: { reverence: 0.5, greed: 0.1, wrath: -0.4 } },
};

export type FactionKind = 'hall' | 'sect' | 'garrison';
export interface Doctrine {
  id: string; name: string; kind: FactionKind; leaning: 'orthodox' | 'unorthodox' | 'demonic' | 'state';
  creed: string; about: string;
  weights: Partial<Record<Policy, number>>;
  /** Pull on the personalities of those who rise in it. */
  mould: Partial<Personality>;
}
const d = (x: Doctrine): Doctrine => x;
export const DOCTRINES: Record<string, Doctrine> = {
  chivalry: d({ id: 'chivalry', name: 'The Open Hand', kind: 'hall', leaning: 'orthodox', creed: 'See a wrong on the road, get down from the horse.', about: 'Old-fashioned chivalry, with the debts that come of it.', weights: { patrol: 1, relief: 0.7, train: 0.4, raid: -0.6, tithe: -0.7 }, mould: { honour: 0.4, mercy: 0.3 } }),
  lineage: d({ id: 'lineage', name: 'The Unbroken Line', kind: 'hall', leaning: 'orthodox', creed: 'The master’s master is watching.', about: 'Forms copied without error for eleven generations, including the errors.', weights: { train: 1, seclude: 0.5, purge: 0.4, recruit: -0.3, trade: -0.3 }, mould: { reverence: 0.5, honour: 0.2 } }),
  ledger: d({ id: 'ledger', name: 'The Weighed Coin', kind: 'hall', leaning: 'unorthodox', creed: 'A friend is a debt that has not come due.', about: 'Escort bureau, pawnshop and army in one courtyard.', weights: { trade: 1, tithe: 0.6, recruit: 0.4, relief: -0.6, parley: 0.4 }, mould: { greed: 0.4, guile: 0.3 } }),
  redknife: d({ id: 'redknife', name: 'The Red Knife', kind: 'hall', leaning: 'demonic', creed: 'Fear is honest.', about: 'They were driven off somebody else’s mountain once, and mean never to be again.', weights: { raid: 1, tithe: 0.8, purge: 0.5, train: 0.3, relief: -1, parley: -0.6 }, mould: { wrath: 0.4, mercy: -0.4 } }),
  stillness: d({ id: 'stillness', name: 'The Still Pool', kind: 'sect', leaning: 'orthodox', creed: 'Do not stir what is settling.', about: 'Cultivators who regard the world below as a noise in the next room.', weights: { seclude: 1, tend: 0.8, train: 0.5, raid: -0.8, tithe: -0.2, relief: -0.1 }, mould: { reverence: 0.4, wrath: -0.3 } }),
  furnace: d({ id: 'furnace', name: 'The Patient Furnace', kind: 'sect', leaning: 'unorthodox', creed: 'Everything is an ingredient.', about: 'Alchemists first, neighbours second. The towns grow their herbs and are paid, usually.', weights: { tend: 1, trade: 0.7, tithe: 0.5, recruit: 0.3, relief: 0.1 }, mould: { greed: 0.3, guile: 0.2 } }),
  lantern: d({ id: 'lantern', name: 'The Lantern Vow', kind: 'sect', leaning: 'orthodox', creed: 'We were mortals. We will remember it.', about: 'Descend one year in ten to heal, judge and be stared at.', weights: { relief: 1, patrol: 0.6, recruit: 0.4, seclude: -0.3, tithe: -0.8 }, mould: { mercy: 0.5, honour: 0.3 } }),
  hunger: d({ id: 'hunger', name: 'The Hungry Sky', kind: 'sect', leaning: 'demonic', creed: 'Heaven eats. So may we.', about: 'Fast roads to power, paved with whoever was standing there.', weights: { raid: 0.9, tithe: 0.9, purge: 0.6, train: 0.5, relief: -1 }, mould: { ambition: 0.5, mercy: -0.5 } }),
  throne: d({ id: 'throne', name: 'The Throne’s Arm', kind: 'garrison', leaning: 'state', creed: 'By order.', about: 'Taxes, roads, gallows, granaries. The commander changes; the paperwork does not.', weights: { patrol: 0.8, tithe: 0.6, relief: 0.2, recruit: 0.2, seclude: -1, raid: -0.3 }, mould: { honour: 0.1, reverence: 0.2 } }),
};
/** Founding doctrines that make good neighbours, meaning bad ones. */
export const CONTRASTS: readonly (readonly [hall: string, sect: string])[] = [
  ['chivalry', 'hunger'], ['chivalry', 'stillness'], ['redknife', 'lantern'], ['redknife', 'stillness'],
  ['ledger', 'lantern'], ['ledger', 'stillness'], ['lineage', 'furnace'], ['lineage', 'hunger'], ['chivalry', 'furnace'],
];
export const RANKS: Record<FactionKind, readonly string[]> = {
  hall: ['outer disciple', 'inner disciple', 'core disciple', 'elder', 'hall master'],
  sect: ['servant disciple', 'outer disciple', 'inner disciple', 'elder', 'sect master'],
  garrison: ['recruit', 'soldier', 'captain', 'deputy', 'commander'],
};
