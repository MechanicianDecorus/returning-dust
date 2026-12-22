/**
 * What a speaker is allowed to work from. Built from knowledge and from the NPC's own public face.
 * This file must not import truth: the leak tests check the import list and the output.
 */
export const INTENTS = ['negotiate', 'deceive', 'threaten', 'share_rumor', 'offer_trade', 'propose_oath', 'mentor_guide', 'probe_identity', 'attack', 'dismiss', 'converse'] as const;
export type Intent = (typeof INTENTS)[number];

export interface Face {
  id: string; name: string; epithet: string | null; age: number; sex: 'f' | 'm'; job: string; house: string | null; rank: string | null; place: string;
  register: 'rustic' | 'market' | 'scholar' | 'jianghu' | 'official' | 'sect'; traits: string[]; creed: string; wants: string;
  mood: 'hostile' | 'cold' | 'neutral' | 'warm' | 'devoted'; feeling: string; ill: boolean;
  history: { kind: string; why: string; theyOwe: boolean }[];
  rumours: string[]; hides: string[];
}
export interface Listener { name: string; looks: string; reputation: string; gap: string; kin: string | null; dream: boolean; standing: 'mortal' | 'cultivator' }
export interface Ruling { stance: string; ok: boolean; because: string }
export interface Packet {
  npc: Omit<Face, 'hides' | 'rumours'>;
  listener: Listener;
  scene: { place: string; when: string; turn: number; so_far: string[] };
  known_rumours: string[];
  player_says: string;
  engine_ruling: Ruling;
  allowed_intents: Intent[];
  forbidden_topics: string[];
}
export interface Reply { dialogue: string; subtext_cue: string; proposed_intent: Intent }

export function buildPacket(face: Face, listener: Listener, scene: Packet['scene'], says: string, ruling: Ruling, allowed: Intent[]): Packet {
  const { hides, rumours, ...npc } = face;
  return { npc, listener, scene, known_rumours: rumours.slice(0, 3), player_says: says.slice(0, 280), engine_ruling: ruling, allowed_intents: allowed, forbidden_topics: hides };
}
/** Accept a reply only if it has the right shape and stays inside the lines. Anything else is null and the engine speaks. */
export function validateReply(raw: unknown, allowed: readonly Intent[]): Reply | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.dialogue !== 'string' || !o.dialogue.trim()) return null;
  const clean = (s: string, n: number): string => s.replace(/\[\[|\]\]|[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const intent = INTENTS.includes(o.proposed_intent as Intent) && allowed.includes(o.proposed_intent as Intent) ? (o.proposed_intent as Intent) : 'converse';
  return { dialogue: clean(o.dialogue, 700), subtext_cue: typeof o.subtext_cue === 'string' ? clean(o.subtext_cue, 160) : '', proposed_intent: intent };
}
