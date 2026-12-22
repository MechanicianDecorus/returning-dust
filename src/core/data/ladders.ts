import type { Cap } from './caps.ts';

export type TrackId = 'martial' | 'immortal' | 'yaoguai' | 'flora' | 'yin' | 'body';

export interface Realm {
  id: string;
  name: string;
  gloss: string;
  /** Position on the one power scale shared by every track. */
  might: number;
  /** Months of steady practice, for a middling talent in fitting land, to fill this realm. */
  need: number;
  /** Difficulty of the wall at its peak, 0 to 1. */
  wall: number;
  /** Natural years this realm can sustain. 0: the species' own span plus `years`. */
  lifespan: number;
  /** Extra years granted on top of a species' own span, for ladders that stay mortal. */
  years: number;
  /** Ambient qi (0-100, higher in upper realms) needed to advance inside this realm. */
  qi: number;
  /** How far a natural unit of practice stretches here. */
  scale: 'days' | 'months' | 'years' | 'centuries' | 'millennia' | 'eras';
  tribulation?: 'heart' | 'thunder' | 'heaven';
  caps?: readonly Cap[];
  /** Tails, for fox spirits. */
  tails?: number;
}
export interface Track { id: TrackId; name: string; about: string; realms: readonly Realm[] }

type Row = [id: string, name: string, might: number, need: number, wall: number, life: number, years: number, qi: number, scale: Realm['scale'], gloss: string, extra?: Partial<Realm>];
const rows = (list: readonly Row[]): Realm[] =>
  list.map(([id, name, might, need, wall, lifespan, years, qi, scale, gloss, extra]) =>
    ({ id, name, might, need, wall, lifespan, years, qi, scale, gloss, ...extra }));

export const TRACKS: Record<TrackId, Track> = {
  martial: {
    id: 'martial', name: 'The martial road', about: 'Neili grown from breath and labour. It needs no spirit root, only years.',
    realms: rows([
      ['uninitiated', 'Uninitiated', 4, 10, 0.05, 0, 0, 0, 'days', 'Strong arms or weak ones, but no method behind them.'],
      ['third-rate', 'Body Conditioning', 10, 30, 0.15, 0, 2, 0, 'days', 'Third-rate by the reckoning of the jianghu. Skin and sinew have been taught to obey.'],
      ['second-rate', 'Meridian Opening', 18, 60, 0.3, 0, 4, 0, 'months', 'Second-rate. The first channels are open and neili answers when called.'],
      ['first-rate', 'Grand Circulation', 30, 130, 0.45, 0, 6, 0, 'months', 'First-rate. Neili runs the full circuit without being led.'],
      ['postnatal', 'Postnatal Peak', 44, 210, 0.66, 0, 10, 0, 'years', 'The furthest that food, breath and effort can carry a body.'],
      ['innate', 'Innate', 62, 460, 0.88, 0, 22, 0, 'years', 'Xiantian. Breath returns to how it was before birth; age loosens its grip.'],
      ['grandmaster', 'Martial Grandmaster', 88, 900, 0.97, 0, 45, 25, 'years', 'One in a generation. The art is no longer practised; it is simply what they do.'],
      ['mythic', 'Void-Shattering', 125, 900, 1, 0, 80, 60, 'years', 'A threshold spoken of in stories, where a fist leaves a mark on emptiness.', { tribulation: 'thunder' }],
    ]),
  },
  immortal: {
    id: 'immortal', name: 'The immortal ladder', about: 'Qi drawn from heaven and earth through a spirit root. It outlasts everyone you knew before it.',
    realms: rows([
      ['qi-condensation', 'Qi Condensation', 34, 200, 0.55, 120, 0, 18, 'months', 'Drawing loose qi into the dantian, thread by thread.', { caps: ['qisense'] }],
      ['foundation', 'Foundation Establishment', 112, 900, 0.75, 240, 0, 44, 'years', 'Qi thickens to liquid and lays a floor that everything later must stand on.', { tribulation: 'heart' }],
      ['golden-core', 'Golden Core', 330, 2600, 0.85, 500, 0, 82, 'years', 'The liquid sea folds into a single gold pill.', { tribulation: 'thunder' }],
      ['nascent-soul', 'Nascent Soul', 950, 7200, 0.9, 1100, 0, 125, 'centuries', 'The core hatches an infant self that can outlive the flesh.', { tribulation: 'thunder' }],
      ['soul-formation', 'Soul Formation', 2700, 16000, 0.92, 2200, 0, 180, 'centuries', 'Deity Transformation. The infant grown and seated; the world begins to answer to moods.', { tribulation: 'heaven' }],
      ['void-refinement', 'Void Refinement', 7600, 14000, 0.94, 4500, 0, 250, 'centuries', 'Practising with emptiness as the material.', { tribulation: 'heaven' }],
      ['body-integration', 'Body Integration', 21000, 30000, 0.95, 9000, 0, 340, 'millennia', 'Soul, flesh and law are fused and can no longer be wounded apart.', { tribulation: 'heaven' }],
      ['mahayana', 'Mahayana', 60000, 60000, 0.96, 18000, 0, 450, 'millennia', 'The last mortal summit. Heaven starts to pay attention.', { tribulation: 'heaven' }],
      ['transcendence', 'Tribulation Transcendence', 170000, 90000, 0.98, 30000, 0, 600, 'millennia', 'Lightning, fire, wind and one’s own heart, until nothing mortal is left to burn.', { tribulation: 'heaven' }],
      ['earth-immortal', 'Earth Immortal', 480000, 240000, 0.97, 100000, 0, 900, 'millennia', 'Immortal, but bound to a land.'],
      ['heavenly-immortal', 'Heavenly Immortal', 1.4e6, 480000, 0.97, 300000, 0, 1300, 'millennia', 'True immortality, written on the upper registers.'],
      ['golden-immortal', 'Golden Immortal', 4e6, 960000, 0.98, 1e6, 0, 1900, 'eras', 'A body that calamities pass around.'],
      ['taiyi', 'Taiyi Golden Immortal', 1.2e7, 2e6, 0.98, 4e6, 0, 2700, 'eras', 'The five qi return to origin.'],
      ['daluo', 'Daluo Golden Immortal', 3.6e7, 5e6, 0.99, 2e7, 0, 3800, 'eras', 'Outside the river of time, looking at its banks.'],
      ['quasi-saint', 'Dao Lord', 1.1e8, 1.2e7, 0.995, 1e8, 0, 5200, 'eras', 'Quasi-Saint. A law of the world wears this person’s face.'],
      ['dao-ancestor', 'Dao Ancestor', 3.3e8, 1e9, 1, 1e9, 0, 9000, 'eras', 'Primordial. What others call the dao is partly their habit.'],
    ]),
  },
  yaoguai: {
    id: 'yaoguai', name: 'The road of beasts', about: 'A beast that wakes, drinks the moon and learns, tail by tail, to be mistaken for a person.',
    realms: rows([
      ['wild', 'Wild Kit', 3, 10, 0.05, 0, 4, 0, 'days', 'Hunger, warmth, and the beginning of a name for them.', { tails: 1 }],
      ['awakened', 'Awakened Fox', 9, 46, 0.2, 0, 30, 8, 'months', 'It knows that it is a fox. Most never do.', { tails: 1, caps: ['qisense'] }],
      ['moon-drinking', 'Moon-Drinking Fox', 22, 150, 0.4, 0, 90, 14, 'months', 'Moonlight pools in the belly. The throat learns human words.', { tails: 1, caps: ['speech', 'charm'] }],
      ['guise', 'Two-Tailed Fox', 48, 440, 0.6, 0, 200, 22, 'years', 'A second tail, and with it a human guise that mostly holds.', { tails: 2, caps: ['guise'] }],
      ['yao-core', 'Three-Tailed Fox', 118, 1100, 0.78, 0, 400, 44, 'years', 'A demon core turns in the belly. Equal to Foundation Establishment.', { tails: 3, tribulation: 'thunder' }],
      ['great-yao', 'Five-Tailed Fox', 340, 1000, 0.86, 0, 900, 82, 'centuries', 'A great yaoguai, whose dreams are weather for lesser minds.', { tails: 5, tribulation: 'thunder' }],
      ['demon-king', 'Seven-Tailed Fox', 1000, 3600, 0.92, 0, 2200, 130, 'centuries', 'A demon king with a court and a grudge older than the dynasty.', { tails: 7, tribulation: 'heaven' }],
      ['celestial-fox', 'Nine-Tailed Fox', 3000, 9000, 0.96, 0, 6000, 200, 'millennia', 'Celestial fox. Empires have been mislaid for less.', { tails: 9, tribulation: 'heaven' }],
    ]),
  },
  flora: {
    id: 'flora', name: 'The patience of roots', about: 'Growth without motion. The world comes to you, or it does not.',
    realms: rows([
      ['sprout', 'Sprout', 1, 24, 0.05, 0, 60, 0, 'months', 'Two leaves and a preference for light.'],
      ['rooted', 'Rooted Awareness', 6, 160, 0.2, 0, 200, 8, 'years', 'The roots feel footsteps and begin to tell them apart.', { caps: ['qisense'] }],
      ['sapling', 'Spirit Sapling', 18, 700, 0.4, 0, 500, 16, 'years', 'Sleepers near the trunk dream in its voice.', { caps: ['dreamspeech', 'charm'] }],
      ['heartwood', 'Hundred-Ring Heartwood', 46, 1900, 0.6, 0, 1200, 24, 'years', 'Pollen that clouds minds; bark that turns an axe.'],
      ['avatar', 'Avatar Bloom', 112, 4200, 0.78, 0, 3000, 44, 'centuries', 'A body of leaf and light that can walk a little way from the trunk.', { caps: ['avatar', 'speech', 'hands', 'walk'], tribulation: 'thunder' }],
      ['ancient', 'Ancient Spirit Tree', 330, 3000, 0.88, 0, 9000, 82, 'centuries', 'A grove that thinks.', { tribulation: 'thunder' }],
      ['world-root', 'World-Root', 1000, 9000, 0.95, 0, 30000, 130, 'millennia', 'Ley-lines bend to drink from it.', { tribulation: 'heaven' }],
    ]),
  },
  yin: {
    id: 'yin', name: 'The yin road', about: 'What the dead become when something holds them here.',
    realms: rows([
      ['wisp', 'Wandering Wisp', 2, 24, 0.1, 0, 60, 10, 'months', 'A feeling that has lost its person.'],
      ['shade', 'Grave Shade', 14, 96, 0.35, 0, 200, 18, 'years', 'It remembers a name and a wrong.'],
      ['ghost-general', 'Ghost General', 60, 300, 0.6, 0, 600, 30, 'years', 'Lesser dead gather behind it.'],
      ['ghost-core', 'Ghost Core', 330, 900, 0.86, 0, 1500, 82, 'centuries', 'Yin qi as dense as gold.', { tribulation: 'thunder' }],
      ['yama-seat', 'Seat of Yama', 1000, 4000, 0.94, 0, 9000, 130, 'millennia', 'It judges.', { tribulation: 'heaven' }],
    ]),
  },
  body: {
    id: 'body', name: 'The body road', about: 'No spirit root, no pills: only flesh, broken and mended harder.',
    realms: rows([
      ['copper-skin', 'Copper Skin', 26, 90, 0.4, 0, 20, 10, 'months', 'Blades skid.'],
      ['iron-bone', 'Iron Bone', 84, 260, 0.68, 0, 60, 25, 'years', 'Hammers break.'],
      ['jade-marrow', 'Jade Marrow', 310, 900, 0.86, 0, 300, 82, 'years', 'Blood heavy as mercury.', { tribulation: 'thunder' }],
      ['undying-flesh', 'Undying Flesh', 960, 3600, 0.93, 0, 1500, 125, 'centuries', 'A severed hand remembers where it belongs.', { tribulation: 'heaven' }],
    ]),
  },
};

export const SUBSTAGES = ['Early', 'Mid', 'Late', 'Peak'] as const;
export interface Standing { realm: number; prog: number }

export const realmOf = (track: TrackId, realm: number): Realm => {
  const list = TRACKS[track].realms;
  return list[Math.min(realm, list.length - 1)] as Realm;
};
/** `prog` runs 0 to 1 inside a realm. At 1 the being is Half-Step to the next. */
export function standingName(track: TrackId, s: Standing): string {
  const r = realmOf(track, s.realm);
  const next = TRACKS[track].realms[s.realm + 1];
  if (s.prog >= 1 && next) return `Half-Step ${next.name}`;
  return `${SUBSTAGES[Math.min(3, Math.floor(s.prog * 4))]} ${r.name}`;
}
export function standingMight(track: TrackId, s: Standing): number {
  const r = realmOf(track, s.realm);
  const next = TRACKS[track].realms[s.realm + 1];
  return next ? r.might + (next.might - r.might) * 0.72 * Math.min(1, s.prog) : r.might;
}
