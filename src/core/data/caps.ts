/** What a being can do. Everything that would be `if (species === …)` asks for one of these instead. */
export const CAPS = [
  'walk', 'rooted', 'trailwise', 'hands', 'jaws', 'speech', 'dreamspeech', 'literate',
  'sight', 'nightsight', 'scent', 'rootsense', 'qisense', 'passes-human', 'guise', 'charm',
  'needs-coin', 'needs-prey', 'needs-water', 'moonfed', 'marry', 'avatar', 'beast-shaped',
  // Ages as people do, may carry a spirit root, and so may step from the mortal ladder to the immortal one.
  'mortal-frame',
] as const;
export type Cap = (typeof CAPS)[number];
