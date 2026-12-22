/** What the screen is given. It is built from knowledge, the archive and the open page; the truth is not among the arguments. */
import { YEAR, moment, ordinal, yearOf } from '../kernel/time.ts';
import { CONDITIONS } from '../data/conditions.ts';
import { ITEMS } from '../data/items.ts';
import { RECIPES } from '../data/recipes.ts';
import type { Action } from '../play/commands.ts';
import type { CharacterKnowledge, FeedEntry, GameState, HereView, KnownFaction, KnownPerson, KnownPlace, KnownRumour, KnownThread, Memory, PastLife, Scene, SelfView } from '../sim/state.ts';
import { distance } from '../kernel/hex.ts';

/** The only parts of the state a view may be made from. */
export type Visible = Pick<GameState, 'mind' | 'archive' | 'scene' | 'feed' | 't' | 'turn' | 'mode' | 'seed'>;
export interface PlaceRow extends KnownPlace { away: number }
export interface View {
  seed: string; turn: number; t: number; mode: 'free' | 'sealed'; date: { text: string; season: string; watch: string; year: string };
  self: SelfView | null; here: HereView | null; people: Record<string, KnownPerson>; factions: KnownFaction[]; places: PlaceRow[]; rumours: (KnownRumour & { ago: string })[];
  memories: Memory[]; threads: KnownThread[]; sicknesses: { name: string; about: string }[]; recipes: { id: string; name: string; about: string; notes: string[] }[];
  lives: PastLife[]; seals: string[]; scene: Scene | null; feed: FeedEntry[]; actions: Action[]; mapRev: number; realmMap: CharacterKnowledge['realmMap']; line: string;
}
const DAYS = ['', 'new moon', 'waxing moon', 'full moon', 'waning moon'] as const;
const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export function dateText(mind: CharacterKnowledge, t: number): View['date'] {
  const m = moment(t), within = ((m.month - 1) % 3) as 0 | 1 | 2, year = mind.reign ? `${up(ordinal(yearOf(t) - mind.reignSince + 1))} year of ${mind.reign}` : 'A year without a number';
  return { year, season: m.season, watch: m.watch, text: `${up(['early', 'mid', 'late'][within] as string)} ${m.season}, ${DAYS[Math.ceil(m.day / 7.6)] ?? 'new moon'}, ${m.watch}` };
}
export const ago = (now: number, t: number): string => { const y = Math.floor((now - t) / YEAR); return y < 1 ? (now - t < YEAR / 6 ? 'lately' : 'this past year') : y === 1 ? 'a year ago' : `${y} years ago`; };

export function project(s: Visible, actions: Action[]): View {
  const { mind } = s, at = mind.here;
  return {
    seed: s.seed, turn: s.turn, t: s.t, mode: s.mode, date: dateText(mind, s.t), self: mind.self, here: mind.here, people: mind.people,
    factions: Object.values(mind.factions).sort((a, b) => Number(a.gone) - Number(b.gone) || (a.name < b.name ? -1 : 1)),
    places: Object.values(mind.places).map((x) => ({ ...x, away: at ? distance(at, x) : 0 })).sort((a, b) => a.away - b.away || (a.id < b.id ? -1 : 1)),
    rumours: [...mind.rumours].reverse().map((r) => ({ ...r, ago: ago(s.t, r.t) })), memories: [...mind.memories].reverse(), threads: mind.threads,
    sicknesses: mind.lore.conditions.flatMap((k) => { const x = CONDITIONS[k]; return x ? [{ name: x.name, about: x.about }] : []; }),
    recipes: mind.lore.recipes.flatMap((k) => { const x = RECIPES[k]; return x ? [{ id: k, name: x.name, about: ITEMS[x.pill]?.about ?? x.about, notes: mind.lore.firings[k] ?? [] }] : []; }),
    lives: s.archive.lives, seals: s.archive.seals.map((x) => `${x.text} ${ago(s.t, x.t)}`), scene: s.scene, feed: s.feed.slice(-160), actions, mapRev: mind.mapRev, realmMap: mind.realmMap,
    line: mind.self ? `${mind.self.name || 'A fox'}, ${mind.self.speciesName.toLowerCase()}, ${mind.self.age}` : 'Between lives',
  };
}
