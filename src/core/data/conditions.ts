import type { Principle } from './herbs.ts';

export const EXAMS = ['look', 'listen', 'ask', 'pulse'] as const;
export type Exam = (typeof EXAMS)[number];
export const EXAM_INFO: Record<Exam, { name: string; verb: string }> = {
  look: { name: 'Look', verb: 'Study the tongue and complexion' },
  listen: { name: 'Listen', verb: 'Listen to the breath and voice' },
  ask: { name: 'Ask', verb: 'Ask how it began' },
  pulse: { name: 'Pulse', verb: 'Take the pulse at three depths' },
};
/** What each examination can show. Several conditions share each sign, so one is never enough. */
export const SIGNS = {
  pale: { exam: 'look', text: 'The tongue is pale and the lips have no blood in them.' },
  red: { exam: 'look', text: 'The tongue is red with a dry yellow coat.' },
  dusky: { exam: 'look', text: 'Dusky spots stand along the tongue’s edge; the nails are purple.' },
  greasy: { exam: 'look', text: 'A thick, greasy coat covers the tongue.' },
  sallow: { exam: 'look', text: 'The skin is sallow as old paper and the flesh has fallen in.' },
  wetcough: { exam: 'listen', text: 'A wet cough, low in the chest.' },
  drycough: { exam: 'listen', text: 'A dry cough that will not bring anything up.' },
  faint: { exam: 'listen', text: 'The voice is faint and stops for breath mid-sentence.' },
  raving: { exam: 'listen', text: 'The talk runs fast and answers people who are not in the room.' },
  even: { exam: 'listen', text: 'The breath is even. Now and then, a sigh.' },
  chills: { exam: 'ask', text: 'Chills first, then aching at the nape. It came on in a day.' },
  thirst: { exam: 'ask', text: 'Burning thirst. Cold water helps, but not for long.' },
  fixedpain: { exam: 'ask', text: 'A pain that stays in one place and hates to be pressed.' },
  flux: { exam: 'ask', text: 'Loose bowels, five and six times a night.' },
  sleepless: { exam: 'ask', text: 'No sleep. Sweat at night and thoughts that circle.' },
  coldlimbs: { exam: 'ask', text: 'The hands and feet have gone cold and will not warm at the fire.' },
  floating: { exam: 'pulse', text: 'The pulse floats: there at a touch, gone under pressure.' },
  rapid: { exam: 'pulse', text: 'The pulse is rapid and strong.' },
  choppy: { exam: 'pulse', text: 'The pulse is choppy, a knife scraping bamboo.' },
  slippery: { exam: 'pulse', text: 'The pulse is slippery, beads rolling in a dish.' },
  thready: { exam: 'pulse', text: 'The pulse is a thread. You have to hunt for it.' },
  tight: { exam: 'pulse', text: 'The pulse is tight as a twisted rope.' },
  scattered: { exam: 'pulse', text: 'The pulse scatters, races and trips over itself.' },
} as const satisfies Record<string, { exam: Exam; text: string }>;
export type SignId = keyof typeof SIGNS;

export interface Condition {
  id: string; name: string; about: string;
  cure: Principle; helps: Principle; harms: Principle;
  signs: Record<Exam, SignId>;
  /** A less typical presentation, seen in about a quarter of patients. */
  atypical: Partial<Record<Exam, SignId>>;
  lethal: number;
  plague?: true;
  onlyMartial?: true;
  weight: number;
  complaint: readonly string[];
}
const c = (x: Condition): Condition => x;
export const CONDITIONS: Record<string, Condition> = {
  windcold: c({ id: 'windcold', name: 'Wind-Cold', about: 'The common invader. It enters at the nape and should be shown out the same way.', cure: 'release', helps: 'warm', harms: 'tonify', signs: { look: 'pale', listen: 'wetcough', ask: 'chills', pulse: 'floating' }, atypical: { pulse: 'tight' }, lethal: 0.03, weight: 10, complaint: ['cannot stop shivering', 'has been wrapped in three quilts since the market', 'aches “as if carried here by the feet”'] }),
  dampheat: c({ id: 'dampheat', name: 'Damp-Heat Fever', about: 'Summer’s sickness. Fire under a wet blanket.', cure: 'clear', helps: 'drain', harms: 'warm', signs: { look: 'greasy', listen: 'faint', ask: 'thirst', pulse: 'slippery' }, atypical: { look: 'red', pulse: 'rapid' }, lethal: 0.09, weight: 7, complaint: ['burns in the afternoon and is well by morning', 'smells of the paddy even indoors'] }),
  stasis: c({ id: 'stasis', name: 'Blood Stasis', about: 'An old blow or a fall. Blood that stopped and never set off again.', cure: 'move', helps: 'warm', harms: 'clear', signs: { look: 'dusky', listen: 'even', ask: 'fixedpain', pulse: 'choppy' }, atypical: { listen: 'faint' }, lethal: 0.05, weight: 7, complaint: ['fell from a roof in spring and has not been right since', 'took a staff across the ribs “from a friend”'] }),
  consumption: c({ id: 'consumption', name: 'Lung Consumption', about: 'A slow fire that eats its own lamp. It wants feeding, not quenching.', cure: 'tonify', helps: 'clear', harms: 'move', signs: { look: 'red', listen: 'drycough', ask: 'sleepless', pulse: 'thready' }, atypical: { look: 'pale' }, lethal: 0.16, weight: 4, complaint: ['hides a stained handkerchief', 'is thinner than the last time anyone looked'] }),
  flux: c({ id: 'flux', name: 'Autumn Flux', about: 'Bad water. Where there is one there will be twenty.', cure: 'drain', helps: 'detox', harms: 'tonify', signs: { look: 'greasy', listen: 'faint', ask: 'flux', pulse: 'slippery' }, atypical: { look: 'sallow' }, lethal: 0.14, plague: true, weight: 3, complaint: ['cannot stand, and the neighbour’s boy is the same', 'drank from the lower well'] }),
  redspot: c({ id: 'redspot', name: 'Red-Spot Pestilence', about: 'Whole streets go quiet. The old physicians walked in anyway, with vinegar on their sleeves.', cure: 'detox', helps: 'clear', harms: 'warm', signs: { look: 'red', listen: 'raving', ask: 'thirst', pulse: 'rapid' }, atypical: { ask: 'chills' }, lethal: 0.22, plague: true, weight: 2, complaint: ['has spots at the wrist and talks to a dead sister', 'was left at the door; whoever brought them ran'] }),
  coldbi: c({ id: 'coldbi', name: 'Cold-Damp Joints', about: 'What ferrymen and laundresses retire with.', cure: 'warm', helps: 'move', harms: 'clear', signs: { look: 'pale', listen: 'even', ask: 'fixedpain', pulse: 'tight' }, atypical: { look: 'greasy' }, lethal: 0.01, weight: 7, complaint: ['can foretell rain with one knee', 'cannot close either hand'] }),
  spleen: c({ id: 'spleen', name: 'Hollow Spleen', about: 'Too little food for too long, or too much worry for one stomach.', cure: 'tonify', helps: 'drain', harms: 'clear', signs: { look: 'sallow', listen: 'faint', ask: 'flux', pulse: 'thready' }, atypical: { ask: 'coldlimbs' }, lethal: 0.07, weight: 7, complaint: ['eats and stays hungry', 'sits down halfway through every task'] }),
  grief: c({ id: 'grief', name: 'Knotted Grief', about: 'Nothing is wrong with the body except the person in it.', cure: 'settle', helps: 'move', harms: 'detox', signs: { look: 'pale', listen: 'even', ask: 'sleepless', pulse: 'tight' }, atypical: { pulse: 'thready' }, lethal: 0.04, weight: 6, complaint: ['says it is nothing', 'was sent by a daughter who is waiting outside'] }),
  deviation: c({ id: 'deviation', name: 'Qi Deviation', about: 'Practice turned inward. Neili leaves its channels and burns what it finds.', cure: 'settle', helps: 'move', harms: 'tonify', signs: { look: 'dusky', listen: 'raving', ask: 'fixedpain', pulse: 'scattered' }, atypical: { look: 'red' }, lethal: 0.2, onlyMartial: true, weight: 4, complaint: ['practised a page out of order', 'broke a table without meaning to'] }),
  venom: c({ id: 'venom', name: 'Venom', about: 'Fang, sting or cup. The body does not care which.', cure: 'detox', helps: 'move', harms: 'tonify', signs: { look: 'dusky', listen: 'faint', ask: 'coldlimbs', pulse: 'scattered' }, atypical: { listen: 'raving' }, lethal: 0.24, weight: 3, complaint: ['put a hand into the woodpile', 'took ill at a banquet where nobody else did'] }),
  gravechill: c({ id: 'gravechill', name: 'Grave Chill', about: 'Corpse qi in the marrow. Common in tomb-robbers and those who live downwind of old wars.', cure: 'warm', helps: 'detox', harms: 'drain', signs: { look: 'pale', listen: 'faint', ask: 'coldlimbs', pulse: 'tight' }, atypical: { look: 'sallow' }, lethal: 0.12, weight: 3, complaint: ['breath smokes indoors', 'found a bronze cup in a field and wishes otherwise'] }),
};
