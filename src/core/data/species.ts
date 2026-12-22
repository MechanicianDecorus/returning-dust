import type { Cap } from './caps.ts';
import type { Attributes } from './attributes.ts';
import { attrs } from './attributes.ts';
import type { TrackId } from './ladders.ts';

export type SpeciesId = 'human' | 'huli-jing' | 'spirit-plant';

export interface Species {
  id: SpeciesId;
  name: string;
  plural: string;
  track: TrackId;
  caps: readonly Cap[];
  /** Natural years without any cultivation. */
  span: readonly [number, number];
  /** Age in years at which play begins. */
  startAge: number;
  base: Attributes;
  agency: 'body' | 'rooted' | 'tethered';
  about: string;
  playsLike: string;
}

export const SPECIES: Record<SpeciesId, Species> = {
  human: {
    id: 'human', name: 'Human', plural: 'humans', track: 'martial',
    caps: ['walk', 'hands', 'speech', 'sight', 'passes-human', 'needs-coin', 'marry', 'mortal-frame'],
    span: [58, 88], startAge: 14, base: attrs(8, 8, 8, 7, 8, 8), agency: 'body',
    about: 'Short-lived, talkative, and at home in every town.',
    playsLike: 'Work, train, heal, marry, feud, join a hall. Sixty or seventy years is enough for a whole story. Immortality is a rare door and costs everyone you know.',
  },
  'huli-jing': {
    id: 'huli-jing', name: 'Huli jing', plural: 'huli jing', track: 'yaoguai',
    caps: ['walk', 'trailwise', 'jaws', 'sight', 'nightsight', 'scent', 'beast-shaped', 'needs-prey', 'moonfed'],
    span: [12, 18], startAge: 1, base: attrs(6, 12, 8, 10, 10, 6), agency: 'body',
    about: 'A fox that has begun to think. Nights belong to it.',
    playsLike: 'Hunt, keep a den, drink moonlight, and learn speech and then a face. Among people you are a secret; every town keeps a tally of its suspicions.',
  },
  'spirit-plant': {
    id: 'spirit-plant', name: 'Spirit plant', plural: 'spirit plants', track: 'flora',
    caps: ['rooted', 'rootsense', 'needs-water'],
    span: [160, 320], startAge: 1, base: attrs(9, 2, 7, 11, 7, 11), agency: 'rooted',
    about: 'A tree or herb in which qi has begun to dream.',
    playsLike: 'You never leave the hillside. Grow a root network, choose what to spend each season on, and deal with whoever comes: woodcutters, lovers, the dying, the devout. Decades are short.',
  },
};
