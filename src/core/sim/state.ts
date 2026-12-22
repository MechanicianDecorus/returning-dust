import type { Attributes, AttrId, Personality } from '../data/attributes.ts';
import type { Art } from '../data/arts.ts';
import type { FactionKind, Policy } from '../data/doctrines.ts';
import type { Standing, TrackId } from '../data/ladders.ts';
import type { SkillId } from '../data/origins.ts';
import type { SpeciesId } from '../data/species.ts';
import type { Sex } from '../data/names.ts';
import type { Exam, SignId } from '../data/conditions.ts';
import type { Flame } from '../data/recipes.ts';
import type { HexKey } from '../kernel/hex.ts';
import type { SettlementKind, SiteKind, Terrain } from '../world/region.ts';

/** Ids carry their kind: n NPC, s settlement, f faction, x site, i relic, g grave, life:N a past or present player life. */
export type Id = string;
export type Register = 'noir' | 'classical' | 'ledger' | 'mythic';

// ---------------------------------------------------------------- truth

export interface Settlement {
  id: Id; kind: SettlementKind; name: string; q: number; r: number;
  pop: number;
  /** Months of food in store. */
  grain: number;
  order: number; wealth: number; health: number;
  plague: { id: string; level: number } | null;
  corpse: number;
  /** What the town half-believes about foxes, 0 to 100. */
  suspicion: number;
  patron: Id | null;
  lastHarvest: number;
}
export interface Illness { id: string; severity: number; since: number }
export type NpcAmbition = 'rise' | 'wealth' | 'family' | 'peace' | 'mastery' | 'revenge' | 'heaven';
export interface Secret { kind: 'killer' | 'embezzler' | 'root' | 'affair' | 'informer' | 'forger'; about?: Id; text: string }
export interface Npc {
  id: Id; family: string; given: string; sex: Sex; born: number;
  died: number | null; cause: string | null;
  home: Id; job: string; faction: Id | null; rank: number;
  nature: Personality; attrs: Attributes;
  martial: Standing; immortal: Standing | null; root: number;
  ill: Illness | null; wounds: number;
  spouse: Id | null; mother: Id | null; father: Id | null; kids: Id[];
  gen: number;
  wealth: number; fame: number; epithet: string | null;
  speech: Speech; creed: number; ambition: NpcAmbition; secret: Secret | null;
  /** Feeling toward others, -100 to 100. Keys are ids, including life:N. */
  regard: Record<Id, number>;
  arts: Art[];
  /** Natural years, fixed at birth. Hidden from everyone. */
  span: number;
}
export type Speech = 'rustic' | 'market' | 'scholar' | 'jianghu' | 'official' | 'sect';

export interface Faction {
  id: Id; kind: FactionKind; name: string; doctrine: string; seat: Id; founded: number;
  treasury: number; strength: number; discipline: number; prestige: number;
  relations: Record<Id, number>;
  policy: Policy; policySince: number;
  /** An NPC id, a life id when the player rules, or null between masters. */
  leader: Id | null;
  orders: Policy | null;
  ended: number | null;
  annals: { t: number; text: string }[];
}
export type KarmaKind = 'favour' | 'grudge' | 'oath' | 'blood' | 'love' | 'teaching';
export interface Thread { id: number; from: Id; to: Id; kind: KarmaKind; weight: number; why: string; t: number; settled: number | null }
export interface Rumour {
  id: number; t: number; kind: string; subject: Id; place: Id; tone: 'good' | 'ill' | 'plain'; weight: number;
  text: string;
  /** When each settlement hears it, and through how many mouths. */
  reach: Record<Id, { t: number; hops: number }>;
}
export interface Site { id: Id; kind: SiteKind; name: string; q: number; r: number; hidden: number; spent: number; lastUsed: number; occupant: Id | null }
export interface Grave { id: Id; q: number; r: number; who: Id; name: string; t: number; text: string }
export interface HexDelta { qi?: number; corpse?: number; foraged?: number; felled?: number; grove?: number }
export type RelicLoc = { at: 'hex'; q: number; r: number } | { at: 'npc'; id: Id } | { at: 'pc' } | { at: 'town'; id: Id };
export interface Relic {
  id: Id; kind: 'sword' | 'pendant' | 'cauldron' | 'hairpin' | 'bell' | 'manual' | 'token';
  name: string; about: string; might: number; art: Art | null; teaches: { skill: SkillId; level: number } | null;
  loc: RelicLoc; maker: Id | null; history: string[];
}
export interface RealmState {
  dynasty: string; reign: string; emperor: string; emperorBorn: number; reignYear: number; mandate: number;
  provinces: { unrest: number; harvest: number }[]; changes: { t: number; text: string }[];
}

export interface Injury { id: number; name: string; part: 'meridian' | 'bone' | 'flesh' | 'foundation' | 'poison' | 'heart'; severity: number; t: number }
export interface RootNode {
  id: number; x: number; y: number; kind: 'soil' | 'water' | 'stone' | 'corpse' | 'vein' | 'rival' | 'mycelium' | 'relic' | 'footing';
  depth: number; held: boolean; known: boolean; links: number[]; left: number;
}
export interface RootNet { nodes: RootNode[]; thread: number }
export interface PlayerBody {
  life: number; species: SpeciesId; origin: string; family: string; given: string; sex: Sex; born: number;
  q: number; r: number; home: HexKey | null;
  attrs: Attributes; span: number;
  hp: number; force: number;
  /** Food, prey or water, 0 to 100. */
  fed: number;
  mood: number;
  silver: number; stones: number;
  items: Record<string, number>;
  standing: Partial<Record<TrackId, Standing>>;
  /** Hidden. 0 none; 1 muddy (five elements) to 5 pure. */
  root: number; rootKnown: boolean;
  severed: boolean;
  tox: number; demon: number;
  buff: { cultivate: number; breakthrough: number };
  skills: Partial<Record<SkillId, number>>;
  arts: { art: Art; mastery: number }[];
  injuries: Injury[];
  faction: { id: Id; rank: number; merit: number; joined: number } | null;
  spouse: Id | null; kids: Id[];
  guise: { family: string; given: string; sex: Sex } | null;
  /** Watches spent among people in a guise without being found out. */
  hiddenDays: number;
  fame: number; infamy: number; epithet: string | null;
  ambition: string; ambitionDone: number | null;
  tally: { healed: number; lost: number; killed: number; spared: number; brewed: number; duels: number; taught: number; sheltered: number; worship: number; preyed: number };
  flags: Record<string, number>;
  milestones: { t: number; text: string }[];
  roots: RootNet | null;
  occupation: string | null;
}

export type LatentKind = 'place' | 'person' | 'art' | 'skill' | 'secret' | 'grudge' | 'relic' | 'work';
export interface Latent {
  id: Id; life: number; kind: LatentKind; title: string;
  /** Ids or hex keys that stir it. */
  anchors: Id[]; depth: number; stage: 0 | 1;
  fragment: string; truth: string;
  grant: { art?: Art; skill?: { id: SkillId; level: number }; site?: Id; relic?: Id; npc?: Id; recipe?: string };
}
export interface Soul { merit: number; sin: number; strength: number; latents: Latent[]; aptitude: Partial<Record<SkillId, number>> }

export interface WorldTruth {
  realm: RealmState;
  settlements: Record<Id, Settlement>;
  factions: Record<Id, Faction>;
  npcs: Record<Id, Npc>;
  sites: Record<Id, Site>;
  graves: Grave[];
  relics: Record<Id, Relic>;
  threads: Thread[];
  rumours: Rumour[];
  hexDeltas: Record<HexKey, HexDelta>;
  soul: Soul;
  pc: PlayerBody | null;
  pending: Pending | null;
  nextId: number;
  /** One line per notable event, for the soak report and later histories. */
  annals: { t: number; text: string }[];
}

// ---------------------------------------------------------------- pending scenes: the hidden half

export interface Combatant { id: Id | null; name: string; might: number; hp: number; max: number; art: Art; temper: number; mercy: number; honour: number; greed: number; kind: 'person' | 'beast' | 'band' }
export interface Battle {
  phase: 0 | 1 | 2 | 3 | 4; foe: Combatant; why: string; stakes: 'spar' | 'blood' | 'robbery' | 'hunt' | 'exorcism' | 'felling';
  edge: number; posture: 'even' | 'press' | 'stall' | 'feign'; pcMax: number; used: string[]; ally: Id | null; knownFoe: boolean; after: AfterBattle | null; terrain: Terrain; scars: number;
}
export type AfterBattle = { kind: 'site'; id: Id } | { kind: 'duty' } | { kind: 'trial'; faction: Id } | { kind: 'challenge'; faction: Id; target: Id } | { kind: 'vengeance'; npc: Id };
export interface PatientCase { npc: Id | null; name: string; condition: string; severity: number; signs: Record<Exam, SignId>; seen: Partial<Record<Exam, { sign: SignId; sure: boolean }>>; poor: boolean; complaint: string; fee: number }
export interface Firing { recipe: string; herbs: string[]; step: 0 | 1 | 2 | 3; error: number; heat: number; trail: { flame: Flame; note: string }[] }
export type Pending =
  | { kind: 'story'; id: string; npc: Id | null; other: Id | null; site: Id | null; n: number }
  | { kind: 'patient'; c: PatientCase }
  | { kind: 'furnace'; f: Firing }
  | { kind: 'battle'; b: Battle }
  | { kind: 'talk'; npc: Id; turns: number; warmth: number; dream: boolean; asked: string[] }
  | { kind: 'veil'; opening: 'sect' | 'cave' | 'patron'; patron: Id | null; ties: { id: Id; name: string; bond: string; done: string | null }[] }
  | { kind: 'death'; cause: string }
  | { kind: 'samsara'; vessels: Vessel[]; years: number; picked: number | null };
export interface Vessel { species: SpeciesId; origin: string; family: string; given: string; sex: Sex; q: number; r: number; text: string; omen: string; mother: Id | null }

// ---------------------------------------------------------------- mind

export type Certainty = 'rumoured' | 'seen';
export interface KnownHex { q: number; r: number; terrain: Terrain; s: 1 | 2; qi: number | null; river: HexKey | null; road: boolean; t: number }
export interface KnownPlace { id: Id; kind: SettlementKind | SiteKind | 'grave' | 'abode'; name: string; q: number; r: number; s: Certainty; t: number; source: string; facts: string[] }
export interface KnownPerson {
  id: Id; name: string; epithet: string | null; sex: Sex; age: number; t: number; place: string; job: string; faction: string | null; rank: string | null;
  strength: string; regard: number; regardWord: string; nature: string[]; notes: string[]; dead: string | null; kin: string | null;
}
export interface KnownFaction { id: Id; kind: FactionKind; name: string; creed: string; leader: string | null; policy: string | null; might: string; relations: { name: string; word: string }[]; standing: string; t: number; gone: boolean }
export interface KnownRumour { id: number; text: string; t: number; place: string; at: Id; tone: Rumour['tone'] }
export interface Memory { id: Id; life: number; kind: LatentKind; title: string; text: string; stage: 'fragment' | 'awakened'; t: number }
export interface KnownThread { with: Id; name: string; kind: KarmaKind; mine: boolean; weight: number; why: string; settled: boolean }
export interface CharacterKnowledge {
  hexes: Record<HexKey, KnownHex>;
  places: Record<Id, KnownPlace>;
  roads: { a: Id; b: Id; path: HexKey[]; grade: string; s: Certainty }[];
  people: Record<Id, KnownPerson>;
  factions: Record<Id, KnownFaction>;
  rumours: KnownRumour[];
  memories: Memory[];
  threads: KnownThread[];
  lore: { conditions: string[]; recipes: string[]; firings: Record<string, string[]>; };
  realmMap: 0 | 1 | 2;
  reign: string; reignSince: number;
  self: SelfView | null;
  here: HereView | null;
  mapRev: number;
}
export interface SelfView {
  name: string; species: SpeciesId; speciesName: string; origin: string; sex: Sex; age: number; ageWord: string; occupation: string | null; epithet: string | null;
  caps: string[]; attrs: Attributes; hp: number; hpMax: number; force: number; forceMax: number; forceName: string;
  fed: number; fedName: string; mood: number; silver: number; stones: number;
  tracks: { id: TrackId; name: string; standing: string; realm: string; gloss: string; prog: number; wall: boolean; next: string | null; note: string | null }[];
  might: number; root: string | null; severed: boolean; tox: number; demon: number;
  skills: { id: SkillId; name: string; level: number; word: string; about: string; world: string }[];
  arts: { id: string; name: string; about: string; mastery: number }[];
  injuries: { name: string; severity: number; about: string }[];
  items: { id: string; name: string; n: number; about: string; kind: string }[];
  relics: { id: Id; name: string; about: string; history: string[] }[];
  faction: { id: Id; name: string; rank: string; merit: number; need: number | null } | null;
  spouse: string | null; kids: string[]; guise: string | null; ambition: { name: string; about: string; done: boolean; progress: string };
  fame: number; infamy: number; tally: PlayerBody['tally']; home: string | null; tails: number | null;
  roots: { nodes: { id: number; x: number; y: number; kind: string; held: boolean; reach: boolean; left: number }[]; links: [number, number][]; thread: number } | null;
}
export interface HereView {
  q: number; r: number; terrain: Terrain; title: string; text: string; settlement: Id | null; site: Id | null; qi: number | null; qiWord: string | null;
  people: Id[]; market: { id: string; name: string; price: number; coin: 'silver' | 'stones'; about: string }[]; sellMul: number; graves: string[]; suspicion: string | null;
}

// ---------------------------------------------------------------- archive

export interface PastLife {
  life: number; name: string; species: SpeciesId; origin: string; born: number; died: number; age: number; cause: string; epithet: string | null;
  summit: string; epitaph: string[]; milestones: { t: number; text: string }[]; ledger: { label: string; value: string }[]; ambition: { name: string; done: boolean }; mourners: string[]; heirlooms: string[]; grave: { q: number; r: number } | null; place: string;
}
export interface PlayerArchive { lives: PastLife[]; seals: { t: number; text: string }[] }

// ---------------------------------------------------------------- the whole

export interface Choice { id: string; label: string; hint?: string; disabled?: string; mood?: 'grave' | 'warm' | 'sharp' }
export interface Scene { kind: Pending['kind']; register: Register; title: string; body: string[]; choices: Choice[]; panel?: ScenePanel }
export type ScenePanel =
  | { kind: 'patient'; name: string; signs: { exam: Exam; text: string | null; sure: boolean }[]; candidates: { name: string; about: string; fit: number }[] }
  | { kind: 'furnace'; recipe: string; target: number[]; have: number[]; potency: number; body: number; herbs: string[]; trail: { flame: string; note: string }[]; notes: string[]; step: number }
  | { kind: 'battle'; you: { name: string; hp: number; force: number }; foe: { name: string; hp: number; word: string; art: string }; phase: string; edge: number }
  | { kind: 'talk'; npc: Id; name: string; warmth: number }
  | { kind: 'samsara'; vessels: { species: SpeciesId; name: string; origin: string; text: string; omen: string }[]; years: number; picked: number | null };
export interface FeedEntry { n: number; t: number; reg: Register; text: string; kind: 'prose' | 'ledger' | 'memory' | 'fate' | 'speech' }

export interface GameState {
  v: 1; seed: string; t: number; turn: number; mode: 'free' | 'sealed';
  truth: WorldTruth; mind: CharacterKnowledge; archive: PlayerArchive;
  scene: Scene | null; feed: FeedEntry[]; feedN: number;
}
export type { AttrId };
export const npcName = (n: { family: string; given: string }): string => `${n.family} ${n.given}`;
export const lifeId = (n: number): Id => `life:${n}`;
export const link = (id: Id, text: string): string => `[[${id}|${text}]]`;
