/** Turn a typed line into one of the things the engine knows how to resolve. No model involved; the choice list is the limit. */
const WORDS: readonly [stance: string, re: RegExp][] = [
  ['leave', /\b(goodbye|farewell|good night|must go|have to go|take my leave|i('| a)?m leaving|see you)\b/],
  ['absolve', /\b(forgive you|let it go|it ends here|let it end)\b/],
  ['accuse', /\b(it was you|you killed|you sold|i know what you did|the pass)\b/],
  ['marry', /\b(marry|marriage|be my (wife|husband)|wed)\b/],
  ['oath', /\b(swear|sworn|oath|brotherhood|sisterhood|brothers|sisters)\b/],
  ['patron', /\b(immortal|cultivat|spirit root|the mountain|qi)\b/],
  ['duel', /\b(spar|bout|duel|fight me|cross (hands|swords)|test my|exchange pointers)\b/],
  ['threaten', /\b(kill you|hurt you|or else|break your|regret|hand it over|your money|threat|beg)\b/],
  ['amends', /\b(sorry|apolog|forgive me|make amends|make it right|my fault|compensat)\b/],
  ['reveal', /\b(remember me|another life|past life|i was (once )?|we knew|reborn|died and)\b/],
  ['treat', /\b(ill|sick|cough|fever|pale|unwell|examine|your pulse|let me look|physician)\b/],
  ['teach', /\b(teach|learn|train me|show me how|master, |instruct|disciple|lesson)\b/],
  ['court', /\b(beautiful|handsome|lovely|your eyes|pretty|walk with me|like you|missed you|charming)\b/],
  ['news', /\b(news|heard|rumou?r|what('| i)?s happening|gossip|going on|any word|tell me about the)\b/],
  ['probe', /\b(secret|hiding|truth|lying|not telling|really|what are you not|where were you|who was it)\b/],
  ['self', /\b(your (life|family|work|day|childhood)|about you(rself)?|who are you|how are you|where are you from|what do you want|are you happy)\b/],
  ['gift:wine', /\b(wine|drink with me|a drink)\b/], ['gift:silk', /\b(silk)\b/], ['gift:silver', /\b(silver|tael|money for you|take this)\b/],
];
/** The best stance for a line among those on offer. 'talk' is always possible: people do just talk. */
export function readIntent(text: string, offered: readonly string[]): string {
  const s = ` ${text.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ')} `;
  for (const [stance, re] of WORDS) if (offered.includes(stance) && re.test(s)) return stance;
  return 'talk';
}
